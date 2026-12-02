import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIMENSION_IDS } from '../src/core/standard.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FIXTURES = join(ROOT, 'tests/fixtures/score');
const STANDARD = join(FIXTURES, 'standard.md');
const STANDARD_V11 = join(FIXTURES, 'standard-v1.1.md');
const STANDARD_V10 = join(FIXTURES, 'standard-v1.0.md');
const CHECKLIST = join(FIXTURES, 'checklist.md');
const CHECKLIST_SPARSE = join(FIXTURES, 'checklist-sparse.md');
const CHECKLIST_TEN = join(FIXTURES, 'checklist-ten.md');
const STANDARD_REL = '07-基准/基准-软件工程质量标准-v1.0.md';
const CHECKLIST_REL = '07-基准/基准-软件工程审计清单-v1.0.md';

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function score(args: string[], cwd = ROOT): RunResult {
  return run(['score', ...args], cwd);
}

function tempDir(prefix = 'flow-score-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

interface UnverifiedJson {
  id: string;
  dimension: string;
  reason: string;
  next?: string;
}

interface ScoreJson {
  schemaVersion: number;
  standardVersion: string;
  standardHash: string;
  checklistHash: string;
  total: number;
  grade: string;
  capped: boolean;
  capValue: number;
  hitGates: string[];
  coverage: number;
  provisional: boolean;
  evidenceMissing: number;
  unverified: UnverifiedJson[];
  dimensions: Array<{
    id: string;
    weight: number;
    items: number;
    na: number;
    provided: number;
    missing: number;
    gained: number;
    score: number | null;
    weighted: number | null;
    status: string;
  }>;
  warnings: string[];
}

function parseJson(stdout: string): ScoreJson {
  assert.equal(stdout.trim().split('\n').length, 1, '--json stdout must be one JSON object');
  const data = JSON.parse(stdout) as ScoreJson;
  assert.equal(data.schemaVersion, 1, 'object --json must carry top-level schemaVersion=1');
  return data;
}

function dimensionRows(stdout: string): string[] {
  return stdout.split('\n').filter((line) => /^\| [A-P] /.test(line));
}

/** Temp project: evidence + .flow.json + standard files in a fake starter kit; exercises default standard paths. */
function makeProject(): { root: string; kit: string; evidence: string } {
  const root = tempDir();
  const kit = tempDir('flow-score-kit-');
  mkdirSync(join(kit, '07-基准'), { recursive: true });
  copyFileSync(STANDARD, join(kit, STANDARD_REL));
  copyFileSync(CHECKLIST, join(kit, CHECKLIST_REL));
  writeFileSync(
    join(root, '.flow.json'),
    `${JSON.stringify(
      { project: 'demo', kit: { path: kit, version: 'v4.4' } },
      null,
      2,
    )}\n`,
    'utf8',
  );
  const evidence = join(root, 'evidence.json');
  copyFileSync(join(FIXTURES, 'evidence-full.json'), evidence);
  return { root, kit, evidence };
}

/**
 * 16 dimensions x 10 items each; G scores 30/40, N scores 38/40, all others full marks:
 * Sum(gained x weight) = 3798 -> 3798 / 40 = 94.95 (displayed 95.0); the grade must be judged on 94.95 (A).
 */
function boundaryEvidence(): Record<string, unknown> {
  const targets = new Map<string, number>(DIMENSION_IDS.map((id) => [id, 40]));
  targets.set('G', 30);
  targets.set('N', 38);

  const items: Record<string, { score: number; evidence: string }> = {};
  for (const dimension of DIMENSION_IDS) {
    let remaining = targets.get(dimension) ?? 0;
    for (let index = 1; index <= 10; index += 1) {
      const value = Math.min(4, remaining);
      remaining -= value;
      items[`${dimension}${index}`] = {
        score: value,
        evidence: `fixture:${dimension}${index}`,
      };
    }
  }
  return { standard: { version: 'v1.1' }, items, gates: [] };
}

test('F1 happy path, 16 dimensions: exit 0, 16-row human table plus total/grade', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(dimensionRows(result.stdout).length, 16);
  assert.ok(
    result.stdout.includes('| A 需求与契约 | 4 | 2 | 0 | 4 | 50.0 | 2.0 | scored |'),
    result.stdout,
  );
  assert.ok(
    result.stdout.includes('| G 安全 | 20 | 4 | 0 | 16 | 100.0 | 20.0 | scored |'),
    result.stdout,
  );
  assert.match(result.stdout, /^Total: 89\.5$/m);
  assert.match(result.stdout, /^Grade: A$/m);
  assert.match(result.stdout, /^Cap: not hit \(cap value 67\.9\)$/m);
  assert.match(result.stdout, /^Gates hit: none$/m);
  assert.match(result.stdout, /^Coverage: 100\.0% \(35\/35\)$/m);
  assert.match(result.stdout, /^Missing items: 0$/m);
  assert.match(result.stdout, /^Evidence missing: none$/m);
  assert.match(result.stdout, /^Standard hash: [0-9a-f]{12}$/m);
  assert.match(result.stdout, /^Checklist hash: [0-9a-f]{12}$/m);
  assert.match(result.stdout, /^Provisional: no$/m);
  assert.match(result.stdout, /^Unverified: none$/m);
  assert.match(result.stdout, /^Warnings: none$/m);
  assert.equal(result.stderr.trim(), '');
});

