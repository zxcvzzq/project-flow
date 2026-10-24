import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIMENSION_IDS, parseStandard } from '../src/core/standard.ts';
import type { QualityStandard } from '../src/core/standard.ts';
import { EvidenceError, computeScore, parseEvidence } from '../src/core/score.ts';
import type { ParsedEvidence, ScoreContentHashes, ScoreReport } from '../src/core/score.ts';
import { parseChecklist } from '../src/core/checklist.ts';
import type { Checklist } from '../src/core/checklist.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'tests/fixtures/score');

function standard(): QualityStandard {
  return parseStandard(readFileSync(join(FIXTURES, 'standard.md'), 'utf8'));
}

function rawEvidence(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as Record<string, unknown>;
}

function evidence(name: string): ParsedEvidence {
  return parseEvidence(rawEvidence(name));
}

function checklist(name = 'checklist.md'): Checklist {
  return parseChecklist(readFileSync(join(FIXTURES, name), 'utf8'));
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function contentHashes(
  standardName = 'standard.md',
  checklistName = 'checklist.md',
): ScoreContentHashes {
  return {
    standardHash: sha256(readFileSync(join(FIXTURES, standardName), 'utf8')),
    checklistHash: sha256(readFileSync(join(FIXTURES, checklistName), 'utf8')),
  };
}

function compute(name: string): ScoreReport {
  return computeScore(standard(), evidence(name), checklist(), contentHashes());
}

/** 每维恰好 1 条的清单：用于验证“整维全 N/A 但无声明”的旧错误仍成立。 */
function oneItemChecklist(): Checklist {
  const lines = ['# 单条清单'];
  for (const dimension of DIMENSION_IDS) {
    lines.push(`## ${dimension}. 维度`, `- **${dimension}1 条目** 判据。`);
  }
  return parseChecklist(lines.join('\n'));
}

/** C8 自定义标准的清单：A 25 条，B/C/D 各 1 条，其余维度各 1 条。 */
function customChecklist(): Checklist {
  const lines: string[] = ['# 自定义清单'];
  for (const dimension of DIMENSION_IDS) {
    lines.push(`## ${dimension}. 维度`);
    const count = dimension === 'A' ? 25 : 1;
    for (let index = 1; index <= count; index += 1) {
      lines.push(`- **${dimension}${index} 条目** 判据。`);
    }
  }
  return parseChecklist(lines.join('\n'));
}

function row(report: ScoreReport, id: string) {
  const found = report.dimensions.find((dimension) => dimension.id === id);
  assert.ok(found, `缺少维度 ${id}`);
  return found;
}

function expectEvidenceError(value: unknown, pattern: RegExp): void {
  assert.throws(
    () => parseEvidence(value),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, pattern);
      return true;
    },
  );
}

