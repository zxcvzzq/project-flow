import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FIXTURES = join(ROOT, 'tests/fixtures/lesson');
/** Each test file uses its own FLOW_HOME so the real ~/.project-flow is never touched. */
const TEST_HOME = join(mkdtempSync(join(tmpdir(), 'flow-lesson-home-')), 'home');
const NORMAL = join(FIXTURES, 'receipt-normal.md');
const NORMAL_COPY = join(FIXTURES, 'receipt-normal-copy.md');
const NO_SECTION = join(FIXTURES, 'receipt-no-section.md');
const NONE = join(FIXTURES, 'receipt-none.md');
const NONE_VARIANT = join(FIXTURES, 'receipt-none-variant.md');
const NONE_SLASH = join(FIXTURES, 'receipt-none-slash.md');
const MISSING_FIELDS = join(FIXTURES, 'receipt-missing-fields.md');
const EMPTY_FIELD = join(FIXTURES, 'receipt-empty-field.md');
const STAR_BULLETS = join(FIXTURES, 'receipt-star-bullets.md');
const NO_LAST_VERIFIED = join(FIXTURES, 'receipt-no-last-verified.md');
const NO_FRONT_MATTER = join(FIXTURES, 'receipt-no-front-matter.md');
const LEDGER_TWO = join(FIXTURES, 'ledger-two.md');
const LEDGER_THREE = join(FIXTURES, 'ledger-three.md');
const DEFAULT_LEDGER = 'docs/engineering/ledger/经验台账.md';

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(
  args: string[],
  cwd = ROOT,
  env: NodeJS.ProcessEnv = { FLOW_HOME: TEST_HOME },
): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    cwd,
    env: { ...process.env, ...env },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function lesson(
  args: string[],
  cwd = ROOT,
  env?: NodeJS.ProcessEnv,
): RunResult {
  return run(['lesson', ...args], cwd, env);
}

function tempDir(prefix = 'flow-lesson-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function ledgerIn(dir: string): string {
  return join(dir, DEFAULT_LEDGER);
}

function readText(path: string): string {
  return readFileSync(path, 'utf8');
}

function copyLedger(fixture: string, name = 'ledger.md'): { dir: string; path: string } {
  const dir = tempDir();
  const path = join(dir, name);
  copyFileSync(fixture, path);
  return { dir, path };
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function assertNoStack(result: RunResult): void {
  assert.deepEqual(stackLines(result.stderr), [], 'stderr must not contain a stack trace');
}

test('G1 normal capture: exit 0, writes default ledger entry L-001 with six fields', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /Recorded L-001: 非法参数必须显式失败，不能回落默认值/);

  const ledger = readText(ledgerIn(dir));
  for (const expected of [
    '# Project lesson ledger',
    '> Appended by `flow lesson add`; every entry starts as CANDIDATE and a human changes the status on promotion.',
    '## L-001 · 非法参数必须显式失败，不能回落默认值',
    '- status: CANDIDATE',
    `- source: ${NORMAL} @ f807d5d`,
    '- recorded: 2026-10-24',
    '- trigger: 改 CLI 参数解析',
    '- conclusion: 非法参数必须显式失败，不能回落默认值',
    '- evidence: DESIGN §10.1；tests/cli.test.ts',
    '- scope: 所有 CLI 命令',
    '- invalidation: 参数解析换成库且库自身抛错',
    '- review: 2026-10-24',
  ]) {
    assert.ok(ledger.includes(`${expected}\n`), `ledger is missing: ${expected}`);
  }
  assert.match(ledger, /^- content hash: [0-9a-f]{12}$/m);
});

test('G2 missing findings section: exit 1 naming the missing section, no ledger created', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${NO_SECTION}`, `--dir=${dir}`]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Receipt is missing the "## 本次发现"/);
  assert.equal(existsSync(ledgerIn(dir)), false);
  assert.equal(existsSync(join(dir, 'docs')), false);
});

test('G3 content is a Chinese no-op (bare/suffixed forms): exit 0, no ledger and no directory', () => {
  for (const fixture of [NONE, NONE_VARIANT, NONE_SLASH]) {
    const dir = tempDir();
    const result = lesson(['add', '--to=project', `--from=${fixture}`, `--dir=${dir}`]);

    assert.equal(result.status, 0, `${fixture} should exit 0`);
    assert.match(result.stdout, /No new entries; nothing recorded./);
    assert.equal(existsSync(ledgerIn(dir)), false);
    assert.equal(existsSync(join(dir, 'docs')), false);
  }
});

test('G3b English none/no new/no additions are not no-op placeholders: exit 1, no ledger', () => {
  for (const content of ['none', 'no new', 'no additions']) {
    const dir = tempDir();
    const path = join(dir, 'receipt.md');
    const text = readText(NONE).replace(/## 本次发现\n\n无\n?$/, `## 本次发现\n\n${content}\n`);
    assert.ok(text.includes(content), 'fixture rewrite failed');
    writeFileSync(path, text, 'utf8');

    const result = lesson(['add', '--to=project', `--from=${path}`, `--dir=${dir}`]);
    assert.equal(result.status, 1, `${content}: ${result.stdout}${result.stderr}`);
    assert.match(result.stderr, /## 本次发现 is missing fields/);
    assert.equal(existsSync(ledgerIn(dir)), false);
  }
});

