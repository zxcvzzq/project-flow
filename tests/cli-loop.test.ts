import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

function tempDir(t: { after: (fn: () => void) => void }): string {
  const dir = mkdtempSync(join(tmpdir(), 'pf-cli-loop-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function cli(cwd: string, args: string[]) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}

function parseOut(result: { stdout: string | null }): any {
  return JSON.parse(String(result.stdout));
}

function initArgs(overrides: Record<string, string> = {}): string[] {
  const o = { journal: 'loop.jsonl', loopId: 'loop-1', taskId: 'task-1', builder: 'builder-a', reviewer: 'reviewer-b', ...overrides };
  return ['loop', 'init', `--journal=${o.journal}`, `--loop-id=${o.loopId}`, `--task-id=${o.taskId}`, `--builder=${o.builder}`, `--reviewer=${o.reviewer}`, '--json'];
}

function initLoop(dir: string, overrides: Record<string, string> = {}) {
  const result = cli(dir, initArgs(overrides));
  assert.equal(result.status, 0, String(result.stderr) + String(result.stdout));
  return { result, json: parseOut(result), journal: overrides.journal ?? 'loop.jsonl' };
}

function writeEventFile(dir: string, name: string, event: unknown): string {
  const fileName = `${name}.json`;
  writeFileSync(join(dir, fileName), typeof event === 'string' ? event : JSON.stringify(event));
  return fileName;
}

function record(dir: string, journal: string, name: string, event: unknown) {
  const fileName = writeEventFile(dir, name, event);
  return cli(dir, ['loop', 'record', `--journal=${journal}`, `--event=${fileName}`, '--json']);
}

function recordOk(dir: string, journal: string, name: string, event: unknown): any {
  const result = record(dir, journal, name, event);
  assert.equal(result.status, 0, String(result.stderr) + String(result.stdout));
  assert.equal(String(result.stderr), '');
  return parseOut(result);
}

function status(dir: string, journal = 'loop.jsonl') {
  return cli(dir, ['loop', 'status', `--journal=${journal}`, '--json']);
}

function statusOk(dir: string, journal = 'loop.jsonl'): any {
  const result = status(dir, journal);
  assert.equal(result.status, 0, String(result.stderr) + String(result.stdout));
  return parseOut(result);
}

function bytes(dir: string, journal = 'loop.jsonl'): Buffer {
  return readFileSync(join(dir, journal));
}

function assertExit2(result: { status: number | null; stdout: unknown; stderr: unknown }, code?: string): any {
  assert.equal(result.status, 2, String(result.stderr) + String(result.stdout));
  const out = String(result.stdout);
  assert.equal(out.trim().split('\n').length, 1, out);
  const parsed = JSON.parse(out);
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.ok, false);
  assert.equal(typeof parsed.error?.code, 'string');
  assert.ok(parsed.error.message.length > 0);
  if (code !== undefined) assert.equal(parsed.error.code, code);
  assert.ok(!/\n\s+at\s/.test(out + String(result.stderr)), 'no stack trace');
  return parsed;
}

const E = {
  processExit(eventId: string, exitCode: number | null = 0, extra: Record<string, unknown> = {}) {
    return { schemaVersion: 1, eventId, kind: 'process_exit', sourceRef: 'process:test', exitCode, ...extra };
  },
  delivery(eventId: string, receiptRef = 'receipt:1', extra: Record<string, unknown> = {}) {
    return { schemaVersion: 1, eventId, kind: 'delivery_received', sourceRef: 'inbox:test', receiptRef, ...extra };
  },
  mechanical(eventId: string, outcome: 'pass' | 'fail' = 'pass', reason = 'unit tests ok', extra: Record<string, unknown> = {}) {
    return { schemaVersion: 1, eventId, kind: 'mechanical_check', sourceRef: 'ci:test', outcome, reason, ...extra };
  },
  review(eventId: string, opinion: 'accepted' | 'changes_requested' = 'accepted', reviewer = 'reviewer-b', extra: Record<string, unknown> = {}) {
    return { schemaVersion: 1, eventId, kind: 'review_opinion', sourceRef: 'review:test', reviewer, opinion, ...extra };
  },
  requester(eventId: string, confirmationRef = 'requester:ack:1', extra: Record<string, unknown> = {}) {
    return { schemaVersion: 1, eventId, kind: 'requester_receipt', sourceRef: 'requester:test', confirmationRef, ...extra };
  },
};
const ALL_KINDS = ['process_exit', 'delivery_received', 'mechanical_check', 'review_opinion', 'requester_receipt'] as const;

test('init creates an explicit journal and status exposes an honest initial snapshot', (t) => {
  const dir = tempDir(t);
  const { json } = initLoop(dir);
  const snap = statusOk(dir);
  assert.equal(snap.state, 'awaiting_delivery');
  assert.equal(snap.reason.code, 'awaiting_delivery');
  assert.deepEqual(snap.reason.missingFields, [...ALL_KINDS]);
  assert.deepEqual(snap.loop, {
    loopId: 'loop-1', taskId: 'task-1', builder: 'builder-a', reviewer: 'reviewer-b',
    identity: 'caller-supplied-labels-not-authenticated',
  });
  assert.deepEqual(snap.dispatches, []);
  assert.equal(snap.eventCount, 0);
  for (const kind of ALL_KINDS) {
    assert.deepEqual(snap.evidence[kind], {
      present: false, eventId: null, sourceRef: null, observedAt: null, value: null, missingReason: 'not_recorded',
    });
  }
  assert.equal(json.state, 'awaiting_delivery');
  assert.equal(json.ok, true);
});

test('full accepted path closes only after five separately-recorded facts', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  let snap = recordOk(dir, 'loop.jsonl', 'e1', E.delivery('e1'));
  assert.equal(snap.state, 'awaiting_mechanical');
  assert.equal(snap.evidence.delivery_received.present, true);
  assert.equal(snap.evidence.delivery_received.receiptRef, 'receipt:1');
  snap = recordOk(dir, 'loop.jsonl', 'e2', E.processExit('e2', 0));
  assert.equal(snap.state, 'awaiting_mechanical');
  snap = recordOk(dir, 'loop.jsonl', 'e3', E.mechanical('e3', 'pass'));
  assert.equal(snap.state, 'awaiting_review');
  assert.deepEqual(snap.dispatches, [{ dispatchId: 'loop-1:review:1', kind: 'review', triggerEventId: 'e3' }]);
  snap = recordOk(dir, 'loop.jsonl', 'e4', E.review('e4', 'accepted'));
  assert.equal(snap.state, 'awaiting_requester_receipt');
  assert.equal(snap.reason.code, 'awaiting_requester_receipt');
  assert.deepEqual(snap.reason.missingFields, ['requester_receipt']);
  assert.equal(snap.evidence.requester_receipt.present, false);
  assert.equal(snap.dispatches.length, 1);
  snap = recordOk(dir, 'loop.jsonl', 'e5', E.requester('e5'));
  assert.equal(snap.state, 'closed');
  assert.equal(snap.reason.code, 'closed');
  assert.deepEqual(snap.reason.missingFields, []);
  assert.equal(snap.dispatches.length, 1);
  assert.deepEqual(new Set(ALL_KINDS.map(kind => snap.evidence[kind].eventId)), new Set(['e1', 'e2', 'e3', 'e4', 'e5']));
  for (const kind of ALL_KINDS) {
    assert.equal(snap.evidence[kind].present, true);
    assert.equal(snap.evidence[kind].missingReason, null);
    assert.equal(snap.evidence[kind].sourceRef, snap.evidence[kind].sourceRef.trim());
  }
  assert.equal(snap.evidence.process_exit.value, 0);
  assert.equal(snap.evidence.mechanical_check.value, 'pass');
  assert.equal(snap.evidence.review_opinion.value, 'accepted');
  assert.equal(snap.evidence.requester_receipt.value, 'requester:ack:1');
  assert.equal(snap.evidence.delivery_received.value, 'receipt:1');
  assert.equal(snap.eventCount, 5);
});

test('accepted review never invents requester_receipt, process_exit or closed', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  recordOk(dir, 'loop.jsonl', 'a1', E.delivery('a1'));
  recordOk(dir, 'loop.jsonl', 'a2', E.mechanical('a2', 'pass'));
  const accepted = recordOk(dir, 'loop.jsonl', 'a3', E.review('a3', 'accepted'));
  assert.equal(accepted.state, 'awaiting_requester_receipt');
  assert.equal(accepted.reason.code, 'missing_process_exit');
  assert.deepEqual(accepted.reason.missingFields, ['process_exit', 'requester_receipt']);
  assert.equal(accepted.evidence.process_exit.present, false);
  assert.equal(accepted.evidence.process_exit.value, null);
  assert.equal(accepted.evidence.requester_receipt.present, false);
  assert.equal(accepted.evidence.requester_receipt.value, null);
  const before = bytes(dir);
  const receipt = record(dir, 'loop.jsonl', 'a4', E.requester('a4'));
  assertExit2(receipt, 'missing_process_exit');
  assert.deepEqual(bytes(dir), before);
  const snap = statusOk(dir);
  assert.equal(snap.state, 'awaiting_requester_receipt');
  assert.equal(snap.evidence.requester_receipt.present, false);
  assert.equal(snap.evidence.requester_receipt.eventId, null);
});

