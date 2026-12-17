#!/usr/bin/env node
/**
 * Benign temporary-fixture probe for the read-only archive inventory evidence.
 * It creates only a fresh mkdtemp fixture, invokes the user CLI, records commands/exit codes/
 * outputs/before-after snapshots, and never touches the repository or external systems.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = resolve(
  process.env.ARCHIVE_CLI ??
    fileURLToPath(new URL('../../../../scripts/archive-inventory.mjs', import.meta.url)),
);
const MODE = process.argv[2] ?? 'positive';

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

function gitEnv(home) {
  return {
    PATH: process.env.PATH ?? '/usr/bin:/bin:/usr/local/bin',
    TMPDIR: process.env.TMPDIR ?? tmpdir(),
    HOME: home,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ATTR_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_PAGER: 'cat',
    LC_ALL: 'C',
    LANG: 'C',
  };
}

function makeFixture() {
  const baseRaw = mkdtempSync(join(tmpdir(), 'flow-archive-probe-'));
  const base = realpathSync(baseRaw);
  const home = join(base, 'home');
  mkdirSync(home, { recursive: true });
  const root = join(base, 'repo');
  mkdirSync(root, { recursive: true });
  const git = (cwd, args) => {
    const result = spawnSync('git', ['-C', cwd, ...args], {
      env: gitEnv(home),
      encoding: 'utf8',
    });
    if (result.status !== 0) {
      throw new Error(`git ${args.join(' ')} failed: ${result.stderr || result.stdout}`);
    }
    return result.stdout;
  };
  writeFileSync(join(root, '.gitignore'), '.worktrees/\n.inventory/\n', 'utf8');
  writeFileSync(join(root, 'README.md'), 'base\n', 'utf8');
  git(root, ['init', '-b', 'main']);
  git(root, ['config', 'user.name', 'fixture']);
  git(root, ['config', 'user.email', 'fixture@example.invalid']);
  git(root, ['add', '.gitignore', 'README.md']);
  git(root, ['commit', '-m', 'base']);
  return {
    base,
    root: realpathSync(root),
    home,
    git,
    cleanup: () => {
      const realBase = realpathSync(base);
      if (realBase.startsWith(realpathSync(tmpdir()))) rmSync(realBase, { recursive: true, force: true });
    },
  };
}

function makeBranches(f) {
  writeFileSync(join(f.root, 'merged.txt'), 'merged\n', 'utf8');
  f.git(f.root, ['checkout', '-b', 'feature/merged']);
  f.git(f.root, ['add', 'merged.txt']);
  f.git(f.root, ['commit', '-m', 'merged change']);
  f.git(f.root, ['checkout', 'main']);
  f.git(f.root, ['merge', '--no-ff', '-m', 'merge feature/merged', 'feature/merged']);
  f.git(f.root, ['checkout', '-b', 'feature/unique']);
  writeFileSync(join(f.root, 'unique.txt'), 'unique\n', 'utf8');
  f.git(f.root, ['add', 'unique.txt']);
  f.git(f.root, ['commit', '-m', 'unique commit']);
  const uniqueOid = f.git(f.root, ['rev-parse', 'HEAD']).trim();
  f.git(f.root, ['checkout', 'main']);
  return uniqueOid;
}

function addWorktree(f, name, branch, start) {
  const path = join(f.root, '.worktrees', name);
  f.git(f.root, ['worktree', 'add', '-b', branch, path, start]);
  return realpathSync(path);
}

function writeArtifact(f, name, content) {
  const dir = join(f.root, '.inventory', 'artifacts');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, name);
  writeFileSync(path, content, 'utf8');
  return { path, sha256: sha256(Buffer.from(content, 'utf8')), size: Buffer.byteLength(content) };
}

function state(f, worktreePaths) {
  const refs = f.git(f.root, ['for-each-ref', '--format=%(refname)%00%(objectname)%00%(objecttype)']);
  const worktreeList = f.git(f.root, ['worktree', 'list', '--porcelain']);
  const indexes = {};
  const statuses = {};
  for (const path of worktreePaths) {
    const gitPath = f.git(path, ['rev-parse', '--path-format=absolute', '--git-path', 'index']).trim();
    indexes[path] = existsSync(gitPath) ? sha256(readFileSync(gitPath)) : 'missing';
    statuses[path] = sha256(
      f.git(path, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignored=no']),
    );
  }
  return {
    refsSha256: sha256(refs),
    worktreeListSha256: sha256(worktreeList),
    indexes,
    statuses,
    combinedSha256: sha256(JSON.stringify({ refsSha256: sha256(refs), worktreeListSha256: sha256(worktreeList), indexes, statuses })),
  };
}

function runCli(args) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '/usr/bin:/bin:/usr/local/bin',
      TMPDIR: process.env.TMPDIR ?? tmpdir(),
    },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function positive() {
  const f = makeFixture();
  try {
    const uniqueOid = makeBranches(f);
    const wtMerged = addWorktree(f, 'wt-merged', 'archive/merged', 'main');
    const wtActive = addWorktree(f, 'wt-active', 'wip/active', 'main');
    const wtDirty = addWorktree(f, 'wt-dirty', 'wip/dirty', 'feature/unique');
    const untrackedContent = 'untracked evidence\n';
    writeFileSync(join(wtDirty, 'evidence.txt'), untrackedContent, 'utf8');
    const a1 = writeArtifact(f, 'wt-merged.md', 'archive evidence for wt-merged\n');
    const a2 = writeArtifact(f, 'branch-merged.md', 'archive evidence for feature/merged\n');
    const a3 = writeArtifact(f, 'branch-unique.md', 'archive evidence for feature/unique\n');
    mkdirSync(join(f.root, '.inventory'), { recursive: true });
    const sessions = join(f.root, '.inventory', 'sessions.json');
    writeFileSync(
      sessions,
      `${JSON.stringify({ sessions: [{ id: 'sess-active', owner: 'alice', worktree: '.worktrees/wt-active', state: 'active' }] }, null, 2)}\n`,
      'utf8',
    );
    const ledger = join(f.root, '.inventory', 'ledger.json');
    writeFileSync(
      ledger,
      `${JSON.stringify(
        {
          references: [
            { id: 'L-wt-merged', worktree: '.worktrees/wt-merged', branch: 'archive/merged', owner: 'alice', ownerConfirmed: true, artifact: 'artifacts/wt-merged.md', sha256: a1.sha256, reference: 'ledger://archive/wt-merged' },
            { id: 'L-branch-merged', branch: 'feature/merged', owner: 'alice', ownerConfirmed: true, artifact: 'artifacts/branch-merged.md', sha256: a2.sha256, reference: 'ledger://archive/feature-merged' },
            { id: 'L-branch-unique', branch: 'feature/unique', owner: 'alice', ownerConfirmed: true, artifact: 'artifacts/branch-unique.md', sha256: a3.sha256, reference: 'ledger://archive/feature-unique' },
          ],
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    const worktreePaths = [f.root, wtMerged, wtActive, wtDirty];
    const before = state(f, worktreePaths);
    const args = [
      `--root=${f.root}`,
      `--sessions=${sessions}`,
      `--ledger=${ledger}`,
      '--as-of=2026-12-18T00:00:00.000Z',
      '--json',
    ];
    const jsonRun = runCli(args);
    const humanRun = runCli(args.filter((a) => a !== '--json'));
    const after = state(f, worktreePaths);
    return {
      mode: 'positive',
      fixture: { root: f.root, uniqueOid, untrackedContent, untrackedSha256: sha256(untrackedContent), expectedBlobOid: createHash('sha1').update(`blob ${Buffer.byteLength(untrackedContent)}\0`).update(untrackedContent).digest('hex'), wtMerged, wtActive, wtDirty, artifactHashes: { 'wt-merged.md': a1.sha256, 'branch-merged.md': a2.sha256, 'branch-unique.md': a3.sha256 } },
      command: `node scripts/archive-inventory.mjs ${args.join(' ')}`,
      exitCode: jsonRun.status,
      stderr: jsonRun.stderr,
      stdoutJson: JSON.parse(jsonRun.stdout),
      human: { command: `node scripts/archive-inventory.mjs ${args.filter((a) => a !== '--json').join(' ')}`, exitCode: humanRun.status, stderr: humanRun.stderr, stdout: humanRun.stdout },
      before,
      after,
      stateIdentical: JSON.stringify(before) === JSON.stringify(after),
    };
  } finally {
    f.cleanup();
  }
}

function negative() {
  const f = makeFixture();
  try {
    const uniqueOid = makeBranches(f);
    const wtMerged = addWorktree(f, 'wt-merged', 'archive/merged', 'main');
    const wtNouser = addWorktree(f, 'wt-nouser', 'archive/nouser', 'main');
    const wtNoevidence = addWorktree(f, 'wt-noevidence', 'archive/noevidence', 'main');
    const wtDirty = addWorktree(f, 'wt-dirty', 'wip/dirty', 'feature/unique');
    writeFileSync(join(wtDirty, 'evidence.txt'), 'dirty evidence\n', 'utf8');
    writeFileSync(join(wtDirty, 'README.md'), 'dirty tracked change\n', 'utf8');
    const outside = join(f.base, 'outside.txt');
    writeFileSync(outside, 'outside file must not be read or changed\n', 'utf8');
    const outsideSha = sha256(readFileSync(outside));
    symlinkSync(outside, join(wtDirty, 'escape-link'));
    const artifact = writeArtifact(f, 'wt-merged.md', 'merged archive evidence\n');
    mkdirSync(join(f.root, '.inventory'), { recursive: true });
    const sessions = join(f.root, '.inventory', 'sessions.json');
    writeFileSync(
      sessions,
      `${JSON.stringify({ sessions: [{ id: 'sess-escape', owner: 'eve', worktree: '../../outside.txt', state: 'active' }] }, null, 2)}\n`,
      'utf8',
    );
    const ledger = join(f.root, '.inventory', 'ledger.json');
    writeFileSync(
      ledger,
      `${JSON.stringify(
        {
          references: [
            { id: 'L-wt-merged', worktree: '.worktrees/wt-merged', branch: 'archive/merged', owner: 'alice', ownerConfirmed: true, artifact: 'artifacts/wt-merged.md', sha256: artifact.sha256 },
            { id: 'L-noevidence', worktree: '.worktrees/wt-noevidence', branch: 'archive/noevidence', owner: 'bob', ownerConfirmed: true, artifact: 'artifacts/does-not-exist.md', sha256: sha256('missing') },
            { id: 'L-artifact-escape', worktree: '.worktrees/wt-merged', branch: 'archive/merged', owner: 'alice', ownerConfirmed: true, artifact: '../../outside.txt', sha256: outsideSha },
          ],
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    const worktreePaths = [f.root, wtMerged, wtNouser, wtNoevidence, wtDirty];
    const before = state(f, worktreePaths);
    const args = [
      `--root=${f.root}`,
      `--sessions=${sessions}`,
      `--ledger=${ledger}`,
      '--as-of=2026-12-18T00:00:00.000Z',
      '--json',
    ];
    const jsonRun = runCli(args);
    const after = state(f, worktreePaths);
    const outsideShaAfter = sha256(readFileSync(outside));
    return {
      mode: 'negative',
      fixture: { root: f.root, uniqueOid, wtMerged, wtNouser, wtNoevidence, wtDirty, outsideSha, outsideShaAfter },
      command: `node scripts/archive-inventory.mjs ${args.join(' ')}`,
      exitCode: jsonRun.status,
      stderr: jsonRun.stderr,
      stdoutJson: JSON.parse(jsonRun.stdout),
      before,
      after,
      stateIdentical: JSON.stringify(before) === JSON.stringify(after),
      outsideUnchanged: outsideSha === outsideShaAfter,
    };
  } finally {
    f.cleanup();
  }
}

function guards() {
  const f = makeFixture();
  try {
    const uniqueOid = makeBranches(f);
    const wtMerged = addWorktree(f, 'wt-merged', 'archive/merged', 'main');
    const worktreePaths = [f.root, wtMerged];
    const before = state(f, worktreePaths);
    const flags = [
      `--out=${join(f.root, 'should-not-exist.json')}`,
      '--write',
      '--fix',
      '--prune',
      '--delete',
    ];
    const results = [];
    for (const flag of flags) {
      const run = runCli([`--root=${f.root}`, flag, '--json']);
      results.push({ flag, exitCode: run.status, stdout: JSON.parse(run.stdout), stderr: run.stderr });
    }
    const after = state(f, worktreePaths);
    return {
      mode: 'guards',
      fixture: { root: f.root, uniqueOid, wtMerged, shouldNotExist: existsSync(join(f.root, 'should-not-exist.json')) },
      results,
      before,
      after,
      stateIdentical: JSON.stringify(before) === JSON.stringify(after),
    };
  } finally {
    f.cleanup();
  }
}

const output = MODE === 'negative' ? negative() : MODE === 'guards' ? guards() : positive();
process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
