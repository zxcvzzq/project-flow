import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DispatchInputError,
  buildDispatchPrompt,
  receiptPathFor,
} from '../src/commands/dispatch.ts';
import { canonicalAuthoringTaskBookDigest } from '../src/core/authoring-source-evidence.ts';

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

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-dispatch-'));
}

const TASK = {
  id: 'D-01',
  title: 'Dispatch prompt generation',
  role: 'builder',
  objective: 'Compose the brief and the builder playbook into a prompt for an external executor',
  access: {
    read_only: false,
    allowed_paths: ['src/commands/dispatch.ts', 'tests/**'],
    forbidden_paths: ['.flow.json'],
  },
  criteria: [
    { id: 'C1', statement: 'output contains the builder playbook' },
    { id: 'C2', statement: 'output reminds the executor of the six receipt fields' },
  ],
  experience: { note: 'no hit in the project ledger; no hit in the shared ledger' },
};

function writeTask(dir: string, task: unknown = TASK): string {
  const path = join(dir, 'task.json');
  writeFileSync(path, JSON.stringify(task, null, 2), 'utf8');
  return path;
}

test('prompt contains the playbook, brief, receipt path and criterion IDs', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const result = buildDispatchPrompt({ taskPath, force: false, cwd: dir });

  assert.equal(result.taskId, 'D-01');
  assert.equal(result.executor, 'external-executor');
  assert.match(result.prompt, /## 1\. Role playbook/);
  assert.match(result.prompt, /check-return/);
  assert.match(result.prompt, /## 2\. Task brief/);
  assert.match(result.prompt, /docs\/engineering\/tasks\/交付-D-01\.md/);
  assert.ok(result.prompt.includes('C1') && result.prompt.includes('C2'));
  assert.ok(result.prompt.includes('`src/commands/dispatch.ts`'));
  assert.ok(result.prompt.includes('`.flow.json`'));
  assert.ok(result.prompt.includes('## 经验系统交付检查'));
});

test('prompt omits the SKILL.md front matter', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const { prompt } = buildDispatchPrompt({ taskPath, force: false, cwd: dir });
  assert.ok(!prompt.includes('name: project-flow-builder'));
  assert.match(prompt, /project-flow executor playbook/);
});

test('--executor only changes the header label', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const { prompt, executor } = buildDispatchPrompt({
    taskPath,
    executor: 'codex',
    force: false,
    cwd: dir,
  });
  assert.equal(executor, 'codex');
  assert.match(prompt, /- Executor: codex/);
});

test('missing allowed_paths warns without blocking', () => {
  const dir = tempDir();
  const task = { ...TASK, access: { read_only: false } };
  const taskPath = writeTask(dir, task);
  const result = buildDispatchPrompt({ taskPath, force: false, cwd: dir });
  assert.ok(result.warnings.some((warning) => warning.includes('allowed_paths')));
});

test('missing task package throws DispatchInputError', () => {
  const dir = tempDir();
  assert.throws(
    () => buildDispatchPrompt({ taskPath: join(dir, 'nope.json'), force: false, cwd: dir }),
    (error: unknown) => error instanceof DispatchInputError,
  );
});

test('--out writes and is guarded by force', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const outPath = join(dir, 'prompt.md');

  const first = buildDispatchPrompt({ taskPath, outPath, force: false, cwd: dir });
  assert.equal(first.outPath, outPath);
  assert.ok(existsSync(outPath));
  assert.ok(readFileSync(outPath, 'utf8').includes('交付-D-01.md'));

  assert.throws(
    () => buildDispatchPrompt({ taskPath, outPath, force: false, cwd: dir }),
    (error: unknown) => error instanceof DispatchInputError,
  );
  assert.equal(buildDispatchPrompt({ taskPath, outPath, force: true, cwd: dir }).outPath, outPath);
});

test('receiptPathFor matches the check-return convention', () => {
  assert.equal(receiptPathFor('X-9'), 'docs/engineering/tasks/交付-X-9.md');
  assert.equal(receiptPathFor('X-9', 'ops'), 'docs/engineering/tasks/交付-X-9.md');
  assert.equal(receiptPathFor('X-9', 'auditor'), 'docs/engineering/tasks/交付-X-9.md');
  assert.equal(receiptPathFor('X-9', 'reviewer'), 'docs/engineering/tasks/交付-X-9.md');
});

