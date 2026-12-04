/**
 * P1C-01 A: `check-return --base` actual-diff comparison (CR-12).
 *
 * Every case uses a temporary git repository plus a temporary task package/receipt; the kit is never read and the workspace repo is never modified.
 * Exit codes are asserted on a real CLI subprocess (not the core function), matching the Q1-Q5 verification method.
 */

import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

const IMPLEMENTED_RULES = [
  'CR-01',
  'CR-02',
  'CR-04',
  'CR-05',
  'CR-06',
  'CR-07',
  'CR-08',
  'CR-09',
  'CR-11',
  'CR-12',
];

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd: string): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function git(repo: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function tempDir(t: TestContext, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function configureRepo(repo: string): void {
  git(repo, ['config', 'user.name', 'Fixture Author']);
  git(repo, ['config', 'user.email', 'fixture@example.com']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
}

/** Temp git repo whose baseline commit has src/app.ts and src/other.ts; returns the baseline commit. */
function makeRepo(t: TestContext): { repo: string; base: string } {
  const repo = tempDir(t, 'flow-cr12-repo-');
  git(repo, ['init', '-q', '-b', 'main']);
  configureRepo(repo);
  mkdirSync(join(repo, 'src'), { recursive: true });
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 1;\n', 'utf8');
  writeFileSync(join(repo, 'src', 'other.ts'), 'export const other = 1;\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', 'baseline']);
  return { repo, base: git(repo, ['rev-parse', 'HEAD']) };
}

interface Fixture {
  task: string;
  receipt: string;
}

const RECEIPT_HEADER = (entries: string[]): string => `---
title: 交付记录 · T-DIFF
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-10-25
verified_against: HEAD
---

# 交付记录：T-DIFF

## 变更文件

${entries.map((entry) => `- \`${entry}\``).join('\n')}

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 E1、E2 通过。

