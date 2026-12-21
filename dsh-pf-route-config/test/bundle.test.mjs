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
