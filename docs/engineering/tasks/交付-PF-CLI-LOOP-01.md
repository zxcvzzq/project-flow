---
title: 交付记录 · PF-CLI-LOOP-01 有界一次收件→独审→退修离线 loop
doc_type: delivery_receipt
status: DONE
owner: builder-cli-loop-01
last_verified: 2026-12-23
verified_against: b6da5ccca559b980dc4d7f89508accc60420c029
---

## 一句话结果

先红→后绿已实跑；在 `pf-cli-loop-01` 分支基于 S=`b6da5ccca559b980dc4d7f89508accc60420c029` 新增纯离线、文件持久化的 `flow loop init/record/status`：显式事件 JSONL journal、五类独立证据、有界一轮收件→机械检查→独审→（退修或待 requester 回执）状态机、确定性 review/rework dispatch 与幂等重放；定向 21/21、全量 2431/2431、typecheck、docs:check、receipt-helper 与 check-return 均 exit 0。

## 变更文件

- `src/core/cli-loop.ts`
- `src/commands/cli-loop.ts`
- `src/cli.ts`
- `tests/cli-loop.test.ts`
- `docs/engineering/evidence/PF-CLI-LOOP-01/C1.md`
- `docs/engineering/evidence/PF-CLI-LOOP-01/C2.md`
- `docs/engineering/evidence/PF-CLI-LOOP-01/C3.md`
- `docs/engineering/evidence/PF-CLI-LOOP-01/C4.md`
- `docs/engineering/evidence/PF-CLI-LOOP-01/C5.md`
- `docs/engineering/evidence/PF-CLI-LOOP-01/C6.md`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c1-smoke.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c2-five-evidence.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c3-state-machine.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c4-byte-proof.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c5-full-check.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c6-check-return.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c6-diff-check.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c6-git-scope.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/c6-receipt-helper-check.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/docs-check.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/green-after-implementation.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/red-before-green.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/task-validate.log`
- `docs/engineering/evidence/PF-CLI-LOOP-01/typecheck.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS | `flow loop init/record/status` 已注册到 `src/cli.ts` help 与 usage；只导入 `node:fs` 与本地 core，不接 run/managed/evidence/continue、不 spawn/联网/调用模型；invalid args 全部 exit 2 结构化无 stack 且无文件写入（`C1.md`、`c1-smoke.log`、测试 `invalid arguments and bad events exit 2 with structured errors and no write`、`help and usage register...`）。 |
| C2 | PASS | 事件合同 `schemaVersion/eventId/kind/sourceRef` + 五类 kind 严格字段校验；observedAt 只接受合法 ISO/null 且原样保留；`evidence` 五槽位独立，缺失为 `{present:false,eventId:null,sourceRef:null,observedAt:null,value:null,missingReason:'not_recorded'}`，不跨类推断（`C2.md`、`c2-five-evidence.log`、`five evidence kinds stay separate...`、`process_exit with null exitCode...`、`observedAt and note...`）。 |
| C3 | PASS | 有界一轮状态机：init awaiting_delivery；mechanical pass→awaiting_review 恰发一次 `<loopId>:review:1`，fail→blocked 无 review dispatch；accepted→awaiting_requester_receipt，changes_requested→returned_for_revision 恰发一次 `<loopId>:rework:1`；requester_receipt 仅 accepted 且 process_exit 已存在时→closed，缺 process_exit exit 2 `missing_process_exit` 不写；终态新事件 exit 2 `terminal_state` 无写；输出带稳定 reason.code 与 missingFields（`C3.md`、`c3-state-machine.log`、相关 8 个测试）。 |
| C4 | PASS | append-only JSONL，init `wx` 独占不覆盖，record 全量先验证坏 journal/坏事件/冲突后仅追加；同 eventId 同内容跨进程幂等 exit 0、不写、不新增 dispatch，不同内容 `event_conflict`；坏 journal `invalid_journal` 不修复/截断；status 只读不产生 dispatch；字节与 sha256 前后一致证明（`C4.md`、`c4-byte-proof.log`、`same eventId and same content...`、`same eventId with different content...`、`restart never repeats...`、`status is read-only...`、`bad journals are rejected...`、`init uses exclusive create...`）。 |
| C5 | PASS | `tests/cli-loop.test.ts` 21 个 node:test 离线用例覆盖任务要求全部场景；实跑 `node --test tests/cli-loop.test.ts` exit0 21/21 duration_ms 31123.048583、`npm run typecheck` exit0、`npm run docs:check` exit0、`npm run check` exit0 tests 2431/2431 duration_ms 330760.014125；实现前真实红（21 fail, exit1）→实现后绿（21 pass, exit0）见 `C5.md`、`red-before-green.log`、`green-after-implementation.log`、`c5-full-check.log`。 |
| C6 | PASS | 相对 S diff 只含 allowed_paths 普通文本文件，无新依赖/符号链接/二进制；`git diff --check` exit0；task validate exit0；receipt-helper check exit0；check-return（含提交 D 后复跑）exit0；十节回执齐全，未改旧文件/E4，未 push/gate（`C6.md`、`c6-git-scope.log`、`c6-diff-check.log`、`task-validate.log`、`c6-receipt-helper-check.log`、`c6-check-return.log`）。 |

## 验证证据

cwd 均为 `/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-loop-01`（除临时目录冒烟/字节演示，日志内记录临时 cwd）。

