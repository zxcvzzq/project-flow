// C7 scope purity analysis against clean D_SCHED (read-only).
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const ROOT = '/Applications/My_everything/dsh/project-flow';
const WT = ROOT + '/.worktrees/pf-sched-mvp1-aud';
const S = 'a4d4fd12587f3dc79acca049d9c86b40494d1a41';
const D = '9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df';
function git(args) { const p = spawnSync('git', ['-c', 'core.quotePath=false', '-C', WT, ...args], { encoding: 'utf8' }); if (p.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + p.stderr); return p.stdout; }
const out = { pass: 0, fail: 0, checks: [] };
function check(id, ok, detail) { out.checks.push({ id, ok: !!ok, detail }); if (ok) out.pass++; else out.fail++; }
const status = git(['diff', '--name-status', '--no-renames', S, D]).trim().split('\n').filter(Boolean).map((l) => { const [st, ...rest] = l.split('\t'); return { st, path: rest.join('\t') }; });
const raw = git(['diff', '--raw', '--no-renames', '--no-abbrev', S, D]).trim().split('\n').filter(Boolean);
const ids = ['CORE', 'STORE', 'BRIDGE', 'CLI'];
const allowed = [];
for (const id of ids) {
  const j = JSON.parse(readFileSync(WT + '/docs/engineering/tasks/PF-SCHED-' + id + '-01.task.json', 'utf8'));
  for (const p of j.allowed_paths ?? []) allowed.push({ id, pattern: p });
  console.log('[allowed ' + id + '] ' + JSON.stringify(j.allowed_paths));
}
function matches(pattern, path) {
  if (pattern.endsWith('/**')) return path.startsWith(pattern.slice(0, -3) + '/');
  return pattern === path;
}
function ownerOf(path) { return allowed.filter((a) => matches(a.pattern, path)).map((a) => a.id); }
const outside = status.filter((s) => ownerOf(s.path).length === 0);
check('C7-all-changes-within-builder-allowed-paths-union', outside.length === 0, 'outside=' + JSON.stringify(outside));
const details = status.map((s) => ({ ...s, owners: ownerOf(s.path) }));
const byTop = { source: details.filter((d) => d.path.startsWith('src/')), tests: details.filter((d) => d.path.startsWith('tests/')), evidence: details.filter((d) => d.path.startsWith('docs/engineering/evidence/')), receipts: details.filter((d) => d.path.startsWith('docs/engineering/tasks/')) };
console.log('[counts] ' + JSON.stringify({ total: status.length, source: byTop.source.map((d) => d.path), tests: byTop.tests.map((d) => d.path), receipts: byTop.receipts.map((d) => d.path), evidenceCount: byTop.evidence.length, mods: details.filter((d) => d.st !== 'A').map((d) => d.path) }));
check('C7-exactly-6-source-4-tests', byTop.source.filter((d) => d.st === 'A').length === 6 && byTop.source.filter((d) => d.st === 'M').length === 1 && byTop.tests.length === 4, 'newSource=' + byTop.source.filter((d) => d.st === 'A').length + ' modSource=' + byTop.source.filter((d) => d.st === 'M').length + ' tests=' + byTop.tests.length);
check('C7-only-existing-modified-is-src-cli-ts', details.filter((d) => d.st !== 'A').length === 1 && details.filter((d) => d.st !== 'A')[0]?.path === 'src/cli.ts', JSON.stringify(details.filter((d) => d.st !== 'A')));
check('C7-exactly-4-builder-receipts-and-evidence-dirs', byTop.receipts.length === 4 && byTop.evidence.length > 0 && byTop.evidence.every((e) => ['CORE', 'STORE', 'BRIDGE', 'CLI'].some((id) => e.path.startsWith('docs/engineering/evidence/PF-SCHED-' + id + '-01/'))), 'receipts=' + JSON.stringify(byTop.receipts.map((r) => r.path)) + ' evidence=' + byTop.evidence.length);
const protectedPaths = ['package.json', 'package-lock.json', 'README.md', 'docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md', 'tsconfig.json', 'tsconfig.build.json', '.flow.json', 'gate.json'];
const touchedProtected = details.filter((d) => protectedPaths.includes(d.path)).map((d) => d.path);
check('C7-protected-files-untouched', touchedProtected.length === 0, 'touched=' + JSON.stringify(touchedProtected));
const unchanged = ['.flow.json', 'gate.json', 'package.json', 'package-lock.json', 'README.md', 'docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md'];
const pkgSame = git(['rev-parse', S + ':package.json']).trim() === git(['rev-parse', D + ':package.json']).trim();
const contractSame = git(['rev-parse', S + ':docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md']).trim() === git(['rev-parse', D + ':docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md']).trim();
check('C7-package-json-and-contract-blob-identical', pkgSame && contractSame, 'packageSame=' + pkgSame + ' contractSame=' + contractSame);
// raw modes: no symlink/executable/binary; no new binary blobs
const badModes = raw.filter((l) => { const m = l.match(/^:([0-7]{6}) ([0-7]{6}) [0-9a-f]+ [0-9a-f]+ ([AM])\t/u); if (!m) return true; const [, oldMode, newMode, kind] = m; if (oldMode === newMode && newMode === '100644') return false; if (oldMode === newMode && newMode === '100755' && l.includes('\tsrc/cli.ts')) return false; if (kind === 'A' && oldMode === '000000' && newMode === '100644') return false; return true; });
check('C7-raw-diff-only-regular-100644-files', badModes.length === 0, 'bad=' + JSON.stringify(badModes.slice(0, 5)) + ' rawCount=' + raw.length);
// check new blobs for NUL bytes (binary heuristic) and large sizes
const nul = []; const large = [];
for (const d of details.filter((x) => x.st === 'A')) {
  const p = spawnSync('git', ['-C', WT, 'cat-file', 'blob', D + ':' + d.path], { maxBuffer: 64 * 1024 * 1024 });
  if (p.stdout.includes(0)) nul.push(d.path);
  if (p.stdout.length > 2_000_000) large.push([d.path, p.stdout.length]);
}
check('C7-no-new-binary-blob', nul.length === 0, 'nul=' + JSON.stringify(nul));
check('C7-no-symlinks', raw.every((l) => !l.includes('120000')), 'no 120000 modes');
// diff --check must be clean (run separately, record timestamp-diff invocation)
const dc = spawnSync('git', ['-C', WT, 'diff', '--check', S, D], { encoding: 'utf8' });
check('C7-git-diff-check-exit-0', dc.status === 0 && dc.stdout.trim() === '', 'exit=' + dc.status + ' stdout=' + JSON.stringify(dc.stdout.slice(0, 200)) + ' stderr=' + JSON.stringify(dc.stderr.slice(0, 200)));
check('C7-no-new-dependencies', pkgSame, 'package.json blob identical');
// verify HEAD of worktree is D and tree matches
check('C7-worktree-clean-at-D', git(['rev-parse', 'HEAD']).trim() === D && git(['status', '--porcelain=v1']).trim() === '', 'HEAD=' + git(['rev-parse', 'HEAD']).trim());
// list builder receipt declared vs actual for their own scope
console.log('[mode-mismatch sample] ' + JSON.stringify(badModes.slice(0, 2)));
console.log(JSON.stringify({ pass: out.pass, fail: out.fail, checks: out.checks }, null, 2));
process.exitCode = out.fail === 0 ? 0 : 1;
