import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function review(args: string[], cwd = ROOT): RunResult {
  return run(['review', ...args], cwd);
}

function tempDir(prefix = 'flow-review-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function configureRepo(dir: string): void {
  git(dir, ['config', 'user.name', 'Fixture Author']);
  git(dir, ['config', 'user.email', 'fixture@example.com']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
}

function commitAll(dir: string, message: string): void {
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-m', message]);
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function makeProject(): string {
  const dir = tempDir();
  git(dir, ['init', '-q', '-b', 'main']);
  configureRepo(dir);
  writeFileSync(join(dir, 'app.txt'), 'baseline\n', 'utf8');
  commitAll(dir, 'baseline');
  mkdirSync(join(dir, 'docs/engineering/tasks'), { recursive: true });
  return dir;
}

const TASKS_RELATIVE = join('docs', 'engineering', 'tasks');

function writeTaskFile(dir: string, id: string, title?: string): void {
  const task: Record<string, unknown> = {
    id,
    criteria: [{ id: 'C1', statement: 'Review pack is readable' }],
    allowed_paths: ['src/**'],
    reviewer: 'main session',
  };
  if (title !== undefined) task.title = title;
  writeFileSync(join(dir, TASKS_RELATIVE, `${id}.task.json`), `${JSON.stringify(task, null, 2)}\n`, 'utf8');
}

interface ReceiptParts {
  oneLine: string;
  /** null = whole section missing; '' = empty section. */
  self?: string | null;
  review?: string | null;
  unverified?: string | null;
}

function receiptMarkdown(id: string, parts: ReceiptParts): string {
  const section = (heading: string, content: string | null | undefined): string =>
    content === null || content === undefined ? '' : `## ${heading}\n\n${content}\n\n`;
  return [
    '---',
    `title: 交付记录 · ${id}`,
    'doc_type: record',
    'status: READY_FOR_REVIEW',
    'owner: implementer',
    'last_verified: 2026-10-25',
    'verified_against: HEAD',
    '---',
    '',
    `# 交付记录：${id}`,
    '',
    '## 一句话结果',
    '',
    parts.oneLine,
    '',
    '## 变更文件',
    '',
    '- `src/app.ts`',
    '',
    section('未验证', parts.unverified === undefined ? '无。' : parts.unverified),
    section('自决记录', parts.self === undefined ? '无。' : parts.self),
    section('需要人工复核', parts.review === undefined ? '无。' : parts.review),
  ].join('\n');
}

function writeReceiptFile(dir: string, id: string, parts: ReceiptParts): void {
  writeFileSync(join(dir, TASKS_RELATIVE, `交付-${id}.md`), receiptMarkdown(id, parts), 'utf8');
}

function writeGateReport(
  dir: string,
  report: {
    ok: boolean;
    head?: string;
    worktreeHash?: string;
    ranAt?: string;
    failed?: boolean;
  },
): void {
  const evidence = join(dir, 'docs/engineering/evidence');
  mkdirSync(evidence, { recursive: true });
  const steps =
    report.failed === true
      ? [{ id: 'check', name: '全量检查', status: 'failed', exitCode: 1 }]
      : [{ id: 'check', name: '全量检查', status: 'passed', exitCode: 0 }];
  writeFileSync(
    join(evidence, 'gate-latest.json'),
    `${JSON.stringify(
      {
        ...(report.head !== undefined ? { head: report.head } : {}),
        ...(report.worktreeHash !== undefined ? { worktreeHash: report.worktreeHash } : {}),
        ranAt: report.ranAt ?? '2026-10-28T00:00:00.000Z',
        ok: report.ok,
        steps,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

test('RV-01 two tasks aggregate: batch info, per-task facts, current gate, blank next step', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-A', 'Task A');
  writeTaskFile(dir, 'RV-B', 'Task B');
  writeReceiptFile(dir, 'RV-A', {
    oneLine: 'A done: added the review pack.',
    self: '- Decision: write tests first.\n- Decision: field names follow the task package contract.',
    review: '- Human decision: is the naming right?',
    unverified: '- Not verified on Windows.',
  });
  writeReceiptFile(dir, 'RV-B', {
    oneLine: 'B done: updated the docs.',
    self: '无。',
    review: '无新增。',
    unverified: '无。',
  });
  commitAll(dir, 'tasks and receipts');
  const head = git(dir, ['rev-parse', 'HEAD']);
  writeGateReport(dir, { ok: true, head, worktreeHash: sha256('') });

  const result = review(['--tasks=RV-A,RV-B', '--dir', dir]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');

  assert.match(result.stdout, /^# Change batch review pack\n/);
  assert.match(result.stdout, /## Batch info/);
  assert.match(result.stdout, new RegExp(`- as_of: ${head.slice(0, 7)}`));
  assert.match(result.stdout, /- Tasks: 2/);
  assert.ok(result.stdout.includes('  - RV-A: Task A'));
  assert.ok(result.stdout.includes('  - RV-B: Task B'));

  assert.match(result.stdout, /## Task: RV-A Task A/);
  assert.ok(result.stdout.includes('- Task package: docs/engineering/tasks/RV-A.task.json'));
  assert.ok(result.stdout.includes('- Receipt: docs/engineering/tasks/交付-RV-A.md'));
  assert.ok(result.stdout.includes('- One-line result: A done: added the review pack.'));
  assert.ok(
    result.stdout.includes('- Self-decisions:\n  - Decision: write tests first.\n  - Decision: field names follow the task package contract.'),
  );
  assert.ok(result.stdout.includes('- Needs human review:\n  - Human decision: is the naming right?'));
  assert.ok(result.stdout.includes('- Unverified:\n  - Not verified on Windows.'));

  assert.match(result.stdout, /## Task: RV-B Task B/);
  assert.ok(result.stdout.includes('- Self-decisions: none'));
  assert.ok(result.stdout.includes('- Needs human review: none'));
  assert.ok(result.stdout.includes('- Unverified: none'));

  assert.match(result.stdout, /## Gate facts/);
  assert.match(result.stdout, /- Result: passed/);
  assert.match(result.stdout, new RegExp(`- Report HEAD: ${head.slice(0, 7)}`));
  assert.match(result.stdout, /- Generated at: 2026-10-28T00:00:00\.000Z/);
  assert.match(result.stdout, /- Against current HEAD: current/);
  // The suggested next step keeps its heading with no recommendation text.
  assert.match(result.stdout, /## Suggested next step \(human judgement\)\n$/);
});

test('RV-02 missing or empty sections and no title: shown as-is, never invented', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-MISSING', 'Missing sections task');
  writeTaskFile(dir, 'RV-EMPTY');
  writeReceiptFile(dir, 'RV-MISSING', {
    oneLine: 'Only a one-line result was written.',
    self: null,
    review: null,
  });
  writeReceiptFile(dir, 'RV-EMPTY', {
    oneLine: 'Both sections have only subheadings.',
    self: '### Note\n',
    review: '### Note\n',
  });

  const result = review(['--tasks=RV-MISSING,RV-EMPTY', '--dir', dir]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /## Task: RV-MISSING Missing sections task/);
  assert.ok(result.stdout.includes('- One-line result: Only a one-line result was written.'));
  assert.ok(result.stdout.includes('- Self-decisions: not provided'));
  assert.ok(result.stdout.includes('- Needs human review: not provided'));
  // A task package without a title never gets an invented one.
  assert.match(result.stdout, /## Task: RV-EMPTY/);
  assert.ok(result.stdout.includes('  - RV-EMPTY: (task package has no title)'));
  assert.ok(result.stdout.includes('- Self-decisions: (empty)'));
  assert.ok(result.stdout.includes('- Needs human review: (empty)'));
});

test('RV-03 fixed --json contract; with --out JSON goes to stdout and Markdown to the file', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-A', 'Task A');
  writeReceiptFile(dir, 'RV-A', {
    oneLine: 'A done.',
    self: '- Decision: red before green.',
    review: '无。',
    unverified: '无。',
  });
  commitAll(dir, 'tasks');
  const head = git(dir, ['rev-parse', 'HEAD']);
  writeGateReport(dir, { ok: false, head, worktreeHash: sha256(''), failed: true, ranAt: '2026-10-27T01:02:03.000Z' });

  const human = review(['--tasks=RV-A', '--dir', dir]);
  assert.equal(human.status, 0, human.stderr);

  const json = review(['--tasks=RV-A', '--dir', dir, '--json']);
  assert.equal(json.status, 0, json.stderr);
  assert.equal(json.stderr, '');
  assert.equal(json.stdout.trim().split('\n').length, 1, '--json stdout carries exactly one line');
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    ok: boolean;
    asOf: string;
    tasks: Array<Record<string, unknown>>;
    gate: Record<string, unknown>;
  };
  assert.deepEqual(Object.keys(data).sort(), ['asOf', 'gate', 'ok', 'schemaVersion', 'tasks']);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.equal(data.asOf, head);
  assert.equal(data.tasks.length, 1);
  const taskFact = data.tasks[0] ?? {};
  assert.deepEqual(Object.keys(taskFact).sort(), [
    'id',
    'oneLineResult',
    'receiptPath',
    'reviewItems',
    'selfDecisions',
    'taskPath',
    'title',
    'unverified',
  ]);
  assert.equal(taskFact.id, 'RV-A');
  assert.equal(taskFact.title, 'Task A');
  assert.equal(taskFact.receiptPath, 'docs/engineering/tasks/交付-RV-A.md');
  assert.equal(taskFact.oneLineResult, 'A done.');
  const selfDecisions = taskFact.selfDecisions as Record<string, unknown>;
  assert.deepEqual(Object.keys(selfDecisions).sort(), [
    'content',
    'items',
    'noChange',
    'state',
    'title',
  ]);
  assert.equal(selfDecisions.state, 'present');
  assert.deepEqual(selfDecisions.items, ['Decision: red before green.']);
  assert.deepEqual(Object.keys(data.gate).sort(), ['head', 'ok', 'ranAt', 'state']);
  assert.equal(data.gate.state, 'current');
  assert.equal(data.gate.head, head);
  assert.equal(data.gate.ok, false);
  assert.equal(data.gate.ranAt, '2026-10-27T01:02:03.000Z');

  // --json + --out: JSON still goes to stdout, Markdown to the file, equal to human-mode stdout.
  const out = join(tempDir('flow-review-out-'), 'review-pack.md');
  const combined = review(['--tasks=RV-A', '--dir', dir, '--json', '--out', out]);
  assert.equal(combined.status, 0, combined.stderr);
  assert.equal(combined.stdout.trim().split('\n').length, 1);
  assert.doesNotThrow(() => JSON.parse(combined.stdout));
  assert.equal(readFileSync(out, 'utf8'), human.stdout);

  // An existing file needs --force; --force is only valid with --out.
  const blocked = review(['--tasks=RV-A', '--dir', dir, '--out', out]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /Output file already exists/);
  assert.equal(readFileSync(out, 'utf8'), human.stdout);
  const forced = review(['--tasks=RV-A', '--dir', dir, '--out', out, '--force']);
  assert.equal(forced.status, 0, forced.stderr);
  assert.equal(readFileSync(out, 'utf8'), human.stdout);
  const forceOnly = review(['--tasks=RV-A', '--dir', dir, '--force']);
  assert.equal(forceOnly.status, 2);
  assert.match(forceOnly.stderr, /--force/);

  // Human mode with --out does not dump Markdown to stdout.
  assert.equal(human.stdout.startsWith('# Change batch review pack'), true);
});

test('RV-04 input errors: missing task package/receipt, bad JSON, bad front matter, invalid ID all exit 2 and name the cause', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-OK', 'Normal task');
  writeReceiptFile(dir, 'RV-OK', { oneLine: 'Normal.' });

  const missingTask = review(['--tasks=RV-NOPE', '--dir', dir]);
  assert.equal(missingTask.status, 2);
  assert.equal(missingTask.stdout, '');
  assert.match(missingTask.stderr, /task package \(RV-NOPE\) not found/);
  assert.match(missingTask.stderr, /RV-NOPE\.task\.json/);
  assert.deepEqual(stackLines(missingTask.stderr), []);

  writeTaskFile(dir, 'RV-NORECEIPT', 'Missing receipt');
  const missingReceipt = review(['--tasks=RV-NORECEIPT', '--dir', dir]);
  assert.equal(missingReceipt.status, 2);
  assert.match(missingReceipt.stderr, /delivery receipt \(RV-NORECEIPT\) not found/);
  assert.match(missingReceipt.stderr, /交付-RV-NORECEIPT\.md/);
  assert.deepEqual(stackLines(missingReceipt.stderr), []);

  writeFileSync(join(dir, TASKS_RELATIVE, 'RV-BADJSON.task.json'), '{ bad JSON', 'utf8');
  writeReceiptFile(dir, 'RV-BADJSON', { oneLine: 'Bad task package.' });
  const badJson = review(['--tasks=RV-BADJSON', '--dir', dir]);
  assert.equal(badJson.status, 2);
  assert.match(badJson.stderr, /RV-BADJSON/);
  assert.match(badJson.stderr, /JSON/);

  writeTaskFile(dir, 'RV-NOFM', 'Bad receipt');
  writeFileSync(join(dir, TASKS_RELATIVE, '交付-RV-NOFM.md'), '# no front matter\n', 'utf8');
  const badFrontMatter = review(['--tasks=RV-NOFM', '--dir', dir]);
  assert.equal(badFrontMatter.status, 2);
  assert.match(badFrontMatter.stderr, /front matter/);

  for (const badId of ['../etc/passwd', 'A/B', 'A.B', '']) {
    const result = review([`--tasks=${badId}`, '--dir', dir]);
    assert.equal(result.status, 2, `invalid ID ${JSON.stringify(badId)} must exit 2`);
    assert.match(result.stderr, /--tasks/);
    assert.deepEqual(stackLines(result.stderr), []);
  }

  const missingDir = review(['--tasks=RV-OK', '--dir', join(dir, 'missing')]);
  assert.equal(missingDir.status, 2);
  assert.match(missingDir.stderr, /Project directory does not exist/);

  // A JSON-mode usage error uses the error envelope with empty stderr.
  const jsonUsage = review(['--tasks=../x', '--dir', dir, '--json']);
  assert.equal(jsonUsage.status, 2);
  assert.equal(jsonUsage.stderr, '');
  const envelope = JSON.parse(jsonUsage.stdout) as {
    schemaVersion: number;
    ok: boolean;
    error: { code: string };
  };
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error.code, 'usage');
});

test('RV-05 gate facts current / stale / unknown / missing report', () => {
  // current: the report is bound to the current HEAD and a clean worktree.
  const currentDir = makeProject();
  writeTaskFile(currentDir, 'RV-G', 'Gate task');
  writeReceiptFile(currentDir, 'RV-G', { oneLine: 'Gate.' });
  commitAll(currentDir, 'tasks');
  const head = git(currentDir, ['rev-parse', 'HEAD']);
  writeGateReport(currentDir, { ok: true, head, worktreeHash: sha256('') });
  const current = review(['--tasks=RV-G', '--dir', currentDir]);
  assert.equal(current.status, 0, current.stderr);
  assert.match(current.stdout, /- Result: passed/);
  assert.match(current.stdout, /- Against current HEAD: current/);

  // stale: a new commit landed after the report.
  const staleDir = currentDir;
  writeFileSync(join(staleDir, 'b.txt'), 'new commit\n', 'utf8');
  commitAll(staleDir, 'new commit');
  const stale = review(['--tasks=RV-G', '--dir', staleDir]);
  assert.equal(stale.status, 0, stale.stderr);
  assert.match(stale.stdout, /- Against current HEAD: stale/);
  const staleJson = JSON.parse(
    review(['--tasks=RV-G', '--dir', staleDir, '--json']).stdout,
  ) as { gate: { state: string; head: string | null } };
  assert.equal(staleJson.gate.state, 'stale');
  assert.equal(staleJson.gate.head, head);

  // unknown: an old report bound neither HEAD nor a worktree hash.
  const unknownDir = tempDir();
  mkdirSync(join(unknownDir, TASKS_RELATIVE), { recursive: true });
  writeTaskFile(unknownDir, 'RV-G', 'Old report');
  writeReceiptFile(unknownDir, 'RV-G', { oneLine: 'Old report.' });
  writeGateReport(unknownDir, { ok: true });
  const unknownResult = review(['--tasks=RV-G', '--dir', unknownDir]);
  assert.equal(unknownResult.status, 0, unknownResult.stderr);
  assert.match(unknownResult.stdout, /- Against current HEAD: cannot determine/);
  assert.match(unknownResult.stdout, /- Report HEAD: not recorded/);
  const unknownJson = JSON.parse(
    review(['--tasks=RV-G', '--dir', unknownDir, '--json']).stdout,
  ) as { asOf: string; gate: { state: string; head: string | null; ranAt: string | null } };
  assert.equal(unknownJson.asOf, 'unknown', 'as_of must be unknown outside a git directory');
  assert.equal(unknownJson.gate.state, 'unknown');
  assert.equal(unknownJson.gate.head, null);

  // Missing report: no result record, state unknown, ok is null.
  const missingDir = makeProject();
  writeTaskFile(missingDir, 'RV-G', 'No report');
  writeReceiptFile(missingDir, 'RV-G', { oneLine: 'No report.' });
  commitAll(missingDir, 'tasks');
  const missing = review(['--tasks=RV-G', '--dir', missingDir]);
  assert.equal(missing.status, 0, missing.stderr);
  assert.match(missing.stdout, /- Result: no record/);
  assert.match(missing.stdout, /- Generated at: not recorded/);
  assert.match(missing.stdout, /- Against current HEAD: cannot determine/);
  const missingJson = JSON.parse(
    review(['--tasks=RV-G', '--dir', missingDir, '--json']).stdout,
  ) as { gate: { state: string; ok: boolean | null } };
  assert.equal(missingJson.gate.state, 'unknown');
  assert.equal(missingJson.gate.ok, null);
});

test('RV-06 determinism: the same input renders byte-identically twice, with no wall-clock time', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-A', 'Task A');
  writeReceiptFile(dir, 'RV-A', {
    oneLine: 'A done.',
    self: '无。',
    review: '- TBD: keep the old field?',
    unverified: '- Not verified on Linux.',
  });
  commitAll(dir, 'tasks');

  const first = review(['--tasks=RV-A', '--dir', dir]);
  const second = review(['--tasks=RV-A', '--dir', dir]);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stdout, second.stdout, 'the same input must render byte-identically twice');
  // No wall-clock timestamp: nothing is generated from the local clock (ranAt only appears when a report exists).
  assert.doesNotMatch(first.stdout, /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  assert.match(first.stdout, /- as_of: [0-9a-f]{7}/);
});

test('RV-07 --dir defaults to the current directory; a missing or directory --out parent exits 2', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-A', 'Task A');
  writeReceiptFile(dir, 'RV-A', { oneLine: 'A done.' });
  commitAll(dir, 'tasks');

  const cwdDefault = review(['--tasks=RV-A'], dir);
  assert.equal(cwdDefault.status, 0, cwdDefault.stderr);
  assert.match(cwdDefault.stdout, /## Task: RV-A Task A/);

  const badParent = review(['--tasks=RV-A', '--dir', dir, '--out', join(dir, 'missing', 'pack.md')]);
  assert.equal(badParent.status, 2);
  assert.match(badParent.stderr, /Output directory does not exist/);

  const asDir = join(dir, 'out-as-dir');
  mkdirSync(asDir);
  const dirTarget = review(['--tasks=RV-A', '--dir', dir, '--out', asDir]);
  assert.equal(dirTarget.status, 2);
  assert.match(dirTarget.stderr, /Output path is a directory, not a file/);

  // Unknown flag / extra positional argument exit 2 without a stack trace.
  for (const args of [
    ['--tasks=RV-A', '--nope'],
    ['--tasks=RV-A', 'extra'],
    ['--tasks=', '--dir', dir],
  ]) {
    const result = review(args);
    assert.equal(result.status, 2, `args ${JSON.stringify(args)} must exit 2`);
    assert.deepEqual(stackLines(result.stderr), []);
  }
});
