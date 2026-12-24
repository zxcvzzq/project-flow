---
title: Task Brief - PF-TASK-PANEL-V2-01-REWORK-01
doc_type: task_brief
status: prepared
owner: builder-task-panel-v2-rework-01
last_verified: 2026-12-25
verified_against: b66927cdb8db8ce783fd1455323e8d4b60eb2607
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-TASK-PANEL-V2-01-REWORK-01/v1
  content_sha256: 3916a982dc17fbf87ab0c70683dbdb76736b977c22eaed398f17e6f1ee61ea4b
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-TASK-PANEL-V2-01-REWORK-01 · 修复含空格绝对路径脱敏边界

## Task facts

- Task ID: `PF-TASK-PANEL-V2-01-REWORK-01`（待 lead 审签迁入并基于 `D_PANEL` 冻结返修基线 `S_REWORK`）
- Role: `builder`（可写，严格限于 4 类 `allowed_paths`；与独立只读审计 `PF-TASK-PANEL-V2-01-REWORK-01-AUD` 同批起草审签）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline on `main`: `b66927cdb8db8ce783fd1455323e8d4b60eb2607`（`tree` = `9640f29f068d0d0d3d8b59a72dbbba192efb1591`，已记录 `审查-PF-TASK-PANEL-V2-01-AUD-2026-12-25.md` 与 `交付-PF-TASK-PANEL-V2-01-AUD.md`）
- Rework branch base candidate `D_PANEL`: `23d79f4dcfab5394bcf5f565a7cd1905dfe3c486`（`tree` = `62daf5ca1121b2a77fcd3fd6ffd5b4dc1594a1f7`，父提交 `1ca2f170141d5fbfba0aa46e17c2ca12bb621d97`，原 setup `S_PANEL = 080af007e2417d56d4c28018f2676b426360334a`，未合入 `main`）
- **实际施工基线 `${PF_PANEL_REWORK_S_OID:?}`（lead 从 `D_PANEL` 切出返修 setup 分支提交本对任务形成 `S_REWORK`）与独立干净工作树 `${PF_PANEL_REWORK_WORKTREE:?}` 由 lead 派工时绑定并错开其它独占门禁授时；本任务书不编造 SHA**。

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格在 4 类 `allowed_paths` 内按先红后绿实施最小修复、落仓原始日志与十节 `READY_FOR_REVIEW` 回执；不扩权改其它源码/UI/设计文档、不重启真实 DSH、不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

