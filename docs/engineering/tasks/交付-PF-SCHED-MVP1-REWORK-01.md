---
title: 交付记录 · PF-SCHED-MVP1-REWORK-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-sched-mvp1-rework-01
last_verified: 2026-12-25
verified_against: 00253a705f4f28a06f9212d241ee5809f871a442
---

# 交付记录：PF-SCHED-MVP1-REWORK-01 离线调度器 reworkRound 递增缺陷最小返修

## 一句话结果

仅修改 `src/core/scheduler.ts` 的 `case 'escalation_resolved'`（+7 行）：当且仅当 `resolution.code === 'supply_rework_package'` 且 `reworkBatchId` trim 后非空时 `task.reworkRound += 1`；配套真实 reducer 与真实 CLI 多轮回归（先红 exit 1 → 后绿 exit 0），15 份定向/守卫 431/431 pass，typecheck/docs:check exit 0，OP-008 独占 `/usr/bin/time -p npm run check` 经一次负载敏感 flake 隔离复跑后重跑取得真实 exit 0（2846/2846 pass）；状态仅 `READY_FOR_REVIEW`。

## 变更文件

- `src/core/scheduler.ts`
- `tests/scheduler-core.test.ts`
- `tests/scheduler-e2e.test.ts`
- `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/**`
- `docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足（自测） | 先写入两份真实事件流回归，在未改 scheduler.ts 上跑 `node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts` → exit 1（tests 83/pass 80/fail 3，reworkRound actual 0 expected 1）；仅在 `case 'escalation_resolved'` 加入条件 `task.reworkRound += 1` 后同一命令 exit 0（83/83 pass）。见 C1 evidence、`C1-red-directed-tests.log`、`C1-green-directed-tests.log`。 |
| C2 | 满足（自测） | 真实 reducer+router 事件流与真实 CLI 多轮：0→1→2 后第 3 次 CHANGES_REQUESTED → lead/escalated_lead/rework_cap_reached；6 种非 supply 解决与 supply 缺/空白/空 reworkBatchId 均不递增；同 eventId 同 payload 重放幂等、同 eventId 异 payload EVENT_CONFLICT；CLI 同参重复 escalate 返回 alreadyResolved:true 且 stateVersion/reworkRound 不变；maxReworkRounds=2 与 0（含 `--max-rework=0`）双边界。移除旧 958 行人工 `reworkRound:2` 篡改，测试中无任何 reworkRound 赋值。见 C2 evidence。 |
| C3 | 满足（自测） | 15 份测试文件 `tests 431 / pass 431 / fail 0` exit 0；`npm run typecheck` exit 0；`npm run docs:check` exit 0；scheduler.ts 仅此 7 行新增，无新 import/IO/壁钟/定时器。见 C3 evidence。 |
| C4 | 满足（自测） | OP-008：KIE 外部 vitest 期间 pre 采样发现后停跑；清场后 attempt 1 exit 1（仅既有 C7 R3 校准测试 30s 回调超时 1 fail/2845 pass），隔离复跑 4 次全 exit 0 且该测试文件 S_REWORK→D 零改动，lead 授权后 attempt 2 pre/mid(23)/post ps 采样确认零外部测试，独占 `/usr/bin/time -p npm run check` exit 0（tests 2846/pass 2846/fail 0/cancelled 0/skipped 0，real 462.78s）。见 C4 evidence。 |
| C5 | 满足（自测） | 相对 S_REWORK=00253a70… 的 diff 仅 5 类 allowed_paths；router/store/bridge/CLI/合同/package/既有材料零改；`git diff --check` exit 0；task validate、task preflight、receipt check、delivery check、check-return 全部 exit 0；无新依赖/二进制/符号链接；仅本地提交，未触碰 main/gate/push。见 C5 evidence。 |

## 验证证据

- 先红（未改 scheduler.ts）：`node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts` → **exit 1**，tests 83 / pass 80 / fail 3（新增两条 core F-01 测试与一条 e2e CLI F-01 测试失败于 `reworkRound` 0≠1）；原件 `C1-red-directed-tests.log/.exit`。
- 后绿（同一命令，仅加 +7 行最小修复）：**exit 0**，tests 83 / pass 83 / fail 0；原件 `C1-green-directed-tests.log/.exit`。
- C3 定向+守卫 15 文件：**exit 0**，tests 431 / pass 431 / fail 0 / cancelled 0 / skipped 0；`npm run typecheck` exit 0；`npm run docs:check` exit 0（`C3-directed-and-guard.log`、`C3-typecheck.log`、`C3-docs-check.log` 及 .exit）。
- C4 OP-008：attempt 1 exit 1（唯一失败 tests/deepseek-calibration-gate.test.ts:2887，30s callback 超时；隔离复跑 4 次 exit 0，命令/exit/耗时在 `C4-flake-isolated-run-*.full.log`、`C4-failure-triage-isolated-c7-r3.log`）；attempt 2 pre/mid/post ps（`C4-pre-ps.log`、`C4-mid-ps.log` 23 次、`C4-post-ps.log`）确认外部 vitest/test/gate 0 后，`/usr/bin/time -p npm run check` **exit 0**，tests 2846 / pass 2846 / fail 0 / cancelled 0 / skipped 0，duration_ms 461538.661083，real 462.78；原件 `C4-full-check.log/.exit`，失败原件 `C4-*-attempt1-failed.*`。
- C5 机械自检：`task validate` exit 0、`task preflight` exit 0、`receipt check` exit 0、`delivery check --base=00253a70… --json` exit 0、`check-return --base=00253a70… --json` exit 0（C5-*.log 及证据）。
- `git -c core.quotePath=false diff --name-status --no-renames 00253a705f4f28a06f9212d241ee5809f871a442` 仅含上述 5 类；`git diff --check 00253a70…` exit 0。

## 未验证

- 真实外部模型 API、真实网络配额、真实 DSH 宿主 subagent 联调与 OS 级沙箱未验证（离线 mock 范围）。
- 本次 C4 首次全量中既有 `deepseek-calibration-gate.test.ts` C7 R3 在 8 核高并发下发生 30s 回调超时（隔离 4/4 pass，本任务该文件零改动）；隔离复跑不能证明真实低负载全量永不 flake。
- `--backend=cli-run-task` 真实外部执行器链路未在本任务复测（既有覆盖不变）。

## 自决记录

- 决策：递增语句放在 `escalation.resolution = { ...resolution }` 之后、状态转移前，条件直接读规范化后的 `resolution.code` 与 `resolution.reworkBatchId.trim().length > 0`；理由：严格按 lead 锁定语义，仅此一处写入 reworkRound；影响：其它 resolution、缺失/空白 id 不递增。
- 决策：core 测试对空白 `'   '` 期望事件合法（仍转 rework_pending）但不递增；`''` 被既有 `isNonEmptyString` 拒绝（INVALID_EVENT）；CLI 对空白 id 在参数层 exit 2 INVALID_ARGUMENTS 且 stateVersion 不变；理由：保持既有校验行为，不改写范围外实现。
- 决策：不新增测试专用 helper 到 src，只在两份允许测试文件内加本地 helper；删除旧测试人工 `reworkRound: 2` 伪造并改为真实事件序列。
- 决策：首次全量 C7 R3 超时后保留 attempt 1 原件，不写为通过；按 lead 要求隔离复跑 4 次绿并证明该测试文件零改动后，重新申请授权重跑取得 exit 0。

## 需要人工复核

无

## 需要决定

无

## 经验系统交付检查

- 采纳 OP-008：全量前 pre 采样发现 KIE 外部 vitest 后停跑，清场后 pre/mid/post `ps`（attempt 2 mid 23 次）确认零外部测试，再独占 `/usr/bin/time -p npm run check`；首次失败后先核对进程与隔离复跑再归因 flake。
- 采纳 L-001：同一语义分别经真实 reducer+router（core）与真实 CLI（e2e）双入口一致性验证 `reworkRound` 递增/上限路由。
- 拒绝：OP-003（git hooks 无关）、OP-006（不改文档影响字段/合同）、OP-009（锁清单无关）、OP-012（预算生命周期无关）。
- 三源检索属性：operator ledger 命中 OP-008；project ledger 命中 L-001；generic library（kit）目录不存在，状态 unavailable，未检索、不称无匹配。
- 无新增经验（`## 本次发现` 写「无新增」）。

## 本次发现

无新增
