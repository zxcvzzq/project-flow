#!/usr/bin/env node
// Independent F-01 driver. The same code runs the real CLI from D and D_FIX.
// Fixtures live OUTSIDE both checkouts. One legal issuance seeds a real old
// report/run-log/archive/index/credential; those seeded bytes are committed so
// the worktree is clean again and the two invalid report-path cases are judged
// by the report type check alone. A second legal issuance then proves the legal
// path still signs.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const sha256File = (p) => (existsSync(p) && statSync(p).isFile() ? sha256(readFileSync(p)) : null);

function git(dir, args) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}

function snapshotPath(p) {
  if (!existsSync(p)) return { path: p, exists: false };
  const st = statSync(p);
  if (st.isFile()) return { path: p, exists: true, kind: 'file', size: st.size, sha256: sha256File(p) };
  if (st.isDirectory()) {
    return {
      path: p, exists: true, kind: 'directory',
      members: readdirSync(p).sort().map((name) => ({ name, kind: statSync(join(p, name)).isDirectory() ? 'dir' : 'file' })),
    };
  }
  return { path: p, exists: true, kind: 'other' };
}

function listTree(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      const rel = relative(root, abs).split('\\').join('/');
      const st = statSync(abs);
      if (st.isDirectory()) { out.push({ path: rel, kind: 'dir' }); walk(abs); }
      else out.push({ path: rel, kind: 'file', size: st.size, sha256: sha256File(abs) });
    }
  };
  if (existsSync(root)) walk(root);
  return out;
}

function fixture(base) {
  const repo = join(base, 'repo'); const custody = join(base, 'custody'); const archive = join(base, 'archive');
  mkdirSync(repo); mkdirSync(custody); mkdirSync(archive);
  git(repo, ['init', '-b', 'main']);
  git(repo, ['config', 'user.name', 'audit fixture']); git(repo, ['config', 'user.email', 'audit@example.invalid']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(repo, 'guard.txt'), 'guard-v1\n');
  writeFileSync(join(repo, 'fixture.txt'), 'fixture\n');
  writeFileSync(join(repo, '.gitignore'), 'target.txt\n');
  mkdirSync(join(repo, 'docs'));
  writeFileSync(join(repo, 'docs', 'README.md'), 'fixture docs\n');
  const sentinel = join(base, 'check.sentinel');
  const trace = join(base, 'trace.txt');
  const envCheck = `node -e 'require("node:fs").appendFileSync(${JSON.stringify(sentinel)}, "x"); process.stdout.write("env-ok")'`;
  const step = (label) => `node -e 'require("node:fs").appendFileSync(${JSON.stringify(trace)}, ${JSON.stringify(label + "\n")}); process.stdout.write(${JSON.stringify(label)})'`;
  const config = {
    steps: [
      { id: 'first', name: 'first', command: step('first') },
      { id: 'second', name: 'second', command: step('second') },
    ],
    environment: {
      id: 'aud-f01-env', inheritEnv: ['PATH', 'HOME', 'TMPDIR'], vars: {}, recheckBeforeEachStep: false,
      checks: [{ id: 'env-probe', command: envCheck, expectContains: ['env-ok'], timeoutMs: 10000 }],
    },
    formal: {
      schemaVersion: 1, approvalPath: join(custody, 'approval.json'), archiveDir: archive,
      approver: 'aud-approver', custodian: 'aud-custodian',
      cases: [
        { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
        { stepId: 'second', checkId: 'CHECK-SECOND', caseId: 'CASE-SECOND', expectedExit: 0 },
      ],
    },
  };
  const configText = JSON.stringify(config, null, 2) + '\n';
  writeFileSync(join(repo, 'gate.json'), configText);
  git(repo, ['add', '-A']); git(repo, ['commit', '-q', '-m', 'fixture baseline']);
  const head = git(repo, ['rev-parse', 'HEAD']);
  const approval = {
    schemaVersion: 1, runId: 'aaaa0001', approver: 'aud-approver', custodian: 'aud-custodian', executor: 'aud-executor',
    environmentId: 'aud-f01-env', head, configHash: sha256(Buffer.from(configText, 'utf8')),
    cases: config.formal.cases.map((c) => ({ stepId: c.stepId, checkId: c.checkId, caseId: c.caseId, expectedExit: c.expectedExit })),
    objects: [],
  };
  writeFileSync(join(custody, 'approval.json'), JSON.stringify(approval, null, 2) + '\n');
  return { base, repo, custody, archive, config: join(repo, 'gate.json'), approvalPath: join(custody, 'approval.json'), sentinel, trace };
}

function approve(f, runId) {
  const p = f.approvalPath; const a = JSON.parse(readFileSync(p, 'utf8'));
  a.runId = runId; a.head = git(f.repo, ['rev-parse', 'HEAD']);
  writeFileSync(p, JSON.stringify(a, null, 2) + '\n');
  return runId;
}

function run(f, checkout, reportPath) {
  const args = [join(checkout, 'src', 'cli.ts'), 'gate', '--dir', f.repo, '--config', f.config, '--formal', '--approval', f.approvalPath, '--json'];
  if (reportPath) args.push('--report', reportPath);
  const env = { ...process.env }; delete env.FLOW_RUN_ID;
  const r = spawnSync(process.execPath, args, { cwd: f.repo, encoding: 'utf8', env });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { argv: args, status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr, json };
}

function stableArtifacts(f) {
  const archiveFiles = listTree(f.archive);
  const index = join(f.archive, 'index.jsonl');
  return {
    oldReport: snapshotPath(join(f.repo, 'docs', 'engineering', 'evidence', 'gate-latest.json')),
    runLog: snapshotPath(join(f.repo, 'docs', 'engineering', 'evidence', 'runs.jsonl')),
    archiveTree: archiveFiles,
    indexLines: existsSync(index) ? readFileSync(index, 'utf8').split('\n').filter((l) => l.trim() !== '') : [],
    credentials: archiveFiles.filter((e) => e.path.endsWith('credential.json')).map((e) => e.path),
    approval: snapshotPath(f.approvalPath),
    config: snapshotPath(f.config),
  };
}

function stableView(s) { return { oldReport: s.oldReport, runLog: s.runLog, archiveTree: s.archiveTree, indexLines: s.indexLines, credentials: s.credentials, approval: s.approval, config: s.config }; }

function snap(f, reportPath, reportParent) {
  return {
    reportTarget: snapshotPath(reportPath),
    reportParent: snapshotPath(reportParent),
    ...stableArtifacts(f),
    sentinel: snapshotPath(f.sentinel),
    trace: snapshotPath(f.trace),
    worktree: listTree(f.repo).filter((e) => !e.path.startsWith('.git/') && e.path !== '.git'),
    gitStatus: git(f.repo, ['status', '--porcelain', '-uall']),
  };
}

function sourceFacts(checkout) {
  const text = readFileSync(join(checkout, 'src', 'commands', 'gate.ts'), 'utf8');
  const lines = text.split('\n');
  const find = (needle) => lines.map((l, i) => (l.includes(needle) ? i + 1 : 0)).filter(Boolean);
  const fnLine = find('function prepareFormalRun(')[0];
  const fnEnd = lines.map((l, i) => (i + 1 > fnLine && /^}/.test(l) ? i + 1 : 0)).filter(Boolean)[0];
  return {
    prepareFormalRunAt: fnLine,
    prepareFormalRunEnd: fnEnd,
    throwLines: lines.map((l, i) => ({ line: i + 1, text: l.trim() })).filter((e) => e.line > fnLine && e.line <= fnEnd && e.text.startsWith('throw new GateInputError')),
    buildGateEnvironmentLines: find('buildGateEnvironment(context.config.environment'),
    runGateFormalCallPrepare: find('const context = prepareFormalRun(options);'),
    runGateFormalCallBuild: find('sanitizedEnv = buildGateEnvironment('),
    reportTypeChecks: lines.map((l, i) => ({ line: i + 1, text: l.trim() })).filter((e) => /--report path is not a regular file|--report parent path is not a directory/.test(e.text)),
  };
}

