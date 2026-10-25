import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVER = join(ROOT, 'plugin/mcp-server.mjs');
const CLI = join(ROOT, 'src/cli.ts');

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

  const tools = (responses[1]?.result?.tools ?? []) as Array<{ name: string }>;
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    [
      'flow_brief',
      'flow_check_return',
      'flow_doctor',
      'flow_handoff',
      'flow_lesson_suggest',
      'flow_score',
      'flow_version',
    ],
  );
  assert.ok(!tools.some((tool) => tool.name === 'flow_gate'), '不暴露写操作 gate');
  assert.ok(!tools.some((tool) => tool.name === 'flow_evidence_add'), '不暴露写操作 evidence');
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
