---
title: Task Brief - PF-DOCK-PROGRESS-TAB-01-REWORK-01
doc_type: task_brief
status: prepared
owner: builder-dock-progress-rework-01
last_verified: 2026-12-24
verified_against: a6b3b7bbf0dbd7a97efb7b2abae14b08e9992100
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-DOCK-PROGRESS-TAB-01-REWORK-01/v1
  content_sha256: a422a988aa2227dde6a05ebac11af90ed1c6fc3e4f1de69397003dafb5dc2a78
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-DOCK-PROGRESS-TAB-01-REWORK-01 · 最小修复 Electron 宿主进度子进程启动环境变量

## Task facts

- Task ID: `PF-DOCK-PROGRESS-TAB-01-REWORK-01`（待 lead 审签迁入并冻结返修基线 `S_REWORK`）
- Role: `builder`（可写，严格限于 allowed_paths 5 类路径；成对独立审计任务同批交付审签）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline H: `main` = `a6b3b7bbf0dbd7a97efb7b2abae14b08e9992100`（`tree` = `0b405479a2021fae5c3de7d02121e58e5c7c085f`）
- **实际施工基线 `${PF_REWORK_S_OID:?}`（lead 从原基线建返修分支提交本对任务形成 `S_REWORK`）与独立干净工作树 `${PF_REWORK_WORKTREE:?}` 由 lead 派工时绑定；本任务书不编造 SHA**。

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格在 allowed_paths 内先红后绿实施最小修复、落仓原始日志与十节 `READY_FOR_REVIEW` 回执；不重启真实 DSH、不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

修复真实 DSH Electron 宿主中点击 Dock「PF 模型路由与进度」面板「进度」Tab 调用 `GET /pf-route-config/progress` 返回 `502 PROGRESS_INVALID_OUTPUT`（`flow progress did not return valid JSON`）的运行期缺陷：
- **已核实根因**（`dsh-pf-route-config/src/progress-service.js` 第 401–481 行）：`runProgress` 将宿主 `process.execPath` 当作 Node 传给 `execFile`，而 `buildChildEnv()` 仅返回 `GIT_OPTIONAL_LOCKS: '0'`、`GIT_TERMINAL_PROMPT: '0'` 与白名单 `PATH`/`HOME`/`LANG`/`LC_ALL`。在 Electron 主进程里 `process.execPath` 指向打包后的 Electron 可执行文件（而非独立 `node`），缺少 `ELECTRON_RUN_AS_NODE=1` 时子进程以 Electron 应用而非 Node CLI 模式启动，stdout 不是 JSON；原测试全靠注入 `_execRunner` 或纯 `node` 进程且未断言 `env`，未能拦截该缺陷。
- **最小修复方案**：仅在 `buildChildEnv()` 为该次 `execFile` 子进程显式注入 `ELECTRON_RUN_AS_NODE: '1'`（只在子进程 `env` 对象中，绝不改写宿主 `process.env`，不扩大白名单，不依赖外部 shell/`launchctl` 导出；在纯 Node 下该变量无副作用）；完整保留 `shell: false`、timeout/maxBuffer、只读与绝对路径脱敏语义。

## Allowed paths

