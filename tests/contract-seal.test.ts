import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const TASK = 'task.json';
const PROBE = 'probes/independent.txt';
const ZERO = '0'.repeat(64);
const ASSETS = [
  { role: 'gate', path: 'gate.json' },
  { role: 'package_manifest', path: 'package.json' },
  { role: 'script', path: 'scripts/check.sh' },
  { role: 'config', path: 'settings/check.json' },
  { role: 'test', path: 'tests/check.ts' },
  { role: 'fixture', path: 'fixtures/sample.bin' },
];
const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

// Independent fixture writer. Serialize the sorted keys explicitly, including numeric-like keys.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return '{' + Object.keys(value).sort().map((key) =>
    JSON.stringify(key) + ':' + canonical(Reflect.get(value, key)),
  ).join(',') + '}';
}

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'pf-seal-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repo');
  mkdirSync(repo);
  const env = { ...process.env, FLOW_HOME: join(dir, 'operator') };
  function git(...args: string[]) {
    return execFileSync('git', args, { cwd: repo });
  }
  function put(path: string, data: object | Buffer | string) {
    writeFileSync(join(repo, path), Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  }
  const task = {
    id: 'T-SEAL', role: 'builder', objective: 'Sealed task', allowed_paths: ['src/**'],
    criteria: [{ id: 'C1', statement: 'Verify bytes', evidence: 'compare' }, { id: 'C2' }],
    metadata: { '2': '二', '10': [true, null] },
    dispatch_contract: {
      schema_version: 1, plan_version: 1, approval_ref: 'OWNER-1',
      seal_path: join(dir, 'v1.json'), seal_sha256: ZERO,
      protected_paths: ['probes/**'], probe_ids: ['P1'],
    },
  };
  const contract = task.dispatch_contract;
  function projection() {
    const { seal_sha256: _pointer, ...rest } = contract;
    return hash(canonical({ ...task, dispatch_contract: rest }));
  }
  function makeSeal() {
    return {
      schema_version: 1,
      task_id: task.id,
      plan_version: contract.plan_version,
      approval: { ref: contract.approval_ref, approver: 'owner', approved_at: '2026-12-05', scope: task.id },
      criteria_sha256: hash(canonical(task.criteria)),
      assets: [
        { role: 'task_package', path: TASK, sha256: projection() },
        ...ASSETS.map((asset) => ({ ...asset, sha256: hash(readFileSync(join(repo, asset.path))) })),
      ],
      probes: contract.probe_ids.map((probe_id) => ({
        probe_id, author: 'auditor', custodian: 'ops', handoff_ref: 'handoff-1', path: PROBE,
        sha256: hash(readFileSync(join(repo, PROBE))),
      })),
    };
  }
  function writeSeal(seal: unknown = makeSeal()) {
    const bytes = Buffer.from(JSON.stringify(seal, null, 2) + '\n');
    writeFileSync(contract.seal_path, bytes);
    contract.seal_sha256 = hash(bytes);
  }
  function commitTask() {
    put(TASK, task);
    git('add', '-A');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture');
  }
  git('init', '-q');
  for (const path of ['scripts', 'settings', 'tests', 'fixtures', 'probes']) mkdirSync(join(repo, path));
  for (const { path } of ASSETS) put(path, path.endsWith('.bin') ? Buffer.from([0, 255, 10]) : path + '\n');
  put(PROBE, 'probe\n');
  const models = join(dir, 'models.json');
  const sentinel = join(dir, 'executor-started');
  writeFileSync(models, JSON.stringify({
    schemaVersion: 1,
    executors: { fake: { command: [process.execPath, '-e', `require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'started')`] } },
    models: { fake: { executor: 'fake', model: 'test' } },
    profiles: { builder: { prefer: ['fake'] } },
  }));
  const out = join(dir, 'prompt.md');
  function cli(command: string, extra: string[] = [], cwd = repo, taskPath = TASK) {
    const result = spawnSync(process.execPath, [CLI, command, `--task=${taskPath}`, ...extra], {
      cwd, env, encoding: 'utf8',
    });
    if (result.error) throw result.error;
    return result;
  }
  function reject(pattern: RegExp, cwd = repo, taskPath = TASK) {
    const result = cli('dispatch', [`--out=${out}`], cwd, taskPath);
    assert.match(result.stderr, pattern);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /^\s+at /m);
    assert.equal(existsSync(out), false);
  }
  return { dir, repo, env, task, contract, git, put, projection, makeSeal, writeSeal, commitTask, cli, reject, out, models, sentinel };
}

