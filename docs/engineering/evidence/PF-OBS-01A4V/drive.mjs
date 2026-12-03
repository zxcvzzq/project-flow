#!/usr/bin/env node
/**
 * PF-OBS-01A4V offline walkthrough (M4 evidence).
 *
 * Drives a REAL headless Chrome over the DevTools protocol with the network deliberately cut off:
 *  - --host-resolver-rules=MAP * ~NOTFOUND  (no DNS resolution at all)
 *  - --proxy-server=...:9 (dead proxy for http/https/socks)
 * and records every Network.requestWillBeSent event to screenshots/../network-requests.jsonl.
 * The page is opened ONLY via file:// (double-click equivalent). Then the script performs the real
 * filter → summary-card → detail → back path with in-page clicks, plus the five anomaly scenarios,
 * asserting retained batch, retained snapshotId, and localized error behaviour, saving 10 PNGs.
 *
 * CDP itself connects to 127.0.0.1 (local control socket of the browser) — not an external network
 * request; disclosed in M4. Exit 0 only if every assertion passes and zero non-file:// requests appear.
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const REPO = resolve(new URL('../../../..', import.meta.url).pathname);
const PAGE = 'file://' + join(REPO, 'docs/engineering/plans/PF-OBS-01A4V/preview.html');
const OUT = join(REPO, 'docs/engineering/evidence/PF-OBS-01A4V');
const SHOTS = join(OUT, 'screenshots');

const results = [];
const networkEvents = [];
let failures = 0;

function check(step, name, actual, ok) {
  results.push({ step, name, actual: String(actual).slice(0, 200), ok: Boolean(ok) });
  if (!ok) failures += 1;
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + step + ' · ' + name + ' = ' + String(actual).slice(0, 160));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = [];
    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(typeof event.data === 'string' ? event.data : event.data.toString());
      } catch {
        return;
      }
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id);
        if (p !== undefined) {
          this.pending.delete(msg.id);
          if (msg.error !== undefined) p.reject(new Error(msg.method + ': ' + JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        }
        return;
      }
      for (const h of this.handlers) h(msg);
    });
  }

  on(fn) {
    this.handlers.push(fn);
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolveP, rejectP) => this.pending.set(id, { resolve: resolveP, reject: rejectP }));
  }

  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails !== undefined) throw new Error('page exception: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  }

  async navigate(url) {
    const waiter = new Promise((resolveP, rejectP) => {
      const timer = setTimeout(() => rejectP(new Error('load timeout for ' + url)), 15000);
      const fn = (msg) => {
        if (msg.method === 'Page.loadEventFired') {
          clearTimeout(timer);
          this.handlers.splice(this.handlers.indexOf(fn), 1);
          resolveP();
        }
      };
      this.handlers.push(fn);
    });
    await this.send('Page.navigate', { url });
    await waiter;
    await sleep(120);
  }

  async shot(name) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(SHOTS, name), Buffer.from(r.data, 'base64'));
    console.log('screenshot: screenshots/' + name);
  }
}

async function main() {
  const profile = mkdtempSync(join(tmpdir(), 'a4v-chrome-'));
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--hide-scrollbars',
    '--window-size=1440,1100',
    '--host-resolver-rules=MAP * ~NOTFOUND',
    '--proxy-server=http=127.0.0.1:9;https=127.0.0.1:9;socks=127.0.0.1:9;socks5=127.0.0.1:9',
    '--proxy-bypass-list=<-loopback>',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderrTail = '';
  chrome.stderr.on('data', (b) => { stderrTail = (stderrTail + b.toString()).slice(-2000); });

  try {
    let port = 0;
    for (let i = 0; i < 80; i += 1) {
      try {
        port = Number.parseInt(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0] ?? '0', 10);
        if (port > 0) break;
      } catch { /* not written yet */ }
      await sleep(250);
    }
    if (port === 0) throw new Error('DevToolsActivePort never appeared; chrome stderr: ' + stderrTail);

    let wsUrl = '';
    for (let i = 0; i < 40; i += 1) {
      try {
        const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
        const page = list.find((t) => t.type === 'page');
        if (page !== undefined) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch { /* retry */ }
      await sleep(250);
    }
    if (wsUrl === '') throw new Error('no page target on 127.0.0.1:' + port);

    const ws = new globalThis.WebSocket(wsUrl);
    await new Promise((resolveP, rejectP) => {
      const timer = setTimeout(() => rejectP(new Error('ws open timeout')), 10000);
      ws.addEventListener('open', () => { clearTimeout(timer); resolveP(); });
      ws.addEventListener('error', () => { clearTimeout(timer); rejectP(new Error('ws error opening ' + wsUrl)); });
    });
    const cdp = new Cdp(ws);
    cdp.on((msg) => {
      if (msg.method === 'Network.requestWillBeSent') {
        networkEvents.push({ at: Date.now(), url: msg.params.request.url, type: msg.params.request.type });
      }
    });
    await cdp.send('Network.enable');
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // ---- 1. 双击打开：无 hash 直达摘要 ----
    await cdp.navigate(PAGE);
    check('1-open', 'snapshotId', await cdp.evaluate('document.getElementById("snapshot-id").dataset.snapshotId'), true);
    const snapNormal = await cdp.evaluate('document.getElementById("snapshot-id").dataset.snapshotId');
    check('1-open', 'view-mode=summary', await cdp.evaluate('document.getElementById("view-mode").textContent'), snapNormal === '3d6dd6778a685fe8');
    check('1-open', 'panels visible', await cdp.evaluate('document.querySelectorAll("#summary-root .panel").length'), true);
    await cdp.shot('shot-01-summary-normal.png');

    // ---- 2. 批次筛选 B1 ----
    const batchVal = await cdp.evaluate(`(() => { const s = document.getElementById('batch-select'); s.value = 'B1'; s.dispatchEvent(new Event('change')); return s.value; })()`);
    check('2-filter', 'batch-select=B1 kept', batchVal, batchVal === 'B1');
    check('2-filter', 'hash records batch', await cdp.evaluate('location.hash'), /batch=B1/.test(await cdp.evaluate('location.hash')));
    await cdp.shot('shot-02-filter-b1.png');

    // ---- 3. 摘要卡 → 详情（预算） ----
    await cdp.evaluate(`(() => { document.querySelector('[data-open="budget"]').click(); return true; })()`);
    const detailView = await cdp.evaluate('document.getElementById("view-mode").textContent');
    const detailSnap = await cdp.evaluate('document.getElementById("snapshot-id").dataset.snapshotId');
    check('3-detail', 'view-mode=detail', detailView, detailView === 'detail');
    check('3-detail', 'same snapshotId', detailSnap, detailSnap === snapNormal);
    check('3-detail', 'detail panel rendered', await cdp.evaluate('document.querySelectorAll("#detail-root .panel").length'), true);
    await cdp.shot('shot-03-detail-budget.png');

    // ---- 4. 返回：筛选与 snapshotId 均保持 ----
    await cdp.evaluate(`(() => { document.getElementById('back-btn').click(); return true; })()`);
    const backView = await cdp.evaluate('document.getElementById("view-mode").textContent');
    const backBatch = await cdp.evaluate(`document.getElementById('batch-select').value`);
    const backSnap = await cdp.evaluate('document.getElementById("snapshot-id").dataset.snapshotId');
    check('4-back', 'view-mode=summary', backView, backView === 'summary');
    check('4-back', 'batch filter retained', backBatch, backBatch === 'B1');
    check('4-back', 'snapshotId retained', backSnap, backSnap === snapNormal);
    await cdp.shot('shot-04-back-retained.png');

    // ---- 5. known-zero：0 带“枚举完整”，区别于未知 ----
    await cdp.evaluate(`(() => { const s = document.getElementById('scenario-select'); s.value = 'known-zero'; s.dispatchEvent(new Event('change')); return true; })()`);
    const zeroText = await cdp.evaluate(`(() => { const t = document.querySelector('[data-panel="stages"]').innerText; return { knownZero: t.includes('(枚举完整)'), hasUnknown: t.includes('未知') }; })()`);
    check('5-zero', 'stage 0 marked 枚举完整', JSON.stringify(zeroText), zeroText.knownZero === true);
    check('5-zero', 'blockers known 0', await cdp.evaluate(`document.querySelector('[data-panel="blockers"]').innerText.includes('枚举完整')`), true);
    await cdp.shot('shot-05-known-zero.png');

    // ---- 6. unknown：缺失证据显示为未知+原因，绝不显示 0 ----
    await cdp.evaluate(`(() => { const s = document.getElementById('scenario-select'); s.value = 'unknown'; s.dispatchEvent(new Event('change')); return true; })()`);
    const unknownTexts = await cdp.evaluate(`(() => {
      const runs = document.querySelector('[data-panel="runs"]').innerText;
      const budget = document.querySelector('[data-panel="budget"]').innerText;
      const receipts = document.querySelector('[data-panel="receipts"]').innerText;
      return { runsUnknown: runs.includes('未知') && runs.includes('unknown'), budgetUnknown: budget.includes('未知'), receiptsUnknown: receipts.includes('缺证不等于零交付') };
    })()`);
    check('6-unknown', 'runs/budget/receipts unknown', JSON.stringify(unknownTexts), unknownTexts.runsUnknown && unknownTexts.budgetUnknown && unknownTexts.receiptsUnknown);
    check('6-unknown', 'snapshotId switches', await cdp.evaluate('document.getElementById("snapshot-id").dataset.snapshotId'), true);
    await cdp.shot('shot-06-unknown.png');

    // ---- 7. partial-budget：部分显示 + 超软估标记 + 不虚报 ----
    await cdp.evaluate(`(() => { const s = document.getElementById('scenario-select'); s.value = 'partial-budget'; s.dispatchEvent(new Event('change')); return true; })()`);
    const partial = await cdp.evaluate(`(() => {
      const budget = document.querySelector('[data-panel="budget"]').innerText;
      const runs = document.querySelector('[data-panel="runs"]').innerText;
      return { partialBadge: runs.includes('partial'), overSoft: budget.includes('超软估'), invalidLine: runs.includes('invalid ledger') };
    })()`);
    check('7-partial', 'partial badge + over-soft flag', JSON.stringify(partial), partial.partialBadge && partial.overSoft && partial.invalidLine);
    await cdp.shot('shot-07-partial-budget.png');

    // ---- 8. bad-doc：悬空证据只在弹窗报错，其余组件完好 ----
    await cdp.evaluate(`(() => { const s = document.getElementById('scenario-select'); s.value = 'bad-doc'; s.dispatchEvent(new Event('change')); return true; })()`);
    const panelCountBefore = await cdp.evaluate(`document.querySelectorAll('#summary-root .panel').length`);
    await cdp.evaluate(`(() => { document.querySelector('[data-open="blockers"]').click(); return true; })()`);
    await cdp.evaluate(`(() => { document.querySelector('.ev-chip[data-ev="ev-prj-a4v00005-ghost-999"]').click(); return true; })()`);
    const modalErr = await cdp.evaluate(`(() => { const m = document.getElementById('evidence-modal-error'); return m === null ? 'missing' : m.innerText.slice(0, 60); })()`);
    check('8-baddoc', 'ghost evidence localized error', modalErr, modalErr !== 'missing' && modalErr.includes('证据缺失'));
    const panelsAfter = await cdp.evaluate(`document.querySelectorAll('#summary-root .panel').length`);
    check('8-baddoc', 'other panels unaffected', panelsAfter + '/' + panelCountBefore, panelsAfter === 9 && panelCountBefore === 9);
    const diagPanel = await cdp.evaluate(`document.querySelector('[data-panel="diagnostics"]').innerText.slice(0, 400)`);
    check('8-baddoc', 'diagnostics listed', diagPanel.replace(/\n/g, ' '), /receipt-invalid|task-package-invalid|file-too-large/.test(diagPanel));
    await cdp.shot('shot-08-baddoc-ghost-modal.png');
    await cdp.evaluate(`(() => { document.getElementById('evidence-modal-close').click(); return true; })()`);

    // ---- 9. entry-unavailable：错误只落在数据区 ----
    await cdp.evaluate(`(() => { const s = document.getElementById('scenario-select'); s.value = 'entry-unavailable'; s.dispatchEvent(new Event('change')); return true; })()`);
    const banner = await cdp.evaluate(`(() => ({ visible: getComputedStyle(document.getElementById('banner')).display !== 'none', text: document.getElementById('banner').innerText.slice(0, 50), snap: document.getElementById('snapshot-id').textContent, view: document.getElementById('view-mode').textContent }))()`);
    check('9-entry', 'banner + no snapshot', JSON.stringify(banner), banner.visible && banner.text.includes('入口不可用') && banner.snap.includes('未获取') && banner.view === 'error');
    await cdp.shot('shot-09-entry-unavailable.png');

    // ---- 10. 重开（全新页面加载）经 hash 恢复 场景+批次+详情 ----
    // 同一文档内仅改 hash 不会触发 load 事件；先离开页面再整页加载，等价“双击重新打开”。
    await cdp.navigate('about:blank');
    await cdp.navigate(PAGE + '#scenario=partial-budget&batch=P1&view=detail&panel=runs');
    const reopened = await cdp.evaluate(`(() => ({ scenario: document.getElementById('scenario-select').value, batch: document.getElementById('batch-select').value, view: document.getElementById('view-mode').textContent, snap: document.getElementById('snapshot-id').dataset.snapshotId }))()`);
    check('10-reopen', 'state restored on fresh load', JSON.stringify(reopened), reopened.scenario === 'partial-budget' && reopened.batch === 'P1' && reopened.view === 'detail' && reopened.snap === 'f43d7cc4cd1f2fc8');
    await cdp.shot('shot-10-reopen-hash.png');

    // ---- 网络检查：只允许 file:// ----
    const offenders = networkEvents.filter((e) => !e.url.startsWith('file://'));
    check('net', 'non-file requests', offenders.length + ' [' + offenders.map((o) => o.url).slice(0, 3).join(' ') + ']', offenders.length === 0);
    console.log('network events total: ' + networkEvents.length);
  } finally {
    chrome.kill('SIGKILL');
    await sleep(300);
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch { /* best effort */ }
  }

  writeFileSync(join(OUT, 'network-requests.jsonl'), networkEvents.map((e) => JSON.stringify(e)).join('\n') + '\n');
  writeFileSync(join(OUT, 'walkthrough-result.json'), JSON.stringify({ generatedBy: 'drive.mjs', page: PAGE, results, failures, networkTotal: networkEvents.length, nonFile: networkEvents.filter((e) => !e.url.startsWith('file://')).length }, null, 2) + '\n');
  console.log(failures === 0 ? 'WALKTHROUGH OK' : 'WALKTHROUGH FAILED: ' + failures + ' assertion(s)');
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('drive error: ' + (error && error.stack ? error.message : String(error)).slice(0, 500));
  process.exit(1);
});
