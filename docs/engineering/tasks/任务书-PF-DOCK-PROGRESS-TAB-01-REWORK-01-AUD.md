---
title: Task Brief - PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD
doc_type: task_brief
status: prepared
owner: auditor-dock-progress-rework-01
last_verified: 2026-12-24
verified_against: a6b3b7bbf0dbd7a97efb7b2abae14b08e9992100
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/v1
  content_sha256: 2b38eb388bc1fb2c310872686aa4c0ecf9a2a8dd22fdfc461e1690a778b2baf2
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD · Electron 宿主进度子进程返修独立只读审计

## Task facts

- Task ID: `PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD`（待 lead 审签迁入；与返修实现同批交付审签）
- Role: `auditor`（独立只读，独立于原 builder、返修 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Drafting observation baseline H: `main` = `a6b3b7bbf0dbd7a97efb7b2abae14b08e9992100`（`tree` = `0b405479a2021fae5c3de7d02121e58e5c7c085f`）
- **派审前必须由 lead 显式绑定（起草时留空占位，严禁编造 SHA）**：
  - 返修交付提交 OID：`${PF_REWORK_D_OID:?}`（`D_REWORK` 完整 40 位 SHA）
  - 返修交付树 OID：`${PF_REWORK_D_TREE:?}`（`D_REWORK^{tree}` 完整 40 位 SHA）
  - 返修冻结基线 OID：`${PF_REWORK_S_OID:?}`（`S_REWORK` 完整 40 位 SHA）
  - 干净只读被审工作树绝对路径：`${PF_REWORK_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_REWORK_AUD_SETUP_OID:?}`

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净 `D_REWORK` 树上复跑真实命令取一手证据，不抄 builder 自述、不改实现与旧证据、不重启真实 DSH、不跑 `gate`/`commit`/`merge`/`push`，严格出具三选一结论交 lead 裁决）。

## Objective