test('valid sealed dispatch from a placeholder pointer and shared run refusal with no side effects', (t) => {
  const f = setup(t);
  f.put(TASK, f.task);
  const initialBytes = readFileSync(join(f.repo, TASK));
  const expected = f.projection();
  const seal = f.makeSeal();
  f.writeSeal(seal);
  f.commitTask();
  assert.equal(f.projection(), expected);
  assert.notEqual(hash(initialBytes), hash(readFileSync(join(f.repo, TASK))));
  assert.equal(seal.assets[0]?.sha256, expected);
  const dispatch = f.cli('dispatch', [`--out=${f.out}`]);
  assert.equal(dispatch.status, 0, dispatch.stderr);
  assert.match(readFileSync(f.out, 'utf8'), /T-SEAL/);
  const run = f.cli('run', [`--models=${f.models}`, '--dry-run']);
  assert.equal(run.status, 0, run.stderr);

  rmSync(f.out);
  // An unchanged projection with a wrong pointer must still fail the raw-file hash check.
  f.contract.seal_sha256 = ZERO;
  f.commitTask();
  assert.equal(f.projection(), expected);
  f.reject(/seal_sha256.*v1\.json/);
  const failedRun = f.cli('run', [`--models=${f.models}`]);
  assert.match(failedRun.stderr, /seal_sha256.*v1\.json/);
  assert.equal(failedRun.status, 2);
  assert.equal(failedRun.stdout, '');
  assert.equal(existsSync(f.sentinel), false);
  assert.equal(existsSync(f.env.FLOW_HOME), false, 'neither ledger location should be created');
  for (const name of ['agent-runs.jsonl', 'quota.jsonl']) {
    assert.equal(existsSync(join(f.repo, 'docs/engineering/evidence', name)), false);
  }
});

test('a correctly hashed seal still rejects a wrong task-package projection', (t) => {
  const f = setup(t);
  const seal = f.makeSeal();
  seal.assets[0]!.sha256 = ZERO;
  f.writeSeal(seal);
  f.commitTask();
  f.reject(/task_package.*task\.json.*projection/);
});

test('requires the committed task bytes in the repository where the command runs', (t) => {
  const f = setup(t);
  f.writeSeal();
  f.put(TASK, f.task);
  f.reject(/repository root.*committed HEAD/);
  f.git('add', '--', 'gate.json');
  f.git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'gate only');
  f.reject(/task_package "task\.json".*committed regular file/);
  f.commitTask();
  f.reject(/repository root.*committed HEAD/, f.dir, join(f.repo, TASK));

  const outsideTask = join(f.dir, TASK);
  writeFileSync(outsideTask, readFileSync(join(f.repo, TASK)));
  f.reject(/task_package.*must map directly.*repository/, f.repo, outsideTask);
  symlinkSync(TASK, join(f.repo, 'linked-task.json'));
  f.reject(/task_package.*linked-task\.json.*without a file symlink/, f.repo, 'linked-task.json');
  const nested = join(f.repo, 'scripts');
  const nestedDispatch = f.cli('dispatch', [], nested, '../' + TASK);
  assert.equal(nestedDispatch.status, 0, nestedDispatch.stderr);
  f.put(TASK, readFileSync(join(f.repo, TASK), 'utf8') + '\n');
  f.reject(/task_package "task\.json".*worktree bytes differ/);
  f.put(TASK, f.task);

  const otherRepo = join(f.dir, 'other');
  mkdirSync(otherRepo);
  execFileSync('git', ['init', '-q'], { cwd: otherRepo });
  const run = f.cli('run', [`--models=${f.models}`, `--dir=${otherRepo}`]);
  assert.match(run.stderr, /repository root.*other/);
  assert.equal(run.status, 2);
  assert.equal(run.stdout, '');
  assert.equal(existsSync(f.sentinel), false);
  assert.equal(existsSync(f.env.FLOW_HOME), false);
});