test('G4 missing fields/empty values: exit 1 listing each missing field', () => {
  const dir = tempDir();
  const missing = lesson(['add', '--to=project', `--from=${MISSING_FIELDS}`, `--dir=${dir}`]);

  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /## 本次发现 is missing fields/);
  for (const field of ['evidence', 'scope', 'invalidation', 'review date']) {
    assert.match(missing.stderr, new RegExp(field));
  }
  assert.doesNotMatch(missing.stderr, /missing fields:.*(trigger|conclusion)/);
  assert.equal(existsSync(ledgerIn(dir)), false);

  const emptyDir = tempDir();
  const empty = lesson(['add', '--to=project', `--from=${EMPTY_FIELD}`, `--dir=${emptyDir}`]);
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /missing fields: evidence/);
  assert.equal(existsSync(ledgerIn(emptyDir)), false);
});

test('G5 duplicate capture: second run exits 1 with "already recorded", ledger byte-identical', () => {
  const dir = tempDir();
  const first = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);
  assert.equal(first.status, 0);
  const before = readText(ledgerIn(dir));

  const second = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /Already recorded/);
  assert.equal(readText(ledgerIn(dir)), before);

  // The same content hash from a different receipt path/date must also be rejected.
  const copy = lesson(['add', '--to=project', `--from=${NORMAL_COPY}`, `--dir=${dir}`]);
  assert.equal(copy.status, 1);
  assert.match(copy.stderr, /Already recorded/);
  assert.equal(readText(ledgerIn(dir)), before);
});