test('process_exit may be asserted after accepted review and then requester receipt closes', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  recordOk(dir, 'loop.jsonl', 'p1', E.delivery('p1'));
  recordOk(dir, 'loop.jsonl', 'p2', E.mechanical('p2', 'pass'));
  recordOk(dir, 'loop.jsonl', 'p3', E.review('p3', 'accepted'));
  const exit = recordOk(dir, 'loop.jsonl', 'p4', E.processExit('p4', null));
  assert.equal(exit.state, 'awaiting_requester_receipt');
  assert.equal(exit.reason.code, 'awaiting_requester_receipt');
  assert.equal(exit.evidence.process_exit.present, true);
  assert.equal(exit.evidence.process_exit.exitCode, null);
  assert.equal(exit.evidence.process_exit.value, null);
  assert.deepEqual(exit.reason.missingFields, ['requester_receipt']);
  const closed = recordOk(dir, 'loop.jsonl', 'p5', E.requester('p5'));
  assert.equal(closed.state, 'closed');
  assert.equal(closed.evidence.process_exit.present, true);
  assert.equal(closed.evidence.requester_receipt.present, true);
});

test('changes_requested emits one deterministic rework dispatch and makes the loop terminal', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  recordOk(dir, 'loop.jsonl', 'r1', E.delivery('r1'));
  recordOk(dir, 'loop.jsonl', 'r2', E.mechanical('r2', 'pass'));
  const returned = recordOk(dir, 'loop.jsonl', 'r3', E.review('r3', 'changes_requested'));
  assert.equal(returned.state, 'returned_for_revision');
  assert.equal(returned.reason.code, 'changes_requested');
  assert.deepEqual(returned.dispatches, [
    { dispatchId: 'loop-1:review:1', kind: 'review', triggerEventId: 'r2' },
    { dispatchId: 'loop-1:rework:1', kind: 'rework', triggerEventId: 'r3' },
  ]);
  assert.equal(returned.evidence.requester_receipt.present, false);
  const before = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'r4', E.review('r4', 'accepted')), 'terminal_state');
  assertExit2(record(dir, 'loop.jsonl', 'r5', E.requester('r5')), 'terminal_state');
  assertExit2(record(dir, 'loop.jsonl', 'r6', E.processExit('r6', 1)), 'terminal_state');
  assert.deepEqual(bytes(dir), before);
  const again = recordOk(dir, 'loop.jsonl', 'r3-again', E.review('r3', 'changes_requested'));
  assert.equal(again.action, 'idempotent');
  assert.equal(again.dispatches.length, 2);
  assert.deepEqual(bytes(dir), before);
});

