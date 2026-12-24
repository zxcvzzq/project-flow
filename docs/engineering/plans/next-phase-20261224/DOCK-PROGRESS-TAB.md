# DSH 路由配置 Dock 面板整合只读「进度」Tab 设计与接口合同（`@local/dsh-pf-route-config`）

- 文档状态：**正式待审定稿（现存于 `.scratch/next-phase-20261224/planner/final-A/`，待 lead 审签并合入 `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` 后冻结 setup 提交 `S`）**
- 起草席：`agy neon xhigh`（planner，不替代 lead 审签、独立审计或 gate）
- 观察基线：`main` = `d503b271631c7b7622196a3ef07a7b917fbd5ca9`（`HEAD^{tree}` = `b5d2415a0d789e282152c2cf68cabdb666e2ec44`），`PF-CLI-PROGRESS-01` + `PF-CLI-PROGRESS-01-REWORK-01` 已通过独立审计并合入 `main`，`flow progress --json` 已可用。
- Lead 已采纳的技术决策（依据 `.scratch/next-phase-20261224/lead/LEAD-DECISIONS-LATER-TASKS.md`）：
  1. **方案 A1 定案**：新增 `dsh-pf-route-config/src/progress-service.js` 使用异步 `execFile(..., { shell: false })` 调用公开 `flow progress --json`；既有 4 个 JS 文件（`index.js`、`client.js`、`src/routing.js`、`src/service.js`）维持零 `child_process` 与零 `src/cli.ts` 禁令；不采用动态 ESM 导入内部实现。
  2. **严格显式路径配置**：`PF_PROGRESS_PROJECT_DIR` 与 `PF_PROGRESS_CLI_ENTRY` 均须显式配置；缺目录返回 `PROGRESS_DIR_MISSING`，缺 CLI 入口返回 `PROGRESS_CLI_MISSING`，绝不隐式回退 `cwd`、`~/.dsh` 或 `dirname(PF_ROUTE_MODELS_PATH)`。
  3. **标题与折叠头摘要**：插件显示标题定为 **「PF 模型路由与进度」**（en：`PF Routing & Progress`）；折叠头仅在进度 Tab **成功加载后**（且 `plan.state === 'known'`）可在路由摘要后追加 `· 进度 X/Y`，绝不在挂载时自动拉取、绝不阻塞或延迟路由配置 Tab、加载失败时绝不覆盖路由摘要。
  4. **严格只读与零轮询**：进度 Tab 仅展示 `flow progress --json` 投影数据，零 `setInterval`/`setTimeout` 轮询、零 `localStorage`/`sessionStorage`、零写盘操作，且零改动路由配置的读取/预览/确认保存/单步撤回语义。
- 同批成对任务：`PF-DOCK-PROGRESS-TAB-01`（builder）与 `PF-DOCK-PROGRESS-TAB-01-AUD`（独立只读 auditor）。

---

## 1. 现状与变更文件矩阵

