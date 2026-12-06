import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FIXTURES = join(ROOT, 'tests/fixtures/task-package');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** Run the command in a temporary project dir: no real kit and no workspace .flow.json. */
function project(): string {
  return mkdtempSync(join(tmpdir(), 'flow-task-package-'));
}

function warningLines(text: string): string[] {
  return text.split('\n').filter((line) => line.startsWith('Warning: '));
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function taskPath(fixture: string): string {
  return join(FIXTURES, fixture, 'task.json');
}

function receiptPath(fixture: string): string {
  return join(FIXTURES, fixture, 'receipt.md');
}

function briefArgs(fixture: string): string[] {
  return ['brief', `--task=${taskPath(fixture)}`];
}

function checkArgs(fixture: string, extra: string[] = []): string[] {
  return [
    'check-return',
    `--task=${taskPath(fixture)}`,
    `--receipt=${receiptPath(fixture)}`,
    ...extra,
  ];
}

test('F1 one flat task.json: brief and check-return both succeed and every field takes effect', () => {
  const cwd = project();

  const brief = run(briefArgs('flat'), cwd);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /^reviewer: 主会话$/m);
  assert.match(brief.stdout, /^verified_against: db175f1$/m);
  assert.match(brief.stdout, /^risk: L2$/m);
  assert.match(brief.stdout, /- Review level: L2/);
  assert.match(brief.stdout, /- Read-only: no/);
  assert.match(brief.stdout, /- Allowed paths: src\/\*\*, tests\/\*\*/);
  assert.match(brief.stdout, /- Forbidden paths: package\.json/);
  assert.doesNotMatch(brief.stdout, /Allowed paths: TODO|Reviewer: TBD/);
  assert.deepEqual(
    warningLines(brief.stderr).filter((line) => /migrat/i.test(line)),
    [],
  );
  assert.equal(stackLines(brief.stderr).length, 0);

  const checked = run(checkArgs('flat'), cwd);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /errors=0/);
  assert.match(checked.stderr, /limited scope/);
  assert.doesNotMatch(checked.stderr, /migrat/i);
});

test('F2 legacy nested task.json: both commands work and stderr carries migration warnings', () => {
  const cwd = project();

  const brief = run(briefArgs('legacy'), cwd);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /^reviewer: 主会话$/m);
  assert.match(brief.stdout, /- Review level: L2/);
  assert.match(brief.stdout, /- Read-only: no/);
  assert.match(brief.stdout, /- Allowed paths: src\/\*\*/);
  assert.match(brief.stderr, /migrat/i);
  assert.match(brief.stderr, /access\.allowed_paths/);
  assert.doesNotMatch(brief.stdout, /^Warning: /m);
  assert.equal(stackLines(brief.stderr).length, 0);

  const checked = run(checkArgs('legacy'), cwd);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /errors=0/);
  assert.match(checked.stderr, /migrat/i);
  assert.doesNotMatch(checked.stdout, /^Warning: /m);
  // 5 migration warnings plus 1 limited-scope warning for a missing --base; the latter is not a migration.
  assert.equal(warningLines(checked.stderr).filter((line) => /migrat/i.test(line)).length, 5);
  assert.equal(warningLines(checked.stderr).filter((line) => line.includes('limited scope')).length, 1);
});

