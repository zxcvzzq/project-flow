---
title: 交付-PF-EFF-04
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 71bb6cf
---

# 交付-PF-EFF-04 · Runner ledgers isolated from the delivery worktree

## 一句话结果 (One-line result)

`flow run` 的两本台账（agent-runs.jsonl / quota.jsonl）对 git 项目改写到 `$FLOW_HOME/runner-ledger/projects/<clone>/docs/engineering/evidence/` 下的确定性按克隆分区的目录，同一克隆的所有 worktree 共享、追加走锁、旧仓内记录经合并读仍可见；R4/R5A 的“台账被 check-return 报成未声明改动”故障模式已固化为回归测试，check-return 不再点名这两个路径。

## 逐条判据结论 (Criteria matrix)

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成。git 项目双台账写到 worktree 外的确定性路径，运行后 git status 对两文件零残留；非 git 临时目录（无 worktree 概念）保留旧位置。 | `docs/engineering/evidence/PF-EFF-04/C1.md` |
| C2 | 部分达成（合并读与镜像布局已证明；project-status/scorecard 命令层喂数改线在 allowed_paths 外，需人工裁决）。`readAgentRunRecords` 返回 旧行+新行 合并集，model-routing / model-feedback / flow runs 全部经该缝；scorecard-model 文本缝两类行都投影。 | `docs/engineering/evidence/PF-EFF-04/C2.md` + 本回执「需要决定」D2 |
| C3 | 达成。真实双 git worktree、两个并发子进程追加同一外部文件：两行各存一次、无重复、锁文件清理；追加走 `withLock('<file>.lock')`，失败进 `ledgerWarnings`，不静默丢行。 | `docs/engineering/evidence/PF-EFF-04/C3.md` |
| C4 | 达成。R4/R5A 机制演示成对复现（模拟污染 → exit 1 点名两路径；修复后端到端 → exit 0）；质量门 typecheck exit 0、全量 `npm run check` 944/944 exit 0（基线 933/933）。 | `docs/engineering/evidence/PF-EFF-04/C4.md` |

## 变更文件 (Changed files)

- `src/core/agent-runs.ts`
- `src/commands/run.ts`
- `tests/run.test.ts`
- `tests/agent-runs.test.ts`
- `docs/engineering/evidence/PF-EFF-04/C1.md`
- `docs/engineering/evidence/PF-EFF-04/C2.md`
- `docs/engineering/evidence/PF-EFF-04/C3.md`
- `docs/engineering/evidence/PF-EFF-04/C4.md`
- `docs/engineering/experience/GEN-PF-EFF-04.md`
- `docs/engineering/plans/PF-EFFICIENCY-PILOT.md`

未改任务包、.flow.json、models.json、src/cli.ts、docs/kit、仓内历史台账本体；未 push、未跑 gate。

## 验证证据 (Verification evidence)

先红（实现前，同一命令）：

- `node --test tests/run.test.ts` → exit 1：`SyntaxError: The requested module '../src/core/agent-runs.ts' does not provide an export named 'appendLedgerLine'`（`/tmp/eff04-red-run.log`）。
- `node --test tests/agent-runs.test.ts` → exit 1，全部 PF-EFF-04 用例红（`/tmp/eff04-red-agent.log`）。
- R4/R5A 机制红对：demo 仓（`/tmp/pf-eff04-demo`）模拟旧写入者留下的两行未跟踪台账后，`flow check-return --base=HEAD --json` → exit 1，errors 恰为 `actual change not declared in ## 变更文件: docs/engineering/evidence/agent-runs.jsonl` 与 `... quota.jsonl`（完整输出见 `docs/engineering/evidence/PF-EFF-04/C4.md`）。

后绿（实现后，同一命令）：