## 未验证

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。
`;

/**
 * The task package and receipt live in a temp directory outside the repo by default: `--base` counts untracked files inside the repo as actual changes,
 * so only the source paths under test participate in CR-12. The "exclude the receipt itself" case moves the receipt into the repo separately.
 */
function makeFixture(t: TestContext, declared: string[]): Fixture {
  const dir = tempDir(t, 'flow-cr12-fixture-');
  const task = join(dir, 'task.json');
  writeFileSync(
    task,
    JSON.stringify({
      id: 'T-DIFF',
      title: 'Actual-diff comparison',
      role: 'builder',
      objective: 'Verify CR-12',
      criteria: [{ id: 'E1' }, { id: 'E2' }],
      allowed_paths: ['src/app.ts', 'src/other.ts'],
      forbidden_paths: [],
      reviewer: '审查人',
    }),
    'utf8',
  );
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, RECEIPT_HEADER(declared), 'utf8');
  return { task, receipt };
}

function checkReturnArgs(fixture: Fixture, repo: string, extra: string[] = []): string[] {
  return [
    'check-return',
    `--task=${fixture.task}`,
    `--receipt=${fixture.receipt}`,
    `--repo=${repo}`,
    ...extra,
  ];
}

/** Assert there is no [error] line from any rule other than the given one ("CR-12 only"). */
function assertOnlyRuleInErrors(stdout: string, rule: string): void {
  const errorLines = stdout.split('\n').filter((line) => line.startsWith('[error]'));
  assert.ok(errorLines.length > 0, `no [error] line: ${stdout}`);
  for (const line of errorLines) {
    assert.match(line, new RegExp(`\\[error\\] ${rule} `), `must not fire another rule: ${line}`);
  }
}

test('Q1 actual changes match the declaration: exit 0, no CR-12; the committed diff passes too', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);

  // Working-tree change (git status path)
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  const working = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);
  assert.equal(working.status, 0, working.stdout + working.stderr);
  assert.doesNotMatch(working.stdout, /CR-12/);
  assert.doesNotMatch(working.stdout, /\[error\]/);
  assert.doesNotMatch(working.stderr, /limited scope/);

  // Committed change (git diff --name-only path)
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', 'implement']);
  const committed = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);
  assert.equal(committed.status, 0, committed.stdout + committed.stderr);
  assert.doesNotMatch(committed.stdout, /CR-12/);
  assert.match(committed.stdout, /errors=0/);
});

test('Q2 one extra undeclared file actually changed: exit 1, CR-12 only, names the path', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  writeFileSync(join(repo, 'src', 'extra.ts'), 'export const extra = true;\n', 'utf8');

  const result = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /CR-12/);
  assert.match(result.stdout, /src\/extra\.ts/);
  assert.match(result.stdout, /not declared/);
  assert.match(result.stdout, /errors=1/);
  assertOnlyRuleInErrors(result.stdout, 'CR-12');
  for (const other of IMPLEMENTED_RULES) {
    if (other === 'CR-12') continue;
    assert.doesNotMatch(result.stdout, new RegExp(other), `must not fire ${other}`);
  }

  const json = run(checkReturnArgs(fixture, repo, [`--base=${base}`, '--json']), repo);
  assert.equal(json.status, 1);
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: Array<{ rule: string; severity: string; message: string }>;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.summary.errors, 1);
  assert.equal(data.findings.length, 1);
  assert.equal(data.findings[0]?.rule, 'CR-12');
  assert.equal(data.findings[0]?.severity, 'error');
  assert.match(data.findings[0]?.message ?? '', /src\/extra\.ts/);
});

test('Q3 declared but not actually changed: exit 0 plus a warning only, not blocking', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts', 'src/other.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');

  const result = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[warning\] CR-12/);
  assert.match(result.stdout, /src\/other\.ts/);
  assert.match(result.stdout, /errors=0/);
  assert.match(result.stdout, /warnings=1/);
  assert.doesNotMatch(result.stdout, /\[error\]/);

  const json = run(checkReturnArgs(fixture, repo, [`--base=${base}`, '--json']), repo);
  assert.equal(json.status, 0);
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: Array<{ rule: string; severity: string; message: string }>;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.deepEqual(data.summary, { errors: 0, warnings: 1 });
  assert.equal(data.findings.length, 1);
  assert.equal(data.findings[0]?.rule, 'CR-12');
  assert.equal(data.findings[0]?.severity, 'warning');
  assert.match(data.findings[0]?.message ?? '', /src\/other\.ts/);
});

test('Q5 invalid --base / non-git repo / empty --base: exit 2, no stack trace', (t) => {
  const { repo } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);

  const invalid = run(checkReturnArgs(fixture, repo, ['--base=does-not-exist']), repo);
  assert.equal(invalid.status, 2, invalid.stdout + invalid.stderr);
  assert.match(invalid.stderr, /--base/);
  assert.match(invalid.stderr, /Use a commit, branch or tag/);
  assert.equal(invalid.stdout.trim(), '');
  assert.deepEqual(invalid.stderr.split('\n').filter((line) => /^\s+at\s+/.test(line)), []);

  const plain = tempDir(t, 'flow-cr12-nongit-');
  const nonGit = run(checkReturnArgs(fixture, plain, ['--base=HEAD']), plain);
  assert.equal(nonGit.status, 2, nonGit.stdout + nonGit.stderr);
  assert.match(nonGit.stderr, /--base/);
  assert.match(nonGit.stderr, /Run inside a git repository/);
  assert.deepEqual(nonGit.stderr.split('\n').filter((line) => /^\s+at\s+/.test(line)), []);

  const empty = run(
    ['check-return', `--task=${fixture.task}`, `--receipt=${fixture.receipt}`, '--base='],
    repo,
  );
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /--base/);
});

test('Q4 without --base: original exit 0 behaviour, stderr carries the limited-scope warning; same outside git', (t) => {
  const { repo } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');

  const gitRepo = run(checkReturnArgs(fixture, repo), repo);
  assert.equal(gitRepo.status, 0, gitRepo.stdout + gitRepo.stderr);
  assert.match(gitRepo.stderr, /limited scope/);
  assert.match(gitRepo.stderr, /--base/);
  assert.doesNotMatch(gitRepo.stdout, /CR-12/);
  assert.match(gitRepo.stdout, /errors=0/);

  const plain = tempDir(t, 'flow-cr12-nongit-ok-');
  const nonGit = run(checkReturnArgs(fixture, plain), plain);
  assert.equal(nonGit.status, 0, nonGit.stdout + nonGit.stderr);
  assert.match(nonGit.stderr, /limited scope/);
  assert.doesNotMatch(nonGit.stdout, /CR-12/);
});

test('a receipt inside the repo is excluded, never counted as an undeclared change', (t) => {
  const { repo, base } = makeRepo(t);
  // The task package stays outside the repo; the receipt goes inside untracked with a Chinese filename (plain porcelain would escape it).
  const outside = makeFixture(t, ['src/app.ts']);
  const tasksDir = join(repo, 'docs', 'engineering', 'tasks');
  mkdirSync(tasksDir, { recursive: true });
  const receipt = join(tasksDir, '交付-测试.md');
  writeFileSync(receipt, RECEIPT_HEADER(['src/app.ts']), 'utf8');
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');

  const result = run(
    ['check-return', `--task=${outside.task}`, `--receipt=${receipt}`, `--repo=${repo}`, `--base=${base}`],
    repo,
  );

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.doesNotMatch(result.stdout, /CR-12/);
  assert.doesNotMatch(result.stdout, /交付-测试/);
  assert.match(result.stdout, /errors=0/);
});

// ---------------------------------------------------------------------------
// PF-EFF-05 C2/C3: delivery-fact verification in the check-return command
// layer (FACT-01..FACT-05) against a real temp git repository.
//
// Seal protocol (docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md): the facts
// block is committed with the delivery code (D1); the receipt itself lands in
// a later receipt-only commit (D2), so facts.head may legitimately sit behind
// HEAD as long as nothing but the receipt was committed after sealing. The
// receipt never declares its own blob hash (self-reference); check-return
// computes committed vs working-tree blobs and seals. Missing fixtures only
// ever produce findings (exit 1), never exit 2 or stack traces, and no model
// is invoked.
// ---------------------------------------------------------------------------

const FACT_SHA_A = '0f1e2d3c4b5a69788796a5b4c3d2e1f091827364';

interface FactTaskOptions {
  evidence: string[];
}

/** Task package for the facts lane; criteria evidence paths make FACT-05 declarable. */
function writeFactTask(dir: string, options: FactTaskOptions): string {
  const task = join(dir, 'task.json');
  writeFileSync(
    task,
    JSON.stringify({
      id: 'T-FACT',
      title: 'Delivery facts sealing',
      role: 'builder',
      criteria: options.evidence.map((path, index) => ({
        id: `K${index + 1}`,
        statement: `criterion ${index + 1}`,
        evidence: path,
      })),
      allowed_paths: [
        'src/app.ts',
        'docs/engineering/tasks/交付-T-FACT.md',
        'docs/engineering/evidence/T-FACT/**',
      ],
      forbidden_paths: [],
      reviewer: '审查人',
    }),
    'utf8',
  );
  return task;
}

interface FactReceiptParts {
  entries: string[];
  facts: string;
  verifiedAgainst: string;
}

function factReceiptText(parts: FactReceiptParts): string {
  return `---
