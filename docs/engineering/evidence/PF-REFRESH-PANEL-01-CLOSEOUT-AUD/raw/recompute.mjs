import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { isDeepStrictEqual as eq } from 'node:util';

const ROOT = '/private/tmp/pf-c5-live.fuYXhG';
const RAW = path.join(ROOT, 'raw');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const readBuf = (p) => fs.readFileSync(p);
const readText = (p) => fs.readFileSync(p, 'utf8');
const readJson = (p) => JSON.parse(readText(p));
const jsonl = (p) => { const b = readBuf(p); const text = b.toString('utf8'); const pieces = text.split('\n'); const trailingNewline = pieces.at(-1) === ''; if (trailingNewline) pieces.pop(); return { bytes: b.length, sha256: sha(b), lines: pieces.length, trailingNewline, rows: pieces.map(JSON.parse) }; };
const iso = (ms) => typeof ms === 'number' ? new Date(ms).toISOString() : null;
const relative = (p) => path.relative(ROOT, p);
const hashRow = (p) => ({ path: relative(p), bytes: fs.statSync(p).size, sha256: sha(readBuf(p)) });
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function differences(a, b, pointer = '', out = []) {
  if (eq(a, b)) return out;
  if (plain(a) && plain(b)) { for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) differences(a[k], b[k], pointer + '/' + k.replaceAll('~', '~0').replaceAll('/', '~1'), out); return out; }
  if (Array.isArray(a) && Array.isArray(b)) { for (let i = 0; i < Math.max(a.length, b.length); i++) differences(a[i], b[i], pointer + '/' + i, out); return out; }
  out.push({ pointer: pointer || '/', old: a, new: b }); return out;
}