| 文件路径 | 操作 | 职责与边界 |
|---|---|---|
| `dsh-pf-route-config/src/progress-service.js` | **新增** | Host 侧只读进度服务：`inspectProgressConfig`、`projectProgressForPanel`、`createProgressService`；唯一允许使用 `node:child_process` 的 `execFile`（`shell: false`）的插件文件；严格路径校验、并发去重、白名单脱敏投影、零写盘 |
| `dsh-pf-route-config/index.js` | **修改（最小）** | 初始化 `createProgressService`，在既有 `/pf-route-config` prefix handler 内仅新增 `GET /pf-route-config/progress`（复用 `verifySameOriginBrowserCaller`，非 GET 返回 `405` + `Allow: GET`）；原有 7 个路由端点一字不改，不注册 `ctx.tools` |
| `dsh-pf-route-config/client.js` | **修改** | 复用 `conversation.input.dock` 槽位、折叠头 `.pf-rc-header` 与 DSH CSS 变量；新增 WAI-ARIA 双 Tab（默认「路由配置」/ 第二 Tab「进度」）、纯只读视图 `PfProgressTabView`、`.pf-rc-tabs` / `.pf-rc-prog-*` 样式与完整 `en`/`zh` 文案；路由草稿/确认/取消/撤回与 `Escape` 行为零回归 |
| `dsh-pf-route-config/locale/zh.json` & `en.json` | **修改** | 更新插件元标题为「PF 模型路由与进度」/「PF Routing & Progress」及描述 |
| `dsh-pf-route-config/README.md` & `docs/DETAIL.md` | **修改** | 补齐双 Tab 说明、显式环境变量 `PF_PROGRESS_PROJECT_DIR` 与 `PF_PROGRESS_CLI_ENTRY`、只读边界与停用/撤回说明（满足 DOC-01 与 `bundle.test.mjs`） |
| `dsh-pf-route-config/test/bundle.test.mjs` | **修改** | 保持 `index.js`/`client.js`/`src/routing.js`/`src/service.js` 原有禁令不变；对 `src/progress-service.js` 增加 `execFile`-only（禁 `exec`/`execSync`/`shell: true`/写盘 fs/`ctx.tools`）与 `client.js` 双 Tab/零轮询/默认路由 Tab 守卫断言 |
| `dsh-pf-route-config/test/progress-service.test.mjs` | **新增** | >=16 个离线测试：路径安全拒绝、白名单投影与绝对路径脱敏、并发合并、错误/超时/坏输出、鉴权负例与真实 `flow progress --json` 临时仓集成 |
| `dsh-pf-route-config/test/host-progress-endpoint.test.mjs` | **新增** | >=8 个离线测试：mock `webServer` 验证 `GET /progress`、query 校验 `400`、非 GET `405`、鉴权 `401/403` 及既有 7 个路由端点不受影响 |
| `dsh-pf-route-config/src/service.js`、`src/routing.js`、`package.json`、`cordis.patch.yml`、`test/{routing,service}.test.mjs` | **严禁修改** | 路由写入安全护栏、CST 最小 patch、零额外依赖与既有路由测试全部原样保留 |
| `src/**`、`tests/**`、`plugin/**`、`skills/**` | **严禁修改** | 不改 `project-flow` 主 CLI、不新增 MCP 工具、不改技能文件 |

---

## 2. Host 侧详细契约

### 2.1 `dsh-pf-route-config/src/progress-service.js`

#### 导出符号与精确签名

```js
/**
 * 只读校验 PF_PROGRESS_PROJECT_DIR 与 PF_PROGRESS_CLI_ENTRY 安全性（仅 lstatSync/realpathSync，零写入）。
 * @param {{ projectDir?: string, cliEntry?: string }} cfg
 * @returns {{ safe: true, projectDir: string, cliEntry: string } | { safe: false, code: string, reason: string }}
 */
export function inspectProgressConfig(cfg);

/**
 * 将 flow progress --json 原始报告投影为浏览器面板白名单视图（剥离宿主机绝对路径、限制诊断条数）。
 * @param {object} rawReport
 * @param {{ fetchedAt: string }} meta
 * @returns {ProgressPanelView}
 */
export function projectProgressForPanel(rawReport, meta);

/**
 * 创建 Host 侧只读进度服务。
 * @param {{
 *   projectDir?: string,
 *   cliEntry?: string,
 *   timeoutMs?: number,          // 默认 10_000
 *   maxBufferBytes?: number,     // 默认 2 * 1024 * 1024
 *   now?: () => number,
 *   _execRunner?: (
 *     nodeBin: string,
 *     args: string[],
 *     opts: { timeout: number; maxBuffer: number; env: Record<string, string | undefined>; windowsHide: boolean }
 *   ) => Promise<{ exitCode: number | null; stdout: string; stderr: string; timedOut?: boolean; errorCode?: string }>
 * }} options
 * @returns {{
 *   getProgress(
 *     caller: { callerId: string; authenticated: boolean; active: boolean; sameOrigin: boolean; principalKind: string },
 *     query?: { reviewScope?: 'all' | 'plan'; reviewLimit?: number }
 *   ): Promise<
 *     | { ok: true; status: 200; progress: ProgressPanelView }
 *     | { ok: false; status: number; code: string; message: string }
 *   >
 * }}
 */
export function createProgressService(options = {});
```

#### 严格路径安全规则（`inspectProgressConfig`）

1. **`projectDir`（`PF_PROGRESS_PROJECT_DIR`）**：
   - 未设置或空字符串 → `{ safe: false, code: 'PROGRESS_DIR_MISSING', reason: 'PF_PROGRESS_PROJECT_DIR is not configured.' }`（**绝不回退 `cwd`、`~/.dsh` 或 `dirname(PF_ROUTE_MODELS_PATH)`**）；
   - 含 `\0`、非绝对路径、`lstatSync` 不存在、是符号链接、非目录、同 UID 不匹配、`(mode & 0o022) !== 0`（group/world 可写）、或任意非系统祖先为符号链接（仅允许 macOS `/tmp`、`/var` 且 `uid === 0` 的系统根链接）→ `{ safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: '...' }`。
