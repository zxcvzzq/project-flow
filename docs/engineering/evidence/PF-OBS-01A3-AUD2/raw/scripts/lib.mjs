import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const REPO = '/Applications/My_everything/dsh/project-flow-obs-a3-final-aud';
export const WS = '/tmp/pf-aud2/fixtures';
let failures = 0, checks = 0;
export function check(name, cond, detail = '') {
  checks += 1;
  if (cond) console.log(`CHECK ${name}: PASS${detail ? ' (' + detail + ')' : ''}`);
  else { failures += 1; console.log(`CHECK ${name}: FAIL${detail ? ' (' + detail + ')' : ''}`); }
}
export function finish() {
  console.log(`SUMMARY checks=${checks} fail=${failures}`);
  process.exit(failures > 0 ? 1 : 0);
}
export function sha256(text) { return createHash('sha256').update(text, 'utf8').digest('hex'); }
export function write(path, text) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); }
export function symlink(target, path) { mkdirSync(dirname(path), { recursive: true }); symlinkSync(target, path); }
export function rmrf(path) { rmSync(path, { recursive: true, force: true }); }
export function git(dir, args) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' } });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}
export function initRepo(dir) {
  mkdirSync(dir, { recursive: true });
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['config', 'user.name', 'aud']);
  git(dir, ['config', 'user.email', 'aud@example.com']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
}
export function commitAll(dir, msg) { git(dir, ['add', '-A']); git(dir, ['commit', '-qm', msg]); return git(dir, ['rev-parse', 'HEAD']); }
export function flowConfig(dir, name) { write(join(dir, '.flow.json'), JSON.stringify({ project: name, kit: { path: '/kit', version: 'v4.6' } })); }
export function runCli(cli, args) {
  const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' } });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
export function scan(cli, root) {
  const r = runCli(cli, ['project-status', `--root=${root}`, '--json', '--limit=100']);
  if (r.status !== 0) throw new Error(`scan exit ${r.status}: ${r.stderr.slice(0, 400)}`);
  return JSON.parse(r.stdout);
}
export function docByPath(project, relPath) { return project.documents.find((d) => d.relPath === relPath); }
export function fm(title, status, lv, va, extra = []) {
  return ['---', `title: ${title}`, 'doc_type: delivery_receipt', `status: ${status}`, 'owner: o',
    ...(lv ? [`last_verified: ${lv}`] : []), ...(va ? [`verified_against: ${va}`] : []), ...extra, '---', ''].join('\n');
}