// 1. Raw session snapshots; no derivative analysis is read here.
const snap = path.join(RAW, 'session-snapshots');
const before = jsonl(path.join(snap, 'before-refresh-83a.jsonl'));
const after = jsonl(path.join(snap, 'after-refresh-83a.jsonl'));
const reopen = jsonl(path.join(snap, 'after-reopen-83a.jsonl'));
const appended = after.rows.slice(before.rows.length);
const bySeq = (rows, seq) => rows.find((r) => r.seq === seq);
const userMessages = appended.filter((r) => r.type === 'user/message');
const toolCalls = appended.filter((r) => r.type === 'tool/call');
const toolResults = appended.filter((r) => r.type === 'tool/result');
const assistantMessages = appended.filter((r) => r.type === 'assistant/message');
const call = bySeq(after.rows, 34);
const callArgs = JSON.parse(call.data.arguments);
const resultMessage = bySeq(after.rows, 35).data.message;
const toolPayload = JSON.parse(resultMessage.content[0].text);
const refreshToolFile = readJson(path.join(RAW, 'live-refresh/refresh-tool-result.json'));
const afterB = readJson(path.join(RAW, 'after-B-status.json'));
const initialPayload = JSON.parse(bySeq(before.rows, 17).data.message.content[0].text);
const finalSpecFromFile = readJson(path.join(RAW, 'live-refresh/refresh-final-spec.json'));
const finalTextFromSession = bySeq(after.rows, 38).data.message.content[0].text;
const fenceMatch = finalTextFromSession.match(/```dsh-ui\n([\s\S]*?)\n```/);
const finalSpecFromSession = JSON.parse(fenceMatch[1]);
const headerRow = before.rows.find((r) => r.type === 'request/header');
const contextRow = before.rows.find((r) => r.type === 'request/context');
const inbox = appended.filter((r) => r.type === 'agent/inbox/spliced');
const typeCounts = (rows) => Object.fromEntries([...new Set(rows.map((r) => r.type))].sort().map((t) => [t, rows.filter((r) => r.type === t).length]));
const nextTurnEvents = appended.map((r) => ({ seq: r.seq, type: r.type, time: r.time, iso: iso(r.time), turn: r.data?.turn, step: r.data?.step, callId: r.data?.callId, name: r.data?.name, reason: r.data?.reason }));
const session = {
  before: { path: relative(path.join(snap, 'before-refresh-83a.jsonl')), bytes: before.bytes, sha256: before.sha256, lines: before.lines, trailingNewline: before.trailingNewline, eventTypes: typeCounts(before.rows) },
  after: { path: relative(path.join(snap, 'after-refresh-83a.jsonl')), bytes: after.bytes, sha256: after.sha256, lines: after.lines, trailingNewline: after.trailingNewline, eventTypes: typeCounts(after.rows) },
  reopen: { path: relative(path.join(snap, 'after-reopen-83a.jsonl')), bytes: reopen.bytes, sha256: reopen.sha256, lines: reopen.lines, trailingNewline: reopen.trailingNewline, rowsDeepEqualAfter: eq(reopen.rows, after.rows), rawBytesEqualAfter: readBuf(path.join(snap, 'after-reopen-83a.jsonl')).equals(readBuf(path.join(snap, 'after-refresh-83a.jsonl'))) },
  countDelta: after.lines - before.lines,
  afterPrefix29DeepEqualBefore: eq(after.rows.slice(0, before.lines), before.rows),
  appendedEventTypes: typeCounts(appended),
  nextTurnEvents,
  newTurn: { starts: appended.filter((r) => r.type === 'turn/start').map((r) => ({ seq: r.seq, turn: r.data.turn, time: iso(r.time) })), ends: appended.filter((r) => r.type === 'turn/end').map((r) => ({ seq: r.seq, turn: r.data.turn, reason: r.data.reason, time: iso(r.time) })) },
  userMessages: { count: userMessages.length, events: userMessages.map((r) => ({ seq: r.seq, time: iso(r.time), id: r.data.id, role: r.data.role, source: r.data.source, text: r.data.content[0].text, surfaceOp: r.surfaceOp })) },
  hostInbox: inbox.map((r) => ({ seq: r.seq, time: iso(r.time), target: r.data.target, removedCount: r.data.removedCount ?? 0, inserted: r.data.inserted?.map((m) => ({ id: m.id, role: m.role, source: m.source, text: m.content[0].text })) ?? [] })),
  toolCalls: { count: toolCalls.length, events: toolCalls.map((r) => ({ seq: r.seq, time: iso(r.time), callId: r.data.callId, name: r.data.name, rawArguments: r.data.arguments, parsedArguments: JSON.parse(r.data.arguments) })) },
  toolResults: { count: toolResults.length, events: toolResults.map((r) => ({ seq: r.seq, time: iso(r.time), messageSource: r.data.message.source, toolCallId: r.data.message.toolCallId, isError: r.data.message.isError, contentTypes: r.data.message.content.map((c) => c.type) })) },
  appendedControlCalls: appended.filter((r) => JSON.stringify(r).match(/render_ui|apply_patch|ask_user_question/)).length,
  assistantMessages: assistantMessages.map((r) => ({ seq: r.seq, time: iso(r.time), turn: r.data.turn, step: r.data.step, usage: r.data.usage, contentTypes: r.data.message.content.map((c) => c.type), toolCallNames: r.data.message.content.filter((c) => c.type === 'tool-call').map((c) => c.name), text: r.data.message.content.filter((c) => c.type === 'text').map((c) => c.text).join('') })),
  header: { onlyRows: after.rows.filter((r) => r.type === 'request/header').length, seq: headerRow.seq, time: iso(headerRow.time), provider: headerRow.data.header.config.provider, model: headerRow.data.header.config.model, maxTokens: headerRow.data.header.config.maxTokens, reasoningEffort: headerRow.data.header.config.reasoningEffort, presentInBeforePrefix: before.rows.some((r) => r.type === 'request/header'), newHeaderRowsInTurn2: appended.filter((r) => r.type === 'request/header').length, requestContext: { seq: contextRow.seq, provider: contextRow.data.provider, model: contextRow.data.model, contextWindow: contextRow.data.contextWindow } },
};
const zstdNames = ['before-refresh-session-83a94655-9b7b-4c0f-a5a3-696d75c81a61.zstd', 'after-refresh-83a.zstd', 'after-reopen-83a.zstd'];
session.compressed = Object.fromEntries(zstdNames.map((n) => [n, hashRow(path.join(snap, n))]));
session.compressed.afterBytesEqualReopen = readBuf(path.join(snap, zstdNames[1])).equals(readBuf(path.join(snap, zstdNames[2])));

