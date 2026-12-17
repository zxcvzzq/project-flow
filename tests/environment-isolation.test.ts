import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import type { Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENVIRONMENT_ISOLATION_RELATIVE,
  EnvironmentIsolationError,
  createDatabaseTestDouble,
  createTaskClock,
  parseEnvironmentIsolation,
  preflightEnvironmentIsolation,
  validateEnvironmentIsolation,
} from '../src/core/environment.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function tempBase(prefix = 'flow-env-iso-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function writeIsolation(root: string, declaration: unknown): void {
  const path = join(root, ENVIRONMENT_ISOLATION_RELATIVE);
  mkdirSync(join(root, 'docs', 'engineering'), { recursive: true });
  writeFileSync(path, `${JSON.stringify(declaration, null, 2)}\n`, 'utf8');
}

function makeKit(base: string): string {
  const dir = join(base, 'kit');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '版本说明.md'), '# Kit version notes\n\n## V4.6 test kit\n\nBody.\n', 'utf8');
  return dir;
}

function makeProject(base: string): string {
  const root = join(base, 'project');
  mkdirSync(root, { recursive: true });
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
    'utf8',
  );
  return root;
}

function runDoctor(root: string, env: Record<string, string> = {}): RunResult {
  const result = spawnSync(process.execPath, [CLI, 'doctor', '--dir', root, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      ...process.env,
      FLOW_HOME: join(root, '.flow-home-unused'),
      ...env,
    },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function roleDeclaration(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    role: 'builder',
    taskId: 'task-a',
    workspace: 'workspaces/a',
    port: 0,
    databaseKey: 'db-task-a-builder-1',
    writableDependencyDir: '.cache/deps',
    env: [{ name: 'PF_ISO_TOKEN', required: true }],
    test: {
      offline: true,
      clock: { mode: 'injected', at: '2026-12-15T00:00:00.000Z' },
    },
    ...overrides,
  };
}

function declaration(roles: unknown[], extra: Record<string, unknown> = {}): unknown {
  return { version: 1, roles, ...extra };
}

function listen(port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(server));
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error === undefined ? resolve() : reject(error)));
  });
}

function ephemeralPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen({ port: 0, host: '127.0.0.1', exclusive: true }, () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        server.close();
        reject(new Error('expected a TCP port'));
        return;
      }
      const port = address.port;
      server.close((error) => (error === undefined ? resolve(port) : reject(error)));
    });
  });
}

