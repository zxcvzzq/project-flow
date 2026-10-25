#!/usr/bin/env node
/**
 * project-flow MCP stdio server（只读六工具）。
 *
 * 零依赖，手写 MCP JSON-RPC；每个工具都转调 `src/cli.ts` 的 `--json` 输出。
 * 只暴露只读命令：version / doctor / brief（不写文件）/ check-return / score /
 * handoff / lesson suggest。不暴露 gate/evidence/lesson add 等写操作。
 *
 * 由 DSH 的 @deepseek-ai/dsh-mcp-client 以 stdio 方式启动：
 *   command: node
 *   args: ["<repo>/plugin/mcp-server.mjs"]
 *   cwd: <repo>
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = process.env.PROJECT_FLOW_CLI ?? fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const PROTOCOL_VERSION = '2025-06-18';
const SERVER_NAME = 'project-flow';
const SERVER_VERSION = '0.1.0';

const TOOLS = [
  {
    name: 'flow_version',
    description: '返回 project-flow 版本与 JSON 契约 schemaVersion。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'flow_doctor',
    description: '检查项目配置、启动包版本、工程目录与可选索引漂移；只读。',
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        check_index: {
          type: 'string',
          description: '可选 <目录>:<文件>，校验索引漂移',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_brief',
    description: '按任务包 JSON 生成 Markdown 任务书；默认只输出到结果，不写文件。',
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string', description: '任务包 JSON 路径（顶层扁平模型）' },
        role_card: { type: 'string', description: '可选角色卡路径；缺省按 role 查找' },
      },
      required: ['task'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_check_return',
    description:
      '校验交付记录形式（CR-01—CR-12）；提供 base 时用真实 git diff 对照声明。只读。',
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string', description: '任务包 JSON 路径' },
        receipt: { type: 'string', description: '交付记录 Markdown 路径' },
        repo: { type: 'string', description: 'file:line 解析根，默认 server cwd' },
        base: { type: 'string', description: '可选 git 基线，如 HEAD 或 main' },
      },
      required: ['task', 'receipt'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_score',
    description: '按标准与审计清单复算 16 维加权分、封顶、覆盖率；只读。',
    inputSchema: {
      type: 'object',
      properties: {
        evidence: { type: 'string', description: '证据 JSON 路径' },
        standard: { type: 'string', description: '可选标准 Markdown 路径' },
        checklist: { type: 'string', description: '可选审计清单 Markdown 路径' },
      },
      required: ['evidence'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_handoff',
    description: '生成交接事实 Markdown（判断/下一步留空），并读取最近 gate 报告适用性。只读。',
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        gate_report: { type: 'string', description: '可选 gate 报告路径' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_lesson_suggest',
    description: '按角色/路径/标签从项目经验台账检索候选，给命中原因；只读。',
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', description: '角色，如 builder/auditor/reviewer/ops' },
        path: { type: 'string', description: '代码路径，如 src/core/score.ts' },
        tag: { type: 'string', description: '自由标签/关键词' },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: '条数，默认 3' },
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
      },
      additionalProperties: false,
    },
  },
];

function textResult(text, isError = false) {
  return { content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) };
}

function runFlow(args) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1' },
  });
  return {
    status: result.status ?? 2,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error,
  };
}

function parsedJson(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function requireString(args, key) {
  const value = args[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`参数 ${key} 必须是非空字符串`);
  }
  return value;
}

function optionalString(args, key) {
  const value = args[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`参数 ${key} 必须是非空字符串`);
  }
  return value;
}

function callTool(name, args) {
  const argv = [];
  switch (name) {
    case 'flow_version':
      argv.push('version', '--json');
      break;
    case 'flow_doctor': {
      argv.push('doctor', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      const checkIndex = optionalString(args, 'check_index');
      if (checkIndex !== undefined) argv.push(`--check-index=${checkIndex}`);
      break;
    }
    case 'flow_brief': {
      argv.push('brief', `--task=${requireString(args, 'task')}`);
      const roleCard = optionalString(args, 'role_card');
      if (roleCard !== undefined) argv.push(`--role-card=${roleCard}`);
      break;
    }
    case 'flow_check_return': {
      argv.push(
        'check-return',
        `--task=${requireString(args, 'task')}`,
        `--receipt=${requireString(args, 'receipt')}`,
        '--json',
      );
      const repo = optionalString(args, 'repo');
      if (repo !== undefined) argv.push(`--repo=${repo}`);
      const base = optionalString(args, 'base');
      if (base !== undefined) argv.push(`--base=${base}`);
      break;
    }
    case 'flow_score': {
      argv.push('score', `--evidence=${requireString(args, 'evidence')}`, '--json');
      const standard = optionalString(args, 'standard');
      if (standard !== undefined) argv.push(`--standard=${standard}`);
      const checklist = optionalString(args, 'checklist');
      if (checklist !== undefined) argv.push(`--checklist=${checklist}`);
      break;
    }
    case 'flow_handoff': {
      argv.push('handoff', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      const gateReport = optionalString(args, 'gate_report');
      if (gateReport !== undefined) argv.push(`--gate-report=${gateReport}`);
      break;
    }
    case 'flow_lesson_suggest': {
      argv.push('lesson', 'suggest', '--json');
      const role = optionalString(args, 'role');
      if (role !== undefined) argv.push(`--role=${role}`);
      const path = optionalString(args, 'path');
      if (path !== undefined) argv.push(`--path=${path}`);
      const tag = optionalString(args, 'tag');
      if (tag !== undefined) argv.push(`--tag=${tag}`);
      if (args.limit !== undefined) {
        if (!Number.isInteger(args.limit) || args.limit < 1) {
          throw new Error('参数 limit 必须是正整数');
        }
        argv.push(`--limit=${args.limit}`);
      }
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      break;
    }
    default:
      throw new Error(`未知工具：${name}`);
  }

  const result = runFlow(argv);
  const text = result.stdout.trim() || result.stderr.trim() || `exit ${result.status}`;
  if (result.status === 0) return textResult(text);
  return textResult(text, true);
}

function handle(message) {
  const id = message.id;
  if (message.method === undefined) return null;
  switch (message.method) {
    case 'initialize':
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion:
            typeof message.params?.protocolVersion === 'string'
              ? message.params.protocolVersion
              : PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        },
      };
    case 'notifications/initialized':
      return null;
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    case 'tools/call': {
      const name = message.params?.name;
      const args = message.params?.arguments ?? {};
      if (typeof name !== 'string') {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'tools/call 缺少 name' },
        };
      }
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'arguments 必须是对象' },
        };
      }
      try {
        return { jsonrpc: '2.0', id, result: callTool(name, args) };
      } catch (error) {
        return { jsonrpc: '2.0', id, error: { code: -32602, message: error.message } };
      }
    }
    default:
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `未知方法：${message.method}` },
      };
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  for (;;) {
    const index = buffer.indexOf('\n');
    if (index < 0) break;
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line === '') continue;
    let message;
    try {
      message = JSON.parse(line);
    } catch (error) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: `JSON 解析失败：${error.message}` },
        })}\n`,
      );
      continue;
    }
    const response = handle(message);
    if (response !== null) process.stdout.write(`${JSON.stringify(response)}\n`);
  }
});
