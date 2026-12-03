// Independent audit probe library — PF-OBS-01B1-FIX-AUD.
// Usage: node probe-<x>.mjs <repo-root>. Builds its own temp roots; never reads
// the builder's test assertions; all material is synthetic and aud-authored.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const repoRoot = process.argv[2];
if (!repoRoot) { console.error('usage: node probe-*.mjs <repo-root>'); process.exit(2); }
export const CLI = join(repoRoot, 'src/cli.ts');
export const HOME = mkdtempSync(join(tmpdir(), 'pf-aud-home-'));
export const GOLD_AS_OF = '2026-12-04T00:00:00Z';

const results = [];
export function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` :: ${detail}` : ''}`);
}
export function summary(label) {
  const pass = results.filter((r) => r.ok).length;
  const fail = results.length - pass;
  console.log(`SUMMARY[${label}]: ${results.length} checks, PASS ${pass}, FAIL ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}
export function runCli(args, env = {}) {
  const r = spawnSync(process.execPath, [CLI, 'scorecard', ...args, '--json'], {
    cwd: repoRoot, encoding: 'utf8', timeout: 60000,
    env: { ...process.env, FLOW_HOME: HOME, FLOW_SCORECARD_ROOTS: '', FLOW_SCORECARD_PAGE: '', FLOW_SCORECARD_DISABLE: '', ...env },
  });
  let envelope = {};
  try { envelope = JSON.parse(r.stdout); } catch {}
  return { status: r.status ?? 2, envelope, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
export function mkRoot(prefix) { return mkdtempSync(join(tmpdir(), `${prefix}-`)); }
export function writeJson(path, value) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8'); }
export function makeEventsRoot(dir, doc) {
  writeJson(join(dir, '.flow.json'), { project: 'aud-probe', kit: { path: 'kit', version: 'v1' } });
  const material = join(dir, 'docs/engineering/scorecard/events.json');
  if (doc === undefined) {
    mkdirSync(dirname(material), { recursive: true });
    writeFileSync(material, readFileSync(join(repoRoot, 'tests/fixtures/scorecard/events.json')));
  } else writeJson(material, doc);
  return material;
}
export function baseDoc(projectId, name, runs, config) {
  return {
    project: { projectId, name },
    config: config ?? { asOf: GOLD_AS_OF, windowFrom: '2026-11-04T00:00:00Z', windowTo: GOLD_AS_OF, rankingMinN: 10, metricPolicyVersion: 'scorecard-metrics.v1' },
    declaredIdentities: [{ role: 'builder', agent: 'claude', requestedModel: 'synth-x', effort: 'high', cardId: 'MC-1' }],
    batches: [], agentRuns: runs, runObservations: [], reworkEvents: [], adjudications: [],
    findings: [], missedFindings: [], budgets: [], decisions: [], modelFitReviews: [],
  };
}
export function run(runId, taskId, at, usage) {
  const row = { runId, taskId, role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1' };
  if (usage !== undefined) row.usage = usage;
  return row;
}
export function usd(amount, kind, priceCredential) {
  return { tokensIn: 100, tokensOut: 50, tokensTotal: 150, cost: { amount, currency: 'USD', kind }, priceCredential };
}
export function sha16(bytes) { return createHash('sha256').update(bytes).digest('hex').slice(0, 16); }
export function cursorState(cursor) { return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')); }
export function diag(envelope, reason) { return (envelope.diagnostics ?? []).find((d) => d.reason === reason); }
export function card(envelope, cardId, pi = 0) { return envelope.projects?.[pi]?.modelCards?.find((c) => c.cardId === cardId); }
export function metric(c, id) { return c?.metrics?.find((m) => m.metricId === id); }
export function noStack(stdout) { return !stdout.includes('    at '); }
export function goldExpected() { return JSON.parse(readFileSync(join(repoRoot, 'tests/fixtures/scorecard/expected.json'), 'utf8')); }
export function deepEqual(a, b) { try { assert.deepStrictEqual(a, b); return true; } catch { return false; } }
