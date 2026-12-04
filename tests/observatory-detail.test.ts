/**
 * PF-OBS-01A4 — observatory detail adapter contract tests (builder D1).
 *
 * The adapter is the lazy standalone-detail entry: it serves document bodies ONLY for
 * (docId, revision, locator) tuples that the frozen project-status.v1 index carries over
 * explicit authorized roots. Judgements stay in src/core/project-status.ts; this module
 * orchestrates reads (L-001: the card index and the detail body resolve through the same
 * envelope; L-002: no second copy of any freshness/batch decision lives here).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const DETAIL = join(ROOT, 'plugin/observatory-detail.mjs');
const TEST_HOME = join(mkdtempSync(join(tmpdir(), 'flow-a4d-home-')), 'home');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function write(p: string, text: string): void {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text, 'utf8');
}

function runDetail(args: string[], env: Record<string, string> = {}): RunResult {
  const result = spawnSync(process.execPath, [DETAIL, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, PROJECT_FLOW_CLI: CLI, FLOW_HOME: TEST_HOME, ...env },
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function runIndex(root: string): Record<string, any> {
  const result = spawnSync(process.execPath, [CLI, 'project-status', `--root=${root}`, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, FLOW_HOME: TEST_HOME },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout) as Record<string, any>;
}

const PLAN_V1 = [
  '---',
  'title: P1',
  'doc_type: plan',
  'status: ACTIVE',
  'owner: t',
  'last_verified: 2026-12-01',
  'verified_against: HEAD',
  '---',
  '# P1',
  '',
  '## 步骤 A',
  'first step',
  '',
  '## 步骤 B',
  'second step [doc](https://example.com/a) ![pic](https://example.com/i.png)',
  '',
].join('\n');

const PLAN_ACTIVE = [
  '---',
  'title: active content probe',
  'doc_type: plan',
  'status: ACTIVE',
  'owner: t',
  'last_verified: 2026-12-01',
  'verified_against: HEAD',
  '---',
  '# active',
  '<script>alert(1)</script>',
  '<iframe src="https://evil.example/frame"></iframe>',
  'click [here](javascript:alert(1)) and <a href="data:text/html,<b>x</b>">data</a>',
].join('\n');

const RECEIPT_DIRTY = [
  '---',
  'title: 交付-T1',
  'doc_type: delivery_receipt',
  'status: DONE',
  'owner: builder',
  'last_verified: 2026-12-02',
  'verified_against: HEAD',
  '---',
  '',
  '# r',
  '',
  '## 验证证据',
  'commit-marker-v1',
  '',
].join('\n');

const RECEIPT_DIRTY_V2 = RECEIPT_DIRTY.replace('commit-marker-v1', 'commit-marker-v2-dirty');

interface Fixture {
  ws: string;
  proj: string;
  secretFile: string;
}

function makeFixture(): Fixture {
  const ws = mkdtempSync(join(tmpdir(), 'flow-a4d-'));
  const outside = mkdtempSync(join(tmpdir(), 'flow-a4d-out-'));
  const proj = join(ws, 'proj');
  write(join(proj, '.flow.json'), JSON.stringify({ project: 'proj', kit: { path: '/kit', version: 'v4.6' } }));
  write(join(proj, 'docs/engineering/plans/P1.md'), PLAN_V1);
  write(join(proj, 'docs/engineering/plans/active.md'), PLAN_ACTIVE);
  write(join(proj, 'docs/engineering/plans/token-plan.md'), '# token plan\nnothing to load\n');
  write(join(proj, 'docs/engineering/tasks/交付-T1.md'), RECEIPT_DIRTY);
  write(join(proj, 'docs/engineering/evidence/a4-note.md'), '# evidence note\nbody of evidence\n');
  const secretFile = join(outside, 'secret-target.md');
  write(secretFile, 'TOP-SECRET-OUT-OF-ROOT\n');
  git(proj, ['init', '-q', '-b', 'main']);
  git(proj, ['config', 'user.email', 't@example.invalid']);
  git(proj, ['config', 'user.name', 't']);
  git(proj, ['add', '-A']);
  git(proj, ['commit', '-q', '-m', 'base']);
  // symlink planted after the base commit: never followed, never indexed
  symlinkSync(secretFile, join(proj, 'docs/engineering/plans/link-to-secret.md'));
  return { ws, proj, secretFile };
}

function cleanup(...dirs: string[]): void {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

function formulaDocId(relPath: string, revision: string): string {
  return 'doc-' + sha256(relPath + '#' + revision).slice(0, 10);
}

function docFor(envelope: Record<string, any>, relPath: string): { doc: Record<string, any>; project: Record<string, any> } {
  for (const project of envelope.projects as Array<Record<string, any>>) {
    for (const doc of project.documents as Array<Record<string, any>>) {
      if (doc.relPath === relPath) return { doc, project };
    }
  }
  throw new Error(`fixture: ${relPath} not indexed`);
}

// ---------------------------------------------------------------------------
// D1 — happy path through the live index (same envelope the card uses)
// ---------------------------------------------------------------------------

test('D1: body served for an indexed docId; revision/locator equal the envelope evidence fields (L-001)', () => {
  const { ws, proj } = makeFixture();
  try {
    const envelope = runIndex(ws);
    const { doc, project } = docFor(envelope, 'docs/engineering/plans/P1.md');
    const evidence = (envelope.evidence as Array<Record<string, any>>).find(
      (item) => item.docId === doc.docId && item.projectId === project.projectId,
    );
    assert.ok(evidence, 'document evidence item exists');
    assert.equal(evidence.revision, sha256(PLAN_V1));

    const r = runDetail(['get', `--root=${ws}`, `--doc=${doc.docId}`]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const data = JSON.parse(r.stdout) as Record<string, any>;
    assert.equal(data.schemaVersion, 1);
    assert.equal(data.schema, 'observatory-detail.v1');
    assert.equal(data.ok, true);
    assert.equal(data.document.docId, doc.docId);
    assert.equal(data.document.relPath, 'docs/engineering/plans/P1.md');
    assert.equal(data.document.category, 'plans');
    assert.equal(data.document.revision, evidence.revision, 'detail revision == indexed revision (one index)');
    assert.equal(data.document.locator, evidence.locator, 'detail locator == indexed locator (one index)');
    assert.equal(data.body, PLAN_V1);
    assert.equal(data.source.kind, 'working-copy');
    assert.equal(data.snapshotId, envelope.snapshotId);
    assert.equal(data.snapshotStale, false);
    assert.equal(data.retained.projectId, project.projectId);
    assert.equal(data.document.projectId, project.projectId);
    // deterministic (no clock): a second run is byte-identical
    const r2 = runDetail(['get', `--root=${ws}`, `--doc=${doc.docId}`]);
    assert.equal(r2.stdout, r.stdout);
  } finally {
    cleanup(ws, dirname(proj));
  }
});

// ---------------------------------------------------------------------------
// D2 — receipt section locators
// ---------------------------------------------------------------------------

test('D2: indexed #sec= locator extracts the section; a tampered locator is refused', () => {
  const { ws, proj } = makeFixture();
  try {
    const envelope = runIndex(ws);
    const { doc } = docFor(envelope, 'docs/engineering/tasks/交付-T1.md');
    assert.match(String(doc.locator), /#sec=验证证据$/, 'receipt locator anchors the section');
    assert.equal(doc.category, 'tasks');

    const r = runDetail(['get', `--root=${ws}`, `--doc=${doc.docId}`, `--locator=${doc.locator}`]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const data = JSON.parse(r.stdout) as Record<string, any>;
    assert.equal(data.document.relPath, 'docs/engineering/tasks/交付-T1.md');
    assert.ok(data.section, 'section extracted');
    assert.equal(data.section.title, '验证证据');
    assert.match(data.section.text, /commit-marker-v1/);
    assert.equal(data.body, RECEIPT_DIRTY);

    const bad = runDetail(['get', `--root=${ws}`, `--doc=${doc.docId}`, '--locator=docs/engineering/tasks/交付-T1.md#sec=不存在']);
    assert.equal(bad.status, 1, bad.stdout);
    const badData = JSON.parse(bad.stdout) as Record<string, any>;
    assert.equal(badData.ok, false);
    assert.equal(badData.error.code, 'locator_mismatch');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

// ---------------------------------------------------------------------------
// D3 — out-of-scope ids and traversal are not readable
// ---------------------------------------------------------------------------

test('D3: unindexed docId → not_indexed (exit 1); malformed id/paths → input error (exit 2); no stack', () => {
  const { ws, proj } = makeFixture();
  try {
    const r = runDetail(['get', `--root=${ws}`, '--doc=doc-0000000000']);
    assert.equal(r.status, 1, r.stdout);
    const data = JSON.parse(r.stdout) as Record<string, any>;
    assert.equal(data.ok, false);
    assert.equal(data.error.code, 'not_indexed');

    for (const badDoc of ['doc-ZZZZZZZZZZ', '../../outside/x.md', '/etc/passwd', '']) {
      const bad = runDetail(['get', `--root=${ws}`, `--doc=${badDoc}`]);
      assert.equal(bad.status, 2, `input error for "${badDoc}"`);
      const parsed = JSON.parse(bad.stdout) as Record<string, any>;
      assert.equal(parsed.ok, false);
      assert.equal(parsed.error.code, 'input');
    }
    const all = runDetail(['get', `--root=${ws}`, '--doc=doc-0000000000']);
    assert.doesNotMatch(all.stdout + all.stderr, /^\s+at\s/m, 'no stack trace');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

test('D3b: symlinked document is never indexed nor readable; out-of-root target content never appears', () => {
  const { ws, proj } = makeFixture();
  try {
    const envelope = runIndex(ws);
    const link = docForOrUndefined(envelope, 'docs/engineering/plans/link-to-secret.md');
    assert.equal(link, undefined, 'symlink is skipped by the scan, never indexed');
    const diag = (envelope.diagnostics as Array<Record<string, any>>).filter((d) => d.code === 'symlink-skipped');
    assert.ok(diag.length > 0, 'symlink skip is reported');
    // no docId exists for the link → the adapter has nothing to serve; secret text must not leak
    const probe = runDetail(['get', `--root=${ws}`, '--doc=doc-1111111111']);
    assert.equal(probe.status, 1);
    assert.doesNotMatch(probe.stdout + probe.stderr, /TOP-SECRET-OUT-OF-ROOT/);
    assert.doesNotMatch(JSON.stringify(envelope), /TOP-SECRET-OUT-OF-ROOT/);
  } finally {
    cleanup(ws, dirname(proj));
  }
});

function docForOrUndefined(envelope: Record<string, any>, relPath: string): Record<string, any> | undefined {
  for (const project of envelope.projects as Array<Record<string, any>>) {
    for (const doc of project.documents as Array<Record<string, any>>) {
      if (doc.relPath === relPath) return doc;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// D4 — admitted types only; evidence and sensitive names stay metadata-only
// ---------------------------------------------------------------------------

test('D4: evidence documents are metadata-only; sensitive-looking indexed names are refused', () => {
  const { ws, proj } = makeFixture();
  try {
    const envelope = runIndex(ws);
    const { doc } = docFor(envelope, 'docs/engineering/evidence/a4-note.md');
    const r = runDetail(['get', `--root=${ws}`, `--doc=${doc.docId}`]);
    assert.equal(r.status, 1, r.stdout);
    const data = JSON.parse(r.stdout) as Record<string, any>;
    assert.equal(data.ok, false);
    assert.equal(data.error.code, 'evidence_metadata_only');
    assert.doesNotMatch(r.stdout, /body of evidence/, 'evidence body never served');

    const tok = docForOrUndefined(envelope, 'docs/engineering/plans/token-plan.md');
    assert.ok(tok, 'the scan itself may index the file; the adapter still refuses by name policy');
    const t = runDetail(['get', `--root=${ws}`, `--doc=${tok!.docId}`]);
    assert.equal(t.status, 1, t.stdout);
    const td = JSON.parse(t.stdout) as Record<string, any>;
    assert.equal(td.error.code, 'sensitive_path');
    assert.doesNotMatch(t.stdout, /nothing to load/);
  } finally {
    cleanup(ws, dirname(proj));
  }
});

// ---------------------------------------------------------------------------
// D5 — old revisions are locatable (git) or fail with an explicit error
// ---------------------------------------------------------------------------

test('D5: old (docId, revision) resolves via bounded git history; unknown revision fails explicitly', () => {
  const { ws, proj } = makeFixture();
  try {
    const envelope1 = runIndex(ws);
    const { doc: docV1 } = docFor(envelope1, 'docs/engineering/plans/P1.md');
    const revV1 = docV1.docId;
    // change the document and commit: the old docId leaves the current index
    write(join(proj, 'docs/engineering/plans/P1.md'), PLAN_V1.replace('first step', 'first step (v2)'));
    git(proj, ['add', '-A']);
    git(proj, ['commit', '-q', '-m', 'v2']);
    const envelope2 = runIndex(ws);
    const { doc: docV2 } = docFor(envelope2, 'docs/engineering/plans/P1.md');
    assert.notEqual(docV2.docId, revV1);

    const r = runDetail(['get', `--root=${ws}`, `--doc=${revV1}`, `--revision=${sha256(PLAN_V1)}`, '--locator=docs/engineering/plans/P1.md']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const data = JSON.parse(r.stdout) as Record<string, any>;
    assert.equal(data.document.relPath, 'docs/engineering/plans/P1.md');
    assert.equal(data.body, PLAN_V1, 'old revision located from git history');
    assert.equal(data.source.kind, 'git');
    assert.match(String(data.source.commit), /^[0-9a-f]{40}$/);

    const ghost = sha256('never-committed-content');
    const ghostDoc = 'doc-' + sha256('docs/engineering/plans/P1.md#' + ghost).slice(0, 10);
    const bad = runDetail(['get', `--root=${ws}`, `--doc=${ghostDoc}`, `--revision=${ghost}`, '--locator=docs/engineering/plans/P1.md']);
    assert.equal(bad.status, 1, bad.stdout);
    const bd = JSON.parse(bad.stdout) as Record<string, any>;
    assert.equal(bd.ok, false);
    assert.equal(bd.error.code, 'revision_unlocatable');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

// ---------------------------------------------------------------------------
// D6 — non-ASCII dirty receipt (A3-FIX scenario re-verified through the index)
// ---------------------------------------------------------------------------

test('D6: non-ASCII dirty receipt projects unknown freshness and its body is still served with drift facts', () => {
  const { ws, proj } = makeFixture();
  try {
    write(join(proj, 'docs/engineering/tasks/交付-T1.md'), RECEIPT_DIRTY_V2);
    const envelope = runIndex(ws);
    const { doc } = docFor(envelope, 'docs/engineering/tasks/交付-T1.md');
    assert.equal(doc.freshness.state, 'unknown', 'dirty non-ASCII file must be unknown, never current (FOLLOWUP F2 shape)');
    assert.equal(doc.freshness.value, null, 'undecidable freshness carries no value (FOLLOWUP F2 shape)');
    assert.match(String(doc.freshness.reason), /uncommitted/);

    const r = runDetail(['get', `--root=${ws}`, `--doc=${doc.docId}`]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const data = JSON.parse(r.stdout) as Record<string, any>;
    assert.equal(data.body, RECEIPT_DIRTY_V2);
    assert.equal(data.document.revision, sha256(RECEIPT_DIRTY_V2));
    // the adapter maps an undecidable Fact to the tri-state string 'unknown' — never null/empty
    assert.equal(data.document.freshness, 'unknown', 'detail view exposes unknown as a string (F2 adapter caliber)');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

// ---------------------------------------------------------------------------
// D7 — active content / external resources are local metadata only
// ---------------------------------------------------------------------------

test('D7: active content and external resources are flagged, never fetched; body stays verbatim', () => {
  const { ws, proj } = makeFixture();
  try {
    const envelope = runIndex(ws);
    const { doc } = docFor(envelope, 'docs/engineering/plans/active.md');
    const before = sha256(readFileSync(join(proj, 'docs/engineering/plans/active.md'), 'utf8'));
    const r = runDetail(['get', `--root=${ws}`, `--doc=${doc.docId}`]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const data = JSON.parse(r.stdout) as Record<string, any>;
    assert.equal(data.body, PLAN_ACTIVE, 'body is returned verbatim (not rewritten)');
    assert.equal(data.activeContent.htmlActiveElements, true);
    assert.equal(data.activeContent.externalLinks, 0);
    assert.ok(data.activeContent.remoteImages >= 0);
    assert.equal(data.activeContent.renderHint, 'inert');
    const after = sha256(readFileSync(join(proj, 'docs/engineering/plans/active.md'), 'utf8'));
    assert.equal(after, before, 'adapter never writes');
    // the adapter module must not import any network stack nor fetch
    const source = readFileSync(DETAIL, 'utf8');
    assert.doesNotMatch(source, /node:(http|https|net|dns|tls)/, 'no network modules');
    assert.doesNotMatch(source, /\bfetch\s*\(/, 'no fetch');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

// ---------------------------------------------------------------------------
// D8 — retained keys (project/batch/filter + snapshotId) across a stale snapshot
// ---------------------------------------------------------------------------

test('D8: stale snapshotId keeps retention keys and reports staleness instead of mixing content', () => {
  const { ws, proj } = makeFixture();
  try {
    const envelope = runIndex(ws);
    const { doc, project } = docFor(envelope, 'docs/engineering/plans/P1.md');
    const r = runDetail([
      'get',
      `--root=${ws}`,
      `--doc=${doc.docId}`,
      '--snapshot-id=0000000000000000',
      `--project-id=${project.projectId}`,
      '--batch=B9',
    ]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const data = JSON.parse(r.stdout) as Record<string, any>;
    assert.equal(data.snapshotId, envelope.snapshotId, 'served content binds the CURRENT snapshot');
    assert.equal(data.snapshotStale, true);
    assert.equal(data.retained.snapshotIdRequested, '0000000000000000');
    assert.equal(data.retained.projectId, project.projectId);
    assert.equal(data.retained.batch, 'B9');

    // wrong project filter: the doc exists in the index but not under that project → not_indexed
    const wrong = runDetail(['get', `--root=${ws}`, `--doc=${doc.docId}`, '--project-id=prj-0000000000']);
    assert.equal(wrong.status, 1, wrong.stdout);
    assert.equal((JSON.parse(wrong.stdout) as Record<string, any>).error.code, 'not_indexed');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

// ---------------------------------------------------------------------------
// D9 — input surface: roots are explicit, malformed values exit 2 without a stack
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// FX — PF-OBS-01A4-FIX / audit F-01: the out-of-index (relPath, revision)
// fallback must re-run the SAME policyGate as the indexed hit path before
// returning any content. Probes P-EV-CURRENT / P-EV-OLD / P-TOK-OLD are the
// auditor's three reproduced bypasses, captured as permanent regressions.
// ---------------------------------------------------------------------------

const EV_CURRENT = '# evidence note\nEVIDENCE-BODY-CURRENT must stay metadata-only\n';
const EV_OLD = '# evidence changed\nEVIDENCE-BODY-OLD historical revision\n';
const EV_NEW = '# evidence changed\nEVIDENCE-BODY-NEW current revision\n';
const TOK_V1 = '# token plan\nSECRET-TOKEN-BODY-V1 rotated away\n';
const TOK_V2 = '# token plan\nSECRET-TOKEN-BODY-V2 current\n';
const RECEIPT_T2_V1 = [
  '---',
  'title: 交付-T2',
  'doc_type: delivery_receipt',
  'status: DONE',
  'owner: t',
  'last_verified: 2026-12-01',
  'verified_against: HEAD',
  '---',
  '',
  '# t2',
  'control-marker-v1',
  '',
].join('\n');
const RECEIPT_T2_V2 = RECEIPT_T2_V1.replace('control-marker-v1', 'control-marker-v2');

/**
 * Two-commit fixture: evidence current (never touched), evidence changed (v1→v2),
 * sensitive-named plan (v1→v2) and an admitted tasks receipt (v1→v2) as control.
 * The scanner never opens evidence bodies, so the (relPath, content-sha) formula
 * docId is always out-of-index for evidence — exactly the audit probe shape.
 */