title: 交付记录 · T-FACT
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-12-04
verified_against: ${parts.verifiedAgainst}
---

# 交付记录：T-FACT

## 变更文件

${parts.entries.map((entry) => `- \`${entry}\``).join('\n')}

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 K1 通过。

## 未验证

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。

## 交付事实

\`\`\`json
${parts.facts}
\`\`\`
`;
}

function factsJson(parts: {
  base: string;
  head: string;
  changedCount: number;
  evidence: Array<{ path: string; blob?: string }>;
  commands?: Array<Record<string, unknown>>;
}): string {
  return JSON.stringify({
    base: parts.base,
    head: parts.head,
    changedCount: parts.changedCount,
    commands: parts.commands ?? [{ command: 'node --test tests/x.test.ts', exitCode: 0, total: 12, passed: 12, failed: 0 }],
    evidence: parts.evidence,
  }, null, 2);
}

interface SealedFixture {
  repo: string;
  task: string;
  receipt: string;
  receiptRel: string;
  evidenceRel: string;
  evidenceBlob: string;
  base: string;
  head: string;
}

/**
 * Build a sealed temp repo: base commit, then D1 (src/app.ts + evidence file),
 * then the receipt (facts.head = D1) as a receipt-only commit D2.
 * `mutate` may edit the receipt before D2 or the repo after D2.
 */
