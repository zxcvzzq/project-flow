#!/usr/bin/env node
/**
 * 备份：git bundle（所有 refs）+ 未跟踪/被忽略的关键证据 tar + sha256 manifest。
 * 输出到 <repo>/.backups/（gitignore），不删除任何源文件。
 *
 * 只做备份，不做恢复验证；恢复演练见 scripts/restore-drill.mjs。
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const stamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '-').replace('Z', '');
const backupsDir = join(repo, '.backups');
mkdirSync(backupsDir, { recursive: true });

const bundle = join(backupsDir, `project-flow-${stamp}.bundle`);
execFileSync('git', ['bundle', 'create', bundle, '--all'], { cwd: repo, stdio: 'inherit' });

function gitList(args) {
  const raw = execFileSync('git', args, { cwd: repo });
  return raw
    .toString('utf8')
    .split('\0')
    .filter((item) => item !== '')
    .filter((item) => !item.startsWith('.backups/'));
}

// bundle 只含已提交的 refs；工作区里已修改/未跟踪的文件必须另打进 tar，
// 否则“备份成功”但恢复出来的不是当时的代码状态。
const changed = gitList(['diff', 'HEAD', '--name-only', '-z']);
const untracked = gitList(['ls-files', '--others', '--exclude-standard', '-z']);
const deleted = gitList(['ls-files', '--deleted', '-z']);
const files = [...new Set([...changed, ...untracked])];
// 被 gitignore 的运行证据不参与 bundle，但属于“恢复后仍要看”的项目数据；显式补入。
for (const extra of ['docs/engineering/evidence/runs.jsonl']) {
  if (existsSync(join(repo, extra)) && !files.includes(extra)) files.push(extra);
}

let untrackedArchive = null;
if (files.length > 0) {
  const listPath = join(backupsDir, `untracked-${stamp}.list`);
  untrackedArchive = join(backupsDir, `untracked-${stamp}.tar.gz`);
  writeFileSync(listPath, `${files.join('\n')}\n`, 'utf8');
  try {
    execFileSync('tar', ['-czf', untrackedArchive, '-T', listPath], { cwd: repo });
  } finally {
    rmSync(listPath, { force: true });
  }
}

const sha256 = (path) =>
  createHash('sha256').update(readFileSync(path)).digest('hex');
const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
const branch = execFileSync('git', ['branch', '--show-current'], {
  cwd: repo,
  encoding: 'utf8',
}).trim();

const manifest = {
  createdAt: new Date().toISOString(),
  node: process.version,
  head,
  branch,
  bundle: relative(repo, bundle),
  bundleSha256: sha256(bundle),
  untrackedArchive: untrackedArchive === null ? null : relative(repo, untrackedArchive),
  untrackedSha256: untrackedArchive === null ? null : sha256(untrackedArchive),
  files,
  deleted,
};
const manifestPath = join(backupsDir, `manifest-${stamp}.json`);
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

console.log(`备份完成：${relative(repo, bundle)}`);
if (untrackedArchive !== null) console.log(`未跟踪文件：${relative(repo, untrackedArchive)}（${files.length} 个）`);
console.log(`manifest：${relative(repo, manifestPath)}`);
console.log(`HEAD：${head.slice(0, 12)}  分支：${branch || '(detached)'}`);