test('C1: two tasks in independent temp roots, dynamic ports, DB doubles and injected clocks do not cross-talk', async () => {
  const base = tempBase();
  const leaseDir = join(base, 'leases');
  mkdirSync(leaseDir, { recursive: true });
  const unrelatedDir = join(leaseDir, 'unrelated-owner');
  mkdirSync(unrelatedDir, { recursive: true });
  writeFileSync(join(unrelatedDir, 'keep.txt'), 'do not delete', 'utf8');

  const secretA = 'synthetic-secret-a-9c1f';
  const secretB = 'synthetic-secret-b-7d2e';
  const runtimeEnv = { PF_ISO_TOKEN_A: secretA, PF_ISO_TOKEN_B: secretB, PATH: process.env.PATH };
  const raw = declaration([
    roleDeclaration({
      role: 'builder',
      taskId: 'task-a',
      workspace: join(base, 'task-a'),
      databaseKey: 'db-task-a-builder-1',
      env: [{ name: 'PF_ISO_TOKEN_A', required: true }],
      test: { offline: true, clock: { mode: 'injected', at: '2026-12-15T00:00:00.000Z' } },
    }),
    roleDeclaration({
      role: 'auditor',
      taskId: 'task-b',
      workspace: join(base, 'task-b'),
      databaseKey: 'db-task-b-auditor-1',
      env: [{ name: 'PF_ISO_TOKEN_B', required: true }],
      test: { offline: true, clock: { mode: 'injected', at: '2026-12-16T00:00:00.000Z' } },
    }),
  ]);
  const parsed = parseEnvironmentIsolation(raw);
  const result = await preflightEnvironmentIsolation(parsed, {
    baseDir: base,
    env: runtimeEnv,
    observedTarget: { root: base, head: null },
    leaseDir,
  });

  assert.equal(result.report.ok, true, JSON.stringify(result.report.issues));
  assert.ok(result.lease, 'accepted preflight must return an owned lease');
  const reportJson = JSON.stringify(result.report);
  assert.ok(!reportJson.includes(secretA), 'report must never print a runtime secret value');
  assert.ok(!reportJson.includes(secretB), 'report must never print a runtime secret value');

  const plans = result.report.roles;
  assert.equal(plans.length, 2);
  const [planA, planB] = plans;
  assert.ok(planA && planB);
  assert.notEqual(planA.workspace, planB.workspace);
  assert.notEqual(planA.writableDependencyDir, planB.writableDependencyDir);
  assert.notEqual(planA.databaseKey, planB.databaseKey);
  assert.equal(typeof planA.port, 'number');
  assert.equal(typeof planB.port, 'number');
  if (typeof planA.port !== 'number' || typeof planB.port !== 'number') {
    assert.fail('dynamic ports must be resolved to numbers before startup');
  }
  const portA = planA.port;
  const portB = planB.port;
  assert.notEqual(portA, portB);
  assert.ok(portA > 0 && portB > 0);
  assert.deepEqual(
    planA.env.map((item) => [item.name, item.source, item.required, item.present]),
    [['PF_ISO_TOKEN_A', 'runtime', true, true]],
  );
  assert.deepEqual(
    planB.env.map((item) => [item.name, item.source, item.required, item.present]),
    [['PF_ISO_TOKEN_B', 'runtime', true, true]],
  );

  const leaseKeys = result.lease.keys;
  assert.equal(leaseKeys.length, 8);
  for (const key of leaseKeys) assert.equal(existsSync(join(leaseDir, key)), true, `lease ${key} must exist`);

  const servers: Server[] = [];
  try {
    mkdirSync(planA.workspace, { recursive: true });
    mkdirSync(planB.workspace, { recursive: true });
    mkdirSync(planA.writableDependencyDir, { recursive: true });
    mkdirSync(planB.writableDependencyDir, { recursive: true });

    const serverA = await listen(portA);
    const serverB = await listen(portB);
    servers.push(serverA, serverB);
    assert.equal(serverA.listening, true);
    assert.equal(serverB.listening, true);

    writeFileSync(join(planA.workspace, 'sentinel-a.txt'), 'sentinel-a', 'utf8');
    writeFileSync(join(planB.workspace, 'sentinel-b.txt'), 'sentinel-b', 'utf8');
    assert.equal(readFileSync(join(planA.workspace, 'sentinel-a.txt'), 'utf8'), 'sentinel-a');
    assert.equal(readFileSync(join(planB.workspace, 'sentinel-b.txt'), 'utf8'), 'sentinel-b');
    assert.deepEqual(readdirSync(planA.workspace).sort(), ['.cache', 'sentinel-a.txt']);
    assert.deepEqual(readdirSync(planB.workspace).sort(), ['.cache', 'sentinel-b.txt']);

    const dbA = createDatabaseTestDouble(planA.databaseKey);
    const dbB = createDatabaseTestDouble(planB.databaseKey);
    dbA.set('same-key', 'value-a');
    dbB.set('same-key', 'value-b');
    assert.equal(dbA.get('same-key'), 'value-a');
    assert.equal(dbB.get('same-key'), 'value-b');
    assert.equal(dbA.size(), 1);
    assert.equal(dbB.size(), 1);
    assert.equal(dbA.delete('same-key'), true);
    assert.equal(dbA.size(), 0);
    assert.equal(dbB.get('same-key'), 'value-b');

    const clockA = createTaskClock(planA.clock);
    const clockB = createTaskClock(planB.clock);
    assert.equal(clockA.now().toISOString(), '2026-12-15T00:00:00.000Z');
    assert.equal(clockB.now().toISOString(), '2026-12-16T00:00:00.000Z');
    assert.notEqual(clockA.now().toISOString(), clockB.now().toISOString());

    for (const server of servers.splice(0)) await closeServer(server);
    result.lease.release();
    for (const key of leaseKeys) assert.equal(existsSync(join(leaseDir, key)), false, `lease ${key} must be released`);
    assert.equal(existsSync(unrelatedDir), true, 'release must not delete another owner resource');
    assert.equal(readFileSync(join(unrelatedDir, 'keep.txt'), 'utf8'), 'do not delete');
    result.lease.release();

    const again = await preflightEnvironmentIsolation(parsed, {
      baseDir: base,
      env: runtimeEnv,
      observedTarget: { root: base, head: null },
      leaseDir,
    });
    assert.equal(again.report.ok, true, 'released resources must be reacquirable');
    assert.ok(again.lease);
    again.lease.release();
  } finally {
    for (const server of servers) {
      if (server.listening) await closeServer(server);
    }
  }
});

