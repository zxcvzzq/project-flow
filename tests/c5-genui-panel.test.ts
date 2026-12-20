// PF-C5-GENUI-01: static synthetic GenUI panel examples vs. the real project-status.v1 projection.
//
// The fixtures are built in memory here (no other test, runtime dir, install path or real repo).
// The two dsh-ui JSON examples are read from the observability documentation sections and are
// validated label-by-label against the envelope returned by the real buildProjectStatus().
// These assertions cover static specs/text/projection correspondence only. They do not click,
// send anything to a host/model, or prove dock rendering, persistence, in-place replacement,
// network isolation or model side effects (OUT OF SCOPE for this slice).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildProjectStatus,
  computeSnapshotId,
  deriveProjectId,
  deriveWorktreeId,
} from '../src/core/project-status.ts';
import type {
  ContentBlob,
  Fact,
  ProjectInput,
  ProjectStatusEnvelope,
  ScanInput,
} from '../src/core/project-status.ts';

// ---------------------------------------------------------------------------
// Frozen synthetic inputs (all names, paths, heads and times are invented)
// ---------------------------------------------------------------------------

const ROOT = '/synthetic-roots/pf-genui-panel';
const PROJECT_DIR = 'synth-observatory';
const PROJECT_ID = deriveProjectId(0, PROJECT_DIR);
const WORKTREE_ID = deriveWorktreeId(PROJECT_ID, PROJECT_DIR);
const WORKTREE_PATH = `/synthetic-worktrees/${PROJECT_DIR}`;
const HEAD_A = '1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d';
const HEAD_B = '9f8e7d6c5b4a39281706f5e4d3c2b1a098765432';
const AS_OF_A = '2026-12-20T10:00:00.000Z';
const AS_OF_A_PRIME = '2026-12-20T11:30:00.000Z';
const AS_OF_B = '2026-12-20T12:45:00.000Z';
const TASK_A = { id: 'T-OBS-A', title: '合成任务 A' };
const TASK_B = { id: 'T-OBS-B', title: '合成任务 B' };
const DOC_CAP_COUNT = 3;
const DOC_CAP_REASON = `synthetic scan-doc-cap: ${DOC_CAP_COUNT} synthetic documents beyond the doc category cap were not enumerated; only this diagnostic is reported`;

// Card wording pinned by the contract (C1/C2).
const REFRESH_ACTION = 'refresh-pf-status';
const FEE_NOTICE = '点击会向模型发送刷新请求，可能产生推理费用，刷新结果以返回的快照为准。';
const NOTICE_SENTENCE = `${FEE_NOTICE}点击由宿主把 [genui-action] 作为用户消息交给模型，可能触发模型推理、数据外发和费用；会话忙碌或结束时动作可能丢失，点击不等于读取成功或通知。`;
const REPLACE_MARKER = '刷新面板: 整面替换（不追加）';
const DIAG_PREFIX = '诊断（仅限本次响应返回的诊断命中：不代表所有扫描类别已完整枚举，也不能由 nextCursor=null 推断全库枚举完整）: ';

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function taskText(id: string, title: string): string {
  return JSON.stringify({ id, title, criteria: [{ id: 'C1' }] });
}

function blob(relPath: string, text: string): ContentBlob {
  return { relPath, sha256: sha256(text), text, worktreeIds: [WORKTREE_ID] };
}

function syntheticProject(head: string, tasks: Array<{ id: string; title: string }>): ProjectInput {
  return {
    projectId: PROJECT_ID,
    name: PROJECT_DIR,
    config: { project: PROJECT_DIR, kit: { path: '/synthetic-kit', version: 'synthetic-v1' } },
    configError: null,
    configBlob: { relPath: '.flow.json', sha256: sha256(`{"project":"${PROJECT_DIR}"}`) },
    primaryWorktreeId: WORKTREE_ID,
    worktrees: [
      {
        worktreeId: WORKTREE_ID,
        path: WORKTREE_PATH,
        relPath: PROJECT_DIR,
        head,
        ref: 'refs/heads/synthetic-main',
        gitError: null,
      },
    ],
    taskPackages: tasks.map((t) => blob(`docs/engineering/tasks/${t.id}.task.json`, taskText(t.id, t.title))),
    receipts: [],
    ledgers: [],
    ledgerMissingWorktrees: [WORKTREE_ID],
    ledgerReceiptPresence: {},
    unreadableDirs: [],
    oversizedFiles: [],
    dirsComplete: true,
    docs: [],
    gitFacts: {},
  };
}

function scanA(): ScanInput {
  return { asOf: AS_OF_A, roots: [ROOT], truncated: false, projects: [syntheticProject(HEAD_A, [TASK_A])], scanDiagnostics: [] };
}

function scanAPrime(): ScanInput {
  return { asOf: AS_OF_A_PRIME, roots: [ROOT], truncated: false, projects: [syntheticProject(HEAD_A, [TASK_A])], scanDiagnostics: [] };
}

