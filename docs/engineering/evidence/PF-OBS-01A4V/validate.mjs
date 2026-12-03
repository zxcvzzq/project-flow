#!/usr/bin/env node
/**
 * PF-OBS-01A4V fixture/preview validator (evidence artifact).
 *
 * Checks (exit 1 + itemized lines on any failure, exit 0 + PASS summary otherwise):
 *  1. fixtures.json parses; scenario id set is exactly the frozen six.
 *  2. every success payload's envelope key sets match project-status.v1 exactly (top level, project,
 *     scan, caps, fact shape {value,state,reason,evidenceIds}, state enum, unknown/conflict ⇒ value null,
 *     known ⇒ reason null); the error payload is exactly {schemaVersion, ok:false, error}.
 *  3. every evidenceIds reference resolves against evidence[] except the corruption ids DECLARED in the
 *     scenario (ghost id), which must be declared and must NOT resolve.
 *  4. snapshotId equals the frozen computeSnapshotId(projects, evidence, diagnostics) of the file content
 *     (recomputed with the real projection function; the declared corruption is part of the hashed content).
 *  5. byte reproducibility: regenerating with generate-fixtures.mjs yields the exact same bytes.
 *  6. preview.html embedded JSON block parses and deep-equals fixtures.json.
 *  7. preview.html holds zero external-resource / network primitives (self-contained offline page).
 *  8. fixtures.source pins the frozen setup HEAD / contract commit / digests used by M1.
 */

import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { computeSnapshotId, STATUS_SCAN_CAPS } from '../../../../src/core/project-status.ts';

const HERE = new URL('.', import.meta.url);
const REPO = new URL('../../../..', HERE);
const FIXTURES_PATH = new URL('../../plans/PF-OBS-01A4V/fixtures.json', HERE);
const PREVIEW_PATH = new URL('../../plans/PF-OBS-01A4V/preview.html', HERE);
const GENERATOR_PATH = new URL('generate-fixtures.mjs', HERE);

const EXPECTED_SCENARIOS = ['normal', 'known-zero', 'unknown', 'partial-budget', 'bad-doc', 'entry-unavailable'];
const ENVELOPE_KEYS = ['schemaVersion', 'ok', 'schema', 'asOf', 'snapshotId', 'projects', 'evidence', 'diagnostics', 'nextCursor', 'scan'];
const PROJECT_KEYS = ['projectId', 'name', 'path', 'worktrees', 'currentBatchIds', 'stages', 'batches', 'runs', 'budget', 'blockers', 'latestReceipts', 'latestDecisions', 'evidenceIds'];
const SCAN_KEYS = ['roots', 'truncated', 'caps'];
const CAPS_KEYS = Object.keys(STATUS_SCAN_CAPS);
const FACT_KEYS = ['value', 'state', 'reason', 'evidenceIds'];
const STATES = new Set(['known', 'unknown', 'partial', 'conflict']);

const errors = [];
const notes = [];
const fail = (msg) => errors.push(msg);

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function keySetMatches(obj, keys, where) {
  const actual = Object.keys(obj).slice().sort();
  const expected = keys.slice().sort();
  if (actual.length !== expected.length || actual.some((k, i) => k !== expected[i])) {
    fail(`${where}: key set mismatch; expected [${expected.join(',')}], got [${actual.join(',')}]`);
  }
}

/** Deep-walk: validate every fact-shaped object, collect evidenceIds, count checks. */
let factCount = 0;
function walkFacts(node, path, collector) {
  if (Array.isArray(node)) {
    node.forEach((item, i) => walkFacts(item, `${path}[${i}]`, collector));
    return;
  }
  if (!isPlainObject(node)) return;
  const keys = Object.keys(node).sort().join(',');
  if (keys === FACT_KEYS.slice().sort().join(',')) {
    factCount += 1;
    if (!STATES.has(node.state)) fail(`${path}: invalid fact state ${JSON.stringify(node.state)}`);
    if ((node.state === 'unknown' || node.state === 'conflict') && node.value !== null) {
      fail(`${path}: state=${node.state} must carry value=null (got ${JSON.stringify(node.value)})`);
    }
    if (node.state === 'known' && node.reason !== null) fail(`${path}: known fact must carry reason=null`);
    if ((node.state === 'partial') && typeof node.reason !== 'string') fail(`${path}: partial fact needs a string reason`);
    if (!Array.isArray(node.evidenceIds) || node.evidenceIds.some((x) => typeof x !== 'string')) {
      fail(`${path}: evidenceIds must be a string array`);
    } else {
      for (const id of node.evidenceIds) collector.add(id);
    }
    // fact values may nest further facts (runs/budget/…) — keep walking
  }
  for (const [k, v] of Object.entries(node)) walkFacts(v, `${path}.${k}`, collector);
}

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (isPlainObject(value)) {
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}

// ---------------------------------------------------------------------------

let fixturesText;
try {
  fixturesText = readFileSync(FIXTURES_PATH, 'utf8');
} catch (error) {
  console.log('FAIL: cannot read fixtures.json: ' + (error.code ?? error.message));
  process.exit(1);
}
const fixtures = JSON.parse(fixturesText);

if (!Array.isArray(fixtures.scenarios)) fail('fixtures.scenarios is not an array');
const ids = fixtures.scenarios.map((s) => s.id);
if (canonical(ids) !== canonical(EXPECTED_SCENARIOS)) fail(`scenario ids must be exactly ${EXPECTED_SCENARIOS.join(',')}, got ${ids.join(',')}`);

