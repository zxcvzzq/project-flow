#!/usr/bin/env node
/**
 * M1 comparison: A4V frozen summary fields (fixtures.json, built on the eae3c412 contract
 * WITHOUT documents/freshness) vs the A3-accepted live document state (this tree's
 * `flow project-status --json`). Read-only; prints the diff table consumed by M1.md.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = join(here, '..', '..', '..', '..');
const fixtures = JSON.parse(readFileSync(join(REPO, 'docs/engineering/plans/PF-OBS-01A4V/fixtures.json'), 'utf8'));

const run = spawnSync(process.execPath, [join(REPO, 'src/cli.ts'), 'project-status', `--root=${REPO}`, '--json'], {
  cwd: REPO,
  encoding: 'utf8',
  timeout: 300_000,
  env: { ...process.env, NO_COLOR: '1', FLOW_PROJECT_STATUS_ROOTS: '' },
});
if (run.status !== 0) {
  console.error('live scan failed', run.status, run.stderr.slice(0, 300));
  process.exit(1);
}
const live = JSON.parse(run.stdout);
const liveProject = live.projects[0];
const fixtureNormal = (fixtures.scenarios ?? []).find((s) => s.id === 'normal') ?? fixtures.scenarios[0];
const fixtureEnvelope = fixtureNormal.payload ?? fixtureNormal.envelope ?? fixtureNormal;
const fixtureProject = (fixtureEnvelope.projects ?? [])[0] ?? {};
const fixtureDocLike = Object.keys(fixtureProject).sort();
const liveDocLike = Object.keys(liveProject).sort();

const setDiff = (a, b) => a.filter((k) => !b.includes(k));
console.log('# A4V fixture vs live A3 projection — field-level comparison');
console.log('');
console.log('| check | result |');
console.log('|---|---|');
console.log(`| fixture scenario ids | ${(fixtures.scenarios ?? []).map((s) => s.id).join(', ')} |`);
console.log(`| fixture project keys | ${fixtureDocLike.join(', ')} |`);
console.log(`| live project keys | ${liveDocLike.join(', ')} |`);
const added = setDiff(liveDocLike, fixtureDocLike);
const removed = setDiff(fixtureDocLike, liveDocLike);
console.log(`| fields live-only (A3 additions) | ${added.join(', ') || '—'} |`);
console.log(`| fields fixture-only (regressions) | ${removed.join(', ') || '— (no preview field was dropped)'} |`);
const docs = liveProject.documents ?? [];
const counts = { current: 0, expired: 0, unknown: 0 };
for (const d of docs) counts[d.freshness.value] += 1;
const byCat = {};
for (const d of docs) byCat[d.category] = (byCat[d.category] ?? 0) + 1;
console.log(`| live documents[] entries | ${docs.length} (${Object.entries(byCat).map(([k, v]) => k + '=' + v).join(', ')}) |`);
console.log(`| live freshness distribution | current=${counts.current} expired=${counts.expired} unknown=${counts.unknown} |`);
console.log(`| A4V a3Placeholder present | ${fixtures.a3Placeholder ? 'yes (historical; replaced by live documents[])' : 'no'} |`);
console.log(`| A4V normal snapshotId | ${fixtureEnvelope.snapshotId ?? '—'} |`);
console.log(`| live snapshotId | ${live.snapshotId} |`);
const sampleDoc = docs.find((d) => d.category === 'tasks' && /交付-/.test(d.relPath));
console.log(`| sample receipt entry | ${sampleDoc ? `${sampleDoc.relPath} docId=${sampleDoc.docId} freshness=${sampleDoc.freshness.value} locator=${sampleDoc.locator}` : '—'} |`);
