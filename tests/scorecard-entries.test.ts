/**
 * PF-OBS-01B1 — real CLI + stdio MCP entries for scorecard.v1.
 *
 * M1  dual-entry parity against the frozen FIX gold sample (deep equal).
 * M2  a real temp-project scan (old/new ledger rows, duplicates, missing prices,
 *     missing receipts, corrected verdicts) — output produced by scanning, never
 *     by reading expected.json.
 * M3  opaque authorized-root ids only, rejection paths, filters, pagination,
 *     expired cursors, per-project diagnostics, read-only scanning.
 * M4  numerator/denominator drill-down, unknown-vs-real-0, fixed-snapshot
 *     reproducibility, and the disable switch preserving the A2 entry.
 * M6  the pre-join checklist: run dedup (P3-A), timeout verification (P3-B),
 *     estimated cost isolation (P3-C), window time normalization (P3-D),
 *     first-verdict flags (P3-G) and the L-audit P3-3 unattributed fit case.
 *
 * All roots are temporary directories; FLOW_HOME is temporary; nothing in this
 * repository's real ledgers is read by the scan under test.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, lstatSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const SERVER = join(ROOT, 'plugin/mcp-server.mjs');
const GOLD_EXPECTED = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/scorecard/expected.json'), 'utf8'));
const GOLD_AS_OF = '2026-12-04T00:00:00Z';

const HOME = join(mkdtempSync(join(tmpdir(), 'sc-entries-home-')), 'home');
mkdirSync(HOME, { recursive: true });

interface CliResult {
  status: number;
  envelope: Record<string, any>;
  stdout: string;
  stderr: string;
}

function runCli(args: string[], env: Record<string, string>): CliResult {
  const result = spawnSync(process.execPath, [CLI, 'scorecard', ...args, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, FLOW_HOME: HOME, ...env },
  });
  let envelope: Record<string, any> = {};
  try {
    envelope = JSON.parse(result.stdout) as Record<string, any>;
  } catch {
    envelope = {};
  }
  return { status: result.status ?? 2, envelope, stdout: result.stdout, stderr: result.stderr };
}

function rpc(messages: unknown[], env: Record<string, string> = {}): Record<string, any>[] {
  const input = `${messages.map((message) => JSON.stringify(message)).join('\n')}\n`;
  const result = spawnSync(process.execPath, [SERVER], {
    cwd: ROOT,
    input,
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, PROJECT_FLOW_CLI: CLI, FLOW_HOME: HOME, ...env },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout
    .trim()
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as Record<string, any>);
}

function mcpTool(name: string, args: Record<string, unknown>, env: Record<string, string>): Record<string, any> {
  const responses = rpc(
    [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } },
    ],
    env,
  );
  return responses[responses.length - 1];
}

function mkTmpDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), `${prefix}-`));
}

function write(rel: string, content: string): void {
  const path = rel;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

function writeJsonFile(path: string, value: unknown): void {
  write(path, `${JSON.stringify(value, null, 2)}\n`);
}

/** Root holding the frozen events material at the canonical scan path. */
function makeEventsRoot(dir: string, eventsDoc?: unknown): string {
  writeJsonFile(join(dir, '.flow.json'), { project: 'gold', kit: { path: 'kit', version: 'v1' } });
  const material = join(dir, 'docs/engineering/scorecard/events.json');
  if (eventsDoc === undefined) {
    // Copy the frozen bytes verbatim: the snapshotId hashes the exact file content.
    mkdirSync(dirname(material), { recursive: true });
    writeFileSync(material, readFileSync(join(ROOT, 'tests/fixtures/scorecard/events.json')));
  } else {
    writeJsonFile(material, eventsDoc);
  }
  return dir;
}

function treeDigest(dir: string): string {
  const hash = createHash('sha256');
  const walk = (current: string, rel: string): void => {
    for (const name of readdirSync(current).sort()) {
      const abs = join(current, name);
      const stat = lstatSync(abs);
      if (stat.isSymbolicLink()) {
        hash.update(`link:${rel}/${name}`);
        continue;
      }
      if (stat.isDirectory()) walk(abs, `${rel}/${name}`);
      else if (stat.isFile()) hash.update(`${rel}/${name}`).update(readFileSync(abs));
    }
  };
  walk(dir, '');
  return hash.digest('hex');
}

// ---------------------------------------------------------------------------
// M1 — both real entries deep-equal the frozen FIX gold sample
// ---------------------------------------------------------------------------

