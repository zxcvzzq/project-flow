import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { projectReadiness, type Decision, type ReadySnapshot, type Resource } from '../src/core/ready.ts';
import { parseReadiness } from '../src/commands/ready.ts';

const a = 'a'.repeat(40);
const older = '1'.repeat(40);
const t = '2026-12-18T00:05:00.000Z';
const u = '2026-12-18T00:10:00.000Z';
function base(): ReadySnapshot {
  return { tasks: [{ id: 'A', candidate: a, dependencies: [], resources: [] },
    { id: 'B', candidate: null, dependencies: [], resources: [] },
    { id: 'C', candidate: null, dependencies: ['A'], resources: [] }],
  decisions: [{ task: 'A', candidate: a, status: 'pending-review', observedAt: t, basis: 'fictional review recorded' }],
  activeClaims: [] };
}
const row = (s: ReadySnapshot, id = 'C') => projectReadiness(s).rows.find(r => r.task === id)!;
const accepted = (candidate = a): Decision =>
  ({ task: 'A', candidate, status: 'accepted', observedAt: t, basis: 'fictional decision' });
const codes = (s: ReadySnapshot, id = 'C') => row(s, id).reasons.map(r => r.code);

test('B independently ready with A pending, while C observes a sourced wait', () => {
  const s = base();
  assert.equal(row(s, 'B').status, 'ready');
  assert.equal(row(s).status, 'waiting');
  assert.deepEqual(row(s).reasons, [{ code: 'pending-review', subject: 'A', candidate: a,
    observedAt: t, basis: 'fictional review recorded' }]);
  assert.equal(row(s).waitSince, t);
  s.decisions = [accepted()];
  assert.equal(row(s, 'A').status, 'already-accepted');
  assert.equal(row(s).status, 'ready');
  assert.equal(row(s).waitSince, null);
  assert.equal(projectReadiness(s).authority, 'advisory-only');
});

test('old candidate acceptance is not used for current A or C', () => {
  const s = base();
  s.decisions = [accepted(older)];
  assert.deepEqual(codes(s), ['stale-decision']);
  assert.deepEqual(codes(s, 'A'), ['stale-decision']);
  assert.equal(row(s).waitSince, null);
  s.decisions.push(accepted());
  assert.equal(row(s).status, 'ready');
});

test('missing fact types distinguish absent dependency, OID, and exact decision', () => {
  const s = base();
  s.tasks[2]!.dependencies.push('MISSING');
  s.tasks[0]!.candidate = null;
  assert.deepEqual(codes(s), ['missing-dependency', 'dependency-candidate-unknown']);
  s.tasks[0]!.candidate = a;
  s.decisions = [];
  assert.deepEqual(codes(s), ['missing-dependency', 'decision-missing']);
  assert.equal(row(s).waitSince, null);
});

test('cycles, including self cycles, never appear ready even with accepted facts', () => {
  const s = base();
  s.tasks[0]!.dependencies = ['C'];
  s.tasks[1]!.dependencies = ['B'];
  s.decisions = [accepted()];
  for (const id of ['A', 'B', 'C']) assert.ok(codes(s, id).includes('cycle'));
});

test('accepted direct dependency does not hide invalid deeper graph structure', () => {
  const s = base();
  s.tasks[0]!.dependencies = ['MISSING'];
  s.decisions = [accepted()];
  assert.deepEqual(codes(s), ['missing-dependency']);
  s.tasks[0]!.dependencies = ['B'];
  s.tasks[1]!.dependencies = ['B'];
  assert.deepEqual(codes(s), ['cycle']);
});

test('one exact current candidate with conflicting statuses never gives ready', () => {
  const s = base();
  s.decisions.push(accepted());
  assert.deepEqual(codes(s), ['conflicting-decisions']);
  assert.equal(row(s).waitSince, null);
  const conflicting = row(s);
  s.decisions.reverse();
  assert.deepEqual(conflicting, row(s));
});

