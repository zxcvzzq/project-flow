---
title: 交付记录 · PF-RUN-BUDGET-EVIDENCE-01 前台 flow run 的显式预算闸与 run-evidence 组合（离线）
doc_type: delivery_receipt
status: DONE
owner: builder-run-budget-evidence-01
last_verified: 2026-12-23
verified_against: 28affa49c00d643607bfbd5dcd9151125ec6a1c0
---

# 交付记录 · PF-RUN-BUDGET-EVIDENCE-01 E1-D 前台 flow run 的显式预算闸与 run-evidence 组合（离线）

## 一句话结果

在冻结基线 S=`d39676f57e349778f9532d4392ddf762dc64bbe8` 上把前台 `flow run` 的显式预算闸（B1）与显式 run-evidence（B2）按同一 attempt 组合：依序 `reserve→begin→queue/start→executor spawn→settle→seal`；reserve 拒绝不 begin、不建 root/label/claim、不写 queue/start/spawn、`RunResult` 只有 budget error 且无 `runEvidence`（exit 1）；begin 在 reserve 后失败先同 requestId worst-case incomplete settle 再 exit 2；settle error/exceeded 仍恰 seal 一次并使 run 失败停止候选；seal 失败不丢 budget、不留 active；普通 fake 证据仍 classification=unknown → `RunResult.ok=false`、exit 1（预算绝不把 unknown 洗成 success）；B2-only/B1-only/legacy 与 `--managed`/`--dry-run` 边界不变。实现提交 I=`28affa49c00d643607bfbd5dcd9151125ec6a1c0`；新增 `tests/run-budget-evidence-runner.test.ts` 30 个离线用例并同步更新 2 个旧互斥/help 断言；定向 213/213、typecheck、docs:check、全量 `npm run check` 2410/2410 均 exit 0；未 push、未 gate、未合并 main、未改禁止路径。

## 变更文件

