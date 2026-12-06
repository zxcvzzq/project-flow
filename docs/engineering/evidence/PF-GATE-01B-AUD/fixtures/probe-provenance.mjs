/**
 * PF-GATE-01B-AUD · provenance / object / source checks (C6).
 *
 * Read-only: resolves the frozen Git objects, recomputes blob and SHA-256
 * digests for every R-declared D evidence path, lists the D evidence tree,
 * parses the builder receipt facts, and records the native DSH session
 * metadata for the builder and the auditor.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = '/Applications/My_everything/dsh/project-flow-gate01b-aud';
const OUT = join(REPO, 'docs/engineering/evidence/PF-GATE-01B-AUD/raw');
const A = 'f64d604f199c19391e5c41e3f59bc24aa446bccd';
const D = '4ddff18fb9eda8c7a0c45442a59d9815c789f610';
const R = 'ca68843da1cb6bbae20fd74d8b16f25fc2609736';
const U = '151193a7ed5745aaeabb54d66f7e62a428e4f520';
const REC = 'docs/engineering/tasks/交付-PF-GATE-01B.md';
const E = 'docs/engineering/evidence/PF-GATE-01B';

function git(args, encoding = 'utf8') {
  const r = spawnSync('git', args, { cwd: REPO, encoding, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr?.toString() ?? ''}`);
  return encoding === 'buffer' ? r.stdout : (r.stdout ?? '').trim();
}
function sha(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}
function show(spec) {
  return git(['cat-file', 'blob', spec], 'buffer');
}
function lsTree(rev, path) {
  const text = git(['ls-tree', '-r', rev, '--', path]);
  if (text === '') return [];
  return text.split('\n').map((line) => {
    const [meta, pathText] = line.split('\t');
    const [mode, type, blob] = meta.split(' ');
    return { mode, type, blob, path: pathText };
  });
}

const receiptText = show(`${R}:${REC}`).toString('utf8');
const front = receiptText.split('---')[1] ?? '';
const fm = {};
for (const line of front.split('\n')) {
  const match = /^([a-zA-Z_]+):\s*(.*)$/.exec(line);
  if (match) fm[match[1]] = match[2].trim();
}
const factsMatch = /## 交付事实\s*```json\s*([\s\S]*?)```/.exec(receiptText);
const facts = factsMatch === null ? null : JSON.parse(factsMatch[1]);
const resultsMatch = /## 检查结果\s*```json\s*([\s\S]*?)```/.exec(receiptText);
const results = resultsMatch === null ? null : JSON.parse(resultsMatch[1]);

const declared = facts?.evidence ?? [];
const evidenceChecks = declared.map((row) => {
  const actualBlob = git(['rev-parse', `${D}:${row.path}`]);
  const bytes = show(`${D}:${row.path}`);
  return {
    path: row.path,
    declaredBlob: row.blob,
    actualBlob,
    blobMatches: row.blob === actualBlob,
    sha256: sha(bytes),
    size: bytes.length,
  };
});

const dEvidenceTree = lsTree(D, E).map((row) => ({
  ...row,
  sha256: sha(show(`${D}:${row.path}`)),
  size: show(`${D}:${row.path}`).length,
}));

const design = {
  path: 'docs/DESIGN.md',
  blob: git(['rev-parse', `${D}:docs/DESIGN.md`]),
  declaredBlob: facts?.evidence?.find?.((row) => row.path === 'docs/DESIGN.md')?.blob ?? null,
  sha256: sha(show(`${D}:docs/DESIGN.md`)),
};

const samples = {};
for (const path of [
  `${E}/samples/success-fixture/report.json`,
  `${E}/samples/success-fixture/credential.json`,
  `${E}/samples/success-fixture/approval.json`,
  `${E}/samples/success-fixture/index.jsonl`,
  `${E}/mapping.md`,
]) {
  samples[path] = { blob: git(['rev-parse', `${D}:${path}`]), sha256: sha(show(`${D}:${path}`)) };
}

function sessionMeta(file, label) {
  if (!existsSync(file)) return { label, file, exists: false };
  const r = spawnSync('zstd', ['-dc', file], { encoding: 'buffer', maxBuffer: 128 * 1024 * 1024 });
  if (r.status !== 0) {
    return { label, file, exists: true, decompressExit: r.status, error: (r.stderr ?? Buffer.from('')).toString().slice(0, 300) };
  }
  const lines = r.stdout.toString('utf8').split('\n').filter((line) => line.trim() !== '');
  let session = null;
  const presets = [];
  const sandbox = [];
  const models = new Set();
  let steps = 0;
  let turnEnd = null;
  let deliveryAccepted = 0;
  for (const line of lines) {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }
    if (record.type === 'session') session = record;
    if (record.type === 'permission/preset') presets.push(record.data?.preset);
    if (record.type === 'sandbox/mode') sandbox.push(record.data?.mode);
    if (record.type === 'step/end') steps += 1;
    if (record.type === 'turn/end') turnEnd = record;
    if (record.type === 'session-log-deepseek/delivery-accepted') deliveryAccepted += 1;
    const scan = (value) => {
      if (value === null || typeof value !== 'object') return;
      if (typeof value.model === 'string') models.add(value.model);
      for (const child of Object.values(value)) scan(child);
    };
    scan(record);
  }
  return {
    label,
    file,
    exists: true,
    sessionId: session?.id ?? null,
    cwd: session?.cwd ?? null,
    delegationDepth: session?.delegationDepth ?? null,
    createdAt: session?.createdAt ?? null,
    createdAtIso: session === null ? null : new Date(session.createdAt).toISOString(),
    presets,
    sandbox,
    models: [...models],
    steps,
    deliveryAccepted,
    turnEnd: turnEnd === null ? null : { time: turnEnd.time, iso: new Date(turnEnd.time).toISOString(), reason: turnEnd.data?.reason },
    lineCount: lines.length,
  };
}

const builderSession = sessionMeta(
  '/Users/zhuzhaoqi/.dsh/sessions/--Applications-My_everything-dsh-project-flow-gate01b--/session-a9bf677b-8c0a-4255-a479-8c68da6b0a4c/session.v4.jsonl.zstd',
  'builder',
);
const auditSession = sessionMeta(
  `/Users/zhuzhaoqi/.dsh/sessions/--Applications-My_everything-dsh-project-flow-gate01b-aud--/session-${process.env.DSH_SESSION_ID?.replace(/^session-/, '') ?? 'unknown'}/session.v4.jsonl.zstd`,
  'auditor',
);

const runs = {};
for (const task of ['PF-GATE-01B', 'PF-GATE-01B-AUD']) {
  const r = spawnSync(process.execPath, [join(REPO, 'src/cli.ts'), 'runs', `--task=${task}`, '--json'], {
    cwd: REPO,
    encoding: 'utf8',
  });
  runs[task] = { exit: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

const readOnly = {
  diffDVsWorktreeSrc: git(['diff', '--name-only', D, '--', 'src', 'tests']),
  diffDVsWorktreeDesign: git(['diff', '--name-only', D, '--', 'docs/DESIGN.md']),
  status: git(['status', '--porcelain=v1', '-uall']),
};

const result = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  objects: {
    A,
    D,
    R,
    U,
    dParent: git(['rev-parse', `${D}^`]),
    rParent: git(['rev-parse', `${R}^`]),
    uParent: git(['rev-parse', `${U}^`]),
    dParentIsA: git(['rev-parse', `${D}^`]) === A,
    rParentIsD: git(['rev-parse', `${R}^`]) === D,
    uParentIsD: git(['rev-parse', `${U}^`]) === D,
  },
  receipt: {
    blob: git(['rev-parse', `${R}:${REC}`]),
    frontMatter: fm,
    facts,
    checkResults: results,
    factsBaseIsA: facts?.base === A,
    factsHeadIsD: facts?.head === D,
    objectVersions: results?.results?.map((row) => `${row.checkId}=${results.objectVersion}`) ?? [],
    objectVersionIsD: results?.objectVersion === D,
  },
  evidenceChecks,
  declaredCount: declared.length,
  declaredAllMatch: evidenceChecks.every((row) => row.blobMatches),
  design,
  designBlobMatches: design.blob === design.declaredBlob,
  dEvidenceTree,
  dEvidenceCount: dEvidenceTree.length,
  samples,
  paths: {
    dToR: git(['diff', '--name-status', '--no-renames', D, R]).split('\n').filter(Boolean),
    dToU: git(['diff', '--name-status', '--no-renames', D, U]).split('\n').filter(Boolean),
    aToD: git(['diff', '--name-status', '--no-renames', A, D]).split('\n').filter(Boolean),
  },
  sessions: { builder: builderSession, auditor: auditSession },
  runs,
  readOnly,
};
writeFileSync(join(OUT, 'provenance.json'), `${JSON.stringify(result, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({
  objects: result.objects,
  receiptBlob: result.receipt.blob,
  factsBaseIsA: result.receipt.factsBaseIsA,
  factsHeadIsD: result.receipt.factsHeadIsD,
  objectVersionIsD: result.receipt.objectVersionIsD,
  declaredCount: result.declaredCount,
  declaredAllMatch: result.declaredAllMatch,
  designBlob: design.blob,
  designBlobMatches: result.designBlobMatches,
  dEvidenceCount: result.dEvidenceCount,
  paths: result.paths,
  builderSession: { sessionId: builderSession.sessionId, model: builderSession.models, sandbox: builderSession.sandbox, createdAtIso: builderSession.createdAtIso, turnEnd: builderSession.turnEnd },
  auditorSession: { sessionId: auditSession.sessionId, model: auditSession.models, sandbox: auditSession.sandbox, createdAtIso: auditSession.createdAtIso },
  runs: Object.fromEntries(Object.entries(runs).map(([key, value]) => [key, value.exit])),
  readOnly: result.readOnly,
}, null, 2));
