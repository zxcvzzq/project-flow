#!/usr/bin/env node
/**
 * PF-EFF-01 lane rule evaluator (fixture self-check; read-only, deterministic).
 *
 * Recomputes the pre-build lane verdict for every case in cases.json from the
 * decision table in lane-rules.json and compares against the hand-checked
 * expectations. This is the reference implementation the protocol's §2.3
 * describes; PF-EFF-06 may replace it with wired code but must not contradict
 * it. Writes nothing.
 *
 * Exit codes: 0 all expected values reproduced; 1 any mismatch (a mislabeled
 * case or a broken expectation); 2 invalid input (missing file, bad JSON,
 * unknown lane/signal id) — one-line error, never a stack trace.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function fail(message) {
  process.stdout.write(JSON.stringify({ ok: false, error: message }) + '\n');
  process.exit(2);
}

function loadJson(flag, dflt) {
  const arg = process.argv.find((a) => a.startsWith(`--${flag}=`));
  const path = arg ? arg.slice(flag.length + 3) : join(here, dflt);
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    fail(`cannot read ${flag} file: ${path}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    fail(`${flag} is not valid JSON: ${path}`);
  }
}

const rules = loadJson('rules', 'lane-rules.json');
const fixture = loadJson('cases', 'cases.json');

const order = rules.laneOrder;
if (!Array.isArray(order) || order.length === 0) fail('rules.laneOrder missing');
const laneIdx = new Map(order.map((lane, i) => [lane, i]));
const signals = new Map((rules.signals ?? []).map((s) => [s.id, s]));
const maxLane = (...lanes) => lanes.reduce((a, b) => (laneIdx.get(b) > laneIdx.get(a) ? b : a));

/**
 * Guard pattern matcher (fixture grammar, lane-rules.json scopeGuards._note):
 * - exact path: pattern === path
 * - `dir/**`: everything under dir/ — the trailing slash boundary is part of
 *   the match, so `dir/**` never hits a sibling like `dir-archive/x.json`
 *   (asserted by PF-EX-BOUNDARY).
 * - `dir/*`: direct children of dir/ only — the remainder after `dir/` must
 *   not contain another slash (asserted by PF-EX-STAR / PF-EX-STAR-SUB).
 */
function matches(pattern, path) {
  if (pattern.endsWith('/**')) return path.startsWith(pattern.slice(0, -2));
  if (pattern.endsWith('/*')) {
    const prefix = pattern.slice(0, -1);
    return path.startsWith(prefix) && !path.slice(prefix.length).includes('/');
  }
  return pattern === path;
}

function evaluate(c) {
  if (!laneIdx.has(c.claimedLane)) fail(`case ${c.id}: unknown claimedLane ${c.claimedLane}`);
  let floor = 'L0';
  const declared = new Set(c.declaredSignals ?? []);
  const reasonCodes = new Set();
  for (const id of declared) {
    const sig = signals.get(id);
    if (sig === undefined) fail(`case ${c.id}: unknown signal id ${id}`);
    floor = maxLane(floor, sig.floor);
  }
  if (laneIdx.get(floor) > laneIdx.get(c.claimedLane)) reasonCodes.add('SIGNAL-FLOOR');
  const guardMatches = [];
  for (const [signalId, patterns] of Object.entries(rules.scopeGuards ?? {})) {
    if (signalId === '_note') continue;
    const sig = signals.get(signalId);
    if (sig === undefined) fail(`scope guard ${signalId}: unknown signal id`);
    for (const path of c.scopePaths ?? []) {
      for (const pattern of patterns) {
        if (matches(pattern, path)) {
          guardMatches.push({ signal: signalId, pattern, path });
          if (!declared.has(signalId) && laneIdx.get(sig.floor) > laneIdx.get(c.claimedLane)) {
            reasonCodes.add('SCOPE-SIGNAL-MISMATCH');
          }
          floor = maxLane(floor, sig.floor);
        }
      }
    }
  }
  const verdict = laneIdx.get(floor) > laneIdx.get(c.claimedLane) ? 'veto' : 'confirm';
  return {
    id: c.id,
    verdict,
    computedFloor: floor,
    effectiveLane: maxLane(c.claimedLane, floor),
    reasonCodes: [...reasonCodes].sort(),
    scopeGuardMatches: guardMatches.map((g) => `${g.signal}:${g.path}`),
  };
}

if (fixture.schemaVersion !== rules.schemaVersion) fail('schemaVersion mismatch between rules and cases');
const cases = fixture.cases ?? [];
if (cases.length === 0) fail('cases.json has no cases');

let mismatches = 0;
const results = [];
for (const c of cases) {
  if (c.id === undefined || c.expected === undefined) fail(`case missing id or expected: ${JSON.stringify(c).slice(0, 60)}`);
  const computed = evaluate(c);
  const expected = {
    verdict: c.expected.verdict,
    computedFloor: c.expected.computedFloor,
    effectiveLane: c.expected.effectiveLane,
    reasonCodes: [...(c.expected.reasonCodes ?? [])].sort(),
  };
  const agree = ['verdict', 'computedFloor', 'effectiveLane', 'reasonCodes'].every(
    (key) => JSON.stringify(computed[key]) === JSON.stringify(expected[key]),
  );
  if (!agree) {
    mismatches += 1;
    results.push({ id: c.id, ok: false, expected, computed: { verdict: computed.verdict, computedFloor: computed.computedFloor, effectiveLane: computed.effectiveLane, reasonCodes: computed.reasonCodes } });
  } else {
    results.push({ id: c.id, ok: true, verdict: computed.verdict });
  }
}
process.stdout.write(JSON.stringify({
  ok: mismatches === 0,
  schemaVersion: rules.schemaVersion,
  cases: cases.length,
  confirmed: results.filter((r) => r.ok && r.verdict === 'confirm').length,
  vetoed: results.filter((r) => r.ok && r.verdict === 'veto').length,
  mismatches,
  results,
}, null, 2) + '\n');
process.exit(mismatches === 0 ? 0 : 1);
