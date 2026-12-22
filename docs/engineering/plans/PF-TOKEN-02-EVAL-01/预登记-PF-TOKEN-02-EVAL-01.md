# 预登记 · PF-TOKEN-02-EVAL-01 — B4 真实工具多题对照（v2 修订）

**状态：Astra 预登记草案，供 lead 审签，不可直接启动真实调用。** 尚未生成冻结最终版；经 lead 审阅、签收 4 题/grader、冻结下方输入并另行 setup 后，本文件才是实验登记。v2 根据 lead/agy 的只读复核修订预算、E2/C4 readiness 注释与冻结漏洞（详见另一份 e3e4-readiness.md）。

日期：2026-12-23（Asia/Shanghai）
起草：Astra；预期执行角色：ops；审阅/批准：lead；负责人预算：旧池剩余 360,444,000u。
预算授权：`docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-2026-12-23.md` 记录用户 2026-12-23 “1、你调配就行”的授权；**approvalRef = LEAD-P3-BUDGET-2026-12-23**，总帽 360,444,000u，超限需再问用户，不新增资金。

## 1. 目标与边界

- 这是 `PLAN.md` §3.3 D2 / `PROPOSAL.md` §D 的 B4 真实工具多题对照，检验已验收的“执行合同 → builder 角色视图”（`PF-EXEC-BRIEF-01` + `PF-TOKEN-02`）能否在真实带工具任务中作为常规完整派工提示的替代输入。
- **不**把旧 `/private/tmp/pf-c6b4-final-eval.NN0th1` 的单题手工样本算作本轮数据；旧记录只用于预算数量级和失败模式参考。**不**把本试验说成 C6、C3、E1、E3/E4 或完整 E1 的验收。
- 本试验只回答“在同一组新任务、同基线、同模型、同工具、同预算口径下，两个提示/格式版本的结果有何观察差异”。样本小，描述性比较，不做显著性外推，不预判省钱/提速。

## 2. 设计概览

- 题型 **4 道**、全部为**新**的真实仓库任务（T1–T4，见 `wave-08/eval-tasks` 与 `graders`，由 Astra 起草并须 lead 审签）。每题至少 2 个受跟踪路径的真实代码/测试修改，并至少有 1 个可执行验证；覆盖纯解析、core+CLI、边界统计和现有 CLI 集成，至少一题要求“改动 → 运行检查 → 按失败复核/修复”。不得复用旧 B4/C6 的 `b4-*` 手工样本。
- 每个任务仅两个臂：`FULL_DISPATCH`（对照）和 `ROLE_VIEW`（处理）。每题两臂共享同一个冻结任务包、任务书、基线 commit、模型、工具集、超时和预算口径。
- 每臂一次独立 invocation；一题两臂共 2 次、4 题共 **8 次计划 invocation**。不自动重试，不给成功臂多补一次，也不拿失败样本换样本。
- 所有新任务、grader 与实际提示必须在首次调用前冻结，详见 §4。

## 3. 两个提示/格式臂（唯一自变量）

| 臂 | 输入正文（仅此不同） | 如何生成 |
|---|---|---|
| `FULL_DISPATCH`（对照） | 现有完整派工提示 | 在冻结 task/book 的固定 clone 上，用当前 `node src/cli.ts dispatch --task=<task.json>` 的完整 stdout；包含完整 task book 与 builder playbook；不手工压缩或改写。 |
| `ROLE_VIEW`（处理） | 已验收执行合同的 builder 角色视图 | 对同一 task/book 与本次 clone 的 frozen runtime 运行 `node src/tools/exec-contract.ts compile --task=... --book=... --runtime=... --out=... --json`，成功后对合同运行 `node src/tools/role-view.ts compile --contract=... --role=builder --out=... --json`；发给 executor 的是该 view 的原始 UTF-8 字节（roleGuidance 一并保留），不人工裁字。 |

