import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileRoleView } from '../src/core/role-view.ts';
import { canonicalAuthoringTaskBookDigest } from '../src/core/authoring-source-evidence.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const PLACEHOLDER = '0'.repeat(64);

// Keep every run ledger away from the developer's real $FLOW_HOME.
const FLOW_HOME = mkdtempSync(join(tmpdir(), 'flow-roleview-home-'));
process.env.FLOW_HOME = FLOW_HOME;

// Pre-change baseline hashes recorded on 17cee0b before any wiring edit.
const BASELINE_DISPATCH_PROMPT_SHA256 = 'a5bca7704ad35483731430af02e0072e892bb73d8fbf0b46afa488111c0628e3';
const BASELINE_RUN_DRY_RUN_SHA256 = '0dbb9585854a16dcc621736b1463f61897d53879f095cdabcc3f9dd5a9cc76c4';

interface CliResult { status: number | null; stdout: string; stderr: string; }

function cli(args: string[], cwd = ROOT): CliResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd, env: process.env });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Mirror shellQuote from src/commands/run.ts for the rendered node executable path. */
function normalizeDryRunExecPath(stdout: string, execPath: string): string {
  const rendered = /^[\w./:=@+-]+$/.test(execPath) ? execPath : `'${execPath.replaceAll("'", `'\\''`)}'`;
  assert.ok(stdout.includes(rendered), `dry-run preview must render the node executable path ${rendered}`);
  return stdout.replaceAll(rendered, '/usr/local/bin/node');
}

function tempDir(t: { after: (fn: () => void) => void }, prefix = 'flow-roleview-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function assertNoStack(text: string): void {
  assert.doesNotMatch(text, /\n\s+at\s+\S+\s+\(/u, text);
  assert.doesNotMatch(text, /\bTypeError:|\bReferenceError:|\bSyntaxError:/u, text);
}

function initGit(dir: string): void {
  execFileSync('git', ['init', '--quiet'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: dir });
  writeFileSync(join(dir, 'baseline.txt'), 'baseline\n');
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '--quiet', '-m', 'baseline'], { cwd: dir });
}

function bookText(id: string, sha: string): string {
  return `---\ntitle: Task ${id}\nplan_version: 1\nauthoring:\n  seat: Astra\n  output_ref: session-01/${id}/v1\n  content_sha256: ${sha}\n---\n\n# Task ${id}\n\nFixture task book body.\n`;
}

interface AuthFixture {
  dir: string;
  id: string;
  role: string;
  taskPath: string;
  bookPath: string;
  taskRaw: string;
  bookRaw: string;
  digest: string;
  task: Record<string, unknown>;
}

function writeAuthoringFixture(
  t: { after: (fn: () => void) => void },
  options: { id?: string; role?: string; withBook?: boolean } = {},
): AuthFixture {
  const dir = tempDir(t);
  const id = options.id ?? 'RV-FIX';
  const role = options.role ?? 'builder';
  const base = {
    id,
    title: `Task ${id}`,
    plan_version: 1,
    role,
    objective: 'Offline role-view wiring fixture.',
    criteria: [{ id: 'C1', statement: 'Fixture criterion.' }],
    reviewer: 'lead',
    allowed_paths: ['src/**'],
    forbidden_paths: [],
    experience: { note: 'fixture search completed' },
    doc_impact: { note: 'Fixture only; no document changes.' },
  };
  const authoringBase = { seat: 'Astra', output_ref: `session-01/${id}/v1`, content_sha256: PLACEHOLDER };
  const draftRaw = `${JSON.stringify({ ...base, authoring: authoringBase }, null, 2)}\n`;
  const placeholderBook = bookText(id, PLACEHOLDER);
  const digest = canonicalAuthoringTaskBookDigest(draftRaw, placeholderBook);
  const task = { ...base, authoring: { ...authoringBase, content_sha256: digest } };
  const taskRaw = `${JSON.stringify(task, null, 2)}\n`;
  const bookRaw = bookText(id, digest);
  const taskPath = join(dir, `${id}.task.json`);
  const bookPath = join(dir, `任务书-${id}.md`);
  writeFileSync(taskPath, taskRaw, 'utf8');
  if (options.withBook !== false) writeFileSync(bookPath, bookRaw, 'utf8');
  return { dir, id, role, taskPath, bookPath, taskRaw, bookRaw, digest, task };
}