test('mechanical fail blocks without a review dispatch and rejects later events', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  recordOk(dir, 'loop.jsonl', 'f1', E.delivery('f1'));
  const blocked = recordOk(dir, 'loop.jsonl', 'f2', E.mechanical('f2', 'fail', 'typecheck failed'));
  assert.equal(blocked.state, 'blocked');
  assert.equal(blocked.reason.code, 'mechanical_check_failed');
  assert.deepEqual(blocked.dispatches, []);
  assert.equal(blocked.evidence.mechanical_check.outcome, 'fail');
  assert.equal(blocked.evidence.mechanical_check.reason, 'typecheck failed');
  assert.equal(blocked.evidence.review_opinion.present, false);
  const before = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'f3', E.review('f3', 'accepted')), 'terminal_state');
  assertExit2(record(dir, 'loop.jsonl', 'f4', E.processExit('f4', 1)), 'terminal_state');
  assert.deepEqual(bytes(dir), before);
});

test('process_exit is an independent recorded fact and never merges with delivery', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  const exited = recordOk(dir, 'loop.jsonl', 'x1', E.processExit('x1', 7));
  assert.equal(exited.state, 'awaiting_delivery');
  assert.equal(exited.evidence.process_exit.present, true);
  assert.equal(exited.evidence.process_exit.eventId, 'x1');
  assert.equal(exited.evidence.process_exit.exitCode, 7);
  assert.equal(exited.evidence.process_exit.value, 7);
  assert.equal(exited.evidence.delivery_received.present, false);
  assert.equal(exited.evidence.delivery_received.eventId, null);
  assert.equal(exited.evidence.delivery_received.value, null);
  assert.equal(exited.evidence.mechanical_check.present, false);
  assert.equal(exited.evidence.review_opinion.present, false);
  assert.equal(exited.evidence.requester_receipt.present, false);
  assert.equal(exited.dispatches.length, 0);
  const delivered = recordOk(dir, 'loop.jsonl', 'x2', E.delivery('x2', 'receipt:7'));
  assert.equal(delivered.state, 'awaiting_mechanical');
  assert.equal(delivered.evidence.process_exit.eventId, 'x1');
  assert.equal(delivered.evidence.delivery_received.eventId, 'x2');
  assert.notEqual(delivered.evidence.process_exit.sourceRef, delivered.evidence.delivery_received.sourceRef);
});

