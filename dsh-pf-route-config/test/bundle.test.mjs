import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');

function readText(rel) {
  return fs.readFileSync(path.join(pkgRoot, rel), 'utf8');
}

test('C1: package.json declares @local/dsh-pf-route-config for Node 24 and DSH 0.3.0-rc.3 with zero extra dependencies', () => {
  const pkg = JSON.parse(readText('package.json'));
  assert.equal(pkg.name, '@local/dsh-pf-route-config');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.main, './index.js');
  assert.equal(pkg.icon, './icon.svg');
  assert.match(pkg.engines?.node ?? '', /24/);
  assert.match(pkg.engines?.dsh ?? '', /0\.3\.0-rc\.3/);
  assert.equal(pkg.dependencies, undefined, 'bundle must not declare external runtime dependencies');
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml');
  assert.equal(pkg.dsh?.client?.platform, 'web');
  assert.ok(Array.isArray(pkg.dsh?.client?.inject) && pkg.dsh.client.inject.length > 0);
  for (const exp of ['.', './client', './package.json', './cordis.patch.yml', './locale/*.json', './icon']) {
    assert.ok(Object.hasOwn(pkg.exports ?? {}, exp), `missing export ${exp}`);
  }
});

test('C1: cordis.patch.yml, locale metadata, icon.svg, README.md, and docs/DETAIL.md exist and are complete', () => {
  const patch = readText('cordis.patch.yml');
  assert.match(patch, /insert:/);
  assert.match(patch, /id:\s*pf-route-config/);
  assert.match(patch, /@local\/dsh-pf-route-config/);

  const en = JSON.parse(readText('locale/en.json'));
  const zh = JSON.parse(readText('locale/zh.json'));
  assert.ok(typeof en.meta?.title === 'string' && en.meta.title.length > 0);
  assert.ok(typeof en.meta?.description === 'string' && en.meta.description.length > 0);
  assert.equal(en.meta?.detail, 'docs/DETAIL.md');
  assert.ok(typeof zh.meta?.title === 'string' && zh.meta.title.length > 0);
  assert.ok(typeof zh.meta?.description === 'string' && zh.meta.description.length > 0);
  assert.equal(zh.meta?.detail, 'docs/DETAIL.md');

  const svg = readText('icon.svg');
  assert.match(svg, /^<svg[\s>]/);
  assert.match(svg, /<\/svg>\s*$/);

  const readme = readText('README.md');
  const detail = readText('docs/DETAIL.md');
  for (const doc of [readme, detail]) {
    assert.match(doc, /PF_ROUTE_MODELS_PATH/);
    assert.match(doc, /conversation\.input\.dock/);
    assert.match(doc, /安装|install/i);
    assert.match(doc, /停用|disable/i);
    assert.match(doc, /恢复|撤回|restore|rollback/i);
  }
});

test('C1: JS files pass node --check syntax validation and contain zero forbidden external prototype, CLI, or storage references', () => {
  const jsFiles = ['index.js', 'client.js', 'src/routing.js', 'src/service.js'];
  const forbiddenPatterns = [
    /dsh-plugin/i,
    /监控快速布控/,
    /child_process/,
    /src\/cli\.ts/,
    /localStorage/,
    /sessionStorage/,
    /\.dsh\/profiles\/desktop/,
  ];

  for (const rel of jsFiles) {
    const abs = path.join(pkgRoot, rel);
    assert.ok(fs.existsSync(abs), `missing ${rel}`);
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
    const content = fs.readFileSync(abs, 'utf8');
    for (const pat of forbiddenPatterns) {
      assert.equal(pat.test(content), false, `${rel} matched forbidden pattern ${pat}`);
    }
  }

  // Host resolves models.json strictly via PF_ROUTE_MODELS_PATH and registers no model tools.
  const indexSrc = readText('index.js');
  assert.match(indexSrc, /PF_ROUTE_MODELS_PATH/);
  assert.equal(/ctx\.tools/.test(indexSrc), false, 'Host plugin must not expose model tools');

  // Client declares Cordis inject explicitly and binds conversation.input.dock + locale.
  const clientSrc = readText('client.js');
  assert.match(clientSrc, /__ModuleLoader__\.load/);
  assert.match(clientSrc, /conversation\.input\.dock/);
  assert.match(clientSrc, /exports\.inject\s*=/);
});