- 对两臂使用**同一种传输**（stdin/同一 executor 进程参数）与同一 neutral harness 包装（只传 cwd、输入文件、允许工具/沙箱、超时、退出协议；不得加入任务提示或提示臂标签）。实际总输入字节、SHA-256 与是否含 envelope 必须分别记录。
- `ROLE_VIEW` 是“无损角色视图”，**不保证更短**；仅报告其原字节/哈希及相对 FULL 的字节差。不得将未测的 token 变化写成已知节省。
- `FULL_DISPATCH` 中的 task book 与 `ROLE_VIEW` 依赖的 contract 都来自同一份冻结 task/book；不因臂不同而改题目、基线、验收判据或可用工具。

## 4. 任务集与冻结要求（必须在任何真实调用之前完成）

1. 四题由 Astra 起草：`wave-08/eval-tasks/PF-TOKEN-02-EVAL-01-T1..T4`；grader 只有 `wave-08/graders/grade-eval-tasks.mjs` 一份（按 task id 运行，内含隐藏断言；不得进 clone/prompt）。四题和 grader 均须 lead 审签。题面要求已写在其任务书/判据中，harness builder 不得改题/改 grader。
2. 每题的任务 manifest 记录：taskId、命题、允许路径、冻结 baseline OID、预期改动文件集合、行为/测试判据和判分器命令。判分器必须可离线重跑；错误、漏改、越界、缺回执都可判。不能只看模型自报或文字相似度。
3. 四题必须真实改文件：T1 CSV 单行解析器、T2 JSONL 汇总 core+只读 CLI、T3 统一 diff 统计、T4 `flow task ids` 子命令；每题至少 2 个受跟踪路径需改（源码/测试）、至少 1 个验证命令，覆盖不同难度并包含按失败反馈复核。
4. **提前离线建好固定路径 clone**：lead 在首次调用前确定 `EVAL_ROOT`（绝对路径）与 `EVAL_SOURCE_BASE`（四题共用的冻结 source commit；不得包含 grader/答案）。为 4 题×2 臂各建一个固定绝对路径的 clean clone，如 `<EVAL_ROOT>/clones/<taskId>/FULL_DISPATCH` 与 `.../ROLE_VIEW`，记录其 realpath、HEAD、clean 状态。8 个 clone 不得在真实调用期间重建、改写或共享。
5. **首次调用前生成全部 8 份实际提示并算哈希**：用各自的固定 clone 生成 runtime JSON（含绝对 `workdir`、固定 `dispatchId` 如 `pf-token-02-eval-01-T1-FULL`、`baseline`、`budget.approvalRef=LEAD-P3-BUDGET-2026-12-23`、approvedMinutes/extension 等），按臂逐份生成 prompt 并写入 `docs/engineering/tasks/PF-TOKEN-02-EVAL-01.frozen/prompts/<taskId>-<arm>.txt` 或 setup 冻结的等效只读路径，逐份记 byteLength+SHA-256（若 runtime 中的绝对路径/dispatchId/approvalRef 变化，必须重生成、重 hash，不能用运行前可变内容）。
6. **冻结 lock 在 ops 不可写路径**：`docs/engineering/plans/PF-TOKEN-02-EVAL-01/PF-TOKEN-02-EVAL-01.lock.json`（setup 提交，D2 allowed_paths 不含且放入 forbidden）必须记录：预登记/题包/书/grader 哈希、EVAL_SOURCE_BASE、8 个 clone 绝对路径与 HEAD、8 份 runtime 与 prompt 的绝对路径/字节/hash、模型/工具版本与权限、全部 caps 与 approvalRef、activation record；lock 由 lead 签发，D2 的 activation 记录必须引用 lock 的 SHA-256。若没有这个 setup lock，首调用不发生。
7. **答案隔离**：预期 diff/判分断言（grader 及其任何 raw/expected 文件）只在模型不可读的控制目录（如 evaluator_host_root，加载时明确不在任一 clone、prompt、env，也不经任何任务路径）。clone 只有源码与 task allowed_paths 可写范围，没有 grader、答案文件、预期 patch 或 lock/答案副本；harness 只在 invocation 完成后由 host 调 grader。若 OS 无法强制，报告须明确 “答案隔离未强制/仅流程隔离”，不得当作安全证明。
8. 固定顺序：T1、T2 先 F 后 V；T3、T4 先 V 后 F（具体以 lock 为准）。每次调用前确认前一调用已结算、封存、无活动 reservation；所有运行串行，不并发。

