---
title: 审查-PF-DUAL-SEAT-WORKFLOW-01-AUD-2026-12-23 · 双席独立复核功能审计（CHANGES_REQUESTED）
doc_type: review
status: CHANGES_REQUESTED
owner: lead
last_verified: 2026-12-23
verified_against: 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc
---

# 审查 · PF-DUAL-SEAT-WORKFLOW-01-AUD lead 裁决（2026-12-23）

## 结论

- **PF-DUAL-SEAT-WORKFLOW-01 不通过，CHANGES_REQUESTED。** 独立只读审计结论为 CHANGES_REQUESTED：C1/C3/C4/C6 met、C5 通过但缺测试；**C2 not met（F1，P1）**。lead 采纳该审计结论，暂不合入该特性分支。
- 审计回执：`docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md`；证据：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/`。
- 被审 D：`7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`（branch `pf-dual-seat-workflow-01`，父 `ab1b870…`）；main 审计 setup=`cb6acd4a5d7f578b1b66e41b006539bb1487eb47`。

## P1 Finding F1（必须修复）

- 无 `estimate` 的合法 auditor/reviewer task 配合 writable executor 时，双席 run 可走完 **exit0、completed、reviewDecision=ACCEPTED_WITH_LIMITATION**，writable reviewer executor 实际执行。
- 原因：`src/commands/run.ts` 的 `assertReadOnlyEligible` 只检查 `estimate.primary`/`estimate.fallback`；`src/commands/dual-seat.ts` 未对该 reviewer 形态做额外只读资格校验。有 `estimate` 的负例能被拒（`reviewer_readonly_gate`）。
- 影响：违反 C2“auditor/reviewer 不可选 writable executor”的核心边界；不可用当前 D 作为已接受的双席功能。
- 修复建议：双席在所有候选 executor 上（包括**没有 estimate 时的默认解析结果**）强制 `readOnly:true` 校验，不合格则在启动 reviewer executor 之前拒绝，且不启动它；补无 estimate 的 writable reviewer 负例测试；核现有 runTask / 其它调用者是否也有同类缺口（修补范围由修复任务书明确）。

## 其它

- 审计另有 F2（P2）：builder 的 green-attempt 命名/退出码记录不够自证；修复轮一并补明确命令/exit。
- 通过的项沿用审计证据：C1/C3/C4/C6 met、定向 113/113、独占全量 2496/2496、写集 23 路径全 allowed；但 C2 缺口解决前本包不通过。

## 后续

- 本记录只采纳审计结论，不采纳该特性 D；不合并 `pf-dual-seat-workflow-01`。
- 由 Astra 起草返修任务（同属双席功能范围，先最小修复 F1/P2），修复后由新独立审计复审；返修完成前不 push、不称该功能可用。