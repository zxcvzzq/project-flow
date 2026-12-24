---
title: 交付记录 · PF-SCHED-CORE-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder（builder-sched-core-01 子会话）
last_verified: 2026-12-24
verified_against: a4d4fd12587f3dc79acca049d9c86b40494d1a41
risk: L2
---

# 交付记录：PF-SCHED-CORE-01 离线调度器纯状态机与 12 类反馈路由核心

## 一句话结果

已按冻结合同实现纯函数 `src/core/scheduler.ts`（配置/manifest/图与覆盖校验、纯 reducer/重放、写集静态互斥与可派发筛选）与 `src/core/scheduler-router.ts`（12 类反馈分类、确定性路由、升级单与解决校验），新增 50 个离线单测，定向 128/128 通过；按 OP-008 独占运行 `/usr/bin/time -p npm run check` 真实 exit 0（2745/2745 pass，0 fail）。

## 变更文件

- `src/core/scheduler.ts`
- `src/core/scheduler-router.ts`
- `tests/scheduler-core.test.ts`
- `docs/engineering/evidence/PF-SCHED-CORE-01/C1-state-machine.md`
- `docs/engineering/evidence/PF-SCHED-CORE-01/C2-writeset-conflicts.md`
- `docs/engineering/evidence/PF-SCHED-CORE-01/C3-feedback-router.md`
- `docs/engineering/evidence/PF-SCHED-CORE-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-SCHED-CORE-01/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-SCHED-CORE-01/red-scheduler-core.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/green-scheduler-core.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/targeted-tests.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/typecheck.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/docs-check.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/task-validate.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/task-preflight.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/receipt-check.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/delivery-check.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/check-return.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/scope-diff.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/full-check.log`
- `docs/engineering/evidence/PF-SCHED-CORE-01/full-check-meta.txt`
- `docs/engineering/evidence/PF-SCHED-CORE-01/full-check-pre.ps.txt`
- `docs/engineering/evidence/PF-SCHED-CORE-01/full-check-mid.ps.txt`
- `docs/engineering/evidence/PF-SCHED-CORE-01/full-check-post.ps.txt`
- `docs/engineering/tasks/交付-PF-SCHED-CORE-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足（定向/typecheck） | `src/core/scheduler.ts` 导出全部 §3.1 符号与类型；配置/manifest/图覆盖/环/只读审计/非法迁移/seq 幂等/replay 字节确定性均由 21 个 C1 测试覆盖；`C1-state-machine.md`、`green-scheduler-core.log`（EXIT:0）。 |
| C2 | 满足（定向） | 复用 glob.ts 实现 4 种声明形式的对称静态相交、`UNSUPPORTED_PATH_DECLARATION`、确定性 `detectWriteSetConflicts`、`selectNextClaimableTasks` 与 claim 写集/上限/DAG 约束；12 个 C2 测试；`C2-writeset-conflicts.md`。 |
| C3 | 满足（定向） | 复用 models.ts `classifyFailure` 与 run-continue.ts `decide` 实现 12 类优先级分类；全部 12 类路由与上限分支、升级单工厂、解决校验由 15 个 C3 测试覆盖；`C3-feedback-router.md`。 |
| C4 | 满足 | 50 个离线测试（先红 EXIT:1 → 转绿 50/50 EXIT:0）、定向 128/128 EXIT:0、typecheck EXIT:0、docs:check EXIT:0、纯度静态守卫通过；经 lead 授权独占 `/usr/bin/time -p npm run check` → 2745/2745 pass、0 fail、EXIT:0（real 410.72s），pre/mid/post ps 采样确认唯一 check 进程树；`C4-tests-and-full-check.md`、`full-check.log`、`full-check-*.ps.txt`。 |
| C5 | 满足（本地交付） | 相对 setup `a4d4fd12587f3dc79acca049d9c86b40494d1a41` 只改 allowed_paths；task validate/preflight、receipt check、delivery check、check-return 与 `git diff --check` 结果见 `C5-scope-and-delivery.md` 与原始日志；全量 exit 0 后更新最终回执并本地提交最终 D，未碰 main/gate/push。 |

## 验证证据

- 先红：`node --test tests/scheduler-core.test.ts`（实现前）→ tests 1 / pass 0 / fail 1，`ERR_MODULE_NOT_FOUND`，**EXIT:1**（`red-scheduler-core.log`）；后绿：同一命令（实现后）→ tests 50 / pass 50 / fail 0，**EXIT:0**（`green-scheduler-core.log`）。
- 定向：`node --test tests/scheduler-core.test.ts tests/glob.test.ts tests/models.test.ts tests/run-continue.test.ts` → tests 128 / pass 128 / fail 0，**EXIT:0**（`targeted-tests.log`）。
- `npm run typecheck` → **EXIT:0**（`typecheck.log`）；`npm run docs:check` → 文档校验通过，**EXIT:0**（`docs-check.log`）。
- 机械自检（均落 `docs/engineering/evidence/PF-SCHED-CORE-01/` 原始日志，实际退出码以日志末尾 `EXIT:` 为准）：task validate、task preflight、receipt check、delivery check（`--base=a4d4fd12587f3dc79acca049d9c86b40494d1a41 --json`）、check-return（`--base=a4d4fd12587f3dc79acca049d9c86b40494d1a41`）。
- 写集：`scope-diff.log` 记录候选提交前 `git -c core.quotePath=false diff --cached --name-status --no-renames a4d4fd12587f3dc79acca049d9c86b40494d1a41` 与 `git diff --check --cached a4d4fd12587f3dc79acca049d9c86b40494d1a41`（exit 0）。
- 独占全量：授权后执行唯一一次 `/usr/bin/time -p npm run check` → `tests 2745 / pass 2745 / fail 0`，`duration_ms 409463.12`，`real 410.72 / user 1560.19 / sys 499.14`，**EXIT:0**（`full-check.log`、`full-check-meta.txt`）；pre/mid/post ps 快照（`full-check-pre.ps.txt`、`full-check-mid.ps.txt`、`full-check-post.ps.txt`）确认 pre/post 无其它 check/test 进程，mid 的 `node --test` 全部为本次进程树 `56034→56036→56125` 子进程。

## 未验证

- 除 Wave 1A 纯核单测与既有 glob/models/run-continue 回归外，未做 Wave 2 CLI 装配后的端到端联调（不在本任务写集与范围）。
- 未运行 gate、未做独立审查/验收结论（归 lead/auditor）。

## 自决记录

- 机械预检通过事实：合同 `SchedulerTaskState` 字段表没有单独布尔位，增加了可选 `mechanicalCheckPassed?: boolean` 记录 `mechanical_check_passed`，保持既有字段与状态名不变；用于 auditor 就绪判定（`builder_delivered && mechanicalCheckPassed===true`）。
- auth 优先 quota：按 §3.2 严格优先级，先用空 quotaPatterns 复用 `classifyFailure` 单独判 auth，再用实际/默认 patterns 判 quota，使同时命中两者时 auth_failed 优先且不复制分类规则。
- 机械重试与 transient 上限语义：`mechanicalRetryCount < maxMechanicalRetries` 允许退回，事件内计数自增，超过上限转 `escalated_lead`；transient 同理，max=0 表示不重试。
- 批次状态：仅 budget 分支/对应升级置 `paused_budget`；audit_accepted 仅在该任务及所有任务均收口（completed/cancelled/awaiting_lead_adoption）时把批次置 `awaiting_lead_adoption`，否则保持 active，避免阻断同批其他任务。
- 事件 payload 约定：合同只冻结类型未冻结 payload 字段；在 `applySchedulerEvent` JSDoc 明确逐事件字段，关键对象（claim/escalation/resolution/manifest）做运行时校验、缺失可选字段给确定性缺省，非法抛 `INVALID_EVENT`。
- `task_completed` 仅允许从 `awaiting_lead_adoption` 进入 `completed`（`audit_delivered` 直接 completed 必抛 `INVALID_TRANSITION`）；`adopt_and_close` 解决升级是显式 lead 动作。

## 需要人工复核

- 合同 `SchedulerTaskState` 无 mechanical 预检布尔位；本实现以可选附加字段 `mechanicalCheckPassed?: boolean` 记录（不改变合同字段语义）。请 lead 确认可接受，或指定替代存储位置。
- 无（全量检查已在 lead 授权的独占窗口完成并记录）。

## 需要决定

无

## 经验系统交付检查

- 三源检索记录（任务书/任务包）：operator.state=ok（12 条），project 命中 L-001，kit.state=unavailable（通用经验目录不存在，未检索、不称无匹配）；未采 OP-003/OP-009/OP-012（worktree hooks/锁文件/预算预占不属本纯核）。
- 采纳 L-001：先写“同一无记录输入跑两个入口一致性”测试——C3 测试直接比较 `classifyDispatchFeedback` 的 `continueDecision` 与 `decide()` 返回值，并对 `classifyFailure` 的 auth/quota 结果做同一断言；scheduler/router 只 import 既有纯函数，未复制匹配/分类规则。
- 采纳 OP-002：核心两模块零 console/stderr/stdout、零 process.stderr 写入；诊断信息只放结构化返回值/升级单与 `SchedulerCoreError`，静态纯度测试断言无 console/process 输出。
- 采纳 OP-008：停等 lead 授权与通道释放后独占运行一次 `/usr/bin/time -p npm run check`（exit 0，2745/2745 pass），pre/mid/post ps 采样确认零其它 check/test 并发并已落仓（`full-check-*.ps.txt`、`full-check.log`）。
- 拒绝 OP-003/OP-009/OP-012：本任务纯函数零 IO，不涉及 linked worktree hooks、临时锁文件/manifest 删除顺序或预算 reserve/begin/settle 接线。
- 新增经验：无新增（`## 本次发现` 写 `无新增`）。

## 本次发现

无新增
