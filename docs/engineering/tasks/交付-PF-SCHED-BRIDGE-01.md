---
title: 交付-PF-SCHED-BRIDGE-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-sched-bridge-01
last_verified: 2026-12-24
verified_against: a4d4fd12587f3dc79acca049d9c86b40494d1a41
---

# 交付-PF-SCHED-BRIDGE-01

## 一句话结果

按冻结合同 §5 落地离线执行后端协议 `pf-sched-bridge.v1`（桥接/手动 outbox/红线守卫）与本地隔离执行编排（只读审计门、独立 worktree/clone、入队五项预检、预算 reserve→exec→最坏 settle、dry-run 零副作用），新增 31 个全离线测试。

## 变更文件

- `src/core/scheduler-bridge.ts`
- `src/commands/scheduler-exec.ts`
- `tests/scheduler-bridge.test.ts`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C1-bridge-protocol.md`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C2-worktree-and-readonly-clone.md`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C3-budget-preflight-and-dryrun.md`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/red-targeted.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/red-targeted.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/green-targeted.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/green-targeted.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/targeted-regressions.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/targeted-regressions.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/typecheck.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/typecheck.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/docs-check.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/docs-check.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/task-validate.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/task-validate.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/task-preflight.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/task-preflight.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/receipt-check.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/receipt-check.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/delivery-check.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/delivery-check.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/check-return.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/check-return.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/scope-diff-name-status.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/scope-diff-check.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/scope-diff-check.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/full-check.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/full-check.exit`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/ps-pre.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/ps-mid.txt`
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/logs/ps-post.txt`
- `docs/engineering/tasks/交付-PF-SCHED-BRIDGE-01.md`

## 逐条判据结论

- **C1 — 满足**：`src/core/scheduler-bridge.ts` 导出合同规定的常量/错误类/五个函数；auditor/reviewer `readOnly!==true` 抛 `INVALID_ENVELOPE`；8787/8812 复用 `FORBIDDEN_HOST_PORTS` 抛 `FORBIDDEN_BRIDGE_PORT`；未命名 bridge fail-closed 返回 `blocked` + `failureKind:bridge_blocked`；sync/async 单行 JSON 校验 dispatchId 并截断片段 <=4096B；manual outbox 原子落盘且不写 agent-runs.jsonl。详见 C1 证据。
- **C2 — 满足**：`src/commands/scheduler-exec.ts` 导出 `assertAllAuditorsReadOnly`（检查 auditor/reviewer 全部候选且不依赖 estimate）、`prepareBuilderWorktree`（detach worktree 不动主仓）、`prepareAuditorReadOnlyClone`（独立 `--no-hardlinks` clone + `checkout --detach` + snapshot 基线）、`verifyAuditorReadOnlyClone`（重采 diffSnapshots/HEAD/parseReviewConclusion）、`runPostBuilderMechanicalCheck`（严格后代 + worktree clean + 真实 `runDeliveryCheck`）。详见 C2 证据。
- **C3 — 满足**：`runEnqueuePreflightChecks` 真实复用 plan 字节 sha256、extractTaskRefsFromPlanText、parsePlannerIntakeSnapshot/projectPlannerIntake、git 提交存在性与 task/book 漂移、validateTaskFile/preflightTaskPackage、只读审计对覆盖，且无 stdout 噪声；`executeScheduledDispatch` dry-run 零副作用，预算严格 resolve→reserve→exec→finally settle（拒绝不启动、异常 `completed:false` 无 usage 最坏结算），四个后端分发清晰（cli-run-task 复用 buildDispatchPrompt+runTask；bridge-command 复用 runBridgeCommand；manual-bridge 复用 writeManualBridgeOutbox；synthetic-fixture 需显式 runner）。详见 C3 证据。
- **C4 — 满足**：新增 `tests/scheduler-bridge.test.ts` 31 个独立离线测试全部通过；先红 exit 1 → 后绿 exit 0 原件在 logs；定向回归 208/208 exit 0；typecheck exit 0；docs:check exit 0；收到 lead 的 RUN_FULLCHECK 授权后做 pre/mid/post ps 采样并独占完整 `/usr/bin/time -p npm run check` 一次，真实 exit 0、2726/2726 pass（real 353.48s）。详见 C4 证据。
- **C5 — 满足**：仅改 allowed_paths 的 5 类路径，无新依赖/二进制/符号链接；`git diff --check <setup>` exit 0；task validate、task preflight、receipt check、delivery check、check-return 均按基线 `a4d4fd12587f3dc79acca049d9c86b40494d1a41` 实跑 exit 0；最终仅在本地分支提交，不 push、不碰 main/gate。详见 C5 证据与 logs。

