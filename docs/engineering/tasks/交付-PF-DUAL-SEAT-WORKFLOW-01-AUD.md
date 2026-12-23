---
title: 交付记录 · PF-DUAL-SEAT-WORKFLOW-01-AUD 独立只读验收
doc_type: delivery_receipt
status: AUDITED
owner: auditor-dual-seat-01
last_verified: 2026-12-23
verified_against: cb6acd4a5d7f578b1b66e41b006539bb1487eb47
---

# 交付记录 · PF-DUAL-SEAT-WORKFLOW-01-AUD

## Review conclusion

CHANGES_REQUESTED —— 原 C2 的核心可观测“writable executor 被现有只读 gate 拒绝且 reviewer 未执行”存在 P1 反例（F1）：无 estimate 的合法 auditor/reviewer 任务绕过 runTask 只读资格检查，双席 exit0 completed 且 writable reviewer executor 实际执行；需修复并补充测试后复审。

## 一句话结果

对 D=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc（唯一父 S=ab1b870…，D tree=f35d86c…，worktree clean）完成独立只读审计：C1/C3/C4/C6 有独立证据，C5 定向 113/113、独占全量 2496/2496 exit0，C2 因 F1 不满足；写集 23 路径全在 allowed_paths，D 回执 READY_FOR_REVIEW；本 AUD 结论仅 CHANGES_REQUESTED，供 lead 决定，不自行 gate/后续。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 基线/入口/plan/旧行为 | met | `C1-baseline-entry-plan.md`：D 身份/父/tree/clean；help 三式含隔离声明；plan 15 例+预检 15 例 exit2 无 state 无进程无 stack；JSON 字段；--models 透传与默认；dry-run/status 只读；main vs D 旧命令对比仅随机 runId/新增 help 行 |
| C2 预检/隔离交接/基线 | **not met** | `C2-isolation-handoff.md`：预检、本地 git clone（--no-local --no-hardlinks、GIT_ALLOW_PROTOCOL=file、detach D、common-dir 独立）、baseline 快照、越界稳定 code（源码/外部新增/删除/builder 篡改/结果篡改/HEAD 改动）均独立通过；**F1**：无 estimate 的 auditor/reviewer task + writable executor → exit0 completed 且 reviewer 实际执行 |
| C3 顺序/状态/退出码/结论 | met | `C3-orchestration-state.md`：仅调真实 runTask 两次（614/742），成功条件同现有；250 次轮询 state 仅 builder_running→reviewer_running→completed、0 解析错误（writeFileAtomic 临时+rename）；失败终态 phase/code/message、exit1；输入 exit2 无写；重跑 exit2 旧字节不变；无结论 failed，三选一合法结论均 completed0 |
| C4 身份/用量/证据 | met（runEvidence 分支未验证） | `C4-identities-usage-evidence.md`：两 result 文件为真实 serializeRunResult、与 state 字段一致、resultSha/receiptSha 重算一致；runId/taskId/role/receipt 互异；模型别名两席独立；usage token 全 null（非0）；session source=runId；builder commit D、reviewerBaseHead/reviewHead=D、builder 全程不变 |
| C5 测试/红绿/全量 | met（测试覆盖缺口随 F1） | `C5-tests-full-check.md`：26 个独立测试；定向 113/113 exit0 duration 24897ms；typecheck/docs:check exit0；独占 npm run check 2496/2496 exit0 duration 363943.26ms（采样单链，起跑前无进程）；red-before exit1 25 fail、green-after 26 pass、中断 1178/1102/76 cancelled 不计通过；独立复现 S+测试 26 fail exit1 |
| C6 写集/回执/检查 | met | `C6-scope-receipt-verdict.md`：diff 23 路径全 allowed、单父 S、无二进制/符号链接/新依赖、diff --check exit0；cli.ts 仅注册/帮助；D 回执 READY_FOR_REVIEW 十节齐；task validate/helper/check-return 均 exit0（check-return 仅 CR-12 自指 warning） |

## 变更文件