test('consecutive captures: L-001/L-002 increment, header appears once, both hashes present', () => {
  const dir = tempDir();
  assert.equal(lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]).status, 0);
  const second = lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${dir}`]);

  assert.equal(second.status, 0);
  assert.match(second.stdout, /Recorded L-002:/);
  const ledger = readText(ledgerIn(dir));
  assert.equal((ledger.match(/^# Project lesson ledger$/gm) ?? []).length, 1);
  assert.ok(ledger.includes('## L-001 · 非法参数必须显式失败，不能回落默认值'));
  assert.ok(ledger.includes('## L-002 · 中文宽度必须按显示宽度算，不按字符数'));
  assert.equal((ledger.match(/^- content hash:/gm) ?? []).length, 2);
});

test('G6 ID increment: with L-003 present the new entry is L-004 and old entries survive', () => {
  const { path } = copyLedger(LEDGER_THREE);
  const result = lesson(['add', '--to=project', `--from=${NORMAL}`, `--ledger=${path}`]);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /Recorded L-004:/);
  const ledger = readText(path);
  assert.ok(ledger.includes('## L-001 · 结论一'));
  assert.ok(ledger.includes('## L-003 · 结论三'));
  assert.ok(ledger.includes('## L-004 · 非法参数必须显式失败，不能回落默认值'));
  assert.ok(ledger.indexOf('## L-003') < ledger.indexOf('## L-004'));
});

test('G7 list / --json: ascending by ID with correct fields and format', () => {
  const { path } = copyLedger(LEDGER_TWO);
  const human = lesson(['list', `--ledger=${path}`]);

  assert.equal(human.status, 0);
  assert.deepEqual(human.stdout.trimEnd().split('\n'), [
    '[project] L-001  CANDIDATE  结论一',
    '[project] L-002  CANDIDATE  结论二',
  ]);

  const json = lesson(['list', `--ledger=${path}`, '--json']);
  assert.equal(json.status, 0);
  assert.equal(json.stdout.trim().split('\n').length, 1, '--json stdout must be a single line');
  assert.deepEqual(JSON.parse(json.stdout), {
    schemaVersion: 1,
    entries: [
      {
        id: 'L-001',
        status: 'CANDIDATE',
        conclusion: '结论一',
        source: 'docs/engineering/tasks/交付-A.md @ f807d5d',
        date: '2026-10-20',
        hash: '111111111111',
        sourceDomain: 'project',
      },
      {
        id: 'L-002',
        status: 'CANDIDATE',
        conclusion: '结论二',
        source: 'docs/engineering/tasks/交付-B.md @ abc1234',
        date: '2026-10-21',
        hash: '222222222222',
        sourceDomain: 'project',
      },
    ],
    total: 2,
    truncated: false,
  });

  // Default ledger: the project lesson ledger under --dir
  const dir = tempDir();
  assert.equal(lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]).status, 0);
  const viaDir = lesson(['list', `--dir=${dir}`]);
  assert.equal(viaDir.status, 0);
  assert.deepEqual(viaDir.stdout.trimEnd().split('\n'), [
    '[project] L-001  CANDIDATE  非法参数必须显式失败，不能回落默认值',
  ]);
});

test('F14 list --json without a ledger: empty entries (one line), exit 0, no human text', () => {
  const dir = tempDir();
  const result = lesson(['list', `--dir=${dir}`, '--json']);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), { schemaVersion: 1, entries: [], total: 0, truncated: false });
  assert.equal(result.stdout.trim().split('\n').length, 1);
  // Human-readable mode keeps its original hint.
  const human = lesson(['list', `--dir=${dir}`]);
  assert.equal(human.status, 0);
  assert.equal(
    human.stdout.trim(),
    `Ledger is empty (operator ledger ${join(TEST_HOME, 'experience/ledger.md')} does not exist; project ledger ${ledgerIn(dir)} does not exist)`,
  );
});

test('G8 promote: proposal has six fields plus E1/GLOBAL/PROPOSED and never writes the ledger', () => {
  const { path } = copyLedger(LEDGER_TWO);
  const before = readText(path);
  const result = lesson(['promote', '--id=L-001', `--ledger=${path}`]);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  for (const expected of [
    '# Starter-kit improvement proposal: 结论一',
    '## Candidate entry',
    '- ID: L-001',
    '- Maturity: E1_EVIDENCED',
    '- Scope: GLOBAL',
    '- Status: PROPOSED',
    '- Source: docs/engineering/tasks/交付-A.md @ f807d5d',
    '- Trigger: 触发一',
    '- Conclusion: 结论一',
    '- Evidence: 证据一；DESIGN §9',
    '- Applies to: 范围一',
    '- Invalidation: 失效一',
    '- Review: 2026-10-20',
    '## Boundary',
    'Single-project evidence',
    'Not cross-project verified',
    'Needs review',
  ]) {
    assert.ok(result.stdout.includes(expected), `proposal is missing: ${expected}`);
  }
  assert.equal(readText(path), before, 'promote must not modify the ledger');

  const again = lesson(['promote', '--id=L-001', `--ledger=${path}`]);
  assert.equal(again.status, 0);
  assert.equal(again.stdout, result.stdout, 'the same input must produce byte-identical output');
});

test('G9 promote unknown --id: exit 1, empty stdout', () => {
  const { path } = copyLedger(LEDGER_TWO);
  const before = readText(path);
  const result = lesson(['promote', '--id=L-009', `--ledger=${path}`]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /L-009/);
  assert.equal(result.stdout, '');
  assert.equal(readText(path), before);
});

test('G10 --out exists without --force: exit 2 and original intact; --force overwrites', () => {
  const { dir, path } = copyLedger(LEDGER_TWO);
  const out = join(dir, '提案.md');
  writeFileSync(out, 'original\n', 'utf8');

  const blocked = lesson(['promote', '--id=L-001', `--ledger=${path}`, `--out=${out}`]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /Output file already exists/);
  assert.equal(blocked.stdout, '');
  assert.equal(readText(out), 'original\n');

  const forced = lesson([
    'promote',
    '--id=L-001',
    `--ledger=${path}`,
    `--out=${out}`,
    '--force',
  ]);
  assert.equal(forced.status, 0);
  assert.match(forced.stdout, /Wrote /);
  assert.match(readText(out), /^# Starter-kit improvement proposal: 结论一/);

  const noParent = lesson([
    'promote',
    '--id=L-001',
    `--ledger=${path}`,
    `--out=${join(dir, 'missing-dir', '提案.md')}`,
  ]);
  assert.equal(noParent.status, 2);
  assert.match(noParent.stderr, /Output directory does not exist/);
});

test('G11 bad arguments/corrupt ledger: exit 2, no stack trace', () => {
  const dir = tempDir();
  const badLedger = join(dir, 'ledger-as-dir');
  mkdirSync(badLedger);

  const badCases: string[][] = [
    ['add', '--to=project', `--from=${NORMAL}`, `--ledger=${badLedger}`],
    ['list', `--ledger=${badLedger}`],
    ['promote', '--id=L-001', `--ledger=${badLedger}`],
    ['add', `--from=${NORMAL}`, '--nope'],
    ['add', `--from=${NORMAL}`, '--force'],
    ['list', '--json', '--nope'],
    ['promote'],
    ['promote', '--id='],
    ['frobnicate'],
    [],
  ];
  for (const args of badCases) {
    const result = lesson(args);
    assert.equal(result.status, 2, `args ${JSON.stringify(args)} should exit 2`);
    if (args.includes('--json')) {
      // JSON mode: errors go only through the stdout envelope, so stderr must be empty.
      assert.equal(result.stderr, '', `stderr should be empty for args ${JSON.stringify(args)}`);
      const envelope = JSON.parse(result.stdout) as {
        schemaVersion: number;
        ok: boolean;
        error: { code: string; message: string };
      };
      assert.equal(envelope.schemaVersion, 1);
      assert.equal(envelope.ok, false);
      assert.equal(envelope.error.code, 'usage');
    } else {
      assert.notEqual(result.stderr, '', `args ${JSON.stringify(args)} should explain the error`);
    }
    assertNoStack(result);
  }

  const promoteForceNoOut = lesson(['promote', '--id=L-001', '--force']);
  assert.equal(promoteForceNoOut.status, 2);
  assertNoStack(promoteForceNoOut);

  // Ledger write failure (the ledger parent is a file): exit 2 and no partial entry.
  const fileAsDir = join(dir, 'not-a-dir');
  writeFileSync(fileAsDir, 'x', 'utf8');
  const writeFail = lesson([
    'add',
    '--to=project',
    `--from=${NORMAL}`,
    `--ledger=${join(fileAsDir, '台账.md')}`,
  ]);
  assert.equal(writeFail.status, 2);
  assertNoStack(writeFail);
  assert.equal(existsSync(join(fileAsDir, '台账.md')), false);
});

test('read errors: missing receipt/not a file -> exit 2; no front matter -> exit 2', () => {
  const dir = tempDir();

  const missing = lesson(['add', '--to=project', `--from=${join(dir, '不存在.md')}`, `--dir=${dir}`]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /Delivery record not found/);
  assert.equal(missing.stdout, '');

  const dirAsReceipt = lesson(['add', '--to=project', `--from=${dir}`, `--dir=${dir}`]);
  assert.equal(dirAsReceipt.status, 2);
  assertNoStack(dirAsReceipt);

  const noFrontMatter = lesson(['add', '--to=project', `--from=${NO_FRONT_MATTER}`, `--dir=${dir}`]);
  assert.equal(noFrontMatter.status, 2);
  assert.match(noFrontMatter.stderr, /front matter/);
  assertNoStack(noFrontMatter);
  assert.equal(existsSync(ledgerIn(dir)), false);
});

test('missing last_verified: exit 1, nothing written', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${NO_LAST_VERIFIED}`, `--dir=${dir}`]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /last_verified/);
  assert.equal(existsSync(ledgerIn(dir)), false);
});

