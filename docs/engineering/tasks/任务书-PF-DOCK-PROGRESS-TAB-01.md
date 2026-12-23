---
title: Task Brief - PF-DOCK-PROGRESS-TAB-01
doc_type: task_brief
status: prepared
owner: builder-dock-progress-tab-01
last_verified: 2026-12-24
verified_against: d503b271631c7b7622196a3ef07a7b917fbd5ca9
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-DOCK-PROGRESS-TAB-01/v1
  content_sha256: a7ddae09ec94d6ee638911caac3fc2c46cef501a695db30b625392c6e4de21fe
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-DOCK-PROGRESS-TAB-01 · DSH 路由配置 Dock 面板整合只读「进度」Tab

## Task facts

- Task ID: `PF-DOCK-PROGRESS-TAB-01`（正式定名，待 lead 审签迁入并冻结 setup 提交 `S`）
- Role: `builder`（可写，严格限于 allowed_paths 12 类路径；成对独立审计任务同批交付审签）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline H: `main` = `d503b271631c7b7622196a3ef07a7b917fbd5ca9`（`tree` = `b5d2415a0d789e282152c2cf68cabdb666e2ec44`；`flow progress --json` 已合入可用）
- **实际施工基线 `${PF_SETUP_OID:?}` 与干净独立工作树 `${PF_WORKTREE:?}` 由 lead 冻结 setup 提交 `S` 后在派工时绑定**。
- Contract authority: `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格在 allowed_paths 内按已定案契约实现、写离线测试、将全部原始日志落仓、提交十节 `READY_FOR_REVIEW` 回执与本地交付分支；不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

按已定案设计 `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`（完整落实 lead 已采纳决策：方案 A1、严格显式环境变量、标题「PF 模型路由与进度」、折叠头仅成功加载后追加且不阻塞路由 Tab、零轮询只读），把项目进度视图整合进 `@local/dsh-pf-route-config` 的 `conversation.input.dock` 面板做成双 Tab（默认「路由配置」，第二 Tab「进度」），取代手工 `dsh-genui` 常驻进度面板。进度 Tab 通过新增的 Host 只读服务消费 `flow progress --json` 输出，绝不修改既有 `src/service.js`、`src/routing.js` 与路由保存/撤回语义，不新增依赖，不碰 `project-flow` 主源码/旧测试。

## Allowed paths

- `dsh-pf-route-config/src/progress-service.js`（新增：Host 侧只读进度服务）
- `dsh-pf-route-config/index.js`（仅新增 `GET /pf-route-config/progress` 与 `progressService` 初始化）
- `dsh-pf-route-config/client.js`（复用 `conversation.input.dock` 与 `.pf-rc-header` 增双 Tab、`PfProgressTabView`、样式与中英文文案）
- `dsh-pf-route-config/locale/zh.json` & `dsh-pf-route-config/locale/en.json`（更新插件标题与描述）
- `dsh-pf-route-config/README.md` & `dsh-pf-route-config/docs/DETAIL.md`（补齐双 Tab 与环境变量文档，对应 `doc_impact.update`）
- `dsh-pf-route-config/test/bundle.test.mjs`（保留原 4 文件禁令不变，增新模块与双 Tab 静态安全守卫）
- `dsh-pf-route-config/test/progress-service.test.mjs`（新增 >=16 离线测试）
- `dsh-pf-route-config/test/host-progress-endpoint.test.mjs`（新增 >=8 离线测试）
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/**`（本任务证据与原始日志）
- `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md`（本任务十节回执）

## Forbidden paths