对 `dsh-pf-route-config/src/progress-service.js` 的 Electron 子进程启动环境变量返修交付提交 `D_REWORK` 执行独立只读审计：验证前后绑定与极窄写集、逐行核实 `buildChildEnv()` 仅注入 `ELECTRON_RUN_AS_NODE: '1'` 且未改写宿主 `process.env`/未扩大白名单/未动 UI·鉴权·路由保存语义、独立复跑 `S_REWORK + 新测试` 先红与 `D_REWORK` 后绿、独立复跑带 `ELECTRON_RUN_AS_NODE=1` 的真实 Electron 只读探针与插件 5 套全测、并在干净 `D_REWORK` 树上按 OP-008 独立独占跑出完整 `npm run check` 真实 **exit 0**，最终出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/**`

## Forbidden paths

- 全部插件、主仓源码、测试、工具、技能与配置：`dsh-pf-route-config/**`、`src/**`、`tests/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`。
- 全部历史与被审文档：`docs/engineering/{plans,review,ledger,experience,audit}/**`、前序与本返修 builder 任务包·书·回执·证据、本审计任务包·书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何插件代码、主仓源码、测试、计划文档或 builder 旧证据/回执。
- 不重启真实 DSH 应用、不执行真实浏览器 UI 点击验证（由 lead 合并后另验，必须明示于 limitation，绝不伪称已点过 UI）。
- 不调用真实模型/网络，不执行 `git commit`、`merge`、`gate` 或 `push`。

## Work items

### C1. 派审对象绑定、血缘链与受保护文件零改动核验

独立核验 lead 绑定的 `D_REWORK`/`D_REWORK^{tree}`/`S_REWORK`/worktree 成立、clean 且未提前合入 `main`；核查 `client.js`、`index.js`、`src/service.js`、`src/routing.js`、`package.json`、`cordis.patch.yml`、`bundle.test.mjs`、`routing.test.mjs`、`service.test.mjs`、`host-progress-endpoint.test.mjs`、`src/`、`tests/` 全部零 diff；缺绑定立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C1-binding-and-boundary.md`

### C2. 根因修复、env 白名单零扩大与文档最小同步逐行审查

逐行审读 `git diff S_REWORK D_REWORK -- dsh-pf-route-config/src/progress-service.js dsh-pf-route-config/test/progress-service.test.mjs docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`：确认 `buildChildEnv()` 仅增 `ELECTRON_RUN_AS_NODE: '1'`、不改写宿主 `process.env`、未扩大白名单、保留 `shell:false`/只读/脱敏；确认未弱化既有断言、永久单测无 `/Applications/...` 硬编码；确认 `DOCK-PROGRESS-TAB.md` 仅最小同步 §2.1。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C2-diff-and-env-audit.md`

### C3. 独立复现先红后绿证据与落仓日志核查

在系统临时目录导出 `S_REWORK` 源码并仅拷入 `D_REWORK` 的 `progress-service.test.mjs`，实跑确认真实 **exit 1**（先红成立），再于干净 `D_REWORK` 树跑同命令确认真实 **exit 0**（后绿成立）；核查 `D_REWORK` 提交树中 builder 红→绿原始日志真实持久落仓。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C3-independent-red-green.md`

### C4. 真实 Electron 只读探针独立复跑与插件全套定向回归

仅以带 `ELECTRON_RUN_AS_NODE=1`（加 `GIT_OPTIONAL_LOCKS=0`、`GIT_TERMINAL_PROMPT=0`）的安全只读模式对本机打包 Electron 可执行文件独立跑 `flow progress --json` 存证（严禁不带该变量拉起打包应用或重启 DSH）；随后独立运行插件 5 套全测、5 份 JS `node --check`、`npm run typecheck`、`npm run docs:check` 全 exit 0。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C4-electron-probe-and-regression.md`

### C5. 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check` 真实 exit 0

在干净 `D_REWORK` 工作树上按 OP-008 执行 pre / mid / post `ps` 采样确认零外部并发后，独占运行一次完整 `/usr/bin/time -p npm run check`，必须取得真实 **exit 0**（0 fail/cancelled/skipped/todo），跑后复核仍 clean。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C5-exclusive-full-check.md`

### C6. 极窄写集、双侧机械自检与严格三选一结论

独立核对 `git diff --name-status --no-renames S_REWORK D_REWORK` 与 `git diff --check S_REWORK D_REWORK` 仅含 builder 5 类允许路径（含 DOC-01）；复跑 builder 4 项机械自检与本审计自身对 `${PF_REWORK_AUD_SETUP_OID:?}` 的机械自检；出具严格三选一结论并明确列出 limitation。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C6-scope-receipts-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `D_REWORK`/`D_REWORK^{tree}`/`S_REWORK`/worktree 绑定成立且 clean；UI/鉴权/路由保存/守卫测试/主仓源码零 diff | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C1-binding-and-boundary.md |
| C2 | `buildChildEnv()` 仅注入 `ELECTRON_RUN_AS_NODE: '1'`、不改宿主 `process.env`、白名单零扩大、永久单测无硬编码路径且无断言弱化、`DOCK-PROGRESS-TAB.md` §2.1 最小同步 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C2-diff-and-env-audit.md |
| C3 | 独立复现 `S_REWORK + 新测试` exit 1（先红）与 `D_REWORK` exit 0（后绿），builder 红→绿原件持久落仓 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C3-independent-red-green.md |
| C4 | 带 `ELECTRON_RUN_AS_NODE=1` 的真实 Electron 只读探针 exit 0 合法 JSON 存证；插件 5 套全测 + 5 JS `node --check` + `typecheck` + `docs:check` 全 exit 0 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C4-electron-probe-and-regression.md |
| C5 | 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check`（pre/mid/post 采样）真实 exit 0 且跑后 clean | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C5-exclusive-full-check.md |
| C6 | 写集仅 5 类允许路径且无新依赖/二进制/符号链接，双侧机械自检通过，严格三选一结论与真实 DSH 重启 UI 未验限制明确 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C6-scope-receipts-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C6 全 `met`、无 P0/P1、独立复现先红后绿、Electron 只读探针与插件 5 套回归通过、干净 `D_REWORK` 树独立独占全量 `npm run check` 真实 exit 0 且写集纯净。**必须明示的限制**：真实 DSH 宿主重启后浏览器点击「进度」Tab 的端到端 UI 验证尚未执行（留待 lead 合并后另验，本审计未重启 DSH 亦未点 UI）；未覆盖其它 OS/Node/Electron 版本、真实模型或网络；本审计不替代 `gate`、`merge` 或 `push`。
- **`CHANGES_REQUESTED`**（必须退修条件）：仅改测试未真实修根因、弱化既有断言、扩大 env 白名单或改写宿主 `process.env`、永久单测硬编码 `/Applications/...`、改动 UI/鉴权/路由保存语义/主仓源码、新回归无法在 `S_REWORK` 上真实红、红→绿原件未落仓、Electron 探针失败（且本机文件存在）、写集越界或全量 check 非 0。
- **`BLOCKED`**（必须阻塞条件）：缺 lead 绑定 `D_REWORK`/`D_REWORK^{tree}`/`S_REWORK`/worktree/`AUDIT_SETUP_BASE`、血缘断裂、工作树非 clean、`main` 已被提前合并或环境不可测。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审计角色；仅写本审计回执与 `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/**`，绝不碰源码/插件/测试/旧证据。
- Transactions and side effects: 独立复现先红的导出目录仅建系统 tmpdir，绝不污染 `D_REWORK`，绝不重启 DSH 或不带 `ELECTRON_RUN_AS_NODE=1` 拉起打包 Electron。
- Idempotency and concurrency: C5 严格按 OP-008 做 pre/mid/post `ps` 采样确认零外部并发后再独占跑全量 check。
- Rejection paths: 缺 lead 绑定或对象/工作树异常立即报 `BLOCKED`，不私自替代提交。
- Red lines: 不抄 builder 自述代替实跑、不帮修代码、不伪称已点 UI、不放水退修条件、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + 证据；builder + src/core + 测试；builder + src/commands + 兼容；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-002；拒绝 L-001、OP-003、OP-006、OP-009、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 独立独占全量 `npm run check` 必须完整保留 pre/mid/post `ps` 采样与真实 exit 0 原件。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: C4 核验真实 Electron 探针在 `ELECTRON_RUN_AS_NODE=1` 下 stdout 单行 JSON 纯净且 stderr 为空。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本返修仅修既有单入口子进程 env。
- OP-003: git hooks 路径经验；本审计只读不操作 hooks。
- OP-006: `doc_impact` 字段设计经验；本审计仅复核不新增字段。
- OP-009: 封存临时锁与清单顺序经验；本审计不执行封存写入。
- OP-012: 预算 reserve/begin 生命周期经验；本审计不涉及运行预算。

## Document impact

- Note: 独立只读审计任务，仅输出本审计回执与审计证据，不修改代码、插件、测试、计划或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何插件代码、主仓源码、测试、计划文档、旧任务或 builder 证据/回执。
- [ ] 严禁在缺 lead 绑定 `D_REWORK`/`S_REWORK`/worktree/`AUDIT_SETUP_BASE` 时猜测或借用 `main` 替代。
- [ ] 严禁重启 DSH 或不带 `ELECTRON_RUN_AS_NODE=1` 启动打包 Electron，严禁伪称已点击真实 UI。
- [ ] 严禁在存在并发测试进程时采信全量 `npm run check`，严禁漏复现 `S_REWORK + 新测试` 先红。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁自代 lead 裁决。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: 绑定与血缘 git 校验、受保护文件零 diff、逐行审读 `progress-service.js` / `progress-service.test.mjs` / `DOCK-PROGRESS-TAB.md`、5 份插件 JS `node --check`、`npm run typecheck`、`npm run docs:check`、双侧机械自检。
- Unit/integration: tmpdir 导出 `S_REWORK + D_REWORK 新测试` 独立先红（exit 1）→ `D_REWORK` 后绿（exit 0）；真实 Electron 只读探针（带 `ELECTRON_RUN_AS_NODE=1`）；插件 5 套全测；干净 `D_REWORK` 树 OP-008 独占全量 `npm run check`（真实 exit 0）。
- Negative cases: 核实非白名单宿主变量零泄漏、宿主 `process.env` 未被修改、无硬编码安装路径、无新增依赖。
- Unverified: 真实 DSH 宿主重启及浏览器点击「进度」Tab（留待 lead 合并后另验）、其它 OS/Node/Electron 版本、真实模型/网络、未执行 gate/merge/push。

## 派单预算

- Effective minutes: 45
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 最小 env 修复 diff 审查、独立先红后绿复现、Electron 只读探针、插件 5 套回归、干净树独占全量 check 与双侧机械自检。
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
- question: 是否将 `PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD` 与返修实现同批审签入 `S_REWORK`，待 builder 交付 `D_REWORK` 后由 lead 绑定对象派独立只读审计？
- options: A（同批审签入 `S_REWORK`；待 builder 交付 `D_REWORK` 后绑定对象派独立只读审计）/ B（调整 C1–C6 审计判据后再签收）
- recommendation: A：同批签收可前置锁定先红后绿独立复现、白名单零扩大、Electron 只读探针与独占全量 exit 0 门槛。
- consequence: 审签仅确立审计标准，不代表已派审或通过；实际结论须待独立审计席实跑 `D_REWORK` 后出具。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（派审绑定、血缘与受保护文件零改动）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_REWORK_D_OID:?}`、`${PF_REWORK_D_TREE:?}`、`${PF_REWORK_S_OID:?}`、`${PF_REWORK_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_REWORK_WORKTREE:?}" merge-base --is-ancestor "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`、`git -C "${PF_REWORK_WORKTREE:?}" status --porcelain`、`git merge-base --is-ancestor "${PF_REWORK_D_OID:?}" main`（须返回 1）；`git -C "${PF_REWORK_WORKTREE:?}" diff "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}" -- dsh-pf-route-config/client.js dsh-pf-route-config/index.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/package.json dsh-pf-route-config/cordis.patch.yml dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs src/ tests/ package.json`（须为空）
- 预期退出码：绑定与祖先链 exit 0；未合入 main exit 1；受保护文件 diff 为空
- 关键输出：全部 OID、血缘、clean 与零改动证明
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C1-binding-and-boundary.md`
- 失败时如何记/停：缺绑定或异常立即停报 `BLOCKED`；受保护文件有改动记 P1 退修

### C2 执行路线（根因修复与白名单零扩大逐行审查）

- 判据：C2
- 执行角色：auditor（只读）
- 工具：`git`、文件读取
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：`${PF_REWORK_S_OID:?}`、`${PF_REWORK_D_OID:?}`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" diff "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}" -- dsh-pf-route-config/src/progress-service.js dsh-pf-route-config/test/progress-service.test.mjs docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`
- 预期退出码：exit 0
- 关键输出：逐项核对 `ELECTRON_RUN_AS_NODE: '1'`、宿主 `process.env` 未改、白名单未扩大、无硬编码路径、无断言弱化与文档最小同步
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C2-diff-and-env-audit.md`
- 失败时如何记/停：发现越权扩大白名单或弱化断言即记 P1 退修

### C3 执行路线（独立先红后绿复现与落仓日志核查）

- 判据：C3
- 执行角色：auditor（只读；临时导出仅放系统 tmpdir）
- 工具：`git archive`、`node --test`
- 工作目录：tmpdir（先红）与 `${PF_REWORK_WORKTREE:?}`（后绿）
- 输入：`${PF_REWORK_S_OID:?}` 与 `${PF_REWORK_D_OID:?}`
- 精确命令或发现方法：在 tmpdir 用 `git archive "${PF_REWORK_S_OID:?}"` 导出基线后仅拷入 `D_REWORK` 的 `dsh-pf-route-config/test/progress-service.test.mjs`，执行 `node --test dsh-pf-route-config/test/progress-service.test.mjs` 确认真实 exit 1；再于 `${PF_REWORK_WORKTREE:?}` 跑同命令确认 exit 0；核查 `git ls-tree -r --name-only "${PF_REWORK_D_OID:?}" -- docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01`
- 预期退出码：先红 exit 1；后绿 exit 0
- 关键输出：独立先红失败详情、后绿通过数与 builder 日志落仓清单
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C3-independent-red-green.md`
- 失败时如何记/停：新回归在旧实现上不红或原件未落仓即记 P1 退修

### C4 执行路线（真实 Electron 只读探针与插件全套回归）

- 判据：C4
- 执行角色：auditor（只读）
- 工具：`env`、`node --test`、`node --check`、`npm`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：本机打包 Electron 可执行文件（若存在）与干净 `D_REWORK` 树
- 精确命令或发现方法：`ELECTRON_RUN_AS_NODE=1 GIT_OPTIONAL_LOCKS=0 GIT_TERMINAL_PROMPT=0 "/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT" src/cli.ts progress --dir=. --review-scope=all --review-limit=1 --json`；`node --check dsh-pf-route-config/index.js dsh-pf-route-config/client.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/progress-service.js`；`node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`；`npm run typecheck`；`npm run docs:check`
- 预期退出码：全部 exit 0
- 关键输出：Electron 探针有效 JSON 与空 stderr；插件 5 套测试与静态检查全绿
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C4-electron-probe-and-regression.md`
- 失败时如何记/停：任一失败即记 P1 退修

### C5 执行路线（干净 `D_REWORK` 树 OP-008 独占完整 `npm run check`）

- 判据：C5
- 执行角色：auditor（只读）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（0 外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（周期 mid 采样）→ post `ps` 采样 → `git status --porcelain` 复核 clean
- 预期退出码：真实 **exit 0**
- 关键输出：测试总数、通过数、0 fail/cancelled/skipped/todo、duration、采样日志与跑后 clean
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C5-exclusive-full-check.md`
- 失败时如何记/停：非 0 即退修

### C6 执行路线（极窄写集、双侧机械自检与三选一结论）

- 判据：C6
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 `D_REWORK` 用 `${PF_REWORK_WORKTREE:?}`）
- 输入：`${PF_REWORK_S_OID:?}`、`${PF_REWORK_D_OID:?}`、`${PF_REWORK_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`、`git -C "${PF_REWORK_WORKTREE:?}" diff --check "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`；复跑 builder 四项机械自检；在主仓对本审计回执运行 `task validate`、`receipt check`、`check-return --base=${PF_REWORK_AUD_SETUP_OID:?}`
- 预期退出码：全部 exit 0
- 关键输出：仅 5 类允许路径、双侧机械自检 0 error、三选一结论与真实 DSH UI 未验限制明确
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C6-scope-receipts-verdict.md`
- 失败时如何记/停：写集越界或机械自检报错即退修

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.md
- Hand off: read-only audit (`requireCommit=false`); do not modify implementation/plugin/tests/old evidence, do not restart DSH, do not run gate, commit, merge or push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_REWORK_AUD_SETUP_OID:?}`
- Report back: verdict, per-criterion table (C1–C6), Findings (P0/P1/P2), exact commands and exit codes, limitations (explicitly including post-restart DSH host UI check left for lead) and unverified items
