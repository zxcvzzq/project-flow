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

test('AUD-01 init: creates a 187-item/16-dimension plan and an evidence skeleton', () => {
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
  assert.deepEqual(evidence.items.A1, { unverified: true, reason: 'Pending evidence' });
});

test('AUD-02 brief: the G-dimension brief includes its items and the 187 denominator', () => {
  const dir = tempProject();
  run(['audit', 'init', '--dir', dir, '--json']);
  const result = run(['audit', 'brief', '--dir', dir, '--dimension=G', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout) as { markdown: string; dimension: string };
  assert.equal(data.dimension, 'G');
  assert.match(data.markdown, /G1 认证/);
  assert.match(data.markdown, /187 items/);
  assert.match(data.markdown, /安全/);
});

test('AUD-03 check: the evidence skeleton passes format validation; --strict exits 1 for missing items', () => {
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

test('AUD-04 check: rejects unknown IDs, invalid scores and scores without evidence', () => {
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

test('AUD-05 score: reuses score; the evidence skeleton yields 0 points and 0 coverage', () => {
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

test('P2 audit mark: writes N/A and scores; invalid ids, scores and dual modes are rejected', () => {
  const dir = tempProject();
  run(['audit', 'init', '--dir', dir, '--json']);

  const na = run([
    'audit',
    'mark',
    '--dir',
    dir,
    '--id=G1',
    '--na=本地 CLI 无登录/网络入口',
    '--review-by=2027-04-26',
    '--json',
  ]);
  assert.equal(na.status, 0, na.stderr);
  const naData = JSON.parse(na.stdout) as { entry: { na?: boolean; reason?: string; reviewBy?: string } };
  assert.equal(naData.entry.na, true);
  assert.equal(naData.entry.reason, '本地 CLI 无登录/网络入口');
  assert.equal(naData.entry.reviewBy, '2027-04-26');

  const scored = run([
    'audit',
    'mark',
    '--dir',
    dir,
    '--id=G16',
    '--score=3',
    '--evidence=导出 Markdown 不含密钥；--force 备份回滚',
    '--json',
  ]);
  assert.equal(scored.status, 0, scored.stderr);

  const unknown = run(['audit', 'mark', '--dir', dir, '--id=Z99', '--na=无', '--json']);
  assert.equal(unknown.status, 2);
  const badScore = run(['audit', 'mark', '--dir', dir, '--id=G1', '--score=5', '--evidence=x', '--json']);
  assert.equal(badScore.status, 2);
  const both = run(['audit', 'mark', '--dir', dir, '--id=G1', '--na=无', '--score=3', '--json']);
  assert.equal(both.status, 2);
  const noEvidence = run(['audit', 'mark', '--dir', dir, '--id=G2', '--score=3', '--json']);
  assert.equal(noEvidence.status, 2);
});

test('P2 audit brief --missing: lists only missing/unverified items; N/A and scored items do not appear', () => {
  const dir = tempProject();
  run(['audit', 'init', '--dir', dir, '--json']);
  run(['audit', 'mark', '--dir', dir, '--id=G1', '--na=无登录面', '--json']);
  run(['audit', 'mark', '--dir', dir, '--id=G16', '--score=3', '--evidence=已检查导出', '--json']);

  const result = run(['audit', 'brief', '--dir', dir, '--missing', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout) as { kind: string; dimension: string; markdown: string };
  assert.equal(data.kind, 'missing');
  assert.match(data.markdown, /Audit missing-evidence list/);
  assert.doesNotMatch(data.markdown, /G1 认证/);
  assert.doesNotMatch(data.markdown, /G16 导出与内容安全/);
  assert.match(data.markdown, /G2 授权/);
  assert.match(data.markdown, /Unverified|Pending evidence/);
});

test('P2 audit status: no report → exit 1; a report resolves HEAD/review date; non-git drift=null', () => {
  const dir = tempProject();
  run(['audit', 'init', '--dir', dir, '--json']);

  const missing = run(['audit', 'status', '--dir', dir, '--json']);
  assert.equal(missing.status, 1);
  const missingData = JSON.parse(missing.stdout) as { reportPath: string | null; drift: null };
  assert.equal(missingData.reportPath, null);
  assert.equal(missingData.drift, null);

  const report = `---
title: 审计报告 · demo
doc_type: audit_report
status: PROVISIONAL
owner: 主会话
last_verified: 2026-10-26
verified_against: 1789409 + 证据
---

# 报告
`;
  writeFileSync(join(dir, 'docs/engineering/audit/报告-demo-2026-10-26.md'), report, 'utf8');
  const withReport = run(['audit', 'status', '--dir', dir, '--json']);
  assert.equal(withReport.status, 1);
  const data = JSON.parse(withReport.stdout) as {
    reportHead: string | null;
    currentHead: string | null;
    drift: boolean | null;
    nextReview: string | null;
  };
  assert.equal(data.reportHead, '1789409');
  assert.equal(data.currentHead, null);
  assert.equal(data.drift, null);
  assert.equal(data.nextReview, '2027-04-24');
});
