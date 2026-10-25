#!/usr/bin/env node
/** 构建后写入 dist/build-info.json：版本、commit、dirty、构建时间与 Node 版本。 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
const git = (args) => {
  try {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
};
const commit = git(['rev-parse', 'HEAD']);
const status = git(['status', '--porcelain']);
const info = {
  name: pkg.name,
  version: pkg.version,
  commit,
  dirty: status !== null && status !== '',
  builtAt: new Date().toISOString(),
  node: process.version,
};
mkdirSync(join(repo, 'dist'), { recursive: true });
writeFileSync(join(repo, 'dist', 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`, 'utf8');
console.log(`build-info：${pkg.name}@${pkg.version} ${commit === null ? '(no git)' : commit.slice(0, 12)}`);