test('auditor task gets the read-only role boundary; the receipt still goes under tasks', () => {
  const dir = tempDir();
  const task = { ...TASK, id: 'A-01', role: 'auditor' };
  const taskPath = writeTask(dir, task);
  const result = buildDispatchPrompt({ taskPath, force: false, cwd: dir });

  assert.equal(result.role, 'auditor');
  assert.equal(result.receiptPath, 'docs/engineering/tasks/交付-A-01.md');
  assert.match(result.prompt, /## 0\. Role boundary/);
  assert.match(result.prompt, /independent auditor, not an implementer/);
  assert.match(result.prompt, /This task is read-only/);
  assert.match(result.prompt, /docs\/engineering\/tasks\/交付-A-01\.md/);
  assert.match(result.prompt, /do not write it under the review directory/);
  assert.match(result.prompt, /project-flow auditor playbook/);
  assert.doesNotMatch(result.prompt, /You are the \*\*executor\*\*, not the reviewer/);
  assert.match(result.prompt, /Output the complete receipt.*final message/);
  assert.doesNotMatch(result.prompt, /Reply with three sentences only/);
  assert.doesNotMatch(result.prompt, /docs\/engineering\/review\/审计-A-01\.md/);
});

test('CLI: success writes stdout and exits 0', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const result = run(['dispatch', `--task=${taskPath}`, '--executor=mimo'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /- Executor: mimo/);
  assert.match(result.stdout, /## 5\. Closing/);
});

test('CLI: missing --task exits 2 with usage', () => {
  const result = run(['dispatch']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Missing --task/);
  assert.match(result.stderr, /flow dispatch/);
});

test('CLI: missing task package prints the message, path and fix once each', () => {
  const missing = join(tmpdir(), 'no-such-task-pf-en-01.json');
  const result = run(['dispatch', `--task=${missing}`]);

  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.split('task package not found.').length - 1, 1, result.stderr);
  assert.ok(result.stderr.includes(`Path: ${missing}`), result.stderr);
  assert.equal(result.stderr.split('Fix:').length - 1, 1, result.stderr);
  assert.match(result.stderr, /Fix: Point --task at an existing task package JSON; check the path spelling\./);
});

test('CLI: --force without --out exits 2 and writes no file', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const result = run(['dispatch', `--task=${taskPath}`, '--force'], dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--force requires --out/);
});

test('dispatch rejects a malformed dispatch_contract before writing a prompt', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir, { ...TASK, dispatch_contract: [] });
  const outPath = join(dir, 'prompt.md');
  const result = run(['dispatch', `--task=${taskPath}`, `--out=${outPath}`], dir);

  assert.match(result.stderr, /dispatch_contract.*object/);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.equal(existsSync(outPath), false);
});

/** Extract the real level-2 `## Experience` section from a task book or a dispatch prompt. */
function experienceSection(text: string): string {
  const match = /^## Experience[ \t]*$/m.exec(text);
  assert.ok(match, 'output must contain the level-2 Experience heading');
  const start = match.index;
  const rest = text.slice(start + match[0].length);
  const next = /^## /m.exec(rest);
  return text.slice(start, next === null ? text.length : start + match[0].length + next.index);
}

test('PF-EXP-01 C2: dispatch embeds the same Experience section as brief, byte for byte, and repeats identically', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir, {
    ...TASK,
    experience: {
      note: '三源检索完成，命中 L-001。',
      candidates: [{ id: 'L-001', rule: '共享纯函数', why: '跨入口一致', evidence: 'DESIGN' }],
    },
  });
  const brief = run(['brief', `--task=${taskPath}`], dir);
  const dispatch = run(['dispatch', `--task=${taskPath}`, '--executor=codex'], dir);
  assert.equal(brief.status, 0, brief.stderr);
  assert.equal(dispatch.status, 0, dispatch.stderr);

  const a = experienceSection(brief.stdout);
  assert.equal(experienceSection(dispatch.stdout), a);
  assert.equal(experienceSection(run(['brief', `--task=${taskPath}`], dir).stdout), a);
  assert.equal(experienceSection(run(['dispatch', `--task=${taskPath}`, '--executor=codex'], dir).stdout), a);
  assert.match(a, /^### Search record$/m);
  assert.match(a, /^### L-001$/m);
});

