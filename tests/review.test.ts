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
  assert.equal(result.status, 0, `git ${args.join(' ')} 失败：${result.stderr}`);
  return result.stdout.trim();
}

function configureRepo(dir: string): void {
  git(dir, ['config', 'user.name', '夹具作者']);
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
  writeFileSync(join(dir, 'app.txt'), '基线\n', 'utf8');
  commitAll(dir, '基线');
  mkdirSync(join(dir, 'docs/engineering/tasks'), { recursive: true });
  return dir;
}

const TASKS_RELATIVE = join('docs', 'engineering', 'tasks');

function writeTaskFile(dir: string, id: string, title?: string): void {
  const task: Record<string, unknown> = {
    id,
    criteria: [{ id: 'C1', statement: '复核包可读' }],
    allowed_paths: ['src/**'],
    reviewer: '主会话',
  };
  if (title !== undefined) task.title = title;
  writeFileSync(join(dir, TASKS_RELATIVE, `${id}.task.json`), `${JSON.stringify(task, null, 2)}\n`, 'utf8');
}

interface ReceiptParts {
  oneLine: string;
  /** null = 整节缺失；'' = 空节。 */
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
    'owner: 实现者',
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

test('RV-01 两任务聚合：批次信息、逐任务事实、闸门 current、建议下一步留白', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-A', '任务 A');
  writeTaskFile(dir, 'RV-B', '任务 B');
  writeReceiptFile(dir, 'RV-A', {
    oneLine: 'A 完成：新增复核包。',
    self: '- 自决：先写测试再实现。\n- 自决：字段名按任务包契约。',
    review: '- 需要人确认：命名是否合适。',
    unverified: '- 未在 Windows 验证。',
  });
  writeReceiptFile(dir, 'RV-B', {
    oneLine: 'B 完成：补文档。',
    self: '无。',
    review: '无新增。',
    unverified: '无。',
  });
  commitAll(dir, '任务与回执');
  const head = git(dir, ['rev-parse', 'HEAD']);
  writeGateReport(dir, { ok: true, head, worktreeHash: sha256('') });

  const result = review(['--tasks=RV-A,RV-B', '--dir', dir]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');

  assert.match(result.stdout, /^# 变更批次复核包\n/);
  assert.match(result.stdout, /## 批次信息/);
  assert.match(result.stdout, new RegExp(`- as_of：${head.slice(0, 7)}`));
  assert.match(result.stdout, /- 任务数：2/);
  assert.ok(result.stdout.includes('  - RV-A：任务 A'));
  assert.ok(result.stdout.includes('  - RV-B：任务 B'));

  assert.match(result.stdout, /## 任务：RV-A 任务 A/);
  assert.ok(result.stdout.includes('- 任务包：docs/engineering/tasks/RV-A.task.json'));
  assert.ok(result.stdout.includes('- 交付记录：docs/engineering/tasks/交付-RV-A.md'));
  assert.ok(result.stdout.includes('- 一句话结果：A 完成：新增复核包。'));
  assert.ok(
    result.stdout.includes('- 自决记录：\n  - 自决：先写测试再实现。\n  - 自决：字段名按任务包契约。'),
  );
  assert.ok(result.stdout.includes('- 需要人工复核：\n  - 需要人确认：命名是否合适。'));
  assert.ok(result.stdout.includes('- 未验证：\n  - 未在 Windows 验证。'));

  assert.match(result.stdout, /## 任务：RV-B 任务 B/);
  assert.ok(result.stdout.includes('- 自决记录：无'));
  assert.ok(result.stdout.includes('- 需要人工复核：无'));
  assert.ok(result.stdout.includes('- 未验证：无'));

  assert.match(result.stdout, /## 闸门事实/);
  assert.match(result.stdout, /- 结果：passed/);
  assert.match(result.stdout, new RegExp(`- 报告 HEAD：${head.slice(0, 7)}`));
  assert.match(result.stdout, /- 生成时间：2026-10-28T00:00:00\.000Z/);
  assert.match(result.stdout, /- 对当前 HEAD：当前/);
  // 建议下一步只留标题，不写建议。
  assert.match(result.stdout, /## 建议下一步（待人工判断）\n$/);
});

test('RV-02 缺节/空节/没写 title：如实显示，不编造', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-MISSING', '缺节任务');
  writeTaskFile(dir, 'RV-EMPTY');
  writeReceiptFile(dir, 'RV-MISSING', {
    oneLine: '只写了一句话结果。',
    self: null,
    review: null,
  });
  writeReceiptFile(dir, 'RV-EMPTY', {
    oneLine: '两节都只有子标题。',
    self: '### 说明\n',
    review: '### 说明\n',
  });

  const result = review(['--tasks=RV-MISSING,RV-EMPTY', '--dir', dir]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /## 任务：RV-MISSING 缺节任务/);
  assert.ok(result.stdout.includes('- 一句话结果：只写了一句话结果。'));
  assert.ok(result.stdout.includes('- 自决记录：未提供'));
  assert.ok(result.stdout.includes('- 需要人工复核：未提供'));
  // 没写 title 的任务包不编造标题。
  assert.match(result.stdout, /## 任务：RV-EMPTY/);
  assert.ok(result.stdout.includes('  - RV-EMPTY：（任务包未写 title）'));
  assert.ok(result.stdout.includes('- 自决记录：（空）'));
  assert.ok(result.stdout.includes('- 需要人工复核：（空）'));
});

test('RV-03 --json 契约固定；与 --out 同用：JSON 走 stdout、Markdown 写文件', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-A', '任务 A');
  writeReceiptFile(dir, 'RV-A', {
    oneLine: 'A 完成。',
    self: '- 自决：先红后绿。',
    review: '无。',
    unverified: '无。',
  });
  commitAll(dir, '任务');
  const head = git(dir, ['rev-parse', 'HEAD']);
  writeGateReport(dir, { ok: false, head, worktreeHash: sha256(''), failed: true, ranAt: '2026-10-27T01:02:03.000Z' });

  const human = review(['--tasks=RV-A', '--dir', dir]);
  assert.equal(human.status, 0, human.stderr);

  const json = review(['--tasks=RV-A', '--dir', dir, '--json']);
  assert.equal(json.status, 0, json.stderr);
  assert.equal(json.stderr, '');
  assert.equal(json.stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一行');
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
  assert.equal(taskFact.title, '任务 A');
  assert.equal(taskFact.receiptPath, 'docs/engineering/tasks/交付-RV-A.md');
  assert.equal(taskFact.oneLineResult, 'A 完成。');
  const selfDecisions = taskFact.selfDecisions as Record<string, unknown>;
  assert.deepEqual(Object.keys(selfDecisions).sort(), [
    'content',
    'items',
    'noChange',
    'state',
    'title',
  ]);
  assert.equal(selfDecisions.state, 'present');
  assert.deepEqual(selfDecisions.items, ['自决：先红后绿。']);
  assert.deepEqual(Object.keys(data.gate).sort(), ['head', 'ok', 'ranAt', 'state']);
  assert.equal(data.gate.state, 'current');
  assert.equal(data.gate.head, head);
  assert.equal(data.gate.ok, false);
  assert.equal(data.gate.ranAt, '2026-10-27T01:02:03.000Z');

  // --json + --out：JSON 仍走 stdout，Markdown 写文件，内容等于人类模式 stdout。
  const out = join(tempDir('flow-review-out-'), '复核包.md');
  const combined = review(['--tasks=RV-A', '--dir', dir, '--json', '--out', out]);
  assert.equal(combined.status, 0, combined.stderr);
  assert.equal(combined.stdout.trim().split('\n').length, 1);
  assert.doesNotThrow(() => JSON.parse(combined.stdout));
  assert.equal(readFileSync(out, 'utf8'), human.stdout);

  // 已存在需 --force；--force 只能配合 --out。
  const blocked = review(['--tasks=RV-A', '--dir', dir, '--out', out]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /已存在/);
  assert.equal(readFileSync(out, 'utf8'), human.stdout);
  const forced = review(['--tasks=RV-A', '--dir', dir, '--out', out, '--force']);
  assert.equal(forced.status, 0, forced.stderr);
  assert.match(forced.stdout, /已写入/);
  const forceOnly = review(['--tasks=RV-A', '--dir', dir, '--force']);
  assert.equal(forceOnly.status, 2);
  assert.match(forceOnly.stderr, /--force 只能配合 --out/);

  // 人类模式 --out 不把 Markdown 打到 stdout。
  assert.equal(human.stdout.startsWith('# 变更批次复核包'), true);
});

test('RV-04 输入错误：缺任务包/缺回执/坏 JSON/坏 front matter/非法 ID → exit 2 并点名', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-OK', '正常任务');
  writeReceiptFile(dir, 'RV-OK', { oneLine: '正常。' });

  const missingTask = review(['--tasks=RV-NOPE', '--dir', dir]);
  assert.equal(missingTask.status, 2);
  assert.equal(missingTask.stdout, '');
  assert.match(missingTask.stderr, /任务包（RV-NOPE）不存在/);
  assert.match(missingTask.stderr, /RV-NOPE\.task\.json/);
  assert.deepEqual(stackLines(missingTask.stderr), []);

  writeTaskFile(dir, 'RV-NORECEIPT', '缺回执');
  const missingReceipt = review(['--tasks=RV-NORECEIPT', '--dir', dir]);
  assert.equal(missingReceipt.status, 2);
  assert.match(missingReceipt.stderr, /交付记录（RV-NORECEIPT）不存在/);
  assert.match(missingReceipt.stderr, /交付-RV-NORECEIPT\.md/);
  assert.deepEqual(stackLines(missingReceipt.stderr), []);

  writeFileSync(join(dir, TASKS_RELATIVE, 'RV-BADJSON.task.json'), '{ 坏 JSON', 'utf8');
  writeReceiptFile(dir, 'RV-BADJSON', { oneLine: '坏任务包。' });
  const badJson = review(['--tasks=RV-BADJSON', '--dir', dir]);
  assert.equal(badJson.status, 2);
  assert.match(badJson.stderr, /RV-BADJSON/);
  assert.match(badJson.stderr, /JSON/);

  writeTaskFile(dir, 'RV-NOFM', '坏回执');
  writeFileSync(join(dir, TASKS_RELATIVE, '交付-RV-NOFM.md'), '# 没有 front matter\n', 'utf8');
  const badFrontMatter = review(['--tasks=RV-NOFM', '--dir', dir]);
  assert.equal(badFrontMatter.status, 2);
  assert.match(badFrontMatter.stderr, /front matter/);

  for (const badId of ['../etc/passwd', 'A/B', 'A.B', '']) {
    const result = review([`--tasks=${badId}`, '--dir', dir]);
    assert.equal(result.status, 2, `非法 ID ${JSON.stringify(badId)} 应退出 2`);
    assert.match(result.stderr, /任务 ID 非法|--tasks/);
    assert.deepEqual(stackLines(result.stderr), []);
  }

  const missingDir = review(['--tasks=RV-OK', '--dir', join(dir, '不存在')]);
  assert.equal(missingDir.status, 2);
  assert.match(missingDir.stderr, /项目目录不存在/);

  // JSON 模式的用法错误走错误信封，stderr 为空。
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

test('RV-05 闸门事实 current / stale / unknown / 缺报告', () => {
  // current：报告绑定当前 HEAD 与干净工作区。
  const currentDir = makeProject();
  writeTaskFile(currentDir, 'RV-G', '闸门任务');
  writeReceiptFile(currentDir, 'RV-G', { oneLine: '闸门。' });
  commitAll(currentDir, '任务');
  const head = git(currentDir, ['rev-parse', 'HEAD']);
  writeGateReport(currentDir, { ok: true, head, worktreeHash: sha256('') });
  const current = review(['--tasks=RV-G', '--dir', currentDir]);
  assert.equal(current.status, 0, current.stderr);
  assert.match(current.stdout, /- 结果：passed/);
  assert.match(current.stdout, /- 对当前 HEAD：当前/);

  // stale：报告之后又有新提交。
  const staleDir = currentDir;
  writeFileSync(join(staleDir, 'b.txt'), '新提交\n', 'utf8');
  commitAll(staleDir, '新提交');
  const stale = review(['--tasks=RV-G', '--dir', staleDir]);
  assert.equal(stale.status, 0, stale.stderr);
  assert.match(stale.stdout, /- 对当前 HEAD：过期/);
  const staleJson = JSON.parse(
    review(['--tasks=RV-G', '--dir', staleDir, '--json']).stdout,
  ) as { gate: { state: string; head: string | null } };
  assert.equal(staleJson.gate.state, 'stale');
  assert.equal(staleJson.gate.head, head);

  // unknown：旧报告没有绑定 HEAD/工作区哈希。
  const unknownDir = tempDir();
  mkdirSync(join(unknownDir, TASKS_RELATIVE), { recursive: true });
  writeTaskFile(unknownDir, 'RV-G', '旧报告');
  writeReceiptFile(unknownDir, 'RV-G', { oneLine: '旧报告。' });
  writeGateReport(unknownDir, { ok: true });
  const unknownResult = review(['--tasks=RV-G', '--dir', unknownDir]);
  assert.equal(unknownResult.status, 0, unknownResult.stderr);
  assert.match(unknownResult.stdout, /- 对当前 HEAD：无法判断/);
  assert.match(unknownResult.stdout, /- 报告 HEAD：未记录/);
  const unknownJson = JSON.parse(
    review(['--tasks=RV-G', '--dir', unknownDir, '--json']).stdout,
  ) as { asOf: string; gate: { state: string; head: string | null; ranAt: string | null } };
  assert.equal(unknownJson.asOf, 'unknown', '非 git 目录 as_of 必须是 unknown');
  assert.equal(unknownJson.gate.state, 'unknown');
  assert.equal(unknownJson.gate.head, null);

  // 缺报告：结果无记录，状态 unknown，ok 为 null。
  const missingDir = makeProject();
  writeTaskFile(missingDir, 'RV-G', '无报告');
  writeReceiptFile(missingDir, 'RV-G', { oneLine: '无报告。' });
  commitAll(missingDir, '任务');
  const missing = review(['--tasks=RV-G', '--dir', missingDir]);
  assert.equal(missing.status, 0, missing.stderr);
  assert.match(missing.stdout, /- 结果：无记录/);
  assert.match(missing.stdout, /- 生成时间：未记录/);
  assert.match(missing.stdout, /- 对当前 HEAD：无法判断/);
  const missingJson = JSON.parse(
    review(['--tasks=RV-G', '--dir', missingDir, '--json']).stdout,
  ) as { gate: { state: string; ok: boolean | null } };
  assert.equal(missingJson.gate.state, 'unknown');
  assert.equal(missingJson.gate.ok, null);
});

test('RV-06 确定性：同输入两次逐字一致，不写当前时间', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-A', '任务 A');
  writeReceiptFile(dir, 'RV-A', {
    oneLine: 'A 完成。',
    self: '无。',
    review: '- 待定：是否保留旧字段。',
    unverified: '- 未在 Linux 验证。',
  });
  commitAll(dir, '任务');

  const first = review(['--tasks=RV-A', '--dir', dir]);
  const second = review(['--tasks=RV-A', '--dir', dir]);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stdout, second.stdout, '同输入两次输出必须逐字一致');
  // 不写“当前时间”：没有本机时钟生成的时间戳（报告里的 ranAt 只在有报告时出现）。
  assert.doesNotMatch(first.stdout, /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  assert.match(first.stdout, /- as_of：[0-9a-f]{7}/);
});

test('RV-07 默认 --dir 取当前目录；--out 父目录缺失/指向目录 → exit 2', () => {
  const dir = makeProject();
  writeTaskFile(dir, 'RV-A', '任务 A');
  writeReceiptFile(dir, 'RV-A', { oneLine: 'A 完成。' });
  commitAll(dir, '任务');

  const cwdDefault = review(['--tasks=RV-A'], dir);
  assert.equal(cwdDefault.status, 0, cwdDefault.stderr);
  assert.match(cwdDefault.stdout, /## 任务：RV-A 任务 A/);

  const badParent = review(['--tasks=RV-A', '--dir', dir, '--out', join(dir, 'missing', '包.md')]);
  assert.equal(badParent.status, 2);
  assert.match(badParent.stderr, /输出目录不存在/);

  const asDir = join(dir, 'out-as-dir');
  mkdirSync(asDir);
  const dirTarget = review(['--tasks=RV-A', '--dir', dir, '--out', asDir]);
  assert.equal(dirTarget.status, 2);
  assert.match(dirTarget.stderr, /输出路径是目录/);

  // 未知标志 / 多余位置参数 → 退出 2，不打印堆栈。
  for (const args of [
    ['--tasks=RV-A', '--nope'],
    ['--tasks=RV-A', '多余'],
    ['--tasks=', '--dir', dir],
  ]) {
    const result = review(args);
    assert.equal(result.status, 2, `参数 ${JSON.stringify(args)} 应退出 2`);
    assert.deepEqual(stackLines(result.stderr), []);
  }
});