## 5. 真实执行与隔离

- 模型固定为当前仓库 `models.json` 的 `dsh-deepseek` 所指向同一 DSH / `deepseek-v4-flash` 版本；用专用 `models-eval.json` 冻结（只保留这一候选，禁止 fallback 到其它 profile/model）并记录其哈希。若实际不可用/版本变化，停报 lead，不换模型凑数。
- 同一 DSH 二进制、启动方式、工具白名单（读/写/执行验证命令）、沙箱边界、超时（建议与模型配置同值，另写进 lock）、工作目录布局。工具/权限/超时不得按臂变化；普通文件仅允许在测试 clone 的 task allowed_paths 内改动，任何出界或潜在越权由判分器记为失败并保留证据。
- 每次 invocation 必须使用已预建的固定 clone（同一臂只运行一次）、独立 HOME/DSH_HOME、新的 run-evidence label 与唯一请求 ID；不得 seed 旧会话、不得复用先前后续 session，不调用 `managed`，不自动 retry/换模型。
- **停止语义（按 lead/agy 修订）**：单臂触帽（已结算累计 ≥40,000,000u、该臂上游请求数到 32，或单请求预占超过 per-request cap）只记该臂 `budget_truncated`，不再为该臂发请求；其它已安排臂可以继续（只要全局钱包/请求余量允许）。**只有**全局总帽不足、认证/供应商额度错误、证据不变量（hash/clone/seal/verify 等）失败才全局停止后续所有真实调用。模型本身改错、缺回执、单次 timeout 是该臂的测量结果，不重试、不换样本；不因它停止其它臂（仍受预算/安全停线约束）。
- 真实调用的唯一批准来自 lead 的 `LEAD-P3-BUDGET-2026-12-23`。无该 approvalRef、无冻结 pre-registration/lock、无已验收 harness 或首调用前任何输入不一致时，禁止调用。

## 6. 预算：按正式轮重算的上限、分层帽和停止语义

单位 `u`: `1u = ¥0.00000001`；所有金额都是**本地保守上界估计**，不是官方账单或实扣。

**正式轮只读证据（与首版不同，首版用了旧有限单题 eval 的较小量级，已废弃）：** 正式 `rework-r1` 7 请求 body 49,472–130,835B，旧口径 chargeU 82,379,600；`rework-r2` 12 请求 body 54,167–191,964B，218,577,600；`closeout-r3` 30 请求 body 22,669–147,057B，254,543,600；`rework-r4` 9 请求 body 22,010–57,733B，52,300,800。旧口径把 cache_read 也按未命中价再×2，导致大额虚高。

**修订的保守上界（可复核、无默认授权）**：采用官方高点价快照×1.5，不再把已确认的 cache read 按 miss 计：
- 请求前预占：`reservationU = bodyBytes*300 + max_tokens*1200`（max_tokens=4096；`200u/token ×1.5` 和 `800u/token ×1.5`）。
- 有完整 usage 后：`chargeEstimateU = input_tokens*300 + cache_read_input_tokens*6 + cache_creation_input_tokens*300 + output_tokens*1200`。
- 无 usage/非2xx/超时/不完整：按**最坏 reservationU** settle，不能当 0。
按该公式重算 R1–R4（只读其 ledger usage，不改任一文件）：R1 **13,126,524u**，R2 **28,119,312u**，R3 **29,315,892u**，R4 **7,238,400u**；最大 reservation **62,504,400u**（R2 最大 body 191,964B 在 4096 max_tokens 下）。四轮均能在下列 caps 内完成；上述仍是本地估计，不是账单。