function makeSealedRepo(
  t: TestContext,
  options: {
    changedCount?: number;
    verifiedAgainst?: (fixture: { base: string; head: string }) => string;
    /** Extra code commit after the receipt commit (simulates post-seal drift). */
    postReceiptCodeCommit?: boolean;
    /** Leave the receipt uncommitted (working tree only). */
    receiptUncommitted?: boolean;
    /** Append a line to the working-tree receipt after committing (blob drift). */
    receiptDriftAfterCommit?: boolean;
    /** Delete the whole `## 交付事实` section from the working-tree receipt after committing (varF). */
    receiptSectionRemovedAfterCommit?: boolean;
    /** Edit the working-tree evidence file after committing (FACT-05 drift branch). */
    evidenceDriftAfterCommit?: boolean;
    factsOverride?: (parts: { base: string; head: string; evidenceBlob: string; changedCount: number }) => string;
  } = {},
): SealedFixture {
  const { repo, base } = makeRepo(t);
  const evidenceRel = 'docs/engineering/evidence/T-FACT/K1.md';
  const receiptRel = 'docs/engineering/tasks/交付-T-FACT.md';
  mkdirSync(join(repo, 'docs', 'engineering', 'evidence', 'T-FACT'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'engineering', 'tasks'), { recursive: true });
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  writeFileSync(join(repo, evidenceRel), '# 证据 K1\n\n命令与退出码见回执。\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', 'implement']);
  const head = git(repo, ['rev-parse', 'HEAD']);
  const evidenceBlob = git(repo, ['rev-parse', `HEAD:${evidenceRel}`]);

  const changedCount = options.changedCount ?? 2;
  const verifiedAgainst = options.verifiedAgainst?.({ base, head }) ?? head;
  const facts = options.factsOverride?.({ base, head, evidenceBlob, changedCount }) ??
    factsJson({ base, head, changedCount, evidence: [{ path: evidenceRel, blob: evidenceBlob }] });
  const receiptAbs = join(repo, receiptRel);
  writeFileSync(
    receiptAbs,
    factReceiptText({ entries: ['src/app.ts', evidenceRel, receiptRel], facts, verifiedAgainst }),
    'utf8',
  );

  const dir = tempDir(t, 'flow-facts-fixture-');
  const task = writeFactTask(dir, { evidence: [evidenceRel] });

  if (!options.receiptUncommitted) {
    git(repo, ['add', '-A']);
    git(repo, ['commit', '-m', 'receipt']);
    if (options.receiptDriftAfterCommit) {
      writeFileSync(receiptAbs, readFileSync(receiptAbs, 'utf8') + '\n', 'utf8');
    }
    if (options.receiptSectionRemovedAfterCommit) {
      const text = readFileSync(receiptAbs, 'utf8');
      const cut = text.indexOf('\n## 交付事实');
      assert.notEqual(cut, -1, 'the fixture receipt must seal a facts section before removing it');
      writeFileSync(receiptAbs, `${text.slice(0, cut)}\n`, 'utf8');
    }
    if (options.evidenceDriftAfterCommit) {
      writeFileSync(join(repo, evidenceRel), '# 证据 K1\n\n工作区漂移内容。\n', 'utf8');
    }
    if (options.postReceiptCodeCommit) {
      writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 3;\n', 'utf8');
      git(repo, ['add', '-A']);
      git(repo, ['commit', '-m', 'drift after seal']);
    }
  }
  return { repo, task, receipt: receiptAbs, receiptRel, evidenceRel, evidenceBlob, base, head };
}

