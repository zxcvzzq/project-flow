---
title: 交付记录 · PF-TOKEN-02-EVAL-HARNESS-01 B4 D2 离线评估 harness
doc_type: delivery_receipt
status: DONE
owner: builder-eval-harness-01
last_verified: 2026-12-23
verified_against: 80ab33f2c4f7c142d31e639448b520e5bc2b2d9e
---

# 交付记录 · PF-TOKEN-02-EVAL-HARNESS-01 B4 D2 离线评估 harness：上游计量代理与隔离矩阵执行器

## 一句话结果

在冻结基线 S=`79bcb30133536a299a9332dde4ab7dfa184533b2` 上新增完全离线、无默认授权值的 D2 评估 harness：loopback 逐请求 reserve/settle 的计量代理（`src/tools/eval-meter-proxy.ts`）+ 固定 8 clone/8 runtime/8 实际 prompt、逐臂隔离 HOME/DSH_HOME、run-evidence begin/seal/verify 的隔离矩阵执行器（`src/tools/eval-matrix.ts`），共享显式配置/算术/usage 解析/写一次记录核心（`src/core/eval-harness.ts`）；新增 37 个离线测试（要求 ≥24），定向 37/37、typecheck、docs:check、task validate、独占全量 `npm run check`（2355/2355）全部实际 exit 0；实现提交 I=`80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`，证据/回执为之后的本地提交。本 harness 仅是离线实现与假上游/假 executor 自测：真实 D2 模型调用没有执行，仍须 D2 预登记另签并遵守其预算/停止规则。

## 变更文件

- `src/core/eval-harness.ts`
- `src/tools/eval-meter-proxy.ts`
- `src/tools/eval-matrix.ts`
- `tests/eval-harness.test.ts`
- `tests/eval-meter-proxy.test.ts`
- `tests/eval-matrix.test.ts`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C1.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C2.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C3.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C4.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C5.md`
- `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C6.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过 | `src/core/eval-harness.ts:266` 严格显式 config（缺项/冲突/非 loopback/含凭证 URL 均 `CONFIG_INVALID` exit2，无默认 caps/rate/provider）；两 CLI `--help` 与 JSON 错误无栈 exit2；无新增依赖；只新增 allowed_paths 文件。`docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C1.md`；11 个 core 测试。 |
| C2 | 通过 | `src/tools/eval-meter-proxy.ts:440` reserve-before-forward、`:135` 只转发一次、`:528` 同 request id settle、`:901`(core) 写一次 0600 raw 记录、`src/core/eval-harness.ts:659` SSE/JSON usage 四读数+完成标记、`:555/564` 显式 rates 算术；缺 usage/非2xx/超时/截断按最坏 `perRequestCap` settle；总帽/单臂/per-request/请求数拒绝不转发；不双扣/不重试/不落凭证。14 个 proxy 测试。`C2.md`。 |
| C3 | 通过 | `src/tools/eval-matrix.ts:401` prepare（先 frozen 哈希，8 干净独立 clone、8 runtime、用已验收 flow dispatch/exec-contract/role-view 生成 8 实际 prompt 并记字节/sha/manifest）；`:504` run 前全量重验（任何漂移 exit2 且无 begin/ledger/spawn）；`:779` 每臂 fresh HOME/DSH_HOME/TMPDIR；prompt 原字节经 stdin，无追加/改写，无 grader/答案入 clone/prompt/env。12 个 matrix 测试。`C3.md`。 |
| C4 | 通过 | 每臂 begin（唯一 label、workspace=固定 clone、baseline 固定）→ executor → seal 恰一次 → 独立 `run-evidence verify`；raw 七角色（request/stdout/stderr/final/budget-before/budget-after/session-trace）+ capture.json；usage 完整时 verify exit0/verified/success，缺 usage 时如实 classification unknown/verify exit1 且不伪造；聚合含 prompt 字节/sha、token/cache 来源与 unknown、请求数、重复读 unknown、本地估计 U、duration、diff 留外部 grader、状态/错误与 `local-estimate-not-official-bill`；单臂 `budget_truncated` 只停该臂，总帽/401-403/402-429/证据完整性失败全局停，含失败与 not_run 全部入结果。`C4.md`。 |
| C5 | 通过 | 新增 `tests/eval-harness.test.ts` 11 + `tests/eval-meter-proxy.test.ts` 14 + `tests/eval-matrix.test.ts` 12 = 37 个离线 node:test/node:assert 测试；定向 exit 0 37/37（duration_ms 115790.972333）；typecheck exit 0；docs:check exit 0；独占全量 `npm run check` exit 0 2355/2355（duration_ms 284536.782417）；`C5.md` 记覆盖与真实红→绿。 |
| C6 | 通过 | 相对 S 仅 allowed_paths 内普通文件（6 源码/测试 + 6 证据 + 回执），无依赖/符号链接/越界；task validate exit 0；回执十节+派单预算齐全、frontmatter 六字段齐全、verified_against 为实现提交 I=`80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`；check-return exit 0 errors=0 warnings=0；本地提交 I + D，未 push/未 gate/未 merge main；明确真实 D2 仍须预登记另签。`C6.md`。 |