test('F1b explicit v1.1 fixture standard-v1.1.md: same evidence, same result', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD_V11}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^Total: 89\.5$/m);
  assert.match(result.stdout, /^Grade: A$/m);
  assert.match(result.stdout, /^Cap: not hit \(cap value 67\.9\)$/m);
});

test('F2 more than 1/3 of items N/A: the dimension still counts and keeps its weight', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-na.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(
    result.stdout.includes('| I 并发与一致性 | 7 | 3 | 1 | 8 | 100.0 | 7.0 | scored |'),
    result.stdout,
  );
  assert.ok(
    result.stdout.includes('| G 安全 | 20 | 4 | 2 | 8 | 100.0 | 20.0 | scored |'),
    result.stdout,
  );
  assert.match(result.stdout, /^Total: 89\.5$/m);
  assert.match(result.stdout, /^Grade: A$/m);
});

test('F3 whole-dimension N/A: K is excluded and weights renormalize', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-dim-na.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(
    result.stdout.includes('| K 多端 | 2 | 2 | 2 | 0 | — | — | na |'),
    result.stdout,
  );
  assert.match(result.stdout, /^Total: 89\.3$/m);
  assert.match(result.stdout, /^Grade: A$/m);
  assert.match(result.stdout, /^Coverage: 100\.0% \(33\/33\)$/m);
  assert.match(result.stdout, /^Missing items: 0$/m);
  assert.match(result.stdout, /^Provisional: no$/m);
});