function contractFor(
  fixture: AuthFixture,
  overrides: {
    id?: string; role?: string; planVersion?: number;
    taskSha?: string; taskLen?: number; bookSha?: string; bookLen?: number;
  } = {},
): string {
  const contract = {
    schemaVersion: 1,
    contractKind: 'project-flow-exec-contract',
    task: {
      id: overrides.id ?? fixture.id,
      title: `Task ${fixture.id}`,
      plan_version: overrides.planVersion ?? 1,
      role: overrides.role ?? fixture.role,
      objective: 'Offline role-view wiring fixture.',
    },
    sources: {
      task: {
        sha256: overrides.taskSha ?? sha256(fixture.taskRaw),
        byteLength: overrides.taskLen ?? Buffer.byteLength(fixture.taskRaw, 'utf8'),
        scope: 'complete raw task-package JSON bytes; no summarization',
      },
      book: {
        sha256: overrides.bookSha ?? sha256(fixture.bookRaw),
        byteLength: overrides.bookLen ?? Buffer.byteLength(fixture.bookRaw, 'utf8'),
        scope: 'complete raw task-book Markdown bytes including frontmatter',
      },
      integrity: {
        algorithm: 'sha256',
        digest_function: 'canonicalAuthoringTaskBookDigest',
        joint_digest: fixture.digest,
        declared_digest: fixture.digest,
        planning_digest: 'a'.repeat(64),
        planning_only_authority: false,
        legacy_planning_only_accepted: false,
        scope: 'joint authority over task package and task book',
      },
    },
    criteria: [{ id: 'C1', statement: 'Fixture criterion.' }],
    allowed_paths: ['src/**'],
    forbidden_paths: [],
    non_goals: [],
    red_lines: [],
    self_check: [],
    experience: { note: 'fixture search completed' },
    doc_impact: null,
    output_schema: null,
    estimate: null,
    delivery: null,
    receipt_obligations: {
      receipt: `docs/engineering/tasks/交付-${fixture.id}.md`,
      format: 'markdown',
      required_sections: [],
      status_values: [],
      require_commit: false,
      require_check_return: false,
      delivery_base: null,
      obligations: ['Write the receipt.'],
    },
    authoring: { content_sha256: fixture.digest },
    runtime: { taskId: fixture.id, planVersion: 1, role: fixture.role },
    stopping_rules: ['Stop on any error.'],
  };
  return `${JSON.stringify(contract, null, 2)}\n`;
}

function writeContract(fixture: AuthFixture, overrides: Parameters<typeof contractFor>[1] = {}): { path: string; raw: string } {
  const raw = contractFor(fixture, overrides);
  const path = join(fixture.dir, 'contract.json');
  writeFileSync(path, raw, 'utf8');
  return { path, raw };
}

function legacyTaskFixture(t: { after: (fn: () => void) => void }): { dir: string; taskPath: string } {
  const dir = tempDir(t);
  const taskPath = join(dir, 'legacy-task.json');
  writeFileSync(taskPath, `${JSON.stringify({
    id: 'RV-LEGACY',
    title: 'Task RV-LEGACY',
    role: 'builder',
    objective: 'Legacy task without authoring or book.',
    criteria: [{ id: 'C1', statement: 'Legacy criterion.' }],
    reviewer: 'lead',
    allowed_paths: ['src/**'],
    forbidden_paths: [],
    experience: { note: 'fixture search completed' },
    doc_impact: { note: 'Fixture only; no document changes.' },
  }, null, 2)}\n`, 'utf8');
  return { dir, taskPath };
}

const LEGACY_RECEIPT = ['---', 'title: Legacy receipt', 'doc_type: delivery_receipt', '---', '', 'Existing legacy receipt body.', ''].join('\n');

