import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileRoleView, checkRoleView, ROLE_VIEW_ROLES } from '../src/core/role-view.ts';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const toolPath = join(repoRoot, 'src', 'tools', 'role-view.ts');
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

const SENTINEL = {
  objective: 'SENTINEL_OBJECTIVE_7f1a',
  criterion: 'SENTINEL_CRITERION_STATEMENT_9b2c',
  condition: 'SENTINEL_CRITERION_CONDITION_5d0e',
  allowed: 'SENTINEL_ALLOWED_PATH_ab12',
  forbidden: 'SENTINEL_FORBIDDEN_PATH_cd34',
  nonGoal: 'SENTINEL_NON_GOAL_ef56',
  redLine: 'SENTINEL_RED_LINE_gh78',
  selfCheck: 'SENTINEL_SELF_CHECK_ij90',
  experience: 'SENTINEL_EXPERIENCE_kl12',
  stopping: 'SENTINEL_STOPPING_RULE_mn34',
  obligation: 'SENTINEL_RECEIPT_OBLIGATION_op56',
  integrityScope: 'SENTINEL_INTEGRITY_SCOPE_qr78',
  taskSha: '1'.repeat(64),
  bookSha: '2'.repeat(64),
  planningDigest: '3'.repeat(64),
  jointDigest: '4'.repeat(64),
  runtime: 'SENTINEL_RUNTIME_st90',
  output: 'SENTINEL_OUTPUT_uv12',
  delivery: 'SENTINEL_DELIVERY_wx34',
  extra: 'SENTINEL_EXTRA_FIELD_yz56',
};

function fixtureObject(): Record<string, any> {
  return {
    schemaVersion: 1,
    contractKind: 'project-flow-exec-contract',
    task: {
      id: 'PF-FIXTURE-01',
      title: 'role view fixture',
      plan_version: 1,
      preparation_status: 'prepared',
      role: 'builder',
      owner: 'builder',
      reviewer: 'lead',
      risk: 'L2',
      review_level: 'L2',
      read_only: false,
      repo: { path: '/repo', branch: 'main', head: 'a'.repeat(40) },
      planning_source: null,
      objective: SENTINEL.objective,
      dependencies: [],
      depends_on_steps: [],
      required_reading: [],
    },
    sources: {
      task: { sha256: SENTINEL.taskSha, byteLength: 123, scope: 'complete raw task-package JSON bytes; no summarization' },
      book: { sha256: SENTINEL.bookSha, byteLength: 456, scope: 'complete raw task-book Markdown bytes including frontmatter' },
      integrity: {
        algorithm: 'sha256',
        digest_function: 'canonicalAuthoringTaskBookDigest',
        joint_digest: SENTINEL.jointDigest,
        declared_digest: SENTINEL.jointDigest,
        planning_digest: SENTINEL.planningDigest,
        planning_only_authority: false,
        legacy_planning_only_accepted: false,
        scope: SENTINEL.integrityScope,
      },
    },
    criteria: [
      { id: 'C1', statement: SENTINEL.criterion, evidence: 'docs/evidence/C1.md', condition: { nested: SENTINEL.condition } },
      { id: 'C2', statement: 'second criterion', evidence: 'docs/evidence/C2.md' },
    ],
    allowed_paths: [SENTINEL.allowed, 'src/core/role-view.ts'],
    forbidden_paths: [SENTINEL.forbidden, 'src/cli.ts'],
    non_goals: [SENTINEL.nonGoal],
    red_lines: [SENTINEL.redLine],
    self_check: [SENTINEL.selfCheck],
    experience: { note: 'EXPERIENCE_NOTE', candidates: [{ id: 'L-001', rule: SENTINEL.experience }], rejected: [], added: [] },
    doc_impact: null,
    output_schema: { receipt: 'docs/REAL.md', format: 'delivery_receipt', sections: [SENTINEL.output] },
    estimate: { effective_minutes: 1 },
    delivery: { requireCommit: true, checkReturn: true, base: SENTINEL.delivery },
    receipt_obligations: {
      receipt: 'docs/REAL.md',
      format: 'delivery_receipt',
      required_sections: ['一句话结果'],
      status_values: ['READY_FOR_REVIEW'],
      require_commit: true,
      require_check_return: true,
      delivery_base: 'HEAD',
      obligations: [SENTINEL.obligation],
    },
    authoring: { seat: 'Astra', content_sha256: SENTINEL.jointDigest },
    runtime: { schemaVersion: 1, taskId: 'PF-FIXTURE-01', marker: SENTINEL.runtime },
    stopping_rules: [SENTINEL.stopping],
    extra_untouched: { nested: ['keep-me', 123, true, null], marker: SENTINEL.extra },
  };
}