test('C1 正常 16 维：总分 89.5 / A，逐维权重、条目、维度分与加权分', () => {
  const report = compute('evidence-full.json');

  assert.equal(report.standardVersion, 'v1.1');
  assert.equal(report.total, 89.5);
  assert.equal(report.grade, 'A');
  assert.equal(report.capped, false);
  assert.equal(report.capValue, 67.9);
  assert.deepEqual(report.hitGates, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
  assert.equal(report.standardHash, contentHashes().standardHash);
  assert.equal(report.checklistHash, contentHashes().checklistHash);
  assert.match(report.standardHash, /^[0-9a-f]{64}$/);
  assert.match(report.checklistHash, /^[0-9a-f]{64}$/);
  assert.deepEqual(report.unverified, []);

  assert.equal(report.dimensions.length, 16);
  assert.deepEqual(
    report.dimensions.map((dimension) => dimension.id),
    [...DIMENSION_IDS],
  );
  assert.deepEqual(row(report, 'A'), {
    id: 'A',
    weight: 4,
    items: 2,
    na: 0,
    provided: 2,
    missing: 0,
    gained: 4,
    score: 50,
    weighted: 2,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 4,
    na: 0,
    provided: 4,
    missing: 0,
    gained: 16,
    score: 100,
    weighted: 20,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'I'), {
    id: 'I',
    weight: 7,
    items: 3,
    na: 0,
    provided: 3,
    missing: 0,
    gained: 12,
    score: 100,
    weighted: 7,
    status: 'scored',
  });
  assert.equal(
    report.dimensions.reduce((sum, dimension) => sum + (dimension.weighted ?? 0), 0),
    89.5,
  );
});

test('C2 条目 N/A：超过 1/3 仍保留计分（不再 unrated），权重不剔除', () => {
  const report = compute('evidence-na.json');

  // I：3 条中 1 条 N/A，仍参与：8 / (2 × 4) = 100。
  assert.deepEqual(row(report, 'I'), {
    id: 'I',
    weight: 7,
    items: 3,
    na: 1,
    provided: 3,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 7,
    status: 'scored',
  });

  // G：4 条中 2 条 N/A（> 1/3），v1.1 仍保留并计分：8 / (2 × 4) = 100。
  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 4,
    na: 2,
    provided: 4,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 20,
    status: 'scored',
  });

  // 加权分之和 89.5，参与权重 100 → 89.5。
  assert.equal(report.total, 89.5);
  assert.equal(report.grade, 'A');
  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
});

test('C3 整维 N/A：K 不参与，剩余权重归一', () => {
  const report = compute('evidence-dim-na.json');

  assert.deepEqual(row(report, 'K'), {
    id: 'K',
    weight: 2,
    items: 2,
    na: 2,
    provided: 0,
    missing: 0,
    gained: 0,
    score: null,
    weighted: null,
    status: 'na',
  });
  // 其余加权分 87.5，参与权重 98 → 87.5 / 98 × 100 = 89.2857… → 89.3。
  assert.equal(report.total, 89.3);
  assert.equal(report.grade, 'A');
});

test('C4 封顶：任一 gate 命中 → min(原分, 67.9)，等级按封顶值判 D', () => {
  const report = compute('evidence-cap.json');

  assert.equal(report.capped, true);
  assert.equal(report.capValue, 67.9);
  assert.equal(report.total, 67.9);
  assert.equal(report.grade, 'D');
  assert.deepEqual(report.hitGates, ['R1']);
});

test('C4 gate 命中但原分低于封顶：保留原分，capped=false，仍列出 gate', () => {
  const raw = rawEvidence('evidence-full.json');
  const items = raw.items as Record<string, { score: number }>;
  for (const item of Object.values(items)) item.score = 0;
  raw.gates = [{ id: 'R1', hit: true }];

  const report = computeScore(standard(), parseEvidence(raw), checklist(), contentHashes());

  assert.equal(report.total, 0);
  assert.equal(report.capped, false);
  assert.deepEqual(report.hitGates, ['R1']);
});

test('C5 标准版本不一致：正式阻断（EvidenceError），不再只警告', () => {
  const parsed = evidence('evidence-version.json');

  assert.throws(
    () => computeScore(standard(), parsed, checklist(), contentHashes()),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, /v1\.0/);
      assert.match(error.message, /v1\.1/);
      assert.match(error.message, /匹配版本/);
      assert.equal(error.path, 'standard.version');
      return true;
    },
  );

  // v1.0 证据 + v1.0 标准仍可算，且不再产生版本警告。
  const v10 = parseStandard(readFileSync(join(FIXTURES, 'standard-v1.0.md'), 'utf8'));
  const matched = computeScore(v10, parsed, checklist(), contentHashes('standard-v1.0.md'));
  assert.equal(matched.total, 89.5);
  assert.equal(matched.coverage, 1);
  assert.deepEqual(matched.warnings, []);
});

