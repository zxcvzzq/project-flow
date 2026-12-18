import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface ValidationJson {
  schemaVersion: number;
  ok: boolean;
  taskPath: string;
  id?: string;
  role?: string;
  head?: string;
  base?: string;
  errors: Array<{ severity: string; code: string; field: string; message: string; fix: string }>;
  warnings: string[];
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-task-tools-'));
}

function headOid(): string {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function parseSingleLineJson<T>(stdout: string): T {
  const trimmed = stdout.trim();
  assert.equal(trimmed.split('\n').length, 1, 'stdout must be one JSON object');
  return JSON.parse(trimmed) as T;
}

function countStackLines(text: string): number {
  return text.split('\n').filter((line) => /^\s+at\s/.test(line)).length;
}

test('T1: task new generates and validates builder and auditor role packages with a real commit', () => {
  const dir = tempDir();
  const commit = headOid();
  const builderOut = join(dir, 'PF-TOOLS-T1.task.json');
  const auditorOut = join(dir, 'PF-TOOLS-T1-AUD.task.json');

  const builder = run([
    'task', 'new',
    '--id=PF-TOOLS-T1',
    '--role=builder',
    `--commit=${commit}`,
    `--dir=${ROOT}`,
    `--out=${builderOut}`,
    '--json',
  ]);
  assert.equal(builder.status, 0, builder.stdout + builder.stderr);
  assert.equal(builder.stderr, '');
  const builderJson = parseSingleLineJson<{ schemaVersion: number; ok: boolean; path: string; id: string; role: string; commit: string }>(builder.stdout);
  assert.equal(builderJson.schemaVersion, 1);
  assert.equal(builderJson.ok, true);
  assert.equal(builderJson.id, 'PF-TOOLS-T1');
  assert.equal(builderJson.role, 'builder');
  assert.equal(builderJson.commit, commit);
  assert.equal(builderJson.path, builderOut);

  const builderTask = readJson<Record<string, any>>(builderOut);
  assert.equal(builderTask.id, 'PF-TOOLS-T1');
  assert.equal(builderTask.role, 'builder');
  assert.equal(builderTask.read_only, false);
  assert.equal(builderTask.repo.head, commit);
  assert.equal(builderTask.delivery.base, commit);
  assert.equal(builderTask.delivery.requireCommit, true);
  assert.equal(builderTask.delivery.checkReturn, true);
  assert.deepEqual(builderTask.allowed_paths, [
    'docs/engineering/tasks/交付-PF-TOOLS-T1.md',
    'docs/engineering/evidence/PF-TOOLS-T1/**',
  ]);

  const builderValidate = run(['task', 'validate', `--task=${builderOut}`, `--dir=${ROOT}`, '--json']);
  assert.equal(builderValidate.status, 0, builderValidate.stdout + builderValidate.stderr);
  const bv = parseSingleLineJson<ValidationJson>(builderValidate.stdout);
  assert.equal(bv.ok, true);
  assert.equal(bv.id, 'PF-TOOLS-T1');
  assert.equal(bv.role, 'builder');
  assert.equal(bv.head, commit);
  assert.equal(bv.base, commit);
  assert.deepEqual(bv.errors, []);

  const auditor = run([
    'task', 'new',
    '--id=PF-TOOLS-T1-AUD',
    '--role=auditor',
    `--commit=${commit}`,
    `--dir=${ROOT}`,
    `--out=${auditorOut}`,
    '--json',
  ]);
  assert.equal(auditor.status, 0, auditor.stdout + auditor.stderr);
  const auditorTask = readJson<Record<string, any>>(auditorOut);
  assert.equal(auditorTask.id, 'PF-TOOLS-T1-AUD');
  assert.equal(auditorTask.role, 'auditor');
  assert.equal(auditorTask.read_only, true);
  assert.equal(auditorTask.repo.head, commit);
  assert.equal(auditorTask.delivery.requireCommit, false);
  assert.equal(auditorTask.delivery.checkReturn, false);
  assert.deepEqual(auditorTask.allowed_paths, [
    'docs/engineering/tasks/交付-PF-TOOLS-T1-AUD.md',
    'docs/engineering/evidence/PF-TOOLS-T1-AUD/**',
  ]);
  assert.ok(auditorTask.forbidden_paths.includes('src/**'));
  assert.ok(auditorTask.forbidden_paths.includes('tests/**'));

  const auditorValidate = run(['task', 'validate', `--task=${auditorOut}`, `--dir=${ROOT}`, '--json']);
  assert.equal(auditorValidate.status, 0, auditorValidate.stdout + auditorValidate.stderr);
  const av = parseSingleLineJson<ValidationJson>(auditorValidate.stdout);
  assert.equal(av.ok, true);
  assert.equal(av.id, 'PF-TOOLS-T1-AUD');
  assert.equal(av.role, 'auditor');
  assert.equal(av.head, commit);

  // Both generated packages are accepted by the existing brief command (reuse check).
  for (const file of [builderOut, auditorOut]) {
    const brief = run(['brief', `--task=${file}`], dir);
    assert.equal(brief.status, 0, brief.stdout + brief.stderr);
    assert.match(brief.stdout, /^# Task book · /m);
  }
});

test('T2: task new rerun on an existing filename exits nonzero and preserves the original bytes', () => {
  const dir = tempDir();
  const commit = headOid();
  const out = join(dir, 'PF-TOOLS-T2.task.json');

  const first = run([
    'task', 'new', '--id=PF-TOOLS-T2', '--role=builder',
    `--commit=${commit}`, `--dir=${ROOT}`, `--out=${out}`, '--json',
  ]);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const beforeBytes = readFileSync(out);
  const beforeHash = sha256File(out);

  const second = run([
    'task', 'new', '--id=PF-TOOLS-T2', '--role=builder',
    `--commit=${commit}`, `--dir=${ROOT}`, `--out=${out}`, '--json',
  ]);
  assert.equal(second.status, 2, second.stdout + second.stderr);
  assert.equal(second.stderr, '');
  const error = parseSingleLineJson<{ ok: boolean; error: { code: string; message: string; hint?: string; path?: string } }>(second.stdout);
  assert.equal(error.ok, false);
  assert.equal(error.error.code, 'input');
  assert.match(error.error.message, /already exists/i);
  assert.match(error.error.hint ?? '', /never overwrites/i);
  assert.equal(error.error.path, out);
  assert.deepEqual(readFileSync(out), beforeBytes, 'existing file bytes must remain identical');
  assert.equal(sha256File(out), beforeHash);
});

test('T3: task validate reports the acceptance field and a criteria repair example, exits 1, and writes nothing', () => {
  const dir = tempDir();
  const commit = headOid();
  const source = join(dir, 'PF-TOOLS-T3.task.json');
  assert.equal(run([
    'task', 'new', '--id=PF-TOOLS-T3', '--role=builder',
    `--commit=${commit}`, `--dir=${ROOT}`, `--out=${source}`, '--json',
  ]).status, 0);
  const task = readJson<Record<string, any>>(source);
  delete task.criteria;
  task.acceptance = [{ id: 'C1', statement: '用 acceptance 冒充 criteria', evidence: 'n/a' }];
  const bad = join(dir, 'bad-acceptance.task.json');
  writeFileSync(bad, `${JSON.stringify(task, null, 2)}\n`, 'utf8');

  const beforeHash = sha256File(bad);
  const beforeFiles = readdirSync(dir).sort();
  const result = run(['task', 'validate', `--task=${bad}`, `--dir=${ROOT}`, '--json']);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(result.stderr, '');
  const data = parseSingleLineJson<ValidationJson>(result.stdout);
  assert.equal(data.ok, false);
  const acceptance = data.errors.find((item) => item.field === 'acceptance');
  assert.ok(acceptance, 'must name the acceptance field');
  assert.equal(acceptance?.code, 'FIELD_UNSUPPORTED');
  assert.match(acceptance?.fix ?? '', /"criteria"/);
  assert.ok(data.errors.some((item) => item.field === 'criteria' && /"criteria"/.test(item.fix)));
  assert.equal(countStackLines(result.stdout + result.stderr), 0);

  assert.equal(sha256File(bad), beforeHash, 'validate must not rewrite the input');
  assert.deepEqual(readdirSync(dir).sort(), beforeFiles, 'validate must not create files');
});

test('T4: task validate reports array experience and bad doc_impact with field-level fixes and nonzero exit', () => {
  const dir = tempDir();
  const commit = headOid();
  const source = join(dir, 'PF-TOOLS-T4.task.json');
  assert.equal(run([
    'task', 'new', '--id=PF-TOOLS-T4', '--role=builder',
    `--commit=${commit}`, `--dir=${ROOT}`, `--out=${source}`, '--json',
  ]).status, 0);
  const base = readJson<Record<string, any>>(source);

  const cases: Array<{ name: string; mutate: (task: Record<string, any>) => void; field: string; fixPattern: RegExp }> = [
    {
      name: 'experience-array',
      mutate: (task) => { task.experience = [{ note: 'array is not an object' }]; },
      field: 'experience',
      fixPattern: /"experience": \{/,
    },
    {
      name: 'doc-impact-empty-update',
      mutate: (task) => { task.doc_impact = { update: [] }; },
      field: 'doc_impact.update',
      fixPattern: /"doc_impact"/,
    },
    {
      name: 'doc-impact-absolute-path',
      mutate: (task) => { task.doc_impact = { update: ['/abs/path.md'] }; },
      field: 'doc_impact.update[0]',
      fixPattern: /repository-relative/,
    },
    {
      name: 'doc-impact-not-object',
      mutate: (task) => { task.doc_impact = []; },
      field: 'doc_impact',
      fixPattern: /"doc_impact": \{/,
    },
  ];

  for (const item of cases) {
    const task = JSON.parse(JSON.stringify(base)) as Record<string, any>;
    item.mutate(task);
    const file = join(dir, `${item.name}.task.json`);
    writeFileSync(file, `${JSON.stringify(task, null, 2)}\n`, 'utf8');
    const beforeHash = sha256File(file);
    const beforeFiles = readdirSync(dir).sort();
    const result = run(['task', 'validate', `--task=${file}`, `--dir=${ROOT}`, '--json']);
    assert.equal(result.status, 1, `${item.name}: ${result.stdout}${result.stderr}`);
    assert.equal(result.stderr, '');
    const data = parseSingleLineJson<ValidationJson>(result.stdout);
    assert.equal(data.ok, false);
    const finding = data.errors.find((entry) => entry.field === item.field);
    assert.ok(finding, `${item.name}: expected field ${item.field}, got ${JSON.stringify(data.errors)}`);
    assert.match(finding?.fix ?? '', item.fixPattern);
    assert.equal(sha256File(file), beforeHash, `${item.name}: input must stay byte-identical`);
    assert.deepEqual(readdirSync(dir).sort(), beforeFiles, `${item.name}: no side-effect files`);
  }
});

test('T5: task validate rejects middle wildcards, TBD placeholders and fake commits at the field level', () => {
  const dir = tempDir();
  const commit = headOid();
  const source = join(dir, 'PF-TOOLS-T5.task.json');
  assert.equal(run([
    'task', 'new', '--id=PF-TOOLS-T5', '--role=builder',
    `--commit=${commit}`, `--dir=${ROOT}`, `--out=${source}`, '--json',
  ]).status, 0);
  const base = readJson<Record<string, any>>(source);

  const wildcard = JSON.parse(JSON.stringify(base)) as Record<string, any>;
  wildcard.allowed_paths = [...wildcard.allowed_paths, 'src/*.ts'];
  const wildcardFile = join(dir, 'middle-wildcard.task.json');
  writeFileSync(wildcardFile, `${JSON.stringify(wildcard, null, 2)}\n`, 'utf8');
  const w = run(['task', 'validate', `--task=${wildcardFile}`, `--dir=${ROOT}`, '--json']);
  assert.equal(w.status, 1, w.stdout + w.stderr);
  const wData = parseSingleLineJson<ValidationJson>(w.stdout);
  const wField = wData.errors.find((entry) => entry.field === 'allowed_paths[2]');
  assert.ok(wField, JSON.stringify(wData.errors));
  assert.equal(wField?.code, 'UNSUPPORTED_PATH_DECLARATION');
  assert.match(wField?.message ?? '', /src\/\*\.ts/);

  const tbd = JSON.parse(JSON.stringify(base)) as Record<string, any>;
  tbd.objective = 'TBD';
  const tbdFile = join(dir, 'tbd.task.json');
  writeFileSync(tbdFile, `${JSON.stringify(tbd, null, 2)}\n`, 'utf8');
  const t = run(['task', 'validate', `--task=${tbdFile}`, `--dir=${ROOT}`, '--json']);
  assert.equal(t.status, 1, t.stdout + t.stderr);
  const tData = parseSingleLineJson<ValidationJson>(t.stdout);
  const tField = tData.errors.find((entry) => entry.field === 'objective');
  assert.ok(tField, JSON.stringify(tData.errors));
  assert.equal(tField?.code, 'PLACEHOLDER_NOT_ALLOWED');
  assert.match(tField?.message ?? '', /TBD/);

  const fakeCommit = JSON.parse(JSON.stringify(base)) as Record<string, any>;
  fakeCommit.repo.head = '0000000000000000000000000000000000000000';
  const fakeFile = join(dir, 'fake-commit.task.json');
  writeFileSync(fakeFile, `${JSON.stringify(fakeCommit, null, 2)}\n`, 'utf8');
  const f = run(['task', 'validate', `--task=${fakeFile}`, `--dir=${ROOT}`, '--json']);
  assert.equal(f.status, 1, f.stdout + f.stderr);
  const fData = parseSingleLineJson<ValidationJson>(f.stdout);
  const fField = fData.errors.find((entry) => entry.field === 'repo.head');
  assert.ok(fField, JSON.stringify(fData.errors));
  assert.equal(fField?.code, 'INVALID_COMMIT');
  assert.match(fField?.fix ?? '', /git rev-parse/);

  // task new also rejects a nonexistent commit and writes nothing.
  const missingOut = join(dir, 'missing-commit.task.json');
  const n = run([
    'task', 'new', '--id=PF-TOOLS-T5B', '--role=builder',
    '--commit=0000000000000000000000000000000000000000',
    `--dir=${ROOT}`, `--out=${missingOut}`, '--json',
  ]);
  assert.equal(n.status, 2, n.stdout + n.stderr);
  assert.equal(existsSync(missingOut), false, 'failed task new must not create the output file');
  const nData = parseSingleLineJson<{ ok: boolean; error: { code: string; message: string } }>(n.stdout);
  assert.equal(nData.ok, false);
  assert.equal(nData.error.code, 'input');
  assert.match(nData.error.message, /commit/i);
});

test('T6: cross-role write paths and write-set expansion are rejected without mutating or widening the package', () => {
  const dir = tempDir();
  const commit = headOid();
  const builderFile = join(dir, 'PF-TOOLS-T6.task.json');
  const auditorFile = join(dir, 'PF-TOOLS-T6-AUD.task.json');
  assert.equal(run([
    'task', 'new', '--id=PF-TOOLS-T6', '--role=builder',
    `--commit=${commit}`, `--dir=${ROOT}`, `--out=${builderFile}`, '--json',
  ]).status, 0);
  assert.equal(run([
    'task', 'new', '--id=PF-TOOLS-T6-AUD', '--role=auditor',
    `--commit=${commit}`, `--dir=${ROOT}`, `--out=${auditorFile}`, '--json',
  ]).status, 0);

  const builderBase = readJson<Record<string, any>>(builderFile);
  const auditorBase = readJson<Record<string, any>>(auditorFile);

  const crossBuilder = JSON.parse(JSON.stringify(builderBase)) as Record<string, any>;
  crossBuilder.allowed_paths = [
    ...crossBuilder.allowed_paths,
    'docs/engineering/tasks/交付-PF-TOOLS-T6-AUD.md',
  ];
  const crossBuilderFile = join(dir, 'cross-builder.task.json');
  writeFileSync(crossBuilderFile, `${JSON.stringify(crossBuilder, null, 2)}\n`, 'utf8');
  const beforeBuilderHash = sha256File(crossBuilderFile);
  const cb = run(['task', 'validate', `--task=${crossBuilderFile}`, `--dir=${ROOT}`, '--json']);
  assert.equal(cb.status, 1, cb.stdout + cb.stderr);
  const cbData = parseSingleLineJson<ValidationJson>(cb.stdout);
  const cbField = cbData.errors.find((entry) => entry.field === 'allowed_paths[2]');
  assert.ok(cbField, JSON.stringify(cbData.errors));
  assert.equal(cbField?.code, 'CROSS_ROLE_WRITE_PATH');
  assert.match(cbField?.fix ?? '', /交付-PF-TOOLS-T6\.md/);
  assert.equal(sha256File(crossBuilderFile), beforeBuilderHash, 'validate must not add or normalize paths');

  const crossAuditor = JSON.parse(JSON.stringify(auditorBase)) as Record<string, any>;
  crossAuditor.allowed_paths = [
    ...crossAuditor.allowed_paths,
    'docs/engineering/tasks/交付-PF-TOOLS-T6.md',
    'docs/engineering/evidence/PF-TOOLS-T6/**',
  ];
  const crossAuditorFile = join(dir, 'cross-auditor.task.json');
  writeFileSync(crossAuditorFile, `${JSON.stringify(crossAuditor, null, 2)}\n`, 'utf8');
  const ca = run(['task', 'validate', `--task=${crossAuditorFile}`, `--dir=${ROOT}`, '--json']);
  assert.equal(ca.status, 1, ca.stdout + ca.stderr);
  const caData = parseSingleLineJson<ValidationJson>(ca.stdout);
  assert.ok(caData.errors.some((entry) => entry.field === 'allowed_paths[2]' && entry.code === 'CROSS_ROLE_WRITE_PATH'));
  assert.ok(caData.errors.some((entry) => entry.field === 'allowed_paths[3]' && entry.code === 'CROSS_ROLE_WRITE_PATH'));

  const auditorCode = JSON.parse(JSON.stringify(auditorBase)) as Record<string, any>;
  auditorCode.allowed_paths = [...auditorCode.allowed_paths, 'src/cli.ts'];
  const auditorCodeFile = join(dir, 'auditor-code.task.json');
  writeFileSync(auditorCodeFile, `${JSON.stringify(auditorCode, null, 2)}\n`, 'utf8');
  const ac = run(['task', 'validate', `--task=${auditorCodeFile}`, `--dir=${ROOT}`, '--json']);
  assert.equal(ac.status, 1, ac.stdout + ac.stderr);
  const acData = parseSingleLineJson<ValidationJson>(ac.stdout);
  const acField = acData.errors.find((entry) => entry.field === 'allowed_paths[2]');
  assert.ok(acField, JSON.stringify(acData.errors));
  assert.equal(acField?.code, 'ROLE_READ_ONLY_PATH');

  const expanded = JSON.parse(JSON.stringify(builderBase)) as Record<string, any>;
  expanded.allowed_paths = [...expanded.allowed_paths, 'docs/engineering/**'];
  const expandedFile = join(dir, 'expanded.task.json');
  writeFileSync(expandedFile, `${JSON.stringify(expanded, null, 2)}\n`, 'utf8');
  const ex = run(['task', 'validate', `--task=${expandedFile}`, `--dir=${ROOT}`, '--json']);
  assert.equal(ex.status, 1, ex.stdout + ex.stderr);
  const exData = parseSingleLineJson<ValidationJson>(ex.stdout);
  const exField = exData.errors.find((entry) => entry.field === 'allowed_paths[2]');
  assert.ok(exField, JSON.stringify(exData.errors));
  assert.equal(exField?.code, 'WRITE_SET_EXPANSION');
  assert.match(exField?.message ?? '', /forbidden/i);

  // Failed task new with an auditor cross-role path is rejected before writing anything.
  const rejectedOut = join(dir, 'rejected-new.task.json');
  const rn = run([
    'task', 'new', '--id=PF-TOOLS-T6-AUD2', '--role=auditor',
    '--allowed=docs/engineering/tasks/交付-PF-TOOLS-T6.md',
    `--commit=${commit}`, `--dir=${ROOT}`, `--out=${rejectedOut}`, '--json',
  ]);
  assert.equal(rn.status, 2, rn.stdout + rn.stderr);
  assert.equal(existsSync(rejectedOut), false);
  const rnData = parseSingleLineJson<{ ok: boolean; error: { code: string; message: string } }>(rn.stdout);
  assert.equal(rnData.ok, false);
  assert.match(rnData.error.message, /allowed_paths/);
});

test('T7: help documents the public task new/validate contract', () => {
  const result = run(['help']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /flow task new --id=<task-id> --role=<role> --commit=<ref>/);
  assert.match(result.stdout, /flow task validate --task=<task\.json>/);
  assert.match(result.stdout, /refuses to overwrite an existing output file/);
  assert.match(result.stdout, /never rewrites the package or expands the declared write set/);
});
