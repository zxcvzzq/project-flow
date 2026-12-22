# C4 · 未支持组合、未验证边界、历史未核与后续批准项

依据：当前 main 源码读回（见 spot-checks.md）、六份 lead 验收记录（见 acceptance-consistency.md）与 lead 2026-12-23 的 E1 收口范围裁定。下列“已支持”一律指离线已经验接线；不是真实宿主/模型/官方账单验证。

## 1. 显式组合矩阵

| # | 能力/组合 | 当前状态 | 现行证据 |
|---|---|---|---|
| 1 | 四入口 E1-A（brief / dispatch / run / run --managed） | 已支持（离线） | src/cli.ts:770、799、843、875、919、1008、982；brief.ts:249、255；dispatch.ts:312、319；run.ts:589、694；managed-job.ts:587、604；审查-PF-E1-A-2026-12-23.md:14、:35 |
| 2 | foreground run：B1 预算单开 | 已支持（离线） | 审查-PF-RUN-BUDGET-01-2026-12-23.md:14、:34；run-budget.test.ts 25/25；run-budget-evidence-runner.log 的 B1-only 测试 |
| 3 | foreground run：B2 run-evidence 单开 | 已支持（离线） | 审查-PF-RUN-EVIDENCE-02-2026-12-23.md:14、:37；run-evidence-runner.test.ts 32/32；E1-D 测试 “B2-only evidence run … exposes no budget” |
| 4 | foreground run：B3 run-continue 单开 | 已支持（离线，仅 advisory） | 审查-PF-RUN-CONTINUE-02-2026-12-23.md:14、:35；run-continue-runner.test.ts 40/40 |
| 5 | foreground run：B1+B2（预算×证据） | 已支持（离线；attempt 1 / no fallback） | 审查-PF-RUN-BUDGET-EVIDENCE-01-2026-12-23.md:14、:36；run.ts:674-678、:1101；run-budget-evidence-runner.test.ts 30/30（reserve→begin→queue/start→spawn→settle→seal 等） |
| 6 | run --managed：E1-C 预算单开 | 已支持（离线） | 审查-PF-RUN-BUDGET-02-2026-12-23.md:14、:36；managed-job-budget.test.ts 24/24 |
| 7 | foreground run：B1+B3 | **未支持**：输入拒绝（exit 2，RUN_USAGE），未出现于任何接受范围 | src/cli.ts:972 “cannot combine with --budget-ledger/--budget-approval-ref (no ledger was read or created and no executor was started)”；run.ts:620-625 同一互斥；测试 “--budget-ledger/--budget-approval-ref cannot combine with run-continue and create no ledger” |
| 8 | foreground run：B2+B3 | **未支持**：输入拒绝（exit 2，RUN_USAGE） | src/cli.ts:973 “cannot combine with --run-evidence-root/--run-evidence-label (no evidence directory was created …)”；run.ts:627-632；测试 “--run-evidence-root/--run-evidence-label cannot combine with run-continue and create no pack” |
| 9 | foreground run：B1+B2+B3 | **未支持**：被 #7/#8 任一守卫拒绝 | src/cli.ts:972-973；run.ts:620-632 |
| 10 | run --managed + run-evidence | **未支持**：输入拒绝（exit 2） | src/cli.ts:977 “--managed cannot combine with --run-evidence-root/--run-evidence-label”；测试 “managed keeps its old exclusions against dry-run/profile/policy/run-evidence/run-continue” |
| 11 | run --managed + run-continue | **未支持**：输入拒绝（exit 2） | src/cli.ts:970 “--managed cannot combine with --run-continue-state/--run-continue-observation (run-continue is wired to the foreground run only; no managed job was accepted.)”；测试 “--managed cannot combine with run-continue and no job is accepted before failure” |
| 12 | run-evidence + dry-run | **未支持**：按契约保留的旧互斥（exit 2） | run.ts:665-672 “--run-evidence-root/--run-evidence-label cannot combine with --dry-run. (Remove the evidence options or the dry-run flag; no evidence pack was begun and no executor was started.)”；测试 “--dry-run and --managed still reject the combined evidence+budget options before side effects” |
| 13 | run-continue + dry-run | **未支持**：按契约保留的旧互斥（exit 2） | src/cli.ts:971；run.ts:613-618 “run-continue options cannot combine with --dry-run.”；测试 “--dry-run cannot combine with run-continue and no state is read” |
| 14 | brief / dispatch 的预算、证据、续写 | **不适用**（不是未支持，不是缺口） | brief.ts:249、255 与 dispatch.ts:312、319 只做准入/产物生成，没有 attempt、执行器或预算生命周期；两者没有这些选项 |

说明：上表 #7-#13 是现行代码/测试实际证实的未支持输入拒绝，不是缺陷；其中 exit 2 为 RUN_USAGE/RunInputError 路径，不输出栈。lead 范围裁定明确不要求所有跨组合做完，因此未支持组合不构成本次 E1 整项验收门槛，但绝不能被写成已实现/已通过。