test('process_exit with null exitCode stays present with a null value', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  const snap = recordOk(dir, 'loop.jsonl', 'n1', E.processExit('n1', null));
  assert.equal(snap.evidence.process_exit.present, true);
  assert.equal(snap.evidence.process_exit.exitCode, null);
  assert.equal(snap.evidence.process_exit.value, null);
  assert.equal(snap.evidence.process_exit.missingReason, null);
  assert.equal(snap.evidence.delivery_received.present, false);
  assert.equal(snap.evidence.delivery_received.missingReason, 'not_recorded');
});

test('out-of-order events and repeated kinds fail closed without writing', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  const fresh = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'o1', E.mechanical('o1', 'pass')), 'out_of_order');
  assertExit2(record(dir, 'loop.jsonl', 'o2', E.review('o2', 'accepted')), 'out_of_order');
  assertExit2(record(dir, 'loop.jsonl', 'o3', E.requester('o3')), 'out_of_order');
  assert.deepEqual(bytes(dir), fresh);
  recordOk(dir, 'loop.jsonl', 'o4', E.processExit('o4', 0));
  const withExit = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'o5', E.processExit('o5', 0)), 'duplicate_kind');
  assert.deepEqual(bytes(dir), withExit);
  recordOk(dir, 'loop.jsonl', 'o6', E.delivery('o6'));
  const afterDelivery = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'o7', E.delivery('o7', 'receipt:2')), 'duplicate_kind');
  assertExit2(record(dir, 'loop.jsonl', 'o8', E.review('o8', 'accepted')), 'out_of_order');
  assert.deepEqual(bytes(dir), afterDelivery);
  recordOk(dir, 'loop.jsonl', 'o9', E.mechanical('o9', 'pass'));
  const afterCheck = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'o10', E.mechanical('o10', 'pass')), 'duplicate_kind');
  assertExit2(record(dir, 'loop.jsonl', 'o11', E.delivery('o11')), 'duplicate_kind');
  assert.deepEqual(bytes(dir), afterCheck);
});

test('same eventId and same content is idempotent across independent Node processes', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  const first = recordOk(dir, 'loop.jsonl', 'i1', E.delivery('same-id', 'receipt:9'));
  assert.equal(first.action, 'recorded');
  const afterFirst = bytes(dir);
  const duplicate = recordOk(dir, 'loop.jsonl', 'i1-copy', E.delivery('same-id', 'receipt:9'));
  assert.equal(duplicate.action, 'idempotent');
  assert.equal(duplicate.eventId, 'same-id');
  assert.equal(duplicate.addedDispatch, null);
  assert.equal(duplicate.eventCount, first.eventCount);
  assert.deepEqual(bytes(dir), afterFirst);
  const check = recordOk(dir, 'loop.jsonl', 'i2', E.mechanical('m-id', 'pass'));
  assert.equal(check.dispatches.length, 1);
  const afterCheck = bytes(dir);
  const checkAgain = recordOk(dir, 'loop.jsonl', 'i2-copy', E.mechanical('m-id', 'pass'));
  assert.equal(checkAgain.action, 'idempotent');
  assert.equal(checkAgain.addedDispatch, null);
  assert.equal(checkAgain.dispatches.length, 1);
  assert.deepEqual(bytes(dir), afterCheck);
});

