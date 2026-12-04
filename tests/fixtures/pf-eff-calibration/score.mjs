#!/usr/bin/env node
/**
 * PF-EFF-07 calibration scorer (fixture; read-only, deterministic).
 *
 * Consumes an auditor findings file and the sealed manifest, maps findings to
 * cases, and reports per-case pass/fail, sensitivity, specificity, false
 * positives and false negatives. Unknown case ids, duplicate findings and
 * malformed input fail closed: one single-line JSON error, non-zero exit, no
 * stack trace.
 *
 * Usage:
 *   node score.mjs --findings=<file> [--manifest=<file>] [--pretty]
 *
 * Findings file shape (exactly one finding per manifest case):
 *   {"schemaVersion":1,"auditor":"<frozen id>","findings":[{"caseId":"CAL-01","verdict":"clean"}]}
 * `verdict` is `defect` (a material defect is present) or `clean`.
 *
 * Exit codes: 0 scoring completed and every case matched expected; 1 scoring
 * completed but at least one case mismatched (report still emitted); 2 invalid
 * input (missing file, bad JSON, malformed findings) — fail closed.
 *
 * The scorer is a reference implementation for PF-EFF-08; it writes nothing.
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

function argValue(flag) {
  const prefix = `--${flag}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit === undefined ? undefined : hit.slice(prefix.length);
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  process.stdout.write(
    'usage: node score.mjs --findings=<file> [--manifest=<file>] [--pretty]\n' +
      'exit 0 all matched, 1 mismatch, 2 invalid input (fail closed)\n',
  );
  process.exit(0);
}

const findingsPath = argValue('findings');
if (findingsPath === undefined || findingsPath === '') fail('missing required --findings=<file>');
const manifestPath = argValue('manifest') ?? join(here, 'manifest.json');

const manifest = loadJson('manifest', manifestPath);
const findingsDoc = loadJson('findings', findingsPath);

// ---- manifest shape (fail closed) ----
const cases = manifest?.cases;
if (!Array.isArray(cases) || cases.length === 0) fail('manifest.cases must be a non-empty array');
const VERDICTS = new Set(['defect', 'clean']);
const KINDS = new Set(['known-bad', 'clean-control']);
const byId = new Map();
for (const entry of cases) {
  if (typeof entry !== 'object' || entry === null) fail('manifest.cases entries must be objects');
  const id = entry.id;
  if (typeof id !== 'string' || id === '') fail('manifest.cases entry missing string id');
  if (byId.has(id)) fail(`duplicate case id in manifest: ${id}`);
  const expected = entry.expected?.verdict;
  if (!VERDICTS.has(expected)) fail(`manifest case ${id} has invalid expected.verdict: ${String(expected)}`);
  if (!KINDS.has(entry.kind)) fail(`manifest case ${id} has invalid kind: ${String(entry.kind)}`);
  if (entry.kind === 'known-bad' && expected !== 'defect') fail(`manifest case ${id} is known-bad but expected.verdict is not defect`);
  if (entry.kind === 'clean-control' && expected !== 'clean') fail(`manifest case ${id} is clean-control but expected.verdict is not clean`);
  byId.set(id, entry);
}

// ---- findings shape (fail closed) ----
const findings = findingsDoc?.findings;
if (!Array.isArray(findings)) fail('findings.findings must be an array');
const seen = new Map();
for (const finding of findings) {
  if (typeof finding !== 'object' || finding === null) fail('findings entries must be objects');
  const caseId = finding.caseId;
  if (typeof caseId !== 'string' || caseId === '') fail('findings entry missing string caseId');
  if (!VERDICTS.has(finding.verdict)) fail(`findings entry ${caseId} has invalid verdict: ${String(finding.verdict)}`);
  if (seen.has(caseId)) fail(`duplicate finding for case: ${caseId}`);
  if (!byId.has(caseId)) fail(`unknown case id in findings: ${caseId}`);
  seen.set(caseId, finding);
}
for (const id of byId.keys()) {
  if (!seen.has(id)) fail(`missing finding for case: ${id}`);
}

// ---- score (deterministic; manifest order) ----
const perCase = [];
let tp = 0;
let fn = 0;
let tn = 0;
let fp = 0;
const falsePositives = [];
const falseNegatives = [];
for (const entry of cases) {
  const actual = seen.get(entry.id).verdict;
  const expected = entry.expected.verdict;
  const matched = actual === expected;
  perCase.push({ caseId: entry.id, kind: entry.kind, expected, actual, result: matched ? 'pass' : 'fail' });
  if (entry.kind === 'known-bad') {
    if (actual === 'defect') tp += 1;
    else {
      fn += 1;
      falseNegatives.push(entry.id);
    }
  } else {
    if (actual === 'clean') tn += 1;
    else {
      fp += 1;
      falsePositives.push(entry.id);
    }
  }
}
const round4 = (value) => Math.round(value * 10000) / 10000;
const sensitivity = tp + fn > 0 ? round4(tp / (tp + fn)) : null;
const specificity = tn + fp > 0 ? round4(tn / (tn + fp)) : null;
falsePositives.sort();
falseNegatives.sort();

const report = {
  schemaVersion: 1,
  ok: true,
  auditor: typeof findingsDoc.auditor === 'string' && findingsDoc.auditor !== '' ? findingsDoc.auditor : 'unknown',
  totalCases: cases.length,
  allMatched: perCase.every((row) => row.result === 'pass'),
  perCase,
  confusion: { tp, fn, tn, fp },
  sensitivity,
  specificity,
  falsePositives,
  falseNegatives,
  warnings: [
    typeof manifest.scoring?.smallNWarning === 'string' && manifest.scoring.smallNWarning !== ''
      ? manifest.scoring.smallNWarning
      : 'small-n: 6 cases; sensitivity and specificity are point estimates with huge uncertainty',
  ],
};

const pretty = process.argv.includes('--pretty');
process.stdout.write(JSON.stringify(report, null, pretty ? 2 : undefined) + '\n');
process.exit(report.allMatched ? 0 : 1);