## 验证证据

先红→后绿（真实，完整命令与输出见 `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C5.md`）：

- `node_modules/.bin/tsc --noEmit` 首跑 → **exit 1**：`src/core/eval-harness.ts(761,29): error TS2339: Property 'requestId' does not exist on type 'LedgerEvent'.`、`(776,38)` 同错、`src/tools/eval-meter-proxy.ts(365,26): error TS6133: 'code' is declared but its value is never read.`、`(417,9): error TS6133: 'state' is declared but its value is never read.`；修正类型收窄/未用参数后同命令 → **exit 0**（无输出），最终 `npm run typecheck` exit 0。
- `node --test tests/eval-harness.test.ts`（增加显式 rate 校验前）→ **exit 1**：`tests 11 / pass 10 / fail 1`，`✖ reservation and charge estimates use only the explicit frozen rates and never default missing usage to zero` → `AssertionError [ERR_ASSERTION]: Missing expected exception.`（tests/eval-harness.test.ts:218）。core 增加 `assertRates` 后同一命令 → **exit 0**：`tests 11 / pass 11 / fail 0`；最终三文件合并运行 37/37。

最终命令与退出码（cwd=/Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-harness-01）：

- `node --test tests/eval-harness.test.ts tests/eval-meter-proxy.test.ts tests/eval-matrix.test.ts` → **exit 0**；tests 37 / pass 37 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 115790.972333（日志 `/tmp/pf-targeted-tests.out`）。
- `npm run typecheck` → **exit 0**（无输出）。
- `npm run docs:check` → **exit 0**：`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --json` → **exit 0**：`{"schemaVersion":1,"ok":true,...,"errors":[],"warnings":[]}`。
- `npm run check`（按 OP-008 独占单进程完整一次）→ **exit 0**；tests 2355 / pass 2355 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 284536.782417（日志 `/tmp/pf-full-check2.out`）。说明：先前一次被父工具 120s 窗口中断；随后一次（`/tmp/pf-full-check.out`）因本次会话遗留探针临时目录占满 `/var/folders` 临时卷出现 ENOSPC（exit 1，27 fail 含 52 处 ENOSPC，并非断言/基线问题）；只清理本次会话自建的 `/var/folders/.../T/pf-matrix-probe-*` 等探针/测试目录（约 5.2G，未触碰 `/private/tmp/pf-c6b4-*` 旧账本/其它文件），源码与测试零改动、确认无残留进程后独占重跑取得上述 exit 0；未改基线测试/脚本/源码，未弱化断言。
- `git diff --check 79bcb30133536a299a9332dde4ab7dfa184533b2` → **exit 0**；`git -c core.quotePath=false diff --name-status --no-renames 79bcb30133536a299a9332dde4ab7dfa184533b2` 仅 allowed_paths 内普通文件（实现提交 I 6 个文件 + 证据 6 个文件 + 回执）。
- `node src/cli.ts check-return --task docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --receipt docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md --repo . --base=79bcb30133536a299a9332dde4ab7dfa184533b2 --json` → **exit 0**：`ok:true`、`errors:[]`、`warnings:[]`（errors=0 warnings=0）。

