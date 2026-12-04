---
title: PF-EFF-02 retrospective cohort and first-pass lane coding
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder
last_verified: 2026-12-04
verified_against: 9f2e686
---

# 交付记录 · PF-EFF-02 retrospective cohort and first-pass lane coding

## 一句话结果

Reconstructed a 12-batch retrospective cohort from committed Project Flow records and produced first-pass L0-L3 lane coding using the frozen PF-EFF-01 protocol; comparison sheet prepared for independent second coder.

## 判据矩阵

| ID | 结论 | 证据 |
|---|---|---|
| C1 | PASS | Manifest of 12 closed batches with batch id, repository, task id, delivery commit, receipt path, decision path/outcome, risk level, dates, and one-line outcome. Excluded batches named with reasons. Evidence: `docs/engineering/evidence/PF-EFF-02/C1.md` |
| C2 | PASS | First-pass lane coding for all 12 batches: entry lane, final lane, scope signals, guard hits, evidence used, one-line rationale. Sealed in separate file. Evidence: `docs/engineering/evidence/PF-EFF-02/C2.md` |
| C3 | PASS | Comparison sheet with case id, blank columns for second coder (your lane, second lane, agreement, disagreement class, resolution owner). First-pass sealed separately. Evidence: `docs/engineering/evidence/PF-EFF-02/C3.md` |
| C4 | PASS | `npm run docs:check` exit 0; no product/test/config change; no push; no gate. Cohort size 12, exclusions documented, small-n limits stated. Evidence: `docs/engineering/evidence/PF-EFF-02/C4.md` |

## 变更文件

- `docs/engineering/plans/PF-EFF-COHORT.md`
- `docs/engineering/evidence/PF-EFF-02/C1.md`
- `docs/engineering/evidence/PF-EFF-02/C2.md`
- `docs/engineering/evidence/PF-EFF-02/C3.md`
- `docs/engineering/evidence/PF-EFF-02/C4.md`

## 验证证据

### 先红后绿：证据文件存在性检查

先红（证据文件未创建时）：

```
$ ls docs/engineering/evidence/PF-EFF-02/C1.md docs/engineering/evidence/PF-EFF-02/C2.md docs/engineering/evidence/PF-EFF-02/C3.md docs/engineering/evidence/PF-EFF-02/C4.md
ls: docs/engineering/evidence/PF-EFF-02/C1.md: No such file or directory
ls: docs/engineering/evidence/PF-EFF-02/C2.md: No such file or directory
ls: docs/engineering/evidence/PF-EFF-02/C3.md: No such file or directory
ls: docs/engineering/evidence/PF-EFF-02/C4.md: No such file or directory
EXIT_CODE=1
```

后绿（创建证据文件后）：

```
$ ls docs/engineering/evidence/PF-EFF-02/C1.md docs/engineering/evidence/PF-EFF-02/C2.md docs/engineering/evidence/PF-EFF-02/C3.md docs/engineering/evidence/PF-EFF-02/C4.md
docs/engineering/evidence/PF-EFF-02/C1.md
docs/engineering/evidence/PF-EFF-02/C2.md
docs/engineering/evidence/PF-EFF-02/C3.md
docs/engineering/evidence/PF-EFF-02/C4.md
EXIT_CODE=0
```

### 文档校验

```
$ npm run docs:check
> project-flow@0.1.0 docs:check
> node scripts/check-docs.mjs

文档校验通过（启动包 v4.6，工具 0.1.0）。
EXIT_CODE=0
```

### 无产品/测试/配置变更

```
$ git status --porcelain | grep -v 'docs/engineering/' | grep -v 'docs/engineering/evidence/PF-EFF-02' | grep -v 'docs/engineering/plans/PF-EFF-COHORT'
NO_PRODUCT_CHANGES
EXIT_CODE=0
```

## 未验证

- **KIE P9 tree records not available**: The efficiency pilot plan references KIE P9 tree records, but these are not in this worktree. Only committed Project Flow records were used. If KIE records contain additional closed batches, the cohort may be incomplete.
- **Second coder pass not run**: The independent second coder has not yet completed its pass. The comparison sheet in C3.md is blank. Agreement/disagreement statistics are unknown until the second pass is complete.
- **Lane coding is retrospective**: All 12 batches were delivered under the existing full-independent-audit regime. The lane protocol was not in effect during their delivery. The coding is a retrospective application of the protocol, not a record of what actually happened.
- **Scope guard coverage**: The fixture's scope guards are an illustrative subset (audit F4). Unguarded product paths contribute no automatic floor. Full repo coverage is not achievable and remains a named residual risk.
- **No real pilot batch**: No batch in this cohort has actually run through the lane-check + blinded shadow flow. The coding is theoretical.

## 自决记录

- **Cohort size 12**: Selected 12 batches (within 10-15 target) to balance diversity (L2/L3 mix, different signal types) against tractability. Excluded 20+ batches with documented reasons.
- **Entry lane vs. final lane**: Recorded both to show where scope guards raised the floor. This is calibration evidence for PF-EFF-07, not a claim about what builders actually claimed.
- **KIE unavailability**: Noted as unverified rather than treating the cohort as complete. Honest disclosure per hard rules.
- **Sealed C2**: First-pass lane coding in separate file (C2.md) to enforce blinding for the second coder. C3.md contains only the blank comparison sheet.

## 需要人工复核

- **Second coder assignment**: Lead must assign an independent second coder (different model from builder) to complete the lane coding comparison in C3.md.
- **KIE record access**: If KIE P9 tree records are available elsewhere, lead should assess whether additional batches should be added to the cohort.
- **Scope guard completeness**: The fixture's scope guards are illustrative (audit F4). Lead should assess whether the guard list is sufficient for the retrospective coding, or whether additional guards are needed.

## 经验系统交付检查

无新增

## 本次发现

无新增

## 建议

- PF-EFF-08 should use the lane distribution observed here (0% L0, 0% L1, 92% L2, 8% L3) as calibration context, not as a target distribution.
- The `recovery` guard hit on PF-ROUTING-02B1 (L3) is the most interesting calibration case; PF-EFF-07 should consider adding a similar known-bad seed.

## 需要决定

无
