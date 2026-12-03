#!/usr/bin/env node
// PF-OBS-01A4V-AUD independent recomputation (auditor-authored evidence tool, read-only).
// Recomputes every snapshotId with the frozen projection, verifies inputDigest/asOf against
// the M1 claims, source pins, a3Placeholder and the declared bad-doc corruption.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { computeSnapshotId } from '../../../../src/core/project-status.ts';

const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const url = (p) => new URL(p, import.meta.url);
const fixtures = JSON.parse(readFileSync(url('../../plans/PF-OBS-01A4V/fixtures.json'), 'utf8'));
const contractText = readFileSync(url('../../../../src/core/project-status.ts'), 'utf8');
const goldenText = readFileSync(url('../../../../tests/fixtures/project-status/golden.json'), 'utf8');

let failures = 0;
const check = (name, actual, ok) => {
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ' = ' + String(actual).slice(0, 120));
  if (!ok) failures += 1;
};

// M1 §2 claims under audit: [asOf, snapshotId, payloadSha256]
const claims = {
  normal: ['2026-12-02T12:00:00.000Z', '3d6dd6778a685fe8', '29d75216668e3efdd86fa8b68de14fbfc5f6bb975b137ab7acd3ece907e57d3f'],
  'known-zero': ['2026-11-28T12:00:00.000Z', '85f238dac6941e3b', '04e6c5b1e889974dd1114c0d883ac90b452b7a8aedcdadf04d2ea36e7316de2c'],
  unknown: ['2026-11-30T00:00:00.000Z', '47678773f0c822d8', '928759a328b013af055aee3facdf1cab3542b1d80035d22e7bdf79f878079282'],
  'partial-budget': ['2026-12-01T12:00:00.000Z', 'f43d7cc4cd1f2fc8', '0d1f4dfec994875298a483ecbd8d8998b06dc3f4a460cc78a20fe0d8a81797a3'],
  'bad-doc': ['2026-12-03T12:00:00.000Z', 'fa1689fcf2e96190', '09ab3a68f24195116b97c6cbb75d9d49add9c08f2c634589054ae75ac40b5775'],
  'entry-unavailable': [null, null, '377d6f5ffbd5da5e26fb7969ace00878e75ab765465601f0f4e9fcd6702f65e0'],
};

check('scenario ids exactly the frozen six', fixtures.scenarios.map((s) => s.id).join(','),
  JSON.stringify(fixtures.scenarios.map((s) => s.id)) === JSON.stringify(Object.keys(claims)));

for (const s of fixtures.scenarios) {
  const [asOf, snap, digest] = claims[s.id];
  const p = s.payload;
  const recomputedDigest = sha256(JSON.stringify(p, null, 2) + '\n');
  check(s.id + ' payloadSha256 == recomputed == M1 claim', recomputedDigest.slice(0, 16),
    recomputedDigest === s.inputDigest.payloadSha256 && recomputedDigest === digest);
  check(s.id + ' asOf: inputDigest == payload == M1 claim', String(s.inputDigest.asOf),
    s.inputDigest.asOf === (p.asOf ?? null) && s.inputDigest.asOf === asOf);
  if (p.ok === true) {
    const recomputedSnap = computeSnapshotId(p.projects, p.evidence, p.diagnostics);
    check(s.id + ' snapshotId == computeSnapshotId(payload) == M1 claim', recomputedSnap,
      recomputedSnap === p.snapshotId && recomputedSnap === snap && s.inputDigest.snapshotId === snap);
  } else {
    check(s.id + ' error envelope exactly {schemaVersion,ok:false,error}', Object.keys(p).sort().join(','),
      Object.keys(p).sort().join(',') === 'error,ok,schemaVersion' && p.ok === false && p.schemaVersion === 1 && typeof p.error === 'string' && p.error.trim().length > 0);
    check(s.id + ' no snapshotId', String(s.inputDigest.snapshotId), s.inputDigest.snapshotId === null && snap === null);
  }
}

const src = fixtures.source;
check('source.setupHead pins fixed setup', src.setupHead, src.setupHead === '12094138c46acd3b71aec7fdf3b571eb14906e8b');
check('source.contractCommit pins A1 contract', src.contractCommit, src.contractCommit === 'eae3c412d25885aa37cfc66925abc7a01e5d67f1');
check('source.planBaseHead', src.planBaseHead, src.planBaseHead === '72bf928d7d0bafecd482a0ebe68460436fb10c22');
check('source.contractFileSha256 == sha256(project-status.ts) == M1', src.contractFileSha256.slice(0, 16),
  src.contractFileSha256 === sha256(contractText) && src.contractFileSha256 === '8f2392076963846b7ccb410604fc8fca84cc50dcdb8f0f3a94b91997094ccf14');
check('source.goldenFixtureSha256 == sha256(golden.json) == M1', src.goldenFixtureSha256.slice(0, 16),
  src.goldenFixtureSha256 === sha256(goldenText) && src.goldenFixtureSha256 === 'b8b713e67cd3055b7cee7d841fe1485c27b805ec459f3355beaaaf4dccfd4128');

const ph = fixtures.a3Placeholder.fact;
check('a3Placeholder is an explicit unknown fact', JSON.stringify(ph),
  ph.value === null && ph.state === 'unknown' && typeof ph.reason === 'string' && ph.reason.includes('A3 未实现') && Array.isArray(ph.evidenceIds) && ph.evidenceIds.length === 0);

const bad = fixtures.scenarios.find((s) => s.id === 'bad-doc');
const ghost = 'ev-prj-a4v00005-ghost-999';
const evIds = new Set(bad.payload.evidence.map((e) => e.id));
const decl = bad.corruption ?? [];
const blocker = bad.payload.projects[0].blockers.value.find((b) => b.source === 'decision');
check('bad-doc corruption declared (single ghost id, snapshotRecomputed)', JSON.stringify(decl.map((c) => c.injectedId)),
  decl.length === 1 && decl[0].injectedId === ghost && decl[0].snapshotRecomputed === true);
check('bad-doc ghost id does NOT resolve in evidence[]', String(evIds.has(ghost)), evIds.has(ghost) === false);
check('bad-doc ghost id present in decision blocker evidenceIds', String(blocker.evidenceIds.includes(ghost)), blocker.evidenceIds.includes(ghost) === true);

console.log(failures === 0 ? 'RECOMPUTE OK' : 'RECOMPUTE FAILED: ' + failures);
process.exit(failures === 0 ? 0 : 1);
