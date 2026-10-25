#!/usr/bin/env node
/**
 * 文档事实校验（无依赖）：
 * 1. .flow.json 的 kit.version 必须与 docs/kit/SNAPSHOT.md 的版本一致；
 * 2. package.json 的 version 必须与 src/version.ts 的 VERSION 一致；
 * 3. 若 docs/engineering/README.md 仍硬编码启动包版本，必须与 .flow.json 一致。
 *
 * 只校验稳定的版本不变式，不解析全文；行数等易漂信息已从 DESIGN 移除。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const errors = [];

function read(relative) {
  try {
    return readFileSync(join(root, relative), 'utf8');
  } catch (error) {
    errors.push(`读不到 ${relative}：${error.code ?? error.message}`);
    return null;
  }
}

const flowText = read('.flow.json');
const kitVersion = (() => {
  if (flowText === null) return null;
  try {
    const version = JSON.parse(flowText)?.kit?.version;
    return typeof version === 'string' && version.trim() !== '' ? version.trim() : null;
  } catch {
    errors.push('.flow.json 不是合法 JSON');
    return null;
  }
})();
if (kitVersion === null && flowText !== null) errors.push('.flow.json 缺少 kit.version');

const snapshot = read('docs/kit/SNAPSHOT.md');
if (snapshot !== null && kitVersion !== null) {
  const match = /\|\s*版本\s*\|\s*(v\d+\.\d+)/.exec(snapshot);
  if (match === null) errors.push('docs/kit/SNAPSHOT.md 找不到“| 版本 | vX.Y”行');
  else if (match[1] !== kitVersion) {
    errors.push(`启动包版本不一致：.flow.json=${kitVersion}，SNAPSHOT=${match[1]}`);
  }
}

const packageText = read('package.json');
const packageVersion = (() => {
  if (packageText === null) return null;
  try {
    const version = JSON.parse(packageText)?.version;
    return typeof version === 'string' ? version : null;
  } catch {
    errors.push('package.json 不是合法 JSON');
    return null;
  }
})();

const versionSource = read('src/version.ts');
if (versionSource !== null) {
  const match = /export const VERSION = '([^']+)'/.exec(versionSource);
  if (match === null) errors.push('src/version.ts 找不到 export const VERSION');
  else if (packageVersion !== null && match[1] !== packageVersion) {
    errors.push(`工具版本不一致：package.json=${packageVersion}，src/version.ts=${match[1]}`);
  }
}

const engineeringReadme = read('docs/engineering/README.md');
if (engineeringReadme !== null && kitVersion !== null) {
  const hardcoded = /启动包\s*`(v\d+\.\d+)`/.exec(engineeringReadme);
  if (hardcoded !== null && hardcoded[1] !== kitVersion) {
    errors.push(`docs/engineering/README.md 硬编码 ${hardcoded[1]}，与 .flow.json=${kitVersion} 不一致`);
  }
}

if (errors.length > 0) {
  console.error('文档校验失败：');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log(`文档校验通过（启动包 ${kitVersion}，工具 ${packageVersion}）。`);