// 2. Payload comparisons and real data delta.
const snapshotSummary = (p) => ({ asOf: p.asOf, snapshotId: p.snapshotId, schema: p.schema, ok: p.ok, nextCursor: p.nextCursor, scanTruncated: p.scan?.truncated, roots: p.scan?.roots, projectId: p.projects[0].projectId, name: p.projects[0].name, head: p.projects[0].worktrees[0].head, worktreeObservedAt: p.projects[0].worktrees[0].observedAt, stages: p.projects[0].stages.map((s) => ({ id: s.id, plannedCount: s.plannedCount, deliveredCount: s.deliveredCount, acceptedCount: s.acceptedCount })), evidenceCount: p.evidence.length, evidenceKindsAndDocIds: p.evidence.map((e) => ({ kind: e.kind, docId: e.docId ?? null })), diagnostics: p.diagnostics });
const diffAfterBVsTool = differences(afterB, toolPayload);
const diffInitialVsAfterB = differences(initialPayload, afterB);
const diffInitialVsTool = differences(initialPayload, toolPayload);
const payloads = {
  initialFromBeforeSeq17: snapshotSummary(initialPayload),
  beforeClickCliAfterB: snapshotSummary(afterB),
  refreshToolResultSeq35: snapshotSummary(toolPayload),
  afterBFileEqualsToolPayload: eq(afterB, toolPayload),
  refreshToolFileEqualsToolPayload: eq(refreshToolFile, toolPayload),
  afterBVsToolChanged: diffAfterBVsTool,
  afterBVsToolChangedCount: diffAfterBVsTool.length,
  initialVsAfterBChangedCount: diffInitialVsAfterB.length,
  initialVsToolChangedCount: diffInitialVsTool.length,
  initialVsToolChangedPointersByFamily: [...new Set(diffInitialVsTool.map((d) => d.pointer.replace(/\/\d+/g, '/*')))].sort(),
};