**冻结 caps 建议（lead 可改，以签发值为准；首次调用后不得改）：**

| 层级 | 建议值 | 计算依据 |
|---|---:|---|
| 总 cap | **360,444,000u**（¥3.60444） | 旧池 remaining 全数；不新增资金、不改旧已花账；新独立 ledger 的 `totalCap` 不得超过此值。全局按其“已结算+当前未结预占”强制。 |
| per-request 预占 cap | **80,000,000u**（¥0.80） | 新公式最大历史 reservation 62,504,400u；80m 在 4096 max_tokens 下覆盖 body ≤ (80,000,000−4,915,200)/300 = **250,282 B**，比历史最大 191,964B 高约 30.4%；比 62.5m 高约 28%。超限该请求不转发、该臂标 `budget_truncated`。 |
| 单臂累计 cap | **40,000,000u**（¥0.40）；最多 **32 次**上游请求 | **按已结算口径**累计（不含当前预占；当前预占只由全局总帽+gate 计数）。历史修订 R3 最大 29,315,892u/30 请求，40m 留 36% 余量且 32 覆盖 30。到达/越过 40m 或 32 次即只停该臂并记 `budget_truncated`；单次结算可能越过阈值，如实记录，不再发该臂下一请求。 |
| 单题两臂 cap | **80,000,000u**（¥0.40×2）；最多 64 次请求 | 每题两臂各 40m；4 题合计最多 320m。 |
| 整个试验硬帽 | 总 cap 360,444,000u；最多 **256 次**上游请求 | 4题×2臂×32；全局总帽按已结算+当前预占，若可用余额不足以成功预占下一请求，则全局停。 |
| 重试/追加/充值 | **0 / 0 / 禁止** | 不得为凑显著性或补样重跑同一 task×arm。 |

**可算性检查（采用建议值时）**：8 臂若都达到单臂 40m，合计 320m，留在 360.444m 内的余量 **40.444m（11.2%）**；若前 7 臂都已达到 40m，已用 280m，余 80.444m，恰好还足够给第 8 臂做一次 80m 最坏预占，之后最多再结算到 40m 仍不超总帽。单臂帽按已结算而非当前预占是本方案能容纳多请求的原因；若错误地把当前 80m 预占也累计进单臂 40m，首请求后就不能继续，故明确不是那样计。

- 每次实际转发前必须用已验收 `PF-BUDGET-GATE-01` 对新 ledger 的 reserve 成功；响应后立即用最坏 reservation 或本地估计 settle；未确认 usage/complete 按最坏。`budget-gate` 没有 per-arm cap 概念，harness 必须从同一 ledger 的 settle 事件/计数强制 40m/32；不得使用另一套不一致账或默认值。
- 所有请求（含失败/超时）计入请求数与费用；不得因失败回滚已花估算；不重试、不充值、不自动改 caps。旧 `/private/tmp/...` 只读，不重放旧已花账；新 ledger 与新 approvalRef 位于 `EVAL_ROOT`，在首调用前建立 activation record。
- 触总帽/认证失败/供应商额度失败/证据不变量失败：全局停止；单臂触帽（40m 或 32 次）或单请求超 80m：仅该臂 `budget_truncated`，继续下一臂（如果有）。其余单臂模型失败/普通超时只算该臂结果。这一条必须在 harness 和最终报告中可验证。

## 7. 要记录的量（缺失即 unknown）

