---
title: Task Brief - PF-CLI-PROGRESS-01-AUD
doc_type: task_brief
status: prepared
owner: auditor-cli-progress-01
last_verified: 2026-12-24
verified_against: bb8bc672c55b7d4cdb71a1672ea2e8a726f55362
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-PROGRESS-01-AUD/v1
  content_sha256: 56a0255e64ddbaeec4dd5cc14fc073be251cbf7b65b2c3462f5c337b7e8e5204
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-CLI-PROGRESS-01-AUD · 只读离线进度概览汇总 CLI 独立只读审计（`flow progress`）

## Task facts

- Task ID: `PF-CLI-PROGRESS-01-AUD`（暂定，待 lead 审签冻结；与 `PF-CLI-PROGRESS-01` 同批交付审签）
- Role: `auditor`（独立只读，独立于 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Drafting observation baseline H: `main` = `bb8bc672c55b7d4cdb71a1672ea2e8a726f55362`（`tree` = `a62e55542133746906b7133d977942528793db8f`）
- **派审前必须由 lead 显式绑定（本任务书起草时有意留空占位，严禁编造 SHA）**：
  - 被审交付提交 OID：`${PF_PROGRESS_D_OID:?}`（40 位完整 SHA）
  - 被审交付树 OID：`${PF_PROGRESS_D_TREE:?}`（`D^{tree}` 40 位完整 SHA）
  - 对应冻结 setup 基线 OID：`${PF_PROGRESS_S_OID:?}`（40 位完整 SHA）
  - 干净只读被审工作树绝对路径：`${PF_PROGRESS_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_PROGRESS_AUD_SETUP_OID:?}`（lead 冻结审计前基线）

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净候选树上复跑真实命令收集一手证据，不抄 builder 自述、不改实现与旧证据、不替 lead 裁决或执行 `gate`/`merge`/`push`，仅输出审计回执与审计证据，结论严格三选一）。

## Objective