test('C6 未验证条目：按 0 计入分母，coverage/provisional/清单正确', () => {
  const report = compute('evidence-unverified.json');

  // A2、G3 未验证：A 2 / 8 → 25，G 12 / 16 → 75。
  assert.deepEqual(row(report, 'A'), {
    id: 'A',
    weight: 4,
    items: 2,
    na: 0,
    provided: 2,
    missing: 0,
    gained: 2,
    score: 25,
    weighted: 1,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 4,
    na: 0,
    provided: 4,
    missing: 0,
    gained: 12,
    score: 75,
    weighted: 15,
    status: 'scored',
  });
  // 89.5 − (20−15) − (2−1) = 83.5。
  assert.equal(report.total, 83.5);
  assert.equal(report.grade, 'B');
  // 35 条适用、33 条已取证 → 0.942857… → 0.943。
  assert.equal(report.coverage, 0.943);
  assert.equal(report.provisional, true);
  assert.equal(report.evidenceMissing, 0);
  assert.deepEqual(report.unverified, [
    { id: 'A2', dimension: 'A', reason: '证据未归档', next: '补归档后复核' },
    {
      id: 'G3',
      dimension: 'G',
      reason: '缺少最近一次渗透测试记录',
      next: '补录 2026-10 渗透测试报告',
    },
  ]);
});

test('C7 全覆盖：coverage=1、provisional=false、unverified 为空', () => {
  const report = compute('evidence-full.json');

  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
  assert.deepEqual(report.unverified, []);
});

test('C8 判级用未取整总分：94.96 → A，展示值 95', () => {
  const base = standard();
  const custom: QualityStandard = {
    version: base.version,
    dimensions: [
      { id: 'A', name: 'A', weight: 4 },
      { id: 'B', name: 'B', weight: 4 },
      { id: 'C', name: 'C', weight: 4 },
      { id: 'D', name: 'D', weight: 88 },
    ],
    grades: base.grades,
    capValue: base.capValue,
  };
  // A：25 条得 24 分 → 24 分；B：100；C：50；D：100。
  // 加权和 = 0.96 + 4 + 2 + 88 = 94.96，展示 95.0，但等级必须按 94.96 判 A。
  const items: ParsedEvidence['items'] = [];
  for (let index = 1; index <= 25; index += 1) {
    items.push({
      id: `A${index}`,
      dimension: 'A',
      score: index <= 6 ? 4 : 0,
      evidence: `fixture:A${index}`,
      na: false,
      unverified: false,
    });
  }
  items.push({ id: 'B1', dimension: 'B', score: 4, evidence: 'fixture:B1', na: false, unverified: false });
  items.push({ id: 'C1', dimension: 'C', score: 2, evidence: 'fixture:C1', na: false, unverified: false });
  items.push({ id: 'D1', dimension: 'D', score: 4, evidence: 'fixture:D1', na: false, unverified: false });
  const manual: ParsedEvidence = { items, dimensionNa: {}, gates: [] };

  const report = computeScore(
    custom,
    manual,
    customChecklist(),
    { standardHash: sha256('custom-standard'), checklistHash: sha256('custom-checklist') },
  );

  assert.equal(report.grade, 'A');
  assert.equal(report.total, 95, '展示值四舍五入到 1 位后是 95.0');
  assert.equal(report.capped, false);
  assert.equal(report.coverage, 1);
});

test('C9 某维度全部条目 N/A 且没有整维 N/A 声明：拒绝计算，提示整维 N/A', () => {
  assert.throws(
    () => compute('bad/all-na-dimension.json'),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, /全部/);
      assert.match(error.message, /整维 N\/A/);
      assert.match(error.message, /E/);
      return true;
    },
  );
});

test('C1 同输入同输出：两次计算深相等', () => {
  assert.deepEqual(compute('evidence-full.json'), compute('evidence-full.json'));
});

