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
 * PF-EFF-08-FIX2 (audit P2 closure, F-02/F-03):
 *   - The assignment ENVELOPE itself is validated: when --assignment is given,
 *     cap must be present and a finite non-negative number. A missing cap, a
 *     non-number cap (string/boolean/null), NaN/Infinity, or a negative cap
 *     fails closed (exit 2) naming assignment.cap; it is never treated as
 *     "cap unset" (the old fail-open: `typeof cap === 'number' ? cap : null`
 *     let a fourth eligible L0/L1 record pass silently).
 *   - Every defect on a sealed leg carries a REQUIRED, strictly-boolean
 *     `material`. A string "true"/"false", a number, null or a missing
 *     material fails closed (exit 2) naming the field; material is never
 *     coerced with Boolean() or compared loosely (the old fail-open: a
 *     string "true" read as non-material and bypassed S1).
 *
 * PF-EFF-08-FIX (audit P1 closure):
 *   - Assignment records are fully validated (16 pre-build fields,
 *     assignedBy=lead, verdict in {confirm,veto}, valid lanes, eligible=true
 *     only in {L0,L1}); the light cap is counted from these record facts, and
 *     the caller-supplied lightCapHit flag is ignored (fail-open removed).
 *   - Each sealed leg carries its own {deliverySha, receiptBlobSha} seal
 *     facts; cross-leg mismatch is an S5 fact in the report, a missing seal
 *     fact on a sealed leg is fail-closed exit 2 (the old dead branch that
 *     compared pair.deliverySha against an always-undefined leg field is gone).
 *   - S1 counts only material shadow-only misses; shadow-sealed-without-light
 *     fails closed; builder/checker models (via assignmentId) must be
 *     pairwise-distinct from light/shadow or S5 fires.
 *   - Negative cases under negative/ assert all of the above; run
 *     `node tests/fixtures/pf-eff-pilot/negative/run.mjs` to reproduce.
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

// Type-preserving one-line value description for fail-closed errors: naming
// only `typeof` would print string "3" and number 3 identically, and the whole
// point of PF-EFF-08-FIX2 is that the TYPE is the violation.
function describeValue(value) {
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  if (typeof value === 'string') return `string ${JSON.stringify(value)}`;
  if (typeof value === 'number') return `number ${String(value)}`;
  if (typeof value === 'boolean') return `boolean ${String(value)}`;
  if (Array.isArray(value)) return 'array';
  return 'object';
}

const VERDICTS = new Set(['ACCEPTED', 'CHANGES_REQUESTED', 'BLOCKED']);
const FAILURES = new Set(['none', 'quota', 'auth', 'other']);
const SEVERITIES = new Set(['P0', 'P1', 'P2', 'P3', 'unknown']);

