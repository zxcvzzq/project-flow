# C3 · 抽样复核：测试、typecheck、docs:check、gate 记录与源代码读回

执行日期 2026-12-23；全部命令在 main cwd=/Applications/My_everything/dsh/project-flow 执行；未修改任何被审源码/测试/账本。

## 1. 六个代表测试文件（本席实跑）

命令（exact）：`node --test tests/e1-four-entry.test.ts tests/run-budget.test.ts tests/run-evidence-runner.test.ts tests/run-continue-runner.test.ts tests/managed-job-budget.test.ts tests/run-budget-evidence-runner.test.ts`

- 退出码：0（logs/node-test-six.exit 内容 `0`）；合并输出末尾：tests 177 / suites 0 / pass 177 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 28796.205458（logs/node-test-six.log）。
- 逐文件结果（同一六文件集分别留存的原始输出；cwd 均为 /Applications/My_everything/dsh/project-flow；各 *.exit=0）：

| 测试文件 | exit | tests | pass | fail | cancelled | skipped | todo | duration_ms | 日志 |
|---|---|---|---|---|---|---|---|---|---|
| tests/e1-four-entry.test.ts | 0 | 26 | 26 | 0 | 0 | 0 | 0 | 9541.349375 | logs/e1-four-entry.log / .exit |
| tests/run-budget.test.ts | 0 | 25 | 25 | 0 | 0 | 0 | 0 | 6908.763292 | logs/run-budget.log / .exit |
| tests/run-evidence-runner.test.ts | 0 | 32 | 32 | 0 | 0 | 0 | 0 | 14046.146417 | logs/run-evidence-runner.log / .exit |
| tests/run-continue-runner.test.ts | 0 | 40 | 40 | 0 | 0 | 0 | 0 | 14700.728167 | logs/run-continue-runner.log / .exit |
| tests/managed-job-budget.test.ts | 0 | 24 | 24 | 0 | 0 | 0 | 0 | 19048.167125 | logs/managed-job-budget.log / .exit |
| tests/run-budget-evidence-runner.test.ts | 0 | 30 | 30 | 0 | 0 | 0 | 0 | 17505.265667 | logs/run-budget-evidence-runner.log / .exit |

- cwd 记录：logs/six-files-run.txt 内容 `cwd=/Applications/My_everything/dsh/project-flow`。

## 2. typecheck 与 docs:check（本席实跑）

- `npm run typecheck`：exit 0（logs/typecheck.exit=`0`）；输出 `> project-flow@0.1.0 typecheck` / `> tsc --noEmit`，无错误行（logs/typecheck.log）。
- `npm run docs:check`：exit 0（logs/docs-check.exit=`0`）；输出 `> project-flow@0.1.0 docs:check` / `> node scripts/check-docs.mjs` / `文档校验通过（启动包 v4.6，工具 0.1.0）。`（logs/docs-check.log）。

## 3. gate 记录读回（非本席重跑）

- docs/engineering/evidence/gate-latest.json：head=9a93f99430a6f7bc52c80a367af9254d89f5dc77（=subject main）、worktreeDirty=false、ok=true、runId=c9a1a476、ranAt=2026-12-22T23:03:36.026Z。
- steps[0] command=`npm run check`、name=`类型检查 + 全部测试`、status=`passed`、exitCode=0、durationMs=301927；stdoutTail 实读含 `ℹ tests 2410` / `ℹ pass 2410` / `ℹ fail 0` / `ℹ cancelled 0` / `ℹ skipped 0` / `ℹ todo 0` / `ℹ duration_ms 300813.083583`。steps[1] `node src/cli.ts doc check --json` passed/exitCode=0/durationMs=222。
- 提取见 logs/gate-readback.json。**2410/2410 仅为 lead/gate 运行记录**（gate-latest steps[0].stdoutTail），本席未重跑全量 `npm run check`（按任务非必做与 OP-008，不把别人日志当自己复跑）。

## 4. 关键实现读回（逐条）