- `src/cli.ts`
- `src/commands/run.ts`
- `src/commands/run-evidence.ts`
- `tests/run-evidence-runner.test.ts`
- `tests/run-budget-evidence-runner.test.ts`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C2.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C3.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C4.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C5.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C6.md`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/docs-check.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/full-check-summary.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/new-combined-tests.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/red-before-green.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/targeted-tests.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/task-validate.log`
- `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/typecheck.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过 | `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md`；`src/commands/run.ts:641-679`（只删除 674-679 的 evidence×budget 互斥拒绝，其余成对/非空/label/dry-run 保留）、`:680-688`（`resolveRunBudget` 输入校验先于 admission/precheck/reserve）、`:880-910`（证据只读预检先于 reserve）；`src/cli.ts:235,309`（RUN_USAGE/help 更新：组合允许、attempt 1 only、边界，不改 parser）；C1 组新测试 `tests/run-budget-evidence-runner.test.ts:312-562`（9 个）+ 旧 `tests/run-evidence-runner.test.ts:336-361,400-411` 更新。 |
| C2 | 通过 | `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C2.md`；`src/commands/run.ts:1056-1098`（begin helper 绑定 workspace=realpath dir/taskPath/taskSha/baseline=完整 OID/sessionId=runId）、`:1197-1218`（每 attempt 先 reserve，`ok:true && exitCode 0` 后、queue/start/spawn 前才 begin；拒绝 break 无 begin/root/claim/queue/start/spawn）；`:1096-1098`（B2-only 仍 loop 前 begin）、`:1100`（evidence limit=1 无 fallback）；测试 `:564-668`（spawn 时观测 active=1、claim 存在、reserve 早于 claim、phase=started；结束后 active=null、manifest 存在、第二候选未跑）、`:670-725`（reserve 拒绝无 runEvidence/证据目录）、`:727-768`（begin 在 reserve 后失败 → 同 requestId worst-case settle、active=null、无 spawn/attempt ledger、exit 2）。 |
| C3 | 通过 | `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C3.md`；`src/commands/run.ts:1538-1581`（先 settle 清 pending/同 ledger/同 requestId 恰一次、后 seal 恰一次；settle error/exceeded 置 budgetStop/runOk=false 仍 seal）、`:1004-1058`（sealEvidenceOnce 一次且失败不重试）、`:1680-1698`（ok=`runOk && evidenceGateOk`）、`:1694-1738`（双摘要 spread）、`:1802-1830`（human 两段）；测试 `:564-668`（双摘要 + 形状/账本一致性 + mtime settle≤seal）、`:925-949`（settle error 仍 seal）、`:951-976`（exceeded 仍 seal）、`:978-1011`（seal 失败预算已结算/不丢 budget）、`:1013-1076`（tokens 已知整数/非 tokens/partial usage 规则）、`:1108-1136`（JSON+human 双摘要）。 |
| C4 | 通过 | `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C4.md`；`src/commands/run.ts:1652-1677`（外层 catch 先清 pending 并 `completed:false` 无 usage worst-case settle，再 seal 一次，再重抛；settle error 保留原样不伪造清 active）、`:1544-1545`（正常 settle 前清 pending）、`:1557-1563`（settle error/exceeded→budgetStop/runOk=false）；`src/commands/run-evidence.ts:104-105`（budget-before/after 缺失原因改为诚实默认原因，不伪造角色）；测试 `:727-768`（begin-after-reserve 失败 worst-case）、`:770-1011`（timeout/spawn error/quota/auth/receipt validation/local throw/settle error/exceeded/seal failure 均先 settle 后 seal 恰一次、无残留 active、无 fallback）、`:1078-1106`（ledger 与 evidence root 同普通父目录 sibling、ledger 不进 pack）。 |
| C5 | 通过 | `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C5.md`；新增 `tests/run-budget-evidence-runner.test.ts` 30 个离线用例（无网络/真实模型）；实跑：单文件 exit 0 30/30 duration 16298.166666；六文件定向 exit 0 213/213 duration 36063.782708；`npm run typecheck` exit 0；`npm run docs:check` exit 0；`npm run check`（OP-008 独占）exit 0 2410/2410 duration 306265.806792；`task validate` exit 0 errors[]/warnings[]；真实红→绿（基线 S 源 + 新测试 `/tmp` 副本）exit 1（30/6 pass/24 fail）→ 当前实现 exit 0（30/30）；日志见 evidence 目录。 |
| C6 | 通过 | `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C6.md`；相对 S=`d39676f57e349778f9532d4392ddf762dc64bbe8` 仅 allowed_paths 内 19 个普通文件（源码 3、旧测试 1、新测试 1、evidence 目录 C1–C6 + 7 个日志、回执 1），无重命名/符号链接/依赖变更；`git diff --check S` exit 0；未触碰禁止路径；本地提交 I=`28affa49c00d643607bfbd5dcd9151125ec6a1c0`，证据/回执提交 D 为其后本地提交（OID 见 `git rev-parse HEAD` 与交付消息）；未 push/gate/merge main；`check-return` 在 D 上 exit 0、errors=0、warnings=0。 |

## 验证证据

真实红→绿（同一 commands；不修改本仓库，red 在 `/tmp` 由 `git archive S` 的副本 + 当前新测试文件执行）：

- RED（基线源 S）：`node --test tests/run-budget-evidence-runner.test.ts` → exit 1；tests 30 / pass 6 / fail 24 / duration_ms 11549.303417（`red-before-green.log`、`/tmp/pf-run-budget-evidence-01-red-before.log`）。
- GREEN（当前实现 I）：同一命令 → exit 0；tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 16298.166666（`new-combined-tests.log`）。
- 旧测试更新前基线对照：更新旧互斥断言前 `tests/run-evidence-runner.test.ts` 中旧断言预期组合 exit2，与本片合同不符；更新后该文件及 `tests/run-budget.test.ts` 全部通过（六文件定向 213/213）。

最终命令与退出码（cwd=`/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-evidence-01`）：

- `node --test tests/run-budget-evidence-runner.test.ts` → exit 0；tests 30 / pass 30 / fail 0 / duration_ms 16298.166666（`new-combined-tests.log`）。
- `node --test tests/run-budget-evidence-runner.test.ts tests/run-evidence-runner.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/budget-gate.test.ts tests/run.test.ts` → exit 0；tests 213 / pass 213 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 36063.782708（`targeted-tests.log`）。
- `npm run typecheck` → exit 0（`typecheck.log`）。
- `npm run docs:check` → exit 0：`文档校验通过（启动包 v4.6，工具 0.1.0）。`（`docs-check.log`）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --json` → exit 0：`ok:true`、`errors:[]`、`warnings:[]`（`task-validate.log`）。
- `npm run check`（OP-008 独占完整一次）：exit 0；tests 2410 / pass 2410 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 306265.806792（`full-check-summary.log`）。说明：首次调用被父工具 120s 窗口截断，截断日志中的 pending-promise 行不是完整结论；确认无残留 `node --test` 进程后，用足够窗口独占重跑取得 exit 0；已知 `/bin/ps` 限制本次未复现；未改基线测试/脚本/源码、未扩权。
- 范围：`git -c core.quotePath=false diff --name-status --no-renames S` 仅 allowed_paths 普通文件；`git diff --check S` exit 0（提交 D 上核对，见 C6）。
- `node src/cli.ts check-return --task docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --receipt docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md --repo . --base=d39676f57e349778f9532d4392ddf762dc64bbe8` → exit 0：`check-return: passed (no formal issues).`、errors=0、warnings=0（提交 D 上实测）。

