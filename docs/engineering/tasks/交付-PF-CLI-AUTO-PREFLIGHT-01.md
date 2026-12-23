---
title: 交付记录 · PF-CLI-AUTO-PREFLIGHT-01 作者与建包前只读预检模块
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-cli-preflight-01
last_verified: 2026-12-24
verified_against: 41516468a44798ece62f02f488a00a416d39df2d
---

## 一句话结果

READY_FOR_REVIEW：在 `pf-cli-auto-preflight-01` 分支基于 S=`41516468a44798ece62f02f488a00a416d39df2d` 新增 `flow task preflight` 的纯核心、只读命令模块与 35 个离线 test；复用 `validateTaskFile`/`validateAuthoring`/`canonicalAuthoringTaskBookDigest`，覆盖 canonical 联合摘要与 planning-only 冒充拒绝、书↔包身份/旧任务 ID/占位符机检、可选冻结只读输入核对（存在/非符号链接/realpath 在 --dir 内/原始字节 sha256/不与 allowed_paths 重叠）与零写入；不改 `src/cli.ts`/`src/commands/task.ts`。先红 exit 1→后绿 35/35，定向 109/109、typecheck、docs:check、独占全量 `npm run check`（2538/2538）均 exit 0。

## 变更文件

- `src/core/task-preflight.ts`
- `src/commands/task-preflight.ts`
- `tests/task-preflight.test.ts`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C1-contract-and-cli.md`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C1-smoke.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C2-authoring-identity-placeholders.md`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C3-frozen-inputs-and-readonly.md`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-docs-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-exits.txt`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-full-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-full-check-sampling.txt`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-green.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-red.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-targeted-tests.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-typecheck.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-scope.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-diff-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-task-validate.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-receipt-helper-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-check-return.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS | `src/core/task-preflight.ts` 不 import `node:*`、不读 env/时钟（纯核心）；`src/commands/task-preflight.ts` 精确导出 `TASK_PREFLIGHT_USAGE`、`runTaskPreflight` 并重导出 `preflightTaskPackage`；支持 `--task`/`--book`/`--dir`/`--role`/`--frozen-inputs`/`--json` 与 `--help`/`-h`（exit 0）；缺 task、未知/重复 flag、空值、位置参数、缺失/不可读/非 UTF-8 文件、坏 JSON、坏 role/dir/frozen-inputs 文件格式均 exit 2 无 stack，`--json` 下 stdout 单行错误信封且 stderr 为空；USAGE 与报告含 `boundary:"author-preflight-only"`；fixture 无 runtime.json 仍 exit 0；未改 `src/cli.ts`、`src/commands/task.ts`（`C1-contract-and-cli.md`、`C1-smoke.log`）。 |
| C2 | PASS | 直接复用 `validateTaskFile`（结构/角色写集/brief 可渲染/commit 解析/英文未决占位）并原样并入 findings；复用 exec-contract 同口径双花括号正则报 `UNRESOLVED_PLACEHOLDER`（task+book 原文），JSON 叶子/frontmatter 的未替换中文占位字面量也报，正文 prose 不误杀；`validateAuthoring(requireDeclaration:true)` + 严格 UTF-8/纯 LF 书 + frontmatter 唯一合法 content_sha256 行 + `canonicalAuthoringTaskBookDigest` 三方一致；仅等于 `canonicalPlanningPackageDigest` → `LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE`；无 authoring 旧包 `authoring.status="skipped"`（reason=authoring_not_declared，绝不 passed）；书↔包 title/H1/plan_version/output_ref 绑定、`allowed_paths`/`criteria[].evidence`/`output_schema.receipt`/书 title/output_ref 的 `STALE_TASK_ID`；`required_reading`/`forbidden_paths`/`dependencies` 历史引用不误杀（`C2-authoring-identity-placeholders.md`）。 |
| C3 | PASS | task JSON `frozen_inputs` 与 `--frozen-inputs=<file.json>`（schemaVersion 1）双源合并去重、同 path 不同 sha256 → `FROZEN_INPUT_CONFLICT`；均未声明 → `frozenInputs:{status:"skipped",reason:"not_declared",checked:0,items:[]}`（绝不 passed）；安全相对路径（拒绝对/.. /NUL）、64 位小写 hex、`lstatSync` 普通文件非符号链接（不跟随）、realpath 在 --dir 内、原始字节 sha256 一致、与 allowed_paths 重叠 → `FROZEN_INPUT_WRITABLE`；不执行冻结脚本；运行前后目录快照与 git status 不变（`C3-frozen-inputs-and-readonly.md`）。 |
| C4 | PASS | `tests/task-preflight.test.ts` 35 个 `node:test` 离线用例（仅内置模块 + 临时 git 目录，无网络/模型/新依赖）覆盖 C1–C4 要求场景；先红 exit 1 → 后绿 exit 0（35/35）；定向回归 109/109、`npm run typecheck`、`npm run docs:check` 均 exit 0；lead 授权后独占 `npm run check` exit 0，tests 2538 / pass 2538 / fail 0（`C4-tests-and-full-check.md`、`C4-red.log`、`C4-green.log`、`C4-targeted-tests.log`、`C4-full-check.log`）。 |
| C5 | PASS | 相对 S 仅 allowed_paths 的新增文件（`git diff --name-status` 见 `C5-scope.log`），未改既有代码/旧测试，无新依赖/符号链接/二进制；`git diff --check S` exit 0（`C5-diff-check.log`）；`task validate`、`receipt-helper check`、`check-return --base=S` 均 exit 0（`C5-task-validate.log`、`C5-receipt-helper-check.log`、`C5-check-return.log`）；十节回执齐备，仅 READY_FOR_REVIEW；唯一本地提交 D（parent=S），未 push/gate/merge。 |

## 验证证据

- cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-preflight-01`，基线 S=`41516468a44798ece62f02f488a00a416d39df2d`。
- 先红（真实）：先落盘 `tests/task-preflight.test.ts`，两个实现模块尚不在仓库（临时移出、随后恢复，不入提交）时 `node --test tests/task-preflight.test.ts` → exit 1（`ERR_MODULE_NOT_FOUND`，tests 1 / pass 0 / fail 1；`C4-red.log` 第 1–35 行）。
- 后绿（真实）：恢复实现后同一命令 → exit 0，tests 35 / pass 35 / fail 0 / cancelled 0 / skipped 0 / todo 0（`C4-green.log` 末尾汇总；`C4-exits.txt` 记 red=1、green=0）。
- 定向回归：`node --test tests/task-preflight.test.ts tests/task-tools.test.ts tests/authoring-source-evidence.test.ts tests/exec-contract.test.ts tests/e1-four-entry.test.ts` → exit 0，tests 109 / pass 109 / fail 0（`C4-targeted-tests.log`）。
- `npm run typecheck` → exit 0（`C4-typecheck.log`）；`npm run docs:check` → exit 0，`文档校验通过（启动包 v4.6，工具 0.1.0）。`（`C4-docs-check.log`）。
- 独占全量（向 lead 发 `READY_FOR_FULLCHECK` 停等，收到 `RUN_FULLCHECK` 授权后）：先采样 `ps -axo pid,ppid,etime,command`（剔除采样自身 bash -c 后 0 条 `node --test`/`npm run check`/`npm test`），单一后台 job `npm run check` → exit 0；tests 2538 / pass 2538 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 341651.476333；job startedAt=1798044046858 finishedAt=1798044389688（wall 342830 ms）；完成后 00:46:34 复采 0 条残留（`C4-full-check.log` 2579 行 311370 字节 sha256 `fdbfaa9cdec4e7f2ddde1a45c8ef5625de10b086007abf93d34b559405a071f2`，末行 `FULL_CHECK_EXIT=0`；`C4-full-check-sampling.txt`）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json --json` → exit 0（`C5-task-validate.log`）。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-PREFLIGHT-01.md --json` → exit 0（`C5-receipt-helper-check.log`）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-PREFLIGHT-01.md --base=41516468a44798ece62f02f488a00a416d39df2d --json` → exit 0（pre-commit 与 D 提交后复跑；`C5-check-return.log`）。
- `git -c core.quotePath=false diff --name-status --no-renames 41516468a44798ece62f02f488a00a416d39df2d` 只有 allowed_paths 新增文件（`C5-scope.log`）；`git diff --check 41516468a44798ece62f02f488a00a416d39df2d` exit 0（`C5-diff-check.log`）；唯一本地提交 D（parent=S）。

## 未验证

无。真实模型/网络/新依赖未使用；真实 owner 签名与 PF-AUTHOR-01B 外部来源证明按 non-goals 不在范围；Wave 2 的 `src/cli.ts` 接线不属本包。

## 自决记录

- 缺书/CRLF/非 UTF-8 书/书 frontmatter 问题 → error finding exit 1（C2/C4 明确缺书 exit 1；exit 2 只保留给 args、task JSON、--frozen-inputs 文件 IO/schema 与 --dir 输入错）。
- 无 authoring 的旧包：记 skipped 且不要求任务书存在（显式 --book 缺书仍报错）；有书时仍做 H1/旧 ID 检查，但不要求 authoring 专属 frontmatter 绑定。
- 书 title：接受等于 task.title 或包含当前 task id（兼容 brief 的 `Task book · <id>`）；H1 必须包含当前 id。
- `--dir` 未给时冻结输入 realpath 基准为 cwd；`validateTaskFile` 的 dir 只在显式 --dir 时传入，保持 task validate 语义。
- `checked` = 合并去重后的条目数（冲突条目也计入）。
- 先红用「实现成形后临时移出两个新模块再恢复」得到真实 `ERR_MODULE_NOT_FOUND` exit 1，不进入提交。
- 回执自身不列入 `## 变更文件`：check-return 的 actual diff 明确排除回执路径（`src/commands/check-return.ts`），列入会产生 1 条 CR-12 warning，已实测移除该行后复跑 errors 0 / warnings 0；其余 22 个变更（代码 3 + 证据 19）逐行列入。

## 需要人工复核

无

## 需要决定

无

## 经验系统交付检查

- 检索记录（任务包给定）：project 命中 L-001；operator 命中 OP-002、OP-008；kit.state=unavailable（未检索，不称无匹配）。
- 采纳 L-001：新增「同一任务包在 task validate 与 task preflight 结论一致」的跨入口一致性 test；采纳 OP-002：`--json` 模式 stderr 恒为空，旧包/frozen skipped 只写 report 不写 stderr；采纳 OP-008：先发 `READY_FOR_FULLCHECK` 停等，获 `RUN_FULLCHECK` 授权并采样后独占跑一次 `npm run check`。
- 拒绝 OP-003（不操作 hooks）、OP-009（无锁文件）、OP-012（无预算）。
- 新增经验：无新增。

## 本次发现

无新增。
