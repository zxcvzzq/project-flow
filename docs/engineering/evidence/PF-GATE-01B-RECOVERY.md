---
title: PF-GATE-01B 原审档案恢复
doc_type: evidence_index
status: RECOVERED
owner: lead
last_verified: 2026-12-07
verified_against: acbfd82
---

# PF-GATE-01B 原审档案恢复

## 结论

阶段复核试跑（`docs/engineering/review/阶段复核-PF-2026-12-07.md`）的 P0 SR-01 指出：原 PF-GATE-01B 的交付回执、审计包和审计证据在主线不可达。该问题已在 `2026-12-07` 从本机保留的独立 clone 恢复，原始 commit 已进入主线历史并可由 SHA 直接访问。

## 原始对象

| 对象 | SHA | 内容 |
|---|---|---|
| 原交付回执 | `ca68843` | `docs/engineering/tasks/交付-PF-GATE-01B.md` |
| 原审计 setup | `151193a` | `PF-GATE-01B-AUD.task.json`、任务书、审计证据目录 |
| 原审计证据 | `3cd20f2` | `docs/engineering/evidence/PF-GATE-01B-AUD/**`、审计回执、GEN |

恢复来源：

- `/Applications/My_everything/dsh/project-flow-gate01b`（`ca68843`）
- `/Applications/My_everything/dsh/project-flow-gate01b-aud`（`151193a`、`3cd20f2`）

## 主线接入

| 合并提交 | 说明 |
|---|---|
| `bf98d67` | 合并原交付回执 `ca68843` |
| `acbfd82` | 合并原审计 setup/证据 `151193a`、`3cd20f2` |

验证：

```sh
git cat-file -t ca68843   # commit
git cat-file -t 151193a   # commit
git cat-file -t 3cd20f2   # commit
git cat-file -t ca68843:docs/engineering/tasks/交付-PF-GATE-01B.md
git cat-file -t 3cd20f2:docs/engineering/tasks/交付-PF-GATE-01B-AUD.md
```

## 原审结论

- `交付-PF-GATE-01B.md`：status `READY_FOR_REVIEW`，verified_against `4ddff18fb9eda8c7a0c45442a59d9815c789f610`。
- `交付-PF-GATE-01B-AUD.md`：status `AUDITED`，verified_against `4ddff18fb9eda8c7a0c45442a59d9815c789f610`，结论 **CHANGES_REQUESTED**。
- 原审 P1 F-01：无效 `--report` 路径在受测步骤执行后才被拒绝；P2 F-02：DESIGN §6.7.1 哈希链方向写反。
- 后续 `PF-GATE-01B-FIX` 修复并接收为 `ACCEPTED_WITH_LIMITATION`；C4 独立保管人双端见证仍是正式运行前条件。

## 保留限制

- 原审计回执的 `verified_against` 是交付对象 `4ddff18`，不是回执提交 `ca68843`；本次只恢复档案，不改写原回执。
- 恢复依赖本机两个 clone；若 clone 被删除，SHA 仍可从主线历史访问，但原始 clone 路径不再存在。
- SR-01 只解决“档案不可达”，不改变原 CHANGES_REQUESTED 结论，也不替代 FIX 的独立审计。