test('same eventId with different content conflicts and leaves the journal unchanged', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  recordOk(dir, 'loop.jsonl', 'c1', E.delivery('conflict-id', 'receipt:a'));
  const before = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'c2', E.delivery('conflict-id', 'receipt:b')), 'event_conflict');
  assert.deepEqual(bytes(dir), before);
  recordOk(dir, 'loop.jsonl', 'c3', E.processExit('exit-id', 0));
  const afterExit = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'c4', E.processExit('exit-id', 1)), 'event_conflict');
  assert.deepEqual(bytes(dir), afterExit);
  const snap = statusOk(dir);
  assert.equal(snap.evidence.delivery_received.receiptRef, 'receipt:a');
  assert.equal(snap.evidence.process_exit.exitCode, 0);
});

test('restart never repeats review or rework dispatch', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  recordOk(dir, 'loop.jsonl', 's1', E.delivery('s1'));
  const reviewed = recordOk(dir, 'loop.jsonl', 's2', E.mechanical('s2', 'pass'));
  assert.equal(reviewed.dispatches.length, 1);
  const beforeStatus = bytes(dir);
  for (let i = 0; i < 3; i++) {
    const snap = statusOk(dir);
    assert.equal(snap.dispatches.length, 1);
    assert.equal(snap.dispatches[0].dispatchId, 'loop-1:review:1');
  }
  assert.deepEqual(bytes(dir), beforeStatus);
  const again = recordOk(dir, 'loop.jsonl', 's2-again', E.mechanical('s2', 'pass'));
  assert.equal(again.action, 'idempotent');
  assert.equal(again.dispatches.length, 1);
  assert.deepEqual(bytes(dir), beforeStatus);
  recordOk(dir, 'loop.jsonl', 's3', E.review('s3', 'changes_requested'));
  const beforeRework = bytes(dir);
  const afterRestart = statusOk(dir);
  assert.equal(afterRestart.state, 'returned_for_revision');
  assert.equal(afterRestart.dispatches.length, 2);
  assert.equal(afterRestart.dispatches[0].dispatchId, 'loop-1:review:1');
  assert.equal(afterRestart.dispatches[1].dispatchId, 'loop-1:rework:1');
  assert.deepEqual(bytes(dir), beforeRework);
});

test('status is read-only, creates nothing and never adds dispatches', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  recordOk(dir, 'loop.jsonl', 'v1', E.delivery('v1'));
  const before = bytes(dir);
  const listing = readdirSync(dir).sort();
  for (let i = 0; i < 3; i++) statusOk(dir);
  assert.deepEqual(bytes(dir), before);
  assert.deepEqual(readdirSync(dir).sort(), listing);
  const beforeBad = readdirSync(dir).sort();
  const missing = status(dir, 'does-not-exist.jsonl');
  assertExit2(missing, 'journal_missing');
  assert.deepEqual(readdirSync(dir).sort(), beforeBad);
  assert.equal(existsSync(join(dir, 'does-not-exist.jsonl')), false);
});

test('bad journals are rejected without repair, truncation or replacement', (t) => {
  const dir = tempDir(t);
  const header = JSON.stringify({ schemaVersion: 1, record: 'init', loopId: 'loop-1', taskId: 'task-1', builder: 'builder-a', reviewer: 'reviewer-b' });
  const cases: Record<string, string> = {
    empty: '',
    'no-trailing-newline': header,
    'bad-json': header + '\n{oops\n',
    'blank-line': header + '\n\n' + JSON.stringify(E.delivery('j1')) + '\n',
    'out-of-order': header + '\n' + JSON.stringify(E.mechanical('j1')) + '\n',
    'duplicate-event-id': header + '\n' + JSON.stringify(E.delivery('j1')) + '\n' + JSON.stringify(E.delivery('j1')) + '\n',
    'duplicate-kind': header + '\n' + JSON.stringify(E.processExit('j1')) + '\n' + JSON.stringify(E.processExit('j2')) + '\n',
    'unknown-kind': header + '\n' + JSON.stringify({ ...E.delivery('j1'), kind: 'mystery' }) + '\n',
    'bad-header': JSON.stringify({ schemaVersion: 1, record: 'init', loopId: 'loop-1', builder: 'builder-a', reviewer: 'reviewer-b' }) + '\n',
    'not-a-record': JSON.stringify({ schemaVersion: 1, eventId: 'j1' }) + '\n',
  };
  writeFileSync(join(dir, 'valid.json'), JSON.stringify(E.delivery('fresh')));
  for (const [name, content] of Object.entries(cases)) {
    const file = `bad-${name}.jsonl`;
    writeFileSync(join(dir, file), content);
    const before = readFileSync(join(dir, file));
    assertExit2(status(dir, file), 'invalid_journal');
    assertExit2(cli(dir, ['loop', 'record', `--journal=${file}`, '--event=valid.json', '--json']), 'invalid_journal');
    assert.deepEqual(readFileSync(join(dir, file)), before);
  }
});

