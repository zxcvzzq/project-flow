import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';

const docs = new URL('../docs/engineering/', import.meta.url);
const fixtureRoot = new URL('evidence/PF-EXP-REUSE-01/fixtures/', docs);
const EXP = 'DEMO-EXP-001';
const disclosure = 'synthetic-only';
const fileHash = (bytes: string | Buffer): string => createHash('sha256').update(bytes).digest('hex');

type LinkKind = 'taskbook' | 'receipt' | 'artifact';
type IndexEntry = Record<LinkKind, string> & { task: string };
type Report = {
  task: string; experience: string; decision: 'source' | 'adopted' | 'rejected'; hasDelivery: boolean;
  sourceTask?: string; applicable: string; invalidWhen: string; reason: string; artifactSha256: string;
  disclosure: typeof disclosure;
};
type Verification = {
  mode: 'independent-synthetic'; status: 'verified' | 'unverified'; task: string;
  experience: string; artifactSha256: string; check: string; disclosure: typeof disclosure;
};

function fixtureBytes(path: string): Buffer {
  // Index links are local names bound to tiny, independent fixture objects.
  assert.match(path, /^(?:source|adopt|reject)-(?:taskbook\.md|receipt\.json|artifact\.json)$/);
  assert.equal(isAbsolute(path), false);
  const root = realpathSync(fixtureRoot);
  const located = realpathSync(new URL(path, fixtureRoot));
  assert.equal(relative(root, located), path);
  return readFileSync(located);
}

function readIndex(): IndexEntry[] {
  const text = readFileSync(new URL('index.md', fixtureRoot), 'utf8');
  const rows = [...text.matchAll(/^\| (DEMO-[A-Z]+) \| \[任务书\]\(([^)]+)\) \| \[回执\]\(([^)]+)\) \| \[产物\]\(([^)]+)\) \|$/gm)];
  return rows.map(([, task, taskbook, receipt, artifact]) => ({ task: task!, taskbook: taskbook!, receipt: receipt!, artifact: artifact! }));
}

function receiptFor(entry: IndexEntry): Report {
  const receipt = JSON.parse(fixtureBytes(entry.receipt).toString('utf8')) as Report;
  const artifact = fixtureBytes(entry.artifact);
  assert.equal(receipt.task, entry.task);
  assert.equal(receipt.experience, EXP);
  assert.equal(receipt.hasDelivery, true);
  assert.equal(receipt.disclosure, disclosure);
  assert.equal(receipt.artifactSha256, fileHash(artifact));
  assert.ok(receipt.applicable && receipt.invalidWhen && receipt.reason);
  const doc = fixtureBytes(entry.taskbook).toString('utf8');
  assert.ok(doc.includes(entry.task) && doc.includes(EXP));
  const output = JSON.parse(artifact.toString('utf8')) as {
    task: string; experience: string; fixture: boolean;
    operations: Array<{ id: string; reads?: string; changes?: string }>;
    serial: string[]; parallelQueries: string[]; querySharesMutableState: boolean;
  };
  assert.equal(output.task, entry.task);
  assert.equal(output.experience, EXP);
  assert.equal(output.fixture, true);
  const mutated = new Set(output.operations.flatMap((operation) => operation.changes ? [operation.changes] : []));
  const serial = output.operations.filter((operation) => operation.changes || (operation.reads && mutated.has(operation.reads)));
  assert.deepEqual(output.serial, serial.map((operation) => operation.id));
  assert.deepEqual(output.parallelQueries, output.operations.filter((operation) => !serial.includes(operation)).map((operation) => operation.id));
  assert.equal(output.querySharesMutableState, entry.task === 'DEMO-REJECT');
  return receipt;
}

function sourceCheck(): Verification {
  return JSON.parse(readFileSync(new URL('source-verification.json', fixtureRoot), 'utf8')) as Verification;
}

type SampleInput = {
  source: Report; consumer: Report; verification: Verification; hasArtifact: boolean;
  privateProject?: string; privateRepo?: string; traceText?: string;
};

/** Test-only projection of the documented human gate, not a product writer. */
function sampleProposal(input: SampleInput) {
  const { source, consumer, verification, hasArtifact } = input;
  if (!hasArtifact || !source.hasDelivery || !consumer.hasDelivery ||
      source.disclosure !== disclosure || consumer.disclosure !== disclosure ||
      verification.disclosure !== disclosure || verification.mode !== 'independent-synthetic' ||
      verification.status !== 'verified' || !/^[0-9a-f]{64}$/.test(verification.artifactSha256) ||
      verification.artifactSha256 !== source.artifactSha256 ||
      verification.task !== source.task || source.decision !== 'source' ||
      verification.experience !== EXP || source.experience !== EXP || consumer.experience !== EXP ||
      consumer.sourceTask !== source.task || consumer.task === source.task ||
      consumer.decision !== 'adopted' || !consumer.applicable || !consumer.invalidWhen || !consumer.reason) {
    return null;
  }
  if (!/^DEMO-[A-Z]+$/.test(source.task) || !/^DEMO-[A-Z]+$/.test(consumer.task)) return null;
  // Explicit projection rather than spreading report, free text, URLs or private metadata.
  return { schema: 'pf-experience-manual-proposal.example.v1', status: 'proposed-not-approved',
    exposure: disclosure, experience: EXP, sourceTask: source.task, receivingTask: consumer.task,
    nextAction: 'human-review-only', writesGlobalLibrary: false };
}

