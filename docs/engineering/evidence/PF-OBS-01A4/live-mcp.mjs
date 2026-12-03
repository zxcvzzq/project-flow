#!/usr/bin/env node
/**
 * PF-OBS-01A4 M1/M2 evidence driver (committed as evidence, not shipped code).
 *
 * Drives the REAL MCP stdio entry (plugin/mcp-server.mjs, the exact way DSH's
 * dsh-mcp-client starts it: `node <repo>/plugin/mcp-server.mjs`, cwd=<repo>,
 * no test env overrides) against the authorized root of this repository, and
 * records the raw request/response JSON for M1/M2/M3 evidence.
 *
 * subcommands:
 *   pre      card + detail + negative transcript on the current tree
 *   oldrev   old DESIGN.md revision (from the setup commit) located via git history
 *   cjk      untracked non-ASCII receipt must project unknown (A3-FIX re-verification)
 * outputs under docs/engineering/evidence/PF-OBS-01A4/raw/.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = join(here, '..', '..', '..', '..');
const SERVER = join(REPO, 'plugin/mcp-server.mjs');
const RAW = join(here, 'raw');
mkdirSync(RAW, { recursive: true });

function rpc(messages, label) {
  const input = messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
  const result = spawnSync(process.execPath, [SERVER], {
    input,
    cwd: REPO,
    encoding: 'utf8',
    timeout: 300_000,
    // deliberately NO PROJECT_FLOW_* overrides: this is the host's default entry
    env: { ...process.env, NO_COLOR: '1', FLOW_PROJECT_STATUS_ROOTS: '' },
  });
  const responses = (result.stdout ?? '')
    .trim()
    .split('\n')
    .filter((l) => l !== '')
    .map((l) => JSON.parse(l));
  return { label, exit: result.status, responses };
}

function call(name, args, id) {
  return { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } };
}
const INIT = [
  { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'a4-evidence', version: '1' } } },
  { jsonrpc: '2.0', method: 'notifications/initialized' },
];

const ROOTS = [REPO];

function cmdPre() {
  const base = rpc(
    [...INIT, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, call('flow_version', {}, 2)],
    'startup',
  );
  const names = (base.responses[1]?.result?.tools ?? []).map((t) => t.name);
  const status = rpc([...INIT, call('flow_project_status', { root: ROOTS }, 3)], 'project_status');
  const statusText = status.responses[1]?.result?.content?.[0]?.text ?? '';
  const env = JSON.parse(statusText);
  const findDoc = (relPath) => {
    for (const p of env.projects) {
      for (const d of p.documents) if (d.relPath === relPath) return { doc: d, project: p };
    }
    return null;
  };
  const design = findDoc('docs/DESIGN.md');
  const receipt = findDoc('docs/engineering/tasks/交付-PF-OBS-01A3-FIX.md');
  const evidence = findDoc('docs/engineering/evidence/index.json');
  const bodies = rpc(
    [
      ...INIT,
      call('flow_document_body', { root: ROOTS, doc_id: design.doc.docId, snapshot_id: env.snapshotId, project_id: design.project.projectId, batch: 'PF-OBS-01A4' }, 4),
      call('flow_document_body', { root: ROOTS, doc_id: receipt.doc.docId, locator: receipt.doc.locator }, 5),
      call('flow_document_body', { root: ROOTS, doc_id: 'doc-0000000000' }, 6),
      call('flow_document_body', { root: ROOTS, doc_id: evidence.doc.docId }, 7),
      call('flow_document_body', { root: ROOTS, doc_id: '../../etc/passwd' }, 8),
    ],
    'bodies',
  );
  const out = {
    at: 'subcommand=pre',
    toolNames: names,
    toolCount: names.length,
    snapshotId: env.snapshotId,
    design: design && { docId: design.doc.docId, locator: design.doc.locator, category: design.doc.category },
    receipt: receipt && { docId: receipt.doc.docId, locator: receipt.doc.locator, freshness: receipt.doc.freshness },
    bodies: bodies.responses.map((r) => ({
      id: r.id,
      isError: r.result?.isError ?? null,
      rpcError: r.error ?? null,
      preview: summarize(r),
    })),
  };
  const detailOf = (id) => JSON.parse(bodies.responses.find((r) => r.id === id).result.content[0].text);
  out.detailHappy = (() => {
    const d = detailOf(4);
    if (d.ok !== true) return { failed: d.error ?? d };
    return {
      schema: d.schema,
      ok: d.ok,
      snapshotMatch: d.snapshotId === env.snapshotId,
      snapshotStale: d.snapshotStale,
      retained: d.retained,
      document: d.document,
      source: d.source,
      bodyBytes: Buffer.byteLength(d.body, 'utf8'),
      activeContent: d.activeContent,
      section: d.section ? { kind: d.section.kind, title: d.section.title, found: d.section.found } : null,
    };
  })();
  out.detailReceiptSection = (() => {
    const d = detailOf(5);
    if (d.ok !== true) return { failed: d.error ?? d };
    return { ok: d.ok, locator: d.document.locator, section: d.section && { title: d.section.title, found: d.section.found, firstLines: d.section.text.split('\n').slice(0, 2) } };
  })();
  writeFileSync(join(RAW, 'mcp-live-transcript.json'), JSON.stringify({ startup: base, status: { exit: status.exit }, detail: out }, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ toolCount: names.length, snapshotId: env.snapshotId, happy: out.detailHappy.retained, errors: out.bodies }, null, 2));
}

function summarize(r) {
  const t = r.result?.content?.[0]?.text ?? '';
  try {
    const j = JSON.parse(t);
    return { schema: j.schema ?? null, ok: j.ok, code: j.error?.code ?? null, message: (j.error?.message ?? '').slice(0, 160), stale: j.snapshotStale ?? null };
  } catch {
    return { raw: t.slice(0, 200) };
  }
}

function cmdOldrev() {
  // The DESIGN.md version as committed in the setup commit a6046f3 (pre-A4 content).
  const show = spawnSync('git', ['-c', 'core.quotepath=off', 'show', 'a6046f3:docs/DESIGN.md'], { cwd: REPO, encoding: null, maxBuffer: 64 * 1024 * 1024 });
  if (show.status !== 0) throw new Error('git show failed: ' + show.stderr);
  const rev = createHash('sha256').update(show.stdout).digest('hex');
  const docId = 'doc-' + createHash('sha256').update('docs/DESIGN.md#' + rev, 'utf8').digest('hex').slice(0, 10);
  const run = rpc([...INIT, call('flow_document_body', { root: ROOTS, doc_id: docId, revision: rev, locator: 'docs/DESIGN.md' }, 9)], 'oldrev');
  const text = run.responses[1]?.result?.content?.[0]?.text ?? '';
  const j = JSON.parse(text);
  const same = j.ok === true && createHash('sha256').update(j.body, 'utf8').digest('hex') === rev;
  const out = {
    method: 'flow_document_body with pre-D1 (docId, revision, locator) triple; docId/revision recomputed with the frozen formula over the setup blob',
    setupCommit: 'a6046f3',
    oldRevision: rev,
    oldDocId: docId,
    exit: run.exit,
    response: { ok: j.ok, schema: j.schema, snapshotStale: j.snapshotStale, source: j.source, revisionMatch: same, document: j.document ?? null, error: j.error ?? null },
  };
  writeFileSync(join(RAW, 'mcp-live-oldrev.json'), JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(out, null, 2));
}

function cmdCjk() {
  const run = rpc([...INIT, call('flow_project_status', { root: ROOTS }, 3)], 'cjk');
  const env = JSON.parse(run.responses[1]?.result?.content?.[0]?.text);
  const rows = [];
  for (const p of env.projects) {
    for (const d of p.documents) {
      if (/交付-PF-OBS-01A4|任务书-PF-OBS-01A4/.test(d.relPath)) {
        rows.push({ relPath: d.relPath, docId: d.docId, category: d.category, freshness: d.freshness, dirty: d.freshness?.value === 'unknown' && /uncommitted/.test(String(d.freshness?.reason)) });
      }
    }
  }
  const out = {
    claim: 'A3-FIX re-verification: non-ASCII untracked/dirty docs must project unknown (never current) with intact relPath, through the same index the card uses',
    exit: run.exit,
    snapshotId: env.snapshotId,
    hits: rows,
    nonAsciiCount: env.projects.reduce((n, p) => n + (p.documents ?? []).filter((d) => /[^\x00-\x7F]/.test(d.relPath)).length, 0),
    unknownAmongNonAscii: env.projects.reduce((n, p) => n + (p.documents ?? []).filter((d) => /[^\x00-\x7F]/.test(d.relPath) && d.freshness?.value === 'unknown').length, 0),
  };
  writeFileSync(join(RAW, 'e2e-untracked-cjk.json'), JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(out, null, 2));
}

const [sub] = process.argv.slice(2);
if (sub === 'pre') cmdPre();
else if (sub === 'oldrev') cmdOldrev();
else if (sub === 'cjk') cmdCjk();
else {
  console.error('usage: live-mcp.mjs pre|oldrev|cjk');
  process.exit(2);
}
