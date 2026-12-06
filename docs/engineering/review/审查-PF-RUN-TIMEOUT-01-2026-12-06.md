---
title: PF-RUN-TIMEOUT-01 交付审查
doc_type: review_decision
status: ACCEPTED_WITH_LIMITATION
owner: lead
date: 2026-12-06
verified_against: 467815a
---

# PF-RUN-TIMEOUT-01 交付审查（执行器超时记账修复）

## 结论

**ACCEPTED_WITH_LIMITATION。** 独立审计在交付基线 `157a7a3` 上复测 C1–C6 全部满足，实现把“执行器超时”从“缺回执”中正确分离；未发现 P0/P1/P2 代码缺陷。限制是审计执行席与 lead 同属 deepseek 模型、无第二模型复核，以及真实供应商 30 分钟超时/Windows 信号未覆盖。

- 修复基线（含 builder 回执）：`157a7a314c6f19f3e4bb601384b4de28de7ece52`
- 实现提交：`51b9270`（author CodeBuddy GLM 5.3）
- 审计任务包/书 setup：`cd9af4c`
- 独立审计归档：`47764ff`（证据 + 回执）
- lead 来源校正：`467815a`
- 审计回执：`docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md`，`verified_against: 157a7a3`
- 审计证据：`docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/`

## 判据裁决

| 判据 | 裁决 | 依据 |
|---|---|---|
| C1 超时判定先于退出码分流 | MET | `src/commands/run.ts:715-719` 三条件在 `:720-732` 退出码分流之前；`:717` 只读 spawn 错误码、`:718` 只读耗时/上限，均不读 exitCode/signal；`:722` 超时分支先于 `:730` `classifyFailure`；`:727` `failure='other'`；`:728` signal 含配置毫秒数；`:874` 封存分支带 `!timedOut`。 |
| C2 红绿回归与替代风险 | MET | 仓外 base `6869379` 旧 run.ts + delivery tests 重放 exit 1（`Receipt is missing or empty.` / missing_receipt）；delivery exit 0（1/1，564ms）；另补“磁盘已有合法回执”反例，旧逻辑 ok=true。 |
| C3 超时不进入交付/封存/重复记账 | MET | 超时跳过 `:733` 交付分支与 `:874` 封存；`attempts.push`（`:913`）与 quota/agent-runs 写账（`:915-938`）恰好一行，保留 exitCode=0/durationMs=505，`:947` 非 quota 即 break；52/52 run 测试覆盖既有行为。 |
| C4 质量门与范围 | MET | 审计本人复跑 typecheck 0、run tests 52/52、目标用例 1/1、`npm run check` 1185/1185（216,130ms）、docs:check 0、`git diff --check` 0；builder 范围 `6869379..157a7a3` 11 路径全部 allowed、0 forbidden。 |
| C5 回执与证据一致 | MET | builder 回执 `verified_against=51b9270`；6 份审计证据与回执、代码行号、实测输出一致。 |
| C6 只读与 check-return | MET（附人工复核） | 审计只写 allowed_paths；`check-return --base=157a7a3` exit 0、errors=0、warnings=1（CR-12 回执载体自身被 diff 排除）。 |

## 审计来源校正

审计回执初稿称“本审计不是 `flow run` 启动、任务包首选 `dsh-audit` 未使用、无台账行、实际约 30–35 分钟”。全局 runner ledger 实际记录：runId `1a4c61ce-3dd1-4d98-8159-2f3bd6f425b6`，taskId `PF-RUN-TIMEOUT-01-AUD`，role auditor，model/executor `dsh-audit`，agent `dsh`，modelName `deepseek-v4-flash`，exitCode 0，durationMs 511200，delivered true，ok true。

lead 在 `467815a` 只更正执行来源与时间：回执加 `## lead 校正（2026-12-06）`，`independence.md` 与 6 份证据改为 22:41–22:50，并改为 dsh-audit / deepseek-v4-flash / runId / 511200ms。C1–C6 结论、代码行号、红绿实测与证据未改。更正后 `check-return --base=157a7a3` 仍为 errors=0、warnings=1。

## 限制（不阻塞本批接收）

1. **同模型审计**：审计执行席 `dsh-audit` 是 `deepseek-v4-flash`，与 lead 同模型；虽是独立 headless 会话、无上下文继承，且未参与起草/实现，但不能声称模型层独立。Grok 4.7 第二模型复核尝试在 read-only 下 3.5 分钟无产出后终止，未形成第二模型结论。
2. **真实供应商超时未复现**：验证使用本地 fake executor（SIGTERM 后 exit 0、timeoutMs=500），未等真实 30 分钟供应商超时。
3. **跨平台**：Windows 信号/退出码未覆盖。
4. **墙钟边界**：`durationMs >= timeoutMs`（含 spawn 开销）按任务书字面实现；是否给“恰在时限内完成”留余量，留给后续口径决定。
5. **起草席位**：本批任务包/书由 qwen3.8-flash 替代 Astra 起草，原因和 waiver 已写入包/书；负责人尚未追认，追认前不得把“Astra 起草”写成已满足。

## 归档与下一步

- 本裁决不授权 push、发布或 KIE 变更。
- 超时后的报告收尾文案仍是通用 exhausted 文案；是否改为超时专属文案，按计划 57 §2.3 作为后续小批次，不在本批扩围。
- 下一包为 `PF-AUTHOR-01`（Astra 起草、lead 审签的机器强制）；Astra 额度已到 2026-12-10，若继续用 qwen 替代，必须先取得负责人追认并在包/书写明 waiver。

