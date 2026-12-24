import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
const ROOT = '/Applications/My_everything/dsh/project-flow';
const S = '5f1676725415ed9d54f6550181d23e00f00ba1c3';
const D = '4a769767ef20b8539389814c2dbcc68f080429b2';
function git(args, opts = {}) { return execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts }); }
function globToRe(glob) {
  if (glob.endsWith('/**')) return new RegExp('^' + glob.slice(0, -3).replace(/[.+^${}()|[\]\\]/g, '\\$&') + '(/.*)?$');
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]');
  return new RegExp('^' + escaped + '$');
}
console.log('# C6 scope audit (independent)');
console.log('S=' + S + ' D=' + D);
const task = JSON.parse(git(['show', S + ':docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json']));
const allowed = task.allowed_paths;
const forbidden = task.forbidden_paths;
console.log('allowed=' + JSON.stringify(allowed));
const nameStatus = git(['-c', 'core.quotePath=false', 'diff', '--name-status', '--no-renames', S, D]).trimEnd().split('\n').filter(Boolean);
const names = nameStatus.map((l) => l.split('\t').slice(1).join('\t'));
console.log('changed_count=' + names.length);
const badAllowed = names.filter((p) => !allowed.some((g) => globToRe(g).test(p)));
const forbiddenHits = names.filter((p) => forbidden.some((g) => globToRe(g).test(p)));
console.log('outside_allowed=' + JSON.stringify(badAllowed));
console.log('forbidden_hits=' + JSON.stringify(forbiddenHits));
assert.equal(badAllowed.length, 0); assert.equal(forbiddenHits.length, 0);
const codeNames = names.filter((p) => !p.startsWith('docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/') && !p.startsWith('docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md'));
console.log('code_and_receipt=' + JSON.stringify(codeNames));
const modes = { '100644': 0, '100755': 0 };
const nonRegular = [];
for (const p of names) {
  const line = git(['ls-tree', D, '--', p]).trim();
  const mode = line.split(' ')[0];
  if (mode !== '100644' && mode !== '100755') { console.log('NON_REGULAR ' + mode + ' ' + p); nonRegular.push(p); }
  else modes[mode] += 1;
  if (mode === '100755') console.log('regular_executable_mode_100755 ' + p);
}
console.log('changed_file_modes=' + JSON.stringify(modes) + ' non_regular=' + JSON.stringify(nonRegular));
assert.equal(nonRegular.length, 0, 'no symlink or submodule entries allowed');
console.log('symlink_or_submodule_entries=0');
const numstat = git(['diff', '--numstat', S, D]).trimEnd().split('\n').filter(Boolean);
const binary = numstat.filter((l) => /^-\t-\t/.test(l));
console.log('binary_entries=' + JSON.stringify(binary));
assert.equal(binary.length, 0);
const depChanged = names.filter((p) => /(^|\/)(package\.json|package-lock\.json|tsconfig\.json|tsconfig\.build\.json)$/.test(p));
console.log('dependency_or_config_changed=' + JSON.stringify(depChanged));
assert.equal(depChanged.length, 0);
const srcStat = git(['diff', '--numstat', S, D, '--', 'dsh-pf-route-config/src/progress-service.js']).trim();
const testStat = git(['diff', '--numstat', S, D, '--', 'dsh-pf-route-config/test/progress-service.test.mjs']).trim();
console.log('src_numstat=' + srcStat);
console.log('test_numstat=' + testStat);
assert.equal(srcStat.split('\t')[0], '1'); assert.equal(srcStat.split('\t')[1], '1');
assert.equal(testStat.split('\t')[0], '92'); assert.equal(testStat.split('\t')[1], '0');
const chk = spawnSync('git', ['-C', ROOT, 'diff', '--check', S, D], { encoding: 'utf8' });
console.log('git_diff_check_exit=' + chk.status + ' output=' + JSON.stringify((chk.stdout || '') + (chk.stderr || '')));
assert.equal(chk.status, 0);
console.log('SCOPE_AUDIT_OK');