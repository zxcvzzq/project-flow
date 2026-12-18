// Benign local fixture for PF-ENV-ISO-01 evidence.
// Creates temporary projects under the OS temp directory, writes synthetic
// declarations and invokes the user CLI `doctor --json`. It never contacts a
// network/database, never runs historical commands and never prints a runtime
// environment value.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../..');
const CLI = join(ROOT, 'src', 'cli.ts');
const ISOLATION_RELATIVE = join('docs', 'engineering', 'environment-isolation.json');
const SECRET = 'synthetic-fixture-secret-7f3a-do-not-print';

function temp(prefix) {
  return mkdtempSync(join(tmpdir(), prefix));
}

function makeKit(base) {
  const dir = join(base, 'kit');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '版本说明.md'), '# Kit version notes\n\n## V4.6 fixture kit\n\nBody.\n');
  return dir;
}

function makeProject(base) {
  const root = join(base, 'project');
  for (const rel of [
    'docs/engineering/tasks',
    'docs/engineering/evidence',
    'docs/engineering/ledger',
    'docs/engineering/review',
  ]) {
    mkdirSync(join(root, rel), { recursive: true });
  }
  const kit = makeKit(base);
  writeFileSync(
    join(root, '.flow.json'),
    `${JSON.stringify(
      {
        project: 'env-iso-fixture',
        kit: { path: kit, version: 'v4.6' },
        generator: 'project-flow fixture',
        createdAt: '2026-12-15T00:00:00.000Z',
      },
      null,
      2,
    )}\n`,
  );
  return root;
}

function role(overrides = {}) {
  return {
    role: 'builder',
    taskId: 'task-a',
    workspace: 'workspaces/a',
    port: 0,
    databaseKey: 'db-task-a-builder-1',
    writableDependencyDir: '.cache/deps',
    env: [{ name: 'PF_ISO_FIXTURE_SECRET', required: true }],
    test: { offline: true, clock: { mode: 'injected', at: '2026-12-15T00:00:00.000Z' } },
    ...overrides,
  };
}

function decl(roles, extra = {}) {
  return { version: 1, roles, ...extra };
}

const cases = [
  {
    label: 'positive-two-independent-roles',
    build: (root) =>
      decl(
        [
          role({ role: 'builder', taskId: 'task-a', workspace: join(root, 'ws-a') }),
          role({
            role: 'auditor',
            taskId: 'task-b',
            workspace: join(root, 'ws-b'),
            databaseKey: 'db-task-b-auditor-1',
          }),
        ],
        { target: { root } },
      ),
    expectStatus: 0,
    expectD9: 'ok',
  },
  {
    label: 'reused-port',
    build: (root) =>
      decl(
        [
          role({ workspace: join(root, 'ws-a'), port: 41999 }),
          role({
            role: 'auditor',
            taskId: 'task-b',
            workspace: join(root, 'ws-b'),
            databaseKey: 'db-task-b-auditor-1',
            port: 41999,
          }),
        ],
        { target: { root } },
      ),
    expectStatus: 1,
    expectD9: 'fail',
  },
  {
    label: 'same-database-key',
    build: (root) =>
      decl(
        [
          role({ workspace: join(root, 'ws-a'), databaseKey: 'same-db' }),
          role({
            role: 'auditor',
            taskId: 'task-b',
            workspace: join(root, 'ws-b'),
            databaseKey: 'same-db',
          }),
        ],
        { target: { root } },
      ),
    expectStatus: 1,
    expectD9: 'fail',
  },
  {
    label: 'same-writable-dependency-dir',
    build: (root) =>
      decl(
        [
          role({ workspace: join(root, 'ws-a'), writableDependencyDir: join(root, 'shared') }),
          role({
            role: 'auditor',
            taskId: 'task-b',
            workspace: join(root, 'ws-b'),
            databaseKey: 'db-task-b-auditor-1',
            writableDependencyDir: join(root, 'shared'),
          }),
        ],
        { target: { root } },
      ),
    expectStatus: 1,
    expectD9: 'fail',
  },
  {
    label: 'missing-required-variable',
    build: (root) =>
      decl(
        [
          role({
            workspace: join(root, 'ws-a'),
            env: [
              { name: 'PF_ISO_FIXTURE_SECRET', required: true },
              { name: 'PF_ISO_MISSING_FIXTURE', required: true },
            ],
          }),
        ],
        { target: { root } },
      ),
    expectStatus: 1,
    expectD9: 'fail',
  },
  {
    label: 'target-drift',
    build: (root) =>
      decl([role({ workspace: join(root, 'ws-a') })], {
        target: { root: join(root, 'some-other-target') },
      }),
    expectStatus: 1,
    expectD9: 'fail',
  },
  {
    label: 'offline-disabled',
    build: (root) =>
      decl(
        [
          role({
            workspace: join(root, 'ws-a'),
            test: {
              offline: false,
              clock: { mode: 'injected', at: '2026-12-15T00:00:00.000Z' },
            },
          }),
        ],
        { target: { root } },
      ),
    expectStatus: 1,
    expectD9: 'fail',
  },
];

let failed = false;
for (const item of cases) {
  const root = makeProject(temp('pf-env-iso-fixture-'));
  mkdirSync(join(root, 'docs', 'engineering'), { recursive: true });
  writeFileSync(join(root, ISOLATION_RELATIVE), `${JSON.stringify(item.build(root), null, 2)}\n`);
  const childEnv = {
    ...process.env,
    FLOW_HOME: join(root, '.flow-home-unused'),
    PF_ISO_FIXTURE_SECRET: SECRET,
  };
  delete childEnv.PF_ISO_MISSING_FIXTURE;
  const result = spawnSync(process.execPath, [CLI, 'doctor', '--dir', root, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: childEnv,
  });
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    parsed = undefined;
  }
  const d9 = parsed?.checks?.find((check) => check.id === 'D9');
  const record = {
    label: item.label,
    exitCode: result.status,
    expectedExitCode: item.expectStatus,
    d9Status: d9?.status ?? null,
    expectedD9: item.expectD9,
    d9Message: d9?.message ?? null,
    secretLeaked: result.stdout.includes(SECRET) || result.stderr.includes(SECRET),
    workspaceCreated: existsSync(join(root, 'ws-a')) || existsSync(join(root, 'ws-b')),
    stderr: result.stderr.trim(),
  };
  const ok =
    record.exitCode === item.expectStatus &&
    record.d9Status === item.expectD9 &&
    !record.secretLeaked &&
    !record.workspaceCreated &&
    result.stderr.trim() === '';
  if (!ok) failed = true;
  console.log(JSON.stringify(record));
}
if (failed) process.exitCode = 1;
