#!/usr/bin/env node
// PF-OBS-01A4V-AUD A4 probe (auditor-authored): error localization in bad-doc, both views.
// Snapshots EVERY .panel innerText + crumbs + header before/after the ghost-modal error;
// valid chip must show the in-package sample without error; summary must regain 9 intact panels.
// Usage: node probe-baddoc.mjs <abs path to preview.html>   (writes nothing)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE = 'file://' + process.argv[2];
const VALID = 'ev-prj-a4v00005-receipt-BD1-02e4815';
const GHOST = 'ev-prj-a4v00005-ghost-999';
let failures = 0;
const check = (n, a, ok) => { console.log((ok ? 'PASS' : 'FAIL') + ' ' + n + ' = ' + String(a).slice(0, 140)); if (!ok) failures += 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'a4v-aud-probe-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--disable-extensions', '--hide-scrollbars', '--window-size=1440,1100', '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http=127.0.0.1:9;https=127.0.0.1:9;socks=127.0.0.1:9', '--proxy-bypass-list=<-loopback>', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const net = [];
try {
  let port = 0;
  for (let i = 0; i < 80 && port === 0; i += 1) { try { port = parseInt(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0], 10) || 0; } catch {} await sleep(250); }
  let wsUrl = '';
  for (let i = 0; i < 40 && wsUrl === ''; i += 1) { try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find((t) => t.type === 'page'); if (p) wsUrl = p.webSocketDebuggerUrl; } catch {} await sleep(250); }
  const ws = new globalThis.WebSocket(wsUrl);
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('ws timeout')), 10000); ws.addEventListener('open', () => { clearTimeout(t); res(); }); ws.addEventListener('error', () => rej(new Error('ws error'))); });
  let id = 0; const pending = new Map(); const handlers = [];
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id !== undefined) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } else handlers.forEach((h) => h(m)); });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true }); if (r.exceptionDetails) throw new Error('page exception'); return r.result.value; };
  handlers.push((m) => { if (m.method === 'Network.requestWillBeSent') net.push(m.params.request.url); });
  await send('Network.enable'); await send('Page.enable'); await send('Runtime.enable');
  const load = () => new Promise((res) => handlers.push((m) => { if (m.method === 'Page.loadEventFired') res(); }));
  const click = (sel) => ev(`(() => { const e = document.querySelector('${sel}'); if (!e) return 'missing'; e.click(); return 'clicked'; })()`);
  // every component outside the modal: all panels (summary hidden ones included) + crumbs + header + banner
  const snap = () => ev(`JSON.stringify({summary:[...document.querySelectorAll('#summary-root .panel')].map(p=>p.innerText),detail:[...document.querySelectorAll('#detail-root .panel')].map(p=>p.innerText),detailDisplay:getComputedStyle(document.getElementById('detail-root')).display,crumbs:(document.querySelector('.crumbs')||{}).textContent||null,header:[document.getElementById('schema-id').textContent,document.getElementById('as-of').textContent,document.getElementById('snapshot-id').textContent,document.getElementById('scan-info').textContent,document.getElementById('view-mode').textContent],banner:getComputedStyle(document.getElementById('banner')).display})`);
  let waiter = load();
  await send('Page.navigate', { url: PAGE + '#scenario=bad-doc' }); await waiter; await sleep(150);
  const nSummary = await ev(`document.querySelectorAll('#summary-root .panel').length`);
  check('summary view: 9 panels', nSummary, nSummary === 9);
  const sumBefore = await snap();
  check('click blockers -> detail', await click('[data-open="blockers"]'), 'clicked');
  await sleep(80);
  const nDetail = await ev(`document.querySelectorAll('#detail-root .panel').length`);
  check('detail view: blockers-detail panel rendered', nDetail, nDetail === 1);
  const detBefore = await snap();
  check('detail snapshot non-vacuous (panel text length)', detBefore.length, detBefore.length > 500);
  check('valid chip present', await click(`.ev-chip[data-ev="${VALID}"]`), 'clicked');
  check('valid chip modal: no error div', await ev(`document.getElementById('evidence-modal-error') === null`), true);
  check('valid chip modal: in-package sample', await ev(`((document.querySelector('#modal-root pre')||{}).textContent||'').includes('合成样例')`), true);
  await click('#evidence-modal-close'); await sleep(80);
  check('ghost chip present', await click(`.ev-chip[data-ev="${GHOST}"]`), 'clicked');
  const err = await ev(`(document.getElementById('evidence-modal-error')||{}).innerText || 'missing'`);
  check('ghost modal localized error', err.slice(0, 50), err.includes('证据缺失') && err.includes('仅本弹窗报错'));
  const detAfter = await snap();
  check('ALL panels+crumbs+header unchanged by ghost error (detail)', detAfter === detBefore ? 'identical' : 'CHANGED', detAfter === detBefore);
  await click('#evidence-modal-close'); await sleep(80);
  check('back-btn -> summary', await click('#back-btn'), 'clicked');
  await sleep(80);
  const nBack = await ev(`document.querySelectorAll('#summary-root .panel').length`);
  check('summary regains 9 panels', nBack, nBack === 9);
  const sumAfterBack = await snap();
  const sb = JSON.parse(sumBefore), sab = JSON.parse(sumAfterBack);
  check('9 summary panels identical to pre-detail', JSON.stringify(sab.summary) === JSON.stringify(sb.summary) ? 'identical' : 'CHANGED', JSON.stringify(sab.summary) === JSON.stringify(sb.summary));
  check('header identical after back', JSON.stringify(sab.header) === JSON.stringify(sb.header), JSON.stringify(sab.header) === JSON.stringify(sb.header));
  check('leftover detail panel hidden (display:none), not visible pollution', sab.detailDisplay + '/panels=' + sab.detail.length, sab.detailDisplay === 'none');
  const ghostInSummary = await click(`#summary-root .ev-chip[data-ev="${GHOST}"]`);
  check('ghost chip reachable in summary view', ghostInSummary, ghostInSummary === 'clicked');
  if (ghostInSummary === 'clicked') {
    const err2 = await ev(`(document.getElementById('evidence-modal-error')||{}).innerText || 'missing'`);
    check('summary ghost modal localized error', err2.slice(0, 40), err2.includes('证据缺失'));
    const sumAfterGhost = await snap();
    const sag = JSON.parse(sumAfterGhost);
    check('ALL 9 summary panels unchanged by ghost error', JSON.stringify(sag.summary) === JSON.stringify(sb.summary) ? 'identical' : 'CHANGED', JSON.stringify(sag.summary) === JSON.stringify(sb.summary));
    await click('#evidence-modal-close'); await sleep(80);
  }
  check('valid chip again: no lingering error', await ev(`document.getElementById('evidence-modal-error') === null`), true);
  const nonFile = net.filter((u) => !u.startsWith('file://'));
  check('non-file network events', nonFile.length, nonFile.length === 0);
  console.log('network events total: ' + net.length);
} finally { chrome.kill('SIGKILL'); await sleep(200); try { rmSync(profile, { recursive: true, force: true }); } catch {} }
console.log(failures === 0 ? 'PROBE OK' : 'PROBE FAILED: ' + failures);
process.exit(failures === 0 ? 0 : 1);