// 3. Final panel spec from the actual assistant fence; compare with snapshots + rendered DOM.
const table = finalSpecFromSession.items.find((i) => i.type === 'table');
const buttonsInSpec = finalSpecFromSession.items.filter((i) => i.type === 'button');
const warningsInSpec = finalSpecFromSession.items.filter((i) => i.type === 'callout' && i.tone === 'warning');
const textsInSpec = finalSpecFromSession.items.filter((i) => i.type === 'text').map((i) => i.content);
const finalReplyOutsideFence = finalTextFromSession.replace(/```dsh-ui\n[\s\S]*?\n```/, '').trim();
const readTextRows = ['live-refresh/03-refresh-visible-before-click', 'live-refresh/final-observed', 'reopen-after-refresh/02-expanded-after-refresh'];
const dom = readTextRows.map((n) => { const t = readText(path.join(RAW, n + '.txt')); const buttons = readJson(path.join(RAW, n + '-buttons.json')); return { observation: n, chars: t.length, lines: t.split('\n').length, sha256: sha(Buffer.from(t)), buttonCount: buttons.length, refreshButtons: buttons.filter((b) => typeof b.text === 'string' && b.text.includes('刷新 PF 状态')), completedMarkers: (t.match(/已完成/g) || []).length, markers: { oldSnapshot: t.includes('063986361bdc7fb1'), oldAsOf: t.includes('2026-12-21T16:55:54.719Z'), newSnapshot: t.includes('d356cf6b010f0494'), newAsOf: t.includes('2026-12-21T17:02:54.781Z'), newHeadPrefix: t.includes('a68d20a0'), newStageId: t.includes('C5-LIVE-B'), newStagePartialReason: t.includes('no verdict token found for: T-C5-LIVE-B; counted 0 there without claiming unadjudicated'), refreshConfirmation: t.includes('已刷新（整面替换）'), wholeReplaceText: t.includes('刷新面板: 整面替换（不追加）'), clickWarning: t.includes('点击会向模型发送刷新请求，可能产生推理费用，刷新结果以返回的快照为准。点击由宿主把 [genui-action] 作为用户消息交给模型，可能触发模型推理、数据外发和费用；会话忙碌或结束时动作可能丢失，点击不等于读取成功或通知。'), oldHeadString: t.includes('b1200dce') } }; });
const oldHeadContexts = readText(path.join(RAW, 'live-refresh/final-observed.txt')).split('\n').filter((l) => l.includes('b1200dce'));
const reopenReadbackText = readText(path.join(RAW, 'reopen-after-refresh/02-expanded-after-refresh.txt'));
const reopenReadbackBefore = readText(path.join(RAW, 'live-refresh/03-refresh-visible-before-click.txt'));
const panel = {
  replyTextOutsideFence: finalReplyOutsideFence,
  extractedFromSessionFenceEqualsSnapshottedFinalSpecJson: eq(finalSpecFromSession, finalSpecFromFile),
  topLevelKeys: Object.keys(finalSpecFromSession),
  title: finalSpecFromSession.title, panel: finalSpecFromSession.panel, hasOwnAppend: Object.hasOwn(finalSpecFromSession, 'append'), itemsCount: finalSpecFromSession.items.length, itemTypes: finalSpecFromSession.items.map((i) => i.type),
  table, buttons: buttonsInSpec, warnings: warningsInSpec, texts: textsInSpec,
  dom, oldHeadContextsInFinalDomText: oldHeadContexts, oldHeadOnlyAsDocumentHistory: oldHeadContexts.length === 1 && oldHeadContexts[0].includes('文档：2 份任务包') && oldHeadContexts[0].includes('A：doc-26d201bc11') && oldHeadContexts[0].includes('docCommit b1200dce8b2ee06e085ccccff5967faff5635a84') && oldHeadContexts[0].includes('targetHead a68d20a0a576f5c67f638bcd5a4e6fbbf5a889b1'),
  reopenedFreshReadbackHasNewValuesAndNoOldSnapshotOrAsOf: ['snapshotId: d356cf6b010f0494', 'asOf: 2026-12-21T17:02:54.781Z', 'a68d20a0', 'C5-LIVE-B', 'no verdict token found for: T-C5-LIVE-B; counted 0 there without claiming unadjudicated'].every((s) => reopenReadbackText.includes(s)) && !reopenReadbackText.includes('063986361bdc7fb1') && !reopenReadbackText.includes('2026-12-21T16:55:54.719Z'),
  beforeHasOldAndNotNew: ['063986361bdc7fb1', '2026-12-21T16:55:54.719Z'].every((s) => reopenReadbackBefore.includes(s)) && !reopenReadbackBefore.includes('d356cf6b010f0494'),
};
const imageRows = readTextRows.map((n) => { const p = path.join(RAW, n + '.png'); const b = readBuf(p); return { observation: n, bytes: b.length, sha256: sha(b), pngSignatureHex: b.subarray(0, 8).toString('hex'), width: b.readUInt32BE(16), height: b.readUInt32BE(20), colorType: b[25] }; });

