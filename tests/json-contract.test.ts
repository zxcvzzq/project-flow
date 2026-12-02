/**
 * P2C-01 / RV-15: `--json` success/error contract (frozen v1).
 *
 * Representative cross-command cases for task-book acceptance S1-S5:
 * - Success: object shapes get top-level schemaVersion=1; array shapes {schemaVersion,entries};
 *   single-entry shapes {schemaVersion,entry}; lesson suggest adds schemaVersion.
 * - Errors: stdout holds exactly one {schemaVersion:1,ok:false,error:{code,message,hint?,path?}},
 *   stderr is empty and the exit code stays 1/2; code covers usage/input/config/evidence/conflict/internal.
 * - check-return findings and failed gates remain report objects (ok:false), not error envelopes.
 *
 * Every case invokes the real CLI in a child process and writes only to system temp dirs.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
/** Each test file gets its own FLOW_HOME so the real ~/.project-flow is never touched. */
const TEST_HOME = join(mkdtempSync(join(tmpdir(), 'flow-json-home-')), 'home');
const FIXTURES = join(ROOT, 'tests', 'fixtures');
const CHECK_RETURN_FIXTURES = join(FIXTURES, 'check-return');
const LESSON_LEDGER = join(FIXTURES, 'lesson', 'ledger-two.md');
const SCORE_STANDARD = join(FIXTURES, 'score', 'standard.md');
const SCORE_CHECKLIST = join(FIXTURES, 'score', 'checklist.md');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface ErrorEnvelope {
  schemaVersion: number;
  ok: boolean;
  /** v1 additive field: short ID for this invocation; old clients may ignore it. */
  runId?: string;
  error: { code: string; message: string; hint?: string; path?: string };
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

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-json-'));
}

/** stdout must be exactly one parseable line with no human text. */
function parseStdout(stdout: string): unknown {
  const trimmed = stdout.trim();
  assert.notEqual(trimmed, '', 'stdout must not be empty');
  assert.equal(trimmed.split('\n').length, 1, 'stdout must hold exactly one JSON object');
  return JSON.parse(trimmed);
}

function assertErrorEnvelope(result: RunResult, code: string, exitCode: number): ErrorEnvelope {
  assert.equal(result.status, exitCode);
  assert.equal(result.stderr, '', 'stderr must be empty on JSON errors');
  const data = parseStdout(result.stdout) as ErrorEnvelope;
  const topKeys = Object.keys(data).sort();
  assert.deepEqual(
    topKeys.filter((key) => key !== 'runId'),
    ['error', 'ok', 'schemaVersion'],
  );
  if (data.runId !== undefined) assert.match(data.runId, /^[0-9a-f]{8}$/);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.error.code, code);
  assert.equal(typeof data.error.message, 'string');
  assert.ok(data.error.message.length > 0, 'error.message must not be empty');
  assert.deepEqual(
    Object.keys(data.error).filter(
      (key) => !['code', 'message', 'hint', 'path'].includes(key),
    ),
    [],
    'error allows only code/message/hint/path',
  );
  for (const key of ['hint', 'path'] as const) {
    const value = data.error[key];
    if (value !== undefined) assert.equal(typeof value, 'string', `error.${key} must be a string`);
  }
  return data;
}

function checkReturnArgs(fixture: string): string[] {
  return [
    'check-return',
    `--task=${join(CHECK_RETURN_FIXTURES, fixture, 'task.json')}`,
    `--receipt=${join(CHECK_RETURN_FIXTURES, fixture, 'receipt.md')}`,
  ];
}

// A / S1: object-shaped success output