test('M1 CLI: flow scorecard --json equals the FIX gold sample end to end', () => {
  const dir = mkTmpDir('sc-gold-cli');
  try {
    makeEventsRoot(dir);
    const run = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `g=${dir}` });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.envelope.ok, undefined);
    assert.deepEqual(run.envelope, GOLD_EXPECTED);
    assert.equal(run.envelope.schema, 'scorecard.v1');
    assert.equal(run.envelope.snapshotId, GOLD_EXPECTED.snapshotId);
    assert.equal(run.envelope.nextCursor, null);
    const project = run.envelope.projects[0];
    assert.equal(project.projectId, 'proj-demo-alpha');
    assert.deepEqual(
      project.modelCards.map((card: Record<string, any>) => card.cardId),
      GOLD_EXPECTED.projects[0].modelCards.map((card: Record<string, any>) => card.cardId),
      'model cards must keep the card-key order (auto before synth-a)',
    );
    for (const diagnostic of run.envelope.diagnostics) {
      assert.ok(typeof diagnostic.projectId === 'string' && diagnostic.projectId !== '', 'every diagnostics entry carries a projectId');
    }
    assert.deepEqual(Object.keys(project.coverage).sort(), Object.keys(GOLD_EXPECTED.projects[0].coverage).sort());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M1 MCP: stdio flow_scorecard equals the CLI envelope and the gold sample', () => {
  const dir = mkTmpDir('sc-gold-mcp');
  try {
    makeEventsRoot(dir);
    const env = { FLOW_SCORECARD_ROOTS: `g=${dir}` };
    const cli = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`], env);
    assert.equal(cli.status, 0, cli.stderr);
    const response = mcpTool('flow_scorecard', { roots: ['g'], asOf: GOLD_AS_OF }, env);
    assert.equal(response.error, undefined, JSON.stringify(response));
    const text = response.result.content[0].text as string;
    const envelope = JSON.parse(text) as Record<string, any>;
    assert.deepEqual(envelope, GOLD_EXPECTED);
    assert.deepEqual(envelope, cli.envelope, 'dual entries on the same input must deep-equal (L-001)');
    const list = rpc([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    ]);
    const tools = list[1].result.tools as Array<{ name: string; annotations?: Record<string, unknown> }>;
    const tool = tools.find((item) => item.name === 'flow_scorecard');
    assert.ok(tool, 'flow_scorecard is registered');
    assert.equal(tool?.annotations?.readOnlyHint, true, 'flow_scorecard must be read-only');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M1 project-level fields: two card kinds, snapshot format, diagnostics reasons', () => {
  const dir = mkTmpDir('sc-gold-fields');
  try {
    makeEventsRoot(dir);
    const run = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `g=${dir}` });
    assert.equal(run.status, 0, run.stderr);
    const project = run.envelope.projects[0];
    assert.ok(project.modelCards.length > 0 && project.leadBatches.length === 3, 'model cards and lead batches both present');
    assert.match(run.envelope.snapshotId, /^[0-9a-f]{16}$/);
    assert.deepEqual(
      run.envelope.diagnostics.map((d: Record<string, any>) => d.reason).sort(),
      ['cross_tree_duplicate', 'multi_currency_not_aggregated', 'out_of_window'],
    );
    assert.deepEqual(Object.keys(project.leadBatches[0].coverage).sort(), Object.keys(project.coverage).sort(), 'lead rows share the coverage field set');
    assert.deepEqual(Object.keys(project.modelCards[0].coverage).sort(), Object.keys(project.coverage).sort(), 'cards share the coverage field set');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// M2 — real temp-project scan (never reads expected.json)
// ---------------------------------------------------------------------------

function ledgerRow(row: Record<string, unknown>): string {
  return `${JSON.stringify({ schemaVersion: 1, ...row })}\n`;
}

interface TaskSpec {
  id: string;
  role?: string;
  model?: string;
  effort?: string;
  minutes?: number;
}

function makeBetaRoot(dir: string): string {
  writeJsonFile(join(dir, '.flow.json'), { project: 'beta', kit: { path: 'kit', version: 'v1' } });
  const tasks: TaskSpec[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'OLD'].map((letter) => ({
    id: `TB-${letter}`,
    role: 'builder',
    model: 'synth-x',
    effort: 'high',
    minutes: 20,
  }));
  for (const task of tasks) {
    writeJsonFile(join(dir, `docs/engineering/tasks/${task.id}.task.json`), {
      id: task.id,
      title: `beta ${task.id}`,
      role: task.role,
      reviewer: 'lead',
      risk: 'L1',
      repo: { path: dir, head: 'aaaaaaa' },
      criteria: [{ id: 'C1', statement: 'beta', evidence: 'x' }],
      estimate: { minutes: task.minutes, agent: 'claude', model: task.model, effort: task.effort },
    });
  }
  const ledger = [
    ledgerRow({ runId: 'b-A1', taskId: 'TB-A', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-10T09:00:00Z', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, batchId: 'OB-1', worktreeId: 'wt-1', usage: { tokensIn: 1000, tokensOut: 500, tokensTotal: 1500, cost: { amount: 2, currency: 'USD', kind: 'actual' }, priceCredential: true } }),
    ledgerRow({ runId: 'b-B1', taskId: 'TB-B', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-10T10:00:00Z', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: false, ok: false, deliveryFailure: 'missing_receipt', batchId: 'OB-1', worktreeId: 'wt-1' }),
    ledgerRow({ runId: 'b-C1', taskId: 'TB-C', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-10T11:00:00Z', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, batchId: 'OB-1', worktreeId: 'wt-1' }),
    ledgerRow({ runId: 'b-D1', taskId: 'TB-D', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-11T09:00:00Z', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, batchId: 'OB-1', worktreeId: 'wt-1', usage: { tokensIn: 2000, tokensOut: 1000, tokensTotal: 3000, cost: { amount: 5, currency: 'USD', kind: 'estimated' }, priceCredential: true } }),
    ledgerRow({ runId: 'b-E1', taskId: 'TB-E', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-12T09:00:00Z', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, batchId: 'OB-1', worktreeId: 'wt-1' }),
    ledgerRow({ runId: 'b-E1', taskId: 'TB-E', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-12T09:00:00Z', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, batchId: 'OB-1', worktreeId: 'wt-2' }),
    ledgerRow({ runId: 'b-F1', taskId: 'TB-F', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-13T09:00:00Z', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, batchId: 'OB-1', worktreeId: 'wt-1' }),
    ledgerRow({ runId: 'b-G1', taskId: 'TB-G', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-12-04T07:59:59+08:00', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, batchId: 'OB-1', worktreeId: 'wt-1' }),
    ledgerRow({ runId: 'b-H1', taskId: 'TB-H', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-14T09:00:00Z', attempt: 1, exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, batchId: 'OB-1', worktreeId: 'wt-1', usage: { tokensIn: 500, tokensOut: 100, tokensTotal: 600, cost: { amount: 1.5, currency: 'USD', kind: 'actual' }, priceCredential: false } }),
    ledgerRow({ runId: 'b-I1', taskId: 'TB-I', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', at: '2026-11-15T09:00:00Z', attempt: 1, exitCode: null, failure: null, durationMs: null, delivered: null, ok: null, status: 'running', batchId: 'OB-1', worktreeId: 'wt-1' }),
    '{" this is not json at all\n',
    ledgerRow({ runId: 'old-1', taskId: 'TB-OLD', role: 'builder', profile: 'legacy', model: 'alias-old', at: '2026-11-09T09:00:00Z', attempt: 1, exitCode: 0, failure: 'none', durationMs: 120000, delivered: true, ok: true }),
  ].join('');
  write(join(dir, 'docs/engineering/evidence/agent-runs.jsonl'), ledger);
  // Receipts: A has an accepted independent audit + a pending decision; B has no receipt.
  write(join(dir, 'docs/engineering/tasks/交付-TB-A.md'), [
    '---',
    'title: 交付-TB-A',
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: builder',
    'last_verified: 2026-11-10',
    'verified_against: d-a1',
    '---',
    '# 交付-TB-A',
    '',
    '## 需要决定',
    '- needs: user',
    '- blocking: true',
    '',
  ].join('\n'));
  write(join(dir, 'docs/engineering/tasks/交付-TB-A-AUD.md'), [
    '---',
    'title: 交付-TB-A-AUD',
    'doc_type: delivery_receipt',
    'status: AUDITED',
    'owner: auditor',
    'last_verified: 2026-11-12',
    'verified_against: blob-va',
    '---',
    '# 交付-TB-A-AUD',
    '',
    '结论：**ACCEPTED**',
    '',
  ].join('\n'));
  for (const other of ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'OLD']) {
    write(join(dir, `docs/engineering/tasks/交付-TB-${other}.md`), [
      '---',
      `title: 交付-TB-${other}`,
      'doc_type: delivery_receipt',
      'status: DONE',
      'owner: builder',
      `last_verified: 2026-11-1${Math.min(9, Number(other.charCodeAt(0) % 7))}`,
      `verified_against: blob-${other.toLowerCase()}`,
      '---',
      `# 交付-TB-${other}`,
      '',
    ].join('\n'));
  }
  // Lead verdicts: a corrected verdict for C (CR then ACCEPTED), a same-blob
  // cross-tree duplicate pair for F.
  write(join(dir, 'docs/engineering/review/审查-TB-C-2026-11-12.md'), ['---', 'title: 审查-TB-C-1', 'doc_type: review', 'status: ACTIVE', 'owner: lead', 'last_verified: 2026-11-12', 'verified_against: blob-c1', '---', '# 审查', '', '- 裁决：CHANGES_REQUESTED', ''].join('\n'));
  write(join(dir, 'docs/engineering/review/审查-TB-C-2026-11-14.md'), ['---', 'title: 审查-TB-C-2', 'doc_type: review', 'status: ACTIVE', 'owner: lead', 'last_verified: 2026-11-14', 'verified_against: blob-c2', '---', '# 审查', '', '- 裁决：ACCEPTED', ''].join('\n'));
  write(join(dir, 'docs/engineering/review/审查-TB-F-2026-11-16.md'), ['---', 'title: 审查-TB-F-1', 'doc_type: review', 'status: ACTIVE', 'owner: lead', 'last_verified: 2026-11-16', 'verified_against: blob-f', '---', '# 审查', '', '- 裁决：ACCEPTED', ''].join('\n'));
  write(join(dir, 'docs/engineering/review/审查-TB-F-2026-11-17.md'), ['---', 'title: 审查-TB-F-2', 'doc_type: review', 'status: ACTIVE', 'owner: lead', 'last_verified: 2026-11-17', 'verified_against: blob-f', '---', '# 审查', '', '- 裁决：ACCEPTED', ''].join('\n'));
  return dir;
}