test('leading * and indentation: fields still parse and the date comes from receipt last_verified', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${dir}`]);

  assert.equal(result.status, 0);
  const ledger = readText(ledgerIn(dir));
  assert.ok(ledger.includes('- trigger: 表格列宽计算'));
  assert.ok(ledger.includes('- conclusion: 中文宽度必须按显示宽度算，不按字符数'));
  assert.ok(ledger.includes('- recorded: 2026-10-21'));
  assert.ok(ledger.includes(`- source: ${STAR_BULLETS} @ abc1234`));
});

test('missing ledger: list exits 0 with a message; promote exits 1', () => {
  const dir = tempDir();
  const listed = lesson(['list', `--dir=${dir}`]);
  assert.equal(listed.status, 0);
  assert.equal(
    listed.stdout.trim(),
    `Ledger is empty (operator ledger ${join(TEST_HOME, 'experience/ledger.md')} does not exist; project ledger ${ledgerIn(dir)} does not exist)`,
  );

  const promoted = lesson(['promote', '--id=L-001', `--dir=${dir}`]);
  assert.equal(promoted.status, 1);
  assert.match(promoted.stderr, /L-001/);
});

test('P1 atomic write: no .tmp-* leftovers after add, lock removed', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);
  assert.equal(result.status, 0);

  const ledgerDir = dirname(ledgerIn(dir));
  assert.deepEqual(
    readdirSync(ledgerDir).filter((name) => name.includes('.tmp-')),
    [],
  );
  assert.equal(existsSync(`${ledgerIn(dir)}.lock`), false, 'the lock should be removed after success');
});

test('P2 lesson lock: an existing <ledger>.lock makes add exit 2 with the ledger unchanged; add works after removal', () => {
  const dir = tempDir();
  assert.equal(lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]).status, 0);
  const before = readText(ledgerIn(dir));
  const lockPath = `${ledgerIn(dir)}.lock`;
  writeFileSync(lockPath, '999999\n', 'utf8');

  const blocked = lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${dir}`]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /Another flow process/);
  assertNoStack(blocked);
  assert.equal(readText(ledgerIn(dir)), before, 'the ledger must not change while locked');
  assert.equal(existsSync(lockPath), true, 'a lock held by another process must not be removed here');

  // A locked run must not leave partial temporary files either.
  assert.deepEqual(
    readdirSync(dirname(lockPath)).filter((name) => name.includes('.tmp-')),
    [],
  );

  unlinkSync(lockPath);
  const after = lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${dir}`]);
  assert.equal(after.status, 0);
  assert.match(after.stdout, /Recorded L-002/);
  assert.equal(existsSync(lockPath), false, 'the lock should be removed after a successful add');
});

test('P2 lesson lock: an invalid or duplicate capture also releases the lock', () => {
  const dir = tempDir();
  const lockPath = `${ledgerIn(dir)}.lock`;

  const invalid = lesson(['add', '--to=project', `--from=${NO_SECTION}`, `--dir=${dir}`]);
  assert.equal(invalid.status, 1);
  assert.equal(existsSync(lockPath), false);

  assert.equal(lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]).status, 0);
  const duplicate = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);
  assert.equal(duplicate.status, 1);
  assert.equal(existsSync(lockPath), false);
});


/** Operator home fixture: an isolated directory per case so cases cannot interfere. */
function operatorHome(): { home: string; ledger: string; env: NodeJS.ProcessEnv } {
  const home = join(tempDir('flow-lesson-operator-'), 'home');
  return {
    home,
    ledger: join(home, 'experience', 'ledger.md'),
    env: { FLOW_HOME: home },
  };
}

interface FindingFixture {
  trigger: string;
  conclusion: string;
  evidence: string;
  scope: string;
  invalidation: string;
  reviewDate: string;
}

function writeReceipt(dir: string, name: string, finding: FindingFixture): string {
  const path = join(dir, name);
  writeFileSync(
    path,
    [
      '---',
      `title: ${name}`,
      'doc_type: record',
      'status: READY_FOR_REVIEW',
      'last_verified: 2026-10-28',
      'verified_against: 0123456',
      '---',
      '',
      '# 交付记录',
      '',
      '## 本次发现',
      '',
      `- 触发信号：${finding.trigger}`,
      `- 一句话结论：${finding.conclusion}`,
      `- 证据：${finding.evidence}`,
      `- 适用范围：${finding.scope}`,
      `- 失效条件：${finding.invalidation}`,
      `- 复核日期：${finding.reviewDate}`,
      '',
    ].join('\n'),
    'utf8',
  );
  return path;
}

const UNSAFE_FINDING: FindingFixture = {
  trigger: '在 /Users/alice/work/project 复现',
  conclusion: '联系 alice@example.com 或访问 http://example.com/issue',
  evidence: '服务 10.1.2.3；UUID 550e8400-e29b-41d4-a716-446655440000',
  scope: '所有 CLI 命令',
  invalidation: '改用脱敏后的地址',
  reviewDate: '2026-10-28',
};

test('OP1 capture defaults to the operator library: $FLOW_HOME/experience/ledger.md, OP-001 first, directory created on first use', () => {
  const { home, ledger, env } = operatorHome();
  const result = lesson(['add', `--from=${NORMAL}`], ROOT, env);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /Recorded OP-001:/);
  assert.equal(existsSync(ledger), true);
  const text = readText(ledger);
  assert.ok(text.startsWith('# Operator lesson ledger\n'));
  assert.ok(text.includes('## OP-001 · 非法参数必须显式失败，不能回落默认值'));
  assert.ok(text.includes('- recorded: 2026-10-24'));
  assert.equal(existsSync(`${ledger}.lock`), false);
  assert.deepEqual(
    readdirSync(dirname(ledger)).filter((name) => name.includes('.tmp-')),
    [],
  );

  const second = lesson(['add', `--from=${STAR_BULLETS}`], ROOT, env);
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /Recorded OP-002:/);
  const after = readText(ledger);
  assert.equal((after.match(/^# Operator lesson ledger$/gm) ?? []).length, 1);
  assert.ok(after.indexOf('## OP-001') < after.indexOf('## OP-002'));
  assert.equal(existsSync(join(home, 'experience')), true);
});

test('OP2 duplicate operator capture: content hash conflict exits 1 with the ledger byte-identical', () => {
  const { ledger, env } = operatorHome();
  const first = lesson(['add', `--from=${NORMAL}`], ROOT, env);
  assert.equal(first.status, 0, first.stderr);
  const before = readText(ledger);

  const second = lesson(['add', `--from=${NORMAL_COPY}`], ROOT, env);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /Already recorded/);
  assert.equal(readText(ledger), before);
  assert.equal(existsSync(`${ledger}.lock`), false);
});

test('OP3 invalid --to exits 2; --ledger without --to means project; --to=operator plus --ledger conflicts', () => {
  const dir = tempDir();
  const bad = lesson(['add', `--from=${NORMAL}`, '--to=frobnicate']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--to/);
  assertNoStack(bad);

  // Legacy use: an explicit --ledger without --to still writes the project ledger (L-001) and never silently switches to the operator library.
  const inferredLedger = join(dir, '旧用法台账.md');
  const inferred = lesson(['add', `--from=${NORMAL}`, `--ledger=${inferredLedger}`]);
  assert.equal(inferred.status, 0, inferred.stderr);
  assert.match(inferred.stdout, /Recorded L-001/);
  const inferredText = readText(inferredLedger);
  assert.ok(inferredText.startsWith('# Project lesson ledger'));
  assert.ok(inferredText.includes('## L-001'));

  const conflictLedger = join(dir, '冲突台账.md');
  const conflict = lesson([
    'add',
    '--to=operator',
    `--ledger=${conflictLedger}`,
    `--from=${NORMAL}`,
  ]);
  assert.equal(conflict.status, 2);
  assert.match(conflict.stderr, /--ledger/);
  assertNoStack(conflict);
  assert.equal(existsSync(conflictLedger), false);
});

test('OP4 operator capture redaction scan: each hit listed, exit 1, no directory or file created', () => {
  const { home, ledger, env } = operatorHome();
  const receipt = writeReceipt(tempDir(), 'unsafe.md', UNSAFE_FINDING);

  const result = lesson(['add', `--from=${receipt}`], ROOT, env);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /suspected sensitive data/);
  for (const expected of ['absolute path', '/Users/alice/work/project', 'email address', 'alice@example.com', 'IPv4 address', '10.1.2.3', 'non-local URL', 'http://example.com/issue', 'long hex string/UUID']) {
    assert.match(result.stderr, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.equal(existsSync(join(home, 'experience')), false);
  assert.equal(existsSync(ledger), false);
  assertNoStack(result);
});

test('OP5 explicit --allow-unsafe override: prints "not redacted, needs review" and records', () => {
  const { ledger, env } = operatorHome();
  const receipt = writeReceipt(tempDir(), 'unsafe.md', UNSAFE_FINDING);

  const result = lesson(['add', `--from=${receipt}`, '--allow-unsafe'], ROOT, env);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /not redacted, needs review/);
  assert.match(result.stderr, /field "触发信号"/);
  assert.match(result.stdout, /Recorded OP-001/);
  assert.ok(readText(ledger).includes('/Users/alice/work/project'));
});

test('OP6 project capture is not scanned: the same unredacted receipt succeeds with --to=project', () => {
  const dir = tempDir();
  const receipt = writeReceipt(tempDir(), 'unsafe.md', UNSAFE_FINDING);

  const result = lesson(['add', '--to=project', `--from=${receipt}`, `--dir=${dir}`]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const text = readText(ledgerIn(dir));
  assert.ok(text.includes('/Users/alice/work/project'));
  assert.ok(text.includes('## L-001'));
});

test('OP7 list --source: defaults to all with [operator]/[project] per row; single sources selectable', () => {
  const { env } = operatorHome();
  const projectDir = tempDir();
  assert.equal(lesson(['add', `--from=${NORMAL}`], ROOT, env).status, 0);
  assert.equal(
    lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${projectDir}`], ROOT, env).status,
    0,
  );

  const all = lesson(['list', `--dir=${projectDir}`], ROOT, env);
  assert.equal(all.status, 0, all.stderr);
  assert.deepEqual(all.stdout.trimEnd().split('\n'), [
    '[operator] OP-001  CANDIDATE  非法参数必须显式失败，不能回落默认值',
    '[project] L-001  CANDIDATE  中文宽度必须按显示宽度算，不按字符数',
  ]);

  const operatorOnly = lesson(['list', '--source=operator', `--dir=${projectDir}`], ROOT, env);
  assert.equal(operatorOnly.status, 0);
  assert.deepEqual(operatorOnly.stdout.trimEnd().split('\n'), [
    '[operator] OP-001  CANDIDATE  非法参数必须显式失败，不能回落默认值',
  ]);

  const projectOnly = lesson(['list', '--source=project', `--dir=${projectDir}`], ROOT, env);
  assert.equal(projectOnly.status, 0);
  assert.deepEqual(projectOnly.stdout.trimEnd().split('\n'), [
    '[project] L-001  CANDIDATE  中文宽度必须按显示宽度算，不按字符数',
  ]);

  const json = lesson(['list', `--dir=${projectDir}`, '--json'], ROOT, env);
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    entries: Array<{ id: string; sourceDomain: string }>;
  };
  assert.equal(data.schemaVersion, 1);
  assert.deepEqual(
    data.entries.map((entry) => [entry.id, entry.sourceDomain]),
    [
      ['OP-001', 'operator'],
      ['L-001', 'project'],
    ],
  );

  const bad = lesson(['list', '--source=frobnicate'], ROOT, env);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--source/);
});