test('F4 N/A without a reason: exit 1, stderr names the item, empty stdout, no stack', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'bad/na-no-reason.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /K1/);
  assert.match(result.stderr, /reason/);
  assert.match(result.stderr, /Fix/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('F5 score out of range / non-integer: exit 1, names the item', () => {
  for (const fixture of ['bad/score-out-of-range.json', 'bad/score-not-integer.json']) {
    const result = score([
      `--evidence=${join(FIXTURES, fixture)}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
    ]);
    assert.equal(result.status, 1, `${fixture} should exit 1: ${result.stderr}`);
    assert.match(result.stderr, /A1/);
    assert.match(result.stderr, /Fix/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('F6 unknown dimension / missing dimension / item with both score and na: exit 1', () => {
  const cases: Array<[string, RegExp]> = [
    ['bad/unknown-dimension.json', /Z1/],
    ['bad/missing-dimension.json', /Missing items for dimension B/],
    ['bad/both-score-and-na.json', /at the same time/],
    ['bad/empty-items.json', /items/],
    ['bad/gate-hit-not-boolean.json', /hit/],
  ];
  for (const [fixture, pattern] of cases) {
    const result = score([
      `--evidence=${join(FIXTURES, fixture)}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
    ]);
    assert.equal(result.status, 1, `${fixture} should exit 1: ${result.stderr}`);
    assert.match(result.stderr, pattern);
    assert.match(result.stderr, /Fix/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('F7 cap applied: a gate hits -> total 67.9, gate ID listed, grade D comes from the capped total', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-cap.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^Total: 67\.9$/m);
  assert.match(result.stdout, /^Grade: D$/m);
  assert.match(result.stdout, /^Cap: R1 hit, total capped at 67\.9$/m);
  assert.match(result.stdout, /^Gates hit: R1$/m);
});

test('F10 --json happy path: one object with a fixed shape and values', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
    '--json',
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = parseJson(result.stdout);
  assert.deepEqual(Object.keys(data).sort(), [
    'capValue',
    'capped',
    'checklistHash',
    'coverage',
    'dimensions',
    'evidenceMissing',
    'grade',
    'hitGates',
    'provisional',
    'schemaVersion',
    'standardHash',
    'standardVersion',
    'total',
    'unverified',
    'warnings',
  ]);
  assert.equal(data.standardVersion, 'v1.1');
  assert.equal(data.evidenceMissing, 0);
  assert.equal(data.standardHash, sha256(readFileSync(STANDARD, 'utf8')));
  assert.equal(data.checklistHash, sha256(readFileSync(CHECKLIST, 'utf8')));
  assert.match(data.standardHash, /^[0-9a-f]{64}$/);
  assert.match(data.checklistHash, /^[0-9a-f]{64}$/);
  assert.equal(data.total, 89.5);
  assert.equal(data.grade, 'A');
  assert.equal(data.capped, false);
  assert.equal(data.capValue, 67.9);
  assert.deepEqual(data.hitGates, []);
  assert.deepEqual(data.warnings, []);
  assert.equal(data.coverage, 1);
  assert.equal(data.provisional, false);
  assert.deepEqual(data.unverified, []);
  assert.equal(data.dimensions.length, 16);
  assert.equal(data.dimensions[0]?.id, 'A');
  assert.equal(data.dimensions[15]?.id, 'P');
  assert.doesNotMatch(data.dimensions[0]?.status ?? '', /unrated/);
  assert.deepEqual(Object.keys(data.dimensions[0] ?? {}).sort(), [
    'gained',
    'id',
    'items',
    'missing',
    'na',
    'provided',
    'score',
    'status',
    'weight',
    'weighted',
  ]);
});

test('F10 --json cap / N/A / version block: fields keep the raw signal', () => {
  const capped = parseJson(
    score([
      `--evidence=${join(FIXTURES, 'evidence-cap.json')}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
      '--json',
    ]).stdout,
  );
  assert.equal(capped.total, 67.9);
  assert.equal(capped.grade, 'D');
  assert.equal(capped.capped, true);
  assert.deepEqual(capped.hitGates, ['R1']);

  const na = parseJson(
    score([
      `--evidence=${join(FIXTURES, 'evidence-na.json')}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
      '--json',
    ]).stdout,
  );
  const g = na.dimensions.find((dimension) => dimension.id === 'G');
  assert.deepEqual(g, {
    id: 'G',
    weight: 20,
    items: 4,
    na: 2,
    provided: 4,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 20,
    status: 'scored',
  });
  assert.equal(na.total, 89.5);
  assert.ok(na.dimensions.every((dimension) => ['scored', 'na'].includes(dimension.status)));

  const version = score([
    `--evidence=${join(FIXTURES, 'evidence-version.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
    '--json',
  ]);
  assert.equal(version.status, 1, version.stderr);
  assert.equal(version.stderr, '');
  const versionError = JSON.parse(version.stdout) as {
    schemaVersion: number;
    ok: boolean;
    error: { code: string; message: string; hint?: string; path?: string };
  };
  assert.equal(versionError.schemaVersion, 1);
  assert.equal(versionError.ok, false);
  assert.equal(versionError.error.code, 'evidence');
  assert.match(versionError.error.message, /v1\.0/);
  assert.match(versionError.error.message, /v1\.1/);
  assert.match(versionError.error.message, /mismatch/);
  assert.deepEqual(stackLines(version.stderr), []);
});

test('F11 unverified items: scored as 0, coverage and provisional flag, human output lists them', () => {
  const human = score([
    `--evidence=${join(FIXTURES, 'evidence-unverified.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^Total: 83\.5$/m);
  assert.match(human.stdout, /^Grade: B$/m);
  assert.match(human.stdout, /^Coverage: 94\.3% \(33\/35\)$/m);
  assert.match(human.stdout, /^Missing items: 0$/m);
  assert.match(human.stdout, /^Evidence missing: none$/m);
  assert.match(human.stdout, /^Provisional: yes \(2 unverified items; treat the result as provisional\)$/m);
  assert.match(
    human.stdout,
    /^Unverified: A2 \(A 需求与契约\): 证据未归档; next evidence: 补归档后复核$/m,
  );
  assert.match(
    human.stdout,
    /^Unverified: G3 \(G 安全\): 缺少最近一次渗透测试记录; next evidence: 补录 2026-10 渗透测试报告$/m,
  );

  const json = parseJson(
    score([
      `--evidence=${join(FIXTURES, 'evidence-unverified.json')}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
      '--json',
    ]).stdout,
  );
  assert.equal(json.total, 83.5);
  assert.equal(json.grade, 'B');
  assert.equal(json.coverage, 0.943);
  assert.equal(json.provisional, true);
  assert.equal(json.evidenceMissing, 0);
  assert.deepEqual(json.unverified, [
    { id: 'A2', dimension: 'A', reason: '证据未归档', next: '补归档后复核' },
    {
      id: 'G3',
      dimension: 'G',
      reason: '缺少最近一次渗透测试记录',
      next: '补录 2026-10 渗透测试报告',
    },
  ]);
});

test('F12 every item in a dimension is N/A without a whole-dimension declaration: exit 1, suggests whole-dimension N/A', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'bad/all-na-dimension.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /All .*N\/A/);
  assert.match(result.stderr, /whole-dimension N\/A/);
  assert.match(result.stderr, /E/);
  assert.match(result.stderr, /Fix/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('H3 grade uses the unrounded total: 94.95 displays as 95.0 and grades A (not A+)', () => {
  const root = tempDir();
  const evidence = join(root, 'boundary.json');
  writeFileSync(evidence, `${JSON.stringify(boundaryEvidence(), null, 2)}\n`, 'utf8');

  const human = score([
    `--evidence=${evidence}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST_TEN}`,
  ]);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^Total: 95\.0$/m);
  assert.match(human.stdout, /^Grade: A$/m);
  assert.match(human.stdout, /^Coverage: 100\.0% \(160\/160\)$/m);
  assert.match(human.stdout, /^Evidence missing: none$/m);

  const json = parseJson(
    score([
      `--evidence=${evidence}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST_TEN}`,
      '--json',
    ]).stdout,
  );
  assert.equal(json.total, 95);
  assert.equal(json.grade, 'A');
});

test('F9 standard parse failure: exit 2, names the cause, empty stdout, no stack', () => {
  const cases: Array<[string, RegExp]> = [
    ['bad/standard-weight-sum.md', /99|100/],
    ['bad/standard-missing-dimension.md', /P|16/],
    ['bad/standard-no-cap.md', /cap/i],
    ['bad/standard-grade-gap.md', /gap/],
    ['bad/standard-grade-overlap.md', /overlap/],
    ['bad/standard-grade-no-head.md', /highest|100/],
    ['bad/standard-grade-no-tail.md', /lowest|0/],
  ];
  for (const [fixture, pattern] of cases) {
    const result = score([
      `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
      `--standard=${join(FIXTURES, fixture)}`,
      `--checklist=${CHECKLIST}`,
    ]);
    assert.equal(result.status, 2, `${fixture} should exit 2: ${result.stderr}`);
    assert.match(result.stderr, pattern);
    assert.ok(result.stderr.includes(join(FIXTURES, fixture)), 'should print the standard path');
    assert.match(result.stderr, /Fix/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('F9 v1.0 regression: same evidence recomputed with integer cap 69, result does not regress', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-version.json')}`,
    `--standard=${STANDARD_V10}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^Total: 89\.5$/m);
  assert.match(result.stdout, /^Grade: A$/m);
  assert.match(result.stdout, /^Cap: not hit \(cap value 69\)$/m);
  assert.match(result.stdout, /^Evidence missing: none$/m);
  assert.match(result.stdout, /^Warnings: none$/m);
});

test('default standard path: resolved from .flow.json kit.path + audit-baseline directory', () => {
  const project = makeProject();

  const ok = score(['--evidence=evidence.json'], project.root);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /^Total: 89\.5$/m);

  const expected = join(project.kit, STANDARD_REL);
  rmSync(expected);
  const missing = score(['--evidence=evidence.json'], project.root);
  assert.equal(missing.status, 2, missing.stderr);
  assert.ok(missing.stderr.includes(expected), 'should print the default standard path');
  assert.match(missing.stderr, /--standard/);
  assert.deepEqual(stackLines(missing.stderr), []);
});

test('default standard path: missing .flow.json -> exit 2; --standard overrides', () => {
  const root = tempDir();
  const evidence = join(root, 'evidence.json');
  copyFileSync(join(FIXTURES, 'evidence-full.json'), evidence);

  const missingConfig = score([`--evidence=${evidence}`], root);
  assert.equal(missingConfig.status, 2, missingConfig.stderr);
  assert.match(missingConfig.stderr, /\.flow\.json/);
  assert.deepEqual(stackLines(missingConfig.stderr), []);

  const onlyStandard = score([`--evidence=${evidence}`, `--standard=${STANDARD}`], root);
  assert.equal(onlyStandard.status, 2, onlyStandard.stderr);
  assert.match(onlyStandard.stderr, /checklist/);
  assert.match(onlyStandard.stderr, /--checklist/);
  assert.deepEqual(stackLines(onlyStandard.stderr), []);

  const override = score(
    [`--evidence=${evidence}`, `--standard=${STANDARD}`, `--checklist=${CHECKLIST}`],
    root,
  );
  assert.equal(override.status, 0, override.stdout + override.stderr);
  assert.match(override.stdout, /^Total: 89\.5$/m);
});

test('evidence read failure: missing file / directory -> exit 2; malformed JSON -> exit 1', () => {
  const missing = score([
    `--evidence=${join(FIXTURES, 'no-such-evidence.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(missing.status, 2, missing.stderr);
  assert.match(missing.stderr, /Evidence/);
  assert.match(missing.stderr, /Fix/);
  assert.deepEqual(stackLines(missing.stderr), []);

  const directory = score([
    `--evidence=${ROOT}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(directory.status, 2, directory.stderr);
  assert.match(directory.stderr, /regular file|directory/);
  assert.deepEqual(stackLines(directory.stderr), []);

  const malformed = score([
    `--evidence=${join(FIXTURES, 'bad/malformed.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(malformed.status, 1, malformed.stderr);
  assert.match(malformed.stderr, /JSON/);
  assert.match(malformed.stderr, /Fix/);
  assert.deepEqual(stackLines(malformed.stderr), []);
  assert.equal(malformed.stdout.trim(), '');
});

test('usage errors: missing --evidence / empty value / unknown flag / positional argument -> exit 2', () => {
  const evidence = join(FIXTURES, 'evidence-full.json');
  for (const args of [
    [],
    ['--evidence='],
    [`--evidence=${evidence}`, '--standard='],
    [`--evidence=${evidence}`, '--checklist='],
    [`--evidence=${evidence}`, '--nope'],
    [`--evidence=${evidence}`, 'extra'],
  ]) {
    const result = score(args);
    assert.equal(result.status, 2, `${args.join(' ')} should exit 2: ${result.stderr}`);
    assert.match(result.stderr, /Usage/);
    assert.match(result.stderr, /Fix/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('help lists score, --evidence, --standard, --checklist and --json', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow score/);
  assert.match(result.stdout, /--evidence/);
  assert.match(result.stdout, /--standard/);
  assert.match(result.stdout, /--checklist/);
  assert.match(result.stdout, /审计清单/);
});

test('evidence file is not modified: bytes are identical before and after', () => {
  const path = join(FIXTURES, 'evidence-full.json');
  const before = readFileSync(path, 'utf8');
  const result = score([
    `--evidence=${path}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(path, 'utf8'), before);
});

test('M1 bad checklist: exit 2, names the cause and path, empty stdout, no stack', () => {
  const cases: Array<[string, RegExp]> = [
    ['checklist-bad/missing-dimension.md', /P|16/],
    ['checklist-bad/duplicate.md', /duplicate/],
    ['checklist-bad/prefix-wrong.md', /prefix|dimension|B3/],
    ['checklist-bad/empty-dimension.md', /at least|item/],
    ['checklist-bad/malformed-item.md', /line|cannot parse|item/],
  ];
  for (const [fixture, pattern] of cases) {
    const path = join(FIXTURES, fixture);
    const result = score([
      `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
      `--standard=${STANDARD}`,
      `--checklist=${path}`,
    ]);
    assert.equal(result.status, 2, `${fixture} should exit 2: ${result.stderr}`);
    assert.match(result.stderr, pattern);
    assert.ok(result.stderr.includes(path), 'should print the checklist path');
    assert.match(result.stderr, /Fix/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('M1 checklist read failure: missing -> exit 2, suggests --checklist', () => {
  const missingPath = join(FIXTURES, 'no-such-checklist.md');
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${missingPath}`,
  ]);

  assert.equal(result.status, 2, result.stderr);
  assert.ok(result.stderr.includes(missingPath), 'should print the checklist path');
  assert.match(result.stderr, /checklist/);
  assert.match(result.stderr, /--checklist/);
  assert.match(result.stderr, /Fix/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('M2 item outside the checklist: exit 1, names the ID and lists available IDs', () => {
  const root = tempDir();
  const raw = JSON.parse(readFileSync(join(FIXTURES, 'evidence-full.json'), 'utf8')) as {
    items: Record<string, unknown>;
  };
  raw.items.G5 = { score: 4 };
  const evidence = join(root, 'evidence-unknown-id.json');
  writeFileSync(evidence, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');

  const result = score([
    `--evidence=${evidence}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /G5/);
  assert.match(result.stderr, /checklist/);
  assert.match(result.stderr, /G1/);
  assert.match(result.stderr, /G4/);
  assert.match(result.stderr, /Fix/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('M3 sparse checklist: the denominator comes from the checklist; missing items count as 0 and coverage/provisional are correct', () => {
  const args = [
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST_SPARSE}`,
  ];
  const human = score(args);

  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^Total: 62\.9$/m);
  assert.match(human.stdout, /^Grade: D$/m);
  assert.match(human.stdout, /^Coverage: 68\.6% \(35\/51\)$/m);
  assert.match(human.stdout, /^Missing items: 16$/m);
  assert.match(human.stdout, /^Evidence missing: none$/m);
  assert.match(
    human.stdout,
    /^Provisional: yes \(16 missing items, 0 explicitly unverified; treat the result as provisional\)$/m,
  );

  const json = parseJson(score([...args, '--json']).stdout);
  assert.equal(json.total, 62.9);
  assert.equal(json.grade, 'D');
  assert.equal(json.coverage, 0.686);
  assert.equal(json.provisional, true);
  assert.deepEqual(json.unverified, []);
  assert.equal(
    json.dimensions.reduce((sum, dimension) => sum + (dimension.missing ?? 0), 0),
    16,
  );

  const a = json.dimensions.find((dimension) => dimension.id === 'A');
  assert.equal(a?.items, 3);
  assert.equal(a?.provided, 2);
  assert.equal(a?.missing, 1);
  assert.equal(a?.score, 33.3);
  assert.equal(a?.weighted, 1.3);

  const g = json.dimensions.find((dimension) => dimension.id === 'G');
  assert.equal(g?.items, 5);
  assert.equal(g?.provided, 4);
  assert.equal(g?.missing, 1);
  assert.equal(g?.score, 80);
  assert.equal(g?.weighted, 16);
});

test('default checklist path: resolved from .flow.json kit.path + audit-baseline checklist; missing -> exit 2, --checklist overrides', () => {
  const project = makeProject();
  const expected = join(project.kit, CHECKLIST_REL);

  const ok = score(['--evidence=evidence.json'], project.root);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /^Total: 89\.5$/m);
  assert.match(ok.stdout, /^Missing items: 0$/m);

  rmSync(expected);
  const missing = score(['--evidence=evidence.json'], project.root);
  assert.equal(missing.status, 2, missing.stderr);
  assert.ok(missing.stderr.includes(expected), 'should print the default checklist path');
  assert.match(missing.stderr, /Checklist/);
  assert.match(missing.stderr, /--checklist/);
  assert.deepEqual(stackLines(missing.stderr), []);

  const override = score(
    ['--evidence=evidence.json', `--checklist=${CHECKLIST}`],
    project.root,
  );
  assert.equal(override.status, 0, override.stdout + override.stderr);
  assert.match(override.stdout, /^Total: 89\.5$/m);
});

test('O1 CLI full evidence: coverage=1, provisional=false, no missing evidence', () => {
  const human = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^Coverage: 100\.0% \(35\/35\)$/m);
  assert.match(human.stdout, /^Evidence missing: none$/m);
  assert.match(human.stdout, /^Provisional: no$/m);

  const json = parseJson(
    score([
      `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
      '--json',
    ]).stdout,
  );
  assert.equal(json.coverage, 1);
  assert.equal(json.provisional, false);
  assert.equal(json.evidenceMissing, 0);
});

test('O2 CLI scores without evidence pointers: coverage drops, provisional set, missing-evidence line, total unchanged', () => {
  const args = [
    `--evidence=${join(FIXTURES, 'evidence-no-pointer.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ];
  const human = score(args);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^Total: 89\.5$/m);
  assert.match(human.stdout, /^Coverage: 91\.4% \(32\/35\)$/m);
  assert.match(human.stdout, /^Evidence missing: 3 items \(scored without an evidence pointer\)$/m);
  assert.match(
    human.stdout,
    /^Provisional: yes \(0 missing items, 0 explicitly unverified, 3 missing evidence pointers; treat the result as provisional\)$/m,
  );

  const json = parseJson(score([...args, '--json']).stdout);
  assert.equal(json.total, 89.5);
  assert.equal(json.grade, 'A');
  assert.equal(json.coverage, 0.914);
  assert.equal(json.provisional, true);
  assert.equal(json.evidenceMissing, 3);
});

test('O3 CLI bad evidence type / empty string: exit 1, names the item, no stack', () => {
  for (const fixture of ['bad/evidence-not-string.json', 'bad/evidence-empty.json']) {
    const result = score([
      `--evidence=${join(FIXTURES, fixture)}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
    ]);
    assert.equal(result.status, 1, `${fixture} should exit 1: ${result.stderr}`);
    assert.match(result.stderr, /A1/);
    assert.match(result.stderr, /evidence/);
    assert.match(result.stderr, /Fix/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('O4 version mismatch: v1.0 evidence + v1.1 standard exits 1; matching versions still score', () => {
  const blocked = score([
    `--evidence=${join(FIXTURES, 'evidence-version.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.match(blocked.stderr, /v1\.0/);
  assert.match(blocked.stderr, /v1\.1/);
  assert.match(blocked.stderr, /mismatch/);
  assert.match(blocked.stderr, /rerun/);
  assert.deepEqual(stackLines(blocked.stderr), []);
  assert.equal(blocked.stdout.trim(), '');

  const reverse = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD_V10}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(reverse.status, 1, reverse.stderr);
  assert.match(reverse.stderr, /v1\.1/);
  assert.match(reverse.stderr, /v1\.0/);

  const matched = score([
    `--evidence=${join(FIXTURES, 'evidence-version.json')}`,
    `--standard=${STANDARD_V10}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(matched.status, 0, matched.stdout + matched.stderr);
  assert.match(matched.stdout, /^Total: 89\.5$/m);
  assert.match(matched.stdout, /^Warnings: none$/m);
});

test('O5 --json hashes: 64 hex chars, stable, change when standard/checklist content changes', () => {
  const args = [
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
    '--json',
  ];
  const first = parseJson(score(args).stdout);
  const second = parseJson(score(args).stdout);

  assert.match(first.standardHash, /^[0-9a-f]{64}$/);
  assert.match(first.checklistHash, /^[0-9a-f]{64}$/);
  assert.equal(first.standardHash, sha256(readFileSync(STANDARD, 'utf8')));
  assert.equal(first.checklistHash, sha256(readFileSync(CHECKLIST, 'utf8')));
  assert.equal(second.standardHash, first.standardHash);
  assert.equal(second.checklistHash, first.checklistHash);

  const root = tempDir();
  const changedStandard = join(root, 'standard.md');
  writeFileSync(
    changedStandard,
    `${readFileSync(STANDARD, 'utf8')}<!-- hash changed -->\n`,
    'utf8',
  );
  const changedStandardReport = parseJson(
    score([
      `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
      `--standard=${changedStandard}`,
      `--checklist=${CHECKLIST}`,
      '--json',
    ]).stdout,
  );
  assert.notEqual(changedStandardReport.standardHash, first.standardHash);
  assert.equal(changedStandardReport.checklistHash, first.checklistHash);

  const changedChecklist = join(root, 'checklist.md');
  writeFileSync(
    changedChecklist,
    `${readFileSync(CHECKLIST, 'utf8')}<!-- hash changed -->\n`,
    'utf8',
  );
  const changedChecklistReport = parseJson(
    score([
      `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
      `--standard=${STANDARD}`,
      `--checklist=${changedChecklist}`,
      '--json',
    ]).stdout,
  );
  assert.equal(changedChecklistReport.standardHash, first.standardHash);
  assert.notEqual(changedChecklistReport.checklistHash, first.checklistHash);
});