test('C1/C4-R1 (P2-03, P2-07): client.js confirms cancel with Host (including rollback-cancel), clears stale confirm UI on failure, and offers Refresh when unwritable', () => {
  const clientSrc = readText('client.js');

  // Must expose rollback cancellation endpoint integration and check cancellation response before reporting cancelled.
  assert.match(clientSrc, /\/rollback-cancel/);
  assert.match(clientSrc, /handleCancelRollback/);
  assert.equal(/setNotice\(\{\s*kind:\s*'info',\s*text:\s*t\('panel\.status\.cancelled'\)\s*\}\);\s*\}\s*catch\s*\{/.test(clientSrc), false,
    'handleCancelPreview must not falsely report cancelled when Host call throws');

  // Static check: catch blocks in handlePreview/handleConfirmSave/handleConfirmRollback must clear previewInfo/rollbackInfo.
  const previewBlock = clientSrc.slice(clientSrc.indexOf('const handlePreview'), clientSrc.indexOf('const handleCancelPreview'));
  assert.match(previewBlock, /catch[\s\S]*setPreviewInfo\(null\)/, 'handlePreview catch must clear stale previewInfo');

  const saveBlock = clientSrc.slice(clientSrc.indexOf('const handleConfirmSave'), clientSrc.indexOf('const handleRollbackPreview'));
  assert.match(saveBlock, /!data\.ok[\s\S]*setPreviewInfo\(null\)/, 'handleConfirmSave failure must clear stale previewInfo');
  assert.match(saveBlock, /catch[\s\S]*setPreviewInfo\(null\)/, 'handleConfirmSave catch must clear stale previewInfo');

  // Refresh button must be rendered outside the state.writable-only block so !state or !state.writable users can retry.
  const idxDisableAlert = clientSrc.indexOf("t('panel.status.writeDisabled'");
  const idxWritableFrag = clientSrc.indexOf('state && state.writable && h(');
  const idxRefresh = clientSrc.lastIndexOf("t('panel.refreshBtn')");
  assert.ok(idxDisableAlert > 0 && idxWritableFrag > idxDisableAlert);
  assert.ok(idxRefresh > idxDisableAlert, 'Refresh button must exist');
  // Ensure there is a Refresh action available when !state or !state.writable.
  const betweenLoadAndWritable = clientSrc.slice(clientSrc.indexOf('expanded && h('), idxWritableFrag);
  assert.match(betweenLoadAndWritable, /panel\.refreshBtn/, 'Refresh retry button must render even when state is null or not writable');
});

test('C1/C4-R2 (P2-05): client.js retains in-memory token on transient cancel failure so user can retry cancel without refresh', () => {
  const clientSrc = readText('client.js');

  const cancelPreviewBlock = clientSrc.slice(clientSrc.indexOf('const handleCancelPreview'), clientSrc.indexOf('const handleConfirmSave'));
  const beforeFetchPreview = cancelPreviewBlock.slice(0, cancelPreviewBlock.indexOf('callHost('));
  assert.equal(/previewTokenRef\.current\s*=\s*null/.test(beforeFetchPreview), false,
    'handleCancelPreview must not discard previewTokenRef.current before Host confirms cancellation');
  assert.match(cancelPreviewBlock, /cancelPendingRetry/, 'handleCancelPreview must track cancelPendingRetry state on failure');

  const cancelRollbackBlock = clientSrc.slice(clientSrc.indexOf('const handleCancelRollback'), clientSrc.indexOf('const handleConfirmRollback'));
  const beforeFetchRollback = cancelRollbackBlock.slice(0, cancelRollbackBlock.indexOf('callHost('));
  assert.equal(/rollbackTokenRef\.current\s*=\s*null/.test(beforeFetchRollback), false,
    'handleCancelRollback must not discard rollbackTokenRef.current before Host confirms cancellation');
  assert.match(cancelRollbackBlock, /cancelPendingRetry/, 'handleCancelRollback must track cancelPendingRetry state on failure');

  assert.match(clientSrc, /panel\.retryCancelBtn/, 'client.js must expose a Retry Cancel button label when cancel fails transiently');
});