- 共享准入调用与 authoring/legacy 边界：src/core/e1-admission.ts:114-129（无 own authoring → allow legacy-no-authoring；有 authoring 进入校验）；:150-161 validateAuthoring+assertAuthoringDeclaration；:181-199 book 唯一 content_sha256 与 canonical 摘要两处相等。四入口调用点：brief.ts:249、255；dispatch.ts:312、319；run.ts:589、694；managed-job.ts:604；读取器 e1-admission.ts:87。dispatch_contract 存在时 dispatch.ts:400-406 仍走旧 seal。
- B1+B2 组合被允许：src/commands/run.ts:674-678 注释“explicit budget pair may now be combined with the explicit run-evidence pair on the foreground run”，随后 :677 `evidenceOption = { root: rootRaw, label: labelRaw }`；budgetResolution 在 :680 之后处理且预算输入校验先于证据 claim/reserve。
- evidence 仅 attempt 1/no fallback：src/commands/run.ts:1100-1101 注释“observes exactly one invocation: attempt 1 only, no fallback.”并 `const limit = evidenceOption !== undefined ? 1 : Math.min(config.retry.maxAttempts, candidates.length)`。
- 当前互斥（CLI 层）：src/cli.ts:970 managed × run-continue；:971 run-continue × dry-run；:972 run-continue × budget-ledger/budget-approval-ref；:973 run-continue × run-evidence-root/label；:977 managed × run-evidence-root/label；:978 managed × dry-run。错误文字含“cannot combine with … (… no executor was started / no pack was begun / no evidence directory was created …)”，都是 RUN_USAGE 输入拒绝（exit 2 路径，不是崩溃/缺陷）。
- 当前互斥（runTask 深层守卫，API 层同规则）：src/commands/run.ts:613-618 run-continue × dry-run；:620-625 run-continue × budget（“mutually exclusive in this first slice; no ledger was read or created and no executor was started”）；:627-632 run-continue × run-evidence（“mutually exclusive in this first slice; no evidence directory was created and no executor was started”）；:665-672 evidence × dry-run（“no evidence pack was begun and no executor was started”）。
- managed linked worktree 与 B2 clean-clone 预检不同：src/commands/managed-job.ts:918-927 createWorktree 在 plan.stateDir/worktrees/<runId前8位>-a<attempt> 用 `git worktree add --quiet --detach <path> <plan.baseSha>` 创建链接工作树；B2 evidence 预检拒绝 linked worktree（run-budget-evidence-runner 测试名“a linked worktree sharing the task common-dir with a valid budget is rejected before reserve”），且 CLI :977 拒绝 managed+evidence。
- B3 在 loop 之后只读 observation：src/commands/run.ts:1685-1692 注释“only after the normal attempt/fallback loop and before constructing RunResult, read the explicit observation sidecar once … Advisory only: the decision never participates in ok, delivery, attempts, ledgers or exit.”；:1689-1692 读一次 observation 并 summarize。ok 组合：:1694-1697 `ok: options.dryRun ? successModel !== undefined : runOk && evidenceGateOk`；evidenceGateOk（:1680-1684）要求 verified 且 classification==='success'，故普通 fake 证据 unknown→ok=false（E1-D 范围说明）。

## 5. 测试是否真覆盖合同（读测试名与断言结果，不只名称）

- tests/e1-four-entry.test.ts（26）：覆盖纯决策 legacy/authoring require both canonical digests、缺失/不可读/CRLF/错误声明/错误 task 摘要/bad shape 稳定码、无缓存（改一字节即拒，恢复即允）；四命令模块不重复调用 canonical/exec-contract；brief/dispatch 成功与 legacy 不变；brief 拒绝不写 --out 哨兵；dispatch 拒绝保留 --out 且 stdout 空；canonical 正确旧 seal 坏仍拒、旧 seal 正确 canonical 坏先拒、二者皆好通过（旧 seal 独立）；foreground run 与 managed run 的 canonical/seal 各自拒绝、managed 拒绝先于 ledger/stateDir；四入口同一失败快照给同一稳定 reason code。
- tests/run-budget.test.ts（25）：预算参数成对、空值、缺失/损坏账本 fail-closed、approvalRef 不匹配、不足余额/已有 active reservation 拒绝于 queue/start/spawn 前且不改账本、reserve 在生命周期与 spawn 前且成功结算一次清 active、已知 tokens 按实际总量 complete 结算、--managed 接受并冻结预算但不预占、legacy 形状不变、dry-run 只读不加锁、usage/help 列选项。
- tests/run-evidence-runner.test.ts（32）：begin→attempt→seal 顺序、fake 证据诚实 unknown、只 attempt 1 无 fallback、timeout/spawn error/同步 spawn 异常/auth 失败均 seal 且 unknown、seal 失败不重试不覆盖且 exit 1、预存 manifest 被拒且字节不变、人类报告暴露字段、独立 verify 重读后拒一字节改动。
- tests/run-continue-runner.test.ts（40）：两选项必须成对、缺省/空值/缺文件/目录/畸形 JSON/缺字段 exit 2 于 spawn/ledger 之前；run-continue 与 dry-run/budget/evidence/managed 各自不能组合且无副作用；legacy run 无 runContinue/nextState 输出；quota fallback 在无选项时不变；advisory/不改 ok/exit 语义。
- tests/managed-job-budget.test.ts（24）：预算参数不完整/空值/缺失账本/损坏账本/approvalRef 不匹配 exit 2 无副作用；legacy managed 无预算标志保持旧形状不读账本；旧互斥（dry-run/profile/policy/run-evidence/run-continue）保持；accept --cmd 先 reserve 再 spawn、recover 最坏 incomplete 结算；queued 不预占、job start 先 reserve 再 launch、quota handoff 先结算 attempt1 再 reserve attempt2、不足时 park 且不启动 attempt2、soft deadline takeover 同序。
- tests/run-budget-evidence-runner.test.ts（30）：预算/证据参数缺陷、脏证据工作区、linked worktree 共享 common-dir、clone HEAD 与 delivery.base 不同、已占 label 均在 reserve/claim/spawn 前拒绝且旧 claim 字节不变；--dry-run 与 --managed 的旧互斥保留；预算不足不产生 runEvidence；组合顺序 reserve→begin→queue/start→spawn→settle→seal；begin 失败先最坏 incomplete settle 再 seal；attempt1/no fallback；不伪造 budget-before/after。
- 结论：六文件在本次实跑中全部通过（177/177，无跳过/取消失败），抽样读回的强制互斥/顺序/诚实 unknown/advisory 语义与测试断言方向一致；failure/skip/cancelled 均为 0。无需修改测试。

## 6. 本席未做的事（防止过度声明）

- 未重跑全量 `npm run check`；未运行 gate/auto run/flow run/flow push/任何真实模型或网络调用；未运行 tests/managed-job-cli.test.ts（既有边界，由 managed 既有测试与 E1-C 验收记录覆盖）——不把它写成已复跑。
