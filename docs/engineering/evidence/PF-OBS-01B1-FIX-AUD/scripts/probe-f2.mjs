// F2 independent re-verification: +08:00 config normalization.
// Aud-authored material: 2 in-window runs (one exactly at window.from) + 2 runs
// past the window-end instant (00:30Z and 01:00Z). No --as-of passed.
import { check, summary, runCli, mkRoot, makeEventsRoot, baseDoc, run, diag, card, metric, noStack, deepEqual, GOLD_AS_OF } from './probe-lib.mjs';

const offsetConfig = { asOf: '2026-12-04T08:00:00+08:00', windowFrom: '2026-11-04T08:00:00+08:00', windowTo: '2026-12-04T08:00:00+08:00', rankingMinN: 10, metricPolicyVersion: 'scorecard-metrics.v1' };
const zConfig = { asOf: GOLD_AS_OF, windowFrom: '2026-11-04T00:00:00Z', windowTo: GOLD_AS_OF, rankingMinN: 10, metricPolicyVersion: 'scorecard-metrics.v1' };
const runs = [
  run('r-in1', 'T-IN1', '2026-12-01T00:00:00Z'),
  run('r-in2', 'T-IN2', '2026-11-04T00:00:00Z'),
  run('r-edge1', 'T-EDGE1', '2026-12-04T00:30:00Z'),
  run('r-edge2', 'T-EDGE2', '2026-12-04T01:00:00Z'),
];
const dir = mkRoot('aud-f2');
makeEventsRoot(dir, baseDoc('proj-offset', 'offset-probe', runs, offsetConfig));
const r = runCli(['--root=f'], { FLOW_SCORECARD_ROOTS: `f=${dir}` });
check('F2.1 exit 0 without --as-of (config drives)', r.status === 0, `status=${r.status} ${r.stderr.slice(0, 200)}`);
check('F2.2 envelope.asOf normalized to canonical Z', r.envelope.asOf === GOLD_AS_OF, `asOf=${r.envelope.asOf}`);
const w = r.envelope.projects?.[0]?.window ?? {};
check('F2.3 envelope.window.from/to canonical Z', w.from === '2026-11-04T00:00:00Z' && w.to === GOLD_AS_OF, JSON.stringify(w));
const cov = r.envelope.projects?.[0]?.coverage ?? {};
check('F2.4 coverage.tasksObserved==2 attemptsObserved==2 (at==from in; both edges out)', cov.tasksObserved === 2 && cov.attemptsObserved === 2, JSON.stringify({ tasksObserved: cov.tasksObserved, attemptsObserved: cov.attemptsObserved }));
const d = metric(card(r.envelope, 'MC-1'), 'delivery_rate');
check('F2.5 card delivery denominator==2 numerator==2 (T-IN1,T-IN2)', d?.denominator === 2 && d?.numerator === 2, JSON.stringify(d ? { num: d.numerator, den: d.denominator } : null));
check('F2.6 coverage.tasksObserved == card denominator (envelope self-consistent)', cov.tasksObserved === d?.denominator, `coverage=${cov.tasksObserved} card=${d?.denominator}`);
const oow = diag(r.envelope, 'out_of_window');
check('F2.7 out_of_window discloses exactly the two edge runs', oow !== undefined && deepEqual([...(oow.refs ?? [])].sort(), ['r-edge1', 'r-edge2']), JSON.stringify(oow?.refs));

const dirZ = mkRoot('aud-f2-z');
makeEventsRoot(dirZ, baseDoc('proj-offset', 'offset-probe', runs, zConfig));
const rz = runCli(['--root=f'], { FLOW_SCORECARD_ROOTS: `f=${dirZ}` });
const strip = (e) => { const x = structuredClone(e); delete x.snapshotId; return x; };
check('F2.8 offset config and canonical-Z twin give identical envelopes (snapshotId excepted: raw bytes differ)', rz.status === 0 && deepEqual(strip(r.envelope), strip(rz.envelope)), `twin status=${rz.status}`);

const dirBad = mkRoot('aud-f2-bad');
makeEventsRoot(dirBad, baseDoc('proj-bad', 'bad-probe', runs, { ...offsetConfig, asOf: 'not-a-timestamp' }));
const rb = runCli(['--root=f'], { FLOW_SCORECARD_ROOTS: `f=${dirBad}` });
check('F2.9 negative: unparseable config.asOf rejected exit 2, ok:false, names asOf, no stack', rb.status === 2 && rb.envelope.ok === false && /asOf/.test(rb.envelope.error?.message ?? '') && noStack(rb.stdout), `status=${rb.status} msg=${String(rb.envelope.error?.message ?? '').slice(0, 160)}`);
summary('F2');
