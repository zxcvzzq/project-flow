#!/usr/bin/env node
/**
 * PF-EFF-01-FIX-AUD independent recompute (auditor-written, not copied from
 * self-check.mjs). Re-derives every case verdict from the lane-rules decision
 * table with an independently implemented guard matcher (prefix+remainder
 * split instead of the delivered startsWith form) and compares against the
 * hand-checked expectations. Read-only; writes nothing.
 *
 * --semantics=conditional   delivered §2.3 step 2: SCOPE-SIGNAL-MISMATCH only
 *                           when an undeclared matched guard's floor is
 *                           strictly higher than the claimed lane (default).
 * --semantics=unconditional pre-fix prose literal (audit F1): any undeclared
 *                           guard match fires the code. Used to reproduce the
 *                           original contradiction as a red step.
 *
 * Exit: 0 all expectations reproduced; 1 any mismatch; 2 invalid input
 * (one-line JSON error, never a stack trace).
 */
import { readFileSync } from 'node:fs';

function die(msg) {
  process.stdout.write(JSON.stringify({ ok: false, error: msg }) + '\n');
  process.exit(2);
}
function arg(name, dflt) {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : dflt;
}
function load(path) {
  let t;
  try { t = readFileSync(path, 'utf8'); } catch { die(`cannot read ${path}`); }
  try { return JSON.parse(t); } catch { die(`not valid JSON: ${path}`); }
}

const rules = load(arg('rules', 'tests/fixtures/pf-eff-lane/lane-rules.json'));
const fixture = load(arg('cases', 'tests/fixtures/pf-eff-lane/cases.json'));
const semantics = arg('semantics', 'conditional');
if (!['conditional', 'unconditional'].includes(semantics)) die(`unknown semantics ${semantics}`);
if (!Array.isArray(rules.laneOrder) || rules.laneOrder.length === 0) die('rules.laneOrder missing');
if (fixture.schemaVersion !== rules.schemaVersion) die('schemaVersion mismatch');

const rank = new Map(rules.laneOrder.map((l, i) => [l, i]));
const sigFloor = new Map((rules.signals ?? []).map((s) => [s.id, s.floor]));
function r(lane, ctx) {
  if (!rank.has(lane)) die(`${ctx}: unknown lane ${lane}`);
  return rank.get(lane);
}
const higher = (a, b) => rank.get(a) > rank.get(b);
const maxLane = (lanes) => lanes.reduce((a, b) => (higher(b, a) ? b : a));

// Independent matcher: derive the directory prefix, then inspect the remainder.
function guardHit(pattern, path) {
  if (pattern.endsWith('/**')) {
    const dir = pattern.slice(0, -3);
    return path.startsWith(dir + '/');
  }
  if (pattern.endsWith('/*')) {
    const dir = pattern.slice(0, -2);
    if (!path.startsWith(dir + '/')) return false;
    const rest = path.slice(dir.length + 1);
    return rest.length > 0 && !rest.includes('/');
  }
  return pattern === path;
}

function evaluate(c) {
  if (!c.id || !c.expected) die(`case missing id/expected: ${JSON.stringify(c).slice(0, 60)}`);
  r(c.claimedLane, `case ${c.id}`);
  const declared = new Set(c.declaredSignals ?? []);
  for (const id of declared) if (!sigFloor.has(id)) die(`case ${c.id}: unknown signal ${id}`);
  const reasons = new Set();
  const declaredFloor = maxLane(['L0', ...[...declared].map((id) => sigFloor.get(id))]);
  if (higher(declaredFloor, c.claimedLane)) reasons.add('SIGNAL-FLOOR');
  const hits = [];
  let guardFloor = 'L0';
  for (const [sig, patterns] of Object.entries(rules.scopeGuards ?? {})) {
    if (sig === '_note') continue;
    if (!sigFloor.has(sig)) die(`guard ${sig}: unknown signal`);
    for (const p of c.scopePaths ?? []) {
      for (const pat of patterns) {
        if (!guardHit(pat, p)) continue;
        hits.push(`${sig}:${p}`);
        guardFloor = maxLane([guardFloor, sigFloor.get(sig)]);
        const fires = semantics === 'unconditional'
          ? !declared.has(sig)
          : !declared.has(sig) && higher(sigFloor.get(sig), c.claimedLane);
        if (fires) reasons.add('SCOPE-SIGNAL-MISMATCH');
      }
    }
  }
  const floor = maxLane([declaredFloor, guardFloor]);
  return {
    id: c.id,
    verdict: higher(floor, c.claimedLane) ? 'veto' : 'confirm',
    computedFloor: floor,
    effectiveLane: maxLane([c.claimedLane, floor]),
    reasonCodes: [...reasons].sort(),
    scopeGuardMatches: hits.sort(),
  };
}

const cases = fixture.cases ?? [];
if (cases.length === 0) die('no cases');
let mismatches = 0;
const results = [];
for (const c of cases) {
  const got = evaluate(c);
  const want = {
    verdict: c.expected.verdict,
    computedFloor: c.expected.computedFloor,
    effectiveLane: c.expected.effectiveLane,
    reasonCodes: [...(c.expected.reasonCodes ?? [])].sort(),
  };
  const ok = ['verdict', 'computedFloor', 'effectiveLane', 'reasonCodes']
    .every((k) => JSON.stringify(got[k]) === JSON.stringify(want[k]));
  if (!ok) mismatches++;
  results.push(ok ? { id: c.id, ok: true, verdict: got.verdict } : { id: c.id, ok: false, expected: want, computed: got });
}
process.stdout.write(JSON.stringify({ ok: mismatches === 0, semantics, cases: cases.length, mismatches, results }, null, 2) + '\n');
process.exit(mismatches === 0 ? 0 : 1);