function makePolicyFixture(): { ws: string; proj: string } {
  const ws = mkdtempSync(join(tmpdir(), 'flow-a4fx-'));
  const proj = join(ws, 'proj');
  write(join(proj, '.flow.json'), JSON.stringify({ project: 'proj', kit: { path: '/kit', version: 'v4.6' } }));
  write(join(proj, 'docs/engineering/plans/P1.md'), PLAN_V1);
  write(join(proj, 'docs/engineering/plans/token-plan.md'), TOK_V1);
  write(join(proj, 'docs/engineering/evidence/note.md'), EV_CURRENT);
  write(join(proj, 'docs/engineering/evidence/changed.md'), EV_OLD);
  write(join(proj, 'docs/engineering/tasks/交付-T2.md'), RECEIPT_T2_V1);
  git(proj, ['init', '-q', '-b', 'main']);
  git(proj, ['config', 'user.email', 't@example.invalid']);
  git(proj, ['config', 'user.name', 't']);
  git(proj, ['add', '-A']);
  git(proj, ['commit', '-q', '-m', 'v1']);
  write(join(proj, 'docs/engineering/plans/P1.md'), PLAN_V1.replace('first step', 'first step (v2)'));
  write(join(proj, 'docs/engineering/plans/token-plan.md'), TOK_V2);
  write(join(proj, 'docs/engineering/evidence/changed.md'), EV_NEW);
  write(join(proj, 'docs/engineering/tasks/交付-T2.md'), RECEIPT_T2_V2);
  git(proj, ['add', '-A']);
  git(proj, ['commit', '-q', '-m', 'v2']);
  return { ws, proj };
}