test('OP8 promote --id=OP-001 reads the operator library and marks cross-project evidence; missing exits 1', () => {
  const { env } = operatorHome();
  assert.equal(lesson(['add', `--from=${NORMAL}`], ROOT, env).status, 0);

  const promoted = lesson(['promote', '--id=OP-001'], ROOT, env);
  assert.equal(promoted.status, 0, promoted.stderr);
  assert.match(promoted.stdout, /^- ID: OP-001$/m);
  assert.match(promoted.stdout, /operator ledger \/ cross-project evidence/);
  assert.match(promoted.stdout, /Cross-project evidence: from the operator ledger/);
  assert.doesNotMatch(promoted.stdout, /Single-project evidence/);

  const missing = lesson(['promote', '--id=OP-009'], ROOT, env);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /OP-009/);
  assert.equal(missing.stdout, '');
});

test('OP9 empty/relative FLOW_HOME: add/list/suggest exit 2 naming the variable, no directory created', () => {
  for (const value of ['', 'relative/path']) {
    const env = { FLOW_HOME: value };
    for (const args of [
      ['add', `--from=${NORMAL}`],
      ['list'],
      ['suggest', '--role=builder'],
    ]) {
      const result = lesson(args, ROOT, env);
      assert.equal(result.status, 2, `${args.join(' ')} (FLOW_HOME=${JSON.stringify(value)}) should exit 2`);
      assert.match(result.stderr, /FLOW_HOME/);
      assertNoStack(result);
    }
  }
});


