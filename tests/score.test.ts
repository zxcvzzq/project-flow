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
  assert.equal(stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一个 JSON 对象');
  const data = JSON.parse(stdout) as ScoreJson;
  assert.equal(data.schemaVersion, 1, '对象型 --json 必须带顶层 schemaVersion=1');
  return data;
}

function dimensionRows(stdout: string): string[] {
  return stdout.split('\n').filter((line) => /^\| [A-P] /.test(line));
}

/** 临时项目：证据 + .flow.json + 假启动包里的标准文件；用于验证默认标准路径。 */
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
 * 16 维各 10 条，G 得 30/40、N 得 38/40、其余满分：
 * Σ(实得×权重) = 3798 → 3798 / 40 = 94.95（展示 95.0），等级必须按 94.95 判 A。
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

test('F1 正常 16 维：exit 0，人类可读表 16 行 + 总分/等级', () => {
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
  assert.match(result.stdout, /^总分：89\.5$/m);
  assert.match(result.stdout, /^等级：A$/m);
  assert.match(result.stdout, /^封顶：未命中（封顶值 67\.9）$/m);
  assert.match(result.stdout, /^命中 gate：无$/m);
  assert.match(result.stdout, /^覆盖率：100\.0%（35\/35）$/m);
  assert.match(result.stdout, /^缺条目：0$/m);
  assert.match(result.stdout, /^证据缺失：无$/m);
  assert.match(result.stdout, /^标准哈希：[0-9a-f]{12}$/m);
  assert.match(result.stdout, /^清单哈希：[0-9a-f]{12}$/m);
  assert.match(result.stdout, /^暂定：否$/m);
  assert.match(result.stdout, /^未验证：无$/m);
  assert.match(result.stdout, /^警告：无$/m);
  assert.equal(result.stderr.trim(), '');
});

test('F1b 显式 v1.1 夹具 standard-v1.1.md：同证据同结论', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD_V11}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^总分：89\.5$/m);
  assert.match(result.stdout, /^等级：A$/m);
  assert.match(result.stdout, /^封顶：未命中（封顶值 67\.9）$/m);
});

test('F2 条目 N/A 超过 1/3：仍保留该维并计分，权重不剔除', () => {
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
  assert.match(result.stdout, /^总分：89\.5$/m);
  assert.match(result.stdout, /^等级：A$/m);
});

test('F3 整维 N/A：K 不参与，权重归一', () => {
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
  assert.match(result.stdout, /^总分：89\.3$/m);
  assert.match(result.stdout, /^等级：A$/m);
  assert.match(result.stdout, /^覆盖率：100\.0%（33\/33）$/m);
  assert.match(result.stdout, /^缺条目：0$/m);
  assert.match(result.stdout, /^暂定：否$/m);
});