function cardById(envelope: Record<string, any>, cardId: string): Record<string, any> {
  return envelope.projects[0].modelCards.find((card: Record<string, any>) => card.cardId === cardId);
}

function metric(card: Record<string, any>, metricId: string): Record<string, any> {
  return card.metrics.find((m: Record<string, any>) => m.metricId === metricId);
}

function diagnosticsOf(envelope: Record<string, any>): Record<string, any>[] {
  return envelope.diagnostics as Record<string, any>[];
}

function diag(envelope: Record<string, any>, reason: string): Record<string, any> | undefined {
  return diagnosticsOf(envelope).find((d) => d.reason === reason);
}

test('M2 real scan: old/new ledger rows, duplicates, missing prices/receipts, corrected verdicts', () => {
  const dir = mkTmpDir('sc-beta');
  try {
    makeBetaRoot(dir);
    const run = runCli(['--root=b', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `b=${dir}` });
    assert.equal(run.status, 0, `${run.stdout.slice(0, 4000)} ${run.stderr.slice(0, 2000)}`);
    const envelope = run.envelope;
    assert.notDeepEqual(envelope, GOLD_EXPECTED, 'scan output must be produced from scanned material, not the gold sample');
    assert.equal(envelope.schema, 'scorecard.v1');
    const project = envelope.projects[0];
    assert.equal(project.name, 'beta');
    assert.deepEqual(
      project.worktrees.map((w: Record<string, any>) => w.worktreeId).sort(),
      ['wt-1', 'wt-2'],
    );

    assert.equal(project.modelCards.length, 1, 'identical identities across packages dedupe to one card');
    const card = cardById(envelope, 'MC-TB-A');
    assert.deepEqual(card.identity, { role: 'builder', agent: 'claude', requestedModel: 'synth-x', effort: 'high' });

    const delivery = metric(card, 'delivery_rate');
    assert.equal(delivery.numerator, 7);
    assert.equal(delivery.denominator, 8, 'missing_receipt task enters the denominator without the numerator; running stays unknown');
    assert.equal(delivery.nUnknown, 1);
    assert.deepEqual(delivery.unknownSampleRefs, ['TB-I']);
    for (const exclusion of delivery.excludedByReason) {
      assert.ok(!['running', 'no_price_credential'].includes(exclusion.reason), 'unknown-class never lands in excludedByReason');
    }

    const firstPass = metric(card, 'first_pass_rate');
    assert.equal(firstPass.numerator, 2, 'A accepted first; C first verdict CHANGES_REQUESTED (corrected later); F accepted (deduped)');
    assert.equal(firstPass.denominator, 3);

    assert.equal(metric(card, 'rework_rounds').value, 1, 'one evidenced sendback (C)');
    const timeout = metric(card, 'timeout_rate');
    assert.equal(timeout.denominator, 9, 'duplicate run row deduplicated (P3-A): nine attempts, not ten');
    assert.equal(timeout.value, 0, 'no timeout observations is a fully enumerated real zero');
    assert.equal(timeout.state, 'known');

    const usd = card.cost.find((c: Record<string, any>) => c.currency === 'USD');
    assert.equal(usd.state, 'partial');
    assert.equal(usd.value, 2, 'the estimated 5.0 never enters the actual sum (P3-C)');
    assert.deepEqual(usd.unknownSampleRefs, ['b-D1', 'b-H1']);

    assert.ok(diag(envelope, 'duplicate_run_records'), 'cross-tree duplicate run disclosed');
    assert.ok(diag(envelope, 'estimated_cost_not_aggregated'));
    assert.ok(diag(envelope, 'cross_tree_duplicate'));
    assert.ok(diag(envelope, 'ledger_invalid_line'));
    assert.ok(diag(envelope, 'unattributed_identity'), 'old-format rows stay unattributed, never aliased');
    assert.ok(diag(envelope, 'findings_source_not_machine_readable'));
    assert.ok(!JSON.stringify(diagnosticsOf(envelope)).includes('b-G1'), '+08:00 run normalized into the window, not out_of_window (P3-D)');
    const gEvidence = envelope.evidence.find((e: Record<string, any>) => e.id === 'E-run-b-G1');
    assert.equal(gEvidence.locator.startsWith('events.json#agentRuns/'), true);

    for (const m of [metric(card, 'confirmed_findings_p0'), metric(card, 'confirmed_findings_p1'), metric(card, 'missed_findings')].filter(Boolean)) {
      assert.equal(m.state, 'unknown', 'unproven findings enumeration is unknown, not 0');
      assert.equal(m.value, null);
    }

    const row = project.leadBatches.find((r: Record<string, any>) => r.batchId === 'OB-1');
    assert.ok(row, 'batches observed from ledger batchId values');
    assert.equal(row.leadId, null, 'no verifiable lead attribution source in scan mode');
    for (const m of row.metrics) assert.equal(m.state, 'unknown');
    assert.ok(row.metrics.every((m: Record<string, any>) => m.excludedByReason.some((e: Record<string, any>) => e.reason === 'lead_unattributed')));
    assert.ok(envelope.evidence.some((e: Record<string, any>) => e.id === 'E-decision-D-TB-A-1'), 'receipt 需要决定 reaches decision evidence');
    assert.ok(envelope.evidence.some((e: Record<string, any>) => e.id === 'E-budget-TB-A'), 'package estimate reaches budget evidence');

    assert.equal(project.coverage.ledgerInvalid, 1);
    assert.equal(project.coverage.tasksObserved, 10);
    assert.equal(project.coverage.attemptsObserved, 10);
    assert.match(envelope.snapshotId, /^[0-9a-f]{16}$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// M3 — authorized-root surface, rejection paths, filters, pagination, isolation
// ---------------------------------------------------------------------------

test('M3 rejects path-shaped root ids and unknown ids without a stack', () => {
  const dir = mkTmpDir('sc-reject');
  try {
    makeEventsRoot(dir);
    const asPath = runCli([`--root=${dir}`], { FLOW_SCORECARD_ROOTS: `g=${dir}` });
    assert.equal(asPath.status, 2);
    assert.equal(asPath.envelope.ok, false);
    assert.match(asPath.envelope.error.message, /path|URL/i);
    assert.ok(!asPath.stdout.includes('    at '), 'no stack on stdout');
    const unknown = runCli(['--root=nope'], { FLOW_SCORECARD_ROOTS: `g=${dir}` });
    assert.equal(unknown.status, 2);
    assert.match(unknown.envelope.error.message, /not in the authorized set/);
    assert.match(unknown.envelope.error.hint, /g/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M3 extra parameters rejected on both entries; no roots never defaults to cwd', () => {
  const dir = mkTmpDir('sc-extra');
  try {
    makeEventsRoot(dir);
    const env = { FLOW_SCORECARD_ROOTS: `g=${dir}` };
    const extra = runCli(['--root=g', '--limit=5'], env);
    assert.equal(extra.status, 2, 'unknown flag fails whole');
    assert.ok(!extra.stdout.includes('    at '));
    const noRoots = runCli([], { FLOW_SCORECARD_ROOTS: '' });
    assert.equal(noRoots.status, 2);
    assert.match(noRoots.envelope.error.message, /never defaults/i);
    const mcpExtra = mcpTool('flow_scorecard', { roots: ['g'], dir: '/tmp', asOf: GOLD_AS_OF }, env);
    assert.equal(mcpExtra.error?.code, -32602);
    assert.match(mcpExtra.error.message, /dir/);
    const mcpPath = mcpTool('flow_scorecard', { roots: [dir] }, env);
    assert.equal(mcpPath.error?.code, -32602);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M3 filters: role and window change the picture with evidence in the envelope', () => {
  const dir = mkTmpDir('sc-filter');
  try {
    makeEventsRoot(dir);
    const env = { FLOW_SCORECARD_ROOTS: `g=${dir}` };
    const builders = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`, '--role=builder'], env);
    assert.equal(builders.status, 0, builders.stderr);
    assert.ok(builders.envelope.projects[0].modelCards.every((c: Record<string, any>) => c.identity.role === 'builder'));
    assert.equal(builders.envelope.projects[0].modelCards.length, 4);
    const badRole = runCli(['--root=g', '--role=ops'], env);
    assert.equal(badRole.status, 2);
    assert.match(badRole.envelope.error.message, /role/);
    const windowed = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`, '--from=2026-11-10T00:00:00Z'], env);
    assert.equal(windowed.status, 0);
    const oow = diag(windowed.envelope, 'out_of_window');
    assert.ok(oow, 'runs before 2026-11-10 are excluded with refs');
    assert.ok(oow.count > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M3 pagination: page slice, nextCursor round trip, expired cursor fails whole', () => {
  const dir = mkTmpDir('sc-page');
  try {
    makeBetaRoot(dir);
    const env = { FLOW_SCORECARD_ROOTS: `b=${dir}`, FLOW_SCORECARD_PAGE: '13' };
    const first = runCli(['--root=b', `--as-of=${GOLD_AS_OF}`], env);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.envelope.evidence.length, 13);
    assert.equal(typeof first.envelope.nextCursor, 'string');
    const second = runCli(['--root=b', `--as-of=${GOLD_AS_OF}`, `--cursor=${first.envelope.nextCursor}`], env);
    assert.equal(second.status, 0, second.stderr);
    assert.ok(second.envelope.evidence.length > 0);
    const overlap = second.envelope.evidence.filter((e: Record<string, any>) => first.envelope.evidence.some((f: Record<string, any>) => f.id === e.id));
    assert.equal(overlap.length, 0, 'pages never repeat rows');
    // Expire the cursor by appending a ledger row: same cursor must fail with a reason, no stack.
    writeFileSync(join(dir, 'docs/engineering/evidence/agent-runs.jsonl'), readFileSync(join(dir, 'docs/engineering/evidence/agent-runs.jsonl'), 'utf8') + '{"schemaVersion":1,"runId":"b-Z1","taskId":"TB-Z","role":"builder","agent":"claude","modelName":"synth-x","effort":"high","at":"2026-12-01T09:00:00Z","attempt":1,"exitCode":0,"failure":null,"durationMs":60000,"delivered":true,"ok":true,"batchId":"OB-1"}\n', 'utf8');
    const stale = runCli(['--root=b', `--as-of=${GOLD_AS_OF}`, `--cursor=${first.envelope.nextCursor}`], env);
    assert.equal(stale.status, 2);
    assert.equal(stale.envelope.ok, false);
    assert.match(stale.envelope.error.message, /cursor expired/);
    assert.ok(!stale.stdout.includes('    at '));
    const junk = runCli(['--root=b', '--cursor=not-a-cursor'], env);
    assert.equal(junk.status, 2);
    assert.match(junk.envelope.error.message, /cursor/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M3 bad project yields a local diagnostic while the healthy project still counts', () => {
  const gold = mkTmpDir('sc-multi-gold');
  const broken = mkTmpDir('sc-multi-broken');
  try {
    makeEventsRoot(gold);
    const run = runCli(['--root=g', '--root=z', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `g=${gold},z=${broken}` });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.envelope.projects.length, 2);
    const goldProject = run.envelope.projects.find((p: Record<string, any>) => p.projectId === 'proj-demo-alpha');
    assert.equal(goldProject.modelCards.length, 7, 'healthy project unaffected');
    const brokenDiags = diagnosticsOf(run.envelope).filter((d) => d.projectId !== 'proj-demo-alpha');
    assert.ok(brokenDiags.some((d) => d.reason === 'project_config_unreadable'));
    assert.ok(brokenDiags.some((d) => d.reason === 'model_projection_skipped'));
    for (const d of brokenDiags) assert.ok(typeof d.projectId === 'string' && d.projectId !== '');
  } finally {
    rmSync(gold, { recursive: true, force: true });
    rmSync(broken, { recursive: true, force: true });
  }
});

test('M3 out-of-tree symlink material is skipped, never read', () => {
  const dir = mkTmpDir('sc-symlink');
  const outside = mkTmpDir('sc-symlink-outside');
  try {
    write(join(dir, '.flow.json'), '{"project":"sym","kit":{"path":"k","version":"v"}}');
    mkdirSync(join(dir, 'docs/engineering/evidence'), { recursive: true });
    write(join(outside, 'poison.jsonl'), '{"schemaVersion":1,"runId":"POISON-RUN","taskId":"X","role":"builder","at":"2026-11-10T09:00:00Z","attempt":1,"exitCode":0,"failure":"none","delivered":true,"ok":true,"durationMs":1,"agent":"claude","modelName":"synth-x","effort":"high"}');
    symlinkSync(join(outside, 'poison.jsonl'), join(dir, 'docs/engineering/evidence/agent-runs.jsonl'));
    const run = runCli(['--root=s', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `s=${dir}` });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(!JSON.stringify(run.envelope).includes('POISON-RUN'), 'symlinked material outside the root is never opened');
    assert.ok(diag(run.envelope, 'ledger_unreadable'), 'skipping is disclosed, not silent');
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test('M3 the scan writes nothing: tree digests identical before and after', () => {
  const dir = mkTmpDir('sc-readonly');
  try {
    makeBetaRoot(dir);
    const before = treeDigest(dir);
    const run = runCli(['--root=b', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `b=${dir}` });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(treeDigest(dir), before, 'scanned content and layout must be untouched');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// M4 — drill-down, unknown vs 0, reproducibility, disable keeps A2
// ---------------------------------------------------------------------------

test('M4 fixed snapshot reproduces byte-identically on both entries', () => {
  const dir = mkTmpDir('sc-repro');
  try {
    makeEventsRoot(dir);
    const env = { FLOW_SCORECARD_ROOTS: `g=${dir}` };
    const a = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`], env);
    const b = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`], env);
    assert.equal(a.stdout, b.stdout, 'same input + same asOf must be byte-identical');
    assert.equal(a.envelope.snapshotId, GOLD_EXPECTED.snapshotId);
    const mcp = mcpTool('flow_scorecard', { roots: ['g'], asOf: GOLD_AS_OF }, env);
    assert.deepEqual(JSON.parse(mcp.result.content[0].text), a.envelope);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M4 every disclosed sample ref drills to an evidence entry; unknown stays distinct from real 0', () => {
  const dir = mkTmpDir('sc-drill');
  try {
    makeEventsRoot(dir);
    const run = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `g=${dir}` });
    assert.equal(run.status, 0, run.stderr);
    const ids = new Set(run.envelope.evidence.map((e: Record<string, any>) => e.id));
    for (const card of run.envelope.projects[0].modelCards) {
      for (const m of card.metrics) {
        for (const id of m.evidenceIds) assert.ok(ids.has(id), `card ${card.cardId} metric ${m.metricId} references missing evidence ${id}`);
        assert.equal(m.unknownSampleRefs.length, m.nUnknown);
      }
      for (const c of card.cost) for (const id of c.evidenceIds) assert.ok(ids.has(id));
    }
    for (const row of run.envelope.projects[0].leadBatches) {
      for (const m of row.metrics) for (const id of m.evidenceIds) assert.ok(ids.has(id), `batch ${row.batchId} references missing evidence ${id}`);
      for (const r of row.modelFitReviews) for (const id of r.evidenceIds) assert.ok(ids.has(id));
    }
    // numerator drill: sampleRefs (tasks) <-> numerator count <-> evidence (runs).
    const b1 = cardById(run.envelope, 'MC-B1');
    const delivery = metric(b1, 'delivery_rate');
    assert.equal(delivery.numerator, delivery.sampleRefs.length);
    assert.ok(delivery.evidenceIds.every((id: string) => id.startsWith('E-run-')), 'delivery evidence points at agent runs');
    assert.ok(delivery.numerator > 0 && delivery.denominator > 0);
    // unknown vs real 0: MC-B4 declared-only → ratios null (enumerated), counts 0.
    const b4 = cardById(run.envelope, 'MC-B4');
    assert.equal(metric(b4, 'delivery_rate').value, null);
    assert.equal(metric(b4, 'rework_rounds').value, 0);
    assert.equal(metric(b4, 'rework_rounds').state, 'known');
    assert.match(metric(b4, 'delivery_rate').reason, /full enumeration/);
    assert.deepEqual(metric(b1, 'delivery_rate').unknownSampleRefs, ['T-B09', 'T-B11']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M4 disabling the new entries keeps the A2 project-status entry intact', () => {
  const scDir = mkTmpDir('sc-disable-sc');
  const a2Dir = mkTmpDir('sc-disable-a2');
  try {
    makeEventsRoot(scDir);
    write(join(a2Dir, '.flow.json'), '{"project":"a2keep","kit":{"path":"k","version":"v"}}');
    mkdirSync(join(a2Dir, 'docs/engineering/tasks'), { recursive: true });
    const env = { FLOW_SCORECARD_DISABLE: '1', FLOW_SCORECARD_ROOTS: `g=${scDir}`, FLOW_PROJECT_STATUS_ROOTS: a2Dir };
    const cli = runCli(['--root=g'], env);
    assert.equal(cli.status, 2);
    assert.match(cli.envelope.error.message, /disabled/);
    const mcpSc = mcpTool('flow_scorecard', { roots: ['g'] }, env);
    assert.equal(mcpSc.result?.isError, true);
    assert.match(mcpSc.result.content[0].text, /disabled/);
    const mcpPs = mcpTool('flow_project_status', { root: [a2Dir] }, env);
    assert.equal(mcpPs.result?.isError, undefined, 'A2 tool must still work while scorecard is disabled');
    const a2Envelope = JSON.parse(mcpPs.result.content[0].text) as Record<string, any>;
    assert.equal(a2Envelope.schema, 'project-status.v1');
    assert.ok(a2Envelope.projects.length >= 1);
  } finally {
    rmSync(scDir, { recursive: true, force: true });
    rmSync(a2Dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// M6 — pre-join checklist: L-audit P3-3 and M-audit P3-B synthetic cases
// ---------------------------------------------------------------------------

function minimalEventsDoc(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    project: { projectId: 'proj-synth', name: 'synth' },
    config: { asOf: GOLD_AS_OF, windowFrom: '2026-11-04T00:00:00Z', windowTo: '2026-12-04T00:00:00Z', rankingMinN: 10, metricPolicyVersion: 'scorecard-metrics.v1' },
    declaredIdentities: [{ role: 'builder', agent: 'claude', requestedModel: 'synth-x', effort: 'high', cardId: 'MC-1' }],
    batches: [],
    agentRuns: [{ runId: 'r1', taskId: 'T-1', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-11-10T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1' }],
    runObservations: [],
    reworkEvents: [],
    adjudications: [],
    findings: [],
    missedFindings: [],
    budgets: [],
    decisions: [],
    modelFitReviews: [],
    ...overrides,
  };
}

test('M6 P3-3 (L audit): fit reviews of an unattributed batch stay visible', () => {
  const dir = mkTmpDir('sc-fit');
  try {
    const doc = minimalEventsDoc({
      batches: [{ batchId: 'OB-X', leadId: null, leadAttributionVerifiable: false }],
      modelFitReviews: [
        { fitId: 'FIT-X1', batchId: 'OB-X', taskId: 'T-1', fit: 'not_fit', preDispatchConstraints: ['budget_minutes'], independentlyReviewed: true },
        { fitId: 'FIT-X2', batchId: 'OB-X', taskId: 'T-1', fit: 'fit', preDispatchConstraints: [], independentlyReviewed: false, source: 'lead_self_report' },
      ],
      decisions: [{ decisionId: 'DEC-P1', batchId: 'OB-X', materialReadyAt: '2026-11-20T00:00:00Z', escalatedAt: null, decidedAt: null, decider: null, needs: 'user', blocking: true }],
    });
    makeEventsRoot(dir, doc);
    const run = runCli(['--root=f', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `f=${dir}` });
    assert.equal(run.status, 0, run.stderr);
    const row = run.envelope.projects[0].leadBatches.find((r: Record<string, any>) => r.batchId === 'OB-X');
    assert.equal(row.leadId, null);
    assert.equal(row.modelFitReviews.length, 2, 'unattributed must not suppress fit records (L audit P3-3)');
    assert.deepEqual(
      row.modelFitReviews.map((r: Record<string, any>) => [r.fitId, r.fit]),
      [['FIT-X1', 'not_fit'], ['FIT-X2', 'unknown']],
    );
    for (const r of row.modelFitReviews) {
      assert.equal(r.excludedByReason, 'lead_unattributed');
      assert.ok(r.requiresPreDispatchConstraints === (r.fitId === 'FIT-X1'));
    }
    assert.deepEqual(row.pendingDecisions.map((p: Record<string, any>) => p.decisionId), ['DEC-P1'], 'pending decisions stay visible too');
    assert.equal(row.pendingDecisions[0].waiting_at_asOf_minutes, 14 * 1440);
    const evidenceIds = new Set(run.envelope.evidence.map((e: Record<string, any>) => e.id));
    assert.ok(evidenceIds.has('E-fit-FIT-X1') && evidenceIds.has('E-decision-DEC-P1'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M6 P3-B: self-reported timeout observation never enters the numerator', () => {
  const dir = mkTmpDir('sc-timeout');
  try {
    const doc = minimalEventsDoc({
      runObservations: [
        { obsId: 'OBS-SELF', runId: 'r1', attempt: 1, type: 'timeout', verifiedBy: 'self_report', at: '2026-11-10T01:00:00Z' },
      ],
    });
    makeEventsRoot(dir, doc);
    const run = runCli(['--root=t', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `t=${dir}` });
    assert.equal(run.status, 0, run.stderr);
    const card = cardById(run.envelope, 'MC-1');
    assert.equal(metric(card, 'timeout_rate').numerator, 0);
    assert.equal(metric(card, 'timeout_rate').value, 0);
    assert.ok(diag(run.envelope, 'timeout_unverified_excluded'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M6 P3-G: first-verdict flag agrees with the earliest-at rule', () => {
  const dir = mkTmpDir('sc-flag');
  try {
    const doc = minimalEventsDoc({
      adjudications: [
        { adjudicationId: 'ADJ-LATE', taskId: 'T-1', batchId: null, verdict: 'ACCEPTED', firstVerdictOfTask: true, at: '2026-11-12T00:00:00Z', byRole: 'auditor', sourceBlob: 'b2', worktreeId: 'wt-1' },
        { adjudicationId: 'ADJ-EARLY', taskId: 'T-1', batchId: null, verdict: 'CHANGES_REQUESTED', firstVerdictOfTask: false, at: '2026-11-10T00:00:00Z', byRole: 'auditor', sourceBlob: 'b1', worktreeId: 'wt-1' },
      ],
    });
    makeEventsRoot(dir, doc);
    const run = runCli(['--root=k', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `k=${dir}` });
    assert.equal(run.status, 0, run.stderr);
    const card = cardById(run.envelope, 'MC-1');
    const firstPass = metric(card, 'first_pass_rate');
    assert.equal(firstPass.numerator, 0, 'earliest verdict (CR) decides, regardless of the input flag');
    assert.equal(firstPass.denominator, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// PF-OBS-01B1-FIX — narrow regression of the three audit-confirmed P2 defects.
// Each test reproduces the auditor's counterexample and must be RED on the
// unfixed (parent 0a4a6e7) source, GREEN after the fix.
// ---------------------------------------------------------------------------

/** Read the snapshot a cursor is bound to (the cursor is opaque base64url JSON). */
function cursorSnapshotId(cursor: string): string {
  const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { snapshotId?: unknown };
  return typeof decoded.snapshotId === 'string' ? decoded.snapshotId : '';
}

function usageCost(amount: number | null, currency: string, kind: unknown, priceCredential: boolean): Record<string, unknown> {
  return { tokensIn: 100, tokensOut: 50, tokensTotal: 150, cost: { amount, currency, kind }, priceCredential };
}

// F1 — the cursor-bound snapshot and the envelope snapshotId must both be ordered
// by projectId, not by the (unrelated) authorized-root id order.
test('F1 multi-project pagination: cursor and envelope snapshotId both follow projectId order', () => {
  const dirZ = mkTmpDir('sc-f1-zzz');
  const dirA = mkTmpDir('sc-f1-aaa');
  try {
    // Authorized-root ids sort a,b; projectIds sort proj-aaa (root b) before proj-zzz (root a).
    const docZ = minimalEventsDoc({
      project: { projectId: 'proj-zzz', name: 'Z' },
      agentRuns: [{ runId: 'r-z1', taskId: 'T-Z1', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-11-10T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1' }],
    });
    const docA = minimalEventsDoc({
      project: { projectId: 'proj-aaa', name: 'A' },
      agentRuns: [
        { runId: 'r-a1', taskId: 'T-A1', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-11-11T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1' },
        { runId: 'r-a2', taskId: 'T-A2', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-11-12T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1' },
      ],
    });
    makeEventsRoot(dirZ, docZ);
    makeEventsRoot(dirA, docA);
    const env = { FLOW_SCORECARD_ROOTS: `a=${dirZ},b=${dirA}`, FLOW_SCORECARD_PAGE: '1' };
    const first = runCli(['--root=a', '--root=b', `--as-of=${GOLD_AS_OF}`], env);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(first.envelope.projects.map((p: Record<string, any>) => p.projectId), ['proj-aaa', 'proj-zzz'], 'envelope projects are ordered by projectId');
    assert.equal(typeof first.envelope.nextCursor, 'string', 'first page hands back a cursor');
    assert.equal(cursorSnapshotId(first.envelope.nextCursor), first.envelope.snapshotId, 'cursor binds the same snapshot the envelope reports');
    // The bug validated the cursor against a root-id-ordered snapshot, so page 2 was
    // falsely reported expired whenever the two orders differ. It must succeed now.
    const second = runCli(['--root=a', '--root=b', `--as-of=${GOLD_AS_OF}`, `--cursor=${first.envelope.nextCursor}`], env);
    assert.equal(second.status, 0, `page 2 must not be falsely expired: ${second.stdout.slice(0, 600)} ${second.stderr.slice(0, 600)}`);
    assert.equal(second.envelope.snapshotId, first.envelope.snapshotId);
    const overlap = second.envelope.evidence.filter((e: Record<string, any>) => first.envelope.evidence.some((f: Record<string, any>) => f.id === e.id));
    assert.equal(overlap.length, 0, 'pages never repeat rows');
  } finally {
    rmSync(dirZ, { recursive: true, force: true });
    rmSync(dirA, { recursive: true, force: true });
  }
});

// F2 — offset config timestamps must be normalized to canonical Z before they
// become the effective asOf/window, otherwise coverage and the cards disagree.
test('F2 offset config times normalize before entering asOf/window', () => {
  const dir = mkTmpDir('sc-f2');
  try {
    // config uses +08:00 offsets; the edge run sits just past the window-end instant (00:00Z).
    const doc = minimalEventsDoc({
      config: { asOf: '2026-12-04T08:00:00+08:00', windowFrom: '2026-11-04T08:00:00+08:00', windowTo: '2026-12-04T08:00:00+08:00', rankingMinN: 10, metricPolicyVersion: 'scorecard-metrics.v1' },
      agentRuns: [
        { runId: 'r-in', taskId: 'T-IN', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-12-01T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1' },
        { runId: 'r-edge', taskId: 'T-EDGE', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-12-04T00:30:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1' },
      ],
    });
    makeEventsRoot(dir, doc);
    const env = { FLOW_SCORECARD_ROOTS: `f=${dir}` };
    // No --as-of: the effective asOf comes from config and must be normalized to canonical Z.
    const run = runCli(['--root=f'], env);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.envelope.asOf, '2026-12-04T00:00:00Z', 'config asOf normalized from +08:00 to canonical Z');
    const project = run.envelope.projects[0];
    assert.equal(project.window.to, '2026-12-04T00:00:00Z', 'window.to carried into the envelope is canonical');
    assert.match(project.window.from, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    // coverage and the model denominator must agree: only T-IN is inside [from, to).
    assert.equal(project.coverage.tasksObserved, 1, 'the +00:30Z edge run falls outside the normalized window; coverage no longer over-counts');
    assert.ok(diag(run.envelope, 'out_of_window'), 'the excluded edge run is disclosed, not silently dropped');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// F3 — a non-canonical cost.kind (case, whitespace, out-of-enum) must be trimmed
// and downgraded so that no estimate ever enters the actual payment total.
test('F3 non-canonical cost kinds are trimmed and never enter the actual totals', () => {
  const dir = mkTmpDir('sc-f3');
  try {
    const doc = minimalEventsDoc({
      agentRuns: [
        { runId: 'r-est', taskId: 'T-EST', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-11-20T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1', usage: usageCost(7, 'USD', '  estimated  ', true) },
        { runId: 'r-cap', taskId: 'T-CAP', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-11-20T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1', usage: usageCost(9, 'USD', 'ESTIMATED', true) },
        { runId: 'r-enum', taskId: 'T-ENUM', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-11-20T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1', usage: usageCost(4, 'USD', 'quoted', true) },
        { runId: 'r-act', taskId: 'T-ACT', role: 'builder', agent: 'claude', modelName: 'synth-x', effort: 'high', attempt: 1, at: '2026-11-20T00:00:00Z', exitCode: 0, failure: null, durationMs: 60000, delivered: true, ok: true, worktreeId: 'wt-1', usage: usageCost(3, 'USD', 'actual', true) },
      ],
    });
    makeEventsRoot(dir, doc);
    const res = runCli(['--root=x', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `x=${dir}` });
    assert.equal(res.status, 0, res.stderr);
    const card = cardById(res.envelope, 'MC-1');
    const usd = card.cost.find((c: Record<string, any>) => c.currency === 'USD');
    assert.equal(usd.value, 3, 'only the canonical actual 3.0 survives; trimmed/cased/out-of-enum kinds never enter the sum');
    assert.ok(diag(res.envelope, 'estimated_cost_not_aggregated'), 'canonical (trimmed) estimated is still disclosed as not-aggregated');
    const nonActual = diag(res.envelope, 'non_actual_cost_not_aggregated');
    assert.ok(nonActual, 'case/whitespace/out-of-enum non-actual kinds are disclosed');
    assert.deepEqual(nonActual.refs, ['r-cap', 'r-enum']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