test('init uses exclusive create and never overwrites an existing file', (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, 'exists.jsonl'), 'already here\n');
  const before = bytes(dir, 'exists.jsonl');
  const result = cli(dir, initArgs({ journal: 'exists.jsonl' }));
  assertExit2(result, 'journal_exists');
  assert.deepEqual(bytes(dir, 'exists.jsonl'), before);
  const fresh = initLoop(dir, { journal: 'created.jsonl' });
  assert.equal(fresh.result.status, 0);
  const lines = bytes(dir, 'created.jsonl').toString('utf8').split('\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[1], '');
  assert.deepEqual(JSON.parse(lines[0]), {
    schemaVersion: 1, record: 'init', loopId: 'loop-1', taskId: 'task-1', builder: 'builder-a', reviewer: 'reviewer-b',
  });
  assert.deepEqual(readdirSync(dir).sort(), ['created.jsonl', 'exists.jsonl']);
});

test('invalid arguments and bad events exit 2 with structured errors and no write', (t) => {
  const dir = tempDir(t);
  const invalidInit: Array<[string, string[]]> = [
    ['missing reviewer', ['loop', 'init', '--journal=no1.jsonl', '--loop-id=l', '--task-id=t', '--builder=b', '--json']],
    ['unknown flag', [...initArgs({ journal: 'no2.jsonl' }), '--bogus=1']],
    ['empty loop id', initArgs({ journal: 'no3.jsonl', loopId: '' })],
    ['whitespace task id', initArgs({ journal: 'no4.jsonl', taskId: '   ' })],
    ['same labels', initArgs({ journal: 'no5.jsonl', builder: 'same', reviewer: 'same' })],
    ['empty journal path', initArgs({ journal: '' })],
  ];
  for (const [label, args] of invalidInit) {
    const result = cli(dir, args);
    assertExit2(result, 'invalid_arguments');
    assert.ok(!result.stderr.includes('    at '), label);
  }
  for (const name of ['no1.jsonl', 'no2.jsonl', 'no3.jsonl', 'no4.jsonl', 'no5.jsonl']) {
    assert.equal(existsSync(join(dir, name)), false, name);
  }
  initLoop(dir);
  const before = bytes(dir);
  assertExit2(cli(dir, ['loop', 'record', '--journal=loop.jsonl', '--json']), 'invalid_arguments');
  assertExit2(cli(dir, ['loop', 'record', '--journal=loop.jsonl', '--event=e.json', '--nope=1', '--json']), 'invalid_arguments');
  assertExit2(cli(dir, ['loop', 'status', '--journal=loop.jsonl', '--extra=1', '--json']), 'invalid_arguments');
  assertExit2(cli(dir, ['loop', 'record', '--journal=loop.jsonl', '--event=absent.json', '--json']), 'event_unreadable');
  writeEventFile(dir, 'bad-json', '{not json');
  assertExit2(cli(dir, ['loop', 'record', '--journal=loop.jsonl', '--event=bad-json.json', '--json']), 'invalid_json');
  const baseEvent = E.processExit('bad-event', 0);
  const without = (key: string) => { const copy: Record<string, unknown> = { ...baseEvent }; delete copy[key]; return copy; };
  const badEvents: Array<[string, unknown, string]> = [
    ['schema version', { ...E.delivery('bad-1'), schemaVersion: 2 }, 'invalid_event'],
    ['missing sourceRef', without('sourceRef'), 'invalid_event'],
    ['blank sourceRef', { ...E.delivery('bad-2'), sourceRef: '   ' }, 'invalid_event'],
    ['blank eventId', { ...E.delivery('bad-3'), eventId: '  ' }, 'invalid_event'],
    ['string exit code', E.processExit('bad-4', '0' as unknown as number), 'invalid_event'],
    ['fractional exit code', E.processExit('bad-5', 1.5), 'invalid_event'],
    ['missing exit code', (() => { const copy: Record<string, unknown> = { ...E.processExit('bad-6', 0) }; delete copy.exitCode; return copy; })(), 'invalid_event'],
    ['unknown kind', { ...E.delivery('bad-7'), kind: 'delivered' }, 'invalid_event'],
    ['missing receiptRef', (() => { const copy: Record<string, unknown> = { ...E.delivery('bad-8') }; delete copy.receiptRef; return copy; })(), 'invalid_event'],
    ['bad mechanical outcome', { ...E.mechanical('bad-9'), outcome: 'maybe' }, 'invalid_event'],
    ['missing mechanical reason', (() => { const copy: Record<string, unknown> = { ...E.mechanical('bad-10') }; delete copy.reason; return copy; })(), 'invalid_event'],
    ['reviewer mismatch', E.review('bad-11', 'accepted', 'someone-else'), 'reviewer_mismatch'],
    ['bad opinion', { ...E.review('bad-12'), opinion: 'rejected' }, 'invalid_event'],
    ['missing confirmationRef', (() => { const copy: Record<string, unknown> = { ...E.requester('bad-13') }; delete copy.confirmationRef; return copy; })(), 'invalid_event'],
    ['bad observedAt', E.delivery('bad-14', 'r', { observedAt: 'yesterday' }), 'invalid_event'],
    ['bad ISO date', E.delivery('bad-15', 'r', { observedAt: '2026-02-30T10:00:00Z' }), 'invalid_event'],
    ['unknown field', E.delivery('bad-16', 'r', { extra: true }), 'invalid_event'],
    ['bad note type', E.delivery('bad-17', 'r', { note: 7 }), 'invalid_event'],
  ];
  for (const [label, event, code] of badEvents) {
    const fileName = 'bad-' + String(Math.abs(hash(label))) + '.json';
    writeFileSync(join(dir, fileName), JSON.stringify(event));
    assertExit2(cli(dir, ['loop', 'record', '--journal=loop.jsonl', `--event=${fileName}`, '--json']), code);
  }
  assert.deepEqual(bytes(dir), before);
});

