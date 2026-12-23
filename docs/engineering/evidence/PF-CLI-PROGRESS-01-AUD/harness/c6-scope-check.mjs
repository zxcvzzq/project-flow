import { spawnSync } from 'node:child_process';
const ROOT = '/Applications/My_everything/dsh/project-flow';
const S = '2d3831d6f4eeb523e41fe1be91fdfbf9d9334698';
const D = '9594fc4d309aee813862b298e656c163a2f81bc0';
function git(args, allowFail=false) { const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64*1024*1024 }); if (!allowFail && r.status !== 0) throw new Error(r.stderr); return r; }
const status = git(['-c', 'core.quotePath=false', 'diff', '--name-status', '--no-renames', S, D]);
process.stdout.write('=== git -c core.quotePath=false diff --name-status --no-renames S D ===\n' + status.stdout);
const lines = status.stdout.trim().split('\n').filter(Boolean);
const paths = lines.map((line) => line.split('\t').slice(1).join('\t'));
const allowed = (p) => ['src/core/progress.ts','src/commands/progress.ts','src/cli.ts','tests/progress.test.ts','docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md'].includes(p) || p.startsWith('docs/engineering/evidence/PF-CLI-PROGRESS-01/');
const outside = paths.filter((p) => !allowed(p));
process.stdout.write('changed_files=' + paths.length + '\n');
process.stdout.write('outside_allowed=' + JSON.stringify(outside) + '\n');
const summary = git(['diff', '--summary', S, D]);
process.stdout.write('=== git diff --summary S D ===\n' + (summary.stdout || '(empty)\n'));
const raw = git(['diff', '--raw', '--no-renames', S, D]);
const rawLines = raw.stdout.trim().split('\n').filter(Boolean);
const modes = rawLines.map((l) => l.split(' ')[0] + ' ' + l.split(' ')[1]);
process.stdout.write('=== raw modes (old new) ===\n' + [...new Set(modes)].join('\n') + '\n');
const numstat = git(['diff', '--numstat', '--no-renames', S, D]);
const binary = numstat.stdout.trim().split('\n').filter((l) => l.startsWith('-\t-'));
process.stdout.write('binary_entries=' + JSON.stringify(binary) + '\n');
const check = git(['diff', '--check', S, D], true);
process.stdout.write('=== git diff --check S D ===\nexit=' + check.status + '\n' + (check.stdout || '') + (check.stderr || ''));
for (const p of ['package.json','package-lock.json','plugin','skills','src/core/project-status.ts','tests/cli.test.ts']) {
  const r = git(['diff', '--name-only', S, D, '--', p]);
  process.stdout.write('diff_path_' + p + '=' + JSON.stringify(r.stdout.trim()) + '\n');
}
const tree = git(['ls-tree', '-r', D]);
const changedSet = new Set(paths);
const symlinks = tree.stdout.trim().split('\n').filter((l) => l.startsWith('120000') && changedSet.has(l.split('\t')[1]));
process.stdout.write('changed_symlinks=' + JSON.stringify(symlinks) + '\n');
const changedBins = tree.stdout.trim().split('\n').filter((l) => l.split('\t')[0] && changedSet.has(l.split('\t')[1])).filter((l) => { const p = l.split('\t')[1]; if (!p) return false; const c = git(['show', D + ':' + p], true); return c.stdout.includes('\u0000'); });
process.stdout.write('changed_files_with_nul=' + JSON.stringify(changedBins.map((l) => l.split('\t')[1])) + '\n');
process.stdout.write('scope_check=' + ((outside.length === 0 && check.status === 0 && binary.length === 0 && symlinks.length === 0) ? 'PASS' : 'FAIL') + '\n');