test('requires a real repository-external regular seal and valid UTF-8 JSON without a BOM', (t) => {
  const f = setup(t);
  f.writeSeal();
  f.commitTask();
  const original = f.contract.seal_path;
  f.contract.seal_path = join(f.dir, 'missing.json');
  f.commitTask();
  f.reject(/seal_path.*missing\.json.*readable regular file/);
  mkdirSync(f.contract.seal_path);
  f.reject(/seal_path.*missing\.json.*readable regular file/);
  rmSync(f.contract.seal_path, { recursive: true });
  symlinkSync(original, f.contract.seal_path);
  f.reject(/seal_path.*missing\.json.*without a file symlink/);

  const internalDir = join(f.repo, 'internal');
  mkdirSync(internalDir);
  const internal = join(internalDir, 'v1.json');
  writeFileSync(internal, readFileSync(original));
  f.contract.seal_path = internal;
  f.commitTask();
  f.reject(/seal_path.*v1\.json.*outside the repository/);

  const alias = join(f.dir, 'alias');
  symlinkSync(internalDir, alias, 'dir');
  f.contract.seal_path = join(alias, 'v1.json');
  f.commitTask();
  f.reject(/seal_path.*alias.*outside the repository/);

  f.contract.seal_path = original;
  for (const bytes of [
    Buffer.from('not JSON\n'),
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), readFileSync(original)]),
    Buffer.concat([Buffer.from('{"bad":"'), Buffer.from([0xff]), Buffer.from('"}')]),
  ]) {
    writeFileSync(original, bytes);
    f.contract.seal_sha256 = hash(bytes);
    f.commitTask();
    f.reject(/v1\.json.*UTF-8 JSON without a BOM/);
  }
});

test('names malformed seal fields and missing or mislabeled required assets', (t) => {
  const f = setup(t);
  const goodSeal = f.makeSeal();
  const invalid: Array<[unknown, RegExp]> = [
    [[], /root.*object/],
    [{ ...goodSeal, schema_version: '1' }, /schema_version/],
    [{ ...goodSeal, task_id: 'OTHER' }, /task_id/],
    [{ ...goodSeal, plan_version: 2 }, /plan_version/],
    [{ ...goodSeal, approval: [] }, /approval.*object/],
    [{ ...goodSeal, approval: { ...goodSeal.approval, ref: 'OTHER' } }, /approval\.ref/],
    [{ ...goodSeal, criteria_sha256: 'X'.repeat(64) }, /criteria_sha256.*lowercase SHA-256/],
    [{ ...goodSeal, assets: {} }, /assets.*array/],
    [{ ...goodSeal, probes: {} }, /probes.*array/],
    [{ ...goodSeal, assets: [null] }, /assets\[0\].*object/],
    [{ ...goodSeal, assets: [{ ...goodSeal.assets[0], role: 'fake' }] }, /assets\[0\]\.role.*fake/],
    [{ ...goodSeal, assets: [{ ...goodSeal.assets[0], path: '../outside' }] }, /assets\[0\]\.path.*outside/],
    [{ ...goodSeal, assets: [{ ...goodSeal.assets[0], sha256: ZERO + '\n' }] }, /assets\[0\]\.sha256.*task\.json/],
  ];
  for (const field of ['ref', 'approver', 'approved_at', 'scope']) {
    invalid.push([{ ...goodSeal, approval: { ...goodSeal.approval, [field]: ' ' } }, new RegExp(`approval\\.${field}`)]);
  }
  for (const role of ['task_package', 'gate', 'package_manifest']) {
    invalid.push([{ ...goodSeal, assets: goodSeal.assets.filter((asset) => asset.role !== role) }, new RegExp(`assets.*role ${role}`)]);
  }
  invalid.push([
    { ...goodSeal, assets: goodSeal.assets.map((asset) => asset.role === 'gate' ? { ...asset, path: 'package.json' } : asset) },
    /assets.*role gate.*gate\.json/,
  ]);
  invalid.push([
    { ...goodSeal, assets: [...goodSeal.assets, { ...goodSeal.assets[0], path: 'package.json' }] },
    /assets.*path for task_package.*task\.json/,
  ]);
  for (const [seal, error] of invalid) {
    f.writeSeal(seal);
    f.commitTask();
    f.reject(error);
  }
});

test('rejects missing, non-file and symbolic-link asset entries and non-finite projection numbers', (t) => {
  const f = setup(t);
  const seal = f.makeSeal();
  const path = 'scripts/check.sh';
  const original = readFileSync(join(f.repo, path));
  f.writeSeal(seal);
  rmSync(join(f.repo, path));
  f.commitTask();
  f.reject(/scripts\/check\.sh.*committed regular file/);

  mkdirSync(join(f.repo, path));
  f.put(path + '/nested', original);
  f.commitTask();
  f.reject(/scripts\/check\.sh.*committed regular file/);

  rmSync(join(f.repo, path), { recursive: true });
  f.put('scripts/alias-target', original);
  symlinkSync('alias-target', join(f.repo, path));
  f.commitTask();
  f.reject(/scripts\/check\.sh.*committed regular file/);

  rmSync(join(f.repo, path));
  f.put(path, original);
  f.commitTask();
  f.put(TASK, readFileSync(join(f.repo, TASK), 'utf8').replace('"metadata": {', '"non_finite": 1e999, "metadata": {'));
  f.git('add', '--', TASK);
  f.git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'non-finite');
  f.reject(/task_package projection.*finite JSON/);
});

