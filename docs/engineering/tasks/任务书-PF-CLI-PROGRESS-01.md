---
title: Task Brief - PF-CLI-PROGRESS-01
doc_type: task_brief
status: prepared
owner: builder-cli-progress-01
last_verified: 2026-12-24
verified_against: bb8bc672c55b7d4cdb71a1672ea2e8a726f55362
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-PROGRESS-01/v1
  content_sha256: 4ff06065a57785b698bf8c426166dd27f582007e2374668975d31ec2ef33a0d8
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-CLI-PROGRESS-01 · 只读离线进度概览汇总 CLI（`flow progress`）

## Task facts

- Task ID: `PF-CLI-PROGRESS-01`（暂定，待 lead 审签冻结）
- Role: `builder`（可写，严格限于 allowed_paths；成对独立审计任务为 `PF-CLI-PROGRESS-01-AUD`）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline H: `main` = `bb8bc672c55b7d4cdb71a1672ea2e8a726f55362`（`tree` = `a62e55542133746906b7133d977942528793db8f`）；**实际施工基线 `${PF_SETUP_OID:?}` 与独立工作树 `${PF_WORKTREE:?}` 由 lead 冻结 setup 提交 S 后在派工时绑定**。
- Contract authority: `docs/engineering/plans/next-phase-20261224/PLAN.md`（§1–§2）

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：仅在 allowed_paths 内按冻结合同实现、写离线测试、留存命令证据与十节回执；不替代 lead 审签、独立审计或 gate；仅提交 `READY_FOR_REVIEW` 本地分支交付，不合入 `main`、不跑 `gate`、不 `push`）。

## Objective

按 `docs/engineering/plans/next-phase-20261224/PLAN.md` 实现离线、只读命令 `flow progress`：新增纯投影核心 `src/core/progress.ts`、只读命令模块 `src/commands/progress.ts`、在 `src/cli.ts` 做最小命令与帮助接线，并新增离线测试 `tests/progress.test.ts`。命令直接从仓库既有真实工程产物（计划索引或显式 `--plan`/`--tasks`、任务包、交付回执、lead 审查单、可选 `agent-runs.jsonl` 与只读 git HEAD）推算当前完成度、并行波次与当前/下一项/后续待办任务、最近审核单、未采纳审计回执与审核通过率，输出稳定 `--json` 与简洁文本，供 lead 在新回执/审查单到达时手动刷新 `dsh-genui` 进度面板。严禁新增人工维护的假进度文件，严禁硬编码任何任务 ID，不可可靠判断的项一律诚实返回 `unknown` 并说明原因。

## Allowed paths

- `src/core/progress.ts`（新增，纯投影与文本渲染，无 fs/child_process/网络/时钟副作用）
- `src/commands/progress.ts`（新增，只读扫描、参数校验、`PROGRESS_USAGE`、`runProgress`、`buildProgressReport`）
- `src/cli.ts`（唯一可改既有源码文件：仅最小注册 `progress` 命令、`help progress`、`USAGE` 与 Notes、`parseArgs` 回退，严禁改动既有命令文案或行为）
- `tests/progress.test.ts`（新增，>=22 个离线独立测试）
- `docs/engineering/evidence/PF-CLI-PROGRESS-01/**`（本任务证据与原始日志）
- `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md`（本任务十节回执）

## Forbidden paths