test('experience reuse template defines separate link slots, a provenance chain and a manual-only promotion decision', () => {
  const template = readFileSync(new URL('templates/经验复用与晋升.md', docs), 'utf8');
  for (const term of [
    '来源与验证', '适用与失效条件', '采用、拒绝或待验', '任务书链接', '回执链接', '产物链接',
    'proposed-not-approved', '不建空回执', '不写全局经验库', '敏感项目标识',
    '../evidence/PF-EXP-REUSE-01/fixtures/index.md',
  ]) assert.ok(template.includes(term), term);
});

test('one source and two independent task receipts open separate taskbook, receipt and actual fixture artifact links', () => {
  const rows = readIndex();
  assert.deepEqual(rows.map((entry) => entry.task), ['DEMO-SRC', 'DEMO-ADOPT', 'DEMO-REJECT']);
  assert.equal(new Set(rows.flatMap((entry) => [entry.taskbook, entry.receipt, entry.artifact])).size, 9);
  const [source, adopted, rejected] = rows.map(receiptFor);
  assert.deepEqual([source!.decision, adopted!.decision, rejected!.decision], ['source', 'adopted', 'rejected']);
  assert.equal(adopted!.sourceTask, source!.task);
  assert.equal(rejected!.sourceTask, source!.task);
  assert.notEqual(adopted!.reason, rejected!.reason);
  assert.equal(sourceCheck().artifactSha256, source!.artifactSha256);
});

test('only verified matching provenance and genuine target adoption can form an unsigned manual proposal', () => {
  const [source, consumer, rejected] = readIndex().map(receiptFor) as [Report, Report, Report];
  const verified = sourceCheck();
  const complete = { source, consumer, verification: verified, hasArtifact: true };
  const canonical = JSON.parse(readFileSync(new URL('proposal.json', fixtureRoot), 'utf8'));
  assert.deepEqual(sampleProposal(complete), canonical);
  for (const input of [
    { ...complete, verification: { ...verified, status: 'unverified' as const } },
    { ...complete, verification: { ...verified, artifactSha256: 'f'.repeat(64) } },
    { ...complete, verification: { ...verified, task: consumer.task } },
    { ...complete, consumer: { ...consumer, sourceTask: 'DEMO-OTHER' } },
    { ...complete, consumer: { ...consumer, task: source.task } },
    { ...complete, consumer: { ...consumer, applicable: '' } },
    { ...complete, consumer: rejected },
    { ...complete, consumer: { ...consumer, hasDelivery: false } },
    { ...complete, hasArtifact: false },
  ]) assert.equal(sampleProposal(input), null);
});

test('a manually rejected or undelivered candidate cannot populate a receipt or a global library; proposal is pseudonymous', (t) => {
  const scratch = mkdtempSync(join(tmpdir(), 'pf-exp-reuse-audit-fixture-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const library = join(scratch, 'global-experience.json');
  const sentinel = '{"sentinel":"no-global-update"}\n';
  writeFileSync(library, sentinel);
  const [source, consumer, rejected] = readIndex().map(receiptFor) as [Report, Report, Report];
  const project = 'SENSITIVE-SYNTHETIC-PROJECT';
  const repo = '/private/example/project-with-identifier';
  const trace = 'https://example.invalid/private?opaque=SYNTHETIC';
  const syntheticPrivateData = { privateProject: project, privateRepo: repo, traceText: trace };
  const verification = sourceCheck();
  const proposal = sampleProposal({ source, consumer, verification, hasArtifact: true, ...syntheticPrivateData });
  const published = JSON.stringify(proposal);
  assert.ok(proposal);
  for (const value of [project, repo, trace]) assert.equal(published.includes(value), false);
  assert.equal(sampleProposal({
    source: { ...source, task: project }, consumer: { ...consumer, sourceTask: project },
    verification: { ...verification, task: project }, hasArtifact: true,
  }), null);
  assert.equal(sampleProposal({ source, consumer: rejected, verification, hasArtifact: true, ...syntheticPrivateData }), null);
  assert.equal(sampleProposal({ source, consumer: { ...consumer, hasDelivery: false }, verification, hasArtifact: false }), null);
  assert.deepEqual(readdirSync(scratch), ['global-experience.json']);
  assert.equal(readFileSync(library, 'utf8'), sentinel);
});