const fixtureRaw = () => JSON.stringify(fixtureObject(), null, 2) + '\n';

function makeTemp(t: any): string {
  const dir = mkdtempSync(join(tmpdir(), 'pf-role-view-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function runCli(args: string[]) {
  return spawnSync(process.execPath, [toolPath, ...args], { cwd: repoRoot, encoding: 'utf8' });
}

function parseView(raw: string): Record<string, any> {
  return JSON.parse(raw);
}

test('C1 compileRoleView returns the full role-view envelope with real hashes', () => {
  const raw = fixtureRaw();
  const result = compileRoleView(raw, 'builder');
  assert.equal(result.ok, true);
  assert.equal(result.contractSha256, sha256(raw));
  assert.equal(result.contractByteLength, Buffer.byteLength(raw, 'utf8'));
  const view = parseView(result.view as string);
  assert.equal(view.schemaVersion, 1);
  assert.equal(view.kind, 'project-flow-role-view');
  assert.equal(view.role, 'builder');
  assert.equal(view.contractSha256, sha256(raw));
  assert.equal(view.contractByteLength, Buffer.byteLength(raw, 'utf8'));
  assert.equal(typeof view.roleGuidance, 'string');
  assert.ok(view.roleGuidance.trim().length > 0);
  assert.match(view.roleGuidance, /非权威/);
  assert.match(view.roleGuidance, /不得覆盖合同/);
  assert.equal(sha256(result.view as string), result.viewSha256);
});

test('C1 contract is value-deep-equal with every parsed source field', () => {
  const raw = fixtureRaw();
  const source = JSON.parse(raw);
  const view = parseView(compileRoleView(raw, 'builder').view as string);
  assert.deepEqual(view.contract, source);
  assert.equal(JSON.stringify(view.contract), JSON.stringify(source));
});

test('C1 sentinel objective, criterion, criterion condition and evidence survive losslessly', () => {
  const view = parseView(compileRoleView(fixtureRaw(), 'auditor').view as string);
  assert.equal(view.contract.task.objective, SENTINEL.objective);
  assert.equal(view.contract.criteria[0].condition.nested, SENTINEL.condition);
  assert.equal(view.contract.criteria[0].statement, SENTINEL.criterion);
  assert.equal(view.contract.criteria.length, 2);
});

test('C1 sentinel allowed, forbidden, non_goals, red_lines and self_check survive losslessly', () => {
  const view = parseView(compileRoleView(fixtureRaw(), 'reviewer').view as string);
  assert.equal(view.contract.allowed_paths[0], SENTINEL.allowed);
  assert.equal(view.contract.forbidden_paths[0], SENTINEL.forbidden);
  assert.equal(view.contract.non_goals[0], SENTINEL.nonGoal);
  assert.equal(view.contract.red_lines[0], SENTINEL.redLine);
  assert.equal(view.contract.self_check[0], SENTINEL.selfCheck);
});

test('C1 sentinel experience, stopping rule and receipt obligation survive losslessly', () => {
  const view = parseView(compileRoleView(fixtureRaw(), 'ops').view as string);
  assert.equal(view.contract.experience.candidates[0].rule, SENTINEL.experience);
  assert.equal(view.contract.stopping_rules[0], SENTINEL.stopping);
  assert.equal(view.contract.receipt_obligations.obligations[0], SENTINEL.obligation);
});

test('C1 sentinel sources, authoring, runtime, output schema and delivery survive losslessly', () => {
  const view = parseView(compileRoleView(fixtureRaw(), 'builder').view as string);
  assert.equal(view.contract.sources.task.sha256, SENTINEL.taskSha);
  assert.equal(view.contract.sources.book.sha256, SENTINEL.bookSha);
  assert.equal(view.contract.sources.integrity.scope, SENTINEL.integrityScope);
  assert.equal(view.contract.sources.integrity.joint_digest, SENTINEL.jointDigest);
  assert.equal(view.contract.sources.integrity.planning_digest, SENTINEL.planningDigest);
  assert.equal(view.contract.authoring.content_sha256, SENTINEL.jointDigest);
  assert.equal(view.contract.runtime.marker, SENTINEL.runtime);
  assert.equal(view.contract.output_schema.sections[0], SENTINEL.output);
  assert.equal(view.contract.delivery.base, SENTINEL.delivery);
});

test('C1 unknown extra contract fields are preserved verbatim', () => {
  const view = parseView(compileRoleView(fixtureRaw(), 'builder').view as string);
  assert.deepEqual(view.contract.extra_untouched, { nested: ['keep-me', 123, true, null], marker: SENTINEL.extra });
});

test('C2 all four roles compile with identical contract value, contract hash and byte length', () => {
  const raw = fixtureRaw();
  const source = JSON.parse(raw);
  const views = ROLE_VIEW_ROLES.map((role) => parseView(compileRoleView(raw, role).view as string));
  for (const view of views) {
    assert.deepEqual(view.contract, source);
    assert.equal(view.contractSha256, sha256(raw));
    assert.equal(view.contractByteLength, Buffer.byteLength(raw, 'utf8'));
  }
  assert.equal(new Set(views.map((v) => JSON.stringify(v.contract))).size, 1);
});

test('C2 role guidance states write permission accurately and never claims authority over the contract', () => {
  const raw = fixtureRaw();
  for (const role of ROLE_VIEW_ROLES) {
    const guidance = parseView(compileRoleView(raw, role).view as string).roleGuidance as string;
    assert.ok(guidance.length > 0);
    assert.match(guidance, /非权威/);
    assert.match(guidance, /不得覆盖合同/);
    assert.match(guidance, /不得用视图改变合同、权限或证据要求/);
    assert.match(guidance, /不重算也不独立认证 task\/book 原字节/);
    if (role === 'builder' || role === 'ops') assert.match(guidance, /可按合同写/);
    else assert.match(guidance, /只读/);
    assert.doesNotMatch(guidance, /SENTINEL_/);
  }
  assert.match(parseView(compileRoleView(raw, 'auditor').view as string).roleGuidance, /不得写入/);
  assert.match(parseView(compileRoleView(raw, 'reviewer').view as string).roleGuidance, /不得写入/);
});

test('C2 views differ only in role and non-authoritative guidance', () => {
  const raw = fixtureRaw();
  const views = ROLE_VIEW_ROLES.map((role) => parseView(compileRoleView(raw, role).view as string));
  const normalized = views.map((v) => { const copy = { ...v }; delete copy.role; delete copy.roleGuidance; return JSON.stringify(copy); });
  assert.equal(new Set(normalized).size, 1);
  assert.equal(new Set(views.map((v) => v.roleGuidance)).size, 4);
});

test('C2 checkRoleView accepts all four freshly compiled views', () => {
  const raw = fixtureRaw();
  for (const role of ROLE_VIEW_ROLES) {
    const viewRaw = compileRoleView(raw, role).view as string;
    const checked = checkRoleView(raw, role, viewRaw);
    assert.equal(checked.ok, true);
    assert.equal(checked.findings.length, 0);
    assert.equal(checked.viewSha256, sha256(viewRaw));
  }
});

test('C2 checkRoleView rejects a changed objective with ROLE_VIEW_DRIFT', () => {
  const raw = fixtureRaw();
  const view = parseView(compileRoleView(raw, 'builder').view as string);
  view.contract.task.objective = 'TAMPERED_OBJECTIVE';
  const result = checkRoleView(raw, 'builder', JSON.stringify(view));
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
});

test('C2 checkRoleView rejects changed, added or removed criteria', () => {
  const raw = fixtureRaw();
  const base = compileRoleView(raw, 'auditor').view as string;
  const changed = parseView(base);
  changed.contract.criteria[0].statement = 'weakened';
  assert.ok(checkRoleView(raw, 'auditor', JSON.stringify(changed)).findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
  const added = parseView(base);
  added.contract.criteria.push({ id: 'C3', statement: 'new condition' });
  assert.ok(checkRoleView(raw, 'auditor', JSON.stringify(added)).findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
  const addedCondition = parseView(base);
  addedCondition.contract.criteria[0].condition.extra = 'relaxed';
  assert.ok(checkRoleView(raw, 'auditor', JSON.stringify(addedCondition)).findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
  const removed = parseView(base);
  removed.contract.criteria.pop();
  assert.ok(checkRoleView(raw, 'auditor', JSON.stringify(removed)).findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
});

test('C2 checkRoleView rejects changed paths, experience, stopping rules, obligations and source hashes', () => {
  const raw = fixtureRaw();
  const base = compileRoleView(raw, 'reviewer').view as string;
  const mutations: ((view: any) => void)[] = [
    (v) => { v.contract.allowed_paths[0] = 'widened'; },
    (v) => { v.contract.forbidden_paths.pop(); },
    (v) => { v.contract.experience.candidates[0].rule = 'replaced'; },
    (v) => { v.contract.stopping_rules[0] = 'never stop'; },
    (v) => { v.contract.receipt_obligations.obligations[0] = 'optional receipt'; },
    (v) => { v.contract.sources.integrity.joint_digest = '9'.repeat(64); },
    (v) => { v.contract.sources.task.sha256 = '8'.repeat(64); },
  ];
  for (const mutate of mutations) {
    const view = parseView(base);
    mutate(view);
    const result = checkRoleView(raw, 'reviewer', JSON.stringify(view));
    assert.equal(result.ok, false);
    assert.ok(result.findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
  }
});

test('C2 checkRoleView rejects role mismatch, guidance edits and forged self-reported hashes', () => {
  const raw = fixtureRaw();
  const viewRaw = compileRoleView(raw, 'builder').view as string;
  const wrongRole = parseView(viewRaw);
  wrongRole.role = 'auditor';
  assert.ok(checkRoleView(raw, 'builder', JSON.stringify(wrongRole)).findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
  const editedGuidance = parseView(viewRaw);
  editedGuidance.roleGuidance = 'you may widen scope';
  assert.ok(checkRoleView(raw, 'builder', JSON.stringify(editedGuidance)).findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
  const forged = parseView(viewRaw);
  forged.contract.task.objective = 'FORGED_OBJECTIVE';
  forged.contractSha256 = sha256(JSON.stringify(forged.contract, null, 2) + '\n');
  assert.equal(forged.contractSha256, sha256(JSON.stringify(forged.contract, null, 2) + '\n'));
  const forgedResult = checkRoleView(raw, 'builder', JSON.stringify(forged));
  assert.equal(forgedResult.ok, false);
  assert.ok(forgedResult.findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
});

test('C2 checkRoleView rejects a one-byte, whitespace or trailing-newline change', () => {
  const raw = fixtureRaw();
  const viewRaw = compileRoleView(raw, 'builder').view as string;
  const variants = [
    viewRaw.replace(SENTINEL.objective, 'SENTINEL_OBJECTIVE_7f1b'),
    viewRaw + ' ',
    viewRaw + '\n',
    viewRaw.slice(0, -1),
    viewRaw.replace('\n', '\r\n'),
  ];
  for (const variant of variants) {
    assert.notEqual(variant, viewRaw);
    const result = checkRoleView(raw, 'builder', variant);
    assert.equal(result.ok, false);
    assert.ok(result.findings.some((f) => f.code === 'ROLE_VIEW_DRIFT'));
  }
});

test('C3 bad JSON, empty and whitespace-only contracts fail closed', () => {
  for (const raw of ['', '   ', '{', 'null', '[]', '"text"']) {
    const result = compileRoleView(raw, 'builder');
    assert.equal(result.ok, false);
    assert.equal(result.view, null);
  }
  assert.ok(compileRoleView('{', 'builder').findings.some((f) => f.code === 'INVALID_CONTRACT_JSON'));
  assert.ok(compileRoleView('', 'builder').findings.some((f) => f.code === 'EMPTY_CONTRACT'));
});

test('C3 unknown role and missing role fail closed before emitting a view', () => {
  for (const role of ['', 'admin', 'Builder', 'builder ', 'none']) {
    const result = compileRoleView(fixtureRaw(), role);
    assert.equal(result.ok, false);
    assert.equal(result.view, null);
    assert.ok(result.findings.some((f) => f.code === 'INVALID_ROLE'));
  }
  const checked = checkRoleView(fixtureRaw(), 'admin', 'anything');
  assert.equal(checked.ok, false);
  assert.ok(checked.findings.some((f) => f.code === 'INVALID_ROLE'));
});

test('C3 wrong schemaVersion, contractKind and non-object roots are rejected', () => {
  const wrongVersion = fixtureObject(); wrongVersion.schemaVersion = 2;
  assert.ok(compileRoleView(JSON.stringify(wrongVersion), 'builder').findings.some((f) => f.code === 'UNSUPPORTED_SCHEMA_VERSION'));
  const wrongKind = fixtureObject(); wrongKind.contractKind = 'project-flow-role-view';
  assert.ok(compileRoleView(JSON.stringify(wrongKind), 'builder').findings.some((f) => f.code === 'UNSUPPORTED_CONTRACT_KIND'));
  const arrayRoot = compileRoleView('[]', 'builder');
  assert.equal(arrayRoot.ok, false);
  assert.ok(arrayRoot.findings.some((f) => f.code === 'CONTRACT_NOT_OBJECT'));
});

test('C3 missing required contract fields are rejected', () => {
  const removals: ((contract: any) => void)[] = [
    (c) => { delete c.task.objective; },
    (c) => { delete c.criteria; },
    (c) => { delete c.allowed_paths; },
    (c) => { delete c.forbidden_paths; },
    (c) => { delete c.non_goals; },
    (c) => { delete c.red_lines; },
    (c) => { delete c.experience; },
    (c) => { delete c.stopping_rules; },
    (c) => { delete c.receipt_obligations; },
    (c) => { delete c.output_schema; },
    (c) => { delete c.delivery; },
    (c) => { delete c.authoring; },
    (c) => { delete c.runtime; },
    (c) => { delete c.sources.task; },
    (c) => { delete c.sources.book; },
    (c) => { delete c.sources.integrity; },
    (c) => { delete c.sources.integrity.digest_function; },
    (c) => { delete c.authoring.content_sha256; },
  ];
  for (const remove of removals) {
    const contract = fixtureObject();
    remove(contract);
    const result = compileRoleView(JSON.stringify(contract), 'builder');
    assert.equal(result.ok, false, 'expected failure for removal');
    assert.equal(result.view, null);
    assert.ok(result.findings.some((f) => f.code === 'MISSING_FIELD'));
  }
});

test('C3 unresolved placeholder text anywhere in the contract is rejected', () => {
  const placeholder = '{{' + 'UNRESOLVED_VALUE' + '}}';
  const mutations: ((c: any) => void)[] = [
    (c) => { c.task.objective = 'objective ' + placeholder; },
    (c) => { c.criteria[0].statement = placeholder; },
    (c) => { c.experience.candidates[0].rule = placeholder; },
    (c) => { c.stopping_rules.push('stop ' + placeholder); },
  ];
  for (const mutate of mutations) {
    const contract = fixtureObject();
    mutate(contract);
    const result = compileRoleView(JSON.stringify(contract), 'builder');
    assert.equal(result.ok, false);
    assert.equal(result.view, null);
    assert.ok(result.findings.some((f) => f.code === 'UNRESOLVED_PLACEHOLDER'));
  }
});

test('C3 wrong digest function or algorithm is rejected as AUTHORING_DIGEST_MISMATCH', () => {
  const wrongFunction = fixtureObject(); wrongFunction.sources.integrity.digest_function = 'planningOnlyDigest';
  const r1 = compileRoleView(JSON.stringify(wrongFunction), 'builder');
  assert.equal(r1.ok, false);
  assert.ok(r1.findings.some((f) => f.code === 'AUTHORING_DIGEST_MISMATCH'));
  const wrongAlgorithm = fixtureObject(); wrongAlgorithm.sources.integrity.algorithm = 'md5';
  const r2 = compileRoleView(JSON.stringify(wrongAlgorithm), 'builder');
  assert.equal(r2.ok, false);
  assert.ok(r2.findings.some((f) => f.code === 'AUTHORING_DIGEST_MISMATCH'));
});

test('C3 planning-only authority flags and planning digest reuse fail as LEGACY_PLANNING_DIGEST', () => {
  const cases: ((c: any) => void)[] = [
    (c) => { c.sources.integrity.planning_only_authority = true; },
    (c) => { c.sources.integrity.legacy_planning_only_accepted = true; },
    (c) => { c.sources.integrity.joint_digest = SENTINEL.planningDigest; },
    (c) => { c.sources.integrity.declared_digest = SENTINEL.planningDigest; },
    (c) => { c.authoring.content_sha256 = SENTINEL.planningDigest; },
    (c) => { c.sources.integrity.joint_digest = SENTINEL.planningDigest; c.sources.integrity.declared_digest = SENTINEL.planningDigest; c.authoring.content_sha256 = SENTINEL.planningDigest; },
  ];
  for (const mutate of cases) {
    const contract = fixtureObject();
    mutate(contract);
    const result = compileRoleView(JSON.stringify(contract), 'builder');
    assert.equal(result.ok, false);
    assert.equal(result.view, null);
    assert.ok(result.findings.some((f) => f.code === 'LEGACY_PLANNING_DIGEST'), JSON.stringify(result.findings));
  }
});

test('C3 joint, declared and authoring digest mismatches fail as AUTHORING_DIGEST_MISMATCH in compile and check', () => {
  const jointMismatch = fixtureObject(); jointMismatch.sources.integrity.joint_digest = '5'.repeat(64);
  const r1 = compileRoleView(JSON.stringify(jointMismatch), 'builder');
  assert.equal(r1.ok, false);
  assert.ok(r1.findings.some((f) => f.code === 'AUTHORING_DIGEST_MISMATCH'));
  const authoringMismatch = fixtureObject(); authoringMismatch.authoring.content_sha256 = '6'.repeat(64);
  const r2 = compileRoleView(JSON.stringify(authoringMismatch), 'builder');
  assert.equal(r2.ok, false);
  assert.ok(r2.findings.some((f) => f.code === 'AUTHORING_DIGEST_MISMATCH'));
  const checked = checkRoleView(JSON.stringify(authoringMismatch), 'builder', compileRoleView(fixtureRaw(), 'builder').view as string);
  assert.equal(checked.ok, false);
  assert.ok(checked.findings.some((f) => f.code === 'AUTHORING_DIGEST_MISMATCH'));
});

test('C4 CLI compile --json exits 0 and emits the required summary with deterministic view bytes', (t) => {
  const dir = makeTemp(t);
  const contractPath = join(dir, 'contract.json');
  const outA = join(dir, 'view-a.json');
  const outB = join(dir, 'view-b.json');
  writeFileSync(contractPath, fixtureRaw());
  const a = runCli(['compile', '--contract=' + contractPath, '--role=builder', '--out=' + outA, '--json']);
  assert.equal(a.status, 0, a.stderr);
  const summaryA = JSON.parse(a.stdout);
  assert.equal(summaryA.ok, true);
  assert.equal(summaryA.role, 'builder');
  assert.equal(summaryA.contractSha256, sha256(fixtureRaw()));
  assert.equal(summaryA.viewSha256, sha256(readFileSync(outA, 'utf8')));
  const b = runCli(['compile', '--contract=' + contractPath, '--role=builder', '--out=' + outB]);
  assert.equal(b.status, 0, b.stderr);
  assert.equal(readFileSync(outB, 'utf8'), readFileSync(outA, 'utf8'));
  assert.equal(readFileSync(outA, 'utf8'), compileRoleView(fixtureRaw(), 'builder').view);
});

test('C4 CLI check exits 0 for the compiled view and does not write or mutate files', (t) => {
  const dir = makeTemp(t);
  const contractPath = join(dir, 'contract.json');
  const out = join(dir, 'view.json');
  writeFileSync(contractPath, fixtureRaw());
  assert.equal(runCli(['compile', '--contract=' + contractPath, '--role=auditor', '--out=' + out]).status, 0);
  const beforeNames = readdirSync(dir).sort();
  const beforeView = readFileSync(out, 'utf8');
  const beforeMtime = statSync(out).mtimeMs;
  const checked = runCli(['check', '--contract=' + contractPath, '--role=auditor', '--view=' + out, '--json']);
  assert.equal(checked.status, 0, checked.stderr);
  const summary = JSON.parse(checked.stdout);
  assert.equal(summary.ok, true);
  assert.equal(summary.role, 'auditor');
  assert.equal(summary.contractSha256, sha256(fixtureRaw()));
  assert.equal(summary.viewSha256, summary.viewSha256 && sha256(beforeView));
  assert.deepEqual(readdirSync(dir).sort(), beforeNames);
  assert.equal(readFileSync(out, 'utf8'), beforeView);
  assert.equal(statSync(out).mtimeMs, beforeMtime);
});

test('C4 CLI compile refuses overwrite without --force (exit 2) and overwrites with --force', (t) => {
  const dir = makeTemp(t);
  const contractPath = join(dir, 'contract.json');
  const out = join(dir, 'view.json');
  writeFileSync(contractPath, fixtureRaw());
  writeFileSync(out, 'KEEP_ME');
  const refused = runCli(['compile', '--contract=' + contractPath, '--role=builder', '--out=' + out, '--json']);
  assert.equal(refused.status, 2);
  assert.equal(readFileSync(out, 'utf8'), 'KEEP_ME');
  assert.ok(JSON.parse(refused.stdout).error.code === 'OUTPUT_EXISTS' || refused.stderr.includes('OUTPUT_EXISTS'));
  const forced = runCli(['compile', '--contract=' + contractPath, '--role=builder', '--out=' + out, '--force', '--json']);
  assert.equal(forced.status, 0, forced.stderr);
  assert.equal(readFileSync(out, 'utf8'), compileRoleView(fixtureRaw(), 'builder').view);
  assert.deepEqual(readdirSync(dir).filter((name) => name.includes('.tmp-')), []);
});

test('C4 CLI compile semantic failures exit 1, leave no out and preserve --force targets', (t) => {
  const dir = makeTemp(t);
  const badContract = join(dir, 'bad.json');
  const out = join(dir, 'view.json');
  writeFileSync(badContract, '{not json');
  const failed = runCli(['compile', '--contract=' + badContract, '--role=builder', '--out=' + out, '--json']);
  assert.equal(failed.status, 1, failed.stderr);
  assert.equal(existsSync(out), false);
  assert.equal(JSON.parse(failed.stdout).ok, false);
  assert.ok(JSON.parse(failed.stdout).findings.some((f: any) => f.code === 'INVALID_CONTRACT_JSON'));
  writeFileSync(out, 'ORIGINAL');
  const forcedFail = runCli(['compile', '--contract=' + badContract, '--role=builder', '--out=' + out, '--force', '--json']);
  assert.equal(forcedFail.status, 1);
  assert.equal(readFileSync(out, 'utf8'), 'ORIGINAL');
  assert.deepEqual(readdirSync(dir).filter((name) => name.includes('.tmp-')), []);
  const unknownRole = runCli(['compile', '--contract=' + join(dir, 'missing-role.json'), '--role=admin', '--out=' + join(dir, 'never.json'), '--json']);
  assert.equal(unknownRole.status, 2);
  writeFileSync(join(dir, 'good.json'), fixtureRaw());
  const roleFail = runCli(['compile', '--contract=' + join(dir, 'good.json'), '--role=admin', '--out=' + join(dir, 'never.json'), '--json']);
  assert.equal(roleFail.status, 1);
  assert.equal(existsSync(join(dir, 'never.json')), false);
  assert.ok(JSON.parse(roleFail.stdout).findings.some((f: any) => f.code === 'INVALID_ROLE'));
});

test('C4 CLI check rejects any view byte change with exit 1 and ROLE_VIEW_DRIFT', (t) => {
  const dir = makeTemp(t);
  const contractPath = join(dir, 'contract.json');
  const out = join(dir, 'view.json');
  writeFileSync(contractPath, fixtureRaw());
  runCli(['compile', '--contract=' + contractPath, '--role=reviewer', '--out=' + out]);
  const original = readFileSync(out, 'utf8');
  const variants = [original + '\n', original.slice(0, -1), original.replace('"reviewer"', '"auditor"'), original.replace(SENTINEL.objective, 'CHANGED')];
  for (const variant of variants) {
    writeFileSync(out, variant);
    const checked = runCli(['check', '--contract=' + contractPath, '--role=reviewer', '--view=' + out, '--json']);
    assert.equal(checked.status, 1, 'expected drift for variant');
    const summary = JSON.parse(checked.stdout);
    assert.equal(summary.ok, false);
    assert.ok(summary.findings.some((f: any) => f.code === 'ROLE_VIEW_DRIFT'));
  }
});

test('C4 CLI argument and IO errors exit 2 and help locks the exit-code contract', (t) => {
  const dir = makeTemp(t);
  const help = runCli(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /exit 0/);
  assert.match(help.stdout, /exit 1/);
  assert.match(help.stdout, /exit 2/);
  assert.match(help.stdout, /compile/);
  assert.match(help.stdout, /check/);
  assert.equal(runCli([]).status, 2);
  assert.equal(runCli(['nonsense']).status, 2);
  assert.equal(runCli(['compile', '--role=builder', '--out=' + join(dir, 'x.json')]).status, 2);
  assert.equal(runCli(['compile', '--contract=' + join(dir, 'c.json'), '--role=builder', '--out=' + join(dir, 'x.json'), '--bogus=1']).status, 2);
  assert.equal(runCli(['check', '--contract=' + join(dir, 'c.json'), '--role=builder', '--view=' + join(dir, 'v.json'), '--force']).status, 2);
  assert.equal(runCli(['compile', '--contract=' + join(dir, 'missing.json'), '--role=builder', '--out=' + join(dir, 'x.json')]).status, 2);
  writeFileSync(join(dir, 'v.json'), '{}');
  assert.equal(runCli(['check', '--contract=' + join(dir, 'missing.json'), '--role=builder', '--view=' + join(dir, 'v.json')]).status, 2);
});