- `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C1-baseline-entry-plan.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C2-isolation-handoff.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C3-orchestration-state.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C4-identities-usage-evidence.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C5-tests-full-check.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C6-scope-receipt-verdict.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/audit-negatives.err`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/audit-negatives.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/audit-scenarios.err`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/audit-scenarios.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-dual-seat-help.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-help-dual-seat.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-help.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-old-behavior-summary.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-old-behavior.err`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-old-behavior.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-run-help.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-status-help.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-temp-proj.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-unknown-flag.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c1-unknown-subcommand.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c4-success-extract.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c5-aud-docs-check.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c5-aud-full-check-sampling.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c5-aud-full-check.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c5-aud-red-repro.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c5-aud-targeted-run.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c5-aud-typecheck.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c5-sampler.mjs`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c6-aud-check-return.err`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c6-aud-check-return.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c6-aud-receipt-cr06-red.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c6-aud-receipt-helper.err`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c6-aud-receipt-helper.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c6-aud-receipt-red.txt`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c6-aud-task-validate.err`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/raw/c6-aud-task-validate.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/scripts/audit-lib.mjs`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/scripts/audit-negatives.mjs`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/scripts/audit-scenarios.mjs`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/scripts/c1-old-behavior.mjs`

## 验证证据

- 环境：cwd=`/Applications/My_everything/dsh/project-flow`；审阅前后 main HEAD=`cb6acd4a…`，D worktree HEAD=`7ecb548a…`、tracked clean（`git status --porcelain` 0 行）；全部临时 fixture 在 `/tmp`/系统 tmpdir，未写入 D/main 源码测试或旧证据。
- **先红 → 后绿（本 AUD 回执自身）**：先红：草稿回执执行 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md --base=cb6acd4a5d7f578b1b66e41b006539bb1487eb47 --json` → **exit 1**（CR-03/CR-12 缺变更文件声明、CR-13 缺必要章节，输出「ok:false, summary.errors」；`raw/c6-aud-receipt-red.txt`）；后绿：按错误修正为本完整回执后同命令 → **exit 0** ok:true（`raw/c6-aud-check-return.json`）；其间首版完整回执还因 CR-06 字面要求（“先红”须在“后绿”前或 exit 1 在 exit 0 前）再 exit 1（`raw/c6-aud-receipt-cr06-red.txt`），改措辞后 exit 0。
- **被审任务红→绿**：builder `red-before.txt` tests 25/pass 0/fail 25/EXIT_CODE=1 → `green-after.txt` tests 26/pass 26/fail 0；最终实现独立复跑 `node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts` → exit0 113/113、duration 24897.421083ms；独立用 `git archive S` + D 测试在 tmp 复现 S 红态：exit1、26 fail（`raw/c5-aud-red-repro.txt`）。
- 独立脚本（自建临时 git repo+fake executor+临时 state/models）：`AUDIT_D_CLI=<D>/src/cli.ts node scripts/audit-scenarios.mjs`（exit0）与 `node scripts/audit-negatives.mjs`（exit0），结果 `raw/audit-scenarios.json`、`raw/audit-negatives.json`；核心断言全部 true（success 的 25 项 checks、preflight 15 例 codeMatches、dry-run 零写、status 只读、rerun 拒绝等），唯一反例为 `writable.withoutEstimate`。
- `npm run typecheck` exit0；`npm run docs:check` exit0；独占 `npm run check` exit0，tests 2496/pass 2496/fail 0/cancelled 0/skipped 0/todo 0，duration_ms 363943.259959，start 11:34:30Z/end 11:40:35Z，采样单链 npm→sh→npm test→node --test（`raw/c5-aud-full-check*.txt`）。
- D 回执机械检查：`task validate` exit0 ok=true errors=[]；`receipt-helper check` exit0 ok=true findings=[]；`check-return --base=S --json` exit0 ok=true errors0 warnings1（CR-12 回执自指 warning）（`raw/c6-aud-*.json`）。

## Findings

- **F1 [P1] · C2 只读 executor gate 对无 estimate 的 reviewer task 失效**：位置 `src/commands/dual-seat.ts:740-755`（仅调用 runTask 并映射异常）、`src/commands/run.ts:134-144, 894-907`（`assertReadOnlyEligible` 仅覆盖 `estimate.primary`/`estimate.fallback`）。事实：合法无 `estimate` 的 auditor/reviewer task（fake fixture，`raw/audit-negatives.json` → `writable.withoutEstimate`）配合 profile 解析出的 executor 未设 `readOnly:true` 时，双席 run **exit0、ok:true、status=completed、reviewDecision=ACCEPTED_WITH_LIMITATION，reviewer executor 实际执行（events 含 reviewer）**；同 fixture 加 `estimate.primary` 才得到 exit1 `reviewer_readonly_gate`、reviewer 未执行（`writable.withEstimate`）。影响：违反 C2“auditor/reviewer 不可选 writable executor / writable executor 拒绝且未执行”；C5 的 writable 测试（`tests/dual-seat.test.ts:884-903`）依赖默认 fixture 的 estimate.primary，未覆盖该形态。建议：双席在预检/启动前对 reviewer 角色将使用的所有候选 executor 做只读资格校验（无 estimate 时也检查 resolveProfile 结果），不合格则拒绝且绝不启动 reviewer executor；补该负例测试。
- **F2 [P2] · builder 历史证据日志缺显式退出码/命名语义不清**：`green-attempt-1..5.txt` 名为 green 实为中间红/绿迭代（0/25→7/18→12/13→23/2→25/0），`green-after.txt` 无显式 `EXIT_CODE` 字段；D 回执验证证据段已如实说明为中间试次且最终独立复跑一致，故不单独改变判据，但日志自证性弱。建议后续证据日志统一记录命令/exit。