对 `PF-CLI-PROGRESS-01`（`flow progress` 只读离线进度概览汇总 CLI）在候选交付提交 D 上执行完整、独立的只读审计：核验对象绑定与边界、独立实跑全部正反例与多时刻生命周期、验证诚实 `unknown` 口径与审核通过率、确认只读零写入与重复运行确定性、复核 `src/cli.ts` 最小变更与既有守卫回归、核对红→绿落仓原件并在干净 D 树上按 OP-008 独占实跑完整 `npm run check`（真实 exit 0），最终出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-AUD.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/**`

## Forbidden paths

- 仓库全部源码、测试、工具、插件、技能与配置：`src/**`、`tests/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`。
- 全部历史与被审文档：`docs/engineering/{plans,review,ledger,experience,audit}/**`、`docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json`、`docs/engineering/tasks/任务书-PF-CLI-PROGRESS-01.md`、`docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md`、`docs/engineering/evidence/PF-CLI-PROGRESS-01/**`、本审计任务包/任务书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何实现源码、测试、配置、计划文档或 builder 旧证据/回执。
- 不调用真实模型、网络或执行 DSH 宿主 GenUI 实际渲染测试。
- 不执行 `git commit`、`merge`、`gate` 或 `push`；裁决权归 lead。

## Work items

### C1. 派审对象绑定、祖先链、工作树干净性与 CLI 入口边界复核

实跑只读 git 命令核验 lead 绑定的 `D`、`D^{tree}`、`S`、祖先链、工作树 clean 与 `main` 未提前合并；复核 `help` / `help progress` / `progress --help` / `-h` 及 `boundary: "read-only-progress-projection"` 与非 DSH UI 边界；缺任一绑定或对象不符立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C1-binding-and-boundary.md`

### C2. 独立实跑正向与多时刻生命周期场景复验

读 `src/core/progress.ts` 与 `src/commands/progress.ts`（核查无硬编码 ID、无壁钟、无 `mtime` 排序、无假进度文件），并在临时目录经 D 真实 `node src/cli.ts progress` 子进程独立复跑 6 时刻多波次并行批次、2 任务成对批次（含反向对齐与 `CHANGES_REQUESTED`/`BLOCKED`）、`--tasks`/`--plan`/零参发现，以及 D 仓真实 `next-phase-20261223` 只读实跑（核对 6/6 完成）。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C2-lifecycle-and-projection.md`

### C3. 独立复跑负例、诚实 `unknown` 口径、审核通过率与只读零副作用

独立构造并实跑：0 候选/无日期多候选/同日并列/0 引用计划 → `plan.state="unknown"`；环依赖/坏任务包/坏回执/同日冲突审查/计划外未决依赖 → `unknown`；反转 `mtime` 证实排序仅靠可证明日期；`--review-scope=all|plan`、`--review-limit`、缺 frontmatter → `partial`/`unknown`、0 决定 → `unknown`（非 0/NaN）、未采纳 `AUDITED` 回执不重复计分母；符号链接跳过；exit 2 错参/输入矩阵（无 stack 且 `--json` stderr 空）；重复运行逐字节相等且三路径全目录 SHA-256 快照证明零写入。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C3-negatives-passrate-readonly.md`

### C4. `src/cli.ts` 最小变更与既有守卫/命令回归独立复验

逐行读 `git diff S D -- src/cli.ts` 确认最小非破坏接线；独立复跑 8 个既有守卫/CLI/状态测试文件全部 exit 0，并抽测既有命令在 S 与 D 上行为一致。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C4-regression-and-guards.md`

### C5. builder 测试与红→绿落仓原件核查 + 干净 D 树独占全量 `npm run check`

核查 `tests/progress.test.ts` 断言强度与 D 内 `docs/engineering/evidence/PF-CLI-PROGRESS-01/` 持久保存的红→绿原始日志；在干净 D 工作树实跑 `tests/progress.test.ts`、`npm run typecheck`、`npm run docs:check` 及 OP-008 独占全量 `npm run check`（真实 exit 0 + 进程采样 + 跑后仍 clean）。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C5-tests-and-exclusive-full-check.md`

### C6. 写集纯净、双侧机械自检与严格三选一结论

独立核对 `git diff --name-status --no-renames S D` 与 `git diff --check S D`，确认仅含 builder `allowed_paths` 且无二进制/符号链接/新依赖；复跑 builder 4 项机械自检并完成本审计自身对 `${PF_PROGRESS_AUD_SETUP_OID:?}` 的机械自检；按规则出具严格三选一结论与限制清单。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C6-scope-receipts-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | lead 绑定 `D`/`D^{tree}`/`S`/worktree 核验成立、clean 且 `main` 未提前合并；`help`/`--help` 与边界宣示合规 | docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C1-binding-and-boundary.md |
| C2 | 独立 harness 实跑多波次 6 时刻、2 任务成对批次、三种计划来源与真实 `next-phase-20261223` 冒烟全部一致，源码无硬编码 ID | docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C2-lifecycle-and-projection.md |
| C3 | 独立复跑全部负例、`unknown`/通过率/无 `mtime` 排序、符号链接跳过、exit 2 无 stack/`--json` 空 stderr、重复运行一致与三路径零写入 | docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C3-negatives-passrate-readonly.md |
| C4 | `src/cli.ts` diff 最小且无破坏，8 个既有守卫与回归测试全 exit 0，抽测旧命令与 S 行为等价 | docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C4-regression-and-guards.md |
| C5 | builder 断言与落仓红→绿日志核验无误；干净 D 树独立跑新测、`typecheck`、`docs:check` 与 OP-008 独占 `npm run check` 全 exit 0 | docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C5-tests-and-exclusive-full-check.md |
| C6 | 写集纯净无越界/二进制/符号链接/新依赖，双侧机械自检通过，严格三选一结论及限制条款完整 | docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C6-scope-receipts-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C6 全部 `met`、无任何 P0/P1 Finding、干净 D 树独立独占 `npm run check` 真实 exit 0、零写入副作用与零越界写集。**必须明示的限制**：仅验收离线本地只读 CLI 数据汇总能力；未验证 DSH 宿主 `dsh-genui` `render_ui(panel: true)` 真实界面渲染、未调用真实模型/网络/凭据、未覆盖其他 OS/Node 版本或超大仓性能；本审计结论不替代 `gate`、`merge` 或 `push`。
- **`CHANGES_REQUESTED`**（必须退修条件，命中任一即退修）：任一核心口径违背（如静默猜测并列计划、从无 frontmatter 散文猜结论、0 审核错算 0%/100%、依赖 `mtime`/壁钟、硬编码任务 ID）；任一路径产生文件或 `.git/index` 写入副作用；`--json` 下 stderr 非空或泄露堆栈；写集越界或破坏既有命令/守卫测试；builder 红→绿原件缺失未落仓；干净 D 树独占 `npm run check` 非 0。
- **`BLOCKED`**（必须阻塞条件）：lead 派审前未完整绑定 `D`/`D^{tree}`/`S`/worktree/`AUDIT_SETUP_BASE`、对象不可读/血缘断裂、工作树非 clean、`main` 已被提前污染、或运行环境无法完成只读复核。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审计角色；仅写 `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-AUD.md` 与 `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/**`，绝不碰源码/测试/旧证据。
- Transactions and side effects: 所有独立复现夹具仅建在系统临时目录（如 `/tmp` / `os.tmpdir()`），绝不修改被审工作树 D。
- Idempotency and concurrency: C5 独占 `npm run check` 严格执行 OP-008 进程采样，确认零并发后再跑。
- Rejection paths: 缺 lead 绑定或对象/工作树异常立即报 `BLOCKED`，不私自替代目标提交。
- Red lines: 不抄 builder 结论代替独立实跑、不帮修代码、不放水退修条件、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + 证据；builder + src/core + 测试；builder + src/commands + 兼容；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-002、L-001；拒绝 OP-003、OP-006、OP-009、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 独立独占全量 `npm run check` 必须先做 `ps` 采样确认独占并记录采样窗口。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: C3 独立核验 `flow progress --json` 全路径 stderr 严格为空。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=6 --json`

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: C2/C3 独立比对 CLI 输出与底层真实任务包、回执、审查单事实，防止口径漂移。
- Evidence: project ledger L-001；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### Rejected

- OP-003: git hooks 安装路径经验；本审计只读不操作 hooks。
- OP-006: 任务包 `doc_impact` 字段设计经验；本审计仅复核不新增字段。
- OP-009: 封存临时锁与清单顺序经验；本审计不执行封存写入。
- OP-012: 预算 reserve/begin 生命周期经验；本审计不涉及预算闸。

## Document impact

- Note: 独立只读审计任务，仅输出本审计回执与审计证据，不修改代码、计划或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何实现源码、测试、计划文档、旧任务或 builder 证据/回执。
- [ ] 严禁在缺 lead 绑定 `D`/`S`/worktree/`AUDIT_SETUP_BASE` 时猜测或借用 `main` 替代 D。
- [ ] 严禁抄写 builder 自述代替独立命令实跑，严禁在存在并发测试进程时采信全量 check。
- [ ] 严禁漏检只读零写入快照、无 `mtime` 排序、无硬编码 ID、`unknown` 诚实口径或红→绿落仓原件。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁自代 lead 裁决。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: 绑定对象 git 校验、`git diff --name-status --no-renames S D`、`git diff --check S D`、源码静态审查、`npm run typecheck`、`npm run docs:check`、双侧 `task validate`/`receipt check`/`check-return`/`delivery check`。
- Unit/integration: 临时目录独立 harness 实跑 `node src/cli.ts progress` 正反例与真实 `next-phase-20261223` 冒烟；8 个既有守卫测试 + `tests/progress.test.ts` + OP-008 独占全量 `npm run check`（真实 exit 0）。
- Negative cases: 并列/无日期/0 引用计划、坏输入/环依赖/冲突审查、反转 `mtime`、缺 frontmatter/0 决定通过率、符号链接、exit 2 矩阵无 stack/`--json` 空 stderr、三路径前后目录 SHA-256 零写入。
- Unverified: DSH 宿主 GenUI 实际界面渲染、真实模型/网络、非当前 OS/Node 版本与超大仓性能。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 单功能只读 CLI + 最小 `src/cli.ts` 接线独立审计，含独立 harness 正反例复跑、既有守卫回归、独占全量 check 与写集/回执核查。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否将本审计任务 `PF-CLI-PROGRESS-01-AUD` 与 `PF-CLI-PROGRESS-01` 同批审签，并在 `PF-CLI-PROGRESS-01` 交付提交 D 后由 lead 绑定 `D`/`S`/worktree/`AUDIT_SETUP_BASE` 派审？
- options: A（同批审签入 setup S；待 builder 交付 D 后由 lead 显式绑定对象并派独立只读审计席执行）/ B（调整 C1–C6 审计判据或验收口径后再签收）
- recommendation: A：同批签收、先写清判据再施工可避免事后补审计口径；所有 D/S 均保持未绑定占位，零造假。
- consequence: 审签本审计包仅确立验收标准，不代表已派审或通过；实际结论须待独立审计席在干净 D 树实跑后出具。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（派审对象绑定与 CLI 入口边界）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_PROGRESS_WORKTREE:?}`（审计记录写入主仓库审计证据目录）
- 输入：lead 派审绑定的 `${PF_PROGRESS_D_OID:?}`、`${PF_PROGRESS_D_TREE:?}`、`${PF_PROGRESS_S_OID:?}`、`${PF_PROGRESS_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_PROGRESS_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_PROGRESS_WORKTREE:?}" merge-base --is-ancestor "${PF_PROGRESS_S_OID:?}" "${PF_PROGRESS_D_OID:?}"`、`git -C "${PF_PROGRESS_WORKTREE:?}" status --porcelain`、`node src/cli.ts help`、`node src/cli.ts help progress`、`node src/cli.ts progress --help`、`node src/cli.ts progress -h`
- 预期退出码：全部 exit 0
- 关键输出：HEAD/tree/祖先链完全一致、工作树 clean、`main` 未提前包含 D、帮助与边界明示准确
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C1-binding-and-boundary.md`
- 失败时如何记/停：缺任一绑定、OID 不符、血缘断裂或工作树非 clean 立即停报 `BLOCKED`

### C2 执行路线（多时刻生命周期与真实批次独立复跑）

- 判据：C2
- 执行角色：auditor（只读；临时夹具仅建系统 tmpdir）
- 工具：文件读取、`node` 独立验证脚本、D 树 `node src/cli.ts progress`
- 工作目录：`${PF_PROGRESS_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/PLAN.md` §2、`src/core/progress.ts`、`src/commands/progress.ts`
- 精确命令或发现方法：静态审查源码无硬编码 ID/壁钟/`mtime`，并编写只读独立脚本（落盘至 `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/`）经子进程实跑 6 时刻并行批次、2 任务成对批次、三种计划来源及真实 `docs/engineering/plans/next-phase-20261223`
- 预期退出码：独立脚本与真实命令全部 exit 0
- 关键输出：全部字段与 `PLAN.md` §2 逐项一致；`next-phase-20261223` 准确输出 6/6 完成
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C2-lifecycle-and-projection.md`
- 失败时如何记/停：任一时刻计算错误或存在硬编码 ID 即记 P1 Finding 并退修

### C3 执行路线（负例、诚实 `unknown`、审核通过率与零写入快照）

- 判据：C3
- 执行角色：auditor（只读；临时夹具仅建系统 tmpdir）
- 工具：`node` 独立验证脚本、D 树 `node src/cli.ts progress`
- 工作目录：`${PF_PROGRESS_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/PLAN.md` §2.2–§2.5
- 精确命令或发现方法：独立脚本覆盖计划歧义/0 引用、环依赖/坏文件/同日冲突审查、反转 `mtime`、`--review-scope`/`--review-limit`、缺 frontmatter 与 0 决定通过率、未采纳审计回执、符号链接跳过、exit 2 矩阵、重复运行逐字节比较及三路径全目录 SHA-256 快照
- 预期退出码：独立脚本 exit 0（其中错参/坏输入子进程真实 exit 2，合法含 `unknown` 子进程真实 exit 0）
- 关键输出：全部负例与边界准确、`--json` stderr 为空、前后目录 SHA-256 完全一致
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C3-negatives-passrate-readonly.md`
- 失败时如何记/停：任一静默猜测、写入副作用或 stderr/堆栈泄漏即记 P1 Finding 并退修

### C4 执行路线（`src/cli.ts` 最小变更与既有守卫回归）

- 判据：C4
- 执行角色：auditor（只读）
- 工具：`git`、`node --test`
- 工作目录：`${PF_PROGRESS_WORKTREE:?}`
- 输入：`${PF_PROGRESS_S_OID:?}` 与 `${PF_PROGRESS_D_OID:?}`
- 精确命令或发现方法：`git -C "${PF_PROGRESS_WORKTREE:?}" diff "${PF_PROGRESS_S_OID:?}" "${PF_PROGRESS_D_OID:?}" -- src/cli.ts`、`node --test tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/run-evidence-runner.test.ts tests/run-budget-evidence-runner.test.ts tests/e1-four-entry.test.ts tests/fixed-layout-custody.test.ts tests/project-status.test.ts`
- 预期退出码：全部 exit 0
- 关键输出：diff 仅含 `progress` 最小接线；8 个既有守卫测试全绿且 0 fail
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C4-regression-and-guards.md`
- 失败时如何记/停：任一守卫回归或破坏既有命令即记 P1 Finding 并退修

### C5 执行路线（测试质量、红→绿原件核查与 OP-008 独占全量 `npm run check`）

- 判据：C5
- 执行角色：auditor（只读）
- 工具：文件读取、`node --test`、`npm`、`ps`、`git`
- 工作目录：`${PF_PROGRESS_WORKTREE:?}`
- 输入：D 内 `tests/progress.test.ts` 与 `docs/engineering/evidence/PF-CLI-PROGRESS-01/`
- 精确命令或发现方法：核读 `tests/progress.test.ts` 与落仓红→绿日志；实跑 `node --test tests/progress.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 采样 `ps` 确认本机 0 并发测试进程后独占运行一次 `npm run check`，跑后复查 `git status --porcelain`
- 预期退出码：全部 exit 0
- 关键输出：测试总数、通过数、0 fail、duration、进程采样记录与跑后 clean 证明
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C5-tests-and-exclusive-full-check.md`
- 失败时如何记/停：红→绿原件未落仓、全量 check 非 0 或存在并发污染均不得放行

### C6 执行路线（写集纯净、双侧机械自检与三选一结论）

- 判据：C6
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 D 写集用 `${PF_PROGRESS_WORKTREE:?}`）
- 输入：`${PF_PROGRESS_S_OID:?}`、`${PF_PROGRESS_D_OID:?}`、`${PF_PROGRESS_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_PROGRESS_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_PROGRESS_S_OID:?}" "${PF_PROGRESS_D_OID:?}"`、`git -C "${PF_PROGRESS_WORKTREE:?}" diff --check "${PF_PROGRESS_S_OID:?}" "${PF_PROGRESS_D_OID:?}"`；在 D 复跑 builder 的 `task validate`/`task preflight`/`receipt check`/`delivery check --base=${PF_PROGRESS_S_OID:?}`；在主仓对本审计回执运行 `task validate`、`receipt check`、`check-return --base=${PF_PROGRESS_AUD_SETUP_OID:?}`
- 预期退出码：全部 exit 0
- 关键输出：写集全在 builder `allowed_paths`，双侧机械校验 0 error，三选一结论与限制清单明确
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C6-scope-receipts-verdict.md`
- 失败时如何记/停：写集越界或机械自检失败即退修，不放行

### 冻结长输入记录

无（口径权威为 setup 冻结文件 `docs/engineering/plans/next-phase-20261224/PLAN.md`；无额外外部长脚本）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-AUD.md
- Hand off: read-only audit (`requireCommit=false`); do not modify implementation/tests/old evidence, do not run gate, commit, merge or push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_PROGRESS_AUD_SETUP_OID:?}`
- Report back: verdict, per-criterion table (C1–C6), Findings (P0/P1/P2), exact commands and exit codes, limitations and unverified items
