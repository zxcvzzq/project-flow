// MCP parity: the fix must reach flow_scorecard via the shared CLI projection
// (plugin/mcp-server.mjs is unchanged in D1/D2 — verified by git separately).
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { check, summary, runCli, mkRoot, makeEventsRoot, baseDoc, run, usd, card, deepEqual, repoRoot, HOME, GOLD_AS_OF } from './probe-lib.mjs';

const runs = [
  run('r-act', 'T-ACT', '2026-11-20T00:00:00Z', usd(2.5, 'actual', true)),
  run('r-mix', 'T-MIX', '2026-11-20T00:00:00Z', usd(10, 'Estimated', true)),
];
const dir = mkRoot('aud-mcp');
makeEventsRoot(dir, baseDoc('proj-mcp', 'mcp-probe', runs));
const env = { FLOW_SCORECARD_ROOTS: `x=${dir}` };
const cli = runCli(['--root=x', `--as-of=${GOLD_AS_OF}`], env);
const messages = [
  { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aud-probe', version: '1' } } },
  { jsonrpc: '2.0', method: 'notifications/initialized' },
  { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'flow_scorecard', arguments: { roots: ['x'], asOf: GOLD_AS_OF } } },
];
const res = spawnSync(process.execPath, [join(repoRoot, 'plugin/mcp-server.mjs')], {
  cwd: repoRoot, input: `${messages.map((m) => JSON.stringify(m)).join('\n')}\n`, encoding: 'utf8', timeout: 120000,
  env: { ...process.env, PROJECT_FLOW_CLI: join(repoRoot, 'src/cli.ts'), FLOW_HOME: HOME, ...env },
});
const lines = (res.stdout ?? '').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const last = lines[lines.length - 1] ?? {};
check('M.1 MCP flow_scorecard responds without error', res.status === 0 && last.error === undefined && last.result?.isError !== true, `status=${res.status} ${JSON.stringify(last.error ?? last.result?.content?.[0]?.text ?? '').slice(0, 200)}`);
const mcpEnv = last.result?.content?.[0]?.text ? JSON.parse(last.result.content[0].text) : {};
check('M.2 MCP envelope deep-equals CLI envelope (one shared projection)', deepEqual(mcpEnv, cli.envelope));
const usdEntry = card(mcpEnv, 'MC-1')?.cost?.find((e) => e.currency === 'USD');
check('M.3 MCP sees the F3 fix: USD value 2.5, Estimated downgraded', usdEntry?.value === 2.5, `value=${usdEntry?.value}`);
summary('MCP');