## 未验证

无

## 自决记录

- 决策：B2-only 保持 loop 前 begin；组合把 begin 抽为 `beginEvidenceForAttempt`，仅在 reserve 成功后的 attempt 内调用。理由：保留 B2-only 既有顺序/行为，同时满足组合的 reserve→begin。影响：`src/commands/run.ts:1056-1098,1212-1218`。
- 决策：正常路径把 settle 块移到 seal 块之前；外层 catch 先 settle pending（`completed:false`、无 usage），再 seal/重抛。理由：C3/C4 明确 settle→seal 与最坏结算不变量；`pending` 在 settle 前清空避免双扣。影响：`src/commands/run.ts:1538-1581,1652-1677`。
- 决策：begin-after-reserve 失败测试用“已存在且只读(0555)的 evidence root”触发 begin 的 `CLAIM_CREATE_FAILED`（不依赖内部 hook、不改源码）；未把 ledger 放进 clone（那会让 preflight 在 reserve 前以 workspace not clean 拒绝，无法覆盖 begin-after-reserve）。影响：`tests/run-budget-evidence-runner.test.ts:727-768` 断言 exit2、同 requestId worst-case settle、active=null、无 queue/start/attempt ledger、无 spawn、无 claim。
- 决策：`RUNNER_CAPTURE_MISSING_REASONS` 的 budget-before/budget-after 改成“前景 runner/本地 gate 不产出原始 before/after 角色”的诚实缺失原因，不伪造角色；测试断言 manifest/capture 缺失原因非空且不再声称互斥。影响：`src/commands/run-evidence.ts:104-105`。
- 决策：evidence 目录保留紧凑可复核日志（定向、类型检查、文档检查、任务校验、新测试单文件、全量摘要、红绿）；未把大体积全量日志复制入库。
- 决策：新经验只在 `## 本次发现` 以六字段提交候选；`allowed_paths` 不含 `docs/engineering/experience/GEN-*`，未越界写 GEN 文件。

## 需要人工复核

无（独立复核/gate 由 lead 执行；本片未请求扩权）。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受本交付（frontmatter `verified_against` 指向实现提交 I=`28affa49c00d643607bfbd5dcd9151125ec6a1c0`，证据/回执提交 D 为 I 之后本地提交）并进入独立复核/gate/合并流程？是否将 `## 本次发现` 的候选经验按流程交由 lead 复核入库？
- options: （A）接受并继续流程；（B）要求补充验证或修改。
- recommendation: A：C1–C6 已留证；新增 30 个离线测试、定向 213/213、typecheck、docs:check、task validate、全量 `npm run check` 2410/2410 均实际 exit 0；范围仅 allowed_paths。
- consequence: 接受后 builder 无需改代码；若独立复核发现问题仍可退回修复。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 150 |
| Extension minutes | 90 |
| Source | package |
| Confidence | medium |
| Basis | 在已验收 B1/B2 上只做前台组合与顺序调整：run.ts/run-evidence.ts/cli.ts + 更新旧 assertions + 新组合测试；不改预算/证据 core 或 managed。无真实模型/网络。 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | true（已满足：实现提交 I=`28affa49c00d643607bfbd5dcd9151125ec6a1c0`；证据/回执为后续本地提交 D） |
| checkReturn | true（提交 D 上实测 exit 0：check-return passed, errors=0 warnings=0） |
| delivery.base | HEAD（S=`d39676f57e349778f9532d4392ddf762dc64bbe8`） |