test('F3 top-level vs nested conflicts: top level wins and stderr reports the conflict', () => {
  const cwd = project();

  const brief = run(briefArgs('conflict'), cwd);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /- Allowed paths: src\/core\/\*\*/);
  assert.match(brief.stdout, /- Forbidden paths: package\.json/);
  assert.match(brief.stdout, /- Read-only: no/);
  assert.match(brief.stdout, /^reviewer: 主会话$/m);
  assert.match(brief.stdout, /- Review level: L2/);
  assert.doesNotMatch(brief.stdout, /legacy\/\*\*/);
  assert.match(brief.stderr, /conflict/i);
  assert.match(brief.stderr, /top-level wins/i);

  const checked = run(checkArgs('conflict'), cwd);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /errors=0/);
  assert.match(checked.stderr, /conflict/i);
  // 5 conflict warnings plus limited scope, missing experience record, missing doc_impact and
  // the non-blocking EXP-01 closure warning (the fixture receipt's 本次发现 is an old bare "无").
  const warningLinesAfterCheck = warningLines(checked.stderr);
  assert.equal(warningLinesAfterCheck.filter((line) => line.includes('top-level wins')).length, 5);
  assert.equal(warningLinesAfterCheck.filter((line) => line.includes('limited scope')).length, 1);
  assert.equal(warningLinesAfterCheck.length, 9);
  const experienceWarning = warningLinesAfterCheck[6] ?? '';
  assert.match(experienceWarning, /no experience record/);
  assert.match(experienceWarning, /candidates\/rejected\/added\/note/);
  assert.match(experienceWarning, /experience search/);
  const docImpactWarning = warningLinesAfterCheck[7] ?? '';
  assert.match(docImpactWarning, /no doc_impact/);
  assert.match(docImpactWarning, /DOC-01/);
  const closureWarning = warningLinesAfterCheck[8] ?? '';
  assert.match(closureWarning, /EXP-01/);
  assert.match(closureWarning, /本次发现/);
  assert.match(checked.stderr, /limited scope/);
});

test('F4 type errors: both commands exit 2, name the field, and print no stack', () => {
  const cwd = project();

  const brief = run(briefArgs('bad'), cwd);
  assert.equal(brief.status, 2);
  assert.equal(brief.stdout, '');
  assert.match(brief.stderr, /allowed_paths/);
  assert.match(brief.stderr, /Fix the --task file/);
  assert.equal(stackLines(brief.stderr).length, 0);

  const checked = run(
    ['check-return', `--task=${taskPath('bad')}`, `--receipt=${receiptPath('flat')}`],
    cwd,
  );
  assert.equal(checked.status, 2);
  assert.equal(checked.stdout, '');
  assert.match(checked.stderr, /allowed_paths/);
  assert.match(checked.stderr, /Fix the --task file/);
  assert.equal(stackLines(checked.stderr).length, 0);
});

test('F5 --json: migration warnings go to stderr only and stdout stays pure JSON', () => {
  const cwd = project();
  const result = run(checkArgs('legacy', ['--json']), cwd);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = JSON.parse(result.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.deepEqual(Object.keys(data).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.equal(data.summary.errors, 0);
  assert.match(result.stderr, /migrat/i);
  assert.doesNotMatch(result.stdout, /Migrate|Warning: /);
});

test('F6 help text: documents the flat top-level model and legacy nesting migration', () => {
  const result = run(['help'], ROOT);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /access/);
  assert.match(result.stdout, /review/);
});

test('F7 doc_impact in one task.json: brief rendering and check-return DOC-01 share the same parse', () => {
  const cwd = project();
  const base = JSON.parse(readFileSync(taskPath('flat'), 'utf8')) as Record<string, unknown>;
  const task = { ...base, doc_impact: { update: ['src/core/task-package.ts', 'tests/doc-01-missing.md'] } };
  const taskFile = join(cwd, 'doc-impact.task.json');
  writeFileSync(taskFile, `${JSON.stringify(task, null, 2)}\n`, 'utf8');

  const brief = run(['brief', `--task=${taskFile}`, '--role-card=tests/fixtures/brief/role-card.md'], ROOT);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /^## Document impact\n\n- Needs update: `src\/core\/task-package\.ts`\n- Needs update: `tests\/doc-01-missing\.md`$/m);
  assert.doesNotMatch(brief.stderr, /no doc_impact/);

  const missing = run(
    ['check-return', `--task=${taskFile}`, `--receipt=${receiptPath('flat')}`],
    cwd,
  );
  assert.equal(missing.status, 1, missing.stdout + missing.stderr);
  assert.match(missing.stdout, /DOC-01/);
  assert.match(missing.stdout, /tests\/doc-01-missing\.md/);

  const declared = { ...task, doc_impact: { update: ['src/core/task-package.ts'] } };
  const declaredPath = join(cwd, 'doc-impact-declared.task.json');
  writeFileSync(declaredPath, `${JSON.stringify(declared, null, 2)}\n`, 'utf8');
  const ok = run(
    ['check-return', `--task=${declaredPath}`, `--receipt=${receiptPath('flat')}`],
    cwd,
  );
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.doesNotMatch(ok.stdout, /DOC-01/);
});