function scanB(): ScanInput {
  return {
    asOf: AS_OF_B,
    roots: [ROOT],
    truncated: true,
    projects: [syntheticProject(HEAD_B, [TASK_A, TASK_B])],
    scanDiagnostics: [
      { projectId: PROJECT_ID, code: 'scan-doc-cap', count: DOC_CAP_COUNT, reason: DOC_CAP_REASON, path: null },
    ],
  };
}

// ---------------------------------------------------------------------------
// Doc examples: read one dsh-ui fence per ### A / ### B subsection
// ---------------------------------------------------------------------------

const CARD_FORMAT_URL = new URL('../skills/project-flow/observatory/card-format.md', import.meta.url);
const SKILL_URL = new URL('../skills/project-flow/observatory/SKILL.md', import.meta.url);

interface FencedExample {
  json: string;
  openLine: number;
  closeLine: number;
}

function extractExample(markdown: string, section: 'A' | 'B'): FencedExample {
  const lines = markdown.split('\n');
  const heading = new RegExp(`^###\\s+${section}(?:\\s|[·:：—-])`);
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (heading.test(lines[i])) {
      assert.equal(start, -1, `card-format.md must have exactly one ### ${section} synthetic-example subsection`);
      start = i;
    }
  }
  assert.notEqual(start, -1, `card-format.md is missing the ### ${section} synthetic-example subsection`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,3}\s/.test(lines[i])) {
      end = i;
      break;
    }
  }
  const found: FencedExample[] = [];
  for (let i = start + 1; i < end; i++) {
    if (/^```dsh-ui\s*$/.test(lines[i])) {
      let close = -1;
      for (let j = i + 1; j < end; j++) {
        if (/^```\s*$/.test(lines[j])) {
          close = j;
          break;
        }
      }
      assert.notEqual(close, -1, `unterminated dsh-ui fence in section ${section}`);
      found.push({ json: lines.slice(i + 1, close).join('\n'), openLine: i + 2, closeLine: close });
      i = close;
    }
  }
  assert.equal(found.length, 1, `section ${section} must contain exactly one dsh-ui fence, found ${found.length}`);
  return found[0];
}

function readCardFormat(): string {
  return readFileSync(fileURLToPath(CARD_FORMAT_URL), 'utf8');
}

function readSkill(): string {
  return readFileSync(fileURLToPath(SKILL_URL), 'utf8');
}

function readExample(section: 'A' | 'B'): Record<string, unknown> {
  const block = extractExample(readCardFormat(), section);
  let parsed: unknown;
  try {
    parsed = JSON.parse(block.json);
  } catch (error) {
    assert.fail(`example ${section} fence (lines ${block.openLine}-${block.closeLine}) is not valid JSON: ${String(error)}`);
  }
  assert.ok(isRecord(parsed), `example ${section} must be a JSON object`);
  return parsed;
}

// ---------------------------------------------------------------------------
// Validator: structural + label-by-label correspondence with the envelope
// ---------------------------------------------------------------------------

type CardItem = Record<string, unknown>;

class CardError extends Error {
  readonly code: string;
  readonly field: string;
  constructor(code: string, field: string, detail: string) {
    super(`[${code}] ${field}: ${detail}`);
    this.name = 'CardError';
    this.code = code;
    this.field = field;
  }
}

