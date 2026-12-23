---
title: 交付记录 · PF-PLANNER-INTAKE-01 E4 最小离线 planner intake 只读投影
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-planner-intake-01
last_verified: 2026-12-23
verified_against: 9e676323973c41ea10025dcb8c2ed3b05cb88b03
---

## 一句话结果

先红→后绿已实跑；在 `pf-planner-intake-01` 分支基于 S=`9e676323973c41ea10025dcb8c2ed3b05cb88b03` 新增只读离线 `flow planner intake --snapshot=<file> [--json]`：显式 schemaVersion=1 JSON 快照的严格解析 + 需求/审批引用/方案/批次/fork 的确定性对照投影（状态 ready|blocked、稳定 reasons、逐项 batchChecks/forkChecks、恒 advisory-reference-only / ownerConfirmationVerified=false / budgetAuthorized=false / mainPlanPreserved=true）；零写入、零网络/模型/宿主；定向 28/28、typecheck、docs:check 均 exit 0；全量 `npm run check`（独占一次）2459/2459 exit 0。

## 变更文件

- `src/core/planner-intake.ts`
- `src/commands/planner-intake.ts`
- `src/cli.ts`
- `tests/planner-intake.test.ts`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C1.md`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C2.md`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C3.md`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C4.md`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C5.md`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C6.md`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c1-smoke.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c2-boundary.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c4-byte-proof.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c5-full-check.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c6-check-return.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c6-cli-diff.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c6-diff-check.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c6-git-scope.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/c6-receipt-helper-check.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/docs-check.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/existing-cli-tests.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/red-before-green.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/targeted-tests.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/task-validate.log`
- `docs/engineering/evidence/PF-PLANNER-INTAKE-01/typecheck.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS | `src/cli.ts` 新增 `flow planner intake --snapshot=<file> [--json]` 入口与 usage/notes；不读写其它外部状态、不调用模型/网络；`src/core/planner-intake.ts` 无 import 纯函数；缺 snapshot/未知 flag/非普通文件/坏 JSON/类型错全部 exit 2 无 stack；合法 blocked 仍 exit 0（`C1.md`、`c1-smoke.log`、`tests/planner-intake.test.ts` 的 CLI/help 相关用例）。 |
| C2 | PASS | schemaVersion=1 的 requirements/approval/plan/batch/forks 严格合同（缺字段/类型错/非法 hex → exit 2）；present-but-blank reference 与空 requirements 等语义空洞 → blocked 稳定 reasons；输出恒 `authority=advisory-reference-only`、`ownerConfirmationVerified=false`、`budgetAuthorized=false`、`approvalReferenceSource=caller-snapshot`，不认证真实 owner 或预算，不读 ~/ 与 models.json（`C2.md`、`c2-boundary.log`）。 |
| C3 | PASS | READY 仅当 requirements 非空、approval.reference 非空白且 approvedPlanSha256===plan.sha256、batch 非空且 requirementId 已定义/planSha256 匹配、fork parentPlanSha256===plan.sha256、id 均唯一；否则 state=blocked + 稳定 reasons（requirements-empty、approval-reference-missing、approval-plan-mismatch、batch-empty、batch-unknown-requirement、batch-plan-mismatch、fork-parent-mismatch、duplicate-requirement-id/duplicate-batch-id/duplicate-fork-id 等）与逐项 batchChecks/forkChecks；重复调用字节一致；`mainPlanPreserved=true`（`C3.md`、`targeted-tests.log`）。 |
| C4 | PASS | 只读 `statSync`/`readFileSync` 显式 snapshot；无写/锁/临时/进程/网络/models.json 原语；前后 sha256、目录条目、mtime 不变（`c4-byte-proof.log`）；exit 2 均无 stack；合法 blocked exit 0 且 human/JSON 都显式 state+reasons（`C4.md`、`c2-boundary.log`）。 |
| C5 | PASS | `tests/planner-intake.test.ts` 28 个 node:test 离线用例覆盖任务要求全部场景；先红 exit1（模块缺失）→后绿 `node --test tests/planner-intake.test.ts` exit0 28/28 duration_ms 13962.543958；`npm run typecheck` exit0；`npm run docs:check` exit0；`npm run check` exit0 tests 2459/2459 duration_ms 387617.960583（`c5-full-check.log`）（`C5.md`、`red-before-green.log`、`targeted-tests.log`、`typecheck.log`、`docs-check.log`）。 |
| C6 | PASS | 相对 S diff 仅 allowed_paths 普通文本文件，无新依赖/符号链接/二进制；`git diff --check` exit0；`task validate` exit0；receipt-helper exit0；check-return exit0；未改 E3/旧文件，不 push、不 gate（`C6.md`、`c6-git-scope.log`、`c6-diff-check.log`、`task-validate.log`、`c6-receipt-helper-check.log`、`c6-check-return.log`）。 |