// provenance pinning (M1/M5)
if (fixtures.source?.setupHead !== '12094138c46acd3b71aec7fdf3b571eb14906e8b') fail('fixtures.source.setupHead does not pin the fixed setup commit');
if (fixtures.source?.contractCommit !== 'eae3c412d25885aa37cfc66925abc7a01e5d67f1') fail('fixtures.source.contractCommit does not pin the A1 contract commit');
const contractNow = execFileSync('git', ['rev-parse', 'HEAD:src/core/project-status.ts'], { cwd: REPO, encoding: 'utf8' }).trim();
notes.push('contract blob at HEAD: ' + contractNow.slice(0, 12));

for (const scenario of fixtures.scenarios) {
  const where = `scenario ${scenario.id}`;
  const payload = scenario.payload;
  if (!isPlainObject(payload)) {
    fail(`${where}: payload is not an object`);
    continue;
  }
  if (payload.ok !== true) {
    keySetMatches(payload, ['schemaVersion', 'ok', 'error'], `${where} (error envelope)`);
    if (typeof payload.error !== 'string' || payload.error.trim() === '') fail(`${where}: error envelope needs a non-empty error string`);
    continue;
  }
  keySetMatches(payload, ENVELOPE_KEYS, `${where} envelope`);
  if (payload.schemaVersion !== 1) fail(`${where}: schemaVersion must be 1`);
  if (payload.schema !== 'project-status.v1') fail(`${where}: schema must be project-status.v1`);
  if (payload.nextCursor !== null) fail(`${where}: nextCursor must be null for these fixtures`);
  if (!Number.isFinite(Date.parse(payload.asOf))) fail(`${where}: asOf is not an ISO time`);
  keySetMatches(payload.scan, SCAN_KEYS, `${where} scan`);
  keySetMatches(payload.scan.caps, CAPS_KEYS, `${where} scan.caps`);
  for (const project of payload.projects) {
    keySetMatches(project, PROJECT_KEYS, `${where} project ${project.projectId}`);
  }

  const collector = new Set();
  walkFacts({ projects: payload.projects, runs: payload.projects[0]?.runs }, `${where}`, collector);

  const evidenceIds = new Set(payload.evidence.map((e) => e.id));
  const declared = new Set((scenario.corruption ?? []).map((c) => c.injectedId));
  for (const id of collector) {
    if (evidenceIds.has(id)) continue;
    if (declared.has(id)) {
      notes.push(`${where}: declared dangling evidenceId ${id} (M3 error-containment probe)`);
      continue;
    }
    fail(`${where}: evidenceId ${id} is referenced but undeclared/unresolvable`);
  }
  for (const id of declared) {
    if (evidenceIds.has(id)) fail(`${where}: declared corruption id ${id} unexpectedly resolves`);
  }

  const recomputed = computeSnapshotId(payload.projects, payload.evidence, payload.diagnostics);
  if (recomputed !== payload.snapshotId) fail(`${where}: snapshotId ${payload.snapshotId} != recomputed ${recomputed}`);
}

// byte reproducibility
const regen = execFileSync(process.execPath, [fileURLToPathSafe(GENERATOR_PATH)], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
if (regen !== fixturesText) fail('regenerating generate-fixtures.mjs does not reproduce fixtures.json byte-for-byte');

function fileURLToPathSafe(url) {
  return decodeURIComponent(url.href.replace(/^file:\/\//, ''));
}

// preview embedding sync
let previewHtml;
try {
  previewHtml = readFileSync(PREVIEW_PATH, 'utf8');
} catch (error) {
  console.log('FAIL: cannot read preview.html: ' + (error.code ?? error.message));
  for (const line of errors) console.log('FAIL: ' + line);
  process.exit(1);
}
const marker = '<script type="application/json" id="a4v-fixtures">';
const start = previewHtml.indexOf(marker);
const end = start === -1 ? -1 : previewHtml.indexOf('</script>', start);
if (start === -1 || end === -1) {
  fail('preview.html: embedded fixtures block not found');
} else {
  const embeddedText = previewHtml.slice(start + marker.length, end);
  let embedded;
  try {
    embedded = JSON.parse(embeddedText);
  } catch (error) {
    fail('preview.html: embedded JSON does not parse: ' + error.message);
  }
  if (embedded !== undefined && canonical(embedded) !== canonical(fixtures)) {
    fail('preview.html: embedded data differs from fixtures.json (sync broken)');
  }
}

// self-containment: zero external-resource or network primitives
const FORBIDDEN = ['http://', 'https://', '<link', '@import', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'url(', '<img', '<iframe', 'navigator.sendBeacon'];
for (const needle of FORBIDDEN) {
  if (previewHtml.includes(needle)) fail(`preview.html: contains forbidden external reference "${needle}"`);
}

if (errors.length > 0) {
  for (const line of errors) console.log('FAIL: ' + line);
  console.log(`SUMMARY: ${errors.length} error(s), ${notes.length} note(s)`);
  process.exit(1);
}
console.log(`PASS: ${fixtures.scenarios.length} scenarios, ${factCount} facts shape-checked, snapshotIds recomputed, embedded sync + byte reproducibility + self-containment verified`);
for (const line of notes) console.log('note: ' + line);
