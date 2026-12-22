---
title: "B4 D2 离线评估 harness：上游计量代理与隔离矩阵执行器"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder-eval-harness-01
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: b2a25d567ec485b719eb5f4426d7b8f4795c12d2
authoring:
  seat: Astra
  output_ref: astra-01/PF-TOKEN-02-EVAL-HARNESS-01/v1
  content_sha256: e1bad45bc2d4c64cba547c96097c5484d0d3174e5fae2ae3825ff7149de4bd7c
---

# PF-TOKEN-02-EVAL-HARNESS-01 · B4 D2 离线评估 harness：上游计量代理与隔离矩阵执行器

> 状态：Astra 起草的前置正式任务包草案；**未审签、未派工、未落 tracked**。本包必须离线完成（假上游/假 executor），不得发起真实模型/网络调用。它是 PF-TOKEN-02-EVAL-01 的真实调用前置。

## 1. 定位、基线与已核事实

- 作者观察 H：`b2a25d567ec485b719eb5f4426d7b8f4795c12d2`（tree `a83656aba98232b438eb17b6d41430a1e27f6c7d`，main）。真实施工基线由 lead setup 冻结 `PF_SETUP_OID`；H 不是 S。
- 依据 agy/lead 复核修订：D2 不能直接使用当前 flow run 同时完成双提示注入、逐请求预算与证据；必须另立本离线 harness。已验收 `PF-BUDGET-GATE-01`、`PF-RUN-EVIDENCE-01`、`PF-EXEC-BRIEF-01`、`PF-TOKEN-02`、`PF-RECEIPT-HELPER-01`、`PF-RUN-CONTINUE-01` 只读复用。
- 上游计量语义、D2 四题/grader、冻结 lock、预算决定在 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/`（预登记、eval-tasks、graders、lock）与 `docs/engineering/plans/next-phase-20261222/`（PLAN/HANDOFF/PROPOSAL/LEAD-DECISION）。四题与判分器由 Astra 起草、lead 审签，不是本 harness builder 编写；harness 只读消费 manifest。

## 2. 要实现什么

- 两个独立可执行 CLI：`src/tools/eval-meter-proxy.ts`（仅 loopback）和 `src/tools/eval-matrix.ts`（prepare/run 等）；共享纯逻辑可在 `src/core/eval-harness.ts`。无新增依赖、无内置默认额度/模型端点。
- 计量代理：逐请求解析 bodyBytes/max_tokens→用已验收 `PF-BUDGET-GATE-01` 对新 ledger 做 reserve→转发→解析 SSE usage/cache→按冻结率计算本地估计→立即 settle；缺 usage/非2xx/超时按最坏 reservation；不重试、不双扣、不泄凭证。
- 矩阵执行器：prepare 生成/验证 4题×2臂的固定绝对路径 clean clone、每臂 runtime（绝对 workdir、固定 dispatchId、baseline、approvalRef=LEAD-P3-BUDGET-2026-12-23）和 8 份实际 prompt 并写 SHA-256；run 前验证全部哈希，逐臂隔离 HOME/DSH_HOME/session，经 stdin 发送原始 prompt，begin→executor→seal→verify，输出实际 bytes/token/cache/请求/时间/状态（缺失 unknown）。只允许假 executor 测试，不发真实调用。
- 预算/停止：D2 per-request cap 80,000,000u；单臂已结算 cap 40,000,000u、≤32 请求；单题两臂 80,000,000u；全局 360,444,000u、≤256 请求。单臂触帽只记该臂 `budget_truncated` 并停止该臂，其他臂继续；总帽不足/认证/额度/证据不变量失败才全局停。公式与依据见 wave-07 预登记 §6。

## 3. 明确不做（non-goals）

- 不实际调用真实模型/网络/凭据/DSH 用户会话；只做离线假上游与假 executor 测试。不消耗或修改任何预算账本。
- 不改 src/cli.ts / src/commands/run.ts 或其它产品 runner；不改已验收 budget-gate/run-evidence/role-view/exec-contract 语义；不改 wave-07 预登记或 wave-08 评估题/判分器。
- 不写四道评估题或 grader；不把答案/预期 diff 放进 clone/prompt；不做判分结论/正式验收。
- 不把 harness 自测当 D2 的真实多题对照；不声称任何真实模型/账单/served-model/外部宿主已被验证。

## 4. 红线（red lines）

- 写集仅 allowed_paths；task/book/预登记/题集/grader 和其它文件只读，不改预算/证据/经验/评审/配置。
- 无显式 config/冻结 hash 不启动；不默认 caps、不默认真实 provider、不把 rate 常量写成新的授权；任何 caps 由调用方显式传入。
- 所有真实/测试网络只允许 loopback 假上游；本任务不得访问任何真实外网端点或生成真实调用。
- 缺 usage 按最坏 reservation，失败不重试；单臂 budget_truncated 只记该臂，总帽/认证/额度/证据不变量失败才全局停。
- 不改旧 /private/tmp 账本或 artifacts；不 push/gate/merge；不伪造测试数、evidence、回执或哈希。

## 5. 必须读取的来源（`required_reading`）

1. `AGENTS.md` — 角色、路径、交付、经验与硬规则
2. `skills/project-flow-builder/SKILL.md` — builder 离线实现与交付流程
3. `docs/engineering/plans/next-phase-20261222/PROPOSAL.md` — §D B4、§E 运行/证据/预算工具
4. `docs/engineering/plans/next-phase-20261222/PLAN.md` — §3.3 D2、§7 预算与边界
5. `docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-2026-12-23.md` — 预算授权与 approvalRef
6. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md` — D2 修订预算/caps/停止语义与 pre-freeze 要求
7. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/MANIFEST.json` — 四题/隐藏 grader 清单；题面和 grader 由 lead 审签，harness 只消费
8. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs` — 外部判分器（仅在 clone 外执行；不得复制进 clone/prompt）
9. `src/core/budget-gate.ts` — init/reserve/settle/replayLedger 与额度单位语义（只读）
10. `src/tools/budget-gate.ts` — 预算 gate CLI 用法（只读）
11. `src/core/run-evidence.ts` — 证据包/verify 语义（只读）
12. `src/tools/run-evidence.ts` — begin/seal/verify CLI（只读）
13. `src/commands/run-evidence.ts` — B2 begin/seal I/O 服务接口（只读）
14. `src/core/exec-contract.ts` — 执行合同/ runtime 形状（absolute workdir、dispatchId、budget.approvalRef）
15. `src/tools/exec-contract.ts` — compile/check CLI
16. `src/core/role-view.ts` — 无损 role view 语义
17. `src/tools/role-view.ts` — compile/check CLI
18. `src/commands/dispatch.ts` — 完整 dispatch prompt 的构造与 readRoleSkill
19. `src/core/run-continue.ts` — 只读判定/unknown（若 harness 记录分类）
20. `models.json` — dsh-deepseek/DSH 绑定，仅参考；不得写回
21. `/private/tmp/pf-c6b4-final-eval.NN0th1/bin/dsh-tool-deepseek-flash.mjs` — 旧 DSH 包装/loopback 代理参考，不直接复制的临时实现
22. `/private/tmp/pf-c6b4-formal.HFv6sf` — R1–R4 只读预算/请求规模历史，不能改写