- 先红 → 后绿：先红为实现前 `node --test tests/cli-loop.test.ts` → exit 1，tests 21 / pass 0 / fail 21，错误 `Unknown command: loop`（`red-before-green.log`，`EXIT_CODE:1`）；后绿为实现后同一命令 → exit 0，tests 21 / pass 21 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 31123.048583（`green-after-implementation.log`，`EXIT_CODE:0`）。
- `node --test tests/cli-loop.test.ts` → exit 0（`green-after-implementation.log`，同上 counts/duration）。
- `npm run typecheck` → exit 0，无诊断（`typecheck.log`）。
- `npm run docs:check` → exit 0，`文档校验通过（启动包 v4.6，工具 0.1.0）。`（`docs-check.log`）。
- `npm run check`（OP-008 独占完整一次；pre-run 进程扫描为空；started_at=2026-12-23T06:06:48Z，finished_at=2026-12-23T06:12:20Z）→ exit 0；tests 2431 / pass 2431 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 330760.014125（`c5-full-check.log`）。说明：首次全量调用被外层 120 秒工具窗口中止（截断日志出现 pending-promise 行，不作为结论）；确认无残留测试进程后以充分窗口重跑并覆盖该日志取得完整 exit 0。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-LOOP-01.task.json --json` → exit 0，`ok:true, errors:[], warnings:[]`（`task-validate.log`）。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-LOOP-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-LOOP-01.md --json` → exit 0，`ok:true`、findings 空（`c6-receipt-helper-check.log`）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-LOOP-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-LOOP-01.md --base=b6da5ccca559b980dc4d7f89508accc60420c029 --json` → exit 0（`c6-check-return.log`，在提交 D 的最终 HEAD 上实测；同一命令随后再次复跑仍 exit 0）。
- 字节级证明（`c4-byte-proof.log`）：delivery 后 sha256=`5857be76…`，跨进程重复/冲突/status/mechanical 重放后 sha256 相同，`BYTES_UNCHANGED_AFTER_IDEMPOTENT=yes`、`BYTES_UNCHANGED_AFTER_STATUS=yes`、`BYTES_UNCHANGED_AFTER_CONFLICT=yes`、`BYTES_UNCHANGED_AFTER_DISPATCH_REPLAY=yes`、`BAD_JOURNAL_UNCHANGED=yes`、`INIT_EXISTING_UNCHANGED=yes`。
- 状态机与五类证据演示：`c3-state-machine.log`（终态拒绝前后 sha256 相同 `38c66b2e…`）、`c2-five-evidence.log`（初始五类全 absent，accepted 后 requester_receipt 仍 absent，最终五类各自 present）。
- 范围：`git -c core.quotePath=false diff --name-status --no-renames b6da5ccca559b980dc4d7f89508accc60420c029` 仅 allowed_paths（`c6-git-scope.log`）；`git diff --check` exit 0（`c6-diff-check.log`）。

## 未验证

无。

## 自决记录

- 决策：`dispatches` 累积展示本 loop 已发出的 dispatch（review + rework 各至多一次），`addedDispatch` 仅标识本次触发新增。理由：符合 C4「status 只展示已发过的 dispatch」与 C3「各恰发一次」；影响：changes_requested 后快照 dispatch 列表含 review:1 与 rework:1。
- 决策：终态集合取 `blocked`、`returned_for_revision`、`closed`；`process_exit` 仅在非终态可记录（含 accepted 后）。理由：有界一轮后不再接受新事件且 process_exit 只作未终态事实；影响：终态新事件 `terminal_state` exit2 无写。
- 决策：缺 process_exit 时 `requester_receipt` 直接 exit2 `missing_process_exit` 不写，状态保持 awaiting_requester_receipt 且 reason.code=missing_process_exit、missingFields 列出缺失；accepted 后允许先补 process_exit 再 requester_receipt 收口。理由：不伪造 closed 且保持「只记录显式事件」；影响：见 C3 测试与演示。
- 决策：observedAt 仅接受带时区 ISO-8601（或 null），原样保存绝不由时钟生成；事件未知字段严格拒绝。理由：显式合同与不伪造时间；影响：坏 observedAt（含非法日期）exit2 invalid_event。
- 决策：实现期修正 2 处自写测试夹具期望：`dispatches` 改为累积列表、init 独占创建测试移除无关 `loop.jsonl` 目录期望；未放宽任务判据。理由：与 C3/C4 的已发 dispatch 展示语义及孤立 init 测试一致；影响：测试文件定稿 21 用例。
- 决策：按 lead 补充与 `delivery.requireCommit=true` 在 `pf-cli-loop-01` 本地提交 D（父链 S），不 push、不 gate；旧 red-line 的「不 commit」由本次 lead 明确补充覆盖。理由：交付合同要求；影响：D 含代码、测试、证据与回执。

## 需要人工复核

无。

## 需要决定

无

## 经验系统交付检查

- 采纳 OP-004（幂等合并区分新增/未改动）：用于事件重放，按 eventId 先比对内容：同内容识别为 idempotent（不 append、不新增 dispatch、字节不变），不同内容 `event_conflict` 拒绝；跨进程与字节测试见 C4。
- 未采纳：任务包检索记录中的预算类通用条目不适用于纯离线 loop（无预算/run 生命周期逻辑），未引入。
- 检索记录（任务包给定）：operator.state=ok，命中 OP-004；project ledger 无直接命中；kit.state=unavailable（目录不存在，未检索）。
- 新增经验：无新增。

## 本次发现

无新增。