test('C2: reused declared port is rejected before startup and writes nothing', async () => {
  const base = tempBase();
  const leaseDir = join(base, 'leases-not-created');
  const raw = declaration([
    roleDeclaration({ role: 'builder', taskId: 'task-a', port: 41888 }),
    roleDeclaration({
      role: 'auditor',
      taskId: 'task-b',
      workspace: join(base, 'workspaces-b'),
      databaseKey: 'db-task-b-auditor-1',
      port: 41888,
    }),
  ]);
  const result = await preflightEnvironmentIsolation(parseEnvironmentIsolation(raw), {
    baseDir: base,
    env: { PF_ISO_TOKEN: 'synthetic-secret' },
    observedTarget: { root: base, head: null },
    leaseDir,
  });
  assert.equal(result.report.ok, false);
  assert.ok(result.report.issues.some((issue) => issue.code === 'duplicate-port'));
  assert.equal(result.lease, undefined);
  assert.equal(existsSync(leaseDir), false, 'rejected preflight must not create the lease directory');
  assert.equal(existsSync(join(base, 'workspaces', 'a')), false, 'rejected preflight must not start the task');
});

test('C2: a port bound by another owner is rejected without terminating it', async () => {
  const base = tempBase();
  const occupiedPort = await ephemeralPort();
  const holder = await listen(occupiedPort);
  try {
    const raw = declaration([roleDeclaration({ port: occupiedPort })]);
    const result = await preflightEnvironmentIsolation(parseEnvironmentIsolation(raw), {
      baseDir: base,
      env: { PF_ISO_TOKEN: 'synthetic-secret' },
      observedTarget: { root: base, head: null },
      leaseDir: join(base, 'leases'),
    });
    assert.equal(result.report.ok, false);
    assert.ok(result.report.issues.some((issue) => issue.code === 'port-in-use'));
    assert.equal(result.lease, undefined);
    assert.equal(holder.listening, true, 'preflight must not terminate the process holding the port');
  } finally {
    await closeServer(holder);
  }
});

test('C2: a port leased by an active task cannot be reused by a second task', async () => {
  const base = tempBase();
  const leaseDir = join(base, 'leases');
  const first = await preflightEnvironmentIsolation(
    parseEnvironmentIsolation(declaration([roleDeclaration({ port: 0 })])),
    {
      baseDir: base,
      env: { PF_ISO_TOKEN: 'synthetic-secret' },
      observedTarget: { root: base, head: null },
      leaseDir,
    },
  );
  assert.equal(first.report.ok, true, JSON.stringify(first.report.issues));
  assert.ok(first.lease);
  const port = first.report.roles[0]?.port;
  assert.equal(typeof port, 'number');
  try {
    const second = await preflightEnvironmentIsolation(
      parseEnvironmentIsolation(
        declaration([
          roleDeclaration({
            role: 'auditor',
            taskId: 'task-b',
            workspace: join(base, 'task-b'),
            databaseKey: 'db-task-b-auditor-1',
            port,
          }),
        ]),
      ),
      {
        baseDir: base,
        env: { PF_ISO_TOKEN: 'synthetic-secret' },
        observedTarget: { root: base, head: null },
        leaseDir,
      },
    );
    assert.equal(second.report.ok, false);
    assert.ok(second.report.issues.some((issue) => issue.code === 'lease-conflict'));
    assert.equal(second.lease, undefined);
  } finally {
    first.lease.release();
  }
});

test('C2: the same database key is rejected before startup', async () => {
  const base = tempBase();
  const leaseDir = join(base, 'leases');
  const raw = declaration([
    roleDeclaration({ role: 'builder', taskId: 'task-a', workspace: join(base, 'task-a'), databaseKey: 'shared-db' }),
    roleDeclaration({ role: 'auditor', taskId: 'task-b', workspace: join(base, 'task-b'), databaseKey: 'shared-db' }),
  ]);
  const result = await preflightEnvironmentIsolation(parseEnvironmentIsolation(raw), {
    baseDir: base,
    env: { PF_ISO_TOKEN: 'synthetic-secret' },
    observedTarget: { root: base, head: null },
    leaseDir,
  });
  assert.equal(result.report.ok, false);
  assert.ok(result.report.issues.some((issue) => issue.code === 'duplicate-database-key'));
  assert.equal(result.lease, undefined);
  assert.equal(existsSync(leaseDir), false);
});