## 验证证据

cwd 均为 `/Applications/My_everything/dsh/project-flow/.worktrees/pf-planner-intake-01`（临时 snapshot 的字节演示在临时目录内，日志记录该路径）。

- 先红→后绿：先写 `tests/planner-intake.test.ts`、`src/core/planner-intake.ts` 尚未存在时 `node --test tests/planner-intake.test.ts` → exit 1，tests 1 / pass 0 / fail 1（`ERR_MODULE_NOT_FOUND`）（`red-before-green.log` 第 1–39 行）；实现后同一命令 → exit 0，tests 28 / pass 28 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 13962.543958（`targeted-tests.log`；`red-before-green.log` 第 40–77 行记录 28 pass 的绿 run，duration_ms 15566.463625）。
- `node --test tests/planner-intake.test.ts` → exit 0（`targeted-tests.log`，28/28，duration_ms 13962.543958，wall_ms 14102）。
- `npm run typecheck` → exit 0，无诊断（`typecheck.log`）。
- `npm run docs:check` → exit 0，`文档校验通过（启动包 v4.6，工具 0.1.0）。`（`docs-check.log`）。
- `npm run check`（lead 授权的独占窗口，仅此一次；pre-scan 无 PF 测试进程，仅别的项目 KIE 的 vitest 链 cwd=/Applications/My_everything/dsh/KIE/.worktrees/a8-quote-isolation-01；started_at=2026-12-23T15:43:55+0800，finished_at=2026-12-23T15:50:25+0800）→ exit 0；tests 2459 / pass 2459 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 387617.960583（wall_ms 389536）（`c5-full-check.log`）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json --json` → exit 0，`ok:true, errors:[], warnings:[]`（`task-validate.log`）。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json --receipt=docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01.md --json` → exit 0（`c6-receipt-helper-check.log`）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json --receipt=docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01.md --base=9e676323973c41ea10025dcb8c2ed3b05cb88b03 --json` → exit 0（`c6-check-return.log`，在最终提交 D 的 HEAD 上复跑）。
- 范围：`git -c core.quotePath=false diff --name-status --no-renames 9e676323973c41ea10025dcb8c2ed3b05cb88b03` 仅 allowed_paths（`c6-git-scope.log`）；`git diff --check` exit 0（`c6-diff-check.log`）；`src/cli.ts` 仅 +11 行（`c6-cli-diff.log`）。
- 字节级证明（`c4-byte-proof.log`）：ready/blocked snapshot sha256、目录条目、mtime 在 ready `--json`/human、blocked `--json`、缺文件 exit2 前后相同：`READY_BYTES_UNCHANGED=yes`、`BLOCKED_BYTES_UNCHANGED=yes`、`ENTRIES_UNCHANGED=yes`、`READY_MTIME_UNCHANGED=yes`。
- 确定性：同输入跨进程重复调用 `--json` 与 human 输出各自逐字节相同（`repeated CLI invocations return identical bytes for --json and human output`、`targeted-tests.log`）；只改一处摘要仅翻转该决定的 check（`decisions are independent...`）。
- CLI 冒烟（`c1-smoke.log`）：ready JSON/human exit0、blocked JSON/human exit0 且 state=blocked+reasons、缺快照 exit2 单行 JSON error envelope、未知 flag exit2 stderr 无 stack、`planner intake --help` exit0 含 schemaVersion=1 合同与诚实字段。

## 未验证

无。（真实 owner 签名/审批、真实预算/模型/宿主执行按任务 non-goals 设计上不在范围内，未接入也不声称已验证。）

## 自决记录

- 决策：重复 id 属语义 blocked（requirements/batch/forks 重复 id → `duplicate-requirement-id` / `duplicate-batch-id` / `duplicate-fork-id`，并进逐项 batchChecks/forkChecks），exit 0；不是 exit 2。理由：C3 明确把 duplicate id 列入 READY 必要条件与稳定 reasons 覆盖清单，C5 也把批次/fork 重复列为测试；C4 括号里的「重复 id」按 C3 具体规则解释。已报 lead，lead 2026-12-23 明确裁定「按更具体的 C3 + C5 口径执行——重复 id 属语义 blocked，不是 exit2」。影响：见测试与 C3.md。
- 决策：缺 `approval.reference` 字段/类型错 → exit 2（C2「任何字段缺失/类型错按输入错 exit2」）；字段存在但为空/空白串 → state=blocked `approval-reference-missing`（C2「语义空洞 reference 为空可 blocked」）。理由：区分「缺字段」与「为空」；非目标也允许缺字段 blocked 或 exit2。影响：测试 `missing fields are schema errors (exit 2), while only a present empty reference is blocked` 与空 reference 用例。
- 决策：`batch: []` 是合法 schema（数组类型正确），投影为 state=blocked `batch-empty`；C2 的「至少一项」按 C3/C5 的 READY 条件解释。理由：C3 明确要求 batch-empty 是 blocked reason；C5 要求「batch 为空」用例。影响：空 batch 不 exit2。
- 决策：requirement 的 id/text/sourceRef 空白串与 `plan.id` 空白串 → blocked 稳定 reasons（`requirement-id-empty` / `requirement-text-empty` / `requirement-source-ref-empty` / `plan-id-empty`），不是 exit2。理由：类型正确但语义空洞按 C2 归 blocked；不放宽 schema 类型检查。影响：另设稳定 code 便于定位。
- 决策：额外未知字段被忽略且绝不回显（不能翻转诚实标志）；snapshot 文件上限 1 MiB、每个数组最多 1024 项作为输入防御（超过按 exit2 `snapshot_unreadable`/`invalid_snapshot`）。理由：只读一个显式快照、诚实字段由代码常量固定；判据未要求的上限已在 help 中写明。影响：测试 `output flags cannot be flipped by caller-supplied extra fields`。
- 决策：`--json` 成功投影顶层不带 `ok` 布尔，只给 `state=ready|blocked`（错误信封才有 `ok:false`）；并把 `reasons` 同时汇总到顶层、逐项挂到 batchChecks/forkChecks。理由：避免 exit0 被误读为 READY；既要可定位也要总览。影响：C1/C3 输出面。
- 决策：`flow planner` 缺/未知子命令 exit2；`flow planner intake --help` 与 `flow planner --help` 均 exit0 打印 PLANNER_INTAKE_USAGE；`--snapshot <file>` 空格形式也被 node:util parseArgs 接受，标准形式仍为 `--snapshot=<file>`。理由：沿用仓库 parseArgs 约定。影响：CLI 参数测试。
- 决策：按 lead 派工与 `delivery.requireCommit=true`，在 `pf-planner-intake-01` 分支本地提交 D（父 S），不 push、不 gate；任务书旧红线「不 commit」由 lead 明确补充覆盖。理由：交付合同要求；影响：D 含代码、测试、证据与回执。

## 需要人工复核

无（重复 id 口径张力已由 lead 2026-12-23 裁定，见自决记录）。

## 需要决定

无

## 经验系统交付检查

- 检索记录（任务包给定）：operator.state=ok，未命中相关条目；project ledger 无直接匹配；kit.state=unavailable（目录不存在，未检索）。任务包未注入候选。
- 采纳：无直接命中候选；按任务包 note 沿用既有只读投影与诚实 unknown 原则。
- 新增经验：无新增。

## 本次发现

无新增。