## 未验证

无

## 自决记录

- 结构：核心纯逻辑/配置解析/usage 解析/账本与记录辅助放 `src/core/eval-harness.ts`，proxy 与矩阵各自可执行 CLI 放 `src/tools/`；prompt 生成直接调用已验收 `flow dispatch`、`exec-contract`、`role-view` CLI 并取其原始 stdout/view 字节，不复制其判定逻辑；预算用 `runBudgetInit/Reserve/Settle/replayLedger`，证据用 `beginRunEvidence/sealRunEvidence` + 独立 verify CLI。
- 最坏结算语义：完整 usage 才用 `input*inputMiss+cacheRead*cacheHit+cacheWrite*cacheWrite+output*output` 结算；缺任一必需读数/非2xx/超时/截断/断连一律 `incomplete` 交给已验收 budget-gate 按最坏 reservation（账本绝显式 `perRequestCap`）结算，绝不当 0；usage 还要求 message_stop/[DONE] 完成标记（按预登记 usage/complete 要求，比只看 usage 更严）；rate 全部显式校验，无硬编码 D2 常量。
- 证据语义：七角色全部写真实观察；`final` 取 executor stdout 原字节并标注 `stdout-observation`；`session-trace` 为 harness 调用观察并显式写 `nativeSessionTrace: missing/reason`，不伪造模型 trace。缺 usage 时已验收 run-evidence 分类为 unknown、verify exit 1（verification.status 仍 verified），harness 如实记录该状态（C4 写明），不伪造 usage 强行换 exit 0。
- 通过 run-evidence 写入 `tempWrites:[]/tempAllowlist:[]`（harness 只观察工作区 git scope；executor 临时文件在隔离 TMPDIR，不映射为仓库相对路径）；`toolPermissions` 使用 config 冻结的同一 permissions 列表全臂一致、仅声明观察；不声称 OS 强制。
- 每臂 CLI proxy 与共享账本：matrix 一次 init 新 ledger，逐臂启动绑定 arm 的 proxy（拒绝已有 active/exceeded/头不一致），臂内每请求 seq 从共享账本+已有 raw 记录推导避免重放；臂间串行，不并发、不重试、不改 caps/模型。
- 超时/非零退出/缺 usage 只算该臂结果并继续其它臂；单臂已结算额/请求数或单请求计算预占越线只在本地/该臂标 budget_truncated；只有全局总帽/认证/供应商额度/账本或证据完整性失败才全局停，并把未运行臂也写入结果。
- OP-008 全量：首次失败为本次会话遗留探针临时目录导致的 ENOSPC；只清本次自建临时目录后源码/测试零改动独占重跑取得 exit 0；未改基线测试或弱化断言。
- 最终整理：发现 `git diff --check` 报 `src/tools/eval-meter-proxy.ts` EOF 多一空行，删除该空行并 amend 实现提交为 I=`80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`；该改动仅 EOF 空行（无语义/行为变化），此前验证命令在等价源码上实测；随后 `git diff --check` exit 0。
- 示例/测试 config 的 approvalRef 是显式 fixture 值（`APPROVAL-MATRIX-FIXTURE`/`APPROVAL-PROXY-TEST`），只是测试输入，不构成任何真实调用授权；未写任何真实 D2 配置、prompt、lock 或旧账本。
- 范围外说明：真实 D2 多题调用（真实模型/真实 DSH 用户会话/官方账单/served-model 校验）按本包 Non-goals 未执行，不构成本包验收缺口；真实 D2 发起前仍须 D2 预登记（PF-TOKEN-02-EVAL-01）另签、显式冻结 lock/config 与 approvalRef，并遵守其预算/停止规则。本包不声称 OS 级沙箱强制（run-evidence 为 observation-only，工具权限仅声明），native session trace 缺失与重复 read unknown 已在 capture/session-trace 与结果中显式标记。

## 需要人工复核