- 插件受保护文件：`dsh-pf-route-config/src/service.js`、`dsh-pf-route-config/src/routing.js`、`dsh-pf-route-config/package.json`、`dsh-pf-route-config/cordis.patch.yml`、`dsh-pf-route-config/icon.svg`、`dsh-pf-route-config/test/routing.test.mjs`、`dsh-pf-route-config/test/service.test.mjs`。
- 仓库主代码与配置：`src/**`、`tests/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、任务包/书、审计回执与证据、`.git/**`、`.worktrees/**`。

## Non-goals

- 不改动路由配置读取/预览/确认保存/撤回语义与 CST patch，不新增任何 npm 依赖。
- 不使用动态 ESM 导入 `project-flow` 内部模块，不复制第二份进度推导逻辑。
- 不加定时轮询、WebSocket、`localStorage`/`sessionStorage` 或进度写操作按钮。
- 不改 `project-flow` 主 CLI/MCP/skills，不调用真实模型/网络/真实 DSH 浏览器宿主。

## Frozen technical interfaces & methods

### 1. Host 模块 `dsh-pf-route-config/src/progress-service.js`
- `export function inspectProgressConfig({ projectDir, cliEntry })` → `{ safe: true, projectDir, cliEntry } | { safe: false, code: 'PROGRESS_DIR_MISSING' | 'PROGRESS_DIR_UNSAFE' | 'PROGRESS_CLI_MISSING' | 'PROGRESS_CLI_UNSAFE', reason }`
  - `PF_PROGRESS_PROJECT_DIR` 缺失返回 `PROGRESS_DIR_MISSING`（无任何隐式回退）；`PF_PROGRESS_CLI_ENTRY` 缺失返回 `PROGRESS_CLI_MISSING`；二者均校验绝对路径、非符号链接、无非系统祖先符号链接、同 UID、`(mode & 0o022) === 0`；`cliEntry` 须为普通文件且 `basename` 匹配 `/^cli\.(js|mjs|ts)$/`。
- `export function projectProgressForPanel(rawReport, { fetchedAt })` → 白名单 `ProgressPanelView`（字段：`available`、`boundary`、`asOf`、`asOfShort`、`fetchedAt`、`plan{state,source,planPath,planDate,reason,candidates}`、`summary{plannedCount,completedCount,inReviewCount,inProgressCount,readyCount,pendingCount,changesRequestedCount,blockedCount,unknownCount,completionRate,nextParallel}`、`waves[]`、`current[]`、`next[]`、`upcoming[]`、`reviews{scope,totalReviewFiles,scannedReviewFiles,recent[],unadoptedAuditReceipts[],passRate,sameDateOrderNote}`、`diagnostics[]`；剥离所有宿主机绝对路径）。
- `export function createProgressService({ projectDir, cliEntry, timeoutMs = 10_000, maxBufferBytes = 2 * 1024 * 1024, now, _execRunner })` → `{ getProgress(caller, { reviewScope = 'all', reviewLimit = 5 }) }`
  - 仅通过异步 `execFile(process.execPath, [cliEntry, 'progress', '--dir=' + projectDir, '--review-scope=' + reviewScope, '--review-limit=' + reviewLimit, '--json'], { shell: false, timeout, maxBuffer, windowsHide: true, encoding: 'utf8', env: { ..., GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' } })` 执行；
  - 同 `(reviewScope, reviewLimit)` 并发合并；非 0 → `502 PROGRESS_CLI_FAILED`，超时 → `504 PROGRESS_TIMEOUT`，非法 JSON/错 schema → `502 PROGRESS_INVALID_OUTPUT`，配置缺失/不安全 → `503`，错误消息路径脱敏无堆栈。

### 2. Host 端点 `dsh-pf-route-config/index.js`
- 仅在现有 `/pf-route-config` prefix handler（已过 `verifySameOriginBrowserCaller`）内新增：
  - `GET /pf-route-config/progress?reviewScope=all|plan&reviewLimit=1..20` → `200 { ok: true, progress }` / `400 INVALID_QUERY` / `401|403` 鉴权拒 / `503|502|504` 受控错；
  - 非 `GET` → `405 METHOD_NOT_ALLOWED` + `Allow: GET`。

### 3. Client 面板 `dsh-pf-route-config/client.js`
- 槽位：`conversation.input.dock`，标题：`PF 模型路由与进度` / `PF Routing & Progress`，`data-testid="pf-route-config-panel"`；
- 内存状态：`activeTab`（默认 `'routing'`）、`progressData`、`progressBusy`、`progressError`、`reviewScope`（默认 `'all'`）；
- Tab 栏：`role="tablist"` + `data-testid="pf-rc-tab-routing"` + `data-testid="pf-rc-tab-progress"`；
- 折叠头摘要：仅在成功加载进度且 `plan.state === 'known'` 且计数非空时追加 `· 进度 X/Y`（绝不在挂载时自动拉取，绝不阻塞路由 Tab，失败不覆盖路由摘要）；
- 只读视图 `PfProgressTabView`：诚实渲染 `unknown`/`partial`（绝不把 `unknown` 渲染为 `0/0` 或 `0%`），展示并行 `current[]`/`next[]`/`upcoming[]`、`unadoptedAuditReceipts[]`、`reviews.recent[]`、`passRate`、`diagnostics[]`；
- `Escape` 行为：`activeTab === 'routing'` 沿用原预览/撤回取消逻辑，`activeTab === 'progress'` 直接收起面板；切 Tab 绝不触发 `apply`/`rollback` 或丢弃/暴露内存 token。

## Work items

### C1. Host 只读进度服务与 `GET /pf-route-config/progress` 端点

新增 `src/progress-service.js` 实现方案 A1（`execFile shell:false`）、严格显式路径校验、并发合并、白名单脱敏投影与错误码映射；在 `index.js` 仅增 `GET /pf-route-config/progress` 与 `405` 只读保护，既有 7 端点及 `src/service.js`/`src/routing.js` 零改动。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C1-host-progress-service.md`

### C2. Dock 面板双 Tab 整合、折叠头约束与只读进度视图

改造 `client.js` 实现 WAI-ARIA 双 Tab（默认路由）、按需拉取/刷新/scope 切换、折叠头成功加载后轻度追加 `· 进度 X/Y`、`PfProgressTabView` 诚实呈现全部字段及 `unknown`/`partial`，路由写操作与 `Escape` 零回归。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C2-client-dual-tab-ui.md`

### C3. 中英文文案、插件文档与静态安全守卫更新

同步更新 `client.js` 内置 `en`/`zh`、`locale/{zh,en}.json`、`README.md`、`docs/DETAIL.md` 与 `test/bundle.test.mjs`（原 4 文件禁令不松动，增新模块与双 Tab 守卫）。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C3-locale-docs-guards.md`

### C4. 离线测试、红→绿落仓、插件全测与 OP-008 独占根仓全量门禁

新增 `test/progress-service.test.mjs`（>=16 test）与 `test/host-progress-endpoint.test.mjs`（>=8 test），保存真实红→绿及全部测试日志至任务证据目录；运行插件 5 份测试、5 份 JS `node --check`、`npm run typecheck`、`npm run docs:check` 及 OP-008 独占根仓 `npm run check`（pre/mid/post `ps` 采样）全 exit 0。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C4-tests-and-full-check.md`

### C5. 窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅含 allowed_paths 12 类路径，`git diff --check` 与 4 项机械自检全 exit 0（含 DOC-01）；提交十节 `READY_FOR_REVIEW` 回执与独立分支本地提交。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `src/progress-service.js`（`execFile shell:false` + 显式路径安全 + 并发合并 + 白名单脱敏）与 `GET /pf-route-config/progress`（405/400/401/403）合规；原 7 端点及 `service.js`/`routing.js` 零改动 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C1-host-progress-service.md |
| C2 | `client.js` 双 Tab（默认路由）、标题「PF 模型路由与进度」、折叠头仅成功加载后追加且不阻塞路由、零轮询零存储、诚实渲染 `unknown`/`partial`、路由写态零回归 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C2-client-dual-tab-ui.md |
| C3 | `en`/`zh`、`locale/*.json`、`README.md`、`docs/DETAIL.md` 与 `bundle.test.mjs` 守卫全部同步且不放宽原 4 文件禁令 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C3-locale-docs-guards.md |
| C4 | 新增 >=24 离线测试覆盖全部正反例与真实 `flow progress --json` 零写入；红→绿与全部日志落仓；插件全测 + `node --check` + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 全 exit 0 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C4-tests-and-full-check.md |
| C5 | 写集严格仅 12 类允许路径，`git diff --check` 与 4 项机械自检（含 DOC-01）全 exit 0，十节回执 `READY_FOR_REVIEW`，本地提交不碰 main/gate/push | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅改 allowed_paths 12 类路径；绝不碰 `src/service.js`、`src/routing.js`、`package.json`、`cordis.patch.yml` 或根仓 `src/**`/`tests/**`。
- Transactions and side effects: 进度服务严格只读，子进程传 `GIT_OPTIONAL_LOCKS=0` 与 `shell: false`，零写盘副作用。
- Idempotency and concurrency: Host 合并同参并发请求；全量 `npm run check` 按 OP-008 做 pre/mid/post `ps` 采样独占运行。
- Rejection paths: 缺 lead 绑定 `${PF_SETUP_OID:?}` / `${PF_WORKTREE:?}` 或发现需改受保护文件立即停报 lead。
- Red lines: 不使用 `exec`/shell、不动态导入内部 progress 模块、不隐式回退 `cwd`、不加定时器轮询或浏览器存储、不把 `unknown` 渲染为 `0/0` 或 `0%`、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/commands + 兼容；builder + src/core + 测试；auditor + 证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 L-001、OP-002、OP-008；拒绝 OP-003、OP-009、OP-012。

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 进度 Tab 必须直接消费公开 `flow progress --json` 并做真实 CLI 子进程一致性测试，绝不复制第二套进度解析逻辑。
- Evidence: project ledger L-001；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: Host 仅解析 `flow progress --json` 的单行 stdout，并确保进度异常绝不干扰原有路由 `/state` 响应。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=6 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 最终根仓 `npm run check` 必须留存 pre/mid/post `ps` 采样证明独占。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### Rejected

- OP-003: linked worktree git hooks 路径经验；本任务不操作 hooks。
- OP-009: 封存临时锁与清单顺序经验；本任务新增进度端点严格只读。
- OP-012: 预算 reserve/begin 生命周期经验；本任务不涉及预算闸。

## Document impact

- Update:
  - `dsh-pf-route-config/README.md`
  - `dsh-pf-route-config/docs/DETAIL.md`
- Note: 同步更新插件文档中的双 Tab 入口、显式环境变量 `PF_PROGRESS_PROJECT_DIR` / `PF_PROGRESS_CLI_ENTRY` 与只读边界；不修改仓库根 README、`docs/DESIGN.md`、`AGENTS.md` 或 `skills`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 `src/service.js`、`src/routing.js`、`package.json`、`cordis.patch.yml`、既有路由测试或根仓 `src/**`/`tests/**`。
- [ ] 严禁在 `src/progress-service.js` 使用 `exec`/`execSync`/`shell: true`、写盘 fs API、动态 `import()` 内部 progress 模块或隐式回退 `cwd`。
- [ ] 严禁在 `client.js` 引入 `setInterval`/`setTimeout` 轮询、`localStorage`/`sessionStorage`，严禁挂载时自动拉取进度或阻塞路由 Tab，严禁把 `unknown` 显示成 `0/0` 或 `0%`。
- [ ] 严禁向客户端响应泄露宿主机绝对路径或异常堆栈，严禁注册 `ctx.tools` 或模型写入口。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交；不自称 `ACCEPTED`、不改 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3000

## Verification plan

- Static checks: 5 份插件 JS `node --check`、`npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_SETUP_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_SETUP_OID:?}`（核 DOC-01）。
- Unit/integration: 先红（exit 1）→ 后绿（exit 0，日志落仓）；运行 `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`；干净树 OP-008 独占根仓 `npm run check`（exit 0）。
- Negative cases: 缺/相对/符号链接/祖先符号链接/0777 路径与非法 CLI 文件名 → 503；非 GET → 405；坏 query → 400；非法/非 owner/跨源/缺头或 cookie → 401/403；子进程失败/超时/坏 JSON → 502/504 脱敏；真实 CLI 调用前后目录 SHA-256 零写入。
- Unverified: 真实 DSH `0.3.0-rc.3` 浏览器宿主隔离 profile 安装后的视觉效果、明暗主题与点击联调；真实模型/网络/其它 OS。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: high
- Basis: Host 只读进度服务 + 1 GET 端点 + client.js 双 Tab 改造 + >=24 离线测试 + 独占全量门禁，零外部依赖。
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
- question: 是否审签 `PF-DOCK-PROGRESS-TAB-01` 与成对审计任务，并将最终设计/任务迁入正式目录冻结 setup 提交 S 后派工？
- options: A（迁入正式目录冻结 setup S，派 builder 实现并交付 D 后再绑定对象派独立审计）/ B（微调 UI 文案或白名单字段上限后再冻结）
- recommendation: A：全部技术选型已按 `LEAD-DECISIONS-LATER-TASKS.md` 定案，写集与路由写服务严格隔离，可立即进入实施。
- consequence: 签收仅授权离线实现与交付 `READY_FOR_REVIEW`，不替代独立审计、真实 DSH 隔离 profile 联调、gate 或 push。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（Host 只读进度服务与 `GET /pf-route-config/progress`）

- 判据：C1
- 执行角色：builder（可写，仅 `src/progress-service.js` 与 `index.js`）
- 工具：文件编辑、`node --check`、`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` §2、`dsh-pf-route-config/index.js`、`dsh-pf-route-config/src/service.js`
- 精确命令或发现方法：`node --check dsh-pf-route-config/src/progress-service.js dsh-pf-route-config/index.js`、`git diff -- dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js`（须为空）、`node --test dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`
- 预期退出码：全部 exit 0
- 关键输出：路径校验、脱敏投影、并发合并、405/400/401/403 全部通过，原 7 路由零变动
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C1-host-progress-service.md`
- 失败时如何记/停：若发现需改 `src/service.js` 或 `src/routing.js` 立即停报 lead

### C2 执行路线（`client.js` 双 Tab 与只读进度视图）

- 判据：C2
- 执行角色：builder（可写，仅 `dsh-pf-route-config/client.js`）
- 工具：文件编辑、`node --check`、`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` §3、`dsh-pf-route-config/client.js`
- 精确命令或发现方法：`node --check dsh-pf-route-config/client.js`、`node --test dsh-pf-route-config/test/bundle.test.mjs` 与对 `client.js` 的结构检查
- 预期退出码：exit 0
- 关键输出：默认 `activeTab='routing'`、`role="tablist"`、两枚 tab testid、标题「PF 模型路由与进度」、零轮询零存储、`unknown`/`partial` 诚实渲染
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C2-client-dual-tab-ui.md`
- 失败时如何记/停：破坏既有取消重试/刷新/Escape 守卫测试立即修复

### C3 执行路线（文案、插件文档与静态安全守卫）

- 判据：C3
- 执行角色：builder
- 工具：文件编辑、`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`dsh-pf-route-config/locale/{zh,en}.json`、`README.md`、`docs/DETAIL.md`、`test/bundle.test.mjs`
- 精确命令或发现方法：`node --test dsh-pf-route-config/test/bundle.test.mjs`
- 预期退出码：exit 0
- 关键输出：原 4 文件禁令保留、`src/progress-service.js` 安全守卫与 `client.js` 双 Tab 守卫全通过
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C3-locale-docs-guards.md`
- 失败时如何记/停：守卫失败或文档漏项立即修正

### C4 执行路线（红→绿落仓、插件全测与 OP-008 独占全量门禁）

- 判据：C4
- 执行角色：builder
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：新增测试及全部既有测试
- 精确命令或发现方法：实现前先跑新测试留红日志 → 实现后跑 `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`、`node --check dsh-pf-route-config/index.js dsh-pf-route-config/client.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/progress-service.js`、`npm run typecheck`、`npm run docs:check`；按 OP-008 做 pre/mid/post `ps` 采样独占跑 `/usr/bin/time -p npm run check`，全部原始日志保存至任务证据目录
- 预期退出码：首红 exit 1；其余全部 exit 0
- 关键输出：测试总数、通过数、0 fail、duration 与进程采样日志
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C4-tests-and-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实回归停修不弱化断言

### C5 执行路线（窄写集、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md --base=${PF_SETUP_OID:?} --json`；通过后于独立交付分支本地 commit
- 预期退出码：全部 exit 0
- 关键输出：仅 12 类允许路径、0 error（含 DOC-01）、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检失败立即修正

### 冻结长输入记录

无（设计权威为 setup 冻结文件 `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md
- Hand off: commit locally on the delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against the lead-frozen setup baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, exact commands and exit codes, unverified items, deviations