2. **`cliEntry`（`PF_PROGRESS_CLI_ENTRY`）**：
   - 未设置或空字符串 → `{ safe: false, code: 'PROGRESS_CLI_MISSING', reason: 'PF_PROGRESS_CLI_ENTRY is not configured.' }`（**绝不隐式探测 `cwd` 或硬编码路径**）；
   - 含 `\0`、非绝对路径、`lstatSync` 不存在、是符号链接、非普通文件、同 UID 不匹配、`(mode & 0o022) !== 0`、祖先含非系统符号链接或 group/world 可写、或 `path.basename(cliEntry)` 不匹配 `/^cli\.(js|mjs|ts)$/` → `{ safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: '...' }`。

#### 子进程调用、并发合并与错误映射

- 真实执行仅调用 `node:child_process` 的异步 `execFile`：
  ```js
  execFile(
    process.execPath,
    [
      cfg.cliEntry,
      'progress',
      `--dir=${cfg.projectDir}`,
      `--review-scope=${reviewScope}`,
      `--review-limit=${String(reviewLimit)}`,
      '--json',
    ],
    {
      shell: false,
      timeout: timeoutMs,
      maxBuffer: maxBufferBytes,
      windowsHide: true,
      encoding: 'utf8',
      env: {
        ELECTRON_RUN_AS_NODE: '1',
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        LANG: process.env.LANG,
        LC_ALL: process.env.LC_ALL,
        GIT_OPTIONAL_LOCKS: '0',
        GIT_TERMINAL_PROMPT: '0',
      },
    }
  )
  ```
- **Electron 宿主子进程环境约束**：打包 Electron 主进程中 `process.execPath` 指向 Electron 可执行文件，因此 `buildChildEnv()` 仅为该次 `execFile` 子进程注入 `ELECTRON_RUN_AS_NODE: '1'`，使其以 Node CLI 模式运行；不改写宿主 `process.env`，不扩大既有白名单（仅 PATH/HOME/LANG/LC_ALL 与 GIT_OPTIONAL_LOCKS/GIT_TERMINAL_PROMPT），`shell: false`、超时/`maxBuffer`、只读与路径脱敏语义保持不变。2026-12-24 回归测试与携带该变量的真实 Electron 只读探针验证：子进程观测到 `ELECTRON_RUN_AS_NODE === '1'`，`progress --json` 返回 200 投影（缺该变量时 stdout 非 JSON，映射为 502 `PROGRESS_INVALID_OUTPUT`）。
- **In-flight 并发合并**：以 `${reviewScope}:${reviewLimit}` 为 key 维护内存 `Map<string, Promise<...>>`，同一参数并发请求共享同一次 `execFile` 调用，结束后在 `finally` 清除 key。
- **鉴权校验**：每次 `getProgress(caller, query)` 入口必须重新断言 `caller` 为活跃同源 owner（否则抛 `RouteServiceAuthError` 401/403，复用与 `src/service.js` 一致的鉴权标准）。
- **错误状态码与脱敏**：
  - `PROGRESS_DIR_MISSING` / `PROGRESS_CLI_MISSING` / `PROGRESS_DIR_UNSAFE` / `PROGRESS_CLI_UNSAFE` → `status: 503`；
  - 子进程超时 (`timedOut === true` 或 `ETIMEDOUT`) → `status: 504`, `code: 'PROGRESS_TIMEOUT'`；
  - 子进程非 0 退出 → `status: 502`, `code: 'PROGRESS_CLI_FAILED'`；
  - stdout 无法 `JSON.parse`，或 `schemaVersion !== 1` / `ok !== true` / `command !== 'progress'` / `boundary !== 'read-only-progress-projection'` → `status: 502`, `code: 'PROGRESS_INVALID_OUTPUT'`；
  - 所有错误消息必须经过绝对路径脱敏（替换 `/(?:\/[A-Za-z0-9._-]+)+/g` 为 `[path]` 并截断至 240 字符），绝不泄露堆栈或宿主机绝对路径。

#### 白名单投影 `ProgressPanelView`