function writeFakeModels(dir: string, options: { capture?: string; sentinel?: string; receipt?: boolean } = {}): string {
  const parts: string[] = ['const fs=require("node:fs");'];
  if (options.sentinel !== undefined) {
    parts.push(`fs.writeFileSync(${JSON.stringify(options.sentinel)}, 'started');`);
  }
  if (options.capture !== undefined) {
    parts.push(`let data='';process.stdin.setEncoding('utf8');process.stdin.on('data',(chunk)=>{data+=chunk;});process.stdin.on('end',()=>{fs.writeFileSync(${JSON.stringify(options.capture)},data,'utf8');`);
    if (options.receipt === true) parts.push(`process.stdout.write(${JSON.stringify(LEGACY_RECEIPT)});`);
    parts.push('});');
  } else {
    if (options.receipt === true) parts.push(`process.stdout.write(${JSON.stringify(LEGACY_RECEIPT)});`);
    parts.push('process.stdin.resume();process.stdin.on("end",()=>{});');
  }
  const script = parts.join('');
  const modelsPath = join(dir, 'models.json');
  writeFileSync(modelsPath, `${JSON.stringify({
    schemaVersion: 1,
    executors: { fake: { command: [process.execPath, '-e', script], ...(options.receipt === true ? { receiptVia: 'stdout' } : {}) } },
    models: { fake: { executor: 'fake', model: 'fixture-model' } },
    profiles: { probe: { prefer: ['fake'] } },
  }, null, 2)}\n`, 'utf8');
  return modelsPath;
}