test('C2: a shared or outside-workspace writable dependency directory is rejected before startup', async () => {
  const base = tempBase();
  const shared = join(base, 'shared-cache');
  mkdirSync(shared, { recursive: true });
  const wsA = join(base, 'task-a');
  const wsB = join(base, 'task-b');
  mkdirSync(wsA, { recursive: true });
  mkdirSync(wsB, { recursive: true });
  symlinkSync(shared, join(wsA, '.cache'));
  symlinkSync(shared, join(wsB, '.cache'));
  const raw = declaration([
    roleDeclaration({
      role: 'builder',
      taskId: 'task-a',
      workspace: wsA,
      writableDependencyDir: '.cache',
      databaseKey: 'db-a',
    }),
    roleDeclaration({
      role: 'auditor',
      taskId: 'task-b',
      workspace: wsB,
      writableDependencyDir: '.cache',
      databaseKey: 'db-b',
    }),
  ]);
  const report = validateEnvironmentIsolation(parseEnvironmentIsolation(raw), {
    baseDir: base,
    env: { PF_ISO_TOKEN: 'synthetic-secret' },
    observedTarget: { root: base, head: null },
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(
      (issue) => issue.code === 'duplicate-dependency-dir' || issue.code === 'dependency-outside-workspace',
    ),
    JSON.stringify(report.issues),
  );

  const outside = declaration([
    roleDeclaration({
      role: 'builder',
      taskId: 'task-a',
      workspace: join(base, 'task-c'),
      writableDependencyDir: shared,
      databaseKey: 'db-c',
    }),
  ]);
  const outsideReport = validateEnvironmentIsolation(parseEnvironmentIsolation(outside), {
    baseDir: base,
    env: { PF_ISO_TOKEN: 'synthetic-secret' },
    observedTarget: { root: base, head: null },
  });
  assert.equal(outsideReport.ok, false);
  assert.ok(outsideReport.issues.some((issue) => issue.code === 'dependency-outside-workspace'));
});

test('C2: a missing required variable is rejected and only source/presence is reported', async () => {
  const base = tempBase();
  const secretPresent = 'synthetic-present-secret-1a2b';
  const raw = declaration([
    roleDeclaration({
      env: [
        { name: 'PF_ISO_MISSING', required: true },
        { name: 'PF_ISO_PRESENT', required: true },
        { name: 'PF_ISO_OPTIONAL', required: false },
      ],
    }),
  ]);
  const report = validateEnvironmentIsolation(parseEnvironmentIsolation(raw), {
    baseDir: base,
    env: { PF_ISO_PRESENT: secretPresent, PATH: process.env.PATH },
    observedTarget: { root: base, head: null },
  });
  assert.equal(report.ok, false);
  assert.ok(report.issues.some((issue) => issue.code === 'env-missing' && issue.message.includes('PF_ISO_MISSING')));
  const facts = report.roles[0]?.env ?? [];
  assert.deepEqual(
    facts.map((fact) => [fact.name, fact.required, fact.source, fact.present]),
    [
      ['PF_ISO_MISSING', true, 'runtime', false],
      ['PF_ISO_PRESENT', true, 'runtime', true],
      ['PF_ISO_OPTIONAL', false, 'runtime', false],
    ],
  );
  const serialized = JSON.stringify(report);
  assert.ok(!serialized.includes(secretPresent), 'report must never contain a runtime variable value');
});

test('C2: target root drift, head drift and unverifiable head are rejected before startup', async () => {
  const base = tempBase();
  const env = { PF_ISO_TOKEN: 'synthetic-secret' };
  const expectedRoot = join(base, 'project-a');
  const observedRoot = join(base, 'project-b');
  const expectedHead = '1a682b60a2e49841a7cb8d91f397b1dea0b154f6';
  const otherHead = '2044ebb2dbe32ea795687593fa8401b21822dd5a';
  const raw = declaration([roleDeclaration({ workspace: join(base, 'task-a') })], {
    target: { root: expectedRoot, head: expectedHead },
  });
  const driftedRoot = validateEnvironmentIsolation(parseEnvironmentIsolation(raw), {
    baseDir: base,
    env,
    observedTarget: { root: observedRoot, head: expectedHead },
  });
  assert.equal(driftedRoot.ok, false);
  assert.ok(driftedRoot.issues.some((issue) => issue.code === 'target-drift'));

  const driftedHead = validateEnvironmentIsolation(parseEnvironmentIsolation(raw), {
    baseDir: base,
    env,
    observedTarget: { root: expectedRoot, head: otherHead },
  });
  assert.equal(driftedHead.ok, false);
  assert.ok(driftedHead.issues.some((issue) => issue.code === 'target-head-drift'));

  const unknownHead = validateEnvironmentIsolation(parseEnvironmentIsolation(raw), {
    baseDir: base,
    env,
    observedTarget: { root: expectedRoot, head: null },
  });
  assert.equal(unknownHead.ok, false);
  assert.ok(unknownHead.issues.some((issue) => issue.code === 'target-head-unverified'));
});

test('invalid isolation declarations fail closed with a hint', () => {
  const cases: Array<[string, unknown]> = [
    ['unknown top-level field', { version: 1, roles: [roleDeclaration()], extra: true }],
    ['unsupported version', { version: 2, roles: [roleDeclaration()] }],
    ['empty roles', { version: 1, roles: [] }],
    ['duplicate role id', declaration([roleDeclaration(), roleDeclaration()])],
    ['missing offline strategy', declaration([roleDeclaration({ test: { clock: { mode: 'injected', at: '2026-12-15T00:00:00.000Z' } } })])],
    ['offline false', declaration([roleDeclaration({ test: { offline: false, clock: { mode: 'injected', at: '2026-12-15T00:00:00.000Z' } } })])],
    ['missing clock strategy', declaration([roleDeclaration({ test: { offline: true } })])],
    ['injected clock without at', declaration([roleDeclaration({ test: { offline: true, clock: { mode: 'injected' } } })])],
    ['invalid port', declaration([roleDeclaration({ port: 70000 })])],
    ['bad database key', declaration([roleDeclaration({ databaseKey: 'db with spaces' })])],
    ['bad env name', declaration([roleDeclaration({ env: [{ name: '9BAD', required: true }] })])],
    ['unknown role field', declaration([roleDeclaration({ unexpected: 1 })])],
    ['invalid target head', declaration([roleDeclaration()], { target: { root: '.', head: 'not-an-oid' } })],
  ];
  for (const [label, raw] of cases) {
    assert.throws(
      () => parseEnvironmentIsolation(raw),
      (error: unknown) => {
        assert.ok(error instanceof EnvironmentIsolationError, `${label}: expected EnvironmentIsolationError`);
        assert.ok(error.hint.trim().length > 0, `${label}: hint must be non-empty`);
        return true;
      },
      label,
    );
  }
});

test('doctor CLI runs environment preflight read-only and never prints a runtime secret', () => {
  const base = tempBase();
  const root = makeProject(base);
  const secret = 'synthetic-doctor-secret-5e6f';
  writeIsolation(
    root,
    declaration(
      [
        roleDeclaration({
          role: 'builder',
          taskId: 'task-a',
          workspace: 'workspaces/a',
          env: [{ name: 'PF_ISO_DOCTOR_SECRET', required: true }],
        }),
        roleDeclaration({
          role: 'auditor',
          taskId: 'task-b',
          workspace: 'workspaces/b',
          databaseKey: 'db-task-b-auditor-1',
          env: [{ name: 'PF_ISO_DOCTOR_SECRET', required: true }],
        }),
      ],
      { target: { root } },
    ),
  );
  const result = runDoctor(root, { PF_ISO_DOCTOR_SECRET: secret });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = JSON.parse(result.stdout) as {
    checks: Array<{ id: string; status: string; message: string }>;
  };
  const d9 = data.checks.find((check) => check.id === 'D9');
  assert.equal(d9?.status, 'ok');
  assert.ok(!result.stdout.includes(secret), 'doctor stdout must never contain the secret value');
  assert.ok(!result.stderr.includes(secret), 'doctor stderr must never contain the secret value');
  assert.equal(existsSync(join(root, 'workspaces')), false, 'doctor preflight is read-only');
});

test('doctor CLI rejects each unsafe declaration in D9 with exit 1 and no socket/path side effects', () => {
  const secret = 'synthetic-doctor-secret-8a9b';
  const cases: Array<{ label: string; build: (root: string) => unknown; env?: Record<string, string> }> = [
    {
      label: 'duplicate port',
      build: (root) =>
        declaration(
          [
            roleDeclaration({ workspace: join(root, 'ws-a'), port: 41999 }),
            roleDeclaration({
              role: 'auditor',
              taskId: 'task-b',
              workspace: join(root, 'ws-b'),
              databaseKey: 'db-b',
              port: 41999,
            }),
          ],
          { target: { root } },
        ),
    },
    {
      label: 'shared database key',
      build: (root) =>
        declaration(
          [
            roleDeclaration({ workspace: join(root, 'ws-a'), databaseKey: 'same-db' }),
            roleDeclaration({
              role: 'auditor',
              taskId: 'task-b',
              workspace: join(root, 'ws-b'),
              databaseKey: 'same-db',
            }),
          ],
          { target: { root } },
        ),
    },
    {
      label: 'shared dependency directory',
      build: (root) =>
        declaration(
          [
            roleDeclaration({ workspace: join(root, 'ws-a'), writableDependencyDir: join(root, 'shared') }),
            roleDeclaration({
              role: 'auditor',
              taskId: 'task-b',
              workspace: join(root, 'ws-b'),
              databaseKey: 'db-b',
              writableDependencyDir: join(root, 'shared'),
            }),
          ],
          { target: { root } },
        ),
    },
    {
      label: 'missing variable',
      build: (root) =>
        declaration(
          [
            roleDeclaration({
              workspace: join(root, 'ws-a'),
              env: [{ name: 'PF_ISO_MISSING_DOCTOR', required: true }],
            }),
          ],
          { target: { root } },
        ),
      env: { PF_ISO_DOCTOR_SECRET: secret },
    },
    {
      label: 'target drift',
      build: (root) =>
        declaration([roleDeclaration({ workspace: join(root, 'ws-a') })], {
          target: { root: join(root, 'some-other-target') },
        }),
    },
    {
      label: 'offline strategy disabled',
      build: (root) =>
        declaration(
          [
            roleDeclaration({
              workspace: join(root, 'ws-a'),
              test: { offline: false, clock: { mode: 'injected', at: '2026-12-15T00:00:00.000Z' } },
            }),
          ],
          { target: { root } },
        ),
    },
  ];
  for (const item of cases) {
    const root = makeProject(tempBase());
    writeIsolation(root, item.build(root));
    const result = runDoctor(root, {
      PF_ISO_TOKEN: 'synthetic-secret',
      ...(item.env ?? {}),
    });
    assert.equal(result.status, 1, `${item.label}: ${result.stdout}${result.stderr}`);
    const data = JSON.parse(result.stdout) as {
      checks: Array<{ id: string; status: string; message: string }>;
    };
    const d9 = data.checks.find((check) => check.id === 'D9');
    assert.equal(d9?.status, 'fail', `${item.label}: D9 must fail`);
    assert.ok((d9?.message.length ?? 0) > 0);
    assert.ok(!result.stdout.includes(secret), `${item.label}: stdout leaked the secret`);
    assert.ok(!result.stderr.includes(secret), `${item.label}: stderr leaked the secret`);
    assert.equal(existsSync(join(root, 'ws-a')), false, `${item.label}: doctor must not create workspaces`);
  }
});

test('doctor CLI reports malformed isolation JSON as D9 fail without a stack trace', () => {
  const root = makeProject(tempBase());
  mkdirSync(join(root, 'docs', 'engineering'), { recursive: true });
  writeFileSync(join(root, ENVIRONMENT_ISOLATION_RELATIVE), '{ not json', 'utf8');
  const result = runDoctor(root);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.ok(!/\n\s+at\s+/.test(result.stdout), 'no stack trace in stdout');
  assert.equal(result.stderr.trim(), '', 'doctor JSON mode must not print a stack trace');
  const data = JSON.parse(result.stdout) as {
    checks: Array<{ id: string; status: string; message: string }>;
  };
  const d9 = data.checks.find((check) => check.id === 'D9');
  assert.equal(d9?.status, 'fail');
  assert.match(d9?.message ?? '', /JSON|read/i);
  assert.deepEqual(
    data.checks.map((check) => check.id),
    ['D1', 'D2', 'D3', 'D4', 'D5', 'D8', 'D9'],
  );
});

test('separately registered directory claims reject active ancestry overlaps without taking leases', async (t) => {
  const cases = [
    ['equal', 'task-a', 'task-a', true],
    ['parent first', 'task-a', 'task-a/.cache/deps/nested', true],
    ['child first', 'task-a/.cache/deps/nested', 'task-a', true],
    ['siblings', 'task-a', 'task-b', false],
    ['shared spelling prefix only', 'task-a', 'task-ab', false],
  ] as const;
  for (const [label, aPath, bPath, overlaps] of cases) await t.test(label, async () => {
    const base = tempBase();
    const leaseDir = join(base, 'leases');
    const options = { baseDir: base, leaseDir, env: {} };
    const input = (who: string, workspace: string) => parseEnvironmentIsolation(declaration([
      roleDeclaration({ taskId: who, workspace, databaseKey: `db-${who}`, env: [] }),
    ]));
    if (overlaps) {
      const joint = validateEnvironmentIsolation({
        version: 1, roles: [...input('one', aPath).roles, ...input('two', bPath).roles].map(
          (role, index) => index === 0 ? role : { ...role, role: 'auditor' as const },
        ),
      }, options);
      assert.equal(joint.ok, false);
      assert.ok(joint.issues.some((issue) => issue.code === 'workspace-overlap'), JSON.stringify(joint.issues));
    }
    const first = await preflightEnvironmentIsolation(input('one', aPath), options);
    assert.ok(first.lease, JSON.stringify(first.report.issues));
    const original = readdirSync(leaseDir).sort();
    const sentinel = join(base, aPath, 'sentinel.txt');
    mkdirSync(join(base, aPath), { recursive: true });
    writeFileSync(sentinel, 'first owner');
    try {
      const second = await preflightEnvironmentIsolation(input('two', bPath), options);
      try {
        assert.equal(second.report.ok, !overlaps, JSON.stringify(second.report.issues));
        if (overlaps) {
          assert.equal(second.lease, undefined);
          assert.ok(second.report.issues.some((issue) => issue.code === 'lease-conflict'));
          assert.deepEqual(readdirSync(leaseDir).sort(), original);
        } else {
          assert.ok(second.lease);
          first.lease.release();
          assert.deepEqual(readdirSync(leaseDir).sort(), [...second.lease.keys].sort());
        }
        assert.equal(readFileSync(sentinel, 'utf8'), 'first owner');
      } finally { second.lease?.release(); }
    } finally { first.lease.release(); }
    const retry = await preflightEnvironmentIsolation(input('two', bPath), options);
    assert.ok(retry.lease, JSON.stringify(retry.report.issues));
    retry.lease.release();
  });
});

test('calendar dates are checked without UTC normalization, including doctor D9', () => {
  for (const invalid of ['2031-02-29T03:04:05.000Z', '2032-04-31T03:04:05.000Z', '2032-04-30T24:00:00.000Z']) {
    assert.throws(() => createTaskClock({ mode: 'injected', at: invalid }), /valid.*timestamp/);
    const root = makeProject(tempBase());
    writeIsolation(root, declaration([roleDeclaration({ env: [], test: { offline: true, clock: { mode: 'injected', at: invalid } } })]));
    const result = runDoctor(root);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    const d9 = (JSON.parse(result.stdout) as { checks: Array<{ id: string; status: string; message: string }> }).checks.find((item) => item.id === 'D9');
    assert.equal(d9?.status, 'fail');
    assert.match(d9.message, /valid UTC ISO timestamp/);
    assert.equal(existsSync(join(root, 'workspaces')), false);
  }
  for (const [at, iso] of [
    ['2032-02-29T03:04:05.000Z', '2032-02-29T03:04:05.000Z'],
    ['2032-04-30T03:04:05Z', '2032-04-30T03:04:05.000Z'],
    ['2000-02-29T03:04:05.123456Z', '2000-02-29T03:04:05.123Z'],
  ] as const) {
    const input = parseEnvironmentIsolation(declaration([roleDeclaration({ test: { offline: true, clock: { mode: 'injected', at } } })]));
    assert.equal(createTaskClock(input.roles[0]!.test.clock).now().toISOString(), iso);
  }
});