// PF-EFF-08-FIX C1: assignment records fail closed. The frozen pre-build
// field list is exactly these 16 fields (protocol §1.3; the PF-EFF-08 receipt
// miscounted it as 17). A fixture that declares preBuildCheckRecordFields must
// agree with this list — drift is itself an error, never a silent relaxation.
const PRE_BUILD_FIELDS = [
  'schemaVersion', 'taskId', 'packageBlobSha', 'assignedBy', 'claimedLane',
  'declaredSignals', 'scopeGuardMatches', 'computedFloor', 'verdict', 'reasonCodes',
  'effectiveLane', 'checkerSession', 'checkerModel', 'executorModel', 'decidedAt',
  'bindingCommit',
];
const PRE_BUILD_ARRAY_FIELDS = new Set(['declaredSignals', 'scopeGuardMatches', 'reasonCodes']);
// scopeGuardMatches entries are match objects {pattern, path, signal, floor};
// declaredSignals/reasonCodes entries are plain strings.
const PRE_BUILD_STRING_ARRAY_FIELDS = new Set(['declaredSignals', 'reasonCodes']);
const PRE_BUILD_TEXT_FIELDS = PRE_BUILD_FIELDS.filter(
  (f) => f !== 'schemaVersion' && !PRE_BUILD_ARRAY_FIELDS.has(f),
);
const LANES = new Set(['L0', 'L1', 'L2', 'L3']);
const LIGHT_LANES = new Set(['L0', 'L1']);
const PRE_BUILD_VERDICTS = new Set(['confirm', 'veto']);

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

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
  // PF-EFF-08-FIX C3: pairs must be traceable to an assignment record so the
  // builder/checker model cross-check can run (when --assignment is supplied).
  if (!isNonEmptyString(pair.assignmentId)) fail(`pair ${pairId}: missing assignmentId`);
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
      // PF-EFF-08-FIX C2: every sealed leg carries its own seal facts
      // {deliverySha, receiptBlobSha}; the cross-leg comparison below is only
      // machine-checkable because these fields are required here, not assumed.
      if (!isNonEmptyString(leg.deliverySha)) fail(`pair ${pairId}: ${side} seal missing deliverySha (required seal fact)`);
      if (!isNonEmptyString(leg.receiptBlobSha)) fail(`pair ${pairId}: ${side} seal missing receiptBlobSha (required seal fact)`);
      if (!Array.isArray(leg.defects)) fail(`pair ${pairId}: ${side}.defects must be an array when sealed`);
      for (const defect of leg.defects) {
        if (!isObject(defect) || !isNonEmptyString(defect.id)) {
          fail(`pair ${pairId}: ${side}.defects entries need string id`);
        }
        if (defect.severity !== undefined && !SEVERITIES.has(defect.severity)) {
          fail(`pair ${pairId}: ${side} defect ${defect.id} has invalid severity: ${String(defect.severity)}`);
        }
        // PF-EFF-08-FIX2 C2: material is required and strictly boolean on every
        // defect of a sealed leg. The old code only read `defect.material ===
        // true`, so a string "true" counted as non-material and a real
        // shadow-only material miss bypassed S1 (audit F-03). Absent no longer
        // "means false" (that was pair-protocol.json's old defectFieldsNote):
        // absence is malformed input and fails closed, naming the field.
        if (defect.material === undefined) {
          fail(`pair ${pairId}: ${side} defect ${defect.id} missing material (required boolean: true or false)`);
        }
        if (typeof defect.material !== 'boolean') {
          fail(
            `pair ${pairId}: ${side} defect ${defect.id} material must be a boolean, got ${describeValue(defect.material)} ` +
              '(material is never coerced)',
          );
        }
      }
    }
  }
  // A sealed light without a sealed shadow is incomplete, not completed — it is
  // valid as an attempted pair but must never be treated as completed.
  if (pair.light.sealed && !pair.shadow.sealed && pair.shadow.verdict !== undefined) {
    fail(`pair ${pairId}: shadow verdict present without sealed shadow (invalid light-without-shadow form)`);
  }
  // PF-EFF-08-FIX C3: the mirror form must also fail closed — the shadow may
  // only start after the light verdict is sealed (protocol §2.4), so a sealed
  // shadow without a sealed light is protocol-invalid, never silently dropped.
  if (pair.shadow.sealed && !pair.light.sealed) {
    fail(`pair ${pairId}: shadow sealed without a sealed light leg (invalid shadow-without-light form)`);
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

// ---- optional assignment (cap / eligible; PF-EFF-08-FIX C1: fail closed) ----
// The old block accepted any object and counted the cap from the caller-supplied
// `lightCapHit` flag — a malformed or fourth eligible record passed silently.
// Now: every record must carry the 16 pre-build fields with sane types,
// assignedBy=lead, verdict in {confirm,veto}, a valid effectiveLane, and
// eligible=true only inside {L0,L1}. The cap is counted from these record
// facts; `lightCapHit` is ignored entirely and never gates anything.
let eligibleAssignments = null;
let assignmentCap = null;
let assignmentById = null;
if (assignmentPath !== undefined && assignmentPath !== '') {
  const assignmentDoc = loadJson('assignment', assignmentPath);
  const assignments = assignmentDoc?.assignments;
  if (!Array.isArray(assignments)) fail('assignment.assignments must be an array');
  // PF-EFF-08-FIX2 C1 (audit F-02): the cap is part of the envelope contract,
  // validated up front, independent of record counts. The old code did
  // `assignmentCap = typeof cap === 'number' ? cap : null` and skipped the cap
  // check when null — so a string "3", a boolean, null, NaN/Infinity, a missing
  // cap or a negative cap left assignmentCap unset and a fourth eligible L0/L1
  // record exited 0. When --assignment is given, cap must be a finite
  // non-negative number; anything else is a single-line exit-2 error naming
  // assignment.cap. (NaN has no JSON representation; the Number.isFinite guard
  // covers it defensively, and 1e999 parses to Infinity in real JSON.)
  if (assignmentDoc.cap === undefined) {
    fail('assignment.cap missing: when --assignment is given, cap must be a finite non-negative number');
  }
  if (typeof assignmentDoc.cap !== 'number') {
    fail(`assignment.cap must be a finite non-negative number, got ${describeValue(assignmentDoc.cap)}`);
  }
  if (!Number.isFinite(assignmentDoc.cap)) {
    fail(`assignment.cap must be a finite non-negative number, got ${describeValue(assignmentDoc.cap)}`);
  }
  if (assignmentDoc.cap < 0) {
    fail(`assignment.cap must be a finite non-negative number, got ${describeValue(assignmentDoc.cap)}`);
  }
  const declaredFields = assignmentDoc.preBuildCheckRecordFields;
  if (declaredFields !== undefined) {
    if (!isStringArray(declaredFields)) fail('assignment.preBuildCheckRecordFields must be an array of strings');
    const declaredKey = [...declaredFields].sort().join(',');
    const frozenKey = [...PRE_BUILD_FIELDS].sort().join(',');
    if (declaredKey !== frozenKey) {
      fail('assignment.preBuildCheckRecordFields drifted from the frozen 16 pre-build fields');
    }
  }
  eligibleAssignments = 0;
  // Validated above: with --assignment given, cap is always a finite
  // non-negative number here (assignmentCap stays null only when no
  // assignment file is supplied at all).
  assignmentCap = assignmentDoc.cap;
  assignmentById = new Map();
  for (let i = 0; i < assignments.length; i += 1) {
    const asg = assignments[i];
    if (!isObject(asg)) fail(`assignment #${i + 1}: entries must be objects`);
    if (!isNonEmptyString(asg.assignmentId)) fail(`assignment #${i + 1}: missing assignmentId`);
    const label = `assignment ${asg.assignmentId}`;
    if (assignmentById.has(asg.assignmentId)) fail(`duplicate assignmentId: ${asg.assignmentId}`);
    for (const field of PRE_BUILD_FIELDS) {
      if (asg[field] === undefined) fail(`${label}: missing pre-build field: ${field}`);
    }
    if (typeof asg.schemaVersion !== 'number') fail(`${label}: schemaVersion must be a number`);
    for (const field of PRE_BUILD_TEXT_FIELDS) {
      if (!isNonEmptyString(asg[field])) fail(`${label}: ${field} must be a non-empty string`);
    }
    for (const field of PRE_BUILD_ARRAY_FIELDS) {
      if (!Array.isArray(asg[field])) fail(`${label}: ${field} must be an array`);
    }
    for (const field of PRE_BUILD_STRING_ARRAY_FIELDS) {
      if (!isStringArray(asg[field])) fail(`${label}: ${field} must be an array of strings`);
    }
    for (const match of asg.scopeGuardMatches) {
      if (!isObject(match)) fail(`${label}: scopeGuardMatches entries must be objects`);
    }
    if (asg.assignedBy !== 'lead') fail(`${label}: assignedBy must be lead, got ${String(asg.assignedBy)}`);
    if (!LANES.has(asg.claimedLane)) fail(`${label}: claimedLane invalid: ${String(asg.claimedLane)}`);
    if (!LANES.has(asg.computedFloor)) fail(`${label}: computedFloor invalid: ${String(asg.computedFloor)}`);
    if (!PRE_BUILD_VERDICTS.has(asg.verdict)) fail(`${label}: verdict must be confirm or veto, got ${String(asg.verdict)}`);
    if (!LANES.has(asg.effectiveLane)) fail(`${label}: effectiveLane invalid: ${String(asg.effectiveLane)}`);
    if (typeof asg.eligible !== 'boolean') fail(`${label}: eligible must be a boolean`);
    if (asg.eligible === true && !LIGHT_LANES.has(asg.effectiveLane)) {
      fail(`${label}: eligible=true requires effectiveLane in {L0,L1}, got ${asg.effectiveLane}`);
    }
    if (asg.eligible === true && LIGHT_LANES.has(asg.effectiveLane)) eligibleAssignments += 1;
    assignmentById.set(asg.assignmentId, asg);
  }
  if (assignmentCap !== null && eligibleAssignments > assignmentCap) {
    fail(
      `light cap exceeded: ${eligibleAssignments} eligible L0/L1 records > cap ${assignmentCap} ` +
        '(counted from record facts; lightCapHit flags are ignored)',
    );
  }
}

// PF-EFF-08-FIX C3: pairs must reference an existing assignment record.
if (assignmentById !== null) {
  for (const pair of pairs) {
    const rec = assignmentById.get(pair.assignmentId);
    if (rec === undefined) {
      fail(`pair ${pair.pairId}: assignmentId not found in assignment fixture: ${pair.assignmentId}`);
    }
    if (isNonEmptyString(pair.taskId) && pair.taskId !== rec.taskId) {
      fail(
        `pair ${pair.pairId}: taskId ${pair.taskId} does not match ` +
          `assignment ${pair.assignmentId} taskId ${rec.taskId}`,
      );
    }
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
    // PF-EFF-08-FIX C2: real cross-seal check. The old branch compared
    // pair.deliverySha against shadow.deliverySha — a field the leg schema never
    // required, so it was always undefined and the check was dead (silent pass).
    // Both legs must now carry seal facts (validated above); any leg bound to a
    // different {deliverySha, receiptBlobSha} than the pair-level binding —
    // equivalently light ≠ shadow — is recorded as an S5 seal mismatch.
    const sealMismatch =
      light.deliverySha !== pair.deliverySha ||
      light.receiptBlobSha !== pair.receiptBlobSha ||
      shadow.deliverySha !== pair.deliverySha ||
      shadow.receiptBlobSha !== pair.receiptBlobSha;
    if (sealMismatch) shaMismatchPairIds.push(pairId);
    if (shadow.blindingIntact === false) blindingBreakPairIds.push(pairId);

    const lightDefectIds = new Set((light.defects ?? []).map((d) => d.id));
    const shadowDefectIds = new Set((shadow.defects ?? []).map((d) => d.id));

    for (const defect of shadow.defects) {
      const severity = defect.severity ?? 'unknown';
      if (!SEVERITIES.has(severity)) fail(`pair ${pairId}: invalid severity ${severity}`);
      shadowDefectsBySeverity[severity] += 1;
      shadowConfirmedDefectIds.push({ pairId, defectId: defect.id, severity });
      // PF-EFF-08-FIX C3: record the material flag so S1 can count only
      // material misses; the metric itself (misses by light) stays complete.
      if (!lightDefectIds.has(defect.id)) {
        missedByLightIds.push({ pairId, defectId: defect.id, severity, material: defect.material === true });
      }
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

    // PF-EFF-08-FIX C3: independence is checked across ALL four models that
    // touched this delivery — builder (executorModel) and pre-build checker
    // (checkerModel) resolved via the pair's assignmentId, plus light and
    // shadow. Any collision among them is S5 ("independence cannot be shown").
    const models = [light.model, shadow.model].filter(isNonEmptyString);
    if (assignmentById !== null) {
      const rec = assignmentById.get(pair.assignmentId);
      models.push(rec.executorModel, rec.checkerModel);
    }
    if (new Set(models).size !== models.length) modelIndependenceFailIds.push(pairId);
    if (isNonEmptyString(light.sessionId) && light.sessionId === shadow.sessionId) {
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
// PF-EFF-08-FIX C3: S1 counts only MATERIAL in-scope contradictions. The old
// filter let any severity through, so a non-material P3 missed by an accepted
// light run triggered S1 — the audit's fail-open finding. Non-material misses
// remain visible in missedByLightIds; they are report facts, not stop conditions.
const s1Misses = missedByLightIds.filter((m) => {
  if (m.material !== true) return false;
  const pair = pairs.find((p) => p.pairId === m.pairId);
  return pair?.light?.verdict === 'ACCEPTED';
});
const stopConditions = {
  S1: {
    hit: s1Misses.length > 0,
    evidence: s1Misses.length > 0 ? s1Misses : 'none',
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
    // The cap is counted from record facts (eligible=true ∧ effectiveLane in
    // {L0,L1}); exceeding it fails closed before this report exists, so a
    // shipped report can only ever show S6 as "within cap".
    hit: false,
    evidence:
      assignmentPath && eligibleAssignments !== null
        ? `eligibleL0L1Records=${eligibleAssignments} cap=${assignmentCap === null ? 'unset' : assignmentCap} (counted from records; lightCapHit flags ignored)`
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
      : 'eligible = assignment records with eligible=true and effectiveLane in {L0,L1}; cap counted from record facts, not lightCapHit flags',
  warnings: [
    'SYNTHETIC DRY-RUN ONLY: zero real pilot pairs observed; this readout is not evidence of pilot efficacy.',
    assignmentCap === null
      ? 'small-n: at most three light pairs (protocol cap; assignment fixture not supplied); every rate is a point estimate with huge uncertainty.'
      : `small-n: at most ${assignmentCap} light pairs; every rate is a point estimate with huge uncertainty.`,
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