- `node --test tests/run.test.ts` → exit 0，39/39（新增 6 例：C1/C2/C3/C4/非 git 回退/坏 FLOW_HOME）。
- `node --test tests/agent-runs.test.ts` → exit 0，12/12（新增 5 例：合并/去重/坏 FLOW_HOME/坏外部文件/CLI 合并读）。
- `node --test tests/model-routing.test.ts tests/routing-shadow.test.ts`（未改动的越界测试）→ 全绿：非 git 回退让旧断言原样成立。
- 端到端：`FLOW_HOME=… flow run --dir=<temp git repo>` → exit 0、`ledgerPaths.inWorktree=false`、`git status --porcelain -uall` 无台账项、随后 `flow check-return --base=HEAD` → exit 0（errors 0）。
- 合并读现场验证：`flow runs --dir=<repo> --json` → exit 0，同时列出旧仓内行 `legacy-repo-row` 与新外部行；scorecard 缝 `runsFromLedgerText(旧+新文本)` → exit 0，rows=2。
- 质量门：`npm run typecheck` → exit 0；`npm run check` → exit 0，ℹ tests 944 / pass 944 / fail 0（≥933；改动前基线 `npm test` 933/933 exit 0）。
- 本任务回执自检：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-04.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-04.md --base=71bb6cf --json` → exit 1，唯一 error 为 CR-04（`docs/engineering/plans/PF-EFFICIENCY-PILOT.md` 不在任务包 allowed_paths，但 doc_impact.update 声明必须更新并列入变更文件——两规则在本包内不可能同时满足，见「需要决定」D1）；其余为警告（DOC-01 通过、CR-12 通过，无台账路径被点名——即 C4 在本任务自身的实证）。完整输出记录在 `docs/engineering/evidence/PF-EFF-04/C4.md`。

## 未验证 (Unverified)

- 跨机器 / 网络文件系统上的锁追加竞争（只在本地 APFS 用两进程验证）。
- 大台账（数千行）下 `readAgentRunRecords` 每次调用的 git 探测 + 双文件读的性能。
- `flow project-status` / `flow scorecard` 默认扫描是否要把外部分区并入主工程视图（命令层文件在 allowed_paths 外，未改线；只注册额外根的行为未跑真实 scorecard CLI）。
- Windows / 大小写不敏感文件系统上的克隆根规范化。
- 本仓历史 `docs/engineering/evidence/*.jsonl` 是否需要一次性迁移到外部分区（non_goals 已声明不删不移；未做迁移演练）。

## 自决记录 (Self-decisions)

- 本 worktree 的 `node_modules` 由符号链接改为真实目录（内部条目仍链接到主检出）：`.gitignore` 的 `node_modules/` 只匹配目录，符号链接会以 `?? node_modules` 进入 check-return 的真实改动视图被 CR-12 点名；改真实目录后按忽略处理。
- 非 git 目录保留旧 in-worktree 台账位置：无 worktree/无 git status 可污染，且 `tests/model-routing.test.ts`、`tests/routing-shadow.test.ts`（不在 allowed_paths）在临时非 git 目录上断言仓内路径写入，回退规则让 933 基线不劣化。
- 外部键 = 克隆根（git common dir 的父目录）realpath 的 sha256 前 16 hex，不含 origin、不含项目名：远端增删或 `.flow.json` project 改名不会让历史行“搬家丢失”。
- 合并去重只折叠字节级相同的重叠行，同 `runId+attempt` 不同内容两行都保留：保住 model-feedback 的 ambiguous 显式语义，不静默择一。
- `RunResult` 增加可选字段 `ledgerPaths` / `ledgerWarnings`（仅非 dry-run 出现）；JSON 契约为纯增量，DESIGN.md 在 allowed_paths 外未同步（见需要人工复核）。
- 计划文档按 `doc_impact.update` 更新了外部台账位置与兼容规则，并按 DOC-01 要求列入变更文件，同时如实保留其 CR-04 越界报告，不改任务包。

## 需要人工复核 (Human review required)

- `src/cli.ts` 的 usage/help 文案、`docs/DESIGN.md` 的 runs/quota 契约描述、`README.md` 若提及台账路径仍是旧文案（均在 allowed_paths 外），应由 PF-EFF-06 单写者整合时统一。
- scorecard/project-status 若要求默认视图含外部新行，需要改这两条命令的喂数层（见需要决定 D2 的选项 B）。
- 首次全量 `npm run check` 曾因修复 `node_modules` 空目录（tsc 缺失，exit 127）中断一次，非代码问题；最终有效结果见上（944/944）。

## 经验系统交付检查 (Experience delivery check)

- 命中/采纳：任务包 `experience.candidates` 为空、任务书渲染「no candidates injected」，无注入项可采纳；三源检索结论由派单方记录于 `experience.note`（R4/R5A 同因）。本执行者无“未采纳”项。
- 新增：1 条通用经验，已按模板脱敏写入 `docs/engineering/experience/GEN-PF-EFF-04.md`（仅提案，未改 `docs/kit`）；六字段发现见下节，可供 `lesson add --from=交付-PF-EFF-04.md` 捕获。
- 项目台账（`docs/engineering/ledger/经验台账.md`）本执行者未直接写入，由主会话裁决后落账。

## 本次发现 (Findings)

- 触发信号: 工具运行时往受“改动范围核对”的工作区追加台账文件，导致 check-return 把自身副产物报成未声明改动，且并行 worktree 各写各的。
- 一句话结论: 台账外移用 VCS 公共根做键（跨 worktree 稳定）、旧位置合并读且只折叠字节级重复、新分区镜像旧相对布局让旧扫描器零改动、非 VCS 目录保留旧位置、锁追加失败响亮上报。
- 证据: 双 worktree 并发追加两行各存一次（exit 0）；合并读四情形单测（exit 0）；模拟污染 check-return exit 1 点名两路径 vs 修复后端到端 exit 0；全量 944/944。
- 适用范围: CLI/代理运行器把追加型审计状态写进受范围检查工作区的场景，单机多 worktree。
- 失效条件: 需跨机器同步台账、或存在豁免机制可把台账列入声明、或文件系统无锁语义。
- 复核日期: 2027-06-01。

## 需要决定 (Decisions required)

- needs: lead
- blocking: true
- question: 任务包 doc_impact.update 含 docs/engineering/plans/PF-EFFICIENCY-PILOT.md，但 allowed_paths 未含该路径：DOC-01 要求它出现在回执变更文件，CR-04 又要求变更文件 ⊆ allowed_paths，两规则在本包内不可能同时满足。执行者已按计划更新文档并如实列出，check-return 因此固定报 1 条 CR-04 error。
- options: A 任务包 allowed_paths 增补该文档路径后复跑 check-return；B 把该路径移出 doc_impact.update，文档更新改由 lead 落地；C 接受当前单错状态按回执收尾。
- recommendation: A（文档内容已随本提交落地，只差一行声明；执行者无权改任务包）。
- consequence: 解决前 check-return 恒为 exit 1，delivery.checkReturn=true 的交付验证过不去；B/C 则需 lead 自行处理声明或接受例外。

- needs: lead
- blocking: false
- question: C2 的 project-status/scorecard 命令层喂数（各自硬编码仓内 LEDGER_REL）不在 allowed_paths，本轮以「合并读 + 镜像布局 + 额外根注册」兑现可见性；是接受该边界并交由 PF-EFF-06 改线，还是扩权本轮补做？
- options: A 接受，PF-EFF-06 单写者统一改线；B 扩 allowed_paths（src/commands/project-status.ts、src/commands/scorecard.ts）追加一轮小改。
- recommendation: A（DAG 中 06 本就整合 03/04/05 与 cli，避免并行改同一命令层）。
- consequence: 改线落地前，这两条命令的默认扫描只展示旧仓内行（新行需另注根目录）。