仅从 `flow progress --json` 的真实字段白名单提取以下键（严禁透传 `dir` 或任何绝对路径）：
- `available: true`、`boundary: 'read-only-progress-projection'`、`asOf: string`、`asOfShort: string`（40 位 SHA 取前 12 位，否则 `'unknown'`）、`fetchedAt: string`（`new Date(now()).toISOString()`，仅用于面板显示上次刷新时间，绝不写盘）。
- `plan`: `{ state, source, planPath, planDate, reason, candidates }`（`candidates` 截断上限 20 条，且仅保留相对路径）。
- `summary`: `{ plannedCount, completedCount, inReviewCount, inProgressCount, readyCount, pendingCount, changesRequestedCount, blockedCount, unknownCount, completionRate: { state, percent, numerator, denominator, reason }, nextParallel }`。
- `waves`: 最多 20 项 `{ wave, taskIds, parallel, completedCount, totalCount }`。
- `current`: 最多 30 项 `{ id, title, role, status, wave, receiptStatus, auditConclusion, awaitingLeadAdoption, reason }`。
- `next`: 最多 30 项 `{ id, title, role, status, wave, upstreamAwaitingAdoption }`。
- `upcoming`: 最多 30 项 `{ id, title, role, status, wave, waitingOn }`。
- `reviews`: `{ scope, totalReviewFiles, scannedReviewFiles, recent: [{ subjectId, fileName, date, verdict, status, inPlanScope }], unadoptedAuditReceipts: [{ taskId, receiptPath, auditConclusion }], passRate: { state, percent, numerator, denominator, strictAcceptedCount, acceptedWithLimitationCount, changesRequestedCount, blockedCount, excludedCount, unknownCount, totalReviewFiles, reason }, sameDateOrderNote }`。
- `diagnostics`: 最多 20 项 `{ code, message, path? }`（`message` 经过路径脱敏）。

### 2.2 `dsh-pf-route-config/index.js`

- 仅新增 1 个受鉴权只读路由 `subpath === '/progress'`：
  - 若 `req.method !== 'GET'`：设置 `Allow: GET`，返回 `405` `{ ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Progress endpoint is read-only.' }`；
  - 解析 `URLSearchParams`：
    - `reviewScope`：省略默认 `'all'`；非 `'all' | 'plan'` 返回 `400` `{ ok: false, code: 'INVALID_QUERY', message: 'reviewScope must be all or plan.' }`；
    - `reviewLimit`：省略默认 `5`；仅允许 `/^[0-9]+$/` 且 `1 <= n <= 20`，否则返回 `400` `{ ok: false, code: 'INVALID_QUERY', message: 'reviewLimit must be an integer between 1 and 20.' }`；
  - 调用 `await progressService.getProgress(caller, { reviewScope, reviewLimit })`，返回 `200` `{ ok: true, progress }` 或 `result.status` 错误 JSON。
- 原有 7 个端点（`/state`、`/preview`、`/cancel`、`/rollback-cancel`、`/apply`、`/rollback-preview`、`/rollback`）及 `verifySameOriginBrowserCaller` 保持原样零改动。

---

## 3. Client 侧详细契约（`dsh-pf-route-config/client.js`）

1. **标题与折叠头（按 lead 决策 #3 定案）**：
   - `zh['panel.title'] = 'PF 模型路由与进度'`、`en['panel.title'] = 'PF Routing & Progress'`；
   - `locale/zh.json` `meta.title = "PF 模型路由与进度"`、`locale/en.json` `meta.title = "PF Routing & Progress"`；
   - 折叠头 `.pf-rc-summary`：默认仍显示路由摘要；**仅当** `progressData && progressData.plan?.state === 'known' && progressData.summary?.completedCount !== null && progressData.summary?.plannedCount !== null` 时，在原路由摘要后轻度追加 `· 进度 ${completedCount}/${plannedCount}`（en：`· Progress ${completedCount}/${plannedCount}`）。未点击进度 Tab、加载中或进度报错时**绝不阻塞或改写路由摘要**。
2. **双 Tab 与状态隔离**：
   - 新增内存 state：`activeTab`（默认 `'routing'`）、`progressData`（`null`）、`progressBusy`（`false`）、`progressError`（`null`）、`reviewScope`（默认 `'all'`）；严禁使用 `localStorage`/`sessionStorage`、`setInterval`/`setTimeout` 轮询。
   - 展开内容区顶部渲染标准 WAI-ARIA Tab 栏（`role="tablist"`）：
     - `button[role="tab"][data-testid="pf-rc-tab-routing"]`（`aria-selected={activeTab === 'routing'}`）
     - `button[role="tab"][data-testid="pf-rc-tab-progress"]`（`aria-selected={activeTab === 'progress'}`）
   - **按需加载**：组件挂载时只调 `loadState()`（原路由逻辑，零新增启动开销）；仅当用户切换到 `activeTab === 'progress'` 且 `progressData === null && !progressBusy && !progressError` 时触发一次 `loadProgress(reviewScope)`；之后仅在点击「刷新」按钮或切换 `reviewScope` 时发 `GET /pf-route-config/progress`。
   - **路由写态零干扰**：切到进度 Tab 仅切换展示面板（`tabpanel`），绝不触发 `handleConfirmSave` / `handleConfirmRollback` / `handlePreview`，不丢弃或暴露 `previewTokenRef`/`rollbackTokenRef`；按 `Escape` 时，若 `activeTab === 'routing'` 沿用既有预览/撤回取消逻辑，若 `activeTab === 'progress'` 直接 `setExpanded(false)`。
