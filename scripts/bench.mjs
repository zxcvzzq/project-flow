#!/usr/bin/env node
/**
 * 冷启动基线：对 doctor / auto status 各跑 N 次子进程，取 P50/P95，
 * 写入证据目录并通过 `evidence add` 登记（同一主题/日期用 --force 更新）。
 *
 * 预算（本机 macOS；CI 不跑 bench，避免 runner 抖动）：
 * - doctor --json       P95 ≤ 1500ms
 * - auto status --json  P95 ≤ 1000ms
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const cli = join(repo, 'src', 'cli.ts');
const samples = 15;
const budgets = { doctor: 1_500, 'auto-status': 1_000 };
const commands = {
  doctor: ['doctor', '--json', `--dir=${repo}`],
  'auto-status': ['auto', 'status', '--json', `--dir=${repo}`],
};

function percentile(sorted, ratio) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return Math.round(sorted[index]);
}

function measure(args) {
  const started = Date.now();
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: repo, encoding: 'utf8' });
  const elapsed = Date.now() - started;
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) {
    throw new Error(`命令失败（exit ${result.status}）：${args.join(' ')}\n${result.stderr}`);
  }
  return elapsed;
}

const results = {};
let overBudget = false;
for (const [name, args] of Object.entries(commands)) {
  measure(args); // 预热一次，不纳入样本
  const durations = [];
  for (let index = 0; index < samples; index += 1) durations.push(measure(args));
  durations.sort((left, right) => left - right);
  const p50 = percentile(durations, 0.5);
  const p95 = percentile(durations, 0.95);
  const budget = budgets[name];
  results[name] = { samples, p50Ms: p50, p95Ms: p95, budgetMs: budget, ok: p95 <= budget };
  if (p95 > budget) overBudget = true;
  console.log(
    `${name}: p50=${p50}ms p95=${p95}ms 预算=${budget}ms ${p95 <= budget ? 'OK' : 'OVER'}`,
  );
}

const now = new Date();
const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const stamp = now.toISOString().replace(/[:.]/g, '-');
const scratchDir = join(repo, '.scratch', 'perf');
mkdirSync(scratchDir, { recursive: true });
const payload = {
  measuredAt: now.toISOString(),
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  samples,
  budgets,
  results,
};
const tempFile = join(scratchDir, `perf-${stamp}.json`);
writeFileSync(tempFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

const added = spawnSync(
  process.execPath,
  [
    cli,
    'evidence',
    'add',
    `--from=${tempFile}`,
    '--topic=perf-baseline',
    `--date=${localDate}`,
    '--command=npm run bench',
    '--force',
    '--json',
  ],
  { cwd: repo, encoding: 'utf8' },
);
if (added.status !== 0) {
  console.error(`登记基线失败：${added.stderr || added.stdout}`);
  process.exit(1);
}
const entry = JSON.parse(added.stdout).entry;
console.log(`基线已登记：${entry.name}（sha256 ${entry.sha256.slice(0, 8)}…）`);
process.exit(overBudget ? 1 : 0);
