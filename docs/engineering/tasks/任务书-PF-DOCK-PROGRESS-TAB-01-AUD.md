---
title: Task Brief - PF-DOCK-PROGRESS-TAB-01-AUD
doc_type: task_brief
status: prepared
owner: auditor-dock-progress-tab-01
last_verified: 2026-12-24
verified_against: d503b271631c7b7622196a3ef07a7b917fbd5ca9
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-DOCK-PROGRESS-TAB-01-AUD/v1
  content_sha256: 05520b7d18868b0e8079284fc49dd99ab972cdc56a3c7d1d5a52e256ec879116
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-DOCK-PROGRESS-TAB-01-AUD · DSH 路由配置 Dock 面板双 Tab 进度整合独立只读审计

## Task facts

- Task ID: `PF-DOCK-PROGRESS-TAB-01-AUD`（正式定名，待 lead 审签迁入；与实现任务同批审签）
- Role: `auditor`（独立只读，独立于 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Drafting observation baseline H: `main` = `d503b271631c7b7622196a3ef07a7b917fbd5ca9`（`tree` = `b5d2415a0d789e282152c2cf68cabdb666e2ec44`）
- **派审前必须由 lead 显式绑定（起草时留空占位，严禁编造 SHA）**：
  - 被审交付提交 OID：`${PF_DOCK_D_OID:?}`（40 位完整 SHA）
  - 被审交付树 OID：`${PF_DOCK_D_TREE:?}`（`D^{tree}` 40 位完整 SHA）
  - 冻结 setup 基线 OID：`${PF_DOCK_S_OID:?}`（40 位完整 SHA）
  - 干净只读被审工作树绝对路径：`${PF_DOCK_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_DOCK_AUD_SETUP_OID:?}`

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净 D 树复跑命令取一手证据，不抄 builder 自述、不改实现与旧证据、不跑 `gate`/`commit`/`merge`/`push`，严格出具三选一结论交 lead 裁决）。

## Objective