## 2. 当前限制（现行代码 + 较新的验收记录）

- **B2/E1-D 只 attempt 1、无 fallback**：run.ts:1100-1101 `const limit = evidenceOption !== undefined ? 1 : Math.min(config.retry.maxAttempts, candidates.length)`；E1-D 测试 “quota failure settles at the cap, seals once and never tries the second candidate”“auth failure … never tries the second candidate”；B2 审查 :37、E1-D 审查 :36。
- **普通 fake 证据 unknown → ok=false；不伪造 budget-before/after**：run.ts:1680-1684 evidenceGateOk 要求 status==='verified' && classification==='success'，:1694-1697 `ok: options.dryRun ? successModel !== undefined : runOk && evidenceGateOk`；run-evidence-runner C4 测试名“ordinary fake gets begin -> one attempt -> seal with honest unknown…”、“capture metadata … marks completion/outputComplete/usage as null”；E1-D 审查 :36 明列“fake 普通证据仍 unknown/ok=false；不伪造 budget-before/after”。
- **B3 advisory/not executed**：run.ts:1685-1692 在正常 attempt/fallback loop 之后、构造 RunResult 之前只读一次 observation；注释“Advisory only: the decision never participates in ok, delivery, attempts, ledgers or exit.”；不重 spawn、不改 argv、不写 nextState、不接真实 session/provider；测试 “action=continue_same_session does not spawn again or add attempts”“do not change the executor argv”“state and observation bytes stay unchanged and no nextState is persisted anywhere”；B3 审查 :35。
- **E1-C 无可信 usage → incomplete 最坏结算；只在显式 recover/cancel/stop --drain 结算；无 supervisor/轮询；外部硬杀不自动恢复**：E1-C 审查 :36、:47；managed-job-budget 测试 “accept --cmd reserves before spawn and recover settles worst-case incomplete”“soft deadline takeover settles attempt 1 then reserves attempt 2” 等；未验证真实 SIGKILL 自动恢复。
- **managed linked worktree 与 B2 clean-clone 预检不一致**：managed-job.ts:918-925 在 `plan.stateDir/worktrees/<runId前8位>-a<attempt>` 以 `git worktree add --quiet --detach <path> <plan.baseSha>` 创建链接工作树；而 E1-D 测试 “a linked worktree sharing the task common-dir with a valid budget is rejected before reserve” 表明 foreground evidence 预检拒绝此类工作树。两者不统一，故 managed+evidence 明确未支持（cli.ts:977）。
- **非阻断观察（沿用 E1-C 审查 :40）**：flow help 静态描述未新增预算说明，usage（RUN_USAGE/JOB_USAGE）已更新；验收 C1 以 usage 满足，不阻断。

## 3. 未验证 / 后续另行批准

- 真实模型、网络、凭据、DSH provider/session/宿主路径、真实执行器（fake 之外）；真实预算批准、官方账单/计费对账；真实同 session 续写；真实跨平台（本次验收仅 macOS + Node v24.14.1 环境；全量 gate 的记录由 lead/gate 生成，本席只抽样）。
- 旧 E1 owner 签发、信任根、原件库、旧包逐项审批；旧 synthetic PF-E1-*（6 个 READY_FOR_REVIEW + 1 个 DONE_WITH_UNVERIFIED）仅自留、无 command 导入、docs/engineering/review 无采纳记录，不计入本次 E1 验收。
- 历史未核：docs/engineering/plans/PF-FIXED-LAYOUT.md:64 “E1 仍为 BLOCKED，本片不会解除它”及其三项编译阻塞/四入口后续复核要求，属历史旧要求未核；本次不冒充已满足，也不把它改写为已关闭。
- E1-C 未验证：外部硬杀/SIGKILL 自动恢复、exceeded=true 的 incomplete settle 注入、LOCK_*/LIMIT* CLI 故障注入、真实账单；E1-D 未验证：全量/红侧未独立复现、真实凭据/账单/预算批准/provider/宿主、B4；B2 未验证：真实模型/宿主/计费、B3 组合（仍互斥）；B3 未验证：真实 provider/session、预算/证据组合、B4、完整 E1。
- B1/B2/B3/E1-C/E1-D 各自的全量测试未由本席重跑；本席只实跑任务指定的六个测试文件 + typecheck + docs:check（177/177 通过）。

## 4. 对照 lead 范围裁定

- 本次整项验收范围仅“四入口离线接线与已验收公共流程（E1-A+B1+B2+B3+E1-C+E1-D 按适用）”；不要求所有跨组合做完。
- 上列未支持组合、真实宿主/模型、旧 owner 信任根、历史旧 E1 未核项均不计入本轮 E1 验收门槛——但它们不是已实现/已验证；本席没有把其中任何一项写成通过项。