test('PF-EXP-01 C1: a malformed experience is a DispatchInputError and never writes --out', () => {
  const cases: Array<[unknown, RegExp]> = [
    [null, /experience must be an object/],
    [[], /experience must be an object/],
    [{ candidates: 'x' }, /experience\.candidates must be an array/],
    [{ candidates: [{ id: 7 }] }, /experience\.candidates\[0\]\.id must be a string/],
    [{ candidates: [{}, {}, {}, {}] }, /experience\.candidates.*at most 3/],
  ];
  for (const [experience, field] of cases) {
    const dir = tempDir();
    const taskPath = writeTask(dir, { ...TASK, experience });
    const outPath = join(dir, 'prompt.md');
    assert.throws(
      () => buildDispatchPrompt({ taskPath, outPath, force: false, cwd: dir }),
      (error: unknown) => error instanceof DispatchInputError && field.test(error.message),
      JSON.stringify(experience),
    );
    assert.equal(existsSync(outPath), false, 'a failed dispatch must not write --out');
  }
});

// ---------------------------------------------------------------------------
// PF-AUTHOR-01A: the same authoring check runs before the prompt or --out.
// ---------------------------------------------------------------------------

function authoringTask(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ...TASK,
    plan_version: 1,
    authoring: {
      seat: 'Astra',
      output_ref: 'session-01/D-01/v1',
      content_sha256: 'a'.repeat(64),
      ...overrides,
    },
  };
}

test('PF-AUTHOR-01A C2: dispatch accepts a valid authoring declaration and never renders it', () => {
  const dir = tempDir();
  const task = authoringTask();
  const placeholder = '0'.repeat(64);
  const draft = JSON.stringify(task);
  const book = `---\ntitle: Auth\nplan_version: 1\nauthoring:\n  seat: Astra\n  output_ref: session-01/D-01/v1\n  content_sha256: ${placeholder}\n---\n\n# Auth\n`;
  const digest = canonicalAuthoringTaskBookDigest(draft, book);
  (task.authoring as Record<string, unknown>).content_sha256 = digest;
  const taskPath = writeTask(dir, task);
  writeFileSync(join(dir, '任务书-D-01.md'), book.replace(placeholder, digest), 'utf8');
  const result = buildDispatchPrompt({ taskPath, force: false, cwd: dir });
  assert.doesNotMatch(result.prompt, /authoring/i, '01A must not render the declaration');
  assert.doesNotMatch(result.warnings.join('\n'), /authoring/i);
});

test('PF-AUTHOR-01A C2/C3: a bad authoring declaration is a DispatchInputError and writes no --out', () => {
  const cases: Array<[Record<string, unknown>, RegExp]> = [
    [{ seat: 'nobody', waiver: undefined }, /authoring\.seat/],
    [{ output_ref: 'session-01/D-01/v2' }, /authoring\.output_ref/],
    [{ content_sha256: 'a'.repeat(63) }, /authoring\.content_sha256/],
  ];
  for (const [overrides, pattern] of cases) {
    const dir = tempDir();
    const taskPath = writeTask(dir, authoringTask(overrides));
    const outPath = join(dir, 'prompt.md');
    assert.throws(
      () => buildDispatchPrompt({ taskPath, outPath, force: false, cwd: dir }),
      (error: unknown) => {
        assert.ok(error instanceof DispatchInputError, `expected DispatchInputError, got ${String(error)}`);
        assert.match(error.message, /D-01/);
        assert.match(error.message, pattern);
        return true;
      },
      JSON.stringify(overrides),
    );
    assert.equal(existsSync(outPath), false, 'a failed dispatch must not create --out');
  }
});

test('PF-AUTHOR-01A C2: a failed dispatch leaves an existing --out byte-identical even with --force', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir, authoringTask({ output_ref: 'session-01/D-01/v9' }));
  const outPath = join(dir, 'prompt.md');
  writeFileSync(outPath, 'sentinel prompt\n', 'utf8');
  assert.throws(() => buildDispatchPrompt({ taskPath, outPath, force: true, cwd: dir }), DispatchInputError);
  assert.equal(readFileSync(outPath, 'utf8'), 'sentinel prompt\n');
});

test('PF-AUTHOR-01A C2: CLI exit 2 names the task and field with no stack trace', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir, authoringTask({ seat: 'nobody', waiver: undefined }));
  const result = run(['dispatch', `--task=${taskPath}`], dir);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /D-01/);
  assert.match(result.stderr, /authoring\.seat/);
  assert.doesNotMatch(result.stderr, /^\s+at\s+/m);
});

test('PF-AUTHOR-01A C2: a legacy package without authoring keeps the old prompt behavior', () => {
  const dir = tempDir();
  const taskPath = writeTask(dir);
  const result = buildDispatchPrompt({ taskPath, force: false, cwd: dir });
  assert.doesNotMatch(result.prompt, /authoring/i);
  assert.doesNotMatch(result.warnings.join('\n'), /authoring/i);
});