test('port/database/critical-section comparisons are literal, typed and observational', () => {
  const s = base();
  const resources: Resource[] = ['port', 'database', 'critical-section'].map(
    kind => ({ kind: kind as Resource['kind'], label: 'fictional-shared' }));
  s.tasks[1]!.resources = resources;
  s.activeClaims = resources.map((resource, i) => ({
    resource, owner: 'OTHER-' + i, observedAt: i === 1 ? t : u, basis: 'fictional claim',
  }));
  s.activeClaims.push({ resource: { kind: 'port', label: 'another-label' }, owner: 'OTHER-IGNORE', observedAt: t, basis: 'fixture' });
  const blockers = row(s, 'B').reasons;
  assert.deepEqual(blockers.map(r => r.resource), resources);
  assert.ok(blockers.every(r => r.code === 'resource-conflict'));
  assert.equal(row(s, 'B').waitSince, t);
  s.activeClaims[0]!.observedAt = null;
  assert.equal(row(s, 'B').waitSince, null);
  s.activeClaims = [];
  assert.equal(row(s, 'B').status, 'ready');
});

test('unknown occupancy is distinct from an observed complete empty list; demands unknown is separate', () => {
  const s = base();
  s.tasks[1]!.resources = null;
  s.activeClaims = null;
  assert.deepEqual(codes(s, 'B'), ['resource-requirements-unknown']);
  s.tasks[1]!.resources = [{ kind: 'port', label: 'fixture' }];
  assert.deepEqual(codes(s, 'B'), ['active-claims-unknown']);
  s.tasks[1]!.resources = [];
  assert.equal(row(s, 'B').status, 'ready');
});

test('without a recorded time projection does not synthesize one; matching candidates require full OID', () => {
  const s = base();
  const d = { ...s.decisions[0]!, observedAt: undefined };
  const good = { schemaVersion: 1, ...s, decisions: [d] };
  const parsed = parseReadiness(good);
  assert.equal(row(parsed).reasons[0]?.observedAt, null);
  assert.equal(row(parsed).waitSince, null);
  assert.throws(() => parseReadiness({ ...good, decisions: [{ ...d, observedAt: '2026-02-31T00:00:00Z' }] }));
  assert.throws(() => parseReadiness({ ...good, decisions: [{ ...d, candidate: 'abc' }] }));
  assert.throws(() => parseReadiness({ ...good, tasks: [s.tasks[0], s.tasks[0]] }));
  assert.throws(() => parseReadiness({ ...good, activeClaims: [{ resource: { kind: 'directory', label: 'fixture' } }] }));
});

test('projection does not mutate its snapshot and resolves repeated wait evidence conservatively', () => {
  const s = base();
  s.decisions.push({ ...s.decisions[0]!, observedAt: u });
  const initial = structuredClone(s);
  assert.equal(row(s).waitSince, null);
  assert.deepEqual(s, initial);
  s.decisions.reverse();
  assert.equal(row(s).reasons[0]?.observedAt, null);
});

test('actual CLI reads only explicit literal data, emits advice, and leaves synthetic files unchanged', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pf-c4-cli-'));
  const s = base();
  const bytes = JSON.stringify({ schemaVersion: 1, ...s });
  writeFileSync(join(dir, 'facts.json'), bytes);
  const file = new URL('../src/cli.ts', import.meta.url);
  const call = (...args: string[]) => spawnSync(process.execPath, [decodeURIComponent(file.pathname), 'ready', ...args],
    { cwd: dir, encoding: 'utf8' });
  const json = call('--why', '--snapshot=facts.json', '--json', '--task=C');
  assert.equal(json.status, 0, json.stderr);
  assert.deepEqual(JSON.parse(json.stdout), { schemaVersion: 1, authority: 'advisory-only', rows: [row(s)] });
  const human = call('--why', '--snapshot=facts.json');
  assert.equal(human.status, 0, human.stderr);
  assert.match(human.stdout, /B: ready/);
  assert.match(human.stdout, /fictional review recorded/);
  assert.equal(call('--why', '--snapshot=facts.json', '--task=ABSENT', '--json').status, 2);
  assert.equal(call('--why', '--snapshot=.', '--json').status, 2);
  assert.equal(call('--why', '--json').status, 2);
  assert.deepEqual(readdirSync(dir), ['facts.json']);
  assert.equal(readFileSync(join(dir, 'facts.json'), 'utf8'), bytes);
});
