/**
 * Project Flow DSH 插件（host 半体）。
 *
 * 只做两件事：
 * - 注册 /api/project-flow/status：跑 version/doctor/handoff --json；
 * - 注册 /api/project-flow/handoff：返回交接 Markdown。
 *
 * 不写任何文件；写操作（gate/evidence/lesson add）不在页面里。
 */

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const name = 'dsh-project-flow';
export const inject = [];

const CLI_TIMEOUT_MS = 120_000;
const MAX_BUFFER = 10 * 1024 * 1024;

function cliOf(projectPath) {
  return join(projectPath, 'src/cli.ts');
}

function runCli(projectPath, args) {
  const cli = cliOf(projectPath);
  if (!existsSync(cli)) {
    return { ok: false, status: 2, stdout: '', stderr: `找不到 CLI：${cli}` };
  }
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: projectPath,
    encoding: 'utf8',
    timeout: CLI_TIMEOUT_MS,
    maxBuffer: MAX_BUFFER,
    env: { ...process.env, NO_COLOR: '1' },
  });
  return {
    ok: (result.status ?? 2) === 0,
    status: result.status ?? 2,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error,
  };
}

function jsonOf(result) {
  if (result.stdout.trim() === '') return { ok: false, error: result.stderr.trim() };
  try {
    return { ok: true, value: JSON.parse(result.stdout) };
  } catch {
    return { ok: false, error: result.stdout.trim().slice(0, 2000) };
  }
}

function statusOf(projectPath) {
  const version = jsonOf(runCli(projectPath, ['version', '--json']));
  const doctor = jsonOf(runCli(projectPath, ['doctor', '--json', `--dir=${projectPath}`]));
  const handoff = jsonOf(runCli(projectPath, ['handoff', '--json', `--dir=${projectPath}`]));
  return {
    schemaVersion: 1,
    projectPath,
    version: version.ok ? version.value : null,
    doctor: doctor.ok ? doctor.value : null,
    handoff: handoff.ok ? handoff.value : null,
    errors: [
      ...(version.ok ? [] : [{ part: 'version', message: version.error }]),
      ...(doctor.ok ? [] : [{ part: 'doctor', message: doctor.error }]),
      ...(handoff.ok ? [] : [{ part: 'handoff', message: handoff.error }]),
    ],
  };
}

function isLoopback(req) {
  const address = req.socket?.remoteAddress;
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function writeJson(res, status, value) {
  const body = JSON.stringify(value);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(body);
}

function writeText(res, status, text) {
  res.statusCode = status;
  res.setHeader('content-type', 'text/markdown; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(text);
}

function makeRoutes(projectPath) {
  return [
    {
      kind: 'exact',
      path: '/api/project-flow/status',
      handler: (req, res) => {
        if (!isLoopback(req)) {
          writeJson(res, 403, { error: '只允许本机访问' });
          return;
        }
        if (req.method !== 'GET') {
          writeJson(res, 405, { error: '只支持 GET' });
          return;
        }
        try {
          writeJson(res, 200, statusOf(projectPath));
        } catch (error) {
          writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
        }
      },
    },
    {
      kind: 'exact',
      path: '/api/project-flow/client-ready',
      handler: (req, res) => {
        if (!isLoopback(req)) {
          writeJson(res, 403, { error: '只允许本机访问' });
          return;
        }
        const slot = new URL(req.url ?? '/', 'http://localhost').searchParams.get('slot') ?? 'apply';
        console.log(`[dsh-project-flow] client-ready: ${slot}`);
        writeJson(res, 200, { ok: true });
      },
    },
    {
      kind: 'exact',
      path: '/api/project-flow/handoff',
      handler: (req, res) => {
        if (!isLoopback(req)) {
          writeJson(res, 403, { error: '只允许本机访问' });
          return;
        }
        if (req.method !== 'GET') {
          writeJson(res, 405, { error: '只支持 GET' });
          return;
        }
        const result = runCli(projectPath, ['handoff', `--dir=${projectPath}`]);
        if (!result.ok) {
          writeJson(res, 500, { error: result.stderr.trim() || `exit ${result.status}` });
          return;
        }
        writeText(res, 200, result.stdout);
      },
    },
  ];
}

export function apply(ctx, config) {
  const projectPath =
    typeof config?.projectPath === 'string' && config.projectPath.trim() !== ''
      ? config.projectPath.trim()
      : process.cwd();

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const routes = makeRoutes(projectPath);
      const disposers = routes.map((route) => webCtx.webServer.register(route));
      console.log(`[dsh-project-flow] routes ready: ${projectPath}`);
      return () => {
        for (const dispose of disposers) {
          try {
            dispose();
          } catch {
            /* 释放失败不阻塞插件卸载 */
          }
        }
      };
    }, 'dsh-project-flow: routes');
  });
}