test('C1: progress-service.js passes node --check and only uses async execFile with explicit env, no write APIs, shell:true, dynamic imports or ctx.tools', () => {
  const abs = path.join(pkgRoot, 'src/progress-service.js');
  assert.ok(fs.existsSync(abs), 'missing src/progress-service.js');
  execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
  const src = fs.readFileSync(abs, 'utf8');
  assert.match(src, /import\s*\{\s*execFile\s*\}\s*from\s*'node:child_process'/, 'must import only async execFile from node:child_process');
  assert.match(src, /\bshell:\s*false\b/, 'execFile options must set shell:false explicitly');
  for (const pat of [
    /\bexec\s*\(/,
    /\bexecSync\b/,
    /\bexecFileSync\b/,
    /\bspawn\s*\(/,
    /\bspawnSync\b/,
    /\bfork\s*\(/,
    /shell\s*:\s*true/,
    /ctx\.tools/,
    /\bimport\s*\(/,
    /\brequire\s*\(/,
    /src\/cli\.ts/,
    /src\/core\/progress/,
    /src\/commands\/progress/,
    /writeFile/,
    /appendFile/,
    /createWriteStream/,
    /openSync/,
    /writeSync/,
    /mkdirSync/,
    /mkdtemp/,
    /renameSync/,
    /unlinkSync/,
    /rmSync/,
    /rmdirSync/,
    /copyFileSync/,
    /chmodSync/,
    /chownSync/,
    /symlinkSync/,
    /truncateSync/,
  ]) {
    assert.equal(pat.test(src), false, `src/progress-service.js matched forbidden pattern ${pat}`);
  }
  assert.match(src, /GIT_OPTIONAL_LOCKS:\s*'0'/);
  assert.match(src, /DEFAULT_TIMEOUT_MS\s*=\s*10_000/);
  assert.match(src, /DEFAULT_MAX_BUFFER_BYTES\s*=\s*2\s*\*\s*1024\s*\*\s*1024/);
  assert.match(src, /export function inspectProgressConfig/);
  assert.match(src, /export function projectProgressForPanel/);
  assert.match(src, /export function createProgressService/);
});

test('V2/C2/C3: client.js puts the progress tab first and default, loads state+progress in parallel on mount, with no scope switch and no timers or storage', () => {
  const clientSrc = readText('client.js');
  assert.match(clientSrc, /useState\('progress'\)/, 'activeTab must default to progress');
  assert.equal(clientSrc.includes("useState('routing')"), false, 'routing must no longer be the default tab');
  assert.match(clientSrc, /role:\s*'tablist'/);
  assert.ok((clientSrc.match(/role:\s*'tab'/g) || []).length >= 2, 'must declare two role=tab buttons');
  const progressTabIdx = clientSrc.indexOf("'data-testid': 'pf-rc-tab-progress'");
  const routingTabIdx = clientSrc.indexOf("'data-testid': 'pf-rc-tab-routing'");
  assert.ok(progressTabIdx > 0 && routingTabIdx > progressTabIdx, 'progress tab must be rendered before routing tab');
  assert.match(clientSrc, /'aria-selected':\s*activeTab === 'progress'/);
  assert.match(clientSrc, /'aria-selected':\s*activeTab === 'routing'/);
  assert.match(clientSrc, /role:\s*'tabpanel'/);
  assert.match(clientSrc, /PfProgressTabView/);
  assert.equal(/setInterval|setTimeout/.test(clientSrc), false, 'client must not poll with timers');
  assert.equal(/localStorage|sessionStorage/.test(clientSrc), false, 'client must not persist progress state in browser storage');

  for (const forbidden of ['全部历史', 'All reviews', 'scopeAll', 'scopePlan', 'scopeLabel', 'reviewScope=all', 'handleScopeChange', 'onScopeChange', 'pf-rc-prog-scope']) {
    assert.equal(clientSrc.includes(forbidden), false, 'client must not expose a history/scope path: ' + forbidden);
  }
  const progressCalls = clientSrc.match(/callHost\([\x60']\/progress\?/g) || [];
  assert.equal(progressCalls.length, 1, 'only loadProgress may call the progress endpoint');
  assert.ok(clientSrc.includes("callHost('/progress?reviewScope=plan&reviewLimit=5', 'GET')"), 'the only progress request is fixed to plan/5');
  assert.equal((clientSrc.match(/reviewScope=/g) || []).length, 1, 'reviewScope appears only in the fixed request');

  const mountEffectStart = clientSrc.indexOf('void loadState();');
  assert.ok(mountEffectStart > 0);
  const mountEffectEnd = clientSrc.indexOf('}, []);', mountEffectStart);
  assert.ok(mountEffectEnd > mountEffectStart);
  const mountEffect = clientSrc.slice(mountEffectStart, mountEffectEnd);
  assert.ok(mountEffect.includes('void loadProgress();'), 'mount must trigger the progress load concurrently with state');
  assert.match(mountEffect, /void loadState\(\);[\s\S]*void loadProgress\(\);/);
  assert.equal((clientSrc.match(/callHost\('\/state'/g) || []).length >= 1, true);

  assert.match(clientSrc, /activeTab === 'progress' && h\(PfProgressTabView/);
  assert.match(clientSrc, /panel\.progressSummary/);
  assert.match(clientSrc, /progressData\.plan\.state === 'known'/);
  assert.match(clientSrc, /progressData\.summary\.completedCount !== null/);
  assert.match(clientSrc, /progressData\.summary\.plannedCount !== null/);
  assert.match(clientSrc, /panel\.progress\.unknown/);
  assert.match(clientSrc, /completion\.state === 'partial'/);
  assert.match(clientSrc, /passRate\.state === 'partial'/);
  assert.match(clientSrc, /panel\.progress\.runningCount/);
  assert.match(clientSrc, /progressInProgressCount > 0/);
  assert.match(clientSrc, /pf-rc-summary-pill/);
  assert.match(clientSrc, /\.pf-rc-prog-body\s*\{[^}]*max-height:\s*360px;/);
  assert.match(clientSrc, /\.pf-rc-prog-body\s*\{[^}]*overflow-y:\s*auto;/);
  assert.match(clientSrc, /\.pf-rc-tabs\s*\{/);
  assert.match(clientSrc, /\.pf-rc-prog-kpis\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(clientSrc, /\.pf-rc-status-strip\s*\{/);
  assert.match(clientSrc, /\.pf-task-card\s*\{/);
  // error state never replaces the routing summary: summaryText is always rendered separately
  assert.match(clientSrc, /h\('span', \{ className: 'pf-rc-summary' \}, summaryText\)/);
});

test('V2/C4: client.js centralizes --pf-* tokens, removes the harsh red unadopted frame, and renders enriched five-item lists with semantic pills', () => {
  const clientSrc = readText('client.js');
  const cssStart = clientSrc.indexOf('const CSS_TEXT = \x60');
  const cssEnd = clientSrc.indexOf('\x60;', cssStart);
  assert.ok(cssStart > 0 && cssEnd > cssStart);
  const css = clientSrc.slice(cssStart, cssEnd);
  for (const token of [
    '--pf-bg-panel', '--pf-bg-surface', '--pf-bg-subtle', '--pf-bg-hover', '--pf-bg-active',
    '--pf-border-subtle', '--pf-border-default', '--pf-border-strong',
    '--pf-text-primary', '--pf-text-secondary', '--pf-text-muted',
    '--pf-accent', '--pf-accent-soft', '--pf-accent-contrast',
    '--pf-tone-success-fg', '--pf-tone-info-fg', '--pf-tone-warn-fg', '--pf-tone-danger-fg', '--pf-tone-neutral-fg',
    '--pf-fs-xs', '--pf-lh-xs', '--pf-fs-sm', '--pf-lh-sm', '--pf-fs-md', '--pf-lh-md', '--pf-fs-kpi', '--pf-lh-kpi',
    '--pf-sp-1', '--pf-sp-2', '--pf-sp-3', '--pf-sp-4',
    '--pf-radius-sm', '--pf-radius-md', '--pf-radius-lg', '--pf-radius-pill',
    '--pf-shadow-panel', '--pf-ctrl-h', '--pf-ctrl-h-xs', '--pf-transition',
  ]) {
    assert.ok(css.includes(token + ':'), 'missing design token ' + token);
  }
  assert.match(css, /\.pf-rc-root :focus-visible\s*\{[^}]*outline:/);
  assert.match(css, /\.pf-rc-root :disabled\s*\{[^}]*opacity:/);
  assert.match(css, /\.pf-rc-tone-success\s*\{/);
  assert.match(css, /\.pf-rc-tone-info\s*\{/);
  assert.match(css, /\.pf-rc-tone-warn\s*\{/);
  assert.match(css, /\.pf-rc-tone-danger\s*\{/);
  assert.match(css, /\.pf-rc-tone-neutral\s*\{/);
  // All raw colour literals live in the single .pf-rc-root token block.
  const rootIdx = css.indexOf('.pf-rc-root {');
  const tokenClose = css.indexOf('\n}\n', rootIdx);
  assert.ok(rootIdx >= 0 && tokenClose > rootIdx);
  const rest = css.slice(tokenClose + 3);
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(rest), false, 'no raw hex colours outside the token block');
  assert.equal(/rgba?\(/.test(rest), false, 'no raw rgb/rgba colours outside the token block');
  for (const decl of rest.match(/font-size:\s*[^;]+;/g) || []) {
    assert.match(decl, /font-size:\s*var\(--pf-fs-/, 'font sizes must use the four-level token scale: ' + decl);
  }
  assert.equal(/(?:^|[;{\s])(?:padding|margin|gap)[a-z-]*:\s*[^;]*\b\d+px/.test(rest), false, 'spacing must stay on the 4px token grid');
  // Unadopted section: soft amber left border, never a harsh red frame.
  const unadoptedBlock = css.slice(css.indexOf('.pf-rc-prog-unadopted'), css.indexOf('}', css.indexOf('.pf-rc-prog-unadopted')) + 1);
  assert.match(unadoptedBlock, /border-left:\s*3px solid var\(--pf-tone-warn-bd\)/);
  assert.equal(unadoptedBlock.includes('danger'), false);
  assert.equal(unadoptedBlock.includes('red'), false);

  // Five-item rich lists.
  assert.match(clientSrc, /unadoptedTotalCount/);
  assert.match(clientSrc, /panel\.progress\.unadoptedCount/);
  assert.match(clientSrc, /panel\.progress\.reviewsCount/);
  assert.match(clientSrc, /panel\.progress\.unknownDate/);
  assert.match(clientSrc, /item\.displayTitle \|\| item\.title/);
  assert.match(clientSrc, /item\.displayTitle \|\| item\.title \|\| item\.fileName/);
  assert.match(clientSrc, /item\.role/);
  assert.match(clientSrc, /item\.date \|\| t\('panel\.progress\.unknownDate'\)/);
  assert.match(clientSrc, /activeSourceLabelKey\(item\.activeRunSource\)/);
  assert.match(clientSrc, /panel\.progress\.sourceAgentRuns/);
  assert.match(clientSrc, /panel\.progress\.sourceActiveMarker/);
  assert.match(clientSrc, /panel\.progress\.sourceSchedClaim/);
  assert.match(clientSrc, /activeRunStartedAt/);
  assert.match(clientSrc, /verdictTone\(item\.verdict\)/);
  assert.match(clientSrc, /conclusionTone\(item\.auditConclusion\)/);
  assert.match(clientSrc, /pf-rc-prog-bar-fill/);
  assert.match(clientSrc, /role:\s*'progressbar'/);
  assert.equal(/pf-rc-prog-kpi/.test(clientSrc), true);
});

test('V2/C4: plugin locale metadata and titles are unified as PF Task Panel / PF 任务面板', () => {
  const en = JSON.parse(readText('locale/en.json'));
  const zh = JSON.parse(readText('locale/zh.json'));
  assert.equal(en.meta?.title, 'PF Task Panel');
  assert.equal(zh.meta?.title, 'PF 任务面板');
  assert.equal(en.meta?.detail, 'docs/DETAIL.md');
  assert.equal(zh.meta?.detail, 'docs/DETAIL.md');
  const clientSrc = readText('client.js');
  assert.match(clientSrc, /'panel\.title': 'PF Task Panel'/);
  assert.match(clientSrc, /'panel\.title': 'PF 任务面板'/);
  for (const old of ['PF Routing & Progress', 'PF 模型路由与进度']) {
    assert.equal(clientSrc.includes(old), false, 'old title must be gone from client.js: ' + old);
  }
  for (const rel of ['README.md', 'docs/DETAIL.md']) {
    const doc = readText(rel);
    for (const old of ['PF Routing & Progress', 'PF 模型路由与进度']) {
      assert.equal(doc.includes(old), false, 'old title must be gone from ' + rel + ': ' + old);
    }
    assert.ok(doc.includes('PF 任务面板'), rel + ' must use the Chinese title');
    assert.ok(doc.includes('PF Task Panel'), rel + ' must use the English title');
    for (const term of ['PF_PROGRESS_PROJECT_DIR', 'PF_PROGRESS_CLI_ENTRY', 'PF_PROGRESS_SCHED_STATE_DIR', 'flow task active', 'reviewScope=plan', '--pf-']) {
      assert.ok(doc.includes(term), rel + ' must document ' + term);
    }
    assert.match(doc, /只读|read-only/i);
    assert.match(doc, /最近 5|latest 5/i);
  }
  const readme = readText('README.md');
  assert.match(readme, /previous\/default|Progress first|进度.*默认|默认.*进度/i);
});

test('V2/C5: only progress-service.js uses child_process; the four existing plugin JS files stay free of it', () => {
  for (const rel of ['index.js', 'client.js', 'src/service.js', 'src/routing.js']) {
    const src = readText(rel);
    assert.equal(/child_process/.test(src), false, rel + ' must not import child_process');
  }
  const service = readText('src/progress-service.js');
  assert.match(service, /import\s*\{\s*execFile\s*\}\s*from\s*'node:child_process'/);
  assert.match(service, /export function formatDisplayTitle/);
  assert.match(service, /PROGRESS_SCHED_DIR_UNSAFE/);
  assert.match(service, /PF_PROGRESS_SCHED_STATE_DIR/);
  assert.match(service, /--now=\${fetchedAtIso}|--now=\${new Date/);
  // The closed 7-key env list is still exactly the four DSH keys plus ELECTRON_RUN_AS_NODE/GIT flags.
  assert.match(service, /ELECTRON_RUN_AS_NODE:\s*'1'/);
  assert.match(service, /for \(const key of \['PATH', 'HOME', 'LANG', 'LC_ALL'\]\)/);
});