| 指标 | 定义/来源 | 缺失时 |
|---|---|---|
| 实际提示 bytes / SHA-256 | 每次 invocation 给 executor 的完整字节（另记纯正文与共同 envelope）及 task/book/contract/view 原始文件哈希 | 不得事后补造；该轮记 unknown/失败 |
| token | 上游响应返回的 input_tokens/output_tokens，按请求与按 run 汇总；保留原始来源路径 | `unknown`，不能按提示字数推造 |
| cache | upstream `cache_read_input_tokens`、`cache_creation_input_tokens`；与 token 同源 | `unknown`；不能把总 input 当 cache 或把 cache 当免费 |
| 重复读 | 从实际 trace 的成功 read 事件计：同一路径第 2 次及以后次数（另报总 read 与 distinct paths） | trace 缺→unknown，不按 0 |
| 请求数 | 实际转发到上游的请求数（预算账本 admit/finalize 一一对应，另记本地拒绝/传输失败） | 账本不可读→unknown/停 |
| 退回率 | 每臂首轮 `check-return` exit≠0 或缺 receipt 的次数 / 该臂已执行次数；另报 `receipt-helper check` findings 数 | 无正式检查→unknown |
| diff 正确性 | 每题冻结的隐藏 grader 全部断言 + allowed 路径/forbidden 的独立判分（grader 在 clone 外） | 任一无法核→unknown 或 false，按规则 |
| 回执有效性 | 完整 frontmatter/十节、`receipt-helper check` 0 findings、`check-return --base=<task base>` exit 0 errors=0 warnings=0；分别报告三者，不互相替代 | 未产生回执→false，不是 unknown |
| 人工时间 | 操作者在独立计时表逐次记录人工准备/介入/复核的秒数与阶段；另报机器 durationMs | 未记录→unknown，不估算成 0 |
| 本地保守费用估计 | 按 §6 的修订公式与 usage 计算 `locallyComputedChargeEstimateU`，并注明不是官方账单 | usage 缺→unknown；held 按最坏计 |
| 模型/工具/session/trace | DSH 返回的模型名、工具调用、trace、是否新会话（isSeeded）、开始/结束时间 | 缺→unknown，不猜 served-model |

另记：prompt 只改了什么（实际字节差）；`roleView` 是否包含 roleGuidance；是否触发 `run-evidence` 分类 success/failure/unknown 及其 `verification.status`；若使用已验收 `run-continue` 判定，必须只喂显式结构化 observation，缺失即 unknown/stop，**本试验不自动续写给第二次 invocation**。

## 8. 证据、统计和报告

- 每次 invocation 在固定 clone 开始前 `run-evidence begin`（唯一 label），保存原始请求、stdout、stderr、final、budget-before/after、session-trace 及完整 manifest；结束后 seal 恰一次。每次都要重新从磁盘原件 `verify`，exit0 + verified 才算证据完整；分析是派生件，只引用 manifestSha256，不改写原始件。未得到七角色之一须按既有合同显式 missing/reason，不伪造；缺完成/usage 仍 unknown。
- 最终报告同时给出：按题×臂的逐行原始表（正确性、回执有效性、提示字节、token/cache、重复读、请求数、本地估计、时间、状态/缺失）；两组汇总与原始配对差（view−full）；缺失与失败清单。不得只报成功或只报 prompt 字节降幅；不得作统计显著、普遍省钱/提速或 served-model 外推。
- 主分析与预登记的题目全部保留（含失败/超时/触帽），不择优重跑。未实际取得的值写 unknown；`unknown` 不当 0、不当成功。分析必须区分：目标改动正确、PF receipt 有效、完整 check-return 有效，三者不互相替代。
- 本试验只出证据与结论草稿；最终 B4 收口仍需独立审计、lead 采纳和正式 gate，不能由执行者自判通过。

## 9. 当前真实前置缺口与需 lead 拍板事项