## 6. 写入边界与交付

- allowed_paths 仅：`src/core/eval-harness.ts`、`src/tools/eval-meter-proxy.ts`、`src/tools/eval-matrix.ts`、`tests/eval-harness.test.ts`、`tests/eval-meter-proxy.test.ts`、`tests/eval-matrix.test.ts`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/**`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md`。其它全部只读（尤其不许改 D2 预登记/题集/grader 或产品 runner）。
- 回执按 `output_schema` 十节填写；必须逐条回答 C1–C6。无内容写“无/无新增”。
- 只交离线测试证据；真实调用仍由 D2 预登记与 lead 签发另批，本包不消耗额度。

## 7. 判据 C1–C6（原文，与 task JSON 一致）

- **C1** 独立离线 harness 与边界。只新增本包 allowed_paths 内的 eval harness 代码/测试/证据/回执；不改 src/cli.ts、src/commands/**、src/core/budget-gate.ts、src/core/run-evidence.ts、src/commands/run-evidence.ts、既有工具/测试/配置/文档。入口为 `node src/tools/eval-meter-proxy.ts` 与 `node src/tools/eval-matrix.ts`（可用子命令）的独立可执行 CLI，需有 help/usage、JSON 错误无堆栈、参数/IO 错误 exit2；不新增依赖（只用 Node 内置和本仓已验收模块）。任何 caps、上游 URL/allowlist、模型、approvalRef、rate、路径等必须来自显式 config/frozen manifest，不得内置默认额度或默认真实 provider；缺项/冲突必须 exit2/在副作用前拒绝。本包只做离线实现/假上游/假 executor 测试，绝不发真实模型或外网请求。
- **C2** 上游计量代理（逐请求 reserve/settle）。实现只 loopback 的代理：对每个匹配的 POST 读取完整 bodyBytes/max_tokens，转发前必须用已验收 PF-BUDGET-GATE-01 对新 ledger（显式 totalCap/perRequestCap/unit/approvalRef）成功 reserve；拒绝/额度不足绝不转发。仅成功 reserve 后转发配置的 upstream；响应后解析 SSE usage（input/output/cache_read/cache_creation；缺任一必需读数/非2xx/超时/断连按最坏 reservation settle），按冻结保守率（D2 当前为 inputMiss 300、cacheHit 6、cacheWrite 300、output 1200 u/token）计算 chargeEstimateU，并立即用同一 request id settle。不得双扣/重放、active 未清继续、默认 retry/充值；缺失 usage 不得当 0。为每个请求留不可覆盖的原始计量记录（id、arm、status、bodyBytes/maxTokens、reservation、settle、usage 来源、timings），凭证绝不写回显/文件。
- **C3** 矩阵执行器（固定 clone/提示/隔离/注入）。实现 prepare/run 语义：prepare 从不可变冻结输入创建或验证 4 题×2 臂共 8 个固定绝对路径 clean clone、各臂 runtime（绝对 workdir、固定 dispatchId、baseline、非空 approvalRef）并用已验收 flow dispatch、exec-contract、role-view 生成全部 8 份实际 prompt，写每份字节/SHA-256；run 首调用前重验全部文件/提示/模型工具配置哈希，任何漂移拒绝启动。每臂一个全新隔离 HOME/DSH_HOME/session，同一 cwd 只读沙箱/工具权限配置；把对应 prompt 原字节经 stdin 交给显式冻结的 executor 命令，不得追加/删改提示或提示内容，不复制答案/grader/预期 diff 到 clone、prompt 或 env。必须接受假的本地 executor 做全离线测试，真实 DSH 只作为显式可配置的外部命令（本包不执行）。
- **C4** 证据、计量输出与停止语义。每次真实 invocation 前用已验收 run-evidence service/CLI begin 唯一 label（workspace=该臂固定 clone，baseline 固定）；结束后 seal 恰一次并独立 `src/tools/run-evidence.ts verify --pack=... --json` exit0/verified，保存实际原始 prompt、stdout/stderr、final、预算前后、trace 与 usage 原始记录；缺角色显式 missing/reason，不伪造。聚合输出每臂 actual prompt bytes/SHA、token/cache（来源与 unknown）、上游请求数、重复 read（可从 trace 时）、本地估计 U、duration、diff? 由外部 grader 填、状态/错误；本地估计不得写官方账单。单臂金额 cap=40,000,000u 以已结算口径累计（不含当前预占；当前预占由总数/预算 gate 计）；单臂 32 请求或达到/越过该线只记该臂 `budget_truncated` 并不再发该臂请求，其他臂可继续；单请求预占 >80,000,000u 也只该臂 budget_truncated；全局总帽不足、认证/供应商额度失败、run-evidence 完整性失败才停整个矩阵。所有结果含失败，无自动 retry/补跑/换模型/改 caps。
- **C5** 离线测试充分性。新增 node:test + node:assert/strict 测试（tests/eval-harness.test.ts、tests/eval-meter-proxy.test.ts、tests/eval-matrix.test.ts；合计至少 24 个）。假上游 HTTP server 覆盖：成功 SSE usage/cache 计量、完整 reserve-before-forward、缺 usage/非2xx/超时按最坏 settle、总帽/per-request/单臂额/请求数拒绝且不转发、重复 request 不双扣、不自动 retry；假本地 executor 覆盖：8 项准备和 prompt 哈希、任何预调用漂移拒绝且无 begin/spawn、prompt stdin 原字节、隔离 HOME/DSH_HOME、begin→executor→seal→verify 顺序、seal 失败、单臂 budget_truncated 只停该臂、全局 cap/auth/evidence failure 整体停、metrics unknown 与输出。不得真实网络/模型/凭据/旧账参与测试。`node --test tests/eval-harness.test.ts tests/eval-meter-proxy.test.ts tests/eval-matrix.test.ts`、`npm run typecheck`、`npm run docs:check`、`npm run check`（独占 OP-008）均 exit0 并记实际数字。
- **C6** 范围与交付。以 PF_SETUP_OID 为 base，实际 diff 只含 allowed_paths 内普通文件且无依赖/符号链接/越界；task validate exit0；十节 delivery receipt 与 evidence C1–C6 齐全；check-return 用自己的回执和 base exit0（json errors0 warnings0）；本地提交 D（requireCommit true）后不 push/不 gate/不 merge。不得把本 harness 说成 D2 已执行、不得改 D2 题集/判分器/预登记或其它任务/证据/测试/配置。/private/tmp 只读，不改旧账本；所有验证为离线。交付说明须写清真实 D2 调用仍须 D2 预登记另签并遵守其预算/停止规则。

## 8. 自检

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --json`
- `node --test tests/eval-harness.test.ts tests/eval-meter-proxy.test.ts tests/eval-matrix.test.ts`
- `npm run typecheck && npm run docs:check && npm run check`
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md --base="${PF_SETUP_OID:?}" --json`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git diff --check "${PF_SETUP_OID:?}" && git status --short`

## 9. 审签前请 lead 注意

- 本 harness 是 D2 的必需离线前置；未验收前不派 D2 真实调用。
- 四道评估题和 grader 在 wave-08 同目录草案，需 lead 单独审签；harness builder 不得自行改题/答案。
- 不把本包当真实调用预算消耗；预算是 D2 的 approvalRef=LEAD-P3-BUDGET-2026-12-23，总帽360,444,000u。