test('success contract · check-return object gets top-level schemaVersion, fields unchanged', () => {
  const result = run([...checkReturnArgs('good'), '--json']);

  assert.equal(result.status, 0);
  // The limited-scope hint for a missing --base still goes to stderr (stdout stays clean).
  assert.match(result.stderr, /limited scope/);
  const data = parseStdout(result.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.deepEqual(Object.keys(data).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.equal(data.summary.errors, 0);
  assert.equal(data.summary.warnings, 0);
  assert.deepEqual(data.findings, []);
});

test('success contract · score object gets top-level schemaVersion, report fields kept', () => {
  const result = run([
    'score',
    `--evidence=${join(FIXTURES, 'score', 'evidence-full.json')}`,
    `--standard=${SCORE_STANDARD}`,
    `--checklist=${SCORE_CHECKLIST}`,
    '--json',
  ]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = parseStdout(result.stdout) as {
    schemaVersion: number;
    total: number;
    grade: string;
    dimensions: unknown[];
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.total, 89.5);
  assert.equal(data.grade, 'A');
  assert.equal(data.dimensions.length, 16);
});

// A / S2: array, single-entry and search shapes

test('success contract · lesson list wraps as {schemaVersion,entries}', () => {
  const result = run(['lesson', 'list', `--ledger=${LESSON_LEDGER}`, '--json']);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = parseStdout(result.stdout) as {
    schemaVersion: number;
    entries: Array<{ id: string; conclusion: string }>;
    total: number;
    truncated: boolean;
  };
  assert.deepEqual(Object.keys(data).sort(), ['entries', 'schemaVersion', 'total', 'truncated']);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.total, 2);
  assert.equal(data.truncated, false);
  assert.deepEqual(
    data.entries.map((entry) => entry.id),
    ['L-001', 'L-002'],
  );
});

test('success contract · lesson suggest adds schemaVersion to {entries,limit}', () => {
  const dir = tempDir();
  try {
    const ledgerDir = join(dir, 'docs', 'engineering', 'ledger');
    mkdirSync(ledgerDir, { recursive: true });
    writeFileSync(join(ledgerDir, '经验台账.md'), readFileSync(LESSON_LEDGER, 'utf8'), 'utf8');

    const result = run(['lesson', 'suggest', '--tag=结论', `--dir=${dir}`, '--json']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const data = parseStdout(result.stdout) as {
      schemaVersion: number;
      entries: Array<{ id: string; source?: string }>;
      limit: number;
      operator: { state: string; entries: number };
    };
    assert.deepEqual(Object.keys(data).sort(), [
      'entries',
      'limit',
      'operator',
      'schemaVersion',
    ]);
    assert.equal(data.schemaVersion, 1);
    assert.equal(data.limit, 3);
    assert.ok(data.entries.length > 0);
    assert.equal(data.operator.state, 'missing');
    assert.ok(data.entries.every((entry) => entry.source === 'project'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('success contract · evidence add wraps as {schemaVersion,entry}, list as {schemaVersion,entries}', () => {
  const dir = tempDir();
  try {
    const source = join(dir, 'build.log');
    writeFileSync(source, '构建日志\n', 'utf8');
    const addArgs = [
      'evidence',
      'add',
      `--from=${source}`,
      '--topic=构建日志',
      '--date=2026-10-25',
      `--dir=${dir}`,
      '--json',
    ];

    const added = run(addArgs);
    assert.equal(added.status, 0, added.stdout + added.stderr);
    const addData = parseStdout(added.stdout) as {
      schemaVersion: number;
      entry: { name: string; sha256: string; size: number; date: string };
    };
    assert.deepEqual(Object.keys(addData).sort(), ['entry', 'schemaVersion']);
    assert.equal(addData.schemaVersion, 1);
    assert.equal(addData.entry.name, '构建日志-2026-10-25.log');
    assert.match(addData.entry.sha256, /^[0-9a-f]{64}$/);
    assert.equal(addData.entry.date, '2026-10-25');

    const listed = run(['evidence', 'list', `--dir=${dir}`, '--json']);
    assert.equal(listed.status, 0, listed.stdout + listed.stderr);
    const listData = parseStdout(listed.stdout) as {
      schemaVersion: number;
      entries: Array<{ name: string }>;
      total: number;
      truncated: boolean;
    };
    assert.deepEqual(Object.keys(listData).sort(), ['entries', 'schemaVersion', 'total', 'truncated']);
    assert.equal(listData.schemaVersion, 1);
    assert.equal(listData.total, 1);
    assert.equal(listData.truncated, false);
    assert.deepEqual(
      listData.entries.map((entry) => entry.name),
      ['构建日志-2026-10-25.log'],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// B / S3: error JSON (usage/input/config/evidence/conflict/internal)

test('error contract · usage: check-return missing --task', () => {
  const result = run(['check-return', '--json']);

  const data = assertErrorEnvelope(result, 'usage', 2);
  assert.match(data.error.message, /--task/);
  assert.match(data.error.hint ?? '', /flow help/);
});

test('error contract · usage: unknown option never falls back to human text', () => {
  const result = run(['lesson', 'list', '--json', '--nope']);

  const data = assertErrorEnvelope(result, 'usage', 2);
  assert.match(data.error.message, /--nope/);
});

test('error contract · input: check-return task package not found (with path and hint)', () => {
  const result = run([
    'check-return',
    `--task=${join(ROOT, 'no-such-task.json')}`,
    `--receipt=${join(ROOT, 'no-such-receipt.md')}`,
    '--json',
  ]);

  const data = assertErrorEnvelope(result, 'input', 2);
  assert.match(data.error.message, /not found/);
  assert.match(data.error.path ?? '', /no-such-task\.json$/);
  assert.match(data.error.hint ?? '', /.+/);
});

test('error contract · config: doctor reads a corrupt .flow.json', () => {
  const dir = tempDir();
  try {
    writeFileSync(join(dir, '.flow.json'), '{ 坏 JSON', 'utf8');
    const result = run(['doctor', `--dir=${dir}`, '--json']);

    const data = assertErrorEnvelope(result, 'config', 2);
    assert.match(data.error.path ?? '', /\.flow\.json$/);
    assert.match(data.error.hint ?? '', /\.flow\.json/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('error contract · evidence: invalid score evidence (exit 1, not a report)', () => {
  const result = run([
    'score',
    `--evidence=${join(FIXTURES, 'score', 'bad', 'evidence-not-string.json')}`,
    `--standard=${SCORE_STANDARD}`,
    `--checklist=${SCORE_CHECKLIST}`,
    '--json',
  ]);

  const data = assertErrorEnvelope(result, 'evidence', 1);
  assert.match(data.error.message, /A1/);
});

test('error contract · conflict: evidence add with an existing name (exit 1)', () => {
  const dir = tempDir();
  try {
    const source = join(dir, 'source.txt');
    writeFileSync(source, '证据内容\n', 'utf8');
    const args = [
      'evidence',
      'add',
      `--from=${source}`,
      '--topic=重复',
      '--date=2026-10-25',
      `--dir=${dir}`,
      '--json',
    ];
    assert.equal(run(args).status, 0);

    const conflict = run(args);
    const data = assertErrorEnvelope(conflict, 'conflict', 1);
    assert.match(data.error.path ?? '', /重复-2026-10-25\.txt$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('error contract · internal: unreadable current directory still yields error JSON', () => {
  const dir = tempDir();
  // Start the child in a deleted cwd -> process.cwd() throws a non-domain error -> internal.
  const script = `cd "${dir}" && rmdir "${dir}" && exec "${process.execPath}" "${CLI}" doctor --json`;
  const result = spawnSync('/bin/sh', ['-c', script], { encoding: 'utf8' });

  assert.equal(result.status, 2);
  assert.equal(result.stderr, '');
  const data = parseStdout(result.stdout) as ErrorEnvelope;
  const topKeys = Object.keys(data).sort();
  assert.deepEqual(
    topKeys.filter((key) => key !== 'runId'),
    ['error', 'ok', 'schemaVersion'],
  );
  if (data.runId !== undefined) assert.match(data.runId, /^[0-9a-f]{8}$/);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.error.code, 'internal');
  assert.ok(data.error.message.length > 0);
  assert.match(data.error.hint ?? '', /Report this output to the maintainer/);
});

// C / S5: reports with ok=false are still report objects

test('report contract · check-return findings: report object gets schemaVersion, not an error envelope', () => {
  const result = run([...checkReturnArgs('bad-04'), '--json']);

  assert.equal(result.status, 1);
  // The check completed with findings, which are not errors: stdout stays a report, stderr has only the limited-scope hint.
  assert.match(result.stderr, /limited scope/);
  const data = parseStdout(result.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number };
    findings: Array<{ rule: string }>;
    error?: unknown;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.summary.errors, 1);
  assert.equal(data.findings[0]?.rule, 'CR-05');
  assert.equal(data.error, undefined, 'a report object must not carry error-envelope fields');
});

test('report contract · gate failed: report object gets schemaVersion, not an error envelope', () => {
  const dir = tempDir();
  try {
    writeFileSync(
      join(dir, 'gate.json'),
      `${JSON.stringify(
        {
          steps: [
            { id: 'pass', name: '通过', command: 'node -e "process.exit(0)"' },
            { id: 'fail', name: '失败', command: 'node -e "process.exit(3)"' },
          ],
        },
        null,
        2,
      )}\n`,
      'utf8',
    );

    const result = run(['gate', `--dir=${dir}`, '--json']);
    assert.equal(result.status, 1);
    assert.equal(result.stderr, '');
    const data = parseStdout(result.stdout) as {
      schemaVersion: number;
      ok: boolean;
      steps: Array<{ id: string; status: string }>;
      error?: unknown;
    };
    assert.equal(data.schemaVersion, 1);
    assert.equal(data.ok, false);
    assert.deepEqual(
      data.steps.map((step) => step.status),
      ['passed', 'failed'],
    );
    assert.equal(data.error, undefined, 'a report object must not carry error-envelope fields');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// D / S4: help and human mode

test('help contract · documents schemaVersion=1 and error JSON', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /schemaVersion/);
  assert.match(result.stdout, /ok:false/);
  assert.match(result.stdout, /usage\/input\/config\/evidence\/conflict\/internal/);
  assert.match(result.stdout, /stderr is empty/);
});

test('human mode unchanged · missing --task still writes stderr only, stdout empty', () => {
  const result = run(['check-return']);

  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /--task/);
  assert.match(result.stderr, /Usage/);
  assert.doesNotMatch(result.stderr, /schemaVersion/);
});

// E / review: JSON contract of the new command

/** Non-git temp project: two task packages plus receipts, enough to run review (asOf=unknown is a valid fact). */
function reviewProject(): string {
  const dir = tempDir();
  const tasks = join(dir, 'docs', 'engineering', 'tasks');
  mkdirSync(tasks, { recursive: true });
  for (const id of ['JC-A', 'JC-B']) {
    writeFileSync(
      join(tasks, `${id}.task.json`),
      `${JSON.stringify({ id, title: `契约任务 ${id}`, criteria: [{ id: 'C1', statement: '契约' }] })}\n`,
      'utf8',
    );
    writeFileSync(
      join(tasks, `交付-${id}.md`),
      [
        '---',
        `title: 交付记录 · ${id}`,
        'doc_type: record',
        'status: READY_FOR_REVIEW',
        '---',
        '',
        `# 交付记录：${id}`,
        '',
        '## 一句话结果',
        '',
        '契约夹具。',
        '',
        '## 自决记录',
        '',
        '无。',
        '',
        '## 需要人工复核',
        '',
        '无。',
        '',
      ].join('\n'),
      'utf8',
    );
  }
  return dir;
}

test('success contract · review object: schemaVersion=1, ok, asOf, tasks[], gate{state,head,ranAt,ok}', () => {
  const dir = reviewProject();
  try {
    const result = run(['review', '--tasks=JC-A,JC-B', `--dir=${dir}`, '--json']);

    assert.equal(result.status, 0);
    assert.equal(result.stderr, '', 'review success must not write stderr');
    const data = parseStdout(result.stdout) as {
      schemaVersion: number;
      ok: boolean;
      asOf: string;
      tasks: Array<Record<string, unknown>>;
      gate: Record<string, unknown>;
    };
    assert.deepEqual(Object.keys(data).sort(), ['asOf', 'gate', 'ok', 'schemaVersion', 'tasks']);
    assert.equal(data.schemaVersion, 1);
    assert.equal(data.ok, true);
    assert.equal(data.asOf, 'unknown', 'a non-git directory must report as_of unknown, never a guess');
    assert.equal(data.tasks.length, 2);
    assert.deepEqual(
      Object.keys(data.tasks[0] ?? {}).sort(),
      [
        'id',
        'oneLineResult',
        'receiptPath',
        'reviewItems',
        'selfDecisions',
        'taskPath',
        'title',
        'unverified',
      ],
    );
    assert.deepEqual(Object.keys(data.gate).sort(), ['head', 'ok', 'ranAt', 'state']);
    assert.equal(data.gate.state, 'unknown');
    assert.equal(data.gate.head, null);
    assert.equal(data.gate.ranAt, null);
    assert.equal(data.gate.ok, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('error contract · usage: review task ID contains path traversal', () => {
  const result = run(['review', '--tasks=../etc/passwd', '--json']);

  const data = assertErrorEnvelope(result, 'usage', 2);
  assert.match(data.error.message, /Invalid task ID/);
  assert.match(data.error.hint ?? '', /flow help/);
});
