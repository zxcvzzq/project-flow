#!/usr/bin/env node
/**
 * 恢复演练：取最近一次备份，在系统临时目录恢复，验证 HEAD、doctor、audit check，
 * 并把结果写到 docs/engineering/evidence/restore-drill-<stamp>.log。
 *
 * 不覆盖当前工作区；失败时保留临时目录并打印路径。没有备份时退出 1。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const backupsDir = join(repo, '.backups');
if (!existsSync(backupsDir)) {
  console.error('没有 .backups/；先运行 npm run backup。');
  process.exit(1);
}
const manifests = readdirSync(backupsDir)
  .filter((name) => name.startsWith('manifest-') && name.endsWith('.json'))
  .sort();
if (manifests.length === 0) {
  console.error('没有 manifest；先运行 npm run backup。');
  process.exit(1);
}
const manifestPath = join(backupsDir, manifests[manifests.length - 1]);
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const bundlePath = resolve(repo, manifest.bundle);
const archivePath =
  manifest.untrackedArchive === null ? null : resolve(repo, manifest.untrackedArchive);
if (!existsSync(bundlePath)) {
  console.error(`备份包不存在：${bundlePath}`);
  process.exit(1);
}

const started = Date.now();
const temp = mkdtempSync(join(tmpdir(), 'flow-restore-'));
const target = join(temp, 'repo');
const logLines = [];
let ok = true;

function record(line) {
  logLines.push(line);
  console.log(line);
}

function fail(message) {
  ok = false;
  record(`[FAIL] ${message}`);
}

try {
  execFileSync('git', ['clone', '--quiet', bundlePath, target], { stdio: 'pipe' });
  execFileSync('git', ['-C', target, 'checkout', '--quiet', 'main'], { stdio: 'pipe' });
  const restoredHead = execFileSync('git', ['-C', target, 'rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim();
  record(`备份：${manifestPath}`);
  record(`期望 HEAD：${manifest.head}`);
  record(`恢复 HEAD：${restoredHead}`);
  if (restoredHead !== manifest.head) fail('恢复后的 HEAD 与 manifest 不一致');

  if (archivePath !== null && existsSync(archivePath)) {
    execFileSync('tar', ['-xzf', archivePath, '-C', target], { stdio: 'pipe' });
    record(`工作区改动已恢复：${manifest.untrackedArchive}`);
  }
  for (const relativePath of manifest.deleted ?? []) {
    rmSync(join(target, relativePath), { force: true });
  }

  // git 不跟踪空目录，恢复后 docs/engineering/{tasks,evidence,ledger} 可能缺；
  // doctor --fix 只创建空目录，是恢复流程的一部分（日志里明示）。
  const doctorFix = spawnSync(
    process.execPath,
    [join(target, 'src', 'cli.ts'), 'doctor', '--fix', '--json', `--dir=${target}`],
    { cwd: target, encoding: 'utf8' },
  );
  record(`[doctor --fix] exit=${doctorFix.status}（补齐空目录，不改数据）`);
  if (doctorFix.status !== 0) {
    fail(`doctor --fix 未通过：${(doctorFix.stderr || doctorFix.stdout).trim().slice(0, 800)}`);
  }

  const doctor = spawnSync(
    process.execPath,
    [join(target, 'src', 'cli.ts'), 'doctor', '--json', `--dir=${target}`],
    { cwd: target, encoding: 'utf8' },
  );
  record(`[doctor] exit=${doctor.status}`);
  if (doctor.status !== 0) {
    fail(`doctor 未通过：${(doctor.stderr || doctor.stdout).trim().slice(0, 800)}`);
  }

  const audit = spawnSync(
    process.execPath,
    [join(target, 'src', 'cli.ts'), 'audit', 'check', '--json', `--dir=${target}`],
    { cwd: target, encoding: 'utf8' },
  );
  record(`[audit check] exit=${audit.status}`);
  if (audit.status !== 0) {
    fail(`audit check 未通过：${(audit.stderr || audit.stdout).trim().slice(0, 800)}`);
  }

  record(`耗时：${Date.now() - started}ms`);
  record(ok ? '结果：PASS' : '结果：FAIL');
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  const logStamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '-').replace('Z', '');
  const logPath = join(repo, 'docs', 'engineering', 'evidence', `restore-drill-${logStamp}.log`);
  try {
    mkdirSync(dirname(logPath), { recursive: true });
    writeFileSync(logPath, `${logLines.join('\n')}\n`, 'utf8');
    console.log(`演练日志：${logPath}`);
  } catch (error) {
    console.error(`写演练日志失败：${error.message}`);
  }
  if (ok) {
    rmSync(temp, { recursive: true, force: true });
  } else {
    console.error(`未清理临时目录：${temp}`);
  }
}

process.exit(ok ? 0 : 1);