## 验证证据

- **先红**：实现文件落盘前 `node --test tests/scheduler-bridge.test.ts` → 真实 **exit 1**，`ERR_MODULE_NOT_FOUND .../src/core/scheduler-bridge.ts`（tests 1 / pass 0 / fail 1）；原件 `logs/red-targeted.txt`、`logs/red-targeted.exit`（1）。
- **后绿**：实现后同一命令 → 真实 **exit 0**，tests 31 / pass 31 / fail 0；原件 `logs/green-targeted.txt`、`logs/green-targeted.exit`（0）。
- 定向回归：`node --test tests/scheduler-bridge.test.ts tests/dual-seat.test.ts tests/run.test.ts tests/run-budget.test.ts tests/delivery-check.test.ts tests/task-preflight.test.ts` → exit 0，208/208 pass（`logs/targeted-regressions.txt/.exit`）。
- `npm run typecheck` → exit 0（`logs/typecheck.txt/.exit`）；`npm run docs:check` → exit 0（`logs/docs-check.txt/.exit`）。
- `task validate`、`task preflight` → exit 0（`logs/task-validate.*`、`logs/task-preflight.*`）。
- 预算/后台/只读门/预检/克隆等覆盖见 C1–C3 证据文件中所列测试；所有测试均系统临时目录 + 临时 git 仓 + 本地 Node mock，零网络/真实模型。
- OP-008 全量（已执行）：先发 READY_FOR_FULLCHECK 停等，收到 `RUN_FULLCHECK` 授权后独占跑一次 `/usr/bin/time -p npm run check` → 真实 exit 0；tests 2726 / pass 2726 / fail 0（duration_ms 352435.864，real 353.48s）；pre/mid/post `ps` 采样见 `logs/ps-*.txt`（pre 0、mid 仅本任务 12 个自身进程、post 0）。日志 `logs/full-check.txt`、`logs/full-check.exit`（0）。

## 未验证

- 未调用真实模型、网络、真实 DSH 宿主；不探测 8787/8812 端口；这些按合同由离线 mock 替身覆盖，真实外部执行器联通不在本任务范围。
- 独立审查、gate 结论、审计评分未由本 builder 执行或声称；需 lead 按流程独立审查与 gate。

## 自决记录

- 决策：`runBridgeCommand` 对 `accepted:false` ack 统一映射为 `blocked` + `failureKind:bridge_blocked` 并截断 reason 到 4096B；理由：合同只规定未命名 bridge 的 blocked，但拒绝接受也绝不能假成功；影响：调用方统一看 status=blocked。
- 决策：`verifyAuditorReadOnlyClone` 的 `ok` 同时要求 HEAD 未动、allowedPaths 外零变化、且三选一结论可解析；理由：三者缺一都不能算验证通过；影响：结论缺失/非法会 ok=false 并带 conclusionError。
- 决策：`executeScheduledDispatch` 的预算在 auditor readOnly 门之后、任何 prompt/outbox/进程/runner 之前 reserve；异常在 finally 以 `completed:false` 无 usage 最坏 settle 后重抛；理由：遵循 OP-011/OP-012 与合同关键执行纪律；影响：拒绝零副作用、异常也可审计预算状态。
- 决策：prompt 始终原子写入合同规定的 `<stateDir>/prompts/<dispatchId>.md`；理由：合同路径固定且 dry-run 不写；影响：调用方据 stateDir 定位。

## 需要人工复核

- 无（builder 自检范围外由 lead 独立审查；真实模型/网络集成不在本任务范围）。

## 需要决定

无

## 经验系统交付检查

- 采纳：OP-010（预算拒绝返回稳定 budgetError、不启动进程，失败按最坏结算保留 stable code）；OP-011（reserve 早于所有启动副作用，异常/失败用 completed:false 无 usage 最坏 settle）；OP-012（try/finally 外层异常先最坏结算；离线测试用 ledger 与工作树分离）。
- 未采纳：OP-003（本任务不安装/修改 git hooks）；OP-009（封存临时锁删除顺序归 Wave 1B 存储锁任务）；L-001（本任务直接复用 runTask/preflightTaskPackage/runDeliveryCheck，不复制判定逻辑）。
- 来源检索记录：任务包 experience 已记录三源 `lesson suggest --include-kit`（operator 命中 OP-010/011/012，project 命中 L-001 已拒，kit 不可用/未检索，不称作无匹配）。
- 无新增（本次不新提 GEN/OP 经验，未改 docs/engineering/experience 与 docs/kit）。

## 本次发现

无新增