// 4. Local budget/usage records; recompute arithmetic from finalized rows and recorded usage fields.
const budget = path.join(RAW, 'budget-before-refresh-ledger.jsonl');
const afterBudget = path.join(RAW, 'budget-after-refresh-ledger.jsonl');
const beforeLedger = jsonl(budget); const afterLedger = jsonl(afterBudget);
const finalizer = (l) => ({ seq: l.seq, at: l.ts, id: l.id, status: l.status, outcome: l.outcome, chargeU: l.chargeU, reservationU: l.reservationU, releasedU: l.releasedU, usage: l.usage, stopSeen: l.stopSeen, overrun: l.overrun });
const admitter = (l) => ({ seq: l.seq, at: l.ts, id: l.id, model: l.model, bodyBytes: l.bodyBytes, maxTokens: l.maxTokens, reservationU: l.reservationU, stream: l.stream });
const summarized = (l) => ({ bytes: l.bytes, sha256: l.sha256, lines: l.lines, events: l.rows.map((e) => ({ seq: e.seq, ts: e.ts, event: e.event, id: e.id ?? null, status: e.status ?? null, reason: e.reason ?? null, model: e.model ?? null, reservationU: e.reservationU ?? null, chargeU: e.chargeU ?? null })) });
const sum = (vals) => vals.reduce((a, v) => a + BigInt(v), 0n);
const admits = afterLedger.rows.filter((e) => e.event === 'admit');
const finals = afterLedger.rows.filter((e) => e.event === 'finalize');
const rejects = afterLedger.rows.filter((e) => e.event === 'reject');
const beforeAdmits = beforeLedger.rows.filter((e) => e.event === 'admit');
const beforeFinals = beforeLedger.rows.filter((e) => e.event === 'finalize');
const recomputedCharge = sum(finals.map((e) => e.chargeU));
const beforeCharge = sum(beforeFinals.map((e) => e.chargeU));
const refreshFinals = finals.filter((e) => ['req-0008', 'req-0010'].includes(e.id));
const refreshDeltaRecomputed = sum(refreshFinals.map((e) => e.chargeU));
const beforeSummary = readJson(path.join(RAW, 'budget-before-refresh-summary.json'));
const afterSummary = readJson(path.join(RAW, 'budget-after-refresh-summary.json'));
const immediatelyBefore = jsonl(path.join(RAW, 'budget-immediately-before-click-observation.jsonl'));
const proxyLedger = path.join(ROOT, 'proxy/budget-ledger.jsonl'); const proxySummary = path.join(ROOT, 'proxy/budget-summary.json');
const budgetResult = {
  beforeLedger: summarized(beforeLedger), afterLedger: summarized(afterLedger),
  afterPrefixBeforeEquals: eq(afterLedger.rows.slice(0, beforeLedger.lines), beforeLedger.rows),
  immediatelyBeforeClick: summarized(immediatelyBefore),
  immediatelyBeforeClickEqualsAfterPrefix7: eq(immediatelyBefore.rows, afterLedger.rows.slice(0, 7)),
  recomputed: { budgetU: afterSummary.budgetU, chargedBeforeU: beforeCharge.toString(), chargedAfterU: recomputedCharge.toString(), refreshDeltaU: refreshDeltaRecomputed.toString(), remainingU: (BigInt(afterSummary.budgetU) - recomputedCharge).toString(), beforeAdmitted: beforeAdmits.length, beforeFinalized: beforeFinals.length, afterAdmitted: admits.length, afterFinalized: finals.length, afterRejected: rejects.length, outstandingReservedU: (sum(admits.map((e) => e.reservationU)) - sum(finals.map((e) => BigInt(e.releasedU) + BigInt(e.chargeU)))).toString(), heldWorstCase: 0 },
  matchesBeforeSummary: { committedU: beforeSummary.committedU === beforeCharge.toString(), remainingU: beforeSummary.remainingU === (BigInt(beforeSummary.budgetU) - beforeCharge).toString(), admitted: beforeSummary.admitted === beforeAdmits.length, finalized: beforeSummary.finalized === beforeFinals.length, rejected: beforeSummary.rejected === beforeLedger.rows.filter((e) => e.event === 'reject').length },
  matchesAfterSummary: { committedU: afterSummary.committedU === recomputedCharge.toString(), remainingU: afterSummary.remainingU === (BigInt(afterSummary.budgetU) - recomputedCharge).toString(), admitted: afterSummary.admitted === admits.length, finalized: afterSummary.finalized === finals.length, rejected: afterSummary.rejected === rejects.length },
  refreshAdmissions: admits.filter((e) => ['req-0008', 'req-0010'].includes(e.id)).map(admitter),
  refreshFinalizations: refreshFinals.map(finalizer),
  rejections: rejects.map((e) => ({ seq: e.seq, ts: e.ts, status: e.status, reason: e.reason, model: e.model, bodyBytes: e.bodyBytes, reservationU: e.reservationU, chargeU: e.chargeU ?? null })),
  rejectLiesAfterClickStart: (() => { const t0 = Date.parse('2026-12-21T17:02:53.252Z'); const t1 = Date.parse('2026-12-21T17:02:57.661Z'); return rejects.map((e) => ({ seq: e.seq, ts: e.ts, insideClickToTurnEnd: Date.parse(e.ts) >= t0 && Date.parse(e.ts) <= t1 })); })(),
  recomputeFromUsage: finals.map((e) => { const u = e.usage; const totalInput = BigInt(u.input_tokens) + BigInt(u.cache_read_input_tokens || 0) + BigInt(u.cache_creation_input_tokens || 0); const estimate = (totalInput * 200n * 2n) + BigInt(u.output_tokens) * 800n * 2n; return { id: e.id, input_tokens: u.input_tokens, output_tokens: u.output_tokens, cache_read_input_tokens: u.cache_read_input_tokens, cache_creation_input_tokens: u.cache_creation_input_tokens, totalInput: totalInput.toString(), recordedChargeU: e.chargeU, highRateUncachedSafetyFormulaU: estimate.toString(), equals: estimate.toString() === e.chargeU }; }),
  rawSessionUsageMatchesLedger: finals.filter((e) => ['req-0008', 'req-0010'].includes(e.id)).map((e) => { const seq = e.id === 'req-0008' ? 33 : 38; const u = bySeq(after.rows, seq).data.usage; return { id: e.id, assistantSeq: seq, rawUsage: u, ledgerUsage: e.usage, equal: u.inputTokens === e.usage.input_tokens && u.outputTokens === e.usage.output_tokens && u.cacheReadTokens === e.usage.cache_read_input_tokens && u.cacheWriteTokens === e.usage.cache_creation_input_tokens }; }),
  sealedAfterProxyLedgerEqual: sha(readBuf(afterBudget)) === sha(readBuf(proxyLedger)), sealedAfterProxySummaryEqual: sha(readBuf(path.join(RAW, 'budget-after-refresh-summary.json'))) === sha(readBuf(proxySummary)),
  liveProxyLedgerFiledNow: hashRow(proxyLedger), liveProxySummaryFiledNow: hashRow(proxySummary), afterProxyLedgerRowsEqual: eq(jsonl(proxyLedger).rows, afterLedger.rows),
  billingAuthoritative: afterSummary.billingAuthoritative, note: afterSummary.note, pricing: afterSummary.pricing,
};