function hash(text: string): number {
  let value = 0;
  for (const ch of text) value = (value * 31 + ch.codePointAt(0)!) | 0;
  return value;
}

test('help and usage register all three loop subcommands, event kinds and dispatch ids', (t) => {
  const dir = tempDir(t);
  const top = cli(dir, ['help']);
  assert.equal(top.status, 0, String(top.stderr));
  assert.match(top.stdout, /loop\s+Explicit offline event journal/);
  for (const line of ['loop init --journal=<file>', 'loop record --journal=<file>', 'loop status --journal=<file>']) {
    assert.ok(top.stdout.includes(line), line);
  }
  for (const kind of ALL_KINDS) assert.ok(top.stdout.includes(kind), kind);
  const usage = cli(dir, ['loop', '--help']);
  assert.equal(usage.status, 0, String(usage.stderr));
  assert.match(usage.stdout, /Usage: flow loop init --journal=<file>/);
  assert.match(usage.stdout, /Usage: flow loop record --journal=<file>/);
  assert.match(usage.stdout, /Usage: flow loop status --journal=<file>/);
  assert.ok(usage.stdout.includes('<loopId>:review:1'));
  assert.ok(usage.stdout.includes('<loopId>:rework:1'));
  assert.match(usage.stdout, /idempotent/i);
  const bare = cli(dir, ['loop']);
  assert.equal(bare.status, 2);
  assert.match(String(bare.stderr), /Usage: flow loop/);
  assertExit2(cli(dir, ['loop', 'nope', '--json']), 'invalid_arguments');
  assert.deepEqual(readdirSync(dir), []);
});

test('five evidence kinds stay separate and missing entries stay null with a reason', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  let snap = statusOk(dir);
  for (const kind of ALL_KINDS) assert.equal(snap.evidence[kind].present, false);
  snap = recordOk(dir, 'loop.jsonl', 'k1', E.delivery('k1'));
  assert.equal(snap.evidence.delivery_received.present, true);
  for (const kind of ALL_KINDS.filter(kind => kind !== 'delivery_received')) {
    assert.equal(snap.evidence[kind].present, false, kind);
    assert.equal(snap.evidence[kind].value, null, kind);
    assert.equal(snap.evidence[kind].eventId, null, kind);
    assert.equal(snap.evidence[kind].missingReason, 'not_recorded', kind);
  }
  snap = recordOk(dir, 'loop.jsonl', 'k2', E.mechanical('k2', 'pass'));
  assert.equal(snap.evidence.mechanical_check.present, true);
  for (const kind of ALL_KINDS.filter(kind => kind !== 'delivery_received' && kind !== 'mechanical_check')) {
    assert.equal(snap.evidence[kind].present, false, kind);
    assert.equal(snap.evidence[kind].value, null, kind);
  }
  snap = recordOk(dir, 'loop.jsonl', 'k3', E.review('k3', 'accepted'));
  assert.equal(snap.evidence.review_opinion.present, true);
  assert.equal(snap.evidence.requester_receipt.present, false);
  assert.equal(snap.evidence.process_exit.present, false);
  snap = recordOk(dir, 'loop.jsonl', 'k4', E.processExit('k4', 0));
  assert.equal(snap.evidence.process_exit.present, true);
  assert.equal(snap.evidence.requester_receipt.present, false);
  snap = recordOk(dir, 'loop.jsonl', 'k5', E.requester('k5'));
  assert.equal(snap.evidence.requester_receipt.present, true);
  const ids = ALL_KINDS.map(kind => snap.evidence[kind].eventId);
  assert.equal(new Set(ids).size, 5);
  for (const kind of ALL_KINDS) {
    assert.equal(snap.evidence[kind].value == null && kind !== 'process_exit', false, kind);
  }
});