对 `@local/dsh-pf-route-config` 双 Tab 只读进度整合交付提交 D 执行独立只读审计：核验绑定与方案 A1 静态安全红线（`execFile shell:false`、零写盘、无动态导入、严格显式路径无 `cwd` 回退、原 4 文件保持零 `child_process` 禁令、`src/service.js`/`src/routing.js` 零改动）；独立实跑 Host 进度服务与 `GET /pf-route-config/progress` 全部正反例及零写入快照；逐行审查 `client.js` 双 Tab、标题「PF 模型路由与进度」、折叠头不阻塞路由、`unknown`/`partial` 诚实展示与路由写态隔离；复跑插件 5 套测试与干净 D 树 OP-008 独占根仓 `npm run check`（真实 exit 0）；核对写集与双侧机械自检，出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-AUD.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/**`

## Forbidden paths

- 全部插件、源码、测试、工具、技能与配置：`dsh-pf-route-config/**`、`src/**`、`tests/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`。
- 全部历史与被审文档：`docs/engineering/{plans,review,ledger,experience,audit}/**`、被审实现任务包·书·回执·证据、本审计任务包·书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何插件代码、主仓源码、测试、文档或 builder 旧证据/回执。
- 不执行真实 DSH `0.3.0-rc.3` 浏览器宿主安装与视觉实测（留作隔离 profile 联调并写入限制）。
- 不调用真实模型/网络，不执行 `git commit`、`merge`、`gate` 或 `push`。

## Work items

### C1. 派审对象绑定、祖先血缘、干净树与方案 A1 静态安全红线审查

独立核验 lead 绑定的 `D`/`D^{tree}`/`S`/worktree 成立、clean 且 `main` 未提前合并；核查 `src/service.js`/`src/routing.js`/`package.json`/`cordis.patch.yml`/`src/`/`tests/` 零 diff；核查原 4 JS 零 `child_process`/`src/cli.ts`/存储；核查 `src/progress-service.js` 仅异步 `execFile(shell:false)`、无写盘、无动态导入、无隐式回退、无 `ctx.tools`；核查 `client.js` 零轮询与零硬编码 ID；缺绑定立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C1-binding-and-security.md`

### C2. Host 进度服务与 `GET /pf-route-config/progress` 独立实跑复验

在系统临时目录编写并执行独立复现脚本，经 D 树真实复跑：临时仓 + 真实 `flow progress --json` 全状态白名单投影且无绝对路径泄露；`PF_PROGRESS_PROJECT_DIR`/`PF_PROGRESS_CLI_ENTRY` 缺失（`PROGRESS_DIR_MISSING`/`PROGRESS_CLI_MISSING`）与不安全路径返回 503；非 GET 返回 405+`Allow: GET`；非法 query 返回 400；鉴权负例返回 401/403；并发合并与子进程失败/超时/坏 JSON 脱敏 502/504；前后全目录 SHA-256 快照证明零写入。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C2-host-endpoint-repro.md`

### C3. Client 双 Tab 契约、折叠头约束与路由写态隔离逐行审查

逐行审 `client.js`、`locale/*.json`、`README.md`、`docs/DETAIL.md` diff：确认标题「PF 模型路由与进度」、默认路由 Tab、挂载不拉进度、折叠头仅成功加载后追加且错误不阻塞路由、`unknown`/`partial` 诚实呈现、切 Tab 不误触保存/撤回或不暴露内存 token、`Escape` 两 Tab 安全、中英文与文档一致。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C3-client-tab-and-isolation.md`

### C4. 插件全套回归与语法检查独立复跑

在干净 D 工作树独立跑 5 份插件 JS `node --check` 与 5 份插件测试（`bundle`/`routing`/`service`/`progress-service`/`host-progress-endpoint`），全部 exit 0 且 0 fail。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C4-plugin-regression.md`

### C5. builder 测试与红→绿落仓原件核查 + 干净 D 树 OP-008 独占全量门禁

核查新增测试断言强度与 D 提交树内红→绿原始日志持久落仓；独立实跑 `npm run typecheck`、`npm run docs:check` 及 OP-008 独占根仓 `npm run check`（pre/mid/post `ps` 采样，真实 exit 0，跑后 clean）。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-tests-and-exclusive-full-check.md`

### C6. 写集纯净、双侧机械自检与严格三选一结论

独立核对 `git diff --name-status --no-renames S D` 与 `git diff --check S D` 仅含 builder 12 类允许路径（含 DOC-01）；复跑 builder 四项机械自检与本审计自身对 `${PF_DOCK_AUD_SETUP_OID:?}` 的机械自检；出具严格三选一结论与完整限制条款。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C6-scope-receipts-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `D`/`D^{tree}`/`S`/worktree 绑定成立且 clean；受保护文件零 diff；方案 A1 静态安全红线全部通过 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C1-binding-and-security.md |
| C2 | 独立脚本实跑 Host 服务与 `GET /progress` 全正反例（503/405/400/401/403/502/504、脱敏、并发合并、真实 CLI 零写入）全通过 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C2-host-endpoint-repro.md |
| C3 | `client.js` 双 Tab、标题、折叠头不阻塞路由、`unknown`/`partial` 诚实展示、路由写态与 `Escape` 隔离、文案/文档逐行合规 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C3-client-tab-and-isolation.md |
| C4 | 5 份插件 JS `node --check` 与 5 份插件离线测试（含未改动 `routing`/`service`）全 exit 0 且 0 fail | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C4-plugin-regression.md |
| C5 | builder 断言与落仓红→绿日志核验无误；干净 D 树 `typecheck`/`docs:check` 与 OP-008 独占根仓 `npm run check` 全 exit 0 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-tests-and-exclusive-full-check.md |
| C6 | 写集仅 12 类允许路径且无新依赖/二进制/符号链接，双侧机械自检通过，严格三选一结论与限制完整 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C6-scope-receipts-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C6 全 `met`、无 P0/P1、插件 5 套测试与干净 D 树独立独占根仓 `npm run check` 均真实 exit 0、零安全越界与零写集越界。**必须明示的限制**：仅完成离线逻辑、安全边界与真实 CLI 子进程集成验收；尚未在真实 DSH `0.3.0-rc.3` 浏览器宿主隔离 profile 中做可视化渲染、明暗主题与点击联调（须由 lead 隔离安装实测确认）；未覆盖真实模型/网络/其它 OS；本审计不替代 `gate`、`merge` 或 `push`。
- **`CHANGES_REQUESTED`**（必须退修条件）：出现命令注入风险（`exec`/shell）、动态 ESM 导入内部模块、隐式回退 `cwd`、泄露宿主机绝对路径、改动 `src/service.js`/`src/routing.js` 或主仓源码、鉴权或 405 只读缺口、引入定时器轮询/浏览器存储、挂载自动拉取阻塞路由、把 `unknown` 渲染为 `0/0`/`0%`、切 Tab 误触写操作、红→绿原件未落仓、写集越界或全量 check 非 0。
- **`BLOCKED`**（必须阻塞条件）：缺 lead 绑定 `D`/`D^{tree}`/`S`/worktree/`AUDIT_SETUP_BASE`、血缘断裂、工作树非 clean、`main` 已被提前合并或环境不可测。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审计角色；仅写本审计回执与 `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/**`，绝不碰源码/插件/测试/旧证据。
- Transactions and side effects: 独立复现临时仓仅建在系统 tmpdir，绝不修改被审工作树 D。
- Idempotency and concurrency: C5 按 OP-008 做 pre/mid/post `ps` 采样确认零外部并发后再独占跑全量 check。
- Rejection paths: 缺 lead 绑定或对象/工作树异常立即报 `BLOCKED`，不私自替代目标提交。
- Red lines: 不抄 builder 自述代替实跑、不帮修代码、不放水退修条件、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + 证据；builder + src/core + 测试；builder + src/commands + 兼容；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-002、L-001；拒绝 OP-003、OP-006、OP-009、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 独立独占全量 `npm run check` 必须完整保留 pre/mid/post `ps` 采样与真实 exit 0 原件。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: C2 独立验证进度端点与既有 `/state` 通道在异常/未知场景下均返回纯净 JSON 且零破坏。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=6 --json`

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: C2 独立核对 Host 投影输出与直接运行 `flow progress --json` 的结果完全一致。
- Evidence: project ledger L-001；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### Rejected

- OP-003: git hooks 路径经验；本审计只读不操作 hooks。
- OP-006: `doc_impact` 字段设计经验；本审计仅复核不新增字段。
- OP-009: 封存临时锁与清单顺序经验；本审计不执行封存写入。
- OP-012: 预算 reserve/begin 生命周期经验；本审计不涉及运行预算。

## Document impact

- Note: 独立只读审计任务，仅输出本审计回执与审计证据，不修改代码、插件、测试、计划或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何插件代码、主仓源码、测试、计划文档、旧任务或 builder 证据/回执。
- [ ] 严禁在缺 lead 绑定 `D`/`S`/worktree/`AUDIT_SETUP_BASE` 时猜测或借用 `main` 替代 D。
- [ ] 严禁漏检 `execFile shell:false` 安全边界、原 4 JS 零 `child_process` 禁令、绝对路径脱敏或零写入快照。
- [ ] 严禁在存在并发测试进程时采信全量 `npm run check`，严禁以插件单测替代根仓全量门禁 exit 0。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁自代 lead 裁决。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: 绑定与血缘 git 校验、受保护文件零 diff、方案 A1 静态安全审读、5 份插件 JS `node --check`、`npm run typecheck`、`npm run docs:check`、双侧机械自检。
- Unit/integration: 临时目录独立复现脚本实跑 Host 服务与 `GET /progress` + 真实 `flow progress --json`；5 份插件离线测试全绿 + 干净 D 树 OP-008 独占根仓 `npm run check`（真实 exit 0）。
- Negative cases: 缺/坏/符号链接/越权路径 503、非 GET 405、坏 query 400、鉴权负例 401/403、子进程失败/超时/坏 JSON 502/504、三路径全目录 SHA-256 零写入。
- Unverified: 真实 DSH `0.3.0-rc.3` 浏览器宿主隔离 profile 视觉与点击联调、真实模型/网络/其它 OS、未执行 gate/merge/push。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 插件 Host/Client 双 Tab 独立只读审计，含独立安全与端点复现、插件与根仓独占全量 check 与双侧机械自检。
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
- question: 是否将 `PF-DOCK-PROGRESS-TAB-01-AUD` 与实现任务同批审签入 setup 提交 S，待 builder 交付 D 后由 lead 绑定 `D`/`S`/worktree/`AUDIT_SETUP_BASE` 派独立审计？
- options: A（同批审签入 setup S；待 builder 交付 D 后绑定对象派独立只读审计）/ B（调整 C1–C6 审计判据后再签收）
- recommendation: A：同批签收可前置锁定 A1 安全红线、路由零回归与独占全量 exit 0 门槛。
- consequence: 审签仅确立审计标准，不代表已派审或通过；实际结论须待独立审计席在干净 D 树实跑后出具。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（派审绑定与方案 A1 静态安全红线）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`、文件读取
- 工作目录：`${PF_DOCK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_DOCK_D_OID:?}`、`${PF_DOCK_D_TREE:?}`、`${PF_DOCK_S_OID:?}`、`${PF_DOCK_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_DOCK_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_DOCK_WORKTREE:?}" merge-base --is-ancestor "${PF_DOCK_S_OID:?}" "${PF_DOCK_D_OID:?}"`、`git -C "${PF_DOCK_WORKTREE:?}" status --porcelain`、`git -C "${PF_DOCK_WORKTREE:?}" diff "${PF_DOCK_S_OID:?}" "${PF_DOCK_D_OID:?}" -- dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/package.json dsh-pf-route-config/cordis.patch.yml src/ tests/` 与静态安全审读
- 预期退出码：绑定与只读核验 exit 0（受保护文件 diff 须为空）
- 关键输出：全部 OID、血缘、clean 证明与安全红线逐项核查表
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C1-binding-and-security.md`
- 失败时如何记/停：缺绑定或对象异常立即停报 `BLOCKED`；命中安全红线记 P1 退修

### C2 执行路线（Host 服务与 `GET /pf-route-config/progress` 独立复现）

- 判据：C2
- 执行角色：auditor（只读；临时仓仅建系统 tmpdir）
- 工具：`node` 独立复现脚本、D 树 `dsh-pf-route-config/src/progress-service.js` 与 `index.js`
- 工作目录：`${PF_DOCK_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` §2
- 精确命令或发现方法：编写并运行独立只读复现脚本（存本审计证据目录），在 tmpdir 构造临时仓并实跑 `GET /progress` 正反例、405/400/401/403/503/502/504、并发合并、路径脱敏与前后目录 SHA-256 零写入快照
- 预期退出码：独立脚本 exit 0
- 关键输出：全部断言计数与通过明细、绝对路径 0 泄露与零写入快照摘要
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C2-host-endpoint-repro.md`
- 失败时如何记/停：任一安全/鉴权/脱敏/写入缺陷即记 P1 退修

### C3 执行路线（Client 双 Tab 契约与路由写态隔离）

- 判据：C3
- 执行角色：auditor（只读）
- 工具：`git`、文件读取
- 工作目录：`${PF_DOCK_WORKTREE:?}`
- 输入：`${PF_DOCK_S_OID:?}`、`${PF_DOCK_D_OID:?}`
- 精确命令或发现方法：`git -C "${PF_DOCK_WORKTREE:?}" diff "${PF_DOCK_S_OID:?}" "${PF_DOCK_D_OID:?}" -- dsh-pf-route-config/client.js dsh-pf-route-config/locale/ dsh-pf-route-config/README.md dsh-pf-route-config/docs/DETAIL.md`
- 预期退出码：exit 0
- 关键输出：逐项对照表（标题、默认 Tab、按需加载、折叠头约束、`unknown`/`partial` 展示、写态与 `Escape` 隔离、文案/文档）
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C3-client-tab-and-isolation.md`
- 失败时如何记/停：发现轮询/阻塞路由/假 0% 或路由写态回归即记 P1 退修

### C4 执行路线（插件 5 套全测与语法检查）

- 判据：C4
- 执行角色：auditor（只读）
- 工具：`node --check`、`node --test`
- 工作目录：`${PF_DOCK_WORKTREE:?}`
- 输入：D 树 `dsh-pf-route-config/`
- 精确命令或发现方法：`node --check dsh-pf-route-config/index.js dsh-pf-route-config/client.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/progress-service.js` 与 `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`
- 预期退出码：全部 exit 0
- 关键输出：5 份测试总数、通过数与 0 fail
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C4-plugin-regression.md`
- 失败时如何记/停：任一失败即记 P1 退修

### C5 执行路线（红→绿落仓核查与干净 D 树 OP-008 独占全量 `npm run check`）

- 判据：C5
- 执行角色：auditor（只读）
- 工具：`git`、`npm`、`ps`
- 工作目录：`${PF_DOCK_WORKTREE:?}`
- 输入：D 内测试与证据目录
- 精确命令或发现方法：核查 `git ls-tree -r --name-only D -- docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01` 确认红→绿原件落仓；实跑 `npm run typecheck`、`npm run docs:check`；按 OP-008 做 pre/mid/post `ps` 采样确认零外部并发后独占运行 `/usr/bin/time -p npm run check`，跑后核 `git status --porcelain`
- 预期退出码：全部真实 **exit 0**
- 关键输出：测试总数、通过数、0 fail、duration、采样日志与跑后 clean
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-tests-and-exclusive-full-check.md`
- 失败时如何记/停：原件未落仓或全量非 0 均不得放行

### C6 执行路线（写集纯净、双侧机械自检与三选一结论）

- 判据：C6
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 D 用 `${PF_DOCK_WORKTREE:?}`）
- 输入：`${PF_DOCK_S_OID:?}`、`${PF_DOCK_D_OID:?}`、`${PF_DOCK_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_DOCK_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_DOCK_S_OID:?}" "${PF_DOCK_D_OID:?}"`、`git -C "${PF_DOCK_WORKTREE:?}" diff --check "${PF_DOCK_S_OID:?}" "${PF_DOCK_D_OID:?}"`；复跑 builder 4 项机械自检；在主仓对本审计回执运行 `task validate`、`receipt check`、`check-return --base=${PF_DOCK_AUD_SETUP_OID:?}`
- 预期退出码：全部 exit 0
- 关键输出：仅 12 类允许路径、双侧机械自检 0 error、严格三选一结论与限制条款完整
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C6-scope-receipts-verdict.md`
- 失败时如何记/停：写集越界或机械自检报错即退修

### 冻结长输入记录

无（设计权威为 setup 冻结文件 `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-AUD.md
- Hand off: read-only audit (`requireCommit=false`); do not modify implementation/plugin/tests/old evidence, do not run gate, commit, merge or push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_DOCK_AUD_SETUP_OID:?}`
- Report back: verdict, per-criterion table (C1–C6), Findings (P0/P1/P2), exact commands and exit codes, limitations and unverified items
