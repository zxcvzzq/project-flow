import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const plan = new URL('../../plans/PF-ROUTING-02B0/', import.meta.url);
const failureCodes = [
  'missing_receipt', 'invalid_receipt', 'missing_commit', 'invalid_commit',
  'verification_failed', 'infrastructure_failed',
];
const freezeKeys = [
  'base', 'head', 'committedChanges', 'stagedDiffHash', 'unstagedDiffHash',
  'untracked', 'testsRun', 'verifiedCriteria', 'unverifiedCriteria', 'remaining', 'oldReceipt',
];
const softDeadlines = ['deadline_soft', 'deadline_soft_due_replayed'];
const hardDeadlines = ['deadline_hard', 'deadline_hard_due'];
const minute = 60_000;
const stamp = (event) => Date.parse(event.ts);

function fixtureProblems({ scenarios }) {
  const problems = [];
  for (const { id, events } of scenarios) {
    if (id === 'S5') {
      const confirmed = events.find((event) => event.type === 'process_group_reaped' && event.data.confirmed);
      const frozen = events.find((event) => event.type === 'worktree_frozen');
      const parked = events.find((event) => event.type === 'needs_assignment_entered');
      if (!(confirmed && frozen && parked && confirmed.seq < frozen.seq && frozen.seq < parked.seq)) {
        problems.push('F1 S5: expected confirmed reap < worktree_frozen < needs_assignment');
      }
    }
    if (id === 'S5' || id === 'S8') {
      const frozen = events.find((event) => event.type === 'worktree_frozen');
      const missing = frozen && freezeKeys.filter((key) => !Object.hasOwn(frozen.data, key));
      if (missing?.length) problems.push(`F${id === 'S5' ? 1 : 4} ${id}: missing ${missing.join(', ')}`);
    }
    for (const { data } of events.filter((event) => Object.hasOwn(event.data ?? {}, 'failure'))) {
      const { failure } = data;
      if (failure !== null && !failureCodes.includes(failure)) problems.push(`F2 ${id}: out-of-contract failure ${failure}`);
    }
  }
  return problems;
}

