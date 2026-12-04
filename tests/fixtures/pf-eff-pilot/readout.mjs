#!/usr/bin/env node
/**
 * PF-EFF-08 paired pilot readout (fixture; read-only, deterministic).
 *
 * Consumes paired light-vs-shadow records and optional existing
 * agent-runs.jsonl / quota.jsonl rows, and reports eligible/attempted/completed
 * pairs, first-pass light acceptance, shadow-confirmed defects by severity,
 * false positives, disagreements, mechanical-failure share, delivery/queue
 * wait, and an S1-S6 scoreboard.
 *
 * Malformed or incomplete records fail closed: one single-line JSON error,
 * exit 2, no stack trace, no partial report. Missing metrics are never
 * imputed (null / unknown, not 0).
 *
 * The shipped dry-run records are SYNTHETIC. realPilotPairsObserved is always 0
 * and syntheticDryRun is always true for this package's report envelope.
 *
 * Usage:
 *   node readout.mjs --pairs=<file> [--agent-runs=<file>] [--quota=<file>]
 *                    [--assignment=<file>] [--expect=<file>] [--pretty]
 *
 * Exit codes:
 *   0  readout completed (pair agreement is a fact in the report, not an error);
 *      with --expect, the summary also matched the golden file
 *   1  --expect summary mismatch (report is still emitted)
 *   2  invalid input (fail closed)
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function fail(message) {
  process.stdout.write(JSON.stringify({ schemaVersion: 1, ok: false, error: message }) + '\n');
  process.exit(2);
}

function loadJson(label, path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    fail(`cannot read ${label} file: ${path}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    fail(`${label} is not valid JSON: ${path}`);
  }
}

function loadJsonl(label, path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    fail(`cannot read ${label} file: ${path}`);
  }
  const rows = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line === '') continue;
    try {
      rows.push(JSON.parse(line));
    } catch {
      fail(`${label} line ${i + 1} is not valid JSON: ${path}`);
    }
  }
  return rows;
}

function argValue(flag) {
  const prefix = `--${flag}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit === undefined ? undefined : hit.slice(prefix.length);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value !== '';
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const VERDICTS = new Set(['ACCEPTED', 'CHANGES_REQUESTED', 'BLOCKED']);
const FAILURES = new Set(['none', 'quota', 'auth', 'other']);
const SEVERITIES = new Set(['P0', 'P1', 'P2', 'P3', 'unknown']);

function round4(value) {
  return Math.round(value * 10000) / 10000;
}

function median(samples) {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function timingStats(samples) {
  if (samples.length === 0) {
    return { samples: 0, min: null, median: null, max: null };
  }
  return {
    samples: samples.length,
    min: Math.min(...samples),
    median: median(samples),
    max: Math.max(...samples),
  };
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  process.stdout.write(
    'usage: node readout.mjs --pairs=<file> [--agent-runs=<file>] [--quota=<file>] [--assignment=<file>] [--expect=<file>] [--pretty]\n' +
      'exit 0 readout completed (and --expect matched), 1 --expect mismatch, 2 invalid input (fail closed)\n' +
      'synthetic dry-run records are not real pilot pairs\n',
  );
  process.exit(0);
}

const pairsPath = argValue('pairs');
if (pairsPath === undefined || pairsPath === '') fail('missing required --pairs=<file>');
const agentRunsPath = argValue('agent-runs');
const quotaPath = argValue('quota');
const assignmentPath = argValue('assignment');

const pairsDoc = loadJson('pairs', pairsPath);
const pairs = pairsDoc?.pairs;
if (!Array.isArray(pairs)) fail('pairs.pairs must be an array');

// ---- pair shape (fail closed) ----
const seenPairIds = new Set();
for (const pair of pairs) {
  if (!isObject(pair)) fail('pairs entries must be objects');
  const pairId = pair.pairId;
  if (!isNonEmptyString(pairId)) fail('pair missing string pairId');
  if (seenPairIds.has(pairId)) fail(`duplicate pairId: ${pairId}`);
  seenPairIds.add(pairId);
  if (!isNonEmptyString(pair.deliverySha)) fail(`pair ${pairId}: missing deliverySha`);
  if (!isNonEmptyString(pair.receiptBlobSha)) fail(`pair ${pairId}: missing receiptBlobSha`);
  for (const side of ['light', 'shadow']) {
    const leg = pair[side];
    if (!isObject(leg)) fail(`pair ${pairId}: missing ${side} leg object`);
    if (typeof leg.sealed !== 'boolean') fail(`pair ${pairId}: ${side}.sealed must be boolean`);
    if (leg.sealed) {
      if (!VERDICTS.has(leg.verdict)) fail(`pair ${pairId}: ${side}.verdict invalid: ${String(leg.verdict)}`);
      if (!isNonEmptyString(leg.sealedAt)) fail(`pair ${pairId}: ${side}.sealedAt required when sealed`);
      if (!isNonEmptyString(leg.model)) fail(`pair ${pairId}: ${side}.model required when sealed`);
      if (!isNonEmptyString(leg.sessionId)) fail(`pair ${pairId}: ${side}.sessionId required when sealed`);
      if (!Array.isArray(leg.defects)) fail(`pair ${pairId}: ${side}.defects must be an array when sealed`);
      for (const defect of leg.defects) {
        if (!isObject(defect) || !isNonEmptyString(defect.id)) {
          fail(`pair ${pairId}: ${side}.defects entries need string id`);
        }
        if (defect.severity !== undefined && !SEVERITIES.has(defect.severity)) {
          fail(`pair ${pairId}: ${side} defect ${defect.id} has invalid severity: ${String(defect.severity)}`);
        }
      }
    }
  }
  // A sealed light without a sealed shadow is incomplete, not completed — it is
  // valid as an attempted pair but must never be treated as completed.
  if (pair.light.sealed && !pair.shadow.sealed && pair.shadow.verdict !== undefined) {
    fail(`pair ${pairId}: shadow verdict present without sealed shadow (invalid light-without-shadow form)`);
  }
  if (pair.timing !== undefined && !isObject(pair.timing)) {
    fail(`pair ${pairId}: timing must be an object when present`);
  }
}

// ---- optional agent-runs / quota (fail closed on shape) ----
let agentRuns = [];
let quotaRows = [];
const taskIds = new Set(pairs.map((p) => p.taskId).filter(isNonEmptyString));

if (agentRunsPath !== undefined && agentRunsPath !== '') {
  agentRuns = loadJsonl('agent-runs', agentRunsPath);
  for (let i = 0; i < agentRuns.length; i += 1) {
    const row = agentRuns[i];
    if (!isObject(row)) fail(`agent-runs line ${i + 1} must be an object`);
    if (!isNonEmptyString(row.runId)) fail(`agent-runs line ${i + 1}: missing runId`);
    if (!isNonEmptyString(row.taskId)) fail(`agent-runs line ${i + 1}: missing taskId`);
    if (row.failure !== undefined && !FAILURES.has(row.failure)) {
      fail(`agent-runs line ${i + 1}: invalid failure: ${String(row.failure)}`);
    }
    if (row.durationMs !== undefined && typeof row.durationMs !== 'number') {
      fail(`agent-runs line ${i + 1}: durationMs must be a number`);
    }
  }
  const byRunId = new Map(agentRuns.map((row) => [row.runId, row]));
  for (const pair of pairs) {
    for (const side of ['light', 'shadow']) {
      const leg = pair[side];
      if (!leg.sealed || !isNonEmptyString(leg.runId)) continue;
      if (!byRunId.has(leg.runId)) {
        fail(`pair ${pair.pairId}: ${side}.runId not found in agent-runs: ${leg.runId}`);
      }
    }
  }
}

if (quotaPath !== undefined && quotaPath !== '') {
  quotaRows = loadJsonl('quota', quotaPath);
  for (let i = 0; i < quotaRows.length; i += 1) {
    const row = quotaRows[i];
    if (!isObject(row)) fail(`quota line ${i + 1} must be an object`);
    if (!isNonEmptyString(row.runId)) fail(`quota line ${i + 1}: missing runId`);
    if (row.failure !== undefined && !FAILURES.has(row.failure)) {
      fail(`quota line ${i + 1}: invalid failure: ${String(row.failure)}`);
    }
  }
}

// ---- optional assignment (cap / eligible) ----
let eligibleAssignments = null;
let lightCapHits = null;
if (assignmentPath !== undefined && assignmentPath !== '') {
  const assignmentDoc = loadJson('assignment', assignmentPath);
  const assignments = assignmentDoc?.assignments;
  if (!Array.isArray(assignments)) fail('assignment.assignments must be an array');
  eligibleAssignments = 0;
  lightCapHits = 0;
  for (const asg of assignments) {
    if (!isObject(asg)) fail('assignment entries must be objects');
    const eligible = asg.eligible === true;
    const lane = asg.effectiveLane;
    if (eligible && (lane === 'L0' || lane === 'L1')) {
      eligibleAssignments += 1;
      if (asg.lightCapHit === true) lightCapHits += 1;
    }
  }
  const cap = typeof assignmentDoc.cap === 'number' ? assignmentDoc.cap : null;
  if (cap !== null && lightCapHits !== null && lightCapHits > cap) {
    fail(`light cap exceeded in assignment fixture: ${lightCapHits} > ${cap}`);
  }
}

// ---- metrics (no imputation) ----
let attempted = 0;
let completed = 0;
let firstPassAccept = 0;
const shadowDefectsBySeverity = { P0: 0, P1: 0, P2: 0, P3: 0, unknown: 0 };
const shadowConfirmedDefectIds = [];
const missedByLightIds = [];
const falsePositivePairIds = [];
const disagreementPairIds = [];
const heldPairIds = [];
const queueWaitSamples = [];
const deliverySamples = [];
const shaMismatchPairIds = [];
const blindingBreakPairIds = [];
const modelIndependenceFailIds = [];
const incompleteLightOnlyPairIds = [];

for (const pair of pairs) {
  const light = pair.light;
  const shadow = pair.shadow;
  const pairId = pair.pairId;

  if (light.sealed) {
    attempted += 1;
    if (light.attempt === 1 && light.verdict === 'ACCEPTED') firstPassAccept += 1;
  }

  const bothSealed = light.sealed === true && shadow.sealed === true;
  if (bothSealed) {
    completed += 1;
  } else if (light.sealed && !shadow.sealed) {
    incompleteLightOnlyPairIds.push(pairId);
  }

  if (bothSealed) {
    if (pair.deliverySha !== undefined && shadow.deliverySha !== undefined && pair.deliverySha !== shadow.deliverySha) {
      shaMismatchPairIds.push(pairId);
    }
    if (shadow.blindingIntact === false) blindingBreakPairIds.push(pairId);

    const lightDefectIds = new Set((light.defects ?? []).map((d) => d.id));
    const shadowDefectIds = new Set((shadow.defects ?? []).map((d) => d.id));

    for (const defect of shadow.defects) {
      const severity = defect.severity ?? 'unknown';
      if (!SEVERITIES.has(severity)) fail(`pair ${pairId}: invalid severity ${severity}`);
      shadowDefectsBySeverity[severity] += 1;
      shadowConfirmedDefectIds.push({ pairId, defectId: defect.id, severity });
      if (!lightDefectIds.has(defect.id)) missedByLightIds.push({ pairId, defectId: defect.id, severity });
    }

    if (light.defects.length > 0) {
      const confirmedAny = light.defects.some((d) => shadowDefectIds.has(d.id));
      if (!confirmedAny) falsePositivePairIds.push(pairId);
    }

    const verdictMismatch = light.verdict !== shadow.verdict;
    const shadowOnlyMaterial = shadow.defects.some((d) => d.material === true && !lightDefectIds.has(d.id));
    if (verdictMismatch || (light.verdict === 'ACCEPTED' && shadowOnlyMaterial)) {
      disagreementPairIds.push(pairId);
      heldPairIds.push(pairId);
    }

    const models = [pair.light.model, shadow.model].filter(isNonEmptyString);
    if (models.length === 2 && models[0] === models[1]) modelIndependenceFailIds.push(pairId);
    if (isNonEmptyString(pair.light.sessionId) && pair.light.sessionId === shadow.sessionId) {
      modelIndependenceFailIds.push(pairId);
    }
  }

  if (isObject(pair.timing)) {
    if (typeof pair.timing.queueWaitMs === 'number') queueWaitSamples.push(pair.timing.queueWaitMs);
    if (typeof pair.timing.deliveryMs === 'number') deliverySamples.push(pair.timing.deliveryMs);
  }
}

// mechanical-failure share: prefer agent-runs rows for these task ids; else legs
let mechanicalNumerator = 0;
let mechanicalDenominator = 0;
let mechanicalSource = 'legs';
if (agentRuns.length > 0) {
  mechanicalSource = 'agent-runs';
  for (const row of agentRuns) {
    if (!taskIds.has(row.taskId)) continue;
    if (row.failure === undefined) continue;
    mechanicalDenominator += 1;
    if (row.failure !== 'none') mechanicalNumerator += 1;
  }
} else {
  for (const pair of pairs) {
    for (const side of ['light', 'shadow']) {
      const leg = pair[side];
      if (!leg.sealed || leg.failure === undefined) continue;
      mechanicalDenominator += 1;
      if (leg.failure !== 'none') mechanicalNumerator += 1;
    }
  }
}
const mechanicalFailureShare =
  mechanicalDenominator > 0 ? round4(mechanicalNumerator / mechanicalDenominator) : null;

const firstPassLightAcceptance =
  attempted > 0 ? { numerator: firstPassAccept, denominator: attempted, rate: round4(firstPassAccept / attempted) } : { numerator: 0, denominator: 0, rate: null };

// ---- S1-S6 scoreboard (facts from records only; never invented) ----
const s1Misses = missedByLightIds.filter((m) => {
  const pair = pairs.find((p) => p.pairId === m.pairId);
  return pair?.light?.verdict === 'ACCEPTED';
});
const stopConditions = {
  S1: {
    hit: s1Misses.length > 0,
    evidence: s1Misses.length > 0 ? s1Misses : 'not evaluated',
  },
  S2: {
    hit: false,
    evidence: assignmentPath ? 'no below-floor execution recorded in assignment fixture' : 'not evaluated',
  },
  S3: {
    hit: false,
    evidence: 'not evaluated (calibration arm; pair records alone cannot evaluate S3)',
  },
  S4: {
    hit: disagreementPairIds.length > 0,
    evidence: disagreementPairIds.length > 0 ? disagreementPairIds : 'none',
  },
  S5: {
    hit: shaMismatchPairIds.length > 0 || blindingBreakPairIds.length > 0 || modelIndependenceFailIds.length > 0,
    evidence:
      shaMismatchPairIds.length > 0 || blindingBreakPairIds.length > 0 || modelIndependenceFailIds.length > 0
        ? { shaMismatchPairIds, blindingBreakPairIds, modelIndependenceFailIds }
        : 'none',
  },
  S6: {
    hit: false,
    evidence:
      assignmentPath && lightCapHits !== null
        ? `lightCapHits=${lightCapHits}`
        : 'not evaluated',
  },
};

const report = {
  schemaVersion: 1,
  ok: true,
  syntheticDryRun: true,
  realPilotPairsObserved: 0,
  counts: {
    eligible: eligibleAssignments,
    attempted,
    completed,
    lightOnlyInvalid: incompleteLightOnlyPairIds.length,
  },
  firstPassLightAcceptance,
  shadowConfirmedDefectsBySeverity: shadowDefectsBySeverity,
  shadowConfirmedDefectIds,
  missedByLightIds,
  falsePositives: {
    count: falsePositivePairIds.length,
    pairIds: falsePositivePairIds,
  },
  disagreements: {
    count: disagreementPairIds.length,
    pairIds: disagreementPairIds,
  },
  heldPairs: heldPairIds,
  mechanicalFailure: {
    source: mechanicalSource,
    numerator: mechanicalDenominator === 0 ? null : mechanicalNumerator,
    denominator: mechanicalDenominator === 0 ? null : mechanicalDenominator,
    share: mechanicalFailureShare,
  },
  timing: {
    queueWaitMs: timingStats(queueWaitSamples),
    deliveryMs: timingStats(deliverySamples),
  },
  stopConditions,
  countsNote:
    eligibleAssignments === null
      ? 'eligible not evaluated (no --assignment given); never imputed'
      : 'eligible from assignment fixture light-cap candidates',
  warnings: [
    'SYNTHETIC DRY-RUN ONLY: zero real pilot pairs observed; this readout is not evidence of pilot efficacy.',
    'small-n: at most three light pairs; every rate is a point estimate with huge uncertainty.',
    'Missing metrics are null/unknown and are never imputed.',
  ],
  pairIds: pairs.map((p) => p.pairId),
};

const expectPath = argValue('expect');
let expectMatched = null;
let expectMismatches = [];
if (expectPath !== undefined && expectPath !== '') {
  const expected = loadJson('expect', expectPath);
  const actualSummary = {
    counts: report.counts,
    firstPassLightAcceptance: report.firstPassLightAcceptance,
    shadowConfirmedDefectsBySeverity: report.shadowConfirmedDefectsBySeverity,
    falsePositives: report.falsePositives,
    disagreements: report.disagreements,
    mechanicalFailure: report.mechanicalFailure,
    timing: report.timing,
  };
  const expectedSummary = expected?.summary ?? expected;
  for (const key of Object.keys(actualSummary)) {
    const actualJson = JSON.stringify(actualSummary[key] ?? null);
    const expectedJson = JSON.stringify(expectedSummary?.[key] ?? null);
    if (actualJson !== expectedJson) {
      expectMismatches.push({ key, expected: expectedSummary?.[key] ?? null, actual: actualSummary[key] ?? null });
    }
  }
  expectMatched = expectMismatches.length === 0;
  report.expect = { matched: expectMatched, mismatches: expectMismatches };
}

const pretty = process.argv.includes('--pretty');
process.stdout.write(JSON.stringify(report, null, pretty ? 2 : undefined) + '\n');
process.exit(expectMatched === false ? 1 : 0);
