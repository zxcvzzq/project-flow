#!/usr/bin/env node
/**
 * PF-EFF-08-FIX negative-case runner (fixture; read-only, deterministic).
 *
 * Runs every scenario in this directory against ../readout.mjs and asserts the
 * frozen contract: the expected exit code, exactly one line of JSON on stdout,
 * empty stderr (no stack trace, no partial report). Exit-2 cases must name the
 * violated rule in `error`; exit-0 protocol-fact cases must show the expected
 * S1/S5 scoreboard facts. One case per defect closed by PF-EFF-08-FIX C1/C2/C3
 * and by PF-EFF-08-FIX2 C1 (assignment.cap envelope fail-closed) / C2
 * (defect material strictly boolean); the bool-true case is the positive
 * control that the stricter type check must not weaken S1.
 *
 * The expectations below are frozen on purpose: weakening a case here until it
 * passes is the red line this runner exists to guard ("do not weaken a negative
 * case until it passes"). If readout.mjs regresses, this runner goes red first.
 *
 * Exit codes:
 *   0  every case behaved as expected
 *   1  any assertion mismatch (a case stopped failing closed, or a fact vanished)
 *   2  runner setup error (missing readout/fixture) — one-line JSON, no stack
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function setupFail(message) {
  process.stdout.write(JSON.stringify({ schemaVersion: 1, ok: false, error: message }) + '\n');
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const readout = join(here, '..', 'readout.mjs');
const mainPairs = join(here, '..', 'dry-run', 'pairs.json');
if (!existsSync(readout)) setupFail(`cannot read readout file: ${readout}`);
if (!existsSync(mainPairs)) setupFail(`cannot read pairs file: ${mainPairs}`);

const s5Hit = (report, list, pairId) =>
  report?.stopConditions?.S5?.hit === true &&
  Array.isArray(report?.stopConditions?.S5?.evidence?.[list]) &&
  report.stopConditions.S5.evidence[list].includes(pairId);

// Frozen expectations — one per rule closed by this task. Do not edit an
// expectExit / errorIncludes / fact to turn a red case green; fix readout.mjs.
const CASES = [
  {
    name: 'assignment-auditor-assigned',
    pairs: 'main',
    assignment: 'assignment-auditor-assigned.json',
    expectExit: 2,
    errorIncludes: 'assignedBy must be lead',
  },
  {
    name: 'assignment-invalid-verdict',
    pairs: 'main',
    assignment: 'assignment-invalid-verdict.json',
    expectExit: 2,
    errorIncludes: 'verdict must be confirm or veto',
  },
  {
    name: 'assignment-missing-fields',
    pairs: 'main',
    assignment: 'assignment-missing-fields.json',
    expectExit: 2,
    errorIncludes: 'missing pre-build field',
  },
  {
    name: 'assignment-fourth-eligible',
    pairs: 'main',
    assignment: 'assignment-fourth-eligible.json',
    expectExit: 2,
    errorIncludes: 'light cap exceeded',
  },
  {
    name: 'assignment-eligible-outside-light-lane',
    pairs: 'main',
    assignment: 'assignment-eligible-outside-light-lane.json',
    expectExit: 2,
    errorIncludes: 'eligible=true requires effectiveLane in {L0,L1}',
  },
  {
    name: 'assignment-invalid-effective-lane',
    pairs: 'main',
    assignment: 'assignment-invalid-effective-lane.json',
    expectExit: 2,
    errorIncludes: 'effectiveLane invalid',
  },
  {
    name: 'pairs-shadow-sealed-light-unsealed',
    pairs: 'pairs-shadow-sealed-light-unsealed.json',
    expectExit: 2,
    errorIncludes: 'shadow sealed without a sealed light leg',
  },
  {
    name: 'pairs-missing-leg-seal-facts',
    pairs: 'pairs-missing-leg-seal-facts.json',
    expectExit: 2,
    errorIncludes: 'seal missing deliverySha',
  },
  {
    name: 'pairs-seal-mismatch',
    pairs: 'pairs-seal-mismatch.json',
    expectExit: 0,
    fact: (r) => s5Hit(r, 'shaMismatchPairIds', 'PAIR-SM-01'),
  },
  {
    name: 'pairs-s1-nonmaterial-p3',
    pairs: 'pairs-s1-nonmaterial-p3.json',
    expectExit: 0,
    fact: (r) =>
      r?.stopConditions?.S1?.hit === false &&
      r?.stopConditions?.S1?.evidence === 'none' &&
      Array.isArray(r?.missedByLightIds) &&
      r.missedByLightIds.some((m) => m.defectId === 'SYN-DX' && m.material === false),
  },
  {
    name: 'pairs-model-collision',
    pairs: 'pairs-model-collision.json',
    assignment: 'assignment-model-collision.json',
    expectExit: 0,
    fact: (r) => s5Hit(r, 'modelIndependenceFailIds', 'PAIR-MC-01'),
  },
  // PF-EFF-08-FIX2 C1: assignment.cap envelope must fail closed, naming the
  // field, for every invalid shape (and independently of record counts).
  {
    name: 'assignment-cap-string',
    pairs: 'main',
    assignment: 'assignment-cap-string.json',
    expectExit: 2,
    errorIncludes: 'assignment.cap must be a finite non-negative number, got string "3"',
  },
  {
    name: 'assignment-cap-boolean',
    pairs: 'main',
    assignment: 'assignment-cap-boolean.json',
    expectExit: 2,
    errorIncludes: 'assignment.cap must be a finite non-negative number, got boolean true',
  },
  {
    name: 'assignment-cap-null',
    pairs: 'main',
    assignment: 'assignment-cap-null.json',
    expectExit: 2,
    errorIncludes: 'assignment.cap must be a finite non-negative number, got null',
  },
  {
    name: 'assignment-cap-missing',
    pairs: 'main',
    assignment: 'assignment-cap-missing.json',
    expectExit: 2,
    errorIncludes: 'assignment.cap missing',
  },
  {
    name: 'assignment-cap-infinity',
    pairs: 'main',
    assignment: 'assignment-cap-infinity.json',
    expectExit: 2,
    errorIncludes: 'assignment.cap must be a finite non-negative number, got number Infinity',
  },
  {
    name: 'assignment-cap-negative',
    pairs: 'main',
    assignment: 'assignment-cap-negative.json',
    expectExit: 2,
    errorIncludes: 'assignment.cap must be a finite non-negative number, got number -1',
  },
  {
    name: 'assignment-cap-negative-zero-records',
    pairs: 'main',
    assignment: 'assignment-cap-negative-zero.json',
    expectExit: 2,
    errorIncludes: 'assignment.cap must be a finite non-negative number, got number -1',
  },
  // PF-EFF-08-FIX2 C2: defect material must be a required, strictly boolean
  // field; a type slip must fail closed naming the field, never coerce.
  {
    name: 'pairs-material-string-true',
    pairs: 'pairs-material-string-true.json',
    expectExit: 2,
    errorIncludes: 'material must be a boolean, got string "true"',
  },
  {
    name: 'pairs-material-string-false',
    pairs: 'pairs-material-string-false.json',
    expectExit: 2,
    errorIncludes: 'material must be a boolean, got string "false"',
  },
  {
    name: 'pairs-material-number',
    pairs: 'pairs-material-number.json',
    expectExit: 2,
    errorIncludes: 'material must be a boolean, got number 1',
  },
  {
    name: 'pairs-material-null',
    pairs: 'pairs-material-null.json',
    expectExit: 2,
    errorIncludes: 'material must be a boolean, got null',
  },
  {
    name: 'pairs-material-missing',
    pairs: 'pairs-material-missing.json',
    expectExit: 2,
    errorIncludes: 'missing material (required boolean',
  },
  {
    name: 'pairs-material-bool-true',
    pairs: 'pairs-material-bool-true.json',
    expectExit: 0,
    fact: (r) =>
      r?.stopConditions?.S1?.hit === true &&
      Array.isArray(r?.stopConditions?.S1?.evidence) &&
      r.stopConditions.S1.evidence.some((m) => m.defectId === 'SYN-DX' && m.material === true),
  },
];

let failed = 0;
for (const c of CASES) {
  const args = [readout];
  args.push(`--pairs=${c.pairs === 'main' ? mainPairs : join(here, c.pairs)}`);
  if (c.assignment !== undefined) args.push(`--assignment=${join(here, c.assignment)}`);
  const run = spawnSync(process.execPath, args, { encoding: 'utf8' });

  const problems = [];
  if (run.status !== c.expectExit) problems.push(`exit ${String(run.status)} != expected ${c.expectExit}`);
  if (run.stderr !== '') problems.push(`stderr not empty (${run.stderr.length} bytes)`);
  const lines = run.stdout.split('\n').filter((line) => line.trim() !== '');
  let report = null;
  if (lines.length !== 1) {
    problems.push(`stdout had ${lines.length} non-empty lines, expected exactly 1 (single-line JSON)`);
  } else {
    try {
      report = JSON.parse(lines[0]);
    } catch {
      problems.push('stdout line is not valid JSON');
    }
  }
  if (report !== null) {
    if (c.expectExit === 2) {
      if (report.ok !== false) problems.push('ok must be false on exit 2');
      if (typeof report.error !== 'string' || report.error === '') {
        problems.push('error must be a non-empty string on exit 2');
      } else if (!report.error.includes(c.errorIncludes)) {
        problems.push(`error does not name the rule "${c.errorIncludes}"`);
      }
    } else {
      if (report.ok !== true) problems.push('ok must be true on exit 0');
      if (report.syntheticDryRun !== true) problems.push('syntheticDryRun must stay true');
      if (report.realPilotPairsObserved !== 0) problems.push('realPilotPairsObserved must stay 0');
      if (c.fact !== undefined && c.fact(report) !== true) problems.push('expected scoreboard fact missing');
    }
  }

  const detail =
    report !== null && typeof report.error === 'string'
      ? report.error
      : `S1.hit=${String(report?.stopConditions?.S1?.hit)} S5.hit=${String(report?.stopConditions?.S5?.hit)}`;
  process.stdout.write(
    JSON.stringify({
      schemaVersion: 1,
      case: c.name,
      expectExit: c.expectExit,
      exit: run.status,
      ok: problems.length === 0,
      problems,
      detail,
    }) + '\n',
  );
  if (problems.length > 0) failed += 1;
}

process.stdout.write(
  JSON.stringify({
    schemaVersion: 1,
    ok: failed === 0,
    cases: CASES.length,
    failed,
    syntheticDryRun: true,
    realPilotPairsObserved: 0,
  }) + '\n',
);
process.exit(failed === 0 ? 0 : 1);
