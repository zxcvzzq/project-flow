/**
 * P2C-01 / RV-15：`--json` 成功/错误契约（冻结 v1）。
 *
 * 覆盖任务书验收 S1—S5 的跨命令代表用例：
 * - 成功：对象型加顶层 schemaVersion=1；数组型 {schemaVersion,entries}；
 *   单条型 {schemaVersion,entry}；lesson suggest 加 schemaVersion。
 * - 错误：stdout 只有一个 {schemaVersion:1,ok:false,error:{code,message,hint?,path?}}，
 *   stderr 为空，退出码保持 1/2；code 覆盖 usage/input/config/evidence/conflict/internal。
 * - check-return findings 与 gate 失败仍是报告对象（ok:false），不是错误信封。
 *
 * 全部真子进程调用 CLI；只写系统临时目录。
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
/** 每个测试文件用独立 FLOW_HOME，避免读写开发机真实 ~/.project-flow。 */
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
  /** v1 增量字段：本次调用短 ID；旧客户端可忽略。 */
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

/** stdout 必须恰好一行、可解析、无人类文案。 */
function parseStdout(stdout: string): unknown {
  const trimmed = stdout.trim();
  assert.notEqual(trimmed, '', 'stdout 不应为空');
  assert.equal(trimmed.split('\n').length, 1, 'stdout 必须只有一个 JSON 对象');
  return JSON.parse(trimmed);
}

function assertErrorEnvelope(result: RunResult, code: string, exitCode: number): ErrorEnvelope {
  assert.equal(result.status, exitCode);
  assert.equal(result.stderr, '', 'JSON 错误时 stderr 必须为空');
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
  assert.ok(data.error.message.length > 0, 'error.message 不能为空');
  assert.deepEqual(
    Object.keys(data.error).filter(
      (key) => !['code', 'message', 'hint', 'path'].includes(key),
    ),
    [],
    'error 只允许 code/message/hint/path',
  );
  for (const key of ['hint', 'path'] as const) {
    const value = data.error[key];
    if (value !== undefined) assert.equal(typeof value, 'string', `error.${key} 必须是字符串`);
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

// A / S1：对象型成功输出

test('成功契约 · check-return 对象加顶层 schemaVersion，原字段不变', () => {
  const result = run([...checkReturnArgs('good'), '--json']);

  assert.equal(result.status, 0);
  // 未提供 --base 的范围受限提示仍走 stderr（成功输出不混入 stdout）。
  assert.match(result.stderr, /范围受限/);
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

test('成功契约 · score 对象加顶层 schemaVersion，报告字段保留', () => {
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

// A / S2：数组型、单条型、检索型

test('成功契约 · lesson list 包装为 {schemaVersion,entries}', () => {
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

test('成功契约 · lesson suggest 在 {entries,limit} 上加 schemaVersion', () => {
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

test('成功契约 · evidence add 包装为 {schemaVersion,entry}，list 包装为 {schemaVersion,entries}', () => {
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

// B / S3：错误 JSON（usage/input/config/evidence/conflict/internal）

test('错误契约 · usage：check-return 缺 --task', () => {
  const result = run(['check-return', '--json']);

  const data = assertErrorEnvelope(result, 'usage', 2);
  assert.match(data.error.message, /--task/);
  assert.match(data.error.hint ?? '', /flow help/);
});

test('错误契约 · usage：未知选项也不落回人类文案', () => {
  const result = run(['lesson', 'list', '--json', '--nope']);

  const data = assertErrorEnvelope(result, 'usage', 2);
  assert.match(data.error.message, /--nope/);
});

test('错误契约 · input：check-return 任务包不存在（带 path 与 hint）', () => {
  const result = run([
    'check-return',
    `--task=${join(ROOT, 'no-such-task.json')}`,
    `--receipt=${join(ROOT, 'no-such-receipt.md')}`,
    '--json',
  ]);

  const data = assertErrorEnvelope(result, 'input', 2);
  assert.match(data.error.message, /不存在/);
  assert.match(data.error.path ?? '', /no-such-task\.json$/);
  assert.match(data.error.hint ?? '', /.+/);
});

test('错误契约 · config：doctor 读到坏 .flow.json', () => {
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

test('错误契约 · evidence：score 证据非法（exit 1，不是报告）', () => {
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

test('错误契约 · conflict：evidence add 同名已存在（exit 1）', () => {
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

test('错误契约 · internal：读不到当前目录时仍是错误 JSON', () => {
  const dir = tempDir();
  // 子进程在已删除的 cwd 里启动 → process.cwd() 抛非业务异常 → internal。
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
  assert.match(data.error.hint ?? '', /反馈给维护者/);
});

// C / S5：成功但 ok=false 的报告仍是报告对象

test('报告契约 · check-return findings：报告对象加 schemaVersion，不是错误信封', () => {
  const result = run([...checkReturnArgs('bad-04'), '--json']);

  assert.equal(result.status, 1);
  // 检查跑完但 findings 不是错误：stdout 仍是报告，stderr 只有范围受限提示。
  assert.match(result.stderr, /范围受限/);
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
  assert.equal(data.error, undefined, '报告对象不应出现错误信封字段');
});

test('报告契约 · gate failed：报告对象加 schemaVersion，不是错误信封', () => {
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
    assert.equal(data.error, undefined, '报告对象不应出现错误信封字段');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// D / S4：帮助与人类模式

test('帮助契约 · 说明 schemaVersion=1 与错误 JSON', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /schemaVersion/);
  assert.match(result.stdout, /ok:false/);
  assert.match(result.stdout, /usage\/input\/config\/evidence\/conflict\/internal/);
  assert.match(result.stdout, /stderr 为空/);
});

test('人类模式不变 · 同样缺 --task 时仍只写 stderr、stdout 为空', () => {
  const result = run(['check-return']);

  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /--task/);
  assert.match(result.stderr, /用法/);
  assert.doesNotMatch(result.stderr, /schemaVersion/);
});

// E / review：新增命令的 JSON 契约

/** 非 git 临时项目：两个任务包 + 交付记录，够跑 review（asOf=unknown 是合法事实）。 */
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

test('成功契约 · review 对象：schemaVersion=1、ok、asOf、tasks[]、gate{state,head,ranAt,ok}', () => {
  const dir = reviewProject();
  try {
    const result = run(['review', '--tasks=JC-A,JC-B', `--dir=${dir}`, '--json']);

    assert.equal(result.status, 0);
    assert.equal(result.stderr, '', 'review 成功时不应写 stderr');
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
    assert.equal(data.asOf, 'unknown', '非 git 目录 as_of 写 unknown，不猜');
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

test('错误契约 · usage：review 任务 ID 含路径穿越', () => {
  const result = run(['review', '--tasks=../etc/passwd', '--json']);

  const data = assertErrorEnvelope(result, 'usage', 2);
  assert.match(data.error.message, /任务 ID 非法/);
  assert.match(data.error.hint ?? '', /flow help/);
});