function runFacts(fixture: SealedFixture, extra: string[] = []): RunResult {
  return run(
    ['check-return', `--task=${fixture.task}`, `--receipt=${fixture.receipt}`, `--repo=${fixture.repo}`, `--base=${fixture.base}`, ...extra],
    fixture.repo,
  );
}

function factErrors(stdout: string): string[] {
  return stdout.split('\n').filter((line) => /^\[error\] FACT-/.test(line));
}

test('F1 sealed receipt: exit 0, no FACT findings (counts match the committed blob and the base diff)', (t) => {
  const fixture = makeSealedRepo(t);
  const result = runFacts(fixture);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(factErrors(result.stdout), []);
  assert.match(result.stdout, /errors=0/);

  const json = runFacts(fixture, ['--json']);
  assert.equal(json.status, 0);
  const data = JSON.parse(json.stdout) as { findings: Array<{ rule: string }> };
  assert.deepEqual(data.findings.filter((finding) => finding.rule.startsWith('FACT-')), []);
});

test('F2 legacy receipt without a facts block: FACT layer stays silent, exit 0 unchanged', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  const result = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(result.stdout.split('\n').filter((line) => line.includes('FACT-')), []);
});

test('F3 count mismatch: declared changedCount against the real diff fails FACT-04, exit 1', (t) => {
  const fixture = makeSealedRepo(t, { changedCount: 5 });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-04/);
  assert.match(result.stdout, /changedCount/);
  assert.deepEqual(
    factErrors(result.stdout).filter((line) => !line.includes('FACT-04')),
    [],
    `only FACT-04 may fire: ${result.stdout}`,
  );
});

test('F4 uncommitted receipt: the working-tree facts are not sealed, FACT-02 fails with the HEAD sha', (t) => {
  const fixture = makeSealedRepo(t, { receiptUncommitted: true });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-02/);
  assert.match(result.stdout, /not committed/);
  assert.match(result.stdout, new RegExp(fixture.head.slice(0, 12)));
  // The red line: no downstream fact check runs against a working-tree-only receipt.
  assert.deepEqual(
    factErrors(result.stdout).filter((line) => !line.includes('FACT-02')),
    [],
    result.stdout,
  );
});

test('F5 stale working tree: committed blob differs, FACT-02 names both hashes and verification uses the committed blob', (t) => {
  const fixture = makeSealedRepo(t, { receiptDriftAfterCommit: true });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-02/);
  const committed = git(fixture.repo, ['rev-parse', `HEAD:${fixture.receiptRel}`]);
  const working = git(fixture.repo, ['hash-object', '--', fixture.receipt]);
  assert.notEqual(committed, working);
  assert.match(result.stdout, new RegExp(committed.slice(0, 12)));
  assert.match(result.stdout, new RegExp(working.slice(0, 12)));
  assert.deepEqual(
    factErrors(result.stdout).filter((line) => !line.includes('FACT-02')),
    [],
    `the committed facts still pass every other FACT rule: ${result.stdout}`,
  );
});

test('F6 stale verified_against: front matter naming another commit fails FACT-03, exit 1', (t) => {
  const fixture = makeSealedRepo(t, { verifiedAgainst: ({ base }) => base });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-03/);
  assert.match(result.stdout, /verified_against/);
});

test('F7 post-seal code commit: FACT-03 reports the sealed head as stale and names the path', (t) => {
  const fixture = makeSealedRepo(t, { postReceiptCodeCommit: true });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-03/);
  assert.match(result.stdout, /stale/);
  assert.match(result.stdout, /src\/app\.ts/);
});

test('F8 facts base differing from the compared --base: FACT-03 names both commits', (t) => {
  const fixture = makeSealedRepo(t, {
    factsOverride: ({ head, evidenceBlob }) =>
      factsJson({
        base: FACT_SHA_A,
        head,
        changedCount: 2,
        evidence: [{ path: 'docs/engineering/evidence/T-FACT/K1.md', blob: evidenceBlob }],
      }),
  });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-03/);
  assert.match(result.stdout, new RegExp(FACT_SHA_A.slice(0, 7)));
});