test('C10 证据校验：空 items / 未知维度 / 缺维度 / N/A 无理由 / 越界 / 非整数 / 同时给', () => {
  expectEvidenceError({ items: {} }, /items/);
  expectEvidenceError({ items: { Z1: { score: 3 } } }, /Z1/);
  expectEvidenceError({ items: { A1: { score: 3 } } }, /缺少维度 B/);
  expectEvidenceError({ items: { K1: { na: true } } }, /K1[\s\S]*reason|reason[\s\S]*K1/);
  expectEvidenceError({ items: { A1: { score: 5 } } }, /A1[\s\S]*0—4|0—4[\s\S]*A1/);
  expectEvidenceError({ items: { A1: { score: 2.5 } } }, /整数/);
  expectEvidenceError({ items: { A1: { score: 3, na: true, reason: 'x' } } }, /三选一|同时/);
  expectEvidenceError({ items: { A1: { score: 3, unverified: true, reason: 'x' } } }, /三选一|同时/);
  expectEvidenceError({ items: { A1: { na: false, reason: 'x' } } }, /na/);
});

test('C10 证据校验：unverified 必须有理由、next 必须是非空字符串', () => {
  expectEvidenceError({ items: { A1: { unverified: true } } }, /reason/);
  expectEvidenceError({ items: { A1: { unverified: true, reason: '   ' } } }, /reason/);
  expectEvidenceError({ items: { A1: { unverified: 'yes' } } }, /unverified/);
  expectEvidenceError({ items: { A1: { unverified: true, reason: '缺证', next: 3 } } }, /next/);
  expectEvidenceError({ items: { A1: { unverified: true, reason: '缺证', next: '' } } }, /next/);
  expectEvidenceError({ items: { A1: { unverified: true, reason: '缺证', na: true } } }, /三选一|同时/);
});

test('C10 证据校验：整维 N/A 与条目互斥、整维 N/A 必须有理由、gate.hit 必须是布尔', () => {
  const full = rawEvidence('evidence-full.json');

  full.dimensions = { K: { na: true, reason: '无多端' } };
  expectEvidenceError(full, /K[\s\S]*同时|同时[\s\S]*K/);

  const noReason = rawEvidence('evidence-dim-na.json');
  noReason.dimensions = { K: { na: true } };
  expectEvidenceError(noReason, /K[\s\S]*reason|reason[\s\S]*K/);

  const gate = rawEvidence('bad/gate-hit-not-boolean.json');
  expectEvidenceError(gate, /hit/);

  const version = rawEvidence('evidence-full.json');
  version.standard = { version: 10 };
  expectEvidenceError(version, /standard\.version/);

  expectEvidenceError(null, /对象/);
});

test('C10 全部维度条目都是 N/A 且无整维声明：拒绝计算总分，不静默给 0', () => {
  const items: Record<string, { na: boolean; reason: string }> = {};
  for (const id of DIMENSION_IDS) items[`${id}1`] = { na: true, reason: '无此维度' };

  assert.throws(
    () => computeScore(standard(), parseEvidence({ items }), oneItemChecklist(), contentHashes()),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, /整维 N\/A|全部/);
      return true;
    },
  );
});

test('C11 清单外证据 ID：EvidenceError 点名 ID 并给出该维可用范围', () => {
  const raw = rawEvidence('evidence-full.json');
  (raw.items as Record<string, unknown>).G5 = { score: 4 };

  assert.throws(
    () => computeScore(standard(), parseEvidence(raw), checklist(), contentHashes()),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, /G5/);
      assert.match(error.message, /清单/);
      assert.match(error.message, /G1/);
      assert.match(error.message, /G4/);
      return true;
    },
  );
});