## 经验系统交付检查

- 三源检索记录（任务书）：operator 命中 OP-010/OP-008/OP-009（注入）及 OP-001/OP-002/OP-003/OP-004/OP-005/OP-006/OP-007/OP-011 等；project 命中 L-001/L-002；kit.state=unavailable（通用经验目录不存在，未检索，不写成“无匹配”）。
- adopted OP-010（operator，预算/离线/失败）：输入与账本校验用 `RunInputError`（exit 2、input 结构、无栈）；运行期 reserve/settle 拒绝与结算 error/exceeded 折叠进 `RunResult.budget`（ok=false、exit 1、保留稳定 code），停止候选且保留 budget+runEvidence 双摘要；对应测试 `:312-562`（输入 exit2 无副作用）与 `:670-725,925-976`。
- adopted OP-008（operator，并发/测试/失败/状态）：全量 `npm run check` 独占单进程；首次被父工具 120s 窗口截断（非结论），确认无残留 `node --test` 进程后独占重跑 exit 0（2410/2410）。
- adopted OP-009（operator，测试/封存）：不修改已验收 B2 seal core；组合下 settle 在 seal 前、seal 仍恰好一次（`sealEvidenceAttempted` 守卫），manifest/verify 回归通过；测试 `:564-668,978-1011` 与旧 `tests/run-evidence-runner.test.ts` 57/57 通过。
- rejected：OP-001（只读运行台账查询，本片未改台账读取语义）；OP-002/OP-003/OP-004/OP-005/OP-006/OP-007/OP-011（managed 生命周期、hook/docs/HMR/托管块等均不在本片）；L-001/L-002（已验收 run-evidence/budget core 不改，跨入口分类器不新建）——与任务书 Rejected 一致。
- new：1 条候选（见 `## 本次发现`）；`allowed_paths` 不含 `docs/engineering/experience/GEN-*`，未写 GEN 文件，供 lead 复核决定是否入库/推广。

## 本次发现

- 采纳 OP-010、OP-008、OP-009；未采纳 OP-001、OP-002、OP-003、OP-004、OP-005、OP-006、OP-007、OP-011、L-001、L-002（理由见 `## 经验系统交付检查`）。
- 触发信号: 在已有 `precheck → reserve → begin → executor → settle → seal` 两段闸/封存生命周期的命令行接线中，需要把后置 begin 移到 reserve 成功之后，并用黑盒测试覆盖 “reserve 已成功、begin 随后失败” 的最坏结算路径。
- 一句话结论: 把可回退的 begin 放在 reserve 成功之后、所有队列/启动副作用之前，外层 catch 必须先对未清 pending 做 `completed:false` 的无 usage 最坏结算再 seal/重抛；测试该分支时不要把 ledger 放进被 precheck 要求 clean 的 workspace（会在 reserve 前就失败），可用已存在但只读(0555) 的 evidence root 触发 begin 建目录失败，从而无需内部 hook 地覆盖 begin-after-reserve。
- 证据: PF-RUN-BUDGET-EVIDENCE-01 的新增 `tests/run-budget-evidence-runner.test.ts` 30 例（基线源红：exit 1、6 pass/24 fail；当前实现绿：exit 0、30/30）；其中 `:727-768` 断言 begin 在 reserve 后失败仍同 requestId settle(incomplete, charged=perRequestCap, usage=null)、active=null、无 queue/start/attempt ledger/spawn；`:564-668` 由 fake 在 spawn 时读取真实账本/claim 证明 reserve→begin→queue/start→spawn 且结束后 settle→seal；定向 213/213、全量 2410/2410 exit 0。
- 适用范围: 带显式前置校验、预占（reserve）与后置封存（seal）的 CLI/批处理生命周期接线（预算闸+证据包、配额闸+审计包等），以及希望在无内部注入点的黑盒测试中覆盖 “预占成功后步骤失败” 的临时目录测试。
- 失效条件: 若 runner 提供可注入 hook/故障点、或 begin 校验/创建 root 发生在 reserve 之前、或测试以 root 等可绕过目录权限的身份运行（0555 不再阻止建目录），则测试触发方式需改用注入点/其他稳定失败；若合同要求 reserve 前 begin 或 seal 先于 settle，则该顺序结论不适用。
- 复核日期: 2027-03-23