test('F9 evidence facts: missing path and wrong blob fail FACT-05; (b) documents the FACT-02 short-circuit (F15 asserts the uncommitted-branch message)', (t) => {
  const cases: Array<{ name: string; override: (f: SealedFixture) => string; token: string }> = [
    {
      name: 'missing evidence path',
      override: (f) => f.evidenceBlob,
      token: 'FACT-05',
    },
  ];
  assert.equal(cases.length, 1);

  // (a) declared evidence path does not exist in the repo at all
  const missing = makeSealedRepo(t, {
    factsOverride: ({ base, head }) =>
      factsJson({ base, head, changedCount: 2, evidence: [{ path: 'docs/engineering/evidence/T-FACT/K9-absent.md' }] }),
  });
  const missingRun = runFacts(missing);
  assert.equal(missingRun.status, 1, missingRun.stdout + missingRun.stderr);
  assert.match(missingRun.stdout, /\[error\] FACT-05/);
  assert.match(missingRun.stdout, /K9-absent\.md/);

  // (b) evidence file present in the working tree but never committed
  const { repo, base } = makeRepo(t);
  const evidenceRel = 'docs/engineering/evidence/T-FACT/K1.md';
  const receiptRel = 'docs/engineering/tasks/交付-T-FACT.md';
  mkdirSync(join(repo, 'docs', 'engineering', 'tasks'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'engineering', 'evidence', 'T-FACT'), { recursive: true });
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', 'implement']);
  writeFileSync(join(repo, evidenceRel), '# 证据 K1\n\n未提交。\n', 'utf8');
  const headSha = git(repo, ['rev-parse', 'HEAD']);
  const uncommittedFacts = factsJson({
    base, head: headSha, changedCount: 1,
    evidence: [{ path: evidenceRel, blob: git(repo, ['hash-object', '--', join(repo, evidenceRel)]) }],
  });
  const receiptAbs = join(repo, receiptRel);
  writeFileSync(receiptAbs, factReceiptText({ entries: ['src/app.ts', receiptRel], facts: uncommittedFacts, verifiedAgainst: headSha }), 'utf8');
  const taskDir = tempDir(t, 'flow-facts-task-');
  const task = writeFactTask(taskDir, { evidence: [evidenceRel] });
  const uncommittedRun = run(
    ['check-return', `--task=${task}`, `--receipt=${receiptAbs}`, `--repo=${repo}`, `--base=${base}`],
    repo,
  );
  assert.equal(uncommittedRun.status, 1, uncommittedRun.stdout + uncommittedRun.stderr);
  // (b) sub-case: the receipt itself is uncommitted too, so FACT-02 short-circuits here;
  // the working-tree-only FACT-05 branch message itself is asserted by F15 (PF-EFF-05-FIX C2).
  assert.match(uncommittedRun.stdout, /\[error\] FACT-02/);

  // (c) wrong declared blob hash against the committed evidence blob
  const wrongBlob = makeSealedRepo(t, {
    factsOverride: ({ base, head }) =>
      factsJson({ base, head, changedCount: 2, evidence: [{ path: 'docs/engineering/evidence/T-FACT/K1.md', blob: FACT_SHA_A }] }),
  });
  const wrongRun = runFacts(wrongBlob);
  assert.equal(wrongRun.status, 1, wrongRun.stdout + wrongRun.stderr);
  assert.match(wrongRun.stdout, /\[error\] FACT-05/);
  assert.match(wrongRun.stdout, new RegExp(FACT_SHA_A.slice(0, 7)));
});

test('F10 criteria evidence path not declared in the facts block: FACT-05 fires (task-to-receipt tie)', (t) => {
  const fixture = makeSealedRepo(t, {
    factsOverride: ({ base, head }) => factsJson({ base, head, changedCount: 2, evidence: [] }),
  });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-05/);
  assert.match(result.stdout, /K1\.md/);
});