## 派单预算

- Effective minutes 120 / extension 60 / source package / confidence medium；本审计：读源码 + 独立脚本 2 套 + 定向/typecheck/docs:check + 独占全量 + 范围/机械检查，未变更预算。

## 未验证

- 真实模型/真实外部 executor 成功路径、真实提示词/用量/费用/质量：未验证（仅 fake node executor 与临时本地 git，未调用真实模型/网络/宿主）。
- runEvidence 返回真实 sessionId/invocationId 的分支：代码保留字段并标 source=runEvidence，但离线 fake 未触发；仅以 runId 作 logical session ref 已测。
- OS 级沙箱/恶意用户越权（chmod、读取 clone 外、资源限制）、并发多用户/同 state-dir 竞争锁、自动重试/回滚/恢复/清理：按 non-goals 未实现，未验证；MVP 帮助与回执已声明只是路径/进程/角色能力层。
- 预算台账/托管 run-evidence/真实签名与组织身份/供应商账单/面板/C6 自动派单：非本任务，未验证。
- 非 macOS 平台/文件系统语义：未验证。
- builder 中间 green-attempt 失败原因的具体归因仅来自 builder 回执自述，本审计无法还原历史测试中间版本，未独立验证每一条；最终 D 测试与独立复跑已覆盖要求。

## 自决记录

- 自建独立 fixture 库/脚本（不复用 builder 测试辅助代码）以独立验证；脚本与原始输出全部留在本 AUD allowed 证据目录。
- 首轮自建 plan 负例 fixture 因 task 包缺 criteria 导致结果无效，已重写为 `audit-negatives.mjs` 并删除失效的旧原始文件；不以其作证据。
- `status` 读 failed 状态 exit0 判为不与原合同冲突（原 C3 只约束 run 退出码），仅在 C3 记录语义供复核。
- 未改任何 D/main 源码/测试/旧证据/任务包；未 commit/push/gate/merge；未自行写 gate/audit 分数。

## 需要人工复核

- 请 lead 裁决 F1：是否要求 builder 修复（对无 estimate 的 reviewer task 也要拒绝 writable executor 并补测）后再复审；及该缺口是否应同步到既有 runTask 只读 gate（本次 D 未改 run.ts）。
- 其余判据 C1/C3/C4/C6 通过、C5 通过但缺无 estimate 形态测试，供 lead 结合 F1 定结论。

## 经验系统交付检查

- 采纳 OP-008：独占运行全量 check，起跑前后采样、记录单链与真实 exit/counts/duration，不把中断当通过；采纳 L-001：对同一输入在 main 与 D 两入口做只读对比（task validate/dispatch/run dry-run/role-view/help）。
- 拒绝 OP-012（无预算生命周期）、OP-003（不用 linked worktree hooks）、OP-006（doc_impact 不作附加门槛）、OP-009（临时锁/manifest 封存不适用）。新增：无新增（未写 GEN-*）。

## 本次发现

无新增

## 需要决定

- needs: lead
- blocking: true
- question: F1（无 estimate 的 auditor/reviewer task 可绕过只读 executor gate 并 completed）是否要求先修复+补测再复审？
- options: 返修复审（推荐）；或由 lead 以书面例外接受该限制（不建议）
- recommendation: 返修：在双席侧对所有 reviewer 候选 executor 校验 readOnly:true，并补无 estimate 的 writable reviewer 测试
- consequence: 未修前本包不能判 ACCEPTED_WITH_LIMITATION；C2 判据缺口仍存在

## 独立性记录

- 本审计为外部只读审计席：未参与 D 实现；未修改 D 或 main 任何源码/测试/旧证据/任务包；只写本 AUD 的 `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md` 与 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/**`。
- 审阅开始/结束 main HEAD=`cb6acd4a5d7f578b1b66e41b006539bb1487eb47` 未变，status 仅有本 AUD 未跟踪证据目录；D worktree 始终 HEAD=`7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`、tracked clean。未执行 commit/push/gate/merge/checkout/reset/stash；未改 worktree；临时 fixture 仅在系统 tmpdir。
- 未读凭据/秘密；未调用真实模型/网络/宿主；所有命令真实 exit 均直接捕获（未用管道吞码）。
