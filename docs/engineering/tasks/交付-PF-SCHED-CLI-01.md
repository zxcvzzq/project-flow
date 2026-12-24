---
title: 交付记录 · PF-SCHED-CLI-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-sched-cli-01
last_verified: 2026-12-24
verified_against: a779647123f40052b034c78adc4ef287ac2bbb3b
---

# 交付记录：PF-SCHED-CLI-01 离线调度器 CLI 装配与离线端到端闭环

## 一句话结果

`src/commands/scheduler.ts` 导出 `SCHED_USAGE` 与 `runSched`，完整实现 `init/enqueue/tick/feedback/status/escalate/recover/cancel` 八个子命令并组合 Wave 1 已冻结模块；`src/cli.ts` 仅做最小接线（+13 行，零删除/零改既有文本）；新增 26 个真实 `node src/cli.ts sched` 子进程离线端到端测试（先红 exit 1 → 后绿 exit 0），15 份定向/守卫回归 424/424 pass，typecheck / docs:check exit 0，OP-008 独占 `/usr/bin/time -p npm run check` 取得真实 exit 0（2839 pass / 0 fail）；状态仅标 `READY_FOR_REVIEW`。

## 变更文件

- `src/commands/scheduler.ts`
- `src/cli.ts`
- `tests/scheduler-e2e.test.ts`
- `docs/engineering/evidence/PF-SCHED-CLI-01/**`
- `docs/engineering/tasks/交付-PF-SCHED-CLI-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足（自测） | `SCHED_USAGE` + `runSched(argv)` 导出；8 子命令完整；`src/cli.ts` 仅 import、USAGE 行与 Notes、`help sched`、`case 'sched'`、parseArgs catch 回退 13 行新增；OP-002/OP-010 退出码与 JSON 契约、`activePolls: 0`、无定时器由 e2e 子进程用例覆盖；见 C1 证据与 `green-e2e.log`。 |
| C2 | 满足（自测） | 并行闭环（2 builder → 共享写集 builder → 只读 clone auditor → awaiting_lead_adoption → 人工 adopt → completed；主仓 HEAD/SHA-256 零变化）与 12 类 FeedbackKind 路由（mechanical 重试/超限、quota 切换/池尽、auth 停机、truncated 续跑、CHANGES_REQUESTED→planner→返修恢复、scope_ambiguous 零扩权、audit_blocked、budget 暂停、redline、transient）通过真实子进程+本地 mock 验证；writable auditor（无 estimate）被 AUDITOR_NOT_READONLY 硬拒；见 C2 证据与 `green-e2e.log`。 |
| C3 | 满足（自测） | 死 PID claim 经 `recover` 顺序 `claim_revoked→process_reaped→worktree_frozen→late_artifact_quarantined` 并拒迟到 feedback；OP-008 `full-check.lock` 0o600 持锁时 tick exit 1 FULL_CHECK_CONTENDED；bridge-command sync/async、未命名 bridge BRIDGE_BLOCKED、8787 FORBIDDEN_BRIDGE_PORT；manual-bridge outbox + 同 eventId 幂等/异 payload EVENT_CONFLICT 且零 agent-runs.jsonl；status 与三个 `--dry-run` 前后 state-dir 与目标仓 SHA-256 100% 一致且与 journal 重放对齐；见 C3 证据。 |
| C4 | 满足（自测） | 26 个独立 e2e 测试；`red-before-e2e.log` 26 fail / exit 1（S_W2 基线树）→ `green-e2e.log` 26 pass / exit 0；15 份定向回归 424 pass / 0 fail；typecheck、docs:check exit 0；OP-008 pre/mid/post ps 采样（0 / 12 仅本轮 check 进程树 / 0）后独占 `/usr/bin/time -p npm run check` exit 0（tests 2839 / pass 2839 / fail 0，real 441.90s）；见 C4 证据。 |
| C5 | 满足（自测） | 相对 S_W2（a779647…）变更仅 allowed_paths 5 类路径；Wave 1 源码/测试零改动；`git diff --check` exit 0；task validate、task preflight、receipt check、delivery check --base=S_W2、check-return --base=S_W2 全部 exit 0（日志见 C5 证据与 evidence 目录）；无新依赖/二进制/符号链接；仅本地提交，不碰 main/gate/push。 |

## 验证证据

- 先红基线（S_W2 树 a779647… + 新测试文件）：`node --test tests/scheduler-e2e.test.ts` → 先红 exit 1，tests 26 / pass 0 / fail 26（red-before-e2e.log、red-before-e2e.exit）。
- 后绿（当前树）：同一命令 → 后绿 exit 0，tests 26 / pass 26 / fail 0（green-e2e.log、green-e2e.exit）。
- 15 份定向/守卫回归：`scheduler-e2e/core/store/bridge` + `cli/json-contract/cli-automation-wiring/dual-seat/cli-loop/planner-intake/managed-job-cli/managed-job-budget/e1-four-entry/fixed-layout-custody/progress` → tests 424 / pass 424 / fail 0，exit 0（targeted-regressions.log/.exit）。
- `npx tsc --noEmit` → exit 0；`npm run docs:check` → exit 0（typecheck.log/.exit、docs-check.log/.exit）。
- OP-008：pre/mid/post `ps` 采样 → matches 0 / 12（全部为本轮 `/usr/bin/time -p npm run check` 的进程树）/ 0；独占运行 `/usr/bin/time -p npm run check` → 真实 exit 0；tests 2839 / pass 2839 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 440807.614792；real 441.90 / user 1745.89 / sys 543.96（full-check.log、full-check.exit、ps-pre/mid/post.txt 与 -full 快照）。
- 机械自检：`node src/cli.ts task validate --task=…/PF-SCHED-CLI-01.task.json --json` → exit 0（task-validate.log）；`task preflight --task=…` → exit 0（task-preflight.log）；提交后 `receipt check`、`delivery check --base=a779647… --json`、`check-return --base=a779647…` 结果见 C5 证据文件与对应日志。
- `git -c core.quotePath=false diff --name-status --no-renames a779647…` 严格仅含 `src/cli.ts`、`src/commands/scheduler.ts`、`tests/scheduler-e2e.test.ts`、`docs/engineering/evidence/PF-SCHED-CLI-01/**`、`docs/engineering/tasks/交付-PF-SCHED-CLI-01.md`；`git diff --check a779647…` exit 0；无二进制/符号链接/依赖变更。

## 未验证

- 离线 MVP-1 边界：全部端到端由系统临时 git 仓 + 本地 Node mock 桥接脚本驱动，不代表真实外部模型 API 稳定性、真实网络配额、真实 DSH 桌面宿主 subagent 联调或 OS 级沙箱防护。
- `--backend=cli-run-task`（真实外部执行器 `flow run` 路径）未在本包做新的子进程端到端实测；本包 E2E 覆盖 `bridge-command`（sync/async）与 `manual-bridge`；该路径依赖既有 Wave 1C `executeScheduledDispatch` 与既有 run 单测。
- 多审计目标时 auditor clone 的 `targetCommit` 取 auditTargets 顺序中最后一个已投递且 mechanical 通过的 deliveryCommit（MVP-1 单 clone 无法表达多个并行 builder 未合并的分支集成）；未经真实合批集成场景验证。
- 多个并发 `sched tick` 进程同时竞争同一 state-dir 未做本包子进程级压测（store 层 CAS/锁由 Wave 1B 覆盖）。

## 自决记录

- 决策：`audit_accepted` 路由时为每个经审计、已 `builder_delivered` 的 builder 追加 `lead_adoption_required` escalation；`escalate adopt_and_close` 一次级联关闭同批同类 adoption 闸门；理由：core reducer 只有打开 lead adoption 闸门才能让任务从 builder_delivered 进入 awaiting_lead_adoption → completed，且评审要求人工采纳后整批 completed；影响：batch 真正停在 awaiting_lead_adoption，一次人工采纳完成整批。
- 决策：`audit_changes_requested_in_scope` 生成 planner escalation，`supply_rework_package` 后任务 `rework_pending` 再次派审计；理由：core `nextTaskStatus` 契约即如此，不自行放宽；影响：返修需 planner/lead 参与。
- 决策：多审计目标 clone 取 auditTargets 顺序最后一个已投递 deliveryCommit；理由：MVP-1 单 clone/单 targetCommit 接口；影响：跨 builder 合并视图未表达（已列未验证）。
- 决策：tick 前检查 `inspectFullCheckSlot`，活进程持锁即 `FULL_CHECK_CONTENDED` exit 1；理由：OP-008 独占全量门禁期间禁止调度器再起负载；影响：持锁时 tick 拒绝派发。
- 决策：quota feedback 缺省 `availableFallbackModels` 由 models 配置候选池减去当前失败模型得到，`quota_exhausted` payload 记 `switchModelTo`，下一 claim 的 `modelHint` 从 journal 推导；理由：router `nextAvailableModel` 只看 exhaustedModels，且 core reducer 不存 modelHint；影响：quota 切下一候选与池尽升 user 可被实测。
- 决策：`feedback` 的 `event.json` 以 `eventId` 为幂等键，子事件 id 为 `<eventId>:<n>:<type>`，首事件 payload 携带 `feedbackRecord/feedbackPlan/feedbackRouting`；理由：同 eventId 幂等、异 payload EVENT_CONFLICT 且可恢复；影响：日志带审计可追踪的反馈记录。
- 决策：tick 一轮先按 `selectNextClaimableTasks` 取可派列表再逐个 claim→dispatch（sync 顺序返回、async/manual 保持 active claim）；默认最多 64 轮有界推进，`--once` 一轮；无任何定时器；影响：同一 tick 可并发派出多个无冲突 builder，且 `activePolls` 恒 0。
- 决策：未知 escalationId 视为错参 exit 2（INVALID_ARGUMENTS）；已 resolved 同 resolution 幂等 exit 0、不同 resolution exit 1 INVALID_ESCALATION_RESOLUTION；影响：稳定退出码语义。
- 决策：human 输出同样附 `activePolls=0`；json 错误信封统一含 `activePolls:0` 与 `command:'sched-<sub>'`/`'sched'`；影响：OP-002 严格单行、空 stderr。

## 需要人工复核

- 请 lead 复核 `audit_accepted` 时对 builder 追加 lead_adoption_required escalation 及 `adopt_and_close` 同批级联的语义是否符合预期的人工采纳流程。
- 请 lead 复核多审计目标 auditor clone 取最后一个 deliveryCommit 的 MVP-1 限制，以及 tick 前检查 OP-008 full-check.lock 的设计是否符合独占门禁约定。
- 请 lead 复核 `feedback` event.json 的 `eventId`/`model` 扩展字段与 `escalate` 输出的 `resolvedEscalationIds` 附加字段（均为契约字段的超集）。

## 派单预算

- Effective minutes: 90；Extension minutes: 30；Source: package；Confidence: high；实际用时约 35 分钟（2026-12-24 22:27 → 23:00 左右）。

## 需要决定

无

## 经验系统交付检查

- 采纳 OP-002：8 个子命令 `--json` 严格单行 stdout + 空 stderr，spec 用 `--json` 扫描、human 模式另走 stderr；所有 e2e 以 `jsonOf` 断言空 stderr 与单行；无额外非阻断 warning 输出。
- 采纳 OP-010：输入/账本预检错误 → `SchedCliError`（exit 2 稳定 code）；运行期门禁（预算/升级/只读 auditor/full-check 锁/bridge blocked）→ exit 1 并保留 `error.code`（BUDGET_DENIED/ESCALATION_OPENED/AUDITOR_NOT_READONLY/FULL_CHECK_CONTENDED/BRIDGE_BLOCKED 等）。
- 采纳 OP-008：全量门禁前 pre/mid/post `ps` 采样（0/12 仅本轮进程树/0）后独占运行一次完整 `/usr/bin/time -p npm run check` → exit 0。
- 拒绝项保持任务书理由：L-001（CLI 层直接复用 Wave 1 冻结模块，不新增重复判定）、OP-011/OP-012（预算 reserve/settle 已由 Wave 1C 落实，本包经 e2e 透传）。
- 新增经验：无新增（`## 本次发现` 写「无新增」）。

## 本次发现

无新增