3. **只读进度视图 `PfProgressTabView`（错误态与未知态诚实呈现）**：
   - 工具栏：范围切换（`全部审核 / 当前计划审核`）+ 手动「刷新 / Refresh」按钮 + 只读边界徽章（`只读 · flow progress`）；
   - 错误态（`progressError !== null`）：显示 `role="alert"` 受控错误信息（含 `code` 与脱敏 `message`）+ 重试刷新按钮，不崩溃且不影响切回路由 Tab；
   - KPI 概览卡（3 列网格 `.pf-rc-prog-kpis`）：
     - **任务完成度**：`plan.state === 'known'` 显示 `${completedCount}/${plannedCount}` + 百分比（`completionRate.state === 'partial'` 注明含 `unknownCount` 项未知）；`plan.state === 'unknown'` 显示「未知」与 `plan.reason`（若 `candidates.length > 0` 展示候选列表提示），**绝不显示 `0/0`**；
     - **状态分布**：`inReviewCount` / `readyCount` / `inProgressCount` / `changesRequestedCount` / `blockedCount` / `unknownCount`；
     - **审核通过率**：`passRate.state === 'unknown'` 显示「未知」与 `passRate.reason`（**绝不显示 `0%`**）；`known`/`partial` 显示 `${percent}% (${numerator}/${denominator})`，`partial` 时显式徽章注明有 `${unknownCount}` 份缺 frontmatter 审核单未计入；
   - **当前任务（`current[]`）**：列表渲染全部并行/活跃项（`id`、`role`、`status`、`wave`、`title`、若有 `awaitingLeadAdoption` 高亮 `待 lead 采纳 · ${auditConclusion}`）；空时显示明确空态文案；
   - **下一项任务（`next[]` / `upcoming[]`）**：`next.length > 0` 列出全部并行 ready 项（`nextParallel` 显示「并行 N 项」徽章）；否则若 `upcoming.length > 0` 标明「后续待办（待前置）」并列 `waitingOn`；均为空时显示「无剩余待办」；
   - **未采纳审计回执（`unadoptedAuditReceipts[]`）**：非空时独立提示区列出 `taskId` 与 `auditConclusion`；
   - **最近审核单（`reviews.recent[]`）**：列出 `date`、`subjectId`、`verdict` 徽章与 `fileName`，附 `sameDateOrderNote`；
   - **底栏元信息**：`plan.planPath`、`asOfShort`、`fetchedAt`、只读声明，以及非空时的 `diagnostics[]` 提示列表。
4. **样式边界**：新增 `.pf-rc-tabs`、`.pf-rc-tab`、`.pf-rc-tab-active`、`.pf-rc-prog-*` 全部使用 DSH `--dsw-*` CSS 变量，外层进度内容设最大滚动高度（如 `max-height: 320px; overflow-y: auto`），防止在窄屏或长列表下遮挡聊天输入框。

---

## 4. 离线验证与收口清单

1. 插件语法检查：`node --check dsh-pf-route-config/index.js dsh-pf-route-config/client.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/progress-service.js`（exit 0）。
2. 插件全套离线测试：`node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`（exit 0）。
3. 根仓库静态与独占全量门禁：`npm run typecheck`、`npm run docs:check`，随后按 OP-008 做 pre/mid/post `ps` 采样确认零外部并发后独占运行 `npm run check`（真实 exit 0）。
4. 机械自检：`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_SETUP_OID:?}` 全 exit 0。
5. **明确未验证项（须在回执与审计限制中保留）**：真实 DSH `0.3.0-rc.3` 浏览器宿主隔离 profile 安装后的视觉渲染、明暗主题与真实点击交互（待审计采纳合入后由 lead 在隔离 profile 联调确认）。