function project({ events }, context, { trackDuplicate = true } = {}) {
  const timeline = [...events].sort((left, right) => stamp(left) - stamp(right) || left.seq - right.seq);
  const seen = new Set();
  let duplicates = 0;
  const unique = timeline.filter((event) => {
    // The JSON trace uses the notification id as the key of repeated transport observations.
    if (event.type === 'notification_redelivered') return true;
    if (seen.has(event.eventId)) {
      if (trackDuplicate) duplicates++;
      return false;
    }
    seen.add(event.eventId);
    return true;
  });
  const ofType = (type) => unique.filter((event) => event.type === type);
  const [submitted] = ofType('job_submitted');
  const [plan] = ofType('plan_frozen');
  assert.ok(submitted && plan);
  assert.equal(ofType('job_submitted').length, 1);
  assert.equal(ofType('plan_frozen').length, 1);

  const starts = ofType('attempt_started');
  const exits = ofType('process_exit');
  const handoffs = ofType('handoff_planned');
  const parks = ofType('needs_assignment_entered');
  const revokes = ofType('write_token_revoked');
  const reaps = ofType('process_group_reaped');
  const freezes = ofType('worktree_frozen');
  const snapshots = ofType('supervisor_snapshot');
  const grants = ofType('extension_granted');
  const proofs = ofType('delivery_verified');
  const records = ofType('terminal_recorded');
  const enqueues = ofType('notification_enqueued');
  const quarantines = ofType('late_artifact_quarantined');
  const before = (left, right) => unique.indexOf(left) < unique.indexOf(right);
  const t0 = Date.parse(context.T0);
  const softAt = t0 + context.estimate.minutes * minute;
  const hardAt = softAt + context.estimate.extensionMinutes * minute;
  const windowMs = Math.min(5, context.estimate.extensionMinutes / 2) * minute;
  const byAttempt = (list, attempt) => list.find((event) => event.attempt === attempt);

  assert.equal(starts.length, new Set(starts.map((event) => event.attempt)).size);
  const softs = unique.filter((event) => softDeadlines.includes(event.type));
  const hards = unique.filter((event) => hardDeadlines.includes(event.type));
  const keys = [...softs, ...hards].map((event) => `${event.attempt}:${softDeadlines.includes(event.type) ? 'soft' : 'hard'}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(grants.length <= plan.data.extensionQuota);
  const firstSoft = starts[0]?.data.softDeadline;
  if (firstSoft) assert.equal(Date.parse(firstSoft), softAt);
  let snapshotCount = 0;
  let extensionCount = 0;
  for (const soft of softs) {
    assert.equal(soft.type === 'deadline_soft' ? stamp(soft) : Date.parse(soft.data.dueSince), softAt);
    const exit = byAttempt(exits, soft.attempt);
    const snapshot = byAttempt(snapshots, soft.attempt);
    const grant = byAttempt(grants, soft.attempt);
    if (exit && stamp(exit) === softAt) {
      assert.ok(byAttempt(proofs, soft.attempt));
      assert.equal(byAttempt(ofType('deadline_decision_recorded'), soft.attempt)?.data.result, 'superseded_by_exit');
      assert.ok(!snapshot && !grant && !byAttempt(revokes, soft.attempt));
      continue;
    }
    assert.ok(snapshot && before(soft, snapshot));
    snapshotCount++;
    const evidence = ofType('progress_reported').filter((event) =>
      event.attempt === soft.attempt && stamp(event) >= stamp(snapshot) - windowMs && before(event, snapshot));
    assert.equal(evidence.length, snapshot.data.validEvidenceCount);
    assert.equal(snapshot.data.extensionQuotaLeft, plan.data.extensionQuota - extensionCount);
    if (snapshot.data.alive && evidence.length && extensionCount < plan.data.extensionQuota) {
      assert.ok(grant && before(snapshot, grant));
      extensionCount++;
      assert.equal(Date.parse(grant.data.hardDeadline), hardAt);
      assert.equal(grant.data.quotaLeftAfter, plan.data.extensionQuota - extensionCount);
    } else {
      assert.ok(!grant && before(snapshot, byAttempt(revokes, soft.attempt)));
    }
  }
  assert.equal(snapshots.length, snapshotCount);
  assert.equal(grants.length, extensionCount);
  for (const hard of hards) {
    assert.equal(stamp(hard), hardAt);
    assert.ok(byAttempt(grants, hard.attempt));
    if (hard.type === 'deadline_hard_due') {
      assert.equal(hard.data.result, 'discarded_run_terminal');
      assert.ok(records[0] && before(records[0], hard));
      assert.ok(!byAttempt(revokes, hard.attempt));
    } else {
      const revoke = byAttempt(revokes, hard.attempt);
      const reap = byAttempt(reaps, hard.attempt);
      const freeze = byAttempt(freezes, hard.attempt);
      assert.ok(revoke && reap?.data.confirmed && freeze && before(hard, revoke) && before(revoke, reap) && before(reap, freeze));
      if (parks[0]) assert.ok(before(freeze, parks[0]));
    }
  }

  assert.equal(handoffs.length, Math.max(0, starts.length - 1));
  for (const start of starts.slice(1)) {
    const old = start.attempt - 1;
    const revoke = byAttempt(revokes, old);
    const reap = byAttempt(reaps, old);
    const exit = byAttempt(exits, old);
    const freeze = byAttempt(freezes, old);
    const handoff = handoffs[old - 1];
    const confirmed = reap?.data.confirmed ? reap : exit;
    assert.ok(revoke && confirmed && freeze && handoff);
    assert.ok(before(revoke, freeze) && before(confirmed, freeze) && before(freeze, handoff) && before(handoff, start));
    assert.equal(start.data.fromBase, freeze.data.base);
    if (reap) assert.ok(before(revoke, reap));
    else assert.ok(before(exit, revoke));
    if (handoff.data.a2SoftDeadline) {
      const fallbackSoft = Date.parse(handoff.data.a2SoftDeadline);
      const budgetCap = Date.parse(handoff.data.totalBudgetCap);
      assert.ok(stamp(byAttempt(exits, start.attempt)) <= fallbackSoft && fallbackSoft <= budgetCap);
      assert.equal(budgetCap, t0 + 60 * minute);
      assert.equal(handoff.data.budgetFormula, '30(a1 软时限)+15(a2 剩余软时限)+15(run 级一次延期)=60 分钟');
    }
  }
  for (const freeze of freezes) {
    for (const key of freezeKeys) assert.ok(Object.hasOwn(freeze.data, key), `freeze missing ${key}`);
    assert.equal(freeze.data.base, context.setupSha);
    for (const { path, sha256 } of freeze.data.untracked) assert.ok(path && sha256);
  }

  const last = starts.at(-1);
  const exit = byAttempt(exits, last?.attempt);
  const proof = byAttempt(proofs, last?.attempt);
  const [park] = parks;
  let finalRunState = 'queued';
  let delivery = { delivered: null, ok: null, failure: null };
  if (last) {
    finalRunState = 'needs_assignment';
    delivery = { delivered: false, ok: false, failure: null };
    if (exit?.data.authSignal) {
      finalRunState = 'stopped_auth';
      Object.assign(delivery, { failure: 'infrastructure_failed', reason: 'auth' });
      assert.equal(starts.length, 1);
    } else if (exit?.data.exitCode === 0 && exit.data.receiptFilePresent === false) {
      delivery.failure = 'missing_receipt';
      assert.equal(park?.data.reason, 'delivery_failed:missing_receipt');
      assert.equal(park.data.autoRedispatch, false);
    } else if (exit?.data.exitCode === 0 && proof?.data.delivered && proof.data.ok) {
      finalRunState = 'succeeded';
      Object.assign(delivery, { delivered: true, ok: true });
      if (starts.length > 1) delivery.deliveredByAttempt = last.attempt;
    } else {
      assert.ok(park);
      if (ofType('process_group_reap_check_failed').length) {
        assert.equal(park.data.reason, 'takeover_unsafe');
        assert.equal(park.data.fallbackStarted, false);
        assert.equal(freezes.length, 0);
      } else {
        assert.equal(park.data.reason, 'candidates_exhausted_after_timeout');
        assert.equal(starts.length, plan.data.chain.length);
      }
      delivery.sealedAttempt = last.attempt;
    }
  }

  const counts = {
    launches: starts.length, attempts: starts.length, outerDispatches: 1 + handoffs.length,
    progressSnapshots: snapshotCount, deadlineDecisions: keys.length, extensionsUsed: extensionCount,
    terminalNotifications: enqueues.length, outboxDeliveries: 0, acks: 0,
    quarantined: quarantines.length, reruns: 0,
  };
  if (duplicates) counts.duplicateEventsIgnored = duplicates;

  for (const item of quarantines) {
    const revoke = byAttempt(revokes, item.attempt);
    assert.ok(revoke && before(revoke, item));
    assert.equal(item.data.deliveredChanged, false);
    assert.equal(item.data.attributionChanged, false);
  }

  const projection = { finalRunState, counts, delivery };
  assert.equal(records.length, finalRunState === 'queued' ? 0 : 1);
  assert.equal(enqueues.length, records.length);
  const [record] = records;
  if (record) {
    assert.equal(record.data.finalState, finalRunState);
    const [enqueue] = enqueues;
    assert.ok(record.txId && record.txId === enqueue.txId);
    const eventId = enqueue.data.notificationEventId;
    const transports = [...ofType('notification_delivered'), ...ofType('notification_redelivered')];
    const acks = ofType('notification_acked');
    assert.ok(transports.every((event) => event.eventId === eventId && before(enqueue, event)));
    assert.ok(acks.every((event) => event.data.notificationEventId === eventId && before(transports[0], event)));
    for (const ack of acks.slice(1)) {
      assert.equal(ack.data.duplicateAck, true);
      assert.equal(ack.data.stateChanged, false);
    }
    counts.outboxDeliveries = transports.length;
    counts.acks = acks.length;
    counts.reruns = transports.filter((event) => event.data?.taskRerun === true).length;
    assert.equal(counts.reruns, 0);
    projection.notification = { eventId, txId: enqueue.txId, atomicWithTerminal: true };
    if (park) {
      assert.equal(enqueue.data.kind ?? (record.data.intervention && 'intervention'), 'intervention');
      if (delivery.failure === null) assert.equal(enqueue.data.reason, park.data.reason);
      projection.notification.kind = 'intervention';
    }
  }
  if (delivery.failure === 'missing_receipt') {
    projection.v1Projection = { exitCode: exit.data.exitCode, failure: 'other', delivered: false, ok: false };
  }
  return projection;
}

function testPerturbations(fixture, projection) {
  const { scenarios, sharedContext } = fixture;
  const get = (id) => structuredClone(scenarios.find((scenario) => scenario.id === id));
  const swap = (events, first, second) => {
    const left = events.find((event) => event.type === first);
    const right = events.find((event) => event.type === second);
    assert.equal(left.ts, right.ts);
    [left.seq, right.seq] = [right.seq, left.seq];
  };

  const tie = get('S4');
  swap(tie.events, 'deadline_soft', 'process_exit');
  assert.deepEqual(project(tie, sharedContext), projection.S4);
  const reorder = get('S5');
  swap(reorder.events, 'notification_delivered', 'late_artifact_quarantined');
  assert.deepEqual(project(reorder, sharedContext), projection.S5);
  const unsafe = get('S8');
  swap(unsafe.events, 'write_token_revoked', 'worktree_frozen');
  assert.throws(() => project(unsafe, sharedContext), assert.AssertionError);

  const duplicate = get('S1');
  duplicate.events.push(duplicate.events.find((event) => event.type === 'delivery_verified'));
  assert.deepEqual(project(duplicate, sharedContext, { trackDuplicate: false }), projection.S1);
  const loss = get('S10');
  const acked = loss.events.filter((event) => event.type === 'notification_acked');
  loss.events = loss.events.filter((event) => !acked.includes(event));
  assert.equal(project(loss, sharedContext).counts.acks, 0);
  loss.events.push(acked[0]);
  const restored = project(loss, sharedContext);
  assert.deepEqual(restored.counts, { ...projection.S10.counts, acks: 1 });
  assert.deepEqual(restored.notification, projection.S10.notification);

  const late = get('S3');
  const quarantine = get('S5').events.find((event) => event.type === 'late_artifact_quarantined');
  late.events.push({ ...quarantine, seq: 20, eventId: 'EV-S3-20' });
  const lateProjection = project(late, sharedContext);
  assert.deepEqual(lateProjection, {
    ...projection.S3, counts: { ...projection.S3.counts, quarantined: 1 },
  });
}

function run() {
  const [override, ...extra] = process.argv.slice(2);
  const contract = readFileSync(new URL('contract.md', plan), 'utf8');
  let fixture;
  try {
    assert.equal(extra.length, 0);
    fixture = JSON.parse(readFileSync(override ?? new URL('events.json', plan), 'utf8'));
  } catch {
    console.error('Invalid fixture file or arguments');
    return 2;
  }
  const problems = fixtureProblems(fixture);
  // Derive valid trajectories before loading the expected output.
  const projection = problems.length === 0 && Object.fromEntries(
    fixture.scenarios.map((scenario) => [scenario.id, project(scenario, fixture.sharedContext)]),
  );
  const expected = JSON.parse(readFileSync(new URL('expected.json', plan), 'utf8'));
  for (const [id, { delivery: { failure } }] of Object.entries(expected.scenarios)) {
    if (failure !== null && !failureCodes.includes(failure)) {
      problems.push(`F2 ${id}: out-of-contract failure ${failure}`);
    }
  }
  if (problems.length) {
    problems.forEach((problem) => console.error(problem));
    return 1;
  }
  assert.match(contract, /T0 \+ minutes/);
  assert.match(contract, /stateVersion.*CAS/);
  assert.match(contract, /outerDispatches/);
  assert.match(contract, /acks.*no-op/);
  assert.deepEqual(fixture.scenarios.map(({ id }) => id), Array.from({ length: 12 }, (_, i) => `S${i}`));
  for (const [id, actual] of Object.entries(projection)) {
    const expectedScenario = expected.scenarios[id];
    const { handCalc, notification, ...comparable } = expectedScenario;
    if (notification) {
      const { deliveryAttempts, ...core } = notification;
      comparable.notification = core;
      if (deliveryAttempts) {
        const source = fixture.scenarios.find((scenario) => scenario.id === id).events;
        const first = source.find((event) => event.type === 'notification_delivered');
        const retry = source.find((event) => event.type === 'notification_redelivered');
        const ack = source.find((event) => event.type === 'notification_acked');
        const hhmm = ({ ts }) => ts.slice(11, 16);
        assert.deepEqual(deliveryAttempts, [
          { ts: hhmm(first), ackReturned: first.data.ackReturned },
          { ts: hhmm(retry), acked: hhmm(ack) },
        ]);
      }
    }
    assert.deepEqual(actual, comparable, id);
    console.log(id, JSON.stringify(actual));
  }
  testPerturbations(fixture, projection);
  console.log('PASS: 12 projections, classification, freeze guards, ordering and replay perturbations');
  return 0;
}

try {
  process.exitCode = run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