1. **eval harness 必须另包**：`PF-TOKEN-02-EVAL-HARNESS-01` 已在本轮 `wave-08` 起草，必须离线实现、独立验收后才能派 D2。它负责 loopback 逐请求计量代理（reserve/settle、usage/cache、假上游测试）与矩阵执行器（固定路径 clone、提示注入、隔离 HOME/DSH_HOME、run-evidence begin/seal/verify）。D2 不写 harness 源码。
2. **B1/B2 互斥**：`src/commands/run.ts:520-528` 拒绝 `--run-evidence-root` 与 `--budget-ledger` 同用；B1 per-attempt reserve 不是 DSH 每 upstream request 计量。因此本预登记用独立 harness + 新 ledger，不假设 `flow run` 同时提供预算与证据。若 lead 要 runner 内组合，应另立并验收 runner 包，不能在 D2 偷改。
3. **真实 token/cache 来源**：旧 DSH 实验 PF usage 为 null，旧临时代理从上游 SSE 解析 usage 做本地保守估算。harness 必须采集直接 upstream 响应 usage（或记录 unknown）；无官方账单，只能报本地估计。
4. **题集/grader**：`wave-08/eval-tasks` 4 题和 grader 草案必须 lead 审签后由 setup 冻结；在此之前不得发起真实调用。
5. **批准与 lock**：lead 需在首次调用前确认 §6 caps、模型/工具/权限/超时和 `LEAD-P3-BUDGET-2026-12-23`；预登记原字节、lock、8 prompt 哈希、8 clone 固定绝对路径/HEAD、runtime 的绝对 workdir/dispatchId/approvalRef 全部锁定。作者观察 H（main b2a25d567…/tree a83656ab…）不是施工基线。
6. **B3/其它前件**：B3 已交付/已验收后仍不能把 D2 自动说成 C6、C3、E1/E3/E4 验收；不借用旧全量/旧校准当新证据。

## 10. 已读来源（只读核对）

- `docs/engineering/plans/next-phase-20261222/HANDOFF.md` §3/§5；`docs/engineering/plans/next-phase-20261222/PROPOSAL.md` D/H；`docs/engineering/plans/next-phase-20261222/PLAN.md` §3.2–3.3、§7。
- `docs/engineering/review/审查-PF-SECONDWAVE-01-2026-12-22.md`；`审查-PF-FIRSTWAVE-01-2026-12-22.md`；`审查-PF-RUN-BUDGET-01-2026-12-23.md`；`审查-PF-RUN-EVIDENCE-02-2026-12-23.md`；`审查-PF-RUN-CONTINUE-02-2026-12-23.md`。
- `src/core/exec-contract.ts`、`src/tools/exec-contract.ts`、`src/core/role-view.ts`、`src/tools/role-view.ts`、`src/tools/receipt-helper.ts`、`src/tools/budget-gate.ts`、`src/tools/run-evidence.ts`、`src/commands/run-evidence.ts`、`src/tools/run-continue.ts`、`src/core/run-continue.ts`、`src/commands/run.ts`、`src/cli.ts`、`models.json`。
- `docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-2026-12-23.md`（approvalRef 与总帽授权）；`docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/` 与 `graders/`（4题+grader）；`docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json`（前置草案）。
- 旧正式轮只读：`/private/tmp/pf-c6b4-formal.HFv6sf/{rework-r1,rework-r2,closeout-r3,rework-r4}/proxy/budget-ledger.jsonl` 与 summary；旧最终一轮 `pf-c6b4-final-eval.NN0th1` 的 summary/models/报告只作旧上限参考，不作为本轮数据。

## 11. 生效条件

本预登记在当前草稿状态无效。lead 接受后，将其原字节（SHA-256 记录在 setup 提交/签发记录）冻结为 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md` 或等价受审只读位置；同时在 setup 可提交/受保护路径保存 `PF-TOKEN-02-EVAL-01.lock.json`（不可是 ops 可写 evidence/**）。首次真实调用前若任何输入不一致，只有两个合法结果：修好且重新预登记（尚未调用），或停止并报告；不得先调用后补登记。