test('F11 malformed facts JSON via the CLI: FACT-01 findings, exit 1, no stack trace, --json contract holds', (t) => {
  const fixture = makeSealedRepo(t, { factsOverride: () => '{ base: broken' });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-01/);
  assert.deepEqual(result.stderr.split('\n').filter((line) => /^\s+at\s+/.test(line)), []);

  const json = runFacts(fixture, ['--json']);
  assert.equal(json.status, 1);
  const data = JSON.parse(json.stdout) as {
    ok: boolean;
    summary: { errors: number };
    findings: Array<{ rule: string; severity: string; message: string; hint: string }>;
  };
  assert.equal(data.ok, false);
  assert.ok(data.summary.errors >= 1);
  const factFinding = data.findings.find((finding) => finding.rule === 'FACT-01');
  assert.ok(factFinding, `FACT-01 finding missing: ${json.stdout}`);
  assert.equal(factFinding?.severity, 'error');
  assert.ok(factFinding?.hint.length > 0);
});

test('F12 sealed facts without --base: sealing and evidence checks still run, count check warns only', (t) => {
  const fixture = makeSealedRepo(t);
  const result = run(
    ['check-return', `--task=${fixture.task}`, `--receipt=${fixture.receipt}`, `--repo=${fixture.repo}`],
    fixture.repo,
  );

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /交付事实/);
  assert.match(result.stderr, /--base/);
  assert.deepEqual(factErrors(result.stdout), []);
});

test('F13 uncommitted receipt detected even without --base (sealing does not depend on the diff)', (t) => {
  const fixture = makeSealedRepo(t, { receiptUncommitted: true });
  const result = run(
    ['check-return', `--task=${fixture.task}`, `--receipt=${fixture.receipt}`, `--repo=${fixture.repo}`],
    fixture.repo,
  );

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[error\] FACT-02/);
});

// ---------------------------------------------------------------------------
// PF-EFF-05-FIX: closing the audit varF bypass (AUD-01, P1), the F9(b)
// coverage gap (AUD-02, P2) and evidence-list deduplication (C3).
// ---------------------------------------------------------------------------

test('F14 varF regression: removing ## 交付事实 in the working tree fails FACT-02 with both blobs; the committed copy stays authoritative in both directions', (t) => {
  // (a) committed facts healthy, working copy deleted the section: exit 1, FACT-02 names both
  // hashes, and the (consistent) committed facts keep passing — never a silent exit 0.
  const fixture = makeSealedRepo(t, { receiptSectionRemovedAfterCommit: true });
  const result = runFacts(fixture);
  assert.equal(result.status, 1, `section removal must not pass: ${result.stdout}${result.stderr}`);
  const committed = git(fixture.repo, ['rev-parse', `HEAD:${fixture.receiptRel}`]);
  const working = git(fixture.repo, ['hash-object', '--', fixture.receipt]);
  assert.notEqual(committed, working);
  assert.match(result.stdout, /\[error\] FACT-02/);
  assert.match(result.stdout, new RegExp(committed.slice(0, 12)), 'the sealed committed blob must be named');
  assert.match(result.stdout, new RegExp(working.slice(0, 12)), 'the working copy must be named');
  assert.deepEqual(
    factErrors(result.stdout).filter((line) => !line.includes('FACT-02')),
    [],
    `the committed facts are consistent, so FACT-02 is the only FACT error: ${result.stdout}`,
  );

  const json = runFacts(fixture, ['--json']);
  assert.equal(json.status, 1);
  const data = JSON.parse(json.stdout) as {
    ok: boolean;
    findings: Array<{ rule: string; severity: string; message: string }>;
  };
  assert.equal(data.ok, false);
  const bypass = data.findings.find((finding) => finding.rule === 'FACT-02');
  assert.ok(bypass, `FACT-02 finding missing: ${json.stdout}`);
  assert.equal(bypass?.severity, 'error');

  // (b) committed facts wrong, working copy deleted the section: FACT-02 must not be the end —
  // the remaining rules re-run against the committed blob (reverse direction: committed wins).
  const wrong = makeSealedRepo(t, { changedCount: 999, receiptSectionRemovedAfterCommit: true });
  const wrongRun = runFacts(wrong);
  assert.equal(wrongRun.status, 1, wrongRun.stdout + wrongRun.stderr);
  assert.match(wrongRun.stdout, /\[error\] FACT-02/);
  assert.match(
    wrongRun.stdout,
    /\[error\] FACT-04 declared changedCount=999 does not match the ## 变更文件 list/,
    `FACT-04 must run against the committed 999, not the section-less working copy: ${wrongRun.stdout}`,
  );
  assert.match(wrongRun.stdout, /\[error\] FACT-04 declared changedCount=999 does not match the actual base diff/);
});

