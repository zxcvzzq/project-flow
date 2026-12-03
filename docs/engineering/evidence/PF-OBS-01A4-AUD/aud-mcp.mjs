#!/usr/bin/env node
/**
 * PF-OBS-01A4-AUD · independent MCP stdio + CLI contract re-verification (A1/A5).
 * Written by the auditor from the contract (DESIGN §5.20.2 / adapter header), NOT a copy
 * of the builder's live-mcp.mjs (LESSON-GEN-003: reopen inputs independently).
 * Writes only its own transcript under this evidence dir; fixtures (if any) live in /tmp.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = '/Applications/My_everything/dsh/project-flow-obs-a4-aud';
const OUT = join(REPO, 'docs/engineering/evidence/PF-OBS-01A4-AUD/raw');
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const shaBuf = (b) => createHash('sha256').update(b).digest('hex');
const checks = [];
function check(name, ok, fact) { checks.push({ name, ok: !!ok, fact }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${fact ? ' :: ' + String(fact).slice(0, 220) : ''}`); }

function cleanEnv(extra = {}) {
  const env = { ...process.env, NO_COLOR: '1', FLOW_PROJECT_STATUS_ROOTS: '', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  delete env.PROJECT_FLOW_CLI; delete env.PROJECT_FLOW_OBS_DETAIL;
  return { ...env, ...extra };
}

function session(extra = {}) {
  const child = spawn(process.execPath, ['plugin/mcp-server.mjs'], { cwd: REPO, env: cleanEnv(extra), stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = ''; const pending = new Map(); let nextId = 0; const rawLines = [];
  child.stdout.on('data', (d) => {
    buf += d.toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      if (line.trim() === '') continue;
      rawLines.push(line);
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    }
  });
  let stderr = ''; child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
  const rpc = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) }) + '\n');
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout ' + method)); } }, 120000);
  });
  const notify = (method, params) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, ...(params === undefined ? {} : { params }) }) + '\n');
  const call = async (name, args) => {
    const r = await rpc('tools/call', { name, arguments: args });
    return r;
  };
  const end = () => new Promise((resolve) => { child.on('exit', (code) => resolve({ code, stderr, rawLines })); child.stdin.end(); });
  return { rpc, notify, call, end, child };
}
const textOf = (r) => r?.result?.content?.[0]?.text ?? null;
const jsonOf = (r) => { const t = textOf(r); try { return JSON.parse(t); } catch { return null; } };

const transcript = { sessions: {} };

// ---------------------------------------------------------------- session A
const A = session();
const init = await A.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aud-a4-independent', version: '0' } });
A.notify('notifications/initialized');
check('A.initialize serverInfo 0.3.0 / protocol 2025-06-18', init?.result?.serverInfo?.version === '0.3.0' && init?.result?.protocolVersion === '2025-06-18', JSON.stringify(init?.result?.serverInfo));
const tools = await A.rpc('tools/list');
const toolList = tools?.result?.tools ?? [];
const dbTool = toolList.find((t) => t.name === 'flow_document_body');
check('A.tools/list 20 tools incl flow_document_body readOnly', toolList.length === 20 && dbTool?.annotations?.readOnlyHint === true && dbTool?.inputSchema?.additionalProperties === false, `count=${toolList.length}`);
const ver = await A.call('flow_version', {});
check('A.flow_version works', ver?.result !== undefined && ver?.result?.isError !== true, (textOf(ver) ?? '').slice(0, 120));

const st = await A.call('flow_project_status', { root: [REPO] });
const E = jsonOf(st);
check('A.project-status schema/snapshot', E?.schema === 'project-status.v1' && /^[0-9a-f]{16}$/.test(E?.snapshotId ?? ''), `snapshotId=${E?.snapshotId} projects=${E?.projects?.length}`);
const proj = E.projects[0];
const docs = proj.documents ?? [];
const byCat = {};
for (const d of docs) byCat[d.category] = (byCat[d.category] ?? 0) + 1;
const design = docs.find((d) => d.relPath === 'docs/DESIGN.md');
const designEv = (E.evidence ?? []).find((e) => e.docId === design?.docId && e.projectId === proj.projectId);
check('A.DESIGN.md indexed with evidence revision', !!design && /^[0-9a-f]{64}$/.test(designEv?.revision ?? ''), `docId=${design?.docId} cat=${design?.category}`);

// pagination surface (single project here; continuation exercised in aud-negative 2-project fixture)
const p1 = await A.call('flow_project_status', { root: [REPO], limit: 1 });
const P1 = jsonOf(p1);
check('A.limit=1 pages projects', P1?.projects?.length === 1, `nextCursor=${P1?.nextCursor}`);
const badCur = await A.call('flow_project_status', { root: [REPO], cursor: 'not-a-cursor' });
const badCurJ = jsonOf(badCur);
check('A.malformed cursor refused locally', badCur?.result?.isError === true || badCur?.error !== undefined, JSON.stringify(badCurJ?.error ?? badCur?.error ?? '').slice(0, 160));
// cross-snapshot cursor: valid shape, wrong snapshotId
const forged = Buffer.from(JSON.stringify({ v: 1, snapshotId: '0000000000000000', offset: 0 }), 'utf8').toString('base64url');
const xCur = await A.call('flow_project_status', { root: [REPO], cursor: forged });
const xCurJ = jsonOf(xCur);
check('A.cross-snapshot cursor refused', xCur?.result?.isError === true || xCur?.error !== undefined, JSON.stringify(xCurJ?.error ?? xCur?.error ?? '').slice(0, 200));

// happy detail with retention keys
const happyArgs = { root: [REPO], doc_id: design.docId, snapshot_id: E.snapshotId, project_id: proj.projectId, batch: 'PF-OBS-01A4-AUD' };
const happy = await A.call('flow_document_body', happyArgs);
const H = jsonOf(happy);
check('A.detail happy ok + retained echo + snapshotStale=false', H?.ok === true && H?.schema === 'observatory-detail.v1' && H?.snapshotStale === false && H?.retained?.projectId === proj.projectId && H?.retained?.batch === 'PF-OBS-01A4-AUD' && H?.retained?.snapshotIdRequested === E.snapshotId, `bodyBytes=${Buffer.byteLength(H?.body ?? '', 'utf8')}`);
check('A.detail body sha == indexed revision (clean tree)', sha(H?.body ?? '') === designEv?.revision && H?.document?.revisionDrift === false, `rev=${H?.document?.revision}`);
check('A.detail renderHint inert', H?.activeContent?.renderHint === 'inert', JSON.stringify(H?.activeContent));

// deep-equal MCP vs direct CLI, back-to-back (no repo writes between)
const cliArgs = ['get', '--json', `--root=${REPO}`, `--doc=${design.docId}`, `--snapshot-id=${E.snapshotId}`, `--project-id=${proj.projectId}`, '--batch=PF-OBS-01A4-AUD'];
const direct = spawnSync(process.execPath, ['plugin/observatory-detail.mjs', ...cliArgs], { cwd: REPO, env: cleanEnv(), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
let DJ = null; try { DJ = JSON.parse(direct.stdout); } catch {}
check('A.deep-equal MCP vs CLI (same snapshot)', direct.status === 0 && DJ !== null && JSON.stringify(DJ) === JSON.stringify(H), `cliExit=${direct.status} snapshotEqual=${DJ?.snapshotId === H?.snapshotId}`);

// old revision via bounded git history (independent recompute of the frozen formula)
const oldBlob = spawnSync('git', ['--no-optional-locks', 'show', 'a6046f3:docs/DESIGN.md'], { cwd: REPO, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
const oldRev = shaBuf(oldBlob.stdout);
const oldDocId = 'doc-' + sha('docs/DESIGN.md#' + oldRev).slice(0, 10);
const old = await A.call('flow_document_body', { root: [REPO], doc_id: oldDocId, revision: oldRev, locator: 'docs/DESIGN.md' });
const O = jsonOf(old);
const d2old = JSON.parse(readFileSync(join(REPO, 'docs/engineering/evidence/PF-OBS-01A4/raw/mcp-live-oldrev.json'), 'utf8'));
const d2oldText = JSON.stringify(d2old);
check('A.oldrev located via git, sha matches request', O?.ok === true && O?.source?.kind === 'git' && sha(O?.body ?? '') === oldRev, `commit=${O?.source?.commit}`);
check('A.oldrev commit equals D2 record 6c27189b…', O?.source?.commit === '6c27189b23ea9cc4979287a6f0a4af571376f92a' && d2oldText.includes('6c27189b23ea9cc4979287a6f0a4af571376f92a'), `d2contains=${d2oldText.includes('6c27189b23ea9cc4979287a6f0a4af571376f92a')}`);

// negatives through MCP
const ni = await A.call('flow_document_body', { root: [REPO], doc_id: 'doc-0000000000' });
const NI = jsonOf(ni);
check('A.unindexed docId → not_indexed (local isError)', ni?.result?.isError === true && NI?.error?.code === 'not_indexed', JSON.stringify(NI?.error ?? '').slice(0, 140));
const evDoc = docs.find((d) => d.category === 'evidence');
const ev = await A.call('flow_document_body', { root: [REPO], doc_id: evDoc.docId });
const EV = jsonOf(ev);
check('A.evidence docId → evidence_metadata_only', ev?.result?.isError === true && EV?.error?.code === 'evidence_metadata_only', `relPath=${evDoc?.relPath}`);
const trav = await A.call('flow_document_body', { root: [REPO], doc_id: '../../etc/passwd' });
check('A.traversal doc_id → JSON-RPC -32602', trav?.error?.code === -32602, JSON.stringify(trav?.error ?? '').slice(0, 140));
const sup = await A.call('flow_document_body', { root: [REPO], doc_id: design.docId, extra_param: 'x' });
check('A.parameter superset → JSON-RPC -32602', sup?.error?.code === -32602, JSON.stringify(sup?.error ?? '').slice(0, 160));
const stale = await A.call('flow_document_body', { root: [REPO], doc_id: design.docId, snapshot_id: '0000000000000000' });
const ST = jsonOf(stale);
check('A.unknown snapshot_id → snapshotStale=true, keys retained', ST?.ok === true && ST?.snapshotStale === true && ST?.retained?.snapshotIdRequested === '0000000000000000' && ST?.snapshotId === E.snapshotId, `current=${ST?.snapshotId}`);
const tam = await A.call('flow_document_body', { root: [REPO], doc_id: design.docId, locator: 'docs/DESIGN.md#sec=不存在的章节' });
const TAM = jsonOf(tam);
check('A.tampered locator → locator_mismatch', tam?.result?.isError === true && TAM?.error?.code === 'locator_mismatch', JSON.stringify(TAM?.error ?? '').slice(0, 140));
const noRoot = await A.call('flow_document_body', { doc_id: design.docId });
const NR = jsonOf(noRoot);
check('A.no root (env empty) → input refusal, never cwd', noRoot?.result?.isError === true && NR?.ok === false, JSON.stringify(NR?.error ?? '').slice(0, 160));

// D2 shape comparison (field sets, not snapshot values: trees differ by AUD setup + audit evidence)
const d2 = JSON.parse(readFileSync(join(REPO, 'docs/engineering/evidence/PF-OBS-01A4/raw/mcp-live-transcript.json'), 'utf8'));
const d2happy = d2?.detail?.detailHappy;
const keyCmp = (a, b) => JSON.stringify(Object.keys(a ?? {}).sort()) === JSON.stringify(Object.keys(b ?? {}).sort());
const shapeOk = d2happy && H && d2happy.schema === H.schema && keyCmp(d2happy.retained, H.retained) && keyCmp(d2happy.document, H.document) && keyCmp(d2happy.source, H.source) && keyCmp(d2happy.activeContent, H.activeContent);
check('A.envelope field sets == D2 detailHappy (retained/document/source/activeContent)', !!shapeOk, `schema=${H?.schema}`);
const d2neg = (d2?.detail?.bodies ?? []).filter((b) => b.id >= 6).map((b) => b.preview?.code ?? b.rpcError?.code);
check('A.D2 negative codes reproduced (not_indexed/evidence_metadata_only/-32602)', JSON.stringify(d2neg) === JSON.stringify(['not_indexed', 'evidence_metadata_only', -32602]) && NI?.error?.code === 'not_indexed' && EV?.error?.code === 'evidence_metadata_only' && trav?.error?.code === -32602, JSON.stringify(d2neg));
const hKeys = H ? Object.keys(H).sort() : null;
check('A.toolNames == D2 toolNames (20)', JSON.stringify(toolList.map((t) => t.name).sort()) === JSON.stringify([...(d2?.detail?.toolNames ?? [])].sort()), `d2count=${d2?.detail?.toolCount}`);

transcript.sessions.A = { checks: checks.map((c) => ({ ...c })), snapshotId: E?.snapshotId, docCount: docs.length, byCat, designDocId: design?.docId, oldRev, oldDocId, happyEnvelopeKeys: hKeys, responses: { initialize: init, toolsListCount: toolList.length, happy: H ? { ...H, body: `<${Buffer.byteLength(H.body ?? '', 'utf8')} bytes>` } : null, oldrev: O ? { ...O, body: `<${Buffer.byteLength(O.body ?? '', 'utf8')} bytes>` } : null, negatives: { not_indexed: NI, evidence_metadata_only: EV, traversal: trav?.error, superset: sup?.error, stale: ST ? { ...ST, body: '<omitted>' } : null, locator_mismatch: TAM, noRoot: NR } } };
const aEnd = await A.end();
check('A.session clean exit, no stderr stack', aEnd.code === 0 && !/^\s+at\s/m.test(aEnd.stderr), `exit=${aEnd.code} stderr=${aEnd.stderr.slice(0, 120)}`);

// ---------------------------------------------------------------- session B (lazy marker)
const tmp = mkdtempSync(join(tmpdir(), 'aud-a4-'));
const marker = join(tmp, 'marker.jsonl');
const wrapper = join(tmp, 'wrapper.mjs');
writeFileSync(wrapper, [
  "import { spawnSync } from 'node:child_process';",
  "import { appendFileSync, writeSync } from 'node:fs';",
  `appendFileSync(${JSON.stringify(marker)}, JSON.stringify(process.argv.slice(2)) + '\\n');`,
  `const r = spawnSync(process.execPath, [${JSON.stringify(join(REPO, 'plugin/observatory-detail.mjs'))}, ...process.argv.slice(2)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });`,
  "writeSync(1, r.stdout ?? ''); writeSync(2, r.stderr ?? ''); process.exit(r.status ?? 2);",
].join('\n'));
const B = session({ PROJECT_FLOW_OBS_DETAIL: wrapper });
await B.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aud-a4-lazy', version: '0' } });
B.notify('notifications/initialized');
await B.rpc('tools/list');
await B.call('flow_version', {});
await B.call('flow_project_status', { root: [REPO] });
const markerBefore = existsSync(marker) ? readFileSync(marker, 'utf8') : '';
check('B.lazy: startup+list+version+status never spawn adapter', markerBefore === '', `markerBytes=${markerBefore.length}`);
const stB = await B.call('flow_project_status', { root: [REPO] });
const EB = jsonOf(stB);
const designB = EB.projects[0].documents.find((d) => d.relPath === 'docs/DESIGN.md');
const hb = await B.call('flow_document_body', { root: [REPO], doc_id: designB.docId });
const markerAfter = readFileSync(marker, 'utf8').trim().split('\n').filter(Boolean);
check('B.lazy: first detail call spawns adapter exactly once', markerAfter.length === 1 && jsonOf(hb)?.ok === true, `spawns=${markerAfter.length}`);
await B.call('flow_version', {});
check('B.lazy: later other tools add no spawns', readFileSync(marker, 'utf8').trim().split('\n').filter(Boolean).length === 1, '');
transcript.sessions.B = { markerBefore, markerAfter };
await B.end();

// ---------------------------------------------------------------- session C (broken adapter)
const C = session({ PROJECT_FLOW_OBS_DETAIL: join(tmp, 'does-not-exist.mjs') });
await C.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aud-a4-broken', version: '0' } });
C.notify('notifications/initialized');
const broken = await C.call('flow_document_body', { root: [REPO], doc_id: 'doc-0000000000' });
const BJ = jsonOf(broken);
check('C.broken adapter → adapter_unavailable, local isError, no stack', broken?.result?.isError === true && BJ?.error?.code === 'adapter_unavailable' && !/^\s+at\s/m.test(textOf(broken) ?? ''), JSON.stringify(BJ?.error ?? '').slice(0, 160));
const after = await C.rpc('tools/list');
check('C.same session keeps serving after adapter failure', (after?.result?.tools ?? []).length === 20, '');
transcript.sessions.C = { broken: BJ, toolsAfter: (after?.result?.tools ?? []).length };
const cEnd = await C.end();
check('C.session clean exit', cEnd.code === 0, `exit=${cEnd.code}`);

transcript.checks = checks;
writeFileSync(join(OUT, 'aud-mcp-transcript.json'), JSON.stringify(transcript, null, 2));
const failed = checks.filter((c) => !c.ok);
console.log(`\nSUMMARY: ${checks.length - failed.length}/${checks.length} pass`);
process.exit(failed.length === 0 ? 0 : 1);
