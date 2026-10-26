import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVER = join(ROOT, 'plugin/mcp-server.mjs');
const CLI = join(ROOT, 'src/cli.ts');
const KIT = join(ROOT, 'docs/kit');

function rpc(messages: unknown[]): Record<string, any>[] {
  const input = `${messages.map((message) => JSON.stringify(message)).join('\n')}\n`;
  const result = spawnSync(process.execPath, [SERVER], {
    cwd: ROOT,
    input,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, PROJECT_FLOW_CLI: CLI },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout
    .trim()
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as Record<string, any>);
}

test('MCP initialize/tools/list：协议与只读工具集', () => {
  const responses = rpc([
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'test', version: '1' },
      },
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  ]);

  assert.equal(responses.length, 2);
  const init = responses[0]?.result;
  assert.equal(init?.protocolVersion, '2025-06-18');
  assert.equal(init?.serverInfo?.name, 'project-flow');

  const tools = (responses[1]?.result?.tools ?? []) as Array<{
    name: string;
    annotations?: { readOnlyHint?: boolean };
  }>;
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    [
      'flow_audit_brief',
      'flow_audit_check',
      'flow_audit_mark',
      'flow_audit_score',
      'flow_audit_status',
      'flow_auto_status',
      'flow_brief',
      'flow_check_return',
      'flow_doctor',
      'flow_evidence_add',
      'flow_evidence_repair',
      'flow_evidence_verify',
      'flow_handoff',
      'flow_lesson_add',
      'flow_lesson_suggest',
      'flow_log',
      'flow_score',
      'flow_version',
    ],
  );
  assert.ok(!tools.some((tool) => tool.name === 'flow_gate'), '不暴露 gate（执行任意配置命令）');
  for (const name of ['flow_evidence_add', 'flow_lesson_add', 'flow_audit_mark', 'flow_evidence_repair']) {
    assert.equal(tools.find((tool) => tool.name === name)?.annotations?.readOnlyHint, false, `${name} 应标记为写`);
  }
  assert.equal(tools.find((tool) => tool.name === 'flow_doctor')?.annotations?.readOnlyHint, true);
});

test('MCP tools/call flow_version：返回 schemaVersion JSON', () => {
  const responses = rpc([
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {} },
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'flow_version', arguments: {} },
    },
  ]);

  const call = responses[1]?.result;
  assert.equal(call?.isError, undefined);
  const text = call?.content?.[0]?.text as string;
  const data = JSON.parse(text) as { schemaVersion: number; name: string; version: string };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.name, 'project-flow');
  assert.match(data.version, /^\d+\.\d+\.\d+$/);
});

test('MCP tools/call 只读：audit status 与 log 可查', () => {
  const responses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'flow_audit_status', arguments: {} } },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'flow_log', arguments: { stats: true, limit: 3 } } },
  ]);
  const status = responses[1]?.result;
  // 报告 HEAD 落后时 audit status 会 exit 1（drift），但仍是可解析的 JSON；isError 只表示退出码非 0。
  const statusText = JSON.parse(status?.content?.[0]?.text) as { reportPath: string; drift: boolean };
  assert.equal(typeof statusText.reportPath, 'string');
  assert.equal(typeof statusText.drift, 'boolean');

  const log = responses[2]?.result;
  assert.equal(log?.isError, undefined);
  const logText = JSON.parse(log?.content?.[0]?.text) as { stats: unknown[] };
  assert.ok(Array.isArray(logText.stats));
});

test('MCP 写工具：confirm=false 只预览，不执行', () => {
  const responses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'flow_audit_mark',
        arguments: { id: 'G1', na: '无登录面', review_by: '2027-04-26', confirm: false },
      },
    },
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'flow_evidence_add',
        arguments: { from: '/tmp/not-exist.log', topic: 'demo', confirm: false },
      },
    },
  ]);
  for (const index of [1, 2]) {
    const call = responses[index]?.result;
    assert.equal(call?.isError, undefined);
    const data = JSON.parse(call?.content?.[0]?.text) as {
      dryRun: boolean;
      tool: string;
      wouldRun: string[];
    };
    assert.equal(data.dryRun, true);
    assert.ok(data.wouldRun.length > 0);
    assert.match(data.wouldRun[0] ?? '', /audit|evidence/);
  }
});

test('MCP 写工具：audit mark confirm=true 真正写入（临时项目）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-mcp-write-'));
  try {
    writeFileSync(
      join(dir, '.flow.json'),
      `${JSON.stringify({ project: 'mcp-write', kit: { path: KIT, version: 'v4.5' } }, null, 2)}\n`,
      'utf8',
    );
    const init = spawnSync(process.execPath, [CLI, 'audit', 'init', `--dir=${dir}`, '--json'], {
      encoding: 'utf8',
    });
    assert.equal(init.status, 0, init.stderr);

    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'flow_audit_mark',
          arguments: { id: 'G1', na: '无登录面', review_by: '2027-04-26', dir, confirm: true },
        },
      },
    ]);
    const call = responses[1]?.result;
    assert.equal(call?.isError, undefined);
    const evidence = JSON.parse(
      readFileSync(join(dir, 'docs/engineering/audit/evidence.json'), 'utf8'),
    ) as { items: Record<string, { na?: boolean; reason?: string }> };
    assert.equal(evidence.items.G1?.na, true);
    assert.equal(evidence.items.G1?.reason, '无登录面');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP 写工具：evidence add confirm=true 真正登记（临时项目）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-mcp-evidence-'));
  try {
    const source = join(dir, 'note.txt');
    writeFileSync(source, '证据内容\n', 'utf8');
    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'flow_evidence_add',
          arguments: { from: source, topic: 'mcp-evidence', dir, date: '2026-10-26', confirm: true },
        },
      },
    ]);
    const call = responses[1]?.result;
    assert.equal(call?.isError, undefined);
    const index = JSON.parse(
      readFileSync(join(dir, 'docs/engineering/evidence/index.json'), 'utf8'),
    ) as Array<{ name: string }>;
    assert.deepEqual(
      index.map((entry) => entry.name),
      ['mcp-evidence-2026-10-26.txt'],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