test('probe IDs, handoff roles, protected paths and committed blob must all agree', (t) => {
  const f = setup(t);
  const seal = f.makeSeal();
  const probe = seal.probes[0]!;
  const invalid: Array<[unknown[], RegExp]> = [
    [[], /probe_id.*missing: P1/],
    [[probe, { ...probe, probe_id: 'P2' }], /probe_id.*extra: P2/],
    [[probe, probe], /probe_id.*unique/],
    [[{ ...probe, probe_id: ' ' }], /probe_id.*non-empty/],
    [[{ ...probe, author: ' ' }], /author.*P1/],
    [[{ ...probe, custodian: ' ' }], /custodian.*P1/],
    [[{ ...probe, custodian: ' auditor ' }], /P1.*different author and custodian/],
    [[{ ...probe, handoff_ref: ' ' }], /handoff_ref.*P1/],
    [[{ ...probe, path: 'scripts/check.sh' }], /scripts\/check\.sh.*protected_paths/],
    [[{ ...probe, path: 'probes/missing.txt' }], /probes\/missing\.txt.*committed regular file/],
    [[{ ...probe, sha256: ZERO }], /independent\.txt.*sha256.*HEAD blob/],
  ];
  for (const [probes, pattern] of invalid) {
    f.writeSeal({ ...seal, probes });
    f.commitTask();
    f.reject(pattern);
  }

  f.task.allowed_paths.push('probes/independent*');
  f.writeSeal();
  f.commitTask();
  f.reject(/independent\.txt.*overlaps allowed_paths/);

  f.contract.probe_ids = [];
  f.contract.protected_paths = [];
  f.writeSeal();
  f.commitTask();
  const result = f.cli('dispatch');
  assert.equal(result.status, 0, result.stderr);
});

const DRIFT = [
  ...ASSETS.map(({ path }) => path), PROBE, 'criteria', 'task metadata',
];
for (const path of DRIFT) {
  test(`version rotation preserves old evidence and rejects changes to ${path}`, (t) => {
    const f = setup(t);
    f.writeSeal();
    f.commitTask();
    const oldSealPath = f.contract.seal_path;
    const oldSeal = readFileSync(oldSealPath);
    const first = f.cli('dispatch', [`--out=${f.out}`]);
    assert.equal(first.status, 0, first.stderr);
    const oldResult = readFileSync(f.out);
    const oldCommit = f.git('rev-parse', 'HEAD').toString('ascii').trim();
    const originalTask = readFileSync(join(f.repo, TASK));
    if (path === 'criteria') f.task.criteria.reverse();
    else if (path === 'task metadata') f.task.metadata['2'] = 'changed';
    else f.put(path, Buffer.concat([readFileSync(join(f.repo, path)), Buffer.from([0xfe])]));
    if (path !== 'criteria' && path !== 'task metadata') {
      const dirtyOnly = f.cli('dispatch');
      assert.equal(dirtyOnly.status, 0, 'uncommitted asset bytes are outside the HEAD-blob input');
    }
    f.commitTask();
    const negativeOut = join(f.dir, 'rejected.md');
    const rejection = f.cli('dispatch', [`--out=${negativeOut}`]);
    assert.equal(rejection.status, 2);
    assert.equal(rejection.stdout, '');
    assert.equal(existsSync(negativeOut), false);
    if (path === 'criteria') assert.match(rejection.stderr, /criteria_sha256/);
    else if (path === 'task metadata') assert.match(rejection.stderr, /task_package.*projection/);
    else {
      assert.ok(rejection.stderr.includes(path), rejection.stderr);
      assert.match(rejection.stderr, /sha256.*HEAD blob/);
    }

    f.contract.plan_version = 2;
    f.contract.approval_ref = 'OWNER-2';
    f.commitTask();
    const stale = f.cli('dispatch');
    assert.equal(stale.status, 2);
    assert.match(stale.stderr, /plan_version.*2/);
    f.contract.seal_path = join(f.dir, 'v2.json');
    f.contract.seal_sha256 = ZERO;
    f.writeSeal();
    f.commitTask();
    const revised = f.cli('dispatch', [`--out=${join(f.dir, 'revised.md')}`]);
    assert.equal(revised.status, 0, revised.stderr);
    assert.deepEqual(readFileSync(oldSealPath), oldSeal);
    assert.deepEqual(readFileSync(f.out), oldResult);
    assert.deepEqual(f.git('show', `${oldCommit}:${TASK}`), originalTask);
  });
}
