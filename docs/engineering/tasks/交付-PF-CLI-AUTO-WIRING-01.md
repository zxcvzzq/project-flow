---
title: 交付记录 · PF-CLI-AUTO-WIRING-01 Wave 2 统一接入 5 项 CLI 自动化入口与端到端回归
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-cli-auto-wiring-01
last_verified: 2026-12-24
verified_against: 376e85834cf0da4eb1a829e046251ff7a00a5b35
---

# 交付记录 · PF-CLI-AUTO-WIRING-01

## 一句话结果

在唯一写集 `src/cli.ts` 按 CLI-CONTRACT §2 接入 delivery / task preflight / evidence manifest / contract / receipt 五个入口及 help/USAGE，并新增 31 个真实子进程端到端回归测试；相对 S_W2 的定向 277/277、全量 2659/2659 与静态校验均 exit 0，状态 READY_FOR_REVIEW，待 lead 复核。

## 变更文件

- `src/cli.ts`
- `tests/cli-automation-wiring.test.ts`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C1-cli-registration.md`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C2-e2e-cli-chains.md`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C3-compat-and-static.md`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C3-docs-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C3-typecheck.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C4-full-check-post-ps.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C4-full-check-pre-ps.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C4-full-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C4-red-before-wiring.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C4-targeted-batch.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C4-wiring-attempt1-failed.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C4-wiring-attempt2-failed.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C4-wiring-attempt3.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C5-mechanical-self-checks-attempt1-failed.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C5-mechanical-self-checks.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C5-scope-gates-attempt1-failed.log`
- `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/logs/C5-scope-gates.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过（待 lead 复核） | `src/cli.ts:159-163` 仅导入五个 Wave 1 模块的冻结合同导出；路由 delivery(3752)、task preflight(3704)、evidence manifest(3167)、contract(3754)、receipt(3756)；help delivery/contract/receipt 分支 3727/3731/3735；`EVIDENCE_USAGE`/`TASK_USAGE` 原位追加(291/307)；顶层 USAGE 新用法 355-362 与 Notes 575-587；isParseArgsError usage 映射 3851-3855。未改 Wave 1 源或旧命令分支。 |
| C2 | 通过（待 lead 复核） | `tests/cli-automation-wiring.test.ts` 31 tests 全绿（exit 0）：help 可发现；链 A contract→check→role-view→dispatch（prompt 字节等于 view）；链 B preflight(冻结脚本 passed)→receipt skeleton(占位)→填实提交→receipt check→delivery check(四步 passed)；manifest 两次同字节/verify 0 及篡改删增 exit 1；五命令 exit 1/2 负例无 stack 且 --json stderr 空；L-001 与单跑命令/tool 一致。 |
| C3 | 通过（待 lead 复核） | `npm run typecheck` exit 0（0.81s），`npm run docs:check` exit 0（0.15s）；定向 11 文件 277/277 exit 0；全量 2659/2659 exit 0；新增测试用接线前基线哈希校验 brief/dispatch 输出与 stderr，version/task new/validate/evidence add/list/verify/check-return 回归全过；既有守卫测试无失败。 |
| C4 | 通过（待 lead 复核） | 先红 `node --test tests/cli-automation-wiring.test.ts` exit 1（31 tests / 5 pass / 26 fail / duration_ms 8606.461125）；接线后同命令 exit 0（31/31 / 18902.86875）。定向 277/277（37690.133375）。独占 `npm run check` exit 0（2659/2659 / 0 fail / duration_ms 346820.306292）；运行前后 ps 无并发 test/check 进程。失败尝试日志保留。 |
| C5 | 通过（待 lead 复核） | 相对 S_W2 仅 allowed_paths（src/cli.ts、新测试、本包 evidence/** 与回执）；`git diff --check` exit 0；delivery check（新命令狗食）与 task validate、receipt check、check-return --base=S_W2 均 exit 0；唯一本地提交 D（parent=S_W2）后 worktree clean；未 push、未 gate、未 merge、未称 ACCEPTED。 |

## 验证证据

- **先红**（写测试后、改 `src/cli.ts` 前）：`node --test tests/cli-automation-wiring.test.ts` → **exit 1**，tests 31 / pass 5 / fail 26 / cancelled 0 / skipped 0 / todo 0 / duration_ms 8606.461125；日志 `logs/C4-red-before-wiring.log`。
- **后绿**（接线后同一命令）：→ **exit 0**，tests 31 / pass 31 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 18902.86875；日志 `logs/C4-wiring-attempt3.log`。此前两次接线后失败（attempt1 5 fail、attempt2 2 fail）真实日志均保留。
- 定向整批 11 个测试文件 → **exit 0**，tests 277 / pass 277 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 37690.133375；日志 `logs/C4-targeted-batch.log`。
- `npm run typecheck` → **exit 0**（real 0.81s）；`npm run docs:check` → **exit 0**（real 0.15s）；日志 `logs/C3-typecheck.log`、`logs/C3-docs-check.log`。
- **独占全量** `npm run check`（cwd=该 worktree）→ **exit 0**，tests 2659 / pass 2659 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 346820.306292，real 347.82s；运行前 2026-12-23T17:07:56Z、运行后 17:13:46Z 的 ps 采样无 `node --test|npm run check|npm test` 并发进程；日志 `logs/C4-full-check.log`、`logs/C4-full-check-pre-ps.log`、`logs/C4-full-check-post-ps.log`。
- 机械自检（本回执定稿后、提交前，全用本任务新上线的 delivery check 狗食）：`flow delivery check --task=... --receipt=... --base=S_W2 --json`、`flow task validate ... --json`、`flow task preflight ... --json`、`flow receipt check ... --json`（另跑 `node src/tools/receipt-helper.ts check ...` 对账）、`flow check-return ... --base=S_W2 --json` 全部 **exit 0**；`git diff --cached --check S_W2` exit 0；完整输出见 `logs/C5-mechanical-self-checks.log` 与 `logs/C5-scope-gates.log`。C5 首轮自检曾因日志尾随空白令 gitDiffCheck failed（exit 1）并留 CR-12 自声明 warning，失败日志保留为 `logs/C5-*-attempt1-failed.log`；仅剥离日志尾随空白并将回执自身从 `变更文件` 移除（check-return 的 CR-12 实际变更按约定排除回执自身）后重跑全绿（warnings 0）。
- 范围核对：`git -c core.quotePath=false diff --cached --name-status --no-renames S_W2` 共 22 个文件（含本回执自身），全部在 allowed_paths 四类路径内；回执「变更文件」列 21 项（不含回执自身，按 CR-12 约定），无新依赖/符号链接/二进制；详见 C5 evidence。

## 未验证

- 独立复核、gate、合并与 Wave 3 整批独立审计未由本 builder 执行；只到 READY_FOR_REVIEW，不自称 ACCEPTED。
- 全量 `npm run check` 跑在提交前最终内容快照（S_W2 + 本任务全部改动）上，未在提交后再跑 post-commit 全量，也没有 post-commit 绿证声明。
- 未运行 `npm run build`/打包；C3 要求的静态校验为 `npm run typecheck` 与 `npm run docs:check`，二者均 exit 0。
- 未覆盖 Windows 或非 macOS 平台；只在 macOS Node v24.14.1 离线实跑。真实模型/网络路径按合同不在本包范围，未实测。

## 自决记录

- 决定：在 `isParseArgsError`  catch 内、原有 usage 三元表达式之前用 5 条 `fail(...)` 守卫映射新命令 usage ｜原因：最小化对既有嵌套三元分支的改动 ｜影响：新命令 parse-args 错误得到对应 usage，旧分支原样保留。
- 决定：顶层 `USAGE` 只新增 8 行用法与 5 段 Notes，不动既有文本；`TASK_USAGE`/`EVIDENCE_USAGE` 以追加方式接入 ｜原因：OP-002 保护既有 USAGE 正则消费者 ｜影响：help 文案变长，既有断言仍通过。
- 决定：链 B 夹具用无 authoring 的 legacy 任务包（preflight 的 authoring 记 skipped），同时带 frozen_inputs 校验 ｜原因：独立覆盖 skeleton/receipt/delivery 链，authoring 联合摘要链由链 A 的真实任务书夹具覆盖 ｜影响：两条链各自独立、离线、确定性。
- 决定：不向回执加入 `## 派单预算`（output_schema 固定十节，加入会报 SECTION_UNEXPECTED；预算已在任务书呈现） ｜影响：回执保持严格十节。
- 决定：接线后两次失败的测试尝试（夹具问题）与首红日志全部保留在 evidence，不删改日志 ｜原因：如实保留失败/修复历史 ｜影响：evidence 文件数增加，审计可复现每步。
- 决定：C5 首轮自检失败日志保留为 `*-attempt1-failed.log`；对失败日志仅去除行尾空白以满足 `git diff --check`，不动失败结论/计数；回执 `## 变更文件` 不列回执自身（check-return CR-12 的实际变更口径排除回执） ｜原因：满足 C5 的 diff-check exit 0 与无 warning 自检 ｜影响：日志字节略变但退出码/计数内容原样，证据仍可追溯。
- 决定：未在提交后重跑全量 ｜原因：C4 只要求提交前独占全量；如 lead 需要 post-commit 验证可按约定另存忽略目录 ｜影响：验证声明限定为提交前快照。

## 需要人工复核

- 请 lead 复核 `src/cli.ts` 的接线改动是否仅包含冻结合同五入口/help/USAGE/错误映射，以及新测试 31 例是否覆盖 C2 六类要求（尤其 L-001 跨入口一致性）。
- 请 lead 按流程决定是否需要在 D 固化后追加 post-commit 全量/独立审计；builder 未执行 gate、push 或合并。

## 需要决定

无

## 经验系统交付检查

- 采纳：项目台账 L-001（真实子进程对账 delivery/contract/receipt 与原命令及 src/tools 的输出/字节/findings 一致）；operator OP-002（旧 USAGE/brief/dispatch 输出与 stderr 的接线前基线哈希回归）；operator OP-008（全量前 ps 采样确认 0 并发、单进程独占运行并留前后日志）。
- 未采纳：OP-003（本任务不操作 git hooks）、OP-009（无目录封存清单需求）、OP-012（不涉及预算 reserve/begin）。
- 检索状态：operator.state=ok（entries=12），project 命中 L-001，kit 不可用（06-通用经验 目录不存在，不称无匹配）。
- 新增：无新增。

## 本次发现

无新增