- 请 lead/复核者确认：`C4` 中“缺 usage 的臂按已验收 run-evidence 得到 classification=unknown、verify exit1（verification.status=verified）”被如实记录且不算 run-evidence 完整性失败（因此不停整个矩阵，只标 `completed_metrics_unknown`），是否符合裁决口径；如要求缺 usage 也全局停请明确。
- 请确认 `final`（executor stdout 原字节）与 `session-trace`（harness 调用观察 + 显式 nativeSessionTrace missing）的取证定义可接受；真实 D2 若要 native DSH trace 需由外部 executor/适配器提供，不能由 harness 伪造。
- 真实 D2 的 executor 适配（DSH 隔离 profile 指向 loopback proxy 的配置/环境模板）不在本包执行范围；需由 D2 setup 在冻结 config 中显式给出 executor command/args/env 占位符与模型/工具配置哈希并另签预登记。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受本离线 harness 交付（实现提交 I=`80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`，证据/回执为之后本地提交 D）并进入独立复核/gate 流程？
- options: （A）接受并继续独立复核/gate；（B）要求补充验证或修改。
- recommendation: A：C1–C6 已留证，37 个新增离线测试、定向 37/37、typecheck、docs:check、task validate、独占全量 2355/2355 全部 exit 0，范围仅 allowed_paths，且未执行任何真实 D2 调用。
- consequence: 接受后无需改代码；若独立复核发现问题仍可退回修复。真实 D2 调用仍需 D2 预登记另行签发，与本包验收互不替代。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 240 |
| Extension minutes | 120 |
| Source | package |
| Confidence | medium |
| Basis | 两个新 CLI（loopback 计量代理、隔离矩阵执行器）共享 core、假上游 HTTP/假 executor 测试共 37 例（要求 ≥24），并跑 typecheck/docs:check/独占全量；无真实调用。 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | true（已满足：实现提交 I=`80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`；证据/回执为后续本地提交 D） |
| checkReturn | true（本次回执上实测 exit 0：ok:true, errors=0 warnings=0） |
| delivery.base | HEAD（S=`79bcb30133536a299a9332dde4ab7dfa184533b2`） |

## 经验系统交付检查

- 三源检索（任务书 `## Experience` 记录）：operator 命中 OP-006/008/009/010 等，project 命中 L-001/L-002，kit.states=unavailable（通用经验目录不存在、未检索，不写成“无匹配”）。
- adopted OP-008（全量独占）：`npm run check` 只保留一个完整进程、不并发；清掉自建探针临时目录后独占重跑 exit 0（2355/2355）。
- adopted OP-009（manifest 后自验/顺序）：证据生命周期复用已验收 begin→seal→verify 顺序，raw 记录/ capture 文件先写一次再 seal、seal 后独立从磁盘 verify；测试用 claim mtime ≤ executor marker ≤ manifest mtime 与七角色存在固定顺序。
- adopted OP-010（输入/运行期错误区分）：config/IO/漂移/参数失败用 `EvalHarnessError` → CLI exit 2 且 JSON 无栈；运行期 reserve/settle 拒绝保留 budget gate 稳定 code 并写入 raw 记录/臂结果/全局停状态，不误报为参数错误。
- adopted 复用原则（对应 L-001/L-002 的拒绝理由）：预算算术/结算/重放严格调用已验收 `src/core/budget-gate.ts`，分类/verify 严格调用已验收 `src/commands/run-evidence.ts` 与 `src/tools/run-evidence.ts`，prompt 严格用已验收 dispatch/exec-contract/role-view，不复制或改写其判定语义。
- not adopted OP-002：不新增依赖 stderr 的非机器 warning 接口；错误统一 JSON/exit2。
- not adopted OP-003：不安装 git hook（不在本包边界）。
- not adopted OP-005：文档检查器/配置经验不属本 harness。
- not adopted OP-006：doc_impact 由任务/回执机制（本包仅 note）管理，不新增文档机制。
- not adopted OP-007：dev-server HMR 与本包无关。
- not adopted L-001：不新建共享判定层，直接复用已验收模块。
- not adopted L-002：unknown 分类直接复用 run-evidence 已验收分类器，不另建。
- new：无新增（allowed_paths 不含 GEN 路径，未写任何 GEN/经验账本文件；ENOSPC 事故处理记入自决/验证证据，供 lead 决定是否入库）。

## 本次发现

无新增