- `dsh-pf-route-config/src/progress-service.js`（唯一允许修改的实现文件：仅在 `buildChildEnv()` 注入 `ELECTRON_RUN_AS_NODE: '1'`，不削弱生产代码或安全边界）
- `dsh-pf-route-config/test/progress-service.test.mjs`（唯一允许修改的测试文件：新增先红后绿回归测试，验证 `ELECTRON_RUN_AS_NODE: '1'`、宿主 `process.env` 不变与非白名单宿主变量零泄漏，且永久单测不硬编码 `/Applications/...`）
- `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`（仅最小补充 §2.1 子进程 `env` 的 `ELECTRON_RUN_AS_NODE: '1'` 约束与验证事实，严禁重写设计，对应 `doc_impact.update`）
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/**`（本返修任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md`（本返修任务十节回执）

## Forbidden paths

- 插件内禁止修改文件：`dsh-pf-route-config/client.js`、`dsh-pf-route-config/index.js`、`dsh-pf-route-config/src/service.js`、`dsh-pf-route-config/src/routing.js`、`dsh-pf-route-config/package.json`、`dsh-pf-route-config/cordis.patch.yml`、`dsh-pf-route-config/icon.svg`、`dsh-pf-route-config/locale/**`、`dsh-pf-route-config/README.md`、`dsh-pf-route-config/docs/DETAIL.md`、`dsh-pf-route-config/test/bundle.test.mjs`、`dsh-pf-route-config/test/routing.test.mjs`、`dsh-pf-route-config/test/service.test.mjs`、`dsh-pf-route-config/test/host-progress-endpoint.test.mjs`。
- 仓库主代码与历史文件：`src/**`、`tests/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/plans/next-phase-20261224/{PLAN,README}.md`、`docs/engineering/plans/next-phase-20261223/**`、`docs/engineering/plans/next-phase-20261222/**`、`docs/engineering/{review,ledger,experience,audit}/**`、前序与本批任务包/书/审计产物、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改 `client.js`、`index.js`、鉴权逻辑、路由保存/预览/撤回语义、`bundle.test.mjs`、`package.json` 或 `project-flow` 主 CLI 源码/测试。
- 不改写宿主 `process.env`，不向子进程开放多余宿主环境变量，不在永久单测中硬编码 `/Applications/...` 路径，不新增依赖或联网。
- 不重启真实 DSH 宿主，不执行真实浏览器 UI 点击测试（由 lead 在合并后另验；须在回执 `## 未验证` 如实注明）。

## Technical details & stopping points

1. **`dsh-pf-route-config/src/progress-service.js`（第 401–407 行 `buildChildEnv`）**：
   - 将子进程 env 初始化为：
     ```js
     function buildChildEnv() {
       const env = {
         ELECTRON_RUN_AS_NODE: '1',
         GIT_OPTIONAL_LOCKS: '0',
         GIT_TERMINAL_PROMPT: '0',
       };
       for (const key of ['PATH', 'HOME', 'LANG', 'LC_ALL']) {
         if (typeof process.env[key] === 'string') env[key] = process.env[key];
       }
       return env;
     }
     ```
   - `buildChildEnv` 当前未导出；builder 可直接通过既有 `_execRunner`（捕获 `opts.env`）+ 真实 `defaultExecRunner`（临时 `cli.js` 读取子进程 `process.env`）完整覆盖而无需改变模块公共导出面，也不得为便于测试削弱生产代码或安全守卫（`bundle.test.mjs` 静态校验须原样通过）。
2. **永久回归测试设计（`dsh-pf-route-config/test/progress-service.test.mjs`，零硬编码本机路径）**：
   - 断言 1（捕获 runner `opts.env`）：设置临时宿主哨兵变量（如 `process.env.PF_REWORK_SECRET_NO_LEAK = 'secret'`，在 `finally` 恢复原值），校验 `opts.env.ELECTRON_RUN_AS_NODE === '1'`、`opts.env.GIT_OPTIONAL_LOCKS === '0'`、`opts.env.GIT_TERMINAL_PROMPT === '0'`、不含哨兵变量、仅包含允许白名单键，且宿主 `process.env.ELECTRON_RUN_AS_NODE` 未被改写。
   - 断言 2（真实 `defaultExecRunner` 模拟 Electron 门控）：写临时 `cli.js`，若 `process.env.ELECTRON_RUN_AS_NODE !== '1'` 则向 stdout 输出非 JSON 文本（在旧实现上触发 `502 PROGRESS_INVALID_OUTPUT` 真实失败红！），若为 `'1'` 则检查子进程无哨兵泄漏后输出合法 `ProgressReport` JSON（修复后 200 绿！）。
3. **真实 Electron 可执行文件只读探针（存证用，不写进永久单测）**：
   - **安全操作注意**：运行本机打包 Electron 可执行文件（如 `/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT`）时**必须显式传入 `ELECTRON_RUN_AS_NODE=1`（加 `GIT_OPTIONAL_LOCKS=0`、`GIT_TERMINAL_PROMPT=0`）**，仅以只读 Node CLI 模式运行 `progress --dir=<tmp-or-repo> --review-scope=all --review-limit=1 --json`，严禁无 `ELECTRON_RUN_AS_NODE=1` 拉起打包应用干扰正在运行的 DSH 桌面进程！若本机路径不存在须在 `## 未验证` 如实说明。
4. **硬停止点**：若发现必须修改 `client.js`、`index.js`、`bundle.test.mjs` 或 `src/**` 才能解决问题，立即停报 lead，绝不越界写。

## Work items

### C1. 先红后绿回归复现与 `buildChildEnv()` 最小修复

先在未改实现前把回归测试写入 `progress-service.test.mjs` 并实跑记录真实首红（exit 1，日志落仓）；随后仅在 `src/progress-service.js` 的 `buildChildEnv()` 注入 `ELECTRON_RUN_AS_NODE: '1'`，重跑同命令转绿（exit 0，日志落仓）。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C1-red-green-and-minimal-fix.md`

### C2. 永久回归测试完整性、env 白名单零泄漏与设计文档最小同步

确保新测试覆盖 `ELECTRON_RUN_AS_NODE: '1'`、宿主 `process.env` 未被改写、非白名单宿主变量零泄漏与真实 `defaultExecRunner` 模拟 Electron 门控（无硬编码 `/Applications/...`）；在 `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` §2.1 仅最小补充该约束与验证事实。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C2-tests-env-and-doc-sync.md`

### C3. 真实 Electron 只读探针存证与插件全套定向回归

用带 `ELECTRON_RUN_AS_NODE=1` 的真实打包 Electron 可执行文件只读运行 `flow progress --json` 存证（命令/exit 0/JSON 输出落仓）；跑通插件全部 5 份测试、5 份 JS `node --check`、`npm run typecheck`、`npm run docs:check`。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-electron-probe-and-directed-tests.md`

### C4. 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

按 OP-008 做 pre / mid / post `ps` 采样确认零外部并发后，独占运行完整 `/usr/bin/time -p npm run check` 取得真实 exit 0（0 fail），全部日志与采样落仓。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-exclusive-full-check.md`

### C5. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_REWORK_S_OID:?}` 仅含 5 类允许路径，`git diff --check` 与 4 项机械自检（含 DOC-01）全 exit 0；十节回执如实写明真实 DSH 重启与 UI 点击留待 lead 验证，仅标 `READY_FOR_REVIEW`，本地分支提交 `D_REWORK`。

- Evidence: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 新回归在旧实现真实首红（exit 1）→ 仅 `buildChildEnv()` 注入 `ELECTRON_RUN_AS_NODE: '1'` 后转绿（exit 0），保留全部安全边界且日志落仓 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C1-red-green-and-minimal-fix.md |
| C2 | 回归测试锁定 `ELECTRON_RUN_AS_NODE='1'`、宿主 `process.env` 不变、非白名单宿主变量零泄漏且无硬编码安装路径；`DOCK-PROGRESS-TAB.md` §2.1 最小同步 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C2-tests-env-and-doc-sync.md |
| C3 | 带 `ELECTRON_RUN_AS_NODE=1` 的真实 Electron 只读探针 exit 0 并输出合法 JSON 存证；插件 5 套测试 + 5 JS `node --check` + `typecheck` + `docs:check` 全 exit 0 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-electron-probe-and-directed-tests.md |
| C4 | 干净树 OP-008 独占完整 `npm run check`（含 pre/mid/post `ps` 采样）真实 exit 0（0 fail），日志落仓 | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-exclusive-full-check.md |
| C5 | 写集严格仅 5 类允许路径，`git diff --check` 与 4 项机械自检（含 DOC-01）全 exit 0，十节回执如实列未验并仅标 `READY_FOR_REVIEW`，本地提交不碰 main/gate/push | docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅改 `dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/test/progress-service.test.mjs`、`docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`、本任务证据目录与回执；绝不碰 `client.js`、`index.js`、`service.js`、`routing.js`、`bundle.test.mjs` 或主仓源码。
- Transactions and side effects: 仅作用于子进程 `env` 对象，不改写宿主 `process.env`，不写目标仓库文件，不重启 DSH。
- Idempotency and concurrency: 永久单测在任何 Node 24 主机可重复运行；全量 `npm run check` 按 OP-008 做 pre/mid/post 采样独占执行。
- Rejection paths: 缺 lead 绑定 `${PF_REWORK_S_OID:?}` / `${PF_REWORK_WORKTREE:?}` 或发现需改 `allowed_paths` 外文件立即停报 lead。
- Red lines: 不扩大 env 白名单、不硬编码 `/Applications/...` 到永久单测、不不带 `ELECTRON_RUN_AS_NODE=1` 拉起打包 Electron、不重启 DSH、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/commands + 兼容；builder + src/core + 测试；auditor + 证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-002、OP-008；拒绝 L-001、OP-003、OP-009、OP-012。

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 修复 Electron 子进程启动的同时确保 stdout/stderr 纯净、不扩大 env 白名单、不破坏既有断言。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=6 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 最终全量 `npm run check` 必须完整保留 pre/mid/post `ps` 采样日志。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本返修仅修既有单入口子进程 env。
- OP-003: linked worktree git hooks 路径经验；本任务不操作 hooks。
- OP-009: 封存临时锁与清单顺序经验；本任务严格只读。
- OP-012: 预算 reserve/begin 生命周期经验；本任务不涉及运行预算闸。

## Document impact

- Update:
  - `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`
- Note: 仅在 `DOCK-PROGRESS-TAB.md` §2.1 补充 `ELECTRON_RUN_AS_NODE: '1'` 子进程环境约束与验证事实说明，不重写设计，不修改插件 README/DETAIL 或仓库主文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 `client.js`、`index.js`、`src/service.js`、`src/routing.js`、`bundle.test.mjs`、`package.json` 或根仓 `src/**`/`tests/**`。
- [ ] 严禁修改宿主 `process.env`，严禁扩大子进程环境变量白名单（仅允许在原白名单基础上新增固定 `ELECTRON_RUN_AS_NODE: '1'`）。
- [ ] 严禁在永久单测中硬编码 `/Applications/...` 路径，严禁不带 `ELECTRON_RUN_AS_NODE=1` 拉起打包 Electron 干扰正在运行的 DSH。
- [ ] 严禁重启 DSH 或伪称已点击真实 UI，严禁漏留先红后绿与 OP-008 采样原件。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交；不自称 `ACCEPTED`、不改 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3000

## Verification plan

- Static checks: 5 份插件 JS `node --check`、`npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_REWORK_S_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_REWORK_S_OID:?}`（核 DOC-01）。
- Unit/integration: 先红（旧实现跑新回归测试 exit 1）→ 后绿（修后同命令 exit 0）；插件 5 套全测；真实 Electron 可执行文件带 `ELECTRON_RUN_AS_NODE=1` 只读探针 exit 0；干净树 OP-008 独占根仓 `npm run check`（pre/mid/post 采样）真实 exit 0。
- Negative cases: 宿主存在非白名单哨兵变量时不泄漏；模拟缺 `ELECTRON_RUN_AS_NODE=1` 产生 502 `PROGRESS_INVALID_OUTPUT`；原有路径/权限/超时/坏输出负例全部持续通过。
- Unverified: 真实 DSH 宿主重启与 Web 面板点击「进度」Tab 的端到端视觉验收（留待 lead 合并后实测，不得由 builder 重启 DSH）。

## 派单预算

- Effective minutes: 45
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 单行 `buildChildEnv()` 修复 + 回归测试先红后绿 + 文档最小补充 + 只读 Electron 探针 + 独占全量 `npm run check`。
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
- question: 是否审签 `PF-DOCK-PROGRESS-TAB-01-REWORK-01` 与成对独立审计，迁入正式目录提交形成返修基线 `S_REWORK` 后派工？
- options: A（审签迁入并冻结 `S_REWORK` 后派 builder 实施最小修复，交付 `D_REWORK` 后派独立审计，采纳合并后由 lead 重启 DSH 验真实 UI）/ B（调整回归测试范围或文档更新范围后再签收）
- recommendation: A：极窄写集、精准根治 Electron 宿主 502 缺陷、不触碰 UI/鉴权/路由保存语义且不硬编码本机路径到永久单测。
- consequence: 签收仅授权离线返修与交付 `READY_FOR_REVIEW`，不替代独立审计、真实 DSH 重启 UI 联调、gate 或 push。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（先红后绿回归与 `buildChildEnv()` 最小修复）

- 判据：C1
- 执行角色：builder（先仅改 `progress-service.test.mjs` 跑首红，再改 `progress-service.js` 跑转绿）
- 工具：文件编辑、`node --test`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：`dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/test/progress-service.test.mjs`
- 精确命令或发现方法：未改实现前跑 `node --test dsh-pf-route-config/test/progress-service.test.mjs` 落盘首红日志（exit 1）→ 在 `buildChildEnv()` 加入 `ELECTRON_RUN_AS_NODE: '1'` 后重跑同命令落盘转绿日志（exit 0）
- 预期退出码：首红 exit 1；修复后 exit 0
- 关键输出：首红明确命中缺 `ELECTRON_RUN_AS_NODE='1'` / 502 断言，修复后全绿且 0 fail
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C1-red-green-and-minimal-fix.md`
- 失败时如何记/停：若发现需改 `client.js`/`index.js`/`bundle.test.mjs` 或 `src/**` 立即停报 lead

### C2 执行路线（env 白名单零泄漏、无硬编码路径与设计文档同步）

- 判据：C2
- 执行角色：builder
- 工具：`node --test`、`git diff`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：`dsh-pf-route-config/test/progress-service.test.mjs`、`docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`
- 精确命令或发现方法：运行 `node --test dsh-pf-route-config/test/progress-service.test.mjs` 与 `git diff -- dsh-pf-route-config/src/progress-service.js docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`
- 预期退出码：全部 exit 0
- 关键输出：非白名单哨兵零泄漏、宿主 `process.env` 未改、单测无 `/Applications/` 硬编码、设计文档 §2.1 仅最小补充
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C2-tests-env-and-doc-sync.md`
- 失败时如何记/停：若白名单扩大或文档越界重写立即回退修正

### C3 执行路线（真实 Electron 只读探针与插件全套定向回归）

- 判据：C3
- 执行角色：builder
- 工具：`env`（仅传 `ELECTRON_RUN_AS_NODE=1`、`GIT_OPTIONAL_LOCKS=0`、`GIT_TERMINAL_PROMPT=0`）、`node --test`、`node --check`、`npm`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：本机打包 Electron 可执行文件（若存在）与 `dsh-pf-route-config/`
- 精确命令或发现方法：`ELECTRON_RUN_AS_NODE=1 GIT_OPTIONAL_LOCKS=0 GIT_TERMINAL_PROMPT=0 "/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT" src/cli.ts progress --dir=. --review-scope=all --review-limit=1 --json`（只读探针存证，禁止无 `ELECTRON_RUN_AS_NODE=1` 调用）；再跑 `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`、`node --check dsh-pf-route-config/index.js dsh-pf-route-config/client.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/progress-service.js`、`npm run typecheck`、`npm run docs:check`
- 预期退出码：全部 exit 0
- 关键输出：Electron 探针 stdout 为单行合法 `ProgressReport` JSON 且 stderr 为空；插件 5 套测试与静态检查全绿
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-electron-probe-and-directed-tests.md`
- 失败时如何记/停：若 Electron 探针非 0 或未返回 JSON 立即停查根因并报 lead

### C4 执行路线（OP-008 独占完整 `npm run check`）

- 判据：C4
- 执行角色：builder
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：通过 C3 的干净工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（0 外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（期间周期 mid 采样）→ post `ps` 采样；日志与采样落仓
- 预期退出码：真实 exit 0（0 fail/cancelled/skipped/todo）
- 关键输出：测试总数、通过数、0 fail、duration 与采样汇总
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-exclusive-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（极窄写集、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_REWORK_S_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check ${PF_REWORK_S_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_REWORK_S_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md --base=${PF_REWORK_S_OID:?} --json`；通过后于返修分支本地提交 `D_REWORK`
- 预期退出码：全部 exit 0
- 关键输出：仅 5 类允许路径、0 error（含 DOC-01）、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md
- Hand off: commit locally on the rework delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against the lead-frozen rework baseline `${PF_REWORK_S_OID:?}`
- Report back: delivery commit `D_REWORK` OID, changed files, exact commands and exit codes, unverified items (explicitly including post-restart DSH host UI check left for lead), deviations