// 5. Derivative claims are recorded only as claims, not accepted as verification.
const evaluation = readJson(path.join(RAW, 'live-refresh/evaluation.json'));
const sessionAnalysis = readJson(path.join(RAW, 'live-refresh/session-analysis.json'));
const derivatives = { evaluationTopKeys: Object.keys(evaluation), evaluationTechnicalChecksPass: evaluation.technicalChecksPass, evaluationVerdict: evaluation.verdict ?? null, sessionAnalysisTopKeys: Object.keys(sessionAnalysis), note: 'derived outputs were not used as proof; raw JSONL, payloads, ledger, and DOM/image files were read above' };

// 6. Probe residuals and reopen summary/incident records.
const refreshProbe = readJson(path.join(RAW, 'live-refresh/refresh-result.json'));
const precheckProbe = readJson(path.join(RAW, 'live-refresh-precheck-noclick/refresh-result.json'));
const precheckIncident = readText(path.join(RAW, 'live-refresh-precheck-noclick/INCIDENT.md'));
const reopenSummary = readJson(path.join(RAW, 'reopen-after-refresh/summary.json'));
const budgetComparison = readJson(path.join(RAW, 'budget-comparison.json'));
const residuals = { liveProbeResult: refreshProbe, precheckResult: precheckProbe, reopenSummary, reopenSummaryHash: hashRow(path.join(RAW, 'reopen-after-refresh/summary.json')), budgetComparison, progressRows: jsonl(path.join(RAW, 'live-refresh/progress.jsonl')).rows, precheckIncidentMentions405: precheckIncident.includes('405') && precheckIncident.includes('method_not_allowed'), liveExitFileText: readText(path.join(ROOT, 'logs/refresh-live.exit')), precheckExitFileText: readText(path.join(ROOT, 'logs/refresh-live-precheck-noclick.exit')), liveStdoutEndsWithError: readText(path.join(ROOT, 'logs/refresh-live.stdout')).trimEnd().split('\n').at(-1), precheckStdout: readText(path.join(ROOT, 'logs/refresh-live-precheck-noclick.stdout')).trimEnd(), sourceLines: { catchExitCode2: readText(path.join(ROOT, 'work/refresh-live.mjs')).split('\n').slice(78, 84).map((s) => s.trim()), oldHeadIsASuccessCriterion: readText(path.join(ROOT, 'work/refresh-live.mjs')).split('\n').filter((l) => l.includes('oldHead=text.includes') || l.includes('oldHead=f.text.includes')).map((s) => s.trim()) } };

