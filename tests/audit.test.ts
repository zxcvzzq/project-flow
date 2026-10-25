import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const KIT = fileURLToPath(new URL('../docs/kit', import.meta.url));

function run(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: { ...process.env },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempProject(): string {
  const dir = mkdtempSync(join(tmpdir(), 'flow-audit-'));
  writeFileSync(
    join(dir, '.flow.json'),
    `${JSON.stringify({ project: 'audit-demo', kit: { path: KIT, version: 'v4.5' } }, null, 2)}\n`,
    'utf8',
  );
  return dir;
}

function auditPaths(dir: string): { plan: string; evidence: string } {
  return {
    plan: join(dir, 'docs/engineering/audit/plan.json'),
    evidence: join(dir, 'docs/engineering/audit/evidence.json'),
  };
}

test('AUD-01 init：生成 187 条/16 维计划与未取证骨架', () => {
  const dir = tempProject();
  const result = run(['audit', 'init', '--dir', dir, '--scope', 'smoke', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const plan = JSON.parse(readFileSync(auditPaths(dir).plan, 'utf8')) as {
    schemaVersion: number;
    totalItems: number;
    dimensions: unknown[];
    standardVersion: string;
  };
  assert.equal(plan.schemaVersion, 1);
  assert.equal(plan.totalItems, 187);
  assert.equal(plan.dimensions.length, 16);
  assert.equal(plan.standardVersion, 'v1.1');

  const evidence = JSON.parse(readFileSync(auditPaths(dir).evidence, 'utf8')) as {
    items: Record<string, unknown>;
  };
  assert.equal(Object.keys(evidence.items).length, 187);
  assert.deepEqual(evidence.items.A1, { unverified: true, reason: '待取证' });
});

test('AUD-02 brief：G 维任务书包含该维条目与 187 分母', () => {
  const dir = tempProject();
  run(['audit', 'init', '--dir', dir, '--json']);
  const result = run(['audit', 'brief', '--dir', dir, '--dimension=G', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout) as { markdown: string; dimension: string };
  assert.equal(data.dimension, 'G');
  assert.match(data.markdown, /G1 认证/);
  assert.match(data.markdown, /187 条/);
  assert.match(data.markdown, /安全/);
});

test('AUD-03 check：未取证骨架通过格式校验，strict 因缺失退出 1', () => {
  const dir = tempProject();
  run(['audit', 'init', '--dir', dir, '--json']);
  const result = run(['audit', 'check', '--dir', dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout) as { validation: { ok: boolean; provided: number; total: number; missing: string[] } };
  assert.equal(data.validation.ok, true);
  assert.equal(data.validation.provided, 0);
  assert.equal(data.validation.total, 187);
  assert.equal(data.validation.missing.length, 187);

  const strict = run(['audit', 'check', '--dir', dir, '--strict']);
  assert.equal(strict.status, 1);
});

test('AUD-04 check：未知 ID / 非法分数 / 有分无证据都拒绝', () => {
  const dir = tempProject();
  run(['audit', 'init', '--dir', dir, '--json']);
  const paths = auditPaths(dir);
  const evidence = JSON.parse(readFileSync(paths.evidence, 'utf8')) as {
    items: Record<string, unknown>;
  };
  evidence.items.Z99 = { score: 4, evidence: 'x' };
  evidence.items.A1 = { score: 9, evidence: 'x' };
  evidence.items.A2 = { score: 4, evidence: '' };
  writeFileSync(paths.evidence, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');

  const result = run(['audit', 'check', '--dir', dir, '--json']);
  assert.equal(result.status, 1);
  const data = JSON.parse(result.stdout) as { validation: { ok: boolean; errors: string[] } };
  assert.equal(data.validation.ok, false);
  assert.match(data.validation.errors.join('\n'), /Z99/);
  assert.match(data.validation.errors.join('\n'), /A1/);
  assert.match(data.validation.errors.join('\n'), /A2/);
});

test('AUD-05 score：复用现有 score，未取证骨架可算出 0 分与 0 覆盖率', () => {
  const dir = tempProject();
  run(['audit', 'init', '--dir', dir, '--json']);
  const result = run(['audit', 'score', '--dir', dir, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout) as { schemaVersion: number; total: number; coverage: number; grade: string };
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.total, 0);
  assert.equal(report.coverage, 0);
  assert.equal(report.grade, 'D');
  assert.equal(existsSync(join(dir, 'docs/engineering/audit/evidence.json')), true);
});