function runOutIndexProbe(ws: string, relPath: string, revision: string): { status: number; stdout: string; stderr: string; data: Record<string, any> } {
  const r = runDetail([
    'get',
    `--root=${ws}`,
    `--doc=${formulaDocId(relPath, revision)}`,
    `--revision=${revision}`,
    `--locator=${relPath}`,
  ]);
  let data: Record<string, any>;
  try {
    data = JSON.parse(r.stdout) as Record<string, any>;
  } catch {
    data = {};
  }
  return { status: r.status ?? -1, stdout: r.stdout, stderr: r.stderr, data };
}

test('FX1 (audit P-EV-CURRENT): evidence CURRENT body via the out-of-index fallback is refused, not served', () => {
  const { ws, proj } = makePolicyFixture();
  try {
    const p = runOutIndexProbe(ws, 'docs/engineering/evidence/note.md', sha256(EV_CURRENT));
    assert.equal(p.status, 1, `probe exit=${p.status} ok=${p.data.ok} leaked=${p.stdout.includes('EVIDENCE-BODY-CURRENT')}`);
    assert.equal(p.data.ok, false);
    assert.equal(p.data.error.code, 'evidence_metadata_only', `code=${p.data.error?.code}`);
    assert.doesNotMatch(p.stdout, /EVIDENCE-BODY-CURRENT/, 'evidence body never served through the fallback');
    assert.doesNotMatch(p.stdout + p.stderr, /^\s+at\s/m, 'no stack');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

test('FX2 (audit P-EV-OLD): evidence HISTORICAL body via the out-of-index fallback is refused, not served', () => {
  const { ws, proj } = makePolicyFixture();
  try {
    const p = runOutIndexProbe(ws, 'docs/engineering/evidence/changed.md', sha256(EV_OLD));
    assert.equal(p.status, 1, `probe exit=${p.status} ok=${p.data.ok} leaked=${p.stdout.includes('EVIDENCE-BODY-OLD')}`);
    assert.equal(p.data.ok, false);
    assert.equal(p.data.error.code, 'evidence_metadata_only', `code=${p.data.error?.code}`);
    assert.doesNotMatch(p.stdout, /EVIDENCE-BODY-OLD/, 'historical evidence body never served');
    assert.doesNotMatch(p.stdout + p.stderr, /^\s+at\s/m, 'no stack');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

test('FX3 (audit P-TOK-OLD): sensitive-named historical body via the out-of-index fallback is refused', () => {
  const { ws, proj } = makePolicyFixture();
  try {
    const p = runOutIndexProbe(ws, 'docs/engineering/plans/token-plan.md', sha256(TOK_V1));
    assert.equal(p.status, 1, `probe exit=${p.status} ok=${p.data.ok} leaked=${p.stdout.includes('SECRET-TOKEN-BODY-V1')}`);
    assert.equal(p.data.ok, false);
    assert.equal(p.data.error.code, 'sensitive_path', `code=${p.data.error?.code}`);
    assert.doesNotMatch(p.stdout, /SECRET-TOKEN-BODY/, 'sensitive body never served');
    assert.doesNotMatch(p.stdout + p.stderr, /^\s+at\s/m, 'no stack');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

test('FX4 (control): the same fallback still serves an admitted tasks document from git history after the gate', () => {
  const { ws, proj } = makePolicyFixture();
  try {
    const p = runOutIndexProbe(ws, 'docs/engineering/tasks/交付-T2.md', sha256(RECEIPT_T2_V1));
    assert.equal(p.status, 0, `control exit=${p.status} code=${p.data.error?.code ?? '-'} ${p.data.error?.message ?? ''}`);
    assert.equal(p.data.ok, true);
    assert.equal(p.data.body, RECEIPT_T2_V1, 'admitted historical body still served');
    assert.equal(p.data.source.kind, 'git');
    assert.equal(p.data.document.category, 'tasks');
  } finally {
    cleanup(ws, dirname(proj));
  }
});

test('D9: no root (env cleared) and malformed values exit 2 with the error envelope and no stack', () => {
  const { ws, proj } = makeFixture();
  try {
    const noRoot = runDetail(['get', '--doc=doc-0000000000'], { FLOW_PROJECT_STATUS_ROOTS: '' });
    assert.equal(noRoot.status, 2, noRoot.stdout);
    assert.equal((JSON.parse(noRoot.stdout) as Record<string, any>).error.code, 'input');
    assert.doesNotMatch(noRoot.stdout + noRoot.stderr, /^\s+at\s/m);

    const cases = [
      ['get', `--root=${ws}`, '--doc=doc-0000000000', '--revision=zzz'],
      ['get', `--root=${ws}`, '--doc=doc-0000000000', '--snapshot-id=short'],
      ['get', `--root=/nonexistent-flow-a4d`, '--doc=doc-0000000000'],
      ['get', `--root=${ws}`, '--doc=doc-0000000000', '--unknown-flag=1'],
      ['get', `--root=${ws}`],
      ['bogus-sub', `--root=${ws}`],
    ];
    for (const args of cases) {
      const r = runDetail(args);
      assert.equal(r.status, 2, `${args.join(' ')} → ${r.stdout}`);
      const data = JSON.parse(r.stdout) as Record<string, any>;
      assert.equal(data.ok, false);
      assert.equal(data.error.code, 'input');
      assert.doesNotMatch(r.stdout + r.stderr, /^\s+at\s/m, `no stack for ${args.join(' ')}`);
    }
  } finally {
    cleanup(ws, dirname(proj));
  }
});