- 除 `src/cli.ts` 外的全部既有源码与测试：`src/core/{project-status,scorecard,scorecard-lead,scorecard-model,receipt,receipt-helper,frontmatter,task-package,review,agent-runs,delivery-check,task-preflight,evidence-manifest,exec-contract,authoring,authoring-source-evidence}.ts`、`src/commands/{project-status,scorecard,review,brief,dispatch,run,managed-job,task,check-return,delivery-check,task-preflight,evidence-manifest,exec-contract,receipt}.ts`、`src/tools/**`、全部既有 `tests/*.test.ts`。
- 禁止改动 `plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、本任务/审计任务包与任务书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不新增任何人工维护的假进度文件，不把具体任务 ID 硬编码进产品源码。
- 不修改 DSH UI、`dsh-genui`、`plugin/mcp-server.mjs`、`skills/**`，不新增 MCP 工具、后台定时器或守护进程。
- 不修改除 `src/cli.ts` 以外的任何既有源码或既有测试文件；若发现必须改动共享核心，立即停报 lead，不自行扩权。
- 不调用真实模型、网络或宿主服务，不新增 npm 依赖，不执行自动审批/派工/gate/commit/push。

## User-visible CLI contract (frozen in PLAN.md §2)

- 命令行语法：
  - `flow progress [--dir=<dir>] [--plan=<file-or-dir> | --tasks=<ID[,ID]>] [--review-scope=all|plan] [--review-limit=<n>] [--json]`
  - `flow progress --help` / `flow progress -h` / `flow help progress`
- 退出码：
  - `0`：合法只读投影完成（含部分/全部字段为 `unknown`/`partial` 或存在 `changes_requested`/`blocked` 任务）以及帮助输出；
  - `2`：用法/参数错误、`--plan` 与 `--tasks` 互斥冲突、非法 `--review-limit`/`--review-scope`/任务 ID、缺失或不可读/非 UTF-8 显式输入（无 stack trace；`--json` 下 stdout 单行错误信封且 stderr 严格为空）。
- 顶层 `--json` 契约：
  - `schemaVersion: 1`, `ok: true`, `command: "progress"`, `boundary: "read-only-progress-projection"`, `dir`, `asOf`（只读 git HEAD 或 `"unknown"`，绝无壁钟时间）, `worktreeDirty`（boolean 或 `null`）, `plan`（`state`, `source`, `file`, `reason`, `candidates`, `taskIds`）, `summary`（`plannedCount`, `completedCount`, `inReviewCount`, `inProgressCount`, `readyCount`, `pendingCount`, `changesRequestedCount`, `blockedCount`, `unknownCount`, `completionRate`, `nextParallel`）, `waves[]`, `current[]`, `next[]`, `upcoming[]`, `tasks[]`, `reviews`（`scope`, `limit`, `sameDateOrderNote`, `recent[]`, `unadoptedAuditReceipts[]`, `passRate`）, `diagnostics[]`。

## Work items

### C1. 纯核心、只读命令模块与 `src/cli.ts` 最小接线、帮助与错误契约

新增 `src/core/progress.ts`（纯函数无 IO/时钟）与 `src/commands/progress.ts`，导出 `PROGRESS_USAGE`、`runProgress`、`buildProgressReport`；在 `src/cli.ts` 仅做最小接入并保留全部既有命令/USAGE 零改动；完整处理帮助与 exit 2 错误矩阵（无 stack、`--json` stderr 空）。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01/C1-cli-and-contract.md`

### C2. 计划发现、8 态任务状态机与并行波次 / 当前 / 下一项投影

严格按 `PLAN.md §2.2–§2.3` 支持 `--tasks`、`--plan`（仅围栏外显式 `docs/engineering/tasks/<ID>.task.json` 引用）与零参可证明日期自动发现（冲突/无日期多候选/0 候选均 `unknown`）；基于真实 `.task.json`/`交付-*.md`/`审查-*.md`/可选 `agent-runs.jsonl` 推导 8 态、整批/成对审计覆盖与反向对齐、交接就绪条件、拓扑 `waves[]`、`current[]`、`next[]`、`upcoming[]` 与 `summary`；源码严禁硬编码具体任务 ID。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01/C2-plan-and-task-projection.md`

### C3. 最近审核单、未采纳审计回执、通过率 Fact 与只读确定性

严格按 `PLAN.md §2.4–§2.5` 扫描 `docs/engineering/review/审查-*.md`（`lstatSync` 跳符号链接、不猜无 frontmatter 散文结论、不靠 `mtime` 排序、准确区分 `known`/`partial`/`unknown` 通过率与 `unadoptedAuditReceipts`）；`asOf` 仅只读 git HEAD（`GIT_OPTIONAL_LOCKS=0`），无壁钟时间；重复运行逐字节相等且三路径前后全目录 SHA-256 快照证明零写入副作用。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01/C3-reviews-passrate-readonly.md`

### C4. 离线测试、先红后绿原件落仓、定向回归与 OP-008 独占全量门禁

新增 `tests/progress.test.ts`（>=22 个独立 test），把先红（exit 1）、后绿（exit 0）、定向 8 文件回归、`npm run typecheck`、`npm run docs:check` 及 OP-008 独占 `npm run check`（exit 0 + 进程采样）的完整原始日志持久保存至 `docs/engineering/evidence/PF-CLI-PROGRESS-01/`。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01/C4-tests-and-full-check.md`

### C5. 窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅含 allowed_paths 六类路径，无新依赖/符号链接/二进制，`git diff --check` exit 0；实跑 `task validate`、`task preflight`、`receipt check` 与 `delivery check --base=${PF_SETUP_OID:?}` 全 exit 0；提交十节回执（`READY_FOR_REVIEW`）与独立交付分支本地提交。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 纯核心 + 命令模块 + `src/cli.ts` 最小接线；帮助/参数/exit 2 无 stack/`--json` 空 stderr 合规；既有命令与 USAGE 零改动 | docs/engineering/evidence/PF-CLI-PROGRESS-01/C1-cli-and-contract.md |
| C2 | 三种计划来源（含并列/无日期 `unknown`）、8 态任务状态（含整批/成对审计传播与反向对齐）、拓扑并行波次、`current[]`/`next[]`/`upcoming[]` 与 `summary` 全部准确且零硬编码 ID | docs/engineering/evidence/PF-CLI-PROGRESS-01/C2-plan-and-task-projection.md |
| C3 | 审核单确定性排序（无 `mtime`）、`--review-scope`/`--review-limit`、未采纳审计回执、通过率 `known`/`partial`/`unknown` Fact、符号链接跳过、重复运行逐字节相等与三路径零写入 | docs/engineering/evidence/PF-CLI-PROGRESS-01/C3-reviews-passrate-readonly.md |
| C4 | `tests/progress.test.ts` >=22 test 覆盖全部正反例与真实 `next-phase-20261223` 只读冒烟；红→绿与全部日志落仓；定向回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 全 exit 0 | docs/engineering/evidence/PF-CLI-PROGRESS-01/C4-tests-and-full-check.md |
| C5 | 写集严格限于 allowed_paths，`git diff --check` 与 4 项机械自检全 exit 0，十节回执齐全仅标 `READY_FOR_REVIEW`，独立分支本地提交不碰 main/gate/push | docs/engineering/evidence/PF-CLI-PROGRESS-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅改 allowed_paths 六类路径；除 `src/cli.ts` 最小注册外不改任何既有源码、测试、plugin、skills 或计划文档。
- Transactions and side effects: `flow progress` 全程严格只读，执行 git 探测必设 `GIT_OPTIONAL_LOCKS=0` 与 `--no-optional-locks`，绝不写任何文件、锁或 `.git/index`。
- Idempotency and concurrency: 相同目录树多次运行 stdout 逐字节相等（无 `Date.now()`、无 `mtime` 排序）；全量 `npm run check` 按 OP-008 采样确认本机独占后运行。
- Rejection paths: 缺 lead 绑定 `PF_SETUP_OID` / `PF_WORKTREE` 或工作树非 clean 立即停报 BLOCKED；若发现必须改共享核心立即停报 lead，不越权。
- Red lines: 不新增人工假进度文件、不硬编码任务 ID、不静默猜测并列计划或无 frontmatter 审查单结论、不把 0 审核强行算 0%/100%、不碰 DSH UI/插件/MCP、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/commands + 兼容；builder + src/core + 测试；auditor + 证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 L-001、OP-002、OP-008；拒绝 OP-003、OP-009、OP-012。

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: `flow progress` 的全部状态与通过率判定须收口于单一纯模块 `src/core/progress.ts`，与既有 `frontmatter`/`receipt`/`agent-runs` 解析口径一致，并验证程序化入口与 CLI 子进程输出一致。
- Evidence: project ledger L-001；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: `flow progress --json` 供 lead 直接机读并驱动 GenUI 面板，正常输出、存在 `unknown` 项及 exit 2 报错时 stderr 必须严格为空，诊断全部入 JSON `diagnostics[]`。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=6 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 最终运行 `npm run check` 前须 `ps` 采样确认本机无其他测试进程并发，结果可复现。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### Rejected

- OP-003: linked worktree git hooks 安装路径经验；本任务严格只读，不操作 git hooks。
- OP-009: 封存临时锁文件与清单写入顺序经验；本任务严格只读，不写锁或清单文件。
- OP-012: 预算 reserve/begin/settle 生命周期经验；本任务不涉及运行预算闸。

## Document impact

- Note: 本任务仅新增只读进度投影核心/命令/离线测试及 `src/cli.ts` 内置帮助与路由注册；计划与设计口径已在 setup 阶段的 `docs/engineering/plans/next-phase-20261224/PLAN.md` 冻结，本任务不改 README、`docs/DESIGN.md`、`AGENTS.md`、`skills` 或 `plugin`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 allowed_paths 以外任何路径（除 `src/cli.ts` 最小接入外不碰任何既有源码/测试/计划/审查/plugin/skills）。
- [ ] 严禁新增人工维护的假进度文件，严禁在源码中硬编码具体任务 ID 或批次名。
- [ ] 严禁静默猜测并列/无日期计划目录、严禁从无 frontmatter 审查单正文猜结论、严禁把 0 决定审核单算成 0% 或 100%、严禁依赖 `mtime` 或输出壁钟时间。
- [ ] 严禁在 `flow progress` 中写入任何文件/锁/`.git/index`，严禁跟随符号链接越出目录，严禁调用真实模型/网络/宿主或新增依赖。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交；不自称 `ACCEPTED`、不改 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_SETUP_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_SETUP_OID:?}`。
- Unit/integration: 先红（实现前 `node --test tests/progress.test.ts` exit 1）→ 后绿（exit 0，>=22 tests，日志原件落仓）；定向 8 文件回归 + OP-008 独占 `npm run check`（exit 0）。
- Negative cases: `--plan`+`--tasks` 冲突、未知/重复/空 flag、坏 `--review-limit`/`--review-scope`/任务 ID、缺 `--dir`/`--plan`/`--tasks` 对应 `.task.json`、非 UTF-8 → exit 2 无 stack 且 `--json` 空 stderr；并列/无日期/0 引用计划、环依赖、坏回执、同日冲突审查、无 frontmatter 审查、0 审核分母 → `unknown`/`partial`；符号链接跳过；三路径零写入。
- Unverified: `dsh-genui` `render_ui(panel: true)` 实际宿主渲染（属展示层，本任务只验证 CLI 数据产出）；真实模型/网络/跨平台 OS 行为未验证。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: high
- Basis: 参考近期同类只读 CLI 命令规模：新增纯核心、只读命令模块、`src/cli.ts` 最小注册与 >=22 离线测试，全离线无真实模型。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否审签 `PF-CLI-PROGRESS-01` 与成对审计任务 `PF-CLI-PROGRESS-01-AUD`，冻结 setup 提交 S 并按 `PLAN.md` 口径派工？
- options: A（签收并冻结 setup S 后派发 `PF-CLI-PROGRESS-01`；交付后再绑定 D/S 派发 `PF-CLI-PROGRESS-01-AUD`）/ B（调整 `PLAN.md` 中的计划自动发现、审核单分母或字段口径后再签收）
- recommendation: A：零新增假进度文件、零硬编码 ID、与现有任务/回执/审查单无缝衔接，并诚实输出 `unknown`，可直接支撑 lead 刷新 GenUI 进度面板。
- consequence: 签收仅授权离线实现与交付 `READY_FOR_REVIEW`，不等于已验收或放行合入 `main`；须经独立审计 `PF-CLI-PROGRESS-01-AUD` 验收后由 lead 裁决。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（纯核心、只读命令与 `src/cli.ts` 最小接线）

- 判据：C1
- 执行角色：builder（可写，仅 `src/core/progress.ts`、`src/commands/progress.ts`、`src/cli.ts`）
- 工具：文件编辑、`node src/cli.ts`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/PLAN.md` §1–§2、`src/cli.ts`
- 精确命令或发现方法：`node src/cli.ts help`、`node src/cli.ts help progress`、`node src/cli.ts progress --help`、`node src/cli.ts progress --plan=a --tasks=b --json`、`git diff -- src/cli.ts`
- 预期退出码：帮助全部 exit 0；错参/冲突 exit 2
- 关键输出：`USAGE` 含 `flow progress` 且既有命令文案零改动；错参 `--json` stdout 为单行 JSON 且 stderr 为空、无 stack
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01/C1-cli-and-contract.md`
- 失败时如何记/停：若发现需改其他既有源码文件，立即停报 lead，不越权修改

### C2 执行路线（计划发现、8 态任务状态与并行波次投影）

- 判据：C2
- 执行角色：builder
- 工具：`node --test`、临时目录与临时 git 仓、`node src/cli.ts progress`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/PLAN.md` §2.2–§2.3、`src/core/progress.ts`、`src/commands/progress.ts`
- 精确命令或发现方法：`node --test tests/progress.test.ts` 并在仓库根只读实跑 `node src/cli.ts progress --plan=docs/engineering/plans/next-phase-20261223 --json`
- 预期退出码：均 exit 0
- 关键输出：全生命周期状态迁移准确；并列/无日期/0 引用计划返回 `plan.state="unknown"`；真实 `next-phase-20261223` 输出 6/6 完成且源码无硬编码 ID
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01/C2-plan-and-task-projection.md`
- 失败时如何记/停：状态或依赖推导与 `PLAN.md` 不一致时立即修正，不篡改口径

### C3 执行路线（最近审核单、通过率 Fact 与只读确定性）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、临时目录与符号链接/mtime 夹具
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/PLAN.md` §2.4–§2.5
- 精确命令或发现方法：在 `tests/progress.test.ts` 中构造不同 `mtime` 与不同 `YYYY-MM-DD` 的 `审查-*.md`、缺 frontmatter 审查单、未采纳 `AUDITED` 回执、符号链接、重复运行与三路径目录 SHA-256 快照测试；执行 `node --test tests/progress.test.ts`
- 预期退出码：测试 exit 0
- 关键输出：排序不受 `mtime` 影响；缺 frontmatter → `partial`/`unknown`；0 决定 → `unknown`；重复运行 stdout 逐字节相等；前后目录 SHA-256 全等
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01/C3-reviews-passrate-readonly.md`
- 失败时如何记/停：发现任何写入副作用或非确定性字段（如壁钟时间）立即修复

### C4 执行路线（先红后绿落仓、定向回归与 OP-008 独占全量门禁）

- 判据：C4
- 执行角色：builder
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/progress.test.ts` 及 7 个既有回归测试文件
- 精确命令或发现方法：实现前跑 `node --test tests/progress.test.ts` 保存首红日志至 `docs/engineering/evidence/PF-CLI-PROGRESS-01/C4-red-initial.log`（exit 1）→ 实现后同命令转绿保存至 `C4-green.log`（exit 0，>=22 tests）；再跑定向 8 文件回归、`npm run typecheck`、`npm run docs:check`；最后按 OP-008 先 `ps` 确认 0 并发测试进程后独占运行 `npm run check` 并保存全部日志至证据目录
- 预期退出码：首红 exit 1；其余全部 exit 0
- 关键输出：测试总数、通过数、0 fail、duration 与进程采样记录全部落仓
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01/C4-tests-and-full-check.md`
- 失败时如何记/停：遇并发先等独占重跑；遇真实回归停修不弱化断言

### C5 执行路线（写集核对、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与本任务十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md --base=${PF_SETUP_OID:?} --json`；全部通过后独立分支本地提交
- 预期退出码：全部 exit 0
- 关键输出：仅 allowed_paths 六类路径，0 error，回执 `READY_FOR_REVIEW` 与交付提交 OID
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检报错立即修正

### 冻结长输入记录

无（口径权威为 setup 冻结文件 `docs/engineering/plans/next-phase-20261224/PLAN.md`；无额外外部长脚本）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md
- Hand off: commit locally on the delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require a passing `delivery check` / `check-return` against the lead-frozen setup baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, commands and exit codes, unverified items, deviations