test('C1/C2: flow help discovers role-view and the opt-in prompt flags; role-view help is offline', () => {
  const help = cli(['help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /flow role-view compile --contract=<file> --role=<builder\|auditor\|reviewer\|ops> --out=<file>/);
  assert.match(help.stdout, /flow role-view check --contract=<file>/);
  assert.match(help.stdout, /--prompt-format=full\|role-view/);
  assert.match(help.stdout, /--exec-contract=<file>/);
  const sub = cli(['role-view', '--help']);
  assert.equal(sub.status, 0);
  assert.match(sub.stdout, /flow role-view compile/);
  assert.match(sub.stdout, /does not run models|no model|offline/i);
  const leaf = cli(['role-view', 'compile', '--help']);
  assert.equal(leaf.status, 0);
  assert.match(leaf.stdout, /--out=<file>/);
});

test('C2: role-view compile writes exact core view bytes; --json has key fields; check passes', (t) => {
  const fixture = writeAuthoringFixture(t);
  const contract = writeContract(fixture);
  const outPath = join(fixture.dir, 'view.json');
  const compiled = compileRoleView(contract.raw, 'builder');
  assert.equal(compiled.ok, true);
  assert.equal(typeof compiled.view, 'string');
  const result = cli(['role-view', 'compile', `--contract=${contract.path}`, '--role=builder', `--out=${outPath}`, '--json'], fixture.dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const json = JSON.parse(result.stdout) as Record<string, unknown>;
  assert.equal(json.schemaVersion, 1);
  assert.equal(json.ok, true);
  assert.equal(json.command, 'compile');
  assert.equal(json.role, 'builder');
  assert.equal(json.contractSha256, compiled.contractSha256);
  assert.equal(json.viewSha256, compiled.viewSha256);
  assert.equal(readFileSync(outPath, 'utf8'), compiled.view);
  assert.equal(sha256(readFileSync(outPath)), compiled.viewSha256);
  const checked = cli(['role-view', 'check', `--contract=${contract.path}`, '--role=builder', `--view=${outPath}`, '--json'], fixture.dir);
  assert.equal(checked.status, 0, checked.stderr);
  const checkedJson = JSON.parse(checked.stdout) as Record<string, unknown>;
  assert.equal(checkedJson.ok, true);
  assert.equal(checkedJson.command, 'check');
  assert.equal(checkedJson.role, 'builder');
  assert.equal(checkedJson.contractSha256, compiled.contractSha256);
  assert.equal(checkedJson.viewSha256, compiled.viewSha256);
});

test('C2: role-view exit codes, --json failures, no partial out, overwrite refusal and tampered view drift', (t) => {
  const fixture = writeAuthoringFixture(t);
  const contract = writeContract(fixture);
  const badContract = join(fixture.dir, 'bad-contract.json');
  writeFileSync(badContract, 'not json\n', 'utf8');
  const noOut = join(fixture.dir, 'never.json');
  const semantic = cli(['role-view', 'compile', `--contract=${badContract}`, '--role=builder', `--out=${noOut}`, '--json'], fixture.dir);
  assert.equal(semantic.status, 1);
  assertNoStack(semantic.stderr);
  assert.equal(existsSync(noOut), false);
  const semanticJson = JSON.parse(semantic.stdout) as Record<string, unknown>;
  assert.equal(semanticJson.ok, false);
  assert.equal(semanticJson.command, 'compile');
  assert.equal(semanticJson.role, 'builder');
  assert.equal(semanticJson.schemaVersion, 1);
  assert.equal(typeof semanticJson.contractSha256, 'string');
  assert.ok(Array.isArray(semanticJson.findings));
  assert.ok((semanticJson.findings as Array<{ code?: string }>).length > 0);
  const existing = join(fixture.dir, 'existing.json');
  writeFileSync(existing, 'sentinel\n', 'utf8');
  const refused = cli(['role-view', 'compile', `--contract=${contract.path}`, '--role=builder', `--out=${existing}`], fixture.dir);
  assert.equal(refused.status, 2);
  assertNoStack(refused.stderr);
  assert.equal(readFileSync(existing, 'utf8'), 'sentinel\n');
  const forced = cli(['role-view', 'compile', `--contract=${contract.path}`, '--role=builder', `--out=${existing}`, '--force'], fixture.dir);
  assert.equal(forced.status, 0, forced.stderr);
  assert.equal(readFileSync(existing, 'utf8'), compileRoleView(contract.raw, 'builder').view);
  const missingOut = cli(['role-view', 'compile', `--contract=${contract.path}`, '--role=builder'], fixture.dir);
  assert.equal(missingOut.status, 2);
  assertNoStack(missingOut.stderr);
  const missingFile = cli(['role-view', 'compile', `--contract=${join(fixture.dir, 'absent.json')}`, '--role=builder', `--out=${noOut}`], fixture.dir);
  assert.equal(missingFile.status, 2);
  assertNoStack(missingFile.stderr);
  assert.equal(existsSync(noOut), false);
  const viewPath = join(fixture.dir, 'view-tamper.json');
  writeFileSync(viewPath, compileRoleView(contract.raw, 'builder').view as string, 'utf8');
  const tampered = readFileSync(viewPath, 'utf8').replace('project-flow-role-view', 'project-flow-role-view-tampered');
  writeFileSync(viewPath, tampered, 'utf8');
  const drift = cli(['role-view', 'check', `--contract=${contract.path}`, '--role=builder', `--view=${viewPath}`, '--json'], fixture.dir);
  assert.equal(drift.status, 1);
  assertNoStack(drift.stderr);
  const driftJson = JSON.parse(drift.stdout) as { ok: boolean; command: string; findings: Array<{ code: string }> };
  assert.equal(driftJson.ok, false);
  assert.equal(driftJson.command, 'check');
  assert.ok(driftJson.findings.some((finding) => finding.code === 'ROLE_VIEW_DRIFT'));
  assert.equal(readFileSync(viewPath, 'utf8'), tampered);
  const badRole = cli(['role-view', 'compile', `--contract=${contract.path}`, '--role=wizard', `--out=${noOut}`, '--json'], fixture.dir);
  assert.equal(badRole.status, 1);
  assert.equal(existsSync(noOut), false);
});

test('C3/C5: dispatch full prompt matches the pre-change baseline byte-for-byte; invalid flags fail', (t) => {
  const base = cli(['dispatch', '--task=tests/fixtures/brief/valid.json']);
  assert.equal(base.status, 0, base.stderr);
  assert.equal(sha256(base.stdout), BASELINE_DISPATCH_PROMPT_SHA256);
  const explicit = cli(['dispatch', '--task=tests/fixtures/brief/valid.json', '--prompt-format=full']);
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.equal(explicit.stdout, base.stdout);
  const fixture = writeAuthoringFixture(t);
  const contract = writeContract(fixture);
  for (const bad of ['', 'bogus']) {
    const result = cli(['dispatch', `--task=${fixture.taskPath}`, `--prompt-format=${bad}`], fixture.dir);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assertNoStack(result.stderr);
  }
  const fullWithContract = cli(['dispatch', `--task=${fixture.taskPath}`, '--prompt-format=full', `--exec-contract=${contract.path}`], fixture.dir);
  assert.equal(fullWithContract.status, 2);
  assert.equal(fullWithContract.stdout, '');
  assert.match(fullWithContract.stderr, /exec-contract/);
  assertNoStack(fullWithContract.stderr);
  const implicitFullWithContract = cli(['dispatch', `--task=${fixture.taskPath}`, `--exec-contract=${contract.path}`], fixture.dir);
  assert.equal(implicitFullWithContract.status, 2);
  assertNoStack(implicitFullWithContract.stderr);
  const missing = cli(['dispatch', `--task=${fixture.taskPath}`, '--prompt-format=role-view'], fixture.dir);
  assert.equal(missing.status, 2);
  assertNoStack(missing.stderr);
});

test('C3: dispatch role-view prompt equals compileRoleView bytes on stdout and --out', (t) => {
  const fixture = writeAuthoringFixture(t);
  const contract = writeContract(fixture);
  const expected = compileRoleView(contract.raw, 'builder').view as string;
  const result = cli(['dispatch', `--task=${fixture.taskPath}`, '--prompt-format=role-view', `--exec-contract=${contract.path}`], fixture.dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, expected);
  const outPath = join(fixture.dir, 'dispatch-view.json');
  const withOut = cli(['dispatch', `--task=${fixture.taskPath}`, '--prompt-format=role-view', `--exec-contract=${contract.path}`, `--out=${outPath}`], fixture.dir);
  assert.equal(withOut.status, 0, withOut.stderr);
  assert.equal(readFileSync(outPath, 'utf8'), expected);
  assert.equal(withOut.stdout, expected);
  assert.equal(Buffer.compare(Buffer.from(withOut.stdout, 'utf8'), readFileSync(outPath)), 0);
});

test('C3: dispatch role-view rejects task/book/role/identity mismatches before writing or overwriting --out', (t) => {
  const fixture = writeAuthoringFixture(t);
  const good = writeContract(fixture);
  const outPath = join(fixture.dir, 'bound-out.json');
  writeFileSync(outPath, 'sentinel\n', 'utf8');
  const mismatches = [
    contractFor(fixture, { taskSha: 'f'.repeat(64) }),
    contractFor(fixture, { taskLen: 7 }),
    contractFor(fixture, { bookSha: 'e'.repeat(64) }),
    contractFor(fixture, { bookLen: 9 }),
    contractFor(fixture, { role: 'auditor' }),
    contractFor(fixture, { id: 'OTHER-ID' }),
    contractFor(fixture, { planVersion: 2 }),
  ];
  mismatches.forEach((raw, index) => {
    const badPath = join(fixture.dir, `bad-${String(index)}.json`);
    writeFileSync(badPath, raw, 'utf8');
    const result = cli(['dispatch', `--task=${fixture.taskPath}`, '--prompt-format=role-view', `--exec-contract=${badPath}`, `--out=${outPath}`, '--force'], fixture.dir);
    assert.equal(result.status, 2, `case ${String(index)}: ${result.stderr}`);
    assert.equal(result.stdout, '');
    assertNoStack(result.stderr);
    assert.equal(readFileSync(outPath, 'utf8'), 'sentinel\n');
  });
  const badJson = join(fixture.dir, 'bad-json-contract.json');
  writeFileSync(badJson, '{broken\n', 'utf8');
  const bad = cli(['dispatch', `--task=${fixture.taskPath}`, '--prompt-format=role-view', `--exec-contract=${badJson}`, `--out=${outPath}`, '--force'], fixture.dir);
  assert.equal(bad.status, 2);
  assertNoStack(bad.stderr);
  assert.equal(readFileSync(outPath, 'utf8'), 'sentinel\n');
  const missing = cli(['dispatch', `--task=${fixture.taskPath}`, '--prompt-format=role-view', `--exec-contract=${join(fixture.dir, 'absent-contract.json')}`, `--out=${outPath}`, '--force'], fixture.dir);
  assert.equal(missing.status, 2);
  assertNoStack(missing.stderr);
  assert.equal(readFileSync(outPath, 'utf8'), 'sentinel\n');
  const legacy = legacyTaskFixture(t);
  const legacyContract = join(legacy.dir, 'legacy-contract.json');
  writeFileSync(legacyContract, good.raw, 'utf8');
  const legacyOut = join(legacy.dir, 'legacy-out.json');
  const noBook = cli(['dispatch', `--task=${legacy.taskPath}`, '--prompt-format=role-view', `--exec-contract=${legacyContract}`, `--out=${legacyOut}`], legacy.dir);
  assert.equal(noBook.status, 2);
  assertNoStack(noBook.stderr);
  assert.equal(existsSync(legacyOut), false);
});

test('C4: run role-view sends the exact view bytes on fake stdin and succeeds', (t) => {
  const fixture = writeAuthoringFixture(t);
  const contract = writeContract(fixture);
  const capture = join(fixture.dir, 'captured-stdin.txt');
  const modelsPath = writeFakeModels(fixture.dir, { capture, receipt: true });
  initGit(fixture.dir);
  const expected = compileRoleView(contract.raw, 'builder').view as string;
  const result = cli(['run', `--task=${fixture.taskPath}`, `--models=${modelsPath}`, '--profile=probe', '--prompt-format=role-view', `--exec-contract=${contract.path}`], fixture.dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(capture, 'utf8'), expected);
  assert.equal(Buffer.compare(readFileSync(capture), Buffer.from(expected, 'utf8')), 0);
});

test('C4: run role-view --dry-run validates and previews role-view with zero process or ledger writes', (t) => {
  const fixture = writeAuthoringFixture(t);
  const contract = writeContract(fixture);
  const sentinel = join(fixture.dir, 'started-marker');
  const modelsPath = writeFakeModels(fixture.dir, { sentinel });
  initGit(fixture.dir);
  const result = cli(['run', `--task=${fixture.taskPath}`, `--models=${modelsPath}`, '--profile=probe', '--prompt-format=role-view', `--exec-contract=${contract.path}`, '--dry-run'], fixture.dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /role-view/);
  assert.match(result.stdout, /project-flow-role-view/);
  assert.equal(existsSync(sentinel), false);
  const ledger = runnerLedgerPaths(fixture.dir);
  assert.equal(existsSync(ledger.agentRuns), false);
  assert.equal(existsSync(ledger.quota), false);
});

test('C4: run role-view bad mode/missing contract/mismatch/legacy stop at exit 2 before attempt or ledger', (t) => {
  const fixture = writeAuthoringFixture(t);
  const good = writeContract(fixture);
  const mismatchPath = join(fixture.dir, 'mismatch-contract.json');
  writeFileSync(mismatchPath, contractFor(fixture, { taskSha: 'd'.repeat(64) }), 'utf8');
  const legacy = legacyTaskFixture(t);
  const cases: Array<{ dir: string; args: string[] }> = [
    { dir: fixture.dir, args: ['--prompt-format=', `--task=${fixture.taskPath}`] },
    { dir: fixture.dir, args: ['--prompt-format=role-view', `--task=${fixture.taskPath}`] },
    { dir: fixture.dir, args: ['--prompt-format=role-view', `--task=${fixture.taskPath}`, `--exec-contract=${mismatchPath}`] },
    { dir: fixture.dir, args: ['--prompt-format=role-view', `--task=${fixture.taskPath}`, `--exec-contract=${join(fixture.dir, 'absent.json')}`] },
    { dir: legacy.dir, args: ['--prompt-format=role-view', `--task=${legacy.taskPath}`, `--exec-contract=${good.path}`] },
    { dir: fixture.dir, args: ['--prompt-format=full', `--task=${fixture.taskPath}`, `--exec-contract=${good.path}`] },
  ];
  cases.forEach((testCase, index) => {
    const sentinel = join(testCase.dir, `sentinel-${String(index)}`);
    const modelsPath = writeFakeModels(testCase.dir, { sentinel });
    initGit(testCase.dir);
    const result = cli(['run', ...testCase.args, `--models=${modelsPath}`, '--profile=probe'], testCase.dir);
    assert.equal(result.status, 2, `case ${String(index)}: ${result.stderr}`);
    assert.equal(result.stdout, '');
    assertNoStack(result.stderr);
    assert.equal(existsSync(sentinel), false, `case ${String(index)} started the executor`);
    const ledger = runnerLedgerPaths(testCase.dir);
    assert.equal(existsSync(ledger.agentRuns), false, `case ${String(index)} wrote agent-runs`);
    assert.equal(existsSync(ledger.quota), false, `case ${String(index)} wrote quota`);
  });
});

test('C4: --managed rejects --prompt-format/--exec-contract before accepting a job', (t) => {
  const fixture = writeAuthoringFixture(t);
  const contract = writeContract(fixture);
  const ledgerRoot = join(fixture.dir, 'managed-ledger');
  const result = cli(['run', `--task=${fixture.taskPath}`, '--managed', '--prompt-format=role-view', `--exec-contract=${contract.path}`, `--ledger-root=${ledgerRoot}`], fixture.dir);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /managed/i);
  assert.match(result.stderr, /prompt-format|exec-contract/);
  assertNoStack(result.stderr);
  assert.equal(existsSync(ledgerRoot), false);
});

test('C5: default run (no new flags) and explicit full match the pre-change dry-run bytes', (t) => {
  const dir = tempDir(t);
  const modelsPath = join(dir, 'models.json');
  writeFileSync(modelsPath, `${JSON.stringify({
    schemaVersion: 1,
    executors: { fake: { command: [process.execPath, '-e', 'process.exit(0)'] } },
    models: { m: { executor: 'fake', model: 'm' } },
    profiles: { probe: { prefer: ['m'] } },
  }, null, 2)}\n`, 'utf8');
  const base = cli(['run', '--task=tests/fixtures/brief/valid.json', `--models=${modelsPath}`, '--profile=probe', '--dry-run']);
  assert.equal(base.status, 0, base.stderr);
  assert.equal(sha256(normalizeDryRunExecPath(base.stdout, process.execPath)), BASELINE_RUN_DRY_RUN_SHA256);
  const explicit = cli(['run', '--task=tests/fixtures/brief/valid.json', `--models=${modelsPath}`, '--profile=probe', '--dry-run', '--prompt-format=full']);
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.equal(explicit.stdout, base.stdout);
});

test('C5: hostedtoolcache node path reproduces the CI hash then normalizes to the baseline', (t) => {
  const dir = tempDir(t);
  const modelsPath = join(dir, 'models.json');
  const ciNode = '/opt/hostedtoolcache/node/24.24.0/x64/bin/node';
  writeFileSync(modelsPath, `${JSON.stringify({
    schemaVersion: 1,
    executors: { fake: { command: [ciNode, '-e', 'process.exit(0)'] } },
    models: { m: { executor: 'fake', model: 'm' } },
    profiles: { probe: { prefer: ['m'] } },
  }, null, 2)}\n`, 'utf8');
  const result = cli(['run', '--task=tests/fixtures/brief/valid.json', `--models=${modelsPath}`, '--profile=probe', '--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(sha256(result.stdout), '5ad57265095f9816c0e433a693b0423b4ce8e957c3d321c7fdfdc4461c66ac72');
  assert.equal(sha256(normalizeDryRunExecPath(result.stdout, ciNode)), BASELINE_RUN_DRY_RUN_SHA256);
});
