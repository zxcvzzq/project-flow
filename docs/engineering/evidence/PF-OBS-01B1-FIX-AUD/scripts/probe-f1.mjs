// F1 independent re-verification: multi-root cursor snapshot ordering.
// Aud-authored material (4 runs, my own ids/dates); criterion shape: root-id
// order a,b maps to projectId order proj-zzz(a), proj-aaa(b) — reversed.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, summary, runCli, mkRoot, makeEventsRoot, baseDoc, run, sha16, cursorState, noStack, deepEqual, goldExpected, GOLD_AS_OF } from './probe-lib.mjs';

const dirZ = mkRoot('aud-f1-zzz');
const dirA = mkRoot('aud-f1-aaa');
const docZ = baseDoc('proj-zzz', 'Z-probe', [run('r-zz1', 'T-ZZ1', '2026-11-15T00:00:00Z')]);
const docA = baseDoc('proj-aaa', 'A-probe', [
  run('r-aa1', 'T-AA1', '2026-11-16T00:00:00Z'),
  run('r-aa2', 'T-AA2', '2026-11-17T00:00:00Z'),
  run('r-aa3', 'T-AA3', '2026-11-18T00:00:00Z'),
]);
const matZ = makeEventsRoot(dirZ, docZ);
const matA = makeEventsRoot(dirA, docA);
const expectedHash = sha16(Buffer.concat([readFileSync(matA), readFileSync(matZ)])); // proj-aaa bytes first

const envRev = { FLOW_SCORECARD_ROOTS: `a=${dirZ},b=${dirA}`, FLOW_SCORECARD_PAGE: '1' };
const p1 = runCli(['--root=a', '--root=b', `--as-of=${GOLD_AS_OF}`], envRev);
check('F1.1 page1 exit 0', p1.status === 0, `status=${p1.status} ${p1.stderr.slice(0, 200)}`);
check('F1.2 envelope projects ordered by projectId', deepEqual((p1.envelope.projects ?? []).map((p) => p.projectId), ['proj-aaa', 'proj-zzz']), JSON.stringify((p1.envelope.projects ?? []).map((p) => p.projectId)));
check('F1.3 envelope.snapshotId == independent projectId-order sha256(bytesA+bytesB)[0:16]', p1.envelope.snapshotId === expectedHash, `envelope=${p1.envelope.snapshotId} independent=${expectedHash}`);
check('F1.4 nextCursor binds the envelope snapshotId, offset 1', typeof p1.envelope.nextCursor === 'string' && cursorState(p1.envelope.nextCursor).snapshotId === p1.envelope.snapshotId && cursorState(p1.envelope.nextCursor).offset === 1, JSON.stringify(p1.envelope.nextCursor ? cursorState(p1.envelope.nextCursor) : null));

const seen = [...(p1.envelope.evidence ?? []).map((e) => e.id)];
let cursor = p1.envelope.nextCursor;
let walkOk = true;
const details = [];
let pages = 1;
while (typeof cursor === 'string' && pages < 10) {
  const nxt = runCli(['--root=a', '--root=b', `--as-of=${GOLD_AS_OF}`, `--cursor=${cursor}`], envRev);
  pages += 1;
  if (nxt.status !== 0) { walkOk = false; details.push(`page${pages} status=${nxt.status} ${String(nxt.envelope.error?.message ?? nxt.stderr).slice(0, 160)}`); break; }
  if (nxt.envelope.snapshotId !== expectedHash) { walkOk = false; details.push(`page${pages} snapshot drift ${nxt.envelope.snapshotId}`); break; }
  const ids = (nxt.envelope.evidence ?? []).map((e) => e.id);
  if (ids.some((id) => seen.includes(id))) { walkOk = false; details.push(`page${pages} overlaps earlier rows`); break; }
  seen.push(...ids);
  cursor = nxt.envelope.nextCursor;
}
check('F1.5 pagination walk: pages 2..4 exit 0, no false cursor-expired', walkOk, details.join('; ') || `pages=${pages}`);
check('F1.6 walk covers all 4 evidence rows exactly once; final nextCursor null', seen.length === 4 && new Set(seen).size === 4 && cursor === null, `seen=${JSON.stringify(seen)} cursor=${cursor}`);

const envSame = { FLOW_SCORECARD_ROOTS: `a=${dirA},b=${dirZ}`, FLOW_SCORECARD_PAGE: '1' };
const s1 = runCli(['--root=a', '--root=b', `--as-of=${GOLD_AS_OF}`], envSame);
const s2 = typeof s1.envelope.nextCursor === 'string' ? runCli(['--root=a', '--root=b', `--as-of=${GOLD_AS_OF}`, `--cursor=${s1.envelope.nextCursor}`], envSame) : { status: -1 };
check('F1.7 control: root-id order == projectId order, page2 exit 0', s1.status === 0 && s2.status === 0, `s1=${s1.status} s2=${s2.status}`);

const docA2 = baseDoc('proj-aaa', 'A-probe', [...docA.agentRuns, run('r-aa4', 'T-AA4', '2026-11-19T00:00:00Z')]);
writeFileSync(matA, `${JSON.stringify(docA2, null, 2)}\n`);
const stale = runCli(['--root=a', '--root=b', `--as-of=${GOLD_AS_OF}`, `--cursor=${p1.envelope.nextCursor}`], envRev);
check('F1.8 negative control: genuinely changed material still expires the old cursor (exit 2, reason, no stack)', stale.status === 2 && stale.envelope.ok === false && /cursor expired/.test(stale.envelope.error?.message ?? '') && noStack(stale.stdout), `status=${stale.status} msg=${String(stale.envelope.error?.message ?? '').slice(0, 160)}`);

const dirG = mkRoot('aud-f1-gold');
makeEventsRoot(dirG);
const goldBytes = readFileSync(join(dirG, 'docs/engineering/scorecard/events.json'));
const g = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `g=${dirG}` });
check('F1.9 single-root gold snapshotId still e07ac72b6dfc16cd == independent sha256(events bytes)[0:16]', g.status === 0 && g.envelope.snapshotId === 'e07ac72b6dfc16cd' && g.envelope.snapshotId === sha16(goldBytes), `status=${g.status} snapshot=${g.envelope.snapshotId} sha=${sha16(goldBytes)}`);
check('F1.10 gold envelope deep-equals frozen expected.json', deepEqual(g.envelope, goldExpected()));
summary('F1');