test('OP10 project paths are decoupled from FLOW_HOME: with an invalid FLOW_HOME, --to=project and list --source=project still work', () => {
  const dir = tempDir();
  const env = { FLOW_HOME: 'relative/path' };

  const added = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`], ROOT, env);
  assert.equal(added.status, 0, added.stderr);
  assert.equal(existsSync(ledgerIn(dir)), true);

  const listed = lesson(['list', '--source=project', `--dir=${dir}`, '--json'], ROOT, env);
  assert.equal(listed.status, 0, listed.stderr);
  const data = JSON.parse(listed.stdout) as {
    entries: Array<{ id: string; sourceDomain: string }>;
  };
  assert.deepEqual(
    data.entries.map((entry) => [entry.id, entry.sourceDomain]),
    [['L-001', 'project']],
  );
});

test('OP11 operator ledger write failure: exit 2 with no partial entry, temporary file or lock', () => {
  const { home, env } = operatorHome();
  mkdirSync(join(home, 'experience', 'ledger.md'), { recursive: true });

  const result = lesson(['add', `--from=${NORMAL}`], ROOT, env);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /Ledger is not a regular file/);
  assertNoStack(result);
  assert.equal(existsSync(join(home, 'experience', 'ledger.md.lock')), false);
  assert.deepEqual(
    readdirSync(join(home, 'experience')).filter((name) => name.includes('.tmp-')),
    [],
  );
  assert.equal(readdirSync(join(home, 'experience')).includes('ledger.md'), true);
});

test('PF-EXP-01 C3/C5: real six-field capture is manual; suggest/brief/dispatch/check-return/promote never auto-write the three libraries', () => {
  const dir = tempDir('flow-exp-lesson-');
  const home = tempDir('flow-exp-home-');
  const kitDir = tempDir('flow-exp-kit-');
  const env: NodeJS.ProcessEnv = { FLOW_HOME: home };

  // Three isolated libraries: operator ledger, project ledger, starter-kit general lessons.
  const kitReadme = join(kitDir, '06-通用经验', 'README.md');
  mkdirSync(dirname(kitReadme), { recursive: true });
  const kitBefore = [
    '# 通用经验',
    '',
    '| ID | 主题 | 使用时机 | 成熟度 |',
    '|---|---|---|---|',
    '| LESSON-GEN-001 | 共享纯函数判定 | 跨入口一致性 | E1 |',
    '',
  ].join('\n');
  writeFileSync(kitReadme, kitBefore, 'utf8');
  writeFileSync(
    join(dir, '.flow.json'),
    JSON.stringify({ project: 'pf-exp-lesson', kit: { path: kitDir, version: 'v4.6' } }),
    'utf8',
  );

  const projectLedger = ledgerIn(dir);
  mkdirSync(dirname(projectLedger), { recursive: true });
  const projectBefore = '# Project lesson ledger\n\n## L-001 · 已有条目\n- status: CANDIDATE\n- conclusion: 已有条目\n';
  writeFileSync(projectLedger, projectBefore, 'utf8');

  const operatorLedger = join(home, 'experience', 'ledger.md');
  mkdirSync(dirname(operatorLedger), { recursive: true });
  const operatorBefore = '# Operator lesson ledger\n\n## OP-001 · 已有条目\n- status: CANDIDATE\n- conclusion: 已有条目\n';
  writeFileSync(operatorLedger, operatorBefore, 'utf8');

  const snapshot = (): string =>
    [operatorLedger, projectLedger, kitReadme].map((p) => `${p}\n${readText(p)}`).join('\n===\n');
  const before = snapshot();

  // A valid task package with explicit experience and a receipt with all six fields.
  const taskPath = join(dir, 'task.json');
  writeFileSync(
    taskPath,
    JSON.stringify({
      id: 'PF-EXP-LESSON',
      role: 'builder',
      objective: 'probe',
      criteria: [{ id: 'C1', statement: 'probe', evidence: 'evidence.md' }],
      allowed_paths: ['src/**'],
      reviewer: 'lead',
      experience: { note: '三源检索完成。', candidates: [{ id: 'L-001', rule: '共享纯函数' }] },
    }),
    'utf8',
  );
  const receiptPath = join(dir, 'receipt.md');
  writeFileSync(
    receiptPath,
    [
      '---',
      'title: probe',
      'doc_type: record',
      'status: READY_FOR_REVIEW',
      'owner: builder-probe',
      'last_verified: 2026-12-06',
      'verified_against: 0123456',
      '---',
      '',
      '## 变更文件',
      '',
      '- `src/app.ts`',
      '',
      '## 逐条判据结论',
      '',
      '- C1: 通过',
      '',
      '## 验证证据',
      '',
      '先红：exit 1。后绿：exit 0。',
      '',
      '## 未验证',
      '',
      '无。',
      '',
      '## 本次发现',
      '',
      '- 触发信号：跨入口经验判据出现分歧',
      '- 一句话结论：用共享纯函数判定闭环',
      '- 证据：定向用例先红后绿',
      '- 适用范围：经验检索与回执检查',
      '- 失效条件：两入口不再共用判据',
      '- 复核日期：2026-12-06',
      '',
      '## 经验系统交付检查',
      '',
      '无新增',
      '',
    ].join('\n'),
    'utf8',
  );
  const roleCard = join(ROOT, 'tests/fixtures/brief/role-card.md');

  const readOnlyCommands: string[][] = [
    ['lesson', 'suggest', '--include-kit', '--role=builder', '--limit=3', `--dir=${dir}`, '--json'],
    ['brief', `--task=${taskPath}`, `--role-card=${roleCard}`],
    ['dispatch', `--task=${taskPath}`, '--executor=codex', `--role-card=${roleCard}`],
    ['check-return', `--task=${taskPath}`, `--receipt=${receiptPath}`],
    ['lesson', 'promote', '--id=L-001', `--dir=${dir}`],
  ];
  for (const args of readOnlyCommands) {
    const result = run(args, ROOT, env);
    assert.equal(result.status, 0, `${args.join(' ')}: ${result.stdout}${result.stderr}`);
  }
  assert.equal(snapshot(), before, 'no automatic capture or promotion may touch the three libraries');

  // Only a manual `lesson add` writes: default -> operator (OP-002), --to=project -> project (L-002).
  const addedOperator = lesson(['add', `--from=${receiptPath}`, `--dir=${dir}`], ROOT, env);
  assert.equal(addedOperator.status, 0, addedOperator.stderr);
  assert.match(addedOperator.stdout, /Recorded OP-002:/);
  assert.ok(readText(operatorLedger).includes('## OP-002'), 'real six-field content is captured');
  assert.equal(readText(projectLedger), projectBefore);
  assert.equal(readText(kitReadme), kitBefore);

  const addedProject = lesson(['add', `--from=${receiptPath}`, '--to=project', `--dir=${dir}`], ROOT, env);
  assert.equal(addedProject.status, 0, addedProject.stderr);
  assert.match(addedProject.stdout, /Recorded L-002:/);
  assert.ok(readText(projectLedger).includes('## L-002'));
  assert.equal(readText(kitReadme), kitBefore);

  // Promotion is a proposal only: PROPOSED, and neither ledger nor kit changes.
  const afterAdds = snapshot();
  const promoted = lesson(['promote', '--id=L-002', `--dir=${dir}`], ROOT, env);
  assert.equal(promoted.status, 0, promoted.stderr);
  assert.match(promoted.stdout, /- Status: PROPOSED/);
  assert.equal(snapshot(), afterAdds, 'promote must not change any library or ledger status');
});

test('help text lists the three lesson subcommands', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow lesson add --from=<delivery-record\.md>/);
  assert.match(result.stdout, /flow lesson list \[--source=/);
  assert.match(result.stdout, /flow lesson promote --id=<OP-001\|L-001>/);
});