const [checkout, label, outPath] = process.argv.slice(2);
const base = mkdtempSync('/tmp/pf-f01-');
const f = fixture(base);
const result = { label, checkout, head: git(checkout, ['rev-parse', 'HEAD']), base, sourceFacts: sourceFacts(checkout), steps: [] };

const legal1 = run(f, checkout, undefined);
result.steps.push({ id: 'LEGAL1', runId: 'aaaa0001', status: legal1.status, stdout: legal1.stdout, stderr: legal1.stderr, json: legal1.json, after: snap(f, join(f.repo, 'docs'), f.repo) });
result.seedHeadBeforeCommit = git(f.repo, ['rev-parse', 'HEAD']);
git(f.repo, ['add', '-A']);
git(f.repo, ['commit', '-q', '-m', 'seed formal artifacts for the negative cases']);
result.seedHead = git(f.repo, ['rev-parse', 'HEAD']);

approve(f, 'bbbb0002');
const isDirTarget = join(f.repo, 'docs');
const beforeIsDir = snap(f, isDirTarget, f.repo);
const negIsDir = run(f, checkout, isDirTarget);
const afterIsDir = snap(f, isDirTarget, f.repo);
result.steps.push({ id: 'NEG-IS-DIR', runId: 'bbbb0002', status: negIsDir.status, stdout: negIsDir.stdout, stderr: negIsDir.stderr, error: negIsDir.json && negIsDir.json.error, before: beforeIsDir, after: afterIsDir, unchanged: JSON.stringify(beforeIsDir) === JSON.stringify(afterIsDir), stableUnchanged: JSON.stringify(stableView(beforeIsDir)) === JSON.stringify(stableView(afterIsDir)) });

approve(f, 'cccc0003');
const childPath = join(f.repo, 'fixture.txt', 'child.json');
const beforeParent = snap(f, childPath, join(f.repo, 'fixture.txt'));
const negParent = run(f, checkout, childPath);
const afterParent = snap(f, childPath, join(f.repo, 'fixture.txt'));
result.steps.push({ id: 'NEG-PARENT-FILE', runId: 'cccc0003', status: negParent.status, stdout: negParent.stdout, stderr: negParent.stderr, error: negParent.json && negParent.json.error, before: beforeParent, after: afterParent, unchanged: JSON.stringify(beforeParent) === JSON.stringify(afterParent), stableUnchanged: JSON.stringify(stableView(beforeParent)) === JSON.stringify(stableView(afterParent)) });

approve(f, 'dddd0004');
const legal2 = run(f, checkout, undefined);
result.steps.push({ id: 'LEGAL2', runId: 'dddd0004', status: legal2.status, stdout: legal2.stdout, stderr: legal2.stderr, json: legal2.json, after: snap(f, join(f.repo, 'docs'), f.repo) });

writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result.steps.map((s) => ({ id: s.id, status: s.status, error: s.error && s.error.message, path: s.error && s.error.path, unchanged: s.unchanged, stableUnchanged: s.stableUnchanged, sentinel: s.after ? s.after.sentinel : null, trace: s.after ? s.after.trace : null, indexRows: s.after ? s.after.indexLines.length : null })), null, 2));