test('F15 FACT-05 branch: committed receipt declaring a working-tree-only evidence path asserts the uncommitted message, no FACT-02 short-circuit', (t) => {
  const { repo, base } = makeRepo(t);
  const evidenceRel = 'docs/engineering/evidence/T-FACT/K15.md';
  const receiptRel = 'docs/engineering/tasks/交付-T-FACT.md';
  mkdirSync(join(repo, 'docs', 'engineering', 'tasks'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'engineering', 'evidence', 'T-FACT'), { recursive: true });
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', 'implement']);
  const head = git(repo, ['rev-parse', 'HEAD']);

  // evidence exists only in the working tree (never staged, never committed)
  writeFileSync(join(repo, evidenceRel), '# 证据 K15\n\n只有工作区存在。\n', 'utf8');
  const receiptAbs = join(repo, receiptRel);
  writeFileSync(
    receiptAbs,
    factReceiptText({
      entries: ['src/app.ts', evidenceRel, receiptRel],
      facts: factsJson({ base, head, changedCount: 2, evidence: [{ path: evidenceRel }] }),
      verifiedAgainst: head,
    }),
    'utf8',
  );
  // commit the receipt only — the evidence file must stay untracked for this branch
  git(repo, ['add', '--', receiptRel]);
  git(repo, ['commit', '-m', 'receipt']);

  const taskDir = tempDir(t, 'flow-facts-task-');
  const task = writeFactTask(taskDir, { evidence: [evidenceRel] });
  const result = run(
    ['check-return', `--task=${task}`, `--receipt=${receiptAbs}`, `--repo=${repo}`, `--base=${base}`],
    repo,
  );

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.doesNotMatch(result.stdout, /\[error\] FACT-02/, 'the sealed receipt must not be short-circuited away');
  const errors = factErrors(result.stdout);
  assert.equal(errors.length, 1, `exactly one FACT error: ${result.stdout}`);
  assert.ok(
    (errors[0] ?? '').startsWith('[error] FACT-05') &&
      (errors[0] ?? '').includes(`missing evidence path ${evidenceRel}: it exists in the working tree but is not committed`),
    `the actual FACT-05 message must be asserted: ${errors.join('\n')}`,
  );
});

test('F16 duplicated identical evidence entries collapse before FACT-05: one drift error, no FACT-01 noise', (t) => {
  const fixture = makeSealedRepo(t, {
    factsOverride: ({ base, head, evidenceBlob }) =>
      factsJson({
        base,
        head,
        changedCount: 2,
        evidence: [
          { path: 'docs/engineering/evidence/T-FACT/K1.md', blob: evidenceBlob },
          { path: 'docs/engineering/evidence/T-FACT/K1.md', blob: evidenceBlob },
          { path: 'docs/engineering/evidence/T-FACT/K1.md' },
        ],
      }),
    evidenceDriftAfterCommit: true,
  });
  const result = runFacts(fixture);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.deepEqual(
    factErrors(result.stdout).filter((line) => !line.includes('FACT-05')),
    [],
    `identical duplicates are not a contradiction, so FACT-01 stays silent: ${result.stdout}`,
  );
  const drift = factErrors(result.stdout).filter((line) => line.includes('drifted from its committed blob'));
  assert.equal(drift.length, 1, `duplicates must collapse to one entry, keeping order: ${result.stdout}`);
});