test('C12 稀疏清单：缺条目按 0 计入分母，分数显著下降、missing 与暂定正确', () => {
  const report = computeScore(
    standard(),
    evidence('evidence-full.json'),
    checklist('checklist-sparse.md'),
    contentHashes('standard.md', 'checklist-sparse.md'),
  );

  // 同一 35 条证据，分母变为 51 条：加权和 62.916… → 62.9，D。
  assert.equal(report.total, 62.9);
  assert.equal(report.grade, 'D');
  assert.equal(report.coverage, 0.686);
  assert.equal(report.provisional, true);
  assert.equal(report.evidenceMissing, 0);
  assert.deepEqual(report.unverified, []);
  assert.equal(
    report.dimensions.reduce((sum, dimension) => sum + dimension.missing, 0),
    16,
  );

  assert.deepEqual(row(report, 'A'), {
    id: 'A',
    weight: 4,
    items: 3,
    na: 0,
    provided: 2,
    missing: 1,
    gained: 4,
    score: 33.3,
    weighted: 1.3,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 5,
    na: 0,
    provided: 4,
    missing: 1,
    gained: 16,
    score: 80,
    weighted: 16,
    status: 'scored',
  });
});

test('C13 整维 N/A：清单分母剔除该维、不产生 missing、权重归一', () => {
  const report = computeScore(standard(), evidence('evidence-dim-na.json'), checklist(), contentHashes());

  assert.deepEqual(row(report, 'K'), {
    id: 'K',
    weight: 2,
    items: 2,
    na: 2,
    provided: 0,
    missing: 0,
    gained: 0,
    score: null,
    weighted: null,
    status: 'na',
  });
  assert.equal(report.total, 89.3);
  assert.equal(report.grade, 'A');
  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
  assert.equal(
    report.dimensions.reduce((sum, dimension) => sum + dimension.missing, 0),
    0,
  );
});

test('C14 条目 N/A：分母 = 清单条数 − N/A，缺条目仍按清单固定', () => {
  const report = computeScore(standard(), evidence('evidence-na.json'), checklist(), contentHashes());

  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 4,
    na: 2,
    provided: 4,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 20,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'I'), {
    id: 'I',
    weight: 7,
    items: 3,
    na: 1,
    provided: 3,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 7,
    status: 'scored',
  });
  assert.equal(report.total, 89.5);
  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
});

test('O1 证据指针计入覆盖：全量 evidence → coverage=1、provisional=false、evidenceMissing=0', () => {
  const report = compute('evidence-full.json');

  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
  assert.deepEqual(report.unverified, []);
  assert.equal(report.total, 89.5);
});

test('O2 有分数无证据：coverage 下降、provisional、evidenceMissing、总分不变', () => {
  const report = compute('evidence-no-pointer.json');

  // A2、G4、P2 有分数但没有证据指针：32 / 35 → 0.914。
  assert.equal(report.coverage, 0.914);
  assert.equal(report.provisional, true);
  assert.equal(report.evidenceMissing, 3);
  assert.deepEqual(report.unverified, []);
  // 总分/维度分不变：没有 evidence 的 score 仍按填报值计分。
  assert.equal(report.total, 89.5);
  assert.equal(report.grade, 'A');
  assert.equal(row(report, 'A').gained, 4);
  assert.equal(row(report, 'G').gained, 16);
  assert.equal(row(report, 'P').gained, 4);
});

test('O3 坏 evidence 类型 / na、unverified 带 evidence：EvidenceError 点名条目', () => {
  const cases: Array<[unknown, RegExp]> = [
    [{ items: { A1: { score: 2, evidence: 42 } } }, /A1[\s\S]*evidence|evidence[\s\S]*A1/],
    [{ items: { A1: { score: 2, evidence: '' } } }, /A1[\s\S]*evidence|evidence[\s\S]*A1/],
    [{ items: { A1: { score: 2, evidence: '   ' } } }, /A1[\s\S]*evidence|evidence[\s\S]*A1/],
    [
      { items: { A1: { na: true, reason: '无此能力', evidence: 'x' } } },
      /A1[\s\S]*evidence|evidence[\s\S]*A1/,
    ],
    [
      { items: { A1: { unverified: true, reason: '缺证', evidence: 'x' } } },
      /A1[\s\S]*evidence|evidence[\s\S]*A1/,
    ],
  ];
  for (const [value, pattern] of cases) expectEvidenceError(value, pattern);
});