function fail(code: string, field: string, detail: string): never {
  throw new CardError(code, field, detail);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const ALLOWED_TONES = new Set(['info', 'success', 'warning', 'error']);
const FORBIDDEN_PHRASES = ['免费', '零外发', '本地直读', '无需模型'];

function findLabel(items: CardItem[], label: string): { index: number; value: string } {
  const prefix = `${label}: `;
  const hits: Array<{ index: number; value: string }> = [];
  items.forEach((it, index) => {
    if (it.type === 'text' && typeof it.content === 'string' && it.content.startsWith(prefix)) {
      hits.push({ index, value: it.content.slice(prefix.length) });
    }
  });
  if (hits.length !== 1) fail('label', label, `expected exactly one text item "${label}: …", found ${hits.length}`);
  return hits[0];
}

function stateToken(actual: string): string {
  const match = /^([a-z]+)/.exec(actual);
  return match ? match[1] : '';
}

function compareNumberFact(fact: Fact<number>, actual: string, field: string): void {
  if (fact.state === 'unknown' || fact.state === 'conflict') {
    if (fact.value !== null) fail('envelope', field, `envelope ${fact.state} fact must carry value=null`);
  }
  if (stateToken(actual) !== fact.state) fail('fact-state', field, `envelope state is ${fact.state}, card says "${actual}"`);
  if (fact.state === 'known') {
    if (typeof fact.value !== 'number') fail('envelope', field, 'known fact must carry a number');
    const expected = `known ${fact.value}` + (fact.value === 0 ? '（枚举完整）' : '');
    if (actual !== expected) fail('fact-value', field, `expected "${expected}", found "${actual}"`);
    return;
  }
  if (fact.state === 'partial') {
    if (typeof fact.value !== 'number') fail('envelope', field, 'partial count must carry the counted number for this fixture');
    if (typeof fact.reason !== 'string' || fact.reason === '') fail('envelope', field, 'partial fact must carry a reason');
    const prefix = `partial ${fact.value}`;
    if (!actual.startsWith(prefix)) fail('fact-value', field, `envelope partial value is ${fact.value}, card says "${actual}"`);
    if (!actual.includes(fact.reason)) fail('partial-reason', field, `partial must show the envelope reason "${fact.reason}"; card says "${actual}"`);
    const expected = `${prefix} — ${fact.reason}`;
    if (actual !== expected) fail('partial-reason', field, `expected "${expected}", found "${actual}"`);
    return;
  }
  if (typeof fact.reason !== 'string' || fact.reason === '') fail('envelope', field, `${fact.state} fact must carry a reason`);
  const expected = `${fact.state} — ${fact.reason}`;
  if (actual !== expected) fail('fact-reason', field, `expected "${expected}", found "${actual}"`);
}

function compareCollectionFact(fact: Fact<unknown[]>, actual: string, field: string): void {
  if (fact.state === 'unknown' || fact.state === 'conflict') {
    if (fact.value !== null) fail('envelope', field, `envelope ${fact.state} fact must carry value=null`);
  }
  if (stateToken(actual) !== fact.state) fail('fact-state', field, `envelope state is ${fact.state}, card says "${actual}"`);
  if (fact.state === 'known') {
    if (!Array.isArray(fact.value)) fail('envelope', field, 'known collection fact must carry an array');
    const expected = `known ${fact.value.length} 项` + (fact.value.length === 0 ? '（枚举完整）' : '');
    if (actual !== expected) fail('fact-value', field, `expected "${expected}", found "${actual}"`);
    return;
  }
  if (typeof fact.reason !== 'string' || fact.reason === '') fail('envelope', field, `${fact.state} fact must carry a reason`);
  if (fact.state === 'partial') {
    if (!actual.includes(fact.reason)) fail('partial-reason', field, `partial must show the envelope reason "${fact.reason}"`);
    const count = Array.isArray(fact.value) ? `${fact.value.length} 项` : '未知数量';
    const expected = `partial ${count} — ${fact.reason}`;
    if (actual !== expected) fail('fact-value', field, `expected "${expected}", found "${actual}"`);
    return;
  }
  const expected = `${fact.state} — ${fact.reason}`;
  if (actual !== expected) fail('fact-reason', field, `expected "${expected}", found "${actual}"`);
}

interface CardSpec {
  title: string;
  panel: true;
  items: CardItem[];
}

function validateCardSpec(raw: unknown, env: ProjectStatusEnvelope): CardSpec {
  if (!isRecord(raw)) fail('top-level', 'spec', 'spec must be a JSON object');
  // ---- top-level: only title, panel, items; panel strictly true; append is forbidden
  for (const key of Object.keys(raw)) {
    if (key === 'append') fail('append-present', 'append', 'spec must not carry append: the update is whole-panel replacement');
    if (key !== 'title' && key !== 'panel' && key !== 'items') fail('top-level-field', key, 'only title, panel and items are allowed at the spec top level');
  }
  if (typeof raw.title !== 'string' || raw.title.trim() === '') fail('title', 'title', 'title must be a non-empty string');
  if (!raw.title.includes('合成示例')) fail('synthetic-label', 'title', 'the title must mark the example as a synthetic example (合成示例)');
  if (raw.panel !== true) fail('panel-flag', 'panel', 'panel must be the boolean true at the spec top level');
  if (!Array.isArray(raw.items)) fail('items', 'items', 'items must be an array');
  const rawItems: unknown[] = raw.items;
  if (rawItems.length < 1 || rawItems.length > 200) fail('item-count', 'items', `component count ${rawItems.length} is outside 1..200`);
  const items: CardItem[] = rawItems.map((it, index) => {
    if (!isRecord(it)) fail('item-shape', `items[${index}]`, 'every item must be an object');
    return it;
  });

  // ---- item shapes: flat text(content), callout(tone,content), one button(type,label,action)
  let buttonCount = 0;
  items.forEach((it, index) => {
    const field = `items[${index}]`;
    const type = it.type;
    if (type !== 'text' && type !== 'callout' && type !== 'button') fail('item-type', field, `unsupported item type ${JSON.stringify(type)}`);
    const allowed = type === 'button' ? ['type', 'label', 'action'] : type === 'callout' ? ['type', 'tone', 'content'] : ['type', 'content'];
    for (const key of Object.keys(it)) {
      if (!allowed.includes(key)) fail('item-field', `${field}.${key}`, `field not allowed on a ${type} item`);
    }
    if (type === 'button') {
      buttonCount += 1;
      if (Object.keys(it).length !== 3) fail('button-shape', field, 'the button must carry exactly type, label and action');
      if (typeof it.label !== 'string' || it.label.trim() === '') fail('button-shape', `${field}.label`, 'button label must be a non-empty string');
      if (it.action !== REFRESH_ACTION) fail('button-action', 'button(action)', `the only action must be "${REFRESH_ACTION}", found ${JSON.stringify(it.action)}`);
    } else {
      if (type === 'callout' && (typeof it.tone !== 'string' || !ALLOWED_TONES.has(it.tone))) fail('callout-tone', `${field}.tone`, 'callout tone must be info, success, warning or error');
      if (typeof it.content !== 'string' || it.content.trim() === '') fail('item-content', `${field}.content`, 'content must be a non-empty string');
    }
    for (const value of Object.values(it)) {
      if (typeof value !== 'string') continue;
      if (/https?:\/\/|javascript:|<script|<iframe/i.test(value)) fail('forbidden-content', field, 'the example must not carry links, scripts or external embeds');
      if (value.includes('/synthetic') || value.includes(WORKTREE_PATH) || /(^|[^a-z])docs\//.test(value)) fail('forbidden-content', field, 'the example card must not expose filesystem paths');
      for (const phrase of FORBIDDEN_PHRASES) {
        if (value.includes(phrase)) fail('forbidden-claim', field, `the card must not promise "${phrase}"`);
      }
    }
  });
  if (buttonCount !== 1) fail('button-count', 'button', `exactly one button is required, found ${buttonCount}`);
  if (items[0].type !== 'text' || typeof items[0].content !== 'string' || !items[0].content.includes('合成示例')) {
    fail('synthetic-label', 'items[0]', 'the first item must visibly mark the card as a synthetic example (合成示例)');
  }

  // ---- envelope sanity for this pinned fixture shape
  if (env.ok !== true || env.schemaVersion !== 1 || env.schema !== 'project-status.v1') fail('envelope', 'ok/schema', 'validator only accepts a successful project-status.v1 envelope');
  if (env.projects.length !== 1) fail('envelope', 'projects', 'this validator is pinned to the single-project synthetic fixtures');
  const project = env.projects[0];
  for (const wt of project.worktrees) {
    if (wt.observedAt !== env.asOf) fail('as-of', 'worktrees[].observedAt', `观察时间不符：worktree observedAt=${wt.observedAt}，envelope asOf=${env.asOf}`);
  }

  // ---- header fields, each label compared with the independently built envelope
  const schema = findLabel(items, 'schema').value;
  if (schema !== env.schema) fail('schema', 'schema', `expected ${env.schema}, found ${schema}`);
  const asOf = findLabel(items, 'asOf').value;
  if (asOf !== env.asOf) fail('as-of', 'asOf', `观察时间不符：card asOf=${asOf}, envelope asOf=${env.asOf}`);
  const snapshotId = findLabel(items, 'snapshotId').value;
  if (snapshotId !== env.snapshotId) fail('snapshot-id', 'snapshotId', `card snapshotId=${snapshotId} is not this envelope's ${env.snapshotId}`);
  const projectId = findLabel(items, 'projectId').value;
  if (projectId !== project.projectId) fail('project-id', 'projectId', `expected ${project.projectId}, found ${projectId}`);
  const projectName = findLabel(items, '项目名').value;
  if (projectName !== project.name) fail('project-name', '项目名', `expected ${project.name}, found ${projectName}`);

  if (project.worktrees.length !== 1) fail('envelope', 'worktrees', 'this validator is pinned to the single-worktree synthetic fixtures');
  const head = project.worktrees[0].head;
  let expectedHead: string;
  if (head.state === 'known' && typeof head.value === 'string') expectedHead = head.value.slice(0, 8);
  else if (head.state === 'unknown') expectedHead = `未知 — ${head.reason}`;
  else expectedHead = `未确认（${head.state}） — ${head.reason}`;
  const headText = findLabel(items, 'HEAD 前八位').value;
  if (headText !== expectedHead) fail('head-prefix', 'HEAD 前八位', `expected ${expectedHead} (first 8 chars of the envelope HEAD), found ${headText}`);
  const rootCount = findLabel(items, '授权根数量').value;
  if (rootCount !== String(env.scan.roots.length)) fail('root-count', '授权根数量', `expected ${env.scan.roots.length}, found ${rootCount}`);
  const truncated = findLabel(items, '截尾').value;
  const expectedTruncated = `${env.scan.truncated ? '是' : '否'}（truncated=${env.scan.truncated}）`;
  if (truncated !== expectedTruncated) fail('truncated', '截尾', `expected ${expectedTruncated}, found ${truncated}`);
  const nextCursor = findLabel(items, '后页游标').value;
  const expectedCursor = env.nextCursor === null ? 'null' : JSON.stringify(env.nextCursor);
  if (nextCursor !== expectedCursor) fail('next-cursor', '后页游标', `expected ${expectedCursor}, found ${nextCursor}`);

  // ---- stages: planned / delivered / accepted, each as <state> <value> [reason]
  for (const stage of project.stages) {
    compareNumberFact(stage.plannedCount, findLabel(items, `阶段 ${stage.id} 计划`).value, `阶段 ${stage.id} 计划`);
    compareNumberFact(stage.deliveredCount, findLabel(items, `阶段 ${stage.id} 交付`).value, `阶段 ${stage.id} 交付`);
    compareNumberFact(stage.acceptedCount, findLabel(items, `阶段 ${stage.id} 接受`).value, `阶段 ${stage.id} 接受`);
  }

  // ---- batches / runs: unknown stays unknown with its reason; never a zero
  compareCollectionFact(project.batches, findLabel(items, '批次').value, '批次');
  compareCollectionFact(project.runs, findLabel(items, '运行').value, '运行');

  // ---- diagnostics callout: exact code x count list + explicit scope limitation
  const diagItems = items
    .map((it, index) => ({ it, index }))
    .filter(({ it }) => it.type === 'callout' && typeof it.content === 'string' && it.content.startsWith('诊断'));
  if (diagItems.length !== 1) fail('diagnostic', '诊断', `expected exactly one diagnostics callout, found ${diagItems.length}`);
  const diagContent = diagItems[0].it.content as string;
  if (!diagContent.startsWith(DIAG_PREFIX)) {
    fail('diagnostic-scope', '诊断', 'the diagnostics callout must limit its hits (only returned diagnostics; no all-category cap claim; nextCursor=null does not prove a complete global enumeration)');
  }
  const expectedDiag = env.diagnostics.map((d) => `${d.code} × ${d.count} — ${d.reason}`).join('；');
  if (diagContent.slice(DIAG_PREFIX.length) !== expectedDiag) {
    fail('diagnostic', '诊断', `expected "${expectedDiag}", found "${diagContent.slice(DIAG_PREFIX.length)}"`);
  }

  // ---- button: preceded by the whole-replacement marker, followed by the fee/model-turn notice
  const buttonIndex = items.findIndex((it) => it.type === 'button');
  const before = items[buttonIndex - 1];
  if (!before || before.type !== 'text' || before.content !== REPLACE_MARKER) {
    fail('replace-constraint', `items[${buttonIndex - 1}]`, `the button must be preceded by "${REPLACE_MARKER}"`);
  }
  const after = items[buttonIndex + 1];
  if (!after || (after.type !== 'callout' && after.type !== 'text') || typeof after.content !== 'string') {
    fail('fee-notice', `items[${buttonIndex + 1}]`, 'the button must be immediately followed by the model-turn and fee notice');
  }
  const notice = after.content;
  if (!notice.includes(FEE_NOTICE)) fail('fee-notice', `items[${buttonIndex + 1}]`, `the notice beside the button must contain "${FEE_NOTICE}"`);
  if (!notice.includes('[genui-action]') || !notice.includes('用户消息') || !notice.includes('外发')) {
    fail('fee-notice', `items[${buttonIndex + 1}]`, 'the notice must say the host returns [genui-action] as a user message to the model and that this may cause inference, external transmission and fees');
  }
  if (notice !== NOTICE_SENTENCE) {
    fail('fee-notice', `items[${buttonIndex + 1}]`, `the notice beside the button must read "${NOTICE_SENTENCE}"`);
  }

  return { title: raw.title, panel: true, items };
}

function expectCardError(fn: () => unknown, expected: { code: string; field: string }): void {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  assert.ok(caught instanceof CardError, `expected CardError ${JSON.stringify(expected)}, but got ${caught === undefined ? 'no error' : String(caught)}`);
  assert.equal(caught.code, expected.code, `expected error code ${expected.code}, got ${caught.message}`);
  assert.equal(caught.field, expected.field, `expected error field ${expected.field}, got ${caught.message}`);
}

function cloneSpec(spec: CardSpec): CardSpec {
  return JSON.parse(JSON.stringify(spec)) as CardSpec;
}

function setLabel(spec: CardSpec, label: string, newValue: string): void {
  const prefix = `${label}: `;
  const hits = spec.items.filter((it) => it.type === 'text' && typeof it.content === 'string' && it.content.startsWith(prefix));
  assert.equal(hits.length, 1, `mutation helper expects exactly one "${label}: " item`);
  hits[0].content = `${prefix}${newValue}`;
}

function buttonIndexOf(spec: CardSpec): number {
  const index = spec.items.findIndex((it) => it.type === 'button');
  assert.ok(index >= 0, 'baseline spec must have a button');
  return index;
}

// ---------------------------------------------------------------------------
// C2 · the two documented examples against real projection output
// ---------------------------------------------------------------------------

test('C2-A: doc example A is one whole-panel spec matching the real synthetic projection', () => {
  const env = buildProjectStatus(scanA());
  assert.equal(env.ok, true);
  assert.equal(env.schema, 'project-status.v1');
  assert.equal(env.schemaVersion, 1);
  assert.equal(env.asOf, AS_OF_A);
  assert.deepEqual(env.scan.roots, [ROOT]);
  assert.equal(env.scan.truncated, false);
  assert.equal(env.nextCursor, null);
  assert.equal(env.projects.length, 1);
  const project = env.projects[0];
  assert.equal(project.projectId, PROJECT_ID);
  assert.equal(project.worktrees[0].head.value, HEAD_A);
  assert.equal(env.snapshotId, '184e8441e23a52be');

  assert.equal(project.stages.length, 1);
  const stage = project.stages[0];
  assert.equal(stage.id, 'unassigned');
  assert.deepEqual([stage.plannedCount.state, stage.plannedCount.value], ['known', 1]);
  assert.deepEqual([stage.deliveredCount.state, stage.deliveredCount.value], ['known', 0]);
  assert.deepEqual([stage.acceptedCount.state, stage.acceptedCount.value], ['partial', 0]);
  assert.equal(stage.acceptedCount.reason, 'no verdict token found for: T-OBS-A; counted 0 there without claiming unadjudicated');
  // batches and runs are unknown, not zero, each with its own reason.
  assert.equal(project.batches.state, 'unknown');
  assert.equal(project.batches.value, null);
  assert.match(project.batches.reason ?? '', /no batch_id declared/);
  assert.equal(project.runs.state, 'unknown');
  assert.equal(project.runs.value, null);
  assert.match(project.runs.reason ?? '', /dispatch ledger missing in 1 of 1 worktree\(s\)/);
  assert.equal(project.runs.reason, 'dispatch ledger missing in 1 of 1 worktree(s); missing ledger means unknown, never zero runs');

  const spec = validateCardSpec(readExample('A'), env);
  assert.equal(spec.panel, true);
  assert.ok(spec.items.length <= 200);
  assert.equal(spec.items.filter((it) => it.type === 'button').length, 1);
});

test('C2-B: doc example B matches the second synthetic projection (two tasks + truncation diagnostic)', () => {
  const envA = buildProjectStatus(scanA());
  const env = buildProjectStatus(scanB());
  assert.equal(env.ok, true);
  assert.equal(env.asOf, AS_OF_B);
  assert.equal(env.scan.truncated, true);
  assert.equal(env.nextCursor, null, 'nextCursor may stay null while the scan is truncated');
  assert.equal(env.projects.length, 1);
  const project = env.projects[0];
  assert.equal(project.projectId, PROJECT_ID);
  assert.equal(project.worktrees[0].head.value, HEAD_B);
  assert.equal(env.snapshotId, '05dfad7c5ec99c1d');
  assert.notEqual(env.snapshotId, envA.snapshotId);

  assert.equal(project.stages.length, 1);
  const stage = project.stages[0];
  assert.equal(stage.id, 'unassigned');
  // plannedCount 2 is known even though scan.truncated is true: the task directory is complete.
  assert.deepEqual([stage.plannedCount.state, stage.plannedCount.value], ['known', 2]);
  assert.deepEqual([stage.deliveredCount.state, stage.deliveredCount.value], ['known', 0]);
  assert.deepEqual([stage.acceptedCount.state, stage.acceptedCount.value], ['partial', 0]);
  assert.equal(stage.acceptedCount.reason, 'no verdict token found for: T-OBS-A, T-OBS-B; counted 0 there without claiming unadjudicated');
  assert.equal(project.batches.state, 'unknown');
  assert.equal(project.batches.value, null);
  assert.equal(project.runs.state, 'unknown');
  assert.equal(project.runs.value, null);

  const diag = env.diagnostics.map((d) => `${d.code} × ${d.count}`);
  assert.deepEqual(diag, ['ledger-missing × 1', 'scan-doc-cap × 3']);
  const cap = env.diagnostics.find((d) => d.code === 'scan-doc-cap');
  assert.ok(cap);
  assert.equal(cap.count, DOC_CAP_COUNT);
  assert.equal(cap.reason, DOC_CAP_REASON);
  assert.equal(cap.path, null);

  const spec = validateCardSpec(readExample('B'), env);
  assert.equal(spec.panel, true);
  assert.ok(spec.items.length <= 200);
  assert.equal(spec.items.filter((it) => it.type === 'button').length, 1);

  // The B card is not a copy of A: validating A's card against the B envelope fails.
  expectCardError(() => validateCardSpec(readExample('A'), env), { code: 'as-of', field: 'asOf' });
});

// ---------------------------------------------------------------------------
// C3 · determinism, A′, B and distinguishable single-condition counterexamples
// ---------------------------------------------------------------------------

test('C3-determinism: identical input is deep-equal; A′ only moves asOf/observedAt and keeps the snapshotId; B changes it', () => {
  const envA1 = buildProjectStatus(scanA());
  const envA2 = buildProjectStatus(scanA());
  assert.deepEqual(envA1, envA2);
  assert.equal(envA1.snapshotId, envA2.snapshotId);
  assert.equal(computeSnapshotId(envA1.projects, envA1.evidence, envA1.diagnostics), envA1.snapshotId);
  const specA = validateCardSpec(readExample('A'), envA1);

  const envAPrime = buildProjectStatus(scanAPrime());
  assert.equal(envAPrime.asOf, AS_OF_A_PRIME);
  assert.notEqual(envAPrime.asOf, envA1.asOf);
  assert.equal(envAPrime.projects[0].worktrees[0].observedAt, AS_OF_A_PRIME);
  assert.notEqual(envAPrime.projects[0].worktrees[0].observedAt, envA1.projects[0].worktrees[0].observedAt);
  // snapshotId strips asOf and worktrees[].observedAt: the same project content keeps the same id.
  assert.equal(envAPrime.snapshotId, envA1.snapshotId);
  assert.equal(envAPrime.projects[0].worktrees[0].head.value, HEAD_A);
  assert.equal(computeSnapshotId(envAPrime.projects, envAPrime.evidence, envAPrime.diagnostics), envAPrime.snapshotId);
  // A′ recomputed card would pass; A's card (old observation time) must be rejected as a time mismatch.
  expectCardError(() => validateCardSpec(cloneSpec(specA), envAPrime), { code: 'as-of', field: 'asOf' });

  const envB = buildProjectStatus(scanB());
  assert.notEqual(envB.snapshotId, envA1.snapshotId);
  assert.equal(envB.projects[0].stages[0].plannedCount.state, 'known');
  assert.equal(envB.projects[0].stages[0].plannedCount.value, 2);
  validateCardSpec(readExample('B'), envB);
});

test('C3-counterexamples: six single-condition mutations each hit the expected field', () => {
  const env = buildProjectStatus(scanA());
  const baseline = validateCardSpec(readExample('A'), env);
  const spec = readExample('A');
  // The baseline doc object is untouched by every mutation below (each works on its own clone).
  assert.deepEqual(spec, baseline);

  // (1) one hex digit of the known HEAD prefix is wrong.
  {
    const mutated = cloneSpec(baseline);
    const original = findLabel(mutated.items, 'HEAD 前八位').value;
    assert.equal(original, HEAD_A.slice(0, 8));
    const flipped = original.slice(0, 7) + (original[7] === 'd' ? 'e' : 'd');
    setLabel(mutated, 'HEAD 前八位', flipped);
    expectCardError(() => validateCardSpec(mutated, env), { code: 'head-prefix', field: 'HEAD 前八位' });
  }
  // (2) unknown runs rewritten as a known zero.
  {
    const mutated = cloneSpec(baseline);
    setLabel(mutated, '运行', 'known 0（枚举完整）');
    expectCardError(() => validateCardSpec(mutated, env), { code: 'fact-state', field: '运行' });
  }
  // (3) the partial reason is deleted (state and counted value stay visible).
  {
    const mutated = cloneSpec(baseline);
    setLabel(mutated, '阶段 unassigned 接受', 'partial 0');
    expectCardError(() => validateCardSpec(mutated, env), { code: 'partial-reason', field: '阶段 unassigned 接受' });
  }
  // (4) append:true added at the spec top level.
  {
    const mutated = cloneSpec(baseline);
    (mutated as unknown as Record<string, unknown>).append = true;
    expectCardError(() => validateCardSpec(mutated, env), { code: 'append-present', field: 'append' });
  }
  // (5) the unique button action is replaced.
  {
    const mutated = cloneSpec(baseline);
    const button = mutated.items[buttonIndexOf(mutated)];
    button.action = 'refresh-directly';
    expectCardError(() => validateCardSpec(mutated, env), { code: 'button-action', field: 'button(action)' });
  }
  // (6) the fee/model-turn notice beside the button is deleted.
  {
    const mutated = cloneSpec(baseline);
    const buttonIndex = buttonIndexOf(mutated);
    mutated.items.splice(buttonIndex + 1, 1);
    expectCardError(() => validateCardSpec(mutated, env), { code: 'fee-notice', field: `items[${buttonIndex + 1}]` });
  }
  // the baseline object read from the doc still validates after all mutations.
  validateCardSpec(readExample('A'), env);
});

test('C3-mixing: A snapshotId or A planned count placed into B is caught at that field', () => {
  const envA = buildProjectStatus(scanA());
  const envB = buildProjectStatus(scanB());
  const specB = validateCardSpec(readExample('B'), envB);

  {
    const mutated = cloneSpec(specB);
    setLabel(mutated, 'snapshotId', envA.snapshotId);
    assert.notEqual(envA.snapshotId, envB.snapshotId);
    expectCardError(() => validateCardSpec(mutated, envB), { code: 'snapshot-id', field: 'snapshotId' });
  }
  {
    const mutated = cloneSpec(specB);
    setLabel(mutated, '阶段 unassigned 计划', 'known 1');
    expectCardError(() => validateCardSpec(mutated, envB), { code: 'fact-value', field: '阶段 unassigned 计划' });
  }
  // sanity: the untouched B object validates against its own envelope.
  validateCardSpec(readExample('B'), envB);
});

// ---------------------------------------------------------------------------
// C1 · two documents cross-link and state the host-mediated refresh semantics
// ---------------------------------------------------------------------------

test('C1-docs: SKILL.md and card-format.md cross-link the examples/refresh/detail steps and state the host-mediated model-turn semantics', () => {
  const skill = readSkill();
  const format = readCardFormat();

  // Mutual links: SKILL.md -> both examples; card-format.md -> refresh and detail steps in SKILL.md.
  assert.ok(skill.includes('card-format.md#synthetic-a'), 'SKILL.md must link to the synthetic example A in card-format.md');
  assert.ok(skill.includes('card-format.md#synthetic-b'), 'SKILL.md must link to the synthetic example B in card-format.md');
  assert.ok(format.includes('SKILL.md#genui-refresh'), 'card-format.md must link back to the refresh rules in SKILL.md');
  assert.ok(format.includes('SKILL.md#genui-detail'), 'card-format.md must link back to the detail steps in SKILL.md');
  assert.ok(skill.includes('<a id="genui-refresh"></a>'), 'SKILL.md must define the genui-refresh anchor');
  assert.ok(skill.includes('<a id="genui-detail"></a>'), 'SKILL.md must define the genui-detail anchor');
  // The four SKILL.md links (two in the static-spec section, two at the end of §5.4) must have real targets in card-format.md.
  const cardLines = format.split('\n');
  for (const [id, heading] of [['synthetic-a', '### A · 合成示例 A'], ['synthetic-b', '### B · 合成示例 B']] as const) {
    assert.ok(skill.includes(`card-format.md#${id}`), `SKILL.md must link to card-format.md#${id}`);
    const anchorIndex = cardLines.indexOf(`<a id="${id}"></a>`);
    assert.ok(anchorIndex >= 0, `card-format.md must define the ${id} target anchor`);
    assert.ok(cardLines[anchorIndex + 1]?.startsWith(heading), `the ${id} anchor must immediately precede the ${heading} example heading`);
  }
  const panelAnchor = cardLines.indexOf('<a id="genui-panel"></a>');
  assert.ok(panelAnchor >= 0 && cardLines[panelAnchor + 1]?.startsWith('## Native GenUI session panel'), 'card-format.md must keep the genui-panel anchor before its GenUI section heading');

  // Both documents state: panel: true at the spec top level, whole replacement, no append.
  for (const [name, doc] of [['SKILL.md', skill], ['card-format.md', format]] as const) {
    assert.ok(doc.includes('panel: true'), `${name} must state spec top-level panel: true`);
    assert.ok(doc.includes('整面替换'), `${name} must state whole-panel replacement`);
    assert.ok(/不追加|不 \`append\`|no append|never append|不 append/i.test(doc), `${name} must forbid append`);
    assert.ok(doc.includes('[genui-action]'), `${name} must name the [genui-action] user message returned by the host`);
    assert.ok(doc.includes('用户消息'), `${name} must say the host returns the action as a user message`);
    assert.ok(doc.includes('费用'), `${name} must mention possible inference fees`);
    assert.ok(doc.includes('外发'), `${name} must mention possible external transmission`);
    assert.ok(doc.includes(REFRESH_ACTION), `${name} must name the ${REFRESH_ACTION} action`);
  }
  // Both example buttons carry the fee notice inside their adjacent callout.
  assert.ok(format.split(FEE_NOTICE).length - 1 >= 2, 'card-format.md must show the fee notice beside both example buttons');
  // Only an explicitly matched, authorized-context refresh may re-read exactly once in the same roots.
  assert.ok(skill.includes('同根') || skill.includes('原授权根'), 'SKILL.md must pin the refresh to the same authorized roots');
  assert.ok(skill.includes('零次'), 'SKILL.md must state zero PF reads for unmatched actions/events');
  assert.ok(skill.includes('flow_document_body'), 'SKILL.md must keep the lazy detail rule (flow_document_body)');
  assert.ok(skill.includes('dsh-genui 0.18.2'), 'SKILL.md must scope the convention to the observed dsh-genui 0.18.2 environment');
});

test('C1-docs: §5.4 keeps project_id and batch conditional on the card row and never fabricates a missing batch', () => {
  const skill = readSkill();
  // R2 clarification: batch is an optional MCP field; it is passed only when the indexed card row carries it.
  const detail = skill.slice(skill.indexOf('<a id="genui-detail"></a>'), skill.indexOf('Examples: [合成示例 A]'));
  assert.ok(detail.length > 0, 'SKILL.md must contain the §5.4 detail section before the examples line');
  assert.ok(detail.includes('only when the card row carries them'), '§5.4 must make project_id and batch conditional on the card row carrying them');
  assert.ok(detail.includes('an absent `batch` (or unknown batch) is omitted, never fabricated or guessed'), '§5.4 must say an absent/unknown batch is omitted and never fabricated or guessed');
  assert.ok(detail.includes('call `flow_document_body` exactly once'), '§5.4 must keep exactly one flow_document_body call when the carried context is complete');
  // Reject the R1 unconditional wording: non-null batch must never be required when the row carries none.
  assert.ok(!/plus `project_id` and a non-null `batch`/.test(detail), '§5.4 must not require project_id plus a non-null batch unconditionally');
  assert.ok(!/`project_id` plus a non-null `batch`/.test(detail), '§5.4 must not state project_id plus a non-null batch as an unconditional prerequisite');
  const batchRequirement = /non-null `batch`[^.\n]*(must|required|unconditionally)/i;
  assert.ok(!batchRequirement.test(detail), '§5.4 must not turn a non-null batch into an unconditional requirement');
  // §2 stays the baseline optional-parameter rule this section must agree with.
  assert.ok(skill.includes('when the card\n   row carries one'), '§2 must keep its conditional batch wording');
  assert.ok(skill.includes('`retained.batch` is the passed batch or the document\'s own'), '§2 must keep the omitted-passed-batch echo rule');
});