// 7. Key file hashes; no dsh-home or credential file is in this list or read anywhere.
const keyFiles = [
  'C5-LIVE-EVIDENCE-MANIFEST.json','C5-LIVE-EVIDENCE-SHA256SUMS','C5-LIVE-RECEIPT.sha256','C5-LIVE-REAL-REFRESH-RECEIPT.md',
  'raw/session-snapshots/before-refresh-83a.jsonl','raw/session-snapshots/after-refresh-83a.jsonl','raw/session-snapshots/after-reopen-83a.jsonl','raw/session-snapshots/before-refresh-session-83a94655-9b7b-4c0f-a5a3-696d75c81a61.zstd','raw/session-snapshots/after-refresh-83a.zstd','raw/session-snapshots/after-reopen-83a.zstd',
  'raw/budget-before-refresh-ledger.jsonl','raw/budget-after-refresh-ledger.jsonl','raw/budget-before-refresh-summary.json','raw/budget-after-refresh-summary.json','raw/budget-immediately-before-click-observation.jsonl','proxy/budget-ledger.jsonl','proxy/budget-summary.json',
  'raw/live-refresh/03-refresh-visible-before-click.png','raw/live-refresh/final-observed.png','raw/reopen-after-refresh/02-expanded-after-refresh.png','raw/live-refresh/refresh-final-spec.json','raw/live-refresh/refresh-tool-result.json','raw/after-B-status.json','raw/live-refresh/evaluation.json','raw/live-refresh/session-analysis.json','raw/reopen-after-refresh/summary.json','raw/live-refresh/refresh-result.json','raw/live-refresh-precheck-noclick/refresh-result.json','raw/live-refresh/progress.jsonl','logs/refresh-live.exit','logs/refresh-live-precheck-noclick.exit','work/refresh-live.mjs','proxy/budget-proxy.cjs'
];
const output = { schema: 'pf-c5-closeout-independent-recompute.v1', auditorScript: 'raw/recompute.mjs', node: process.version, sourceRootReadOnly: ROOT, archiveReadOnly: 'docs/engineering/evidence/PF-C5-LIVE-20261221', sessions: session, payloads, panel, images: imageRows, budget: budgetResult, derivatives, residuals, keyFileHashes: keyFiles.map((f) => hashRow(path.join(ROOT, f))) };
process.stdout.write(JSON.stringify(output, null, 2) + '\n');