关闭面板 V2 首轮独立只读审计 `PF-TASK-PANEL-V2-01-AUD` 的唯一阻断缺陷 F-01（P1）：
- **已核实根因**：`D_PANEL` 中 `dsh-pf-route-config/src/progress-service.js:188-193` 的 `redactAbsolutePaths` 使用 `/(^|[\s(\uFF08[\{"'`:：=,])((?:\/[A-Za-z0-9._-]+)+)/g`，遇路径段内空格即截断；输入 `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` 会被部分脱敏成 `（[path] NEXT.app/Contents/Resources/app.asar）`，泄漏宿主应用路径后缀，违反 `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md:73` 的脱敏要求；原回归 `progress-service.test.mjs:867` 只覆盖了连字符 `DSH-NEXT.app` 变体。
- **Lead 裁决的最小修复目标**：仅修复 `dsh-pf-route-config/src/progress-service.js` 中含空格 POSIX 绝对路径的脱敏边界，确保含空格绝对路径在括号、引号与无引号正文场景下均完整脱敏为 `[path]` 且不留后缀泄漏；同时严格保留相对路径（如 `src/core/scheduler.ts`、`dsh-pf-route-config/client.js`）原样、不吞噬无引号绝对路径之后的正常正文或后续相对路径、无 ReDoS 回溯风险；在 `dsh-pf-route-config/test/progress-service.test.mjs` 补齐先红后绿回归并跑通插件 5 套、根仓定向与干净树 OP-008 独占全量 `npm run check` exit 0。

## Allowed paths

- `dsh-pf-route-config/src/progress-service.js`（唯一允许修改的实现文件：仅修复 `redactAbsolutePaths` 含空格绝对路径脱敏边界，保留全部既有安全与只读约束）
- `dsh-pf-route-config/test/progress-service.test.mjs`（唯一允许修改的测试文件：新增能稳定复现 F-01 及全边界的先红后绿回归，不删弱任何既有断言）
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/**`（本返修任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md`（本返修任务十节回执）

## Forbidden paths

- 插件内其它受保护文件：`dsh-pf-route-config/client.js`、`dsh-pf-route-config/index.js`、`dsh-pf-route-config/src/service.js`、`dsh-pf-route-config/src/routing.js`、`dsh-pf-route-config/package.json`、`dsh-pf-route-config/cordis.patch.yml`、`dsh-pf-route-config/icon.svg`、`dsh-pf-route-config/locale/**`、`dsh-pf-route-config/README.md`、`dsh-pf-route-config/docs/DETAIL.md`、`dsh-pf-route-config/test/bundle.test.mjs`、`dsh-pf-route-config/test/routing.test.mjs`、`dsh-pf-route-config/test/service.test.mjs`、`dsh-pf-route-config/test/host-progress-endpoint.test.mjs`。
- 仓库主代码、配置与历史文件：`src/**`、`tests/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/RUNBOOK.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、前序与本批任务包/书/回执/证据、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改 `client.js`、`index.js`、`src/service.js`、`src/routing.js`、`src/**`、`tests/**`、`PANEL-V2-DESIGN.md` 或任何既有任务/回执/证据。
- 不修改或回退已通过首轮审计的当前阶段过滤、Rules A/B/C 采纳判定、最近 5 条富化、三源运行中信号、Tab 顺序、49 个 CSS Design Tokens 或标题「PF 任务面板」。
- 不重启真实 DSH 宿主、不调用真实模型/网络、不新增依赖，不合入 `main`、不跑 `gate` 或 `push`。

## Technical details & stopping points

1. **`redactAbsolutePaths` 精确边界设计注意（防止两种常见错误）**：
   - **错误 1（当前 F-01）**：在路径内遇到第一个空格就停止，导致 `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` 变成 `（[path] NEXT.app/Contents/Resources/app.asar）`。
   - **错误 2（贪婪跨空格误伤正文）**：若把整段空白后的字符无条件吃掉，会导致：
     - `see /Users/secret/file.ts and src/core/scheduler.ts` 把 ` and src/core/scheduler.ts` 一并吃掉，破坏相对路径保留；
     - `failed at /Users/someone/private/secret/project/src/cli.ts ` + `'x'.repeat(400)`（既有 `progress-service.test.mjs:688`）吞掉后续 `x...` 字符。
   - **推荐的清晰、线性时间（零 ReDoS）脱敏边界**：
     - 场景 A（**显式成对分隔符内的 POSIX 绝对路径**）：当绝对路径紧跟在 `(`、`（`、`"`、`'`、`` ` ``、`[` 之后，且直到对应右分隔符 `)`、`）`、`"`、`'`、`` ` ``、`]`（或逗号/分号/换行）之前都是合法路径字符（含段内单/多空格且至少包含 `/` 如 `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` 或 `"/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT"`），把整个路径（包含末段空格如 `DSH NEXT`）完整替换为 `[path]`，并保留左右成对标点；注意不跨越 `,`、`;`、`，`、`。`、`与`、`和` 或英文连词 ` and `/` or ` 后紧跟另一路径的边界。
     - 场景 B（**无引号/无括号正文中的 POSIX 绝对路径**）：从绝对路径起点边界 `(^|[\s(\uFF08[\{"'`:：=,])` 的 `/[A-Za-z0-9._-]+` 起，允许**中间目录段**含段内空格并继续以 `/[A-Za-z0-9._-]+` 延展（例如 `/Applications/DSH NEXT.app/Contents/Resources/app.asar`、`/Users/alice/My Projects/app/src/cli.ts`），但**绝不**把已带扩展名的独立文件后跟 ` and ` / ` or ` / ` with ` / 中文连接词再接相对路径（如 `/Users/secret/file.ts and src/core/scheduler.ts`）合并成同一路径，也**绝不**吃掉路径结尾之后的尾随空格与普通正文（如 `...src/cli.ts xxxxx`）；可用小而清晰的无回溯词法扫描循环（`O(n)`）替代易回溯嵌套量词正则，既彻底消除 ReDoS，又让括号/引号与正文规则一眼可读可审！
     - 场景 C（**相对路径零误伤与 Windows 盘符路径持续脱敏**）：`src/core/scheduler.ts`、`dsh-pf-route-config/client.js` 起点前是字母而非路径边界符，保持 100% 原样；Windows 盘符路径（如 `C:\Users\secret\a.ts`）持续替换为 `[path]`。
2. **必测矩阵（`dsh-pf-route-config/test/progress-service.test.mjs`）**：
   - F-01 原句：`（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` → `（[path]）`（同时在 `current[0].title`、`diagnostics[0].message` 与 `reviews.recent[0].title` 中验证）；
   - 括号/引号且末段含空格：`(/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT)` → `([path])`、`"/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT"` → `"[path]"`、`'/Users/alice/My Projects/App V2/index.js'` → `'[path]'`、`` `/Users/alice/Application Support/DSH NEXT/cfg.json` `` → `` `[path]` ``；
   - 无引号正文与标点边界：`failed at /Applications/DSH NEXT.app/Contents/Resources/app.asar, retry` → `failed at [path], retry`、`路径 /Users/alice/My Projects/app/src/cli.ts。请检查` → `路径 [path]。请检查`、`修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts` → `修复 [path] 与 src/core/scheduler.ts`、`see /Users/alice/My Folder/file.ts and src/core/scheduler.ts` → `see [path] and src/core/scheduler.ts`；
   - 防误伤反例：`see /Users/secret/file.ts and src/core/scheduler.ts` → `see [path] and src/core/scheduler.ts`（相对路径完好、无 `src[path]`）；`dsh-pf-route-config/client.js` 完好；既有 `stderr` 688 行测试继续原样通过；
   - 防 ReDoS 性能断言：对 10,000 字符重复 `/a b /c d ` 病理串调用脱敏在 `< 50ms` 内返回。
3. **跨分支读档提示**：若 `S_REWORK` 从 `D_PANEL` 直接切出而未含 `main` 提交 `b66927c`，可用 `git show b66927cdb8db8ce783fd1455323e8d4b60eb2607:docs/engineering/review/审查-PF-TASK-PANEL-V2-01-AUD-2026-12-25.md` 只读核对 lead 裁决单。
4. **硬停止点**：若发现必须修改 `client.js`、`index.js`、`bundle.test.mjs`、`PANEL-V2-DESIGN.md` 或主仓任何文件，立即停报 lead，严禁越界写。

## Work items

### C1. 先红后绿复现 F-01 与 `redactAbsolutePaths` 最小修复

先在未修改 `progress-service.js` 前把复现 F-01 的新回归写入 `progress-service.test.mjs` 并实跑落仓首红（exit 1）；随后仅在 `progress-service.js` 修复含空格绝对路径脱敏边界（保持线性时间无 ReDoS 与全部安全守卫），重跑同命令落仓转绿（exit 0）。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C1-red-green-and-redaction-fix.md`

### C2. 全边界用例完整性、相对路径零误伤与防 ReDoS 验证

确保 `progress-service.test.mjs` 完整覆盖全角/半角括号与引号内含空格路径（含末段含空格）、无引号正文与标点边界、相对路径 `src/core/scheduler.ts`/`dsh-pf-route-config/client.js` 零误伤、不吞噬后续正文、Windows 盘符路径及病理串 `< 50ms` 无回溯。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C2-spaced-path-and-boundary-tests.md`

### C3. 插件 5 套全测、根仓定向回归、`node --check`、`typecheck` 与 `docs:check`

运行插件全部 5 份测试、5 份 JS `node --check`、根仓 `tests/progress.test.ts` 与 `tests/active-runs.test.ts`、`npm run typecheck`、`npm run docs:check` 全 exit 0，确认既有 V2 已通过项零回退。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C3-plugin-and-root-regressions.md`

### C4. 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

在 lead 独占授时窗口内按 OP-008 做 pre / mid / post `ps` 采样确认零外部并发后，独占运行 `/usr/bin/time -p npm run check` 取得真实 exit 0（零失败、零取消、零跳过），日志与采样落仓。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C4-exclusive-full-check.md`

### C5. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_PANEL_REWORK_S_OID:?}` 仅含 4 类允许路径，`git diff --check` 与 4 项机械自检全 exit 0；十节回执如实写明真实 DSH 重启与浏览器 UI 留待 lead 合入后实测，仅标 `READY_FOR_REVIEW`，于返修分支本地提交 `D_REWORK`。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | F-01 回归在旧实现真实首红（exit 1）→ 仅改 `dsh-pf-route-config/src/progress-service.js` 修复含空格绝对路径脱敏边界后转绿（exit 0），日志落仓 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C1-red-green-and-redaction-fix.md |
| C2 | 覆盖括号/引号/无引号/末段含空格/标点/多字段与病理串 `< 50ms` 无回溯；相对路径 `src/core/scheduler.ts` 与后续正文零误伤，无断言弱化 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C2-spaced-path-and-boundary-tests.md |
| C3 | 插件 5 套测试 + 5 JS `node --check` + 根仓 `progress`/`active-runs` 测试 + `typecheck` + `docs:check` 全 exit 0，V2 已通过项零回退 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C3-plugin-and-root-regressions.md |
| C4 | 干净树 OP-008 独占完整 `npm run check`（pre/mid/post `ps` 采样）真实 exit 0（零失败/零取消/零跳过），日志落仓 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C4-exclusive-full-check.md |
| C5 | 写集严格仅 4 类允许路径，`git diff --check` 与 4 项机械自检全 exit 0，十节回执如实列未验并仅标 `READY_FOR_REVIEW`，本地提交 `D_REWORK` 不碰 main/gate/push | docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅改 `dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/test/progress-service.test.mjs`、本返修证据目录与回执；绝不碰 `client.js`、`index.js`、`service.js`、`routing.js`、`src/**`、`tests/**` 或 `PANEL-V2-DESIGN.md`。
- Transactions and side effects: 仅改纯字符串脱敏函数与离线单测，零写盘、零网络、不重启 DSH。
- Idempotency and concurrency: 全量 `npm run check` 须等 lead 独占授时并按 OP-008 保留 pre/mid/post `ps` 采样。
- Rejection paths: 缺 lead 绑定 `${PF_PANEL_REWORK_S_OID:?}` / `${PF_PANEL_REWORK_WORKTREE:?}` 或发现需改 `allowed_paths` 之外文件立即停报 lead。
- Red lines: 不退化相对路径为 `src[path]`、不吞噬后续正文、不删弱既有断言、不引入 ReDoS、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-25 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + `dsh-pf-route-config/src/progress-service.js` + 测试；auditor + `docs/engineering/tasks` + 证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008；拒绝 L-001、OP-003、OP-006、OP-009、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C4 最终全量 `npm run check` 必须按 OP-008 留存 pre/mid/post `ps` 采样日志并在 lead 授时独占窗口执行。
- Evidence: operator ledger OP-008；2026-12-25 `lesson suggest --include-kit --role=builder --path=dsh-pf-route-config/src/progress-service.js --tag=测试 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本返修仅修 `progress-service.js` 单点脱敏函数。
- OP-003: linked worktree git hooks 路径经验；本返修不操作 git hooks。
- OP-006: `doc_impact` 字段设计经验；本返修不改设计文档，已在 `doc_impact.note` 说明。
- OP-009: 封存临时锁删除顺序经验；本返修严格只读不写锁。
- OP-012: 预算 reserve/begin 生命周期经验；本返修不涉及运行预算闸。

## Document impact

- Note: 仅修复 `dsh-pf-route-config/src/progress-service.js` 的含空格绝对路径脱敏边界并补回归测试，满足 `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md` 既有脱敏示例要求；本返修不改任何设计或产品文档，仅交付回执与证据。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 `client.js`、`index.js`、`src/service.js`、`src/routing.js`、`bundle.test.mjs`、`src/**`、`tests/**`、`PANEL-V2-DESIGN.md` 或 `package.json`。
- [ ] 严禁把相对路径（如 `src/core/scheduler.ts`）再次误脱敏为 `src[path]`，严禁吞噬无引号绝对路径之后的正常正文或后续相对路径。
- [ ] 严禁删除或弱化既有 `progress-service.test.mjs` 断言，严禁破坏 `ELECTRON_RUN_AS_NODE=1` 与 7 键 env 白名单或引入 ReDoS。
- [ ] 严禁漏留先红后绿原始日志与 OP-008 pre/mid/post `ps` 采样原件，严禁重启真实 DSH 或伪称已验浏览器 UI。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交 `D_REWORK`；不自称 `ACCEPTED`、不碰 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3000

## Verification plan

- Static checks: 5 份插件 JS `node --check`、`npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_PANEL_REWORK_S_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_PANEL_REWORK_S_OID:?}`。
- Unit/integration: 先红（旧实现跑 F-01 新回归 exit 1）→ 后绿（修后同命令 exit 0）；插件 5 套全测；根仓 `progress`/`active-runs` 定向回归；干净树 OP-008 独占完整 `npm run check`（真实 exit 0）。
- Negative cases: `see /Users/secret/file.ts and src/core/scheduler.ts` 与 `failed at /Users/someone/private/secret/project/src/cli.ts ` + `'x'.repeat(400)` 不吞后续文本；相对路径不误脱敏；10,000 字符病理串 `< 50ms` 无回溯。
- Unverified: 真实 DSH 宿主重启与浏览器视觉/点击联调（留待 lead 合入后实测，不得由 builder 重启 DSH）。

## 派单预算

- Effective minutes: 45
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 单函数 `redactAbsolutePaths` 边界修复 + 全边界含空格路径/防误伤/防回溯回归先红后绿 + 插件 5 套与根仓定向回归 + OP-008 独占全量 `npm run check`。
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
- question: 是否审签 `PF-TASK-PANEL-V2-01-REWORK-01` 与成对独立审计 `PF-TASK-PANEL-V2-01-REWORK-01-AUD`，基于 `D_PANEL`（`23d79f4dcfab5394bcf5f565a7cd1905dfe3c486`）切出返修 setup 分支提交形成 `S_REWORK` 后派工？
- options: A（审签迁入并基于 `D_PANEL` 冻结 `S_REWORK` 后派 builder 实施极窄修复，交付 `D_REWORK` 后派独立只读审计）/ B（调整脱敏边界用例或写集后再签收）
- recommendation: A：单点关闭 F-01，确保含空格绝对路径零泄漏且不误伤相对路径与正文，保持既有全部已通过 V2 特性零回退。
- consequence: 签收仅授权离线返修与交付 `READY_FOR_REVIEW`，不替代返修后独立只读审计、真实 DSH 重启 UI 实测、gate 或 push。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（先红后绿复现 F-01 与 `redactAbsolutePaths` 最小修复）

- 判据：C1
- 执行角色：builder（先仅改 `progress-service.test.mjs` 跑首红，再改 `progress-service.js` 跑转绿）
- 工具：文件编辑、`node --test`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：`dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/test/progress-service.test.mjs`
- 精确命令或发现方法：未改实现前跑 `node --test dsh-pf-route-config/test/progress-service.test.mjs` 落仓首红日志（exit 1）→ 仅在 `progress-service.js` 修复含空格绝对路径脱敏边界后重跑同命令落仓转绿日志（exit 0）
- 预期退出码：首红 exit 1；修复后 exit 0
- 关键输出：首红明确复现 `（[path] NEXT.app/Contents/Resources/app.asar）` 泄漏，修复后全绿零失败
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C1-red-green-and-redaction-fix.md`
- 失败时如何记/停：若发现需改 `allowed_paths` 之外文件立即停报 lead

### C2 执行路线（全边界覆盖、相对路径零误伤与防 ReDoS）

- 判据：C2
- 执行角色：builder
- 工具：`node --test`、`git diff`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：`dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/test/progress-service.test.mjs`
- 精确命令或发现方法：运行 `node --test dsh-pf-route-config/test/progress-service.test.mjs` 与 `git diff "${PF_PANEL_REWORK_S_OID:?}" -- dsh-pf-route-config/src/progress-service.js dsh-pf-route-config/test/progress-service.test.mjs`
- 预期退出码：全部 exit 0
- 关键输出：括号/引号/无引号含空格路径全变 `[path]`、相对路径 `src/core/scheduler.ts` 与后续正文零误伤、病理串 `< 50ms`
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C2-spaced-path-and-boundary-tests.md`
- 失败时如何记/停：出现误吞正文或相对路径退化立即修正后重跑

### C3 执行路线（插件 5 套、根仓定向、`node --check`、`typecheck`、`docs:check`）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、`node --check`、`npm`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：修改后的工作树
- 精确命令或发现方法：`node --check dsh-pf-route-config/index.js dsh-pf-route-config/client.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/progress-service.js`、`node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`、`node --test tests/progress.test.ts tests/active-runs.test.ts`、`npm run typecheck`、`npm run docs:check`
- 预期退出码：全部 exit 0
- 关键输出：插件 5 套通过数、根仓定向通过数、静态检查全 exit 0
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C3-plugin-and-root-regressions.md`
- 失败时如何记/停：任一非 0 立即停查根因并原样留证

### C4 执行路线（干净工作树 OP-008 独占完整 `npm run check`）

- 判据：C4
- 执行角色：builder（获 lead 独占授时后）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：通过 C3 的工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（零外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（期间周期 mid 采样）→ post `ps` 采样；全量日志与采样落仓
- 预期退出码：真实 exit 0（零失败、零取消、零跳过）
- 关键输出：总测试数、通过数、零失败、耗时与采样汇总
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C4-exclusive-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（极窄写集、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_PANEL_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_PANEL_REWORK_S_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check "${PF_PANEL_REWORK_S_OID:?}"`、`git -c core.quotePath=false diff --name-status --no-renames "${PF_PANEL_REWORK_S_OID:?}"`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md --base="${PF_PANEL_REWORK_S_OID:?}" --json`；全通后于返修分支本地提交 `D_REWORK`
- 预期退出码：全部 exit 0
- 关键输出：仅 4 类允许路径、0 error、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md
- Hand off: commit locally on the rework delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against the lead-frozen rework baseline `${PF_PANEL_REWORK_S_OID:?}`
- Report back: delivery commit `D_REWORK` OID, changed files, exact commands and exit codes, unverified items (explicitly including post-restart DSH host visual/click check left for lead), deviations
