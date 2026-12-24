---
title: Task Brief - PF-TASK-PANEL-V2-01-REWORK-01-AUD
doc_type: task_brief
status: prepared
owner: auditor-task-panel-v2-rework-01
last_verified: 2026-12-25
verified_against: b66927cdb8db8ce783fd1455323e8d4b60eb2607
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-TASK-PANEL-V2-01-REWORK-01-AUD/v1
  content_sha256: db31272e31b2dbba188ae6b4bb2206f2d2fca4fd3732472d521d84b6fde307cf
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-TASK-PANEL-V2-01-REWORK-01-AUD · 面板含空格绝对路径脱敏返修独立只读审计

## Task facts

- Task ID: `PF-TASK-PANEL-V2-01-REWORK-01-AUD`（待 lead 审签迁入；与返修实现同批起草审签）
- Role: `auditor`（独立只读，独立于原 V2 builder、返修 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Drafting observation baseline on `main`: `b66927cdb8db8ce783fd1455323e8d4b60eb2607`（`tree` = `9640f29f068d0d0d3d8b59a72dbbba192efb1591`，已记录 `审查-PF-TASK-PANEL-V2-01-AUD-2026-12-25.md`）
- Upstream candidate reference `D_PANEL`: `23d79f4dcfab5394bcf5f565a7cd1905dfe3c486`（`tree` = `62daf5ca1121b2a77fcd3fd6ffd5b4dc1594a1f7`，`S_REWORK` 从此派生）
- **派审前必须由 lead 显式绑定（起草时留占位，严禁编造 SHA）**：
  - 返修交付提交 OID：`${PF_PANEL_REWORK_D_OID:?}`（`D_REWORK` 完整 40 位 SHA）
  - 返修交付树 OID：`${PF_PANEL_REWORK_D_TREE:?}`（`D_REWORK^{tree}` 完整 40 位 SHA）
  - 返修冻结基线 OID：`${PF_PANEL_REWORK_S_OID:?}`（`S_REWORK` 完整 40 位 SHA）
  - 干净只读被审工作树绝对路径：`${PF_PANEL_REWORK_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_PANEL_REWORK_AUD_SETUP_OID:?}`

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净 `D_REWORK` 树上复跑真实命令与独立探针取一手证据，不抄 builder 自述、不改插件/源码/测试/设计文档/旧证据、不重启真实 DSH、不跑 `gate`/`commit`/`merge`/`push`，严格出具三选一结论交 lead 裁决）。

## Objective