test('F4 N/A 无理由：exit 1，stderr 指出条目，stdout 为空，无堆栈', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'bad/na-no-reason.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /K1/);
  assert.match(result.stderr, /reason/);
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('F5 分数越界 / 非整数：exit 1，指出条目', () => {
  for (const fixture of ['bad/score-out-of-range.json', 'bad/score-not-integer.json']) {
    const result = score([
      `--evidence=${join(FIXTURES, fixture)}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
    ]);
    assert.equal(result.status, 1, `${fixture} 应 exit 1：${result.stderr}`);
    assert.match(result.stderr, /A1/);
    assert.match(result.stderr, /修法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('F6 未知维度 / 缺维度 / 条目同时给 score 与 na：exit 1', () => {
  const cases: Array<[string, RegExp]> = [
    ['bad/unknown-dimension.json', /Z1/],
    ['bad/missing-dimension.json', /缺少维度 B/],
    ['bad/both-score-and-na.json', /同时|三选一/],
    ['bad/empty-items.json', /items/],
    ['bad/gate-hit-not-boolean.json', /hit/],
  ];
  for (const [fixture, pattern] of cases) {
    const result = score([
      `--evidence=${join(FIXTURES, fixture)}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
    ]);
    assert.equal(result.status, 1, `${fixture} 应 exit 1：${result.stderr}`);
    assert.match(result.stderr, pattern);
    assert.match(result.stderr, /修法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('F7 封顶：gates 命中 → 总分 67.9，列出 gate ID，等级按封顶值判 D', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-cap.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^总分：67\.9$/m);
  assert.match(result.stdout, /^等级：D$/m);
  assert.match(result.stdout, /^封顶：命中 R1，总分封顶 67\.9$/m);
  assert.match(result.stdout, /^命中 gate：R1$/m);
});

test('F10 --json 正常：单个对象，形状与数值固定', () => {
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

test('F10 --json 封顶 / N/A / 版本阻断：字段保留原始信号', () => {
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
  assert.match(versionError.error.message, /不兼容|不一致/);
  assert.deepEqual(stackLines(version.stderr), []);
});

test('F11 未验证条目：按 0 计分、覆盖率与暂定，人类输出列出清单', () => {
  const human = score([
    `--evidence=${join(FIXTURES, 'evidence-unverified.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^总分：83\.5$/m);
  assert.match(human.stdout, /^等级：B$/m);
  assert.match(human.stdout, /^覆盖率：94\.3%（33\/35）$/m);
  assert.match(human.stdout, /^缺条目：0$/m);
  assert.match(human.stdout, /^证据缺失：无$/m);
  assert.match(human.stdout, /^暂定：是（未验证 2 条，结论仅供参考）$/m);
  assert.match(
    human.stdout,
    /^未验证：A2（A 需求与契约）：证据未归档；补证：补归档后复核$/m,
  );
  assert.match(
    human.stdout,
    /^未验证：G3（G 安全）：缺少最近一次渗透测试记录；补证：补录 2026-10 渗透测试报告$/m,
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

test('F12 某维度全部条目 N/A 且无整维声明：exit 1，提示改用整维 N/A', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'bad/all-na-dimension.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /全部/);
  assert.match(result.stderr, /整维 N\/A/);
  assert.match(result.stderr, /E/);
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('H3 判级用未取整总分：94.95 展示 95.0，等级 A（不是 A+）', () => {
  const root = tempDir();
  const evidence = join(root, 'boundary.json');
  writeFileSync(evidence, `${JSON.stringify(boundaryEvidence(), null, 2)}\n`, 'utf8');

  const human = score([
    `--evidence=${evidence}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST_TEN}`,
  ]);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^总分：95\.0$/m);
  assert.match(human.stdout, /^等级：A$/m);
  assert.match(human.stdout, /^覆盖率：100\.0%（160\/160）$/m);
  assert.match(human.stdout, /^证据缺失：无$/m);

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

test('F9 标准解析失败：exit 2，指出原因，stdout 为空，无堆栈', () => {
  const cases: Array<[string, RegExp]> = [
    ['bad/standard-weight-sum.md', /99|100/],
    ['bad/standard-missing-dimension.md', /P|16/],
    ['bad/standard-no-cap.md', /封顶/],
    ['bad/standard-grade-gap.md', /空洞/],
    ['bad/standard-grade-overlap.md', /重叠/],
    ['bad/standard-grade-no-head.md', /最高段|100/],
    ['bad/standard-grade-no-tail.md', /最低段|0 分/],
  ];
  for (const [fixture, pattern] of cases) {
    const result = score([
      `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
      `--standard=${join(FIXTURES, fixture)}`,
      `--checklist=${CHECKLIST}`,
    ]);
    assert.equal(result.status, 2, `${fixture} 应 exit 2：${result.stderr}`);
    assert.match(result.stderr, pattern);
    assert.ok(result.stderr.includes(join(FIXTURES, fixture)), '应给出标准路径');
    assert.match(result.stderr, /修法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('F9 v1.0 旧标准回归：同一证据按整数封顶 69 复算，结果不回归', () => {
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-version.json')}`,
    `--standard=${STANDARD_V10}`,
    `--checklist=${CHECKLIST}`,
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^总分：89\.5$/m);
  assert.match(result.stdout, /^等级：A$/m);
  assert.match(result.stdout, /^封顶：未命中（封顶值 69）$/m);
  assert.match(result.stdout, /^证据缺失：无$/m);
  assert.match(result.stdout, /^警告：无$/m);
});

test('默认标准路径：从 .flow.json 的 kit.path + 07-基准/… 读取', () => {
  const project = makeProject();

  const ok = score(['--evidence=evidence.json'], project.root);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /^总分：89\.5$/m);

  const expected = join(project.kit, STANDARD_REL);
  rmSync(expected);
  const missing = score(['--evidence=evidence.json'], project.root);
  assert.equal(missing.status, 2, missing.stderr);
  assert.ok(missing.stderr.includes(expected), '应给出默认标准路径');
  assert.match(missing.stderr, /--standard/);
  assert.deepEqual(stackLines(missing.stderr), []);
});

test('默认标准路径：缺 .flow.json → exit 2，可用 --standard 覆盖', () => {
  const root = tempDir();
  const evidence = join(root, 'evidence.json');
  copyFileSync(join(FIXTURES, 'evidence-full.json'), evidence);

  const missingConfig = score([`--evidence=${evidence}`], root);
  assert.equal(missingConfig.status, 2, missingConfig.stderr);
  assert.match(missingConfig.stderr, /\.flow\.json/);
  assert.deepEqual(stackLines(missingConfig.stderr), []);

  const onlyStandard = score([`--evidence=${evidence}`, `--standard=${STANDARD}`], root);
  assert.equal(onlyStandard.status, 2, onlyStandard.stderr);
  assert.match(onlyStandard.stderr, /清单/);
  assert.match(onlyStandard.stderr, /--checklist/);
  assert.deepEqual(stackLines(onlyStandard.stderr), []);

  const override = score(
    [`--evidence=${evidence}`, `--standard=${STANDARD}`, `--checklist=${CHECKLIST}`],
    root,
  );
  assert.equal(override.status, 0, override.stdout + override.stderr);
  assert.match(override.stdout, /^总分：89\.5$/m);
});

test('证据读取失败：文件不存在 / 是目录 → exit 2；坏 JSON → exit 1', () => {
  const missing = score([
    `--evidence=${join(FIXTURES, 'no-such-evidence.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(missing.status, 2, missing.stderr);
  assert.match(missing.stderr, /证据/);
  assert.match(missing.stderr, /修法/);
  assert.deepEqual(stackLines(missing.stderr), []);

  const directory = score([
    `--evidence=${ROOT}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(directory.status, 2, directory.stderr);
  assert.match(directory.stderr, /普通文件|目录/);
  assert.deepEqual(stackLines(directory.stderr), []);

  const malformed = score([
    `--evidence=${join(FIXTURES, 'bad/malformed.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(malformed.status, 1, malformed.stderr);
  assert.match(malformed.stderr, /JSON/);
  assert.match(malformed.stderr, /修法/);
  assert.deepEqual(stackLines(malformed.stderr), []);
  assert.equal(malformed.stdout.trim(), '');
});

test('用法错误：缺 --evidence / 空值 / 未知标志 / 位置参数 → exit 2', () => {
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
    assert.equal(result.status, 2, `${args.join(' ')} 应 exit 2：${result.stderr}`);
    assert.match(result.stderr, /用法/);
    assert.match(result.stderr, /修法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('帮助文本列出 score、--evidence、--standard、--checklist 与 --json', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow score/);
  assert.match(result.stdout, /--evidence/);
  assert.match(result.stdout, /--standard/);
  assert.match(result.stdout, /--checklist/);
  assert.match(result.stdout, /审计清单/);
});

test('证据文件不被修改：计算前后字节一致', () => {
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

test('M1 坏清单：exit 2，点名原因与路径，stdout 为空、无堆栈', () => {
  const cases: Array<[string, RegExp]> = [
    ['checklist-bad/missing-dimension.md', /P|16/],
    ['checklist-bad/duplicate.md', /重复/],
    ['checklist-bad/prefix-wrong.md', /前缀|维度|B3/],
    ['checklist-bad/empty-dimension.md', /P|至少|条/],
    ['checklist-bad/malformed-item.md', /行|解析|条目/],
  ];
  for (const [fixture, pattern] of cases) {
    const path = join(FIXTURES, fixture);
    const result = score([
      `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
      `--standard=${STANDARD}`,
      `--checklist=${path}`,
    ]);
    assert.equal(result.status, 2, `${fixture} 应 exit 2：${result.stderr}`);
    assert.match(result.stderr, pattern);
    assert.ok(result.stderr.includes(path), '应给出清单路径');
    assert.match(result.stderr, /修法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('M1 清单读取失败：不存在 → exit 2，提示 --checklist', () => {
  const missingPath = join(FIXTURES, 'no-such-checklist.md');
  const result = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${missingPath}`,
  ]);

  assert.equal(result.status, 2, result.stderr);
  assert.ok(result.stderr.includes(missingPath), '应给出清单路径');
  assert.match(result.stderr, /清单/);
  assert.match(result.stderr, /--checklist/);
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('M2 清单外条目：exit 1，点名 ID 并给出该维可用范围', () => {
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
  assert.match(result.stderr, /清单/);
  assert.match(result.stderr, /G1/);
  assert.match(result.stderr, /G4/);
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('M3 稀疏清单：分母来自清单，缺条目按 0 计入分母、覆盖率与暂定正确', () => {
  const args = [
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST_SPARSE}`,
  ];
  const human = score(args);

  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^总分：62\.9$/m);
  assert.match(human.stdout, /^等级：D$/m);
  assert.match(human.stdout, /^覆盖率：68\.6%（35\/51）$/m);
  assert.match(human.stdout, /^缺条目：16$/m);
  assert.match(human.stdout, /^证据缺失：无$/m);
  assert.match(
    human.stdout,
    /^暂定：是（缺条目 16 条、显式未验证 0 条，结论仅供参考）$/m,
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

test('默认清单路径：从 .flow.json 的 kit.path + 07-基准/…清单 读取；缺清单 exit 2，可用 --checklist 覆盖', () => {
  const project = makeProject();
  const expected = join(project.kit, CHECKLIST_REL);

  const ok = score(['--evidence=evidence.json'], project.root);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /^总分：89\.5$/m);
  assert.match(ok.stdout, /^缺条目：0$/m);

  rmSync(expected);
  const missing = score(['--evidence=evidence.json'], project.root);
  assert.equal(missing.status, 2, missing.stderr);
  assert.ok(missing.stderr.includes(expected), '应给出默认清单路径');
  assert.match(missing.stderr, /清单/);
  assert.match(missing.stderr, /--checklist/);
  assert.deepEqual(stackLines(missing.stderr), []);

  const override = score(
    ['--evidence=evidence.json', `--checklist=${CHECKLIST}`],
    project.root,
  );
  assert.equal(override.status, 0, override.stdout + override.stderr);
  assert.match(override.stdout, /^总分：89\.5$/m);
});

test('O1 CLI 全量证据：coverage=1、provisional=false、证据缺失：无', () => {
  const human = score([
    `--evidence=${join(FIXTURES, 'evidence-full.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^覆盖率：100\.0%（35\/35）$/m);
  assert.match(human.stdout, /^证据缺失：无$/m);
  assert.match(human.stdout, /^暂定：否$/m);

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

test('O2 CLI 有分数无证据：coverage 下降、provisional、证据缺失行、总分不变', () => {
  const args = [
    `--evidence=${join(FIXTURES, 'evidence-no-pointer.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ];
  const human = score(args);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /^总分：89\.5$/m);
  assert.match(human.stdout, /^覆盖率：91\.4%（32\/35）$/m);
  assert.match(human.stdout, /^证据缺失：3 条（有分数但无证据指针）$/m);
  assert.match(
    human.stdout,
    /^暂定：是（缺条目 0 条、显式未验证 0 条、证据缺失 3 条，结论仅供参考）$/m,
  );

  const json = parseJson(score([...args, '--json']).stdout);
  assert.equal(json.total, 89.5);
  assert.equal(json.grade, 'A');
  assert.equal(json.coverage, 0.914);
  assert.equal(json.provisional, true);
  assert.equal(json.evidenceMissing, 3);
});

test('O3 CLI 坏 evidence 类型 / 空串：exit 1，点名条目，无堆栈', () => {
  for (const fixture of ['bad/evidence-not-string.json', 'bad/evidence-empty.json']) {
    const result = score([
      `--evidence=${join(FIXTURES, fixture)}`,
      `--standard=${STANDARD}`,
      `--checklist=${CHECKLIST}`,
    ]);
    assert.equal(result.status, 1, `${fixture} 应 exit 1：${result.stderr}`);
    assert.match(result.stderr, /A1/);
    assert.match(result.stderr, /evidence/);
    assert.match(result.stderr, /修法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('O4 版本不一致：v1.0 证据 + v1.1 标准 exit 1；匹配版本仍可算', () => {
  const blocked = score([
    `--evidence=${join(FIXTURES, 'evidence-version.json')}`,
    `--standard=${STANDARD}`,
    `--checklist=${CHECKLIST}`,
  ]);
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.match(blocked.stderr, /v1\.0/);
  assert.match(blocked.stderr, /v1\.1/);
  assert.match(blocked.stderr, /匹配版本/);
  assert.match(blocked.stderr, /重跑/);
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
  assert.match(matched.stdout, /^总分：89\.5$/m);
  assert.match(matched.stdout, /^警告：无$/m);
});

test('O5 --json 哈希：64 位、稳定、换标准/清单内容后变化', () => {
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