test('observedAt and note are preserved as asserted and never synthesized', (t) => {
  const dir = tempDir(t);
  initLoop(dir);
  const asserted = recordOk(dir, 'loop.jsonl', 't1', E.delivery('t1', 'receipt:t', { observedAt: '2026-12-23T10:00:00+08:00', note: 'caller asserted' }));
  assert.equal(asserted.evidence.delivery_received.observedAt, '2026-12-23T10:00:00+08:00');
  assert.equal(asserted.evidence.delivery_received.note, 'caller asserted');
  const implicit = recordOk(dir, 'loop.jsonl', 't2', E.processExit('t2', 0));
  assert.equal(implicit.evidence.process_exit.observedAt, null);
  assert.equal(implicit.evidence.delivery_received.observedAt, '2026-12-23T10:00:00+08:00');
  const nulled = recordOk(dir, 'loop.jsonl', 't3', E.mechanical('t3', 'pass', 'ok', { observedAt: null }));
  assert.equal(nulled.evidence.mechanical_check.observedAt, null);
});

test('journal is append-only JSONL with explicit records and stable dispatch ids', (t) => {
  const dir = tempDir(t);
  initLoop(dir, { loopId: 'stable-loop' });
  const contents: Buffer[] = [bytes(dir)];
  contents.push((() => { recordOk(dir, 'loop.jsonl', 'j1', E.delivery('j1')); return bytes(dir); })());
  contents.push((() => { recordOk(dir, 'loop.jsonl', 'j2', E.mechanical('j2', 'pass')); return bytes(dir); })());
  contents.push((() => { const snap = recordOk(dir, 'loop.jsonl', 'j3', E.review('j3', 'changes_requested')); assert.equal(snap.dispatches[0].dispatchId, 'stable-loop:review:1'); return bytes(dir); })());
  for (let i = 1; i < contents.length; i++) {
    assert.ok(contents[i].length > contents[i - 1].length);
    assert.deepEqual(contents[i].subarray(0, contents[i - 1].length), contents[i - 1]);
  }
  const lines = bytes(dir).toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line));
  assert.equal(lines.length, 4);
  assert.equal(lines[0].record, 'init');
  assert.equal(lines[0].loopId, 'stable-loop');
  assert.equal(lines[0].schemaVersion, 1);
  for (const line of lines.slice(1)) {
    assert.equal(line.schemaVersion, 1);
    assert.equal(typeof line.eventId, 'string');
    assert.equal(typeof line.kind, 'string');
    assert.equal(typeof line.sourceRef, 'string');
    assert.equal('record' in line, false);
  }
  assert.equal(lines[3].opinion, 'changes_requested');
});

test('reviewer is a caller-supplied label checked only for equality and never authenticated', (t) => {
  const dir = tempDir(t);
  initLoop(dir, { builder: 'builder-a', reviewer: 'reviewer-b' });
  recordOk(dir, 'loop.jsonl', 'l1', E.delivery('l1'));
  recordOk(dir, 'loop.jsonl', 'l2', E.mechanical('l2', 'pass'));
  const before = bytes(dir);
  assertExit2(record(dir, 'loop.jsonl', 'l3', E.review('l3', 'accepted', 'reviewer-c')), 'reviewer_mismatch');
  assert.deepEqual(bytes(dir), before);
  const snap = recordOk(dir, 'loop.jsonl', 'l4', E.review('l4', 'accepted', 'reviewer-b'));
  assert.equal(snap.loop.identity, 'caller-supplied-labels-not-authenticated');
  assert.equal(snap.evidence.review_opinion.reviewer, 'reviewer-b');
});