对 `PF-TASK-PANEL-V2-01-REWORK-01`（关闭面板 V2 首轮独立审计唯一阻断 F-01：含空格 POSIX 绝对路径仅部分脱敏导致 `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` 输出成 `（[path] NEXT.app/Contents/Resources/app.asar）`）的返修交付提交 `D_REWORK` 执行独立只读审计：验证 `D_PANEL → S_REWORK → D_REWORK` 完整血缘与受保护文件零改动；逐行审查 `progress-service.js` 与 `progress-service.test.mjs` 确认无断言弱化与安全守卫不变；在系统 tmpdir 以 `git archive S_REWORK` + `D_REWORK` 新测试独立复现真实先红（exit 1）→ 干净 `D_REWORK` 树转绿（exit 0）；独立编写只读探针实测全边界含空格绝对路径、相对路径 `src/core/scheduler.ts` 零误伤、后续正文不吞噬与超长病理串性能；独立复跑插件 5 套全测、根仓定向回归、`node --check`、`typecheck`、`docs:check` 与干净 `D_REWORK` 树 OP-008 独占完整 `npm run check` 真实 **exit 0**；核对 4 类写集与双侧机械自检并出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01-AUD.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/**`

## Forbidden paths

- 全部插件、主仓源码、测试、工具、技能与配置：`dsh-pf-route-config/**`、`src/**`、`tests/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/RUNBOOK.md`、`docs/kit/**`。
- 全部历史与被审文档：`docs/engineering/{plans,review,ledger,experience,audit}/**`、`PF-TASK-PANEL-V2-01` 与 `-AUD`、本返修 builder 任务包·书·回执·证据、本审计任务包·书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何插件代码、主仓源码、测试、设计合同或 builder 证据/回执。
- 不重启真实 DSH 宿主、不执行真实浏览器视觉/点击联调（由 lead 合入后另验，必须明示于 limitation，绝不伪称已点过 UI）。
- 不调用真实模型/网络，不执行 `git commit`、`merge`、`gate` 或 `push`。

## Work items

### C1. 五项派审绑定、血缘链与受保护文件零改动核验

独立核验 lead 绑定的 `D_REWORK` / `D_REWORK^{tree}` / `S_REWORK` / worktree 成立、clean、`D_PANEL (23d79f4) → S_REWORK → D_REWORK` 祖先链完整且未提前合入 `main`；核查 `client.js`、`index.js`、`src/service.js`、`src/routing.js`、`locale/`、`bundle.test.mjs`、`routing.test.mjs`、`service.test.mjs`、`host-progress-endpoint.test.mjs`、`src/`、`tests/`、`PANEL-V2-DESIGN.md`、`package.json` 全部零 diff；缺绑定立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C1-binding-and-boundary.md`

### C2. 逐行 diff 审查、安全守卫不变与独立先红后绿复现

逐行审读 `git diff S_REWORK D_REWORK -- dsh-pf-route-config/src/progress-service.js dsh-pf-route-config/test/progress-service.test.mjs`，确认仅修脱敏边界、零断言弱化与安全守卫不变；在系统 tmpdir 用 `git archive S_REWORK` + 拷入 `D_REWORK` 的 `progress-service.test.mjs` 独立跑出真实 **exit 1**（先红），再于干净 `D_REWORK` 树跑出真实 **exit 0**（后绿）；核查 `D_REWORK` 树内 builder 原件落仓。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C2-diff-and-red-green-audit.md`

### C3. 独立只读探针全边界复跑（含空格路径、相对路径、正文与防回溯）

在系统 tmpdir 独立编写只读探针针对干净 `D_REWORK` 树实测：F-01 原句完整变 `（[path]）`、括号/引号且末段含空格路径完整脱敏、无引号句中含空格路径完整脱敏且保留后续标点/正文与相对路径、`src/core/scheduler.ts` 与 `dsh-pf-route-config/client.js` 零误伤、10,000 字符病理串耗时 `< 50ms`。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C3-spaced-path-independent-probe.md`

### C4. 插件 5 套全测、根仓定向回归、`node --check`、`typecheck` 与 `docs:check`

在干净 `D_REWORK` 树上独立复跑 5 份插件 JS `node --check`、插件 5 套全测、根仓 `tests/progress.test.ts` 与 `tests/active-runs.test.ts`、`npm run typecheck`、`npm run docs:check` 全 exit 0，确认首轮审计通过项零回退。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C4-plugin-and-root-regressions.md`

### C5. 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check` 真实 exit 0

在干净 `D_REWORK` 工作树上（获 lead 独占授时后）按 OP-008 执行 pre / mid / post `ps` 采样确认零外部并发后，独占运行完整 `/usr/bin/time -p npm run check`，必须取得真实 **exit 0**（零失败、零取消、零跳过），跑后复核仍 clean。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C5-exclusive-full-check.md`

### C6. 极窄写集、双侧机械自检与严格三选一结论

独立核对 `git diff --name-status --no-renames S_REWORK D_REWORK` 与 `git diff --check S_REWORK D_REWORK` 仅含 builder 4 类允许路径；复跑 builder 四项机械自检与本审计自身对 `${PF_PANEL_REWORK_AUD_SETUP_OID:?}` 的机械自检；出具严格三选一结论并明确列出 limitation。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C6-scope-receipts-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 5 项绑定与 `D_PANEL → S_REWORK → D_REWORK` 血缘成立且 clean；受保护 UI/路由/主仓/设计文档/package.json 零 diff | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C1-binding-and-boundary.md |
| C2 | 仅修脱敏边界且无断言弱化/安全守卫退化；独立复现 `S_REWORK + 新测试` exit 1（先红）与 `D_REWORK` exit 0（后绿），builder 原件落仓 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C2-diff-and-red-green-audit.md |
| C3 | 独立只读探针验证 F-01 原句、括号/引号/无引号/末段含空格全变 `[path]`、相对路径与后续正文零误伤、10,000 字符病理串 `< 50ms` | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C3-spaced-path-independent-probe.md |
| C4 | 5 JS `node --check` + 插件 5 套全测 + 根仓 `progress`/`active-runs` 测试 + `typecheck` + `docs:check` 全 exit 0 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C4-plugin-and-root-regressions.md |
| C5 | 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check`（pre/mid/post 采样）真实 exit 0 且跑后 clean | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C5-exclusive-full-check.md |
| C6 | 写集严格仅 4 类允许路径，双侧机械自检全 exit 0，严格三选一结论与真实 DSH UI 未验限制明确 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C6-scope-receipts-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C6 全 `met`、无 P0/P1、独立复现先红后绿、独立全边界探针零泄漏零误伤无 ReDoS、插件 5 套与根仓定向全绿、干净 `D_REWORK` 树 OP-008 独占全量 `npm run check` 真实 exit 0 且写集纯净。**必须明示的限制**：真实 DSH 宿主重启后的视觉排版/深浅色对比度与浏览器点击联调尚未执行（留待 lead 合入后另验，本审计未重启 DSH 亦未点 UI）；未覆盖真实模型/网络；本审计不替代 lead 采纳合并、`gate` 或 `push`。
- **`CHANGES_REQUESTED`**（必须退修条件）：含空格绝对路径仍泄漏后缀、相对路径退化为 `src[path]`、无引号绝对路径吞噬后续正文或相对路径、存在明显回溯性能缺陷、删弱既有断言、改动受保护文件、新回归在 `S_REWORK` 上不红、先红后绿原件未落仓、写集越界或全量 check 非 0。
- **`BLOCKED`**（必须阻塞条件）：缺 lead 绑定 5 项变量、血缘断裂、工作树非 clean、`D_REWORK` 已被提前合入 `main` 或环境不可测。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 独立只读审计角色；仅写本审计回执与 `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/**`，绝不碰插件/主仓/测试/设计文档/旧证据。
- Transactions and side effects: 独立复现先红导出目录与探针脚本仅建于系统 tmpdir，绝不污染 `D_REWORK` 或主仓，绝不重启 DSH。
- Idempotency and concurrency: C5 严格按 OP-008 获 lead 授时后做 pre/mid/post `ps` 采样确认零外部并发再独占跑全量 check。
- Rejection paths: 缺 lead 绑定或对象/工作树异常立即报 `BLOCKED`，不私自替代提交。
- Red lines: 不抄 builder 自述代替实跑、不帮修代码、不伪称已验浏览器 UI、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-25 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + `docs/engineering/tasks` + 证据；builder + `dsh-pf-route-config/src/progress-service.js` + 测试；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008；拒绝 L-001、OP-003、OP-006、OP-009、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 独立独占全量 `npm run check` 必须完整留存 pre/mid/post `ps` 采样日志与真实 exit 0 原件。
- Evidence: operator ledger OP-008；2026-12-25 `lesson suggest --include-kit --role=builder --path=dsh-pf-route-config/src/progress-service.js --tag=测试 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本返修仅修 `progress-service.js` 单点脱敏边界。
- OP-003: linked worktree git hooks 路径经验；本审计只读不操作 hooks。
- OP-006: `doc_impact` 字段设计经验；本审计仅复核不新增字段。
- OP-009: 封存临时锁删除顺序经验；本审计严格只读不执行封存写入。
- OP-012: 预算 reserve/begin 生命周期经验；本返修未改预算闸。

## Document impact

- Note: 独立只读返修审计任务，仅输出本审计回执与审计证据目录，不修改源码、插件、测试、设计文档或既有文件。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何插件代码、主仓源码、测试、设计合同、旧任务或 builder 证据/回执。
- [ ] 严禁在缺 lead 绑定 5 项变量时猜测或借用 `main` 替代。
- [ ] 严禁跳过独立 `S_REWORK + D_REWORK 新测试` 先红复现，严禁抄 builder 断言而不独立运行含空格路径探针。
- [ ] 严禁重启 DSH 或伪称已验浏览器 UI，严禁在存在并发测试进程时采信全量 `npm run check`。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁自代 lead 裁决。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: 绑定与血缘 git 校验、受保护文件零 diff、逐行审读 `progress-service.js` / `progress-service.test.mjs`、5 份插件 JS `node --check`、`npm run typecheck`、`npm run docs:check`、双侧机械自检。
- Unit/integration: tmpdir `git archive S_REWORK` + `D_REWORK` 新测试独立先红（exit 1）→ `D_REWORK` 后绿（exit 0）；独立只读全边界/防回溯探针；插件 5 套全测 + 根仓 `progress`/`active-runs`；干净 `D_REWORK` 树 OP-008 独占全量 `npm run check`（真实 exit 0）。
- Negative cases: `src/core/scheduler.ts` 与 `dsh-pf-route-config/client.js` 零误伤、`see /Users/secret/file.ts and src/core/scheduler.ts` 不吞后续正文、10,000 字符病理串 `< 50ms`。
- Unverified: 真实 DSH 宿主重启与浏览器视觉/点击联调（留待 lead 合入后另验）、真实模型/网络、未执行 gate/merge/push。

## 派单预算

- Effective minutes: 50
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: F-01 单函数 diff 审查、独立先红后绿复现、独立全边界与防回溯探针、插件 5 套与根仓回归、干净树 OP-008 独占全量 `npm run check` 与双侧机械自检。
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
- question: 是否将 `PF-TASK-PANEL-V2-01-REWORK-01-AUD` 与返修实现同批审签入 `S_REWORK`，待 builder 交付 `D_REWORK` 后绑定全部 5 项对象派发独立只读审计？
- options: A（同批审签入 `S_REWORK`；待 builder 交付 `D_REWORK` 后绑定全部 5 项变量派发独立只读审计）/ B（调整 C1–C6 审计判据后再签收）
- recommendation: A：同批签收可前置锁定独立先红后绿复现、含空格路径与防误伤/防回溯探针、零越权改动与干净树 OP-008 独占全量 exit 0 门槛。
- consequence: 审签仅确立返修审计标准，不代表已派审或通过；最终结论须待独立审计席实跑 `D_REWORK` 后出具。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（五项绑定、血缘与受保护文件零改动）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_PANEL_REWORK_D_OID:?}`、`${PF_PANEL_REWORK_D_TREE:?}`、`${PF_PANEL_REWORK_S_OID:?}`、`${PF_PANEL_REWORK_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_PANEL_REWORK_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_PANEL_REWORK_WORKTREE:?}" merge-base --is-ancestor 23d79f4dcfab5394bcf5f565a7cd1905dfe3c486 "${PF_PANEL_REWORK_S_OID:?}"`、`git -C "${PF_PANEL_REWORK_WORKTREE:?}" merge-base --is-ancestor "${PF_PANEL_REWORK_S_OID:?}" "${PF_PANEL_REWORK_D_OID:?}"`、`git -C "${PF_PANEL_REWORK_WORKTREE:?}" status --porcelain`、`git merge-base --is-ancestor "${PF_PANEL_REWORK_D_OID:?}" main`（须返回 1）；`git -C "${PF_PANEL_REWORK_WORKTREE:?}" diff "${PF_PANEL_REWORK_S_OID:?}" "${PF_PANEL_REWORK_D_OID:?}" -- dsh-pf-route-config/client.js dsh-pf-route-config/index.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/locale/ dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs src/ tests/ docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md package.json`（须为空）
- 预期退出码：绑定与祖先链 exit 0；未合入 `main` exit 1；受保护文件 diff 为空
- 关键输出：全部 OID、血缘、clean 与零改动证明
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C1-binding-and-boundary.md`
- 失败时如何记/停：缺绑定或异常立即停报 `BLOCKED`；受保护文件有改动记 P1 退修

### C2 执行路线（逐行 diff 审查与独立先红后绿复现）

- 判据：C2
- 执行角色：auditor（只读；先红导出仅放系统 tmpdir）
- 工具：`git`、`git archive`、`node --test`
- 工作目录：tmpdir（先红）与 `${PF_PANEL_REWORK_WORKTREE:?}`（diff 与后绿）
- 输入：`${PF_PANEL_REWORK_S_OID:?}`、`${PF_PANEL_REWORK_D_OID:?}`
- 精确命令或发现方法：`git -C "${PF_PANEL_REWORK_WORKTREE:?}" diff "${PF_PANEL_REWORK_S_OID:?}" "${PF_PANEL_REWORK_D_OID:?}" -- dsh-pf-route-config/src/progress-service.js dsh-pf-route-config/test/progress-service.test.mjs`；在 tmpdir 用 `git archive "${PF_PANEL_REWORK_S_OID:?}"` 导出旧基线后仅拷入 `D_REWORK` 的 `dsh-pf-route-config/test/progress-service.test.mjs` 运行 `node --test dsh-pf-route-config/test/progress-service.test.mjs`（须真实 exit 1）；随后在 `${PF_PANEL_REWORK_WORKTREE:?}` 运行同命令（须真实 exit 0）；核查 `git ls-tree -r --name-only "${PF_PANEL_REWORK_D_OID:?}" -- docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01`
- 预期退出码：先红 exit 1；后绿 exit 0
- 关键输出：diff 审查结论、独立先红失败详情、后绿通过数与 builder 原件落仓清单
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C2-diff-and-red-green-audit.md`
- 失败时如何记/停：先红不成立、弱化断言、扩大 env 白名单或原件未落仓即记 P1 退修

### C3 执行路线（独立只读全边界与防回溯探针）

- 判据：C3
- 执行角色：auditor（只读；临时探针仅建系统 tmpdir）
- 工具：`node`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 树中的 `dsh-pf-route-config/src/progress-service.js`
- 精确命令或发现方法：在 tmpdir 编写并运行独立只读探针脚本（保存探针脚本与完整输出至审计证据目录），直接导入 `projectProgressForPanel` 测试 F-01 原句、括号/引号/无引号/末段含空格路径、相对路径零误伤、后续正文不吞噬、Windows 盘符路径与 10,000 字符病理串 `< 50ms`
- 预期退出码：探针脚本 exit 0
- 关键输出：逐项边界实测结果与病理串实测耗时
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C3-spaced-path-independent-probe.md`
- 失败时如何记/停：任一泄漏、误伤或回溯超限即记 P1 退修

### C4 执行路线（插件 5 套全测、根仓定向回归与静态检查）

- 判据：C4
- 执行角色：auditor（只读）
- 工具：`node --check`、`node --test`、`npm`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 树
- 精确命令或发现方法：`node --check dsh-pf-route-config/index.js dsh-pf-route-config/client.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/progress-service.js`、`node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`、`node --test tests/progress.test.ts tests/active-runs.test.ts`、`npm run typecheck`、`npm run docs:check`
- 预期退出码：全部 exit 0
- 关键输出：插件 5 套与根仓定向通过数、0 fail、静态检查全 exit 0
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C4-plugin-and-root-regressions.md`
- 失败时如何记/停：任一失败即记 P1 退修

### C5 执行路线（干净 `D_REWORK` 树 OP-008 独占完整 `npm run check`）

- 判据：C5
- 执行角色：auditor（只读；获 lead 独占授时后）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（零外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（周期 mid 采样）→ post `ps` 采样 → `git status --porcelain` 复核 clean
- 预期退出码：真实 **exit 0**
- 关键输出：测试总数、通过数、零失败/零取消/零跳过、耗时、采样日志与跑后 clean
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C5-exclusive-full-check.md`
- 失败时如何记/停：非 0 即退修

### C6 执行路线（极窄写集、双侧机械自检与三选一结论）

- 判据：C6
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 `D_REWORK` 用 `${PF_PANEL_REWORK_WORKTREE:?}`）
- 输入：`${PF_PANEL_REWORK_S_OID:?}`、`${PF_PANEL_REWORK_D_OID:?}`、`${PF_PANEL_REWORK_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_PANEL_REWORK_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_PANEL_REWORK_S_OID:?}" "${PF_PANEL_REWORK_D_OID:?}"`、`git -C "${PF_PANEL_REWORK_WORKTREE:?}" diff --check "${PF_PANEL_REWORK_S_OID:?}" "${PF_PANEL_REWORK_D_OID:?}"`；复跑 builder 四项机械自检；在主仓对本审计回执运行 `task validate`、`receipt check`、`check-return --base="${PF_PANEL_REWORK_AUD_SETUP_OID:?}"`
- 预期退出码：全部 exit 0
- 关键输出：仅 4 类允许路径、双侧机械自检 0 error、三选一结论与真实 DSH UI 未验限制明确
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/C6-scope-receipts-verdict.md`
- 失败时如何记/停：写集越界或机械自检报错即退修

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01-AUD.md
- Hand off: read-only audit (`requireCommit=false`); do not modify plugin/source/tests/design/old evidence, do not restart DSH, do not run gate/commit/merge/push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_PANEL_REWORK_AUD_SETUP_OID:?}`
- Report back: verdict, per-criterion table (C1–C6), Findings (P0/P1/P2), exact commands and exit codes, limitations (explicitly including post-restart DSH host visual/click check left for lead) and unverified items
