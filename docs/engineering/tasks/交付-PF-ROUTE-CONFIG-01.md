---
title: 交付 · PF-ROUTE-CONFIG-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: edef7c37df00db56a3136f760baaf4320efc32f5
---

# 交付回执 · PF-ROUTE-CONFIG-01

## 一句话结果

已在隔离仓从基线 `edef7c37df00db56a3136f760baaf4320efc32f5` 新增独立 DSH Web 插件包 `@local/dsh-pf-route-config` 及证据文件共 18 件（零越界、零新依赖、零原型依赖），并在全新私有 `HOME`、`DSH_HOME`、独立 `web` profile、loopback 与合成 `models.json` 副本上完成 DSH `0.3.0-rc.3` 真实宿主与浏览器端到端实测（预览、取消零写、再预览确认原子写、防重放、显式回滚字节复原、中英、明暗、键盘、风险反馈与卸载清场）。

## 变更文件

- `dsh-pf-route-config/package.json`
- `dsh-pf-route-config/cordis.patch.yml`
- `dsh-pf-route-config/index.js`
- `dsh-pf-route-config/client.js`
- `dsh-pf-route-config/locale/en.json`
- `dsh-pf-route-config/locale/zh.json`
- `dsh-pf-route-config/icon.svg`
- `dsh-pf-route-config/docs/DETAIL.md`
- `dsh-pf-route-config/README.md`
- `dsh-pf-route-config/src/routing.js`
- `dsh-pf-route-config/src/service.js`
- `dsh-pf-route-config/test/bundle.test.mjs`
- `dsh-pf-route-config/test/routing.test.mjs`
- `dsh-pf-route-config/test/service.test.mjs`
- `dsh-pf-route-config/test/fixtures/routes.json`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-01/manifest.json`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS | `node --test dsh-pf-route-config/test/bundle.test.mjs` exit 0（3/3 通过）；核验 Node 24、DSH `0.3.0-rc.3`、`cordis.patch.yml`、显式 `PF_ROUTE_MODELS_PATH`、无新依赖/CLI/旧原型，`README.md` 与 `docs/DETAIL.md` 齐备；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C2 | PASS | `node --test dsh-pf-route-config/test/routing.test.mjs` exit 0（4/4 通过）；严格无损解析与 `parseModelsConfig` 全量规则等价，覆盖 `builder`/`builder-strong`/`auditor`/`auditor-strong`/`reviewer`/`ops`/`planner` 及 `fixed`/`adaptive`/`weighted`，全链强制 `readOnly===true` 并保留扩展字段与键序；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C3 | PASS | `node --test dsh-pf-route-config/test/service.test.mjs` exit 0（4/4 通过）；验证缺省/越权/跨调用者/120s 到期/并发单胜/锁内 SHA-256/`0600` 备份/同目录临时文件原子替换/替换前与替换后故障注入恢复/外部冲突停写/显式双确认回滚防重放及无泄漏；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C4 | PASS | 在全新隔离域 `ROOT/impl/runtime/c4-host` 实装 DSH `0.3.0-rc.3` Web 宿主并完成 Playwright 真实浏览器端到端实测（`C4_E2E_PASS`），覆盖插件详情、`conversation.input.dock`、预览取消零写、再预览确认保存、重放拒绝、显式回滚复原、中英、明暗、键盘、风险反馈、零 `pageerror` 与卸载清场；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C5 | PASS | 完成同命令真实先红（exit 1）→ 后绿（exit 0）→ 复跑（exit 0）、`npm run typecheck`、`npm test`（1922/1922）、`npm run docs:check`、`manifest.json` 18 件与 `doc_impact` 4 项核对及 `check-return` 自检；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/manifest.json` |

## 验证证据

### 1. 真实先红后绿与复跑（C1/C2/C3/C5）

1. **先红**：`node --test dsh-pf-route-config/test/*.test.mjs`（仅最小占位骨架，未实现包与模块前运行，日志保存于 `ROOT/impl/logs/red-run.txt`）
   - Exit code: `exit 1`
   - Key output: `tests 5, pass 0, fail 5`（`bundle.test.mjs` 3 项因缺 `package.json`/`cordis.patch.yml`/`PF_ROUTE_MODELS_PATH` 失败，`routing.test.mjs` 报未导出 `ModelsRoutingError`，`service.test.mjs` 报未导出 `createRouteConfigService`）
2. **后绿（Run 1）**：`node --test dsh-pf-route-config/test/*.test.mjs`
   - Exit code: `exit 0`
   - Key output: `tests 11, pass 11, fail 0, skipped 0`
3. **复跑（Run 2）**：`node --test dsh-pf-route-config/test/*.test.mjs`
   - Exit code: `exit 0`
   - Key output: `tests 11, pass 11, fail 0, skipped 0`
4. **分组定向运行**：
   - `node --test dsh-pf-route-config/test/bundle.test.mjs` -> `exit 0`（`pass 3, fail 0`）
   - `node --test dsh-pf-route-config/test/routing.test.mjs` -> `exit 0`（`pass 4, fail 0`）
   - `node --test dsh-pf-route-config/test/service.test.mjs` -> `exit 0`（`pass 4, fail 0`）

### 2. 仓库全量检查（C5）

- `npm run typecheck` (`tsc --noEmit`) -> `exit 0`
- `npm test` (`node --test tests/*.test.ts`) -> `exit 0`（`tests 1922, pass 1922, fail 0, skipped 0`）
- `npm run docs:check` -> `exit 0`（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）

### 3. 隔离 DSH 0.3.0-rc.3 真宿主与实页证据（C4）

- 隔离运行域：`ROOT/impl/runtime/c4-host`（私有 `HOME`、`DSH_HOME`、`XDG_*`、仅回环代理 `http://127.0.0.1:9`、无模型凭据）；合成目标 `PF_ROUTE_MODELS_PATH=ROOT/impl/runtime/c4-config/models.json`（`0600`，初始 SHA-256 `6de9e0508a3589faf989897a92f069c8722b11024459d32b337591e1389c4f32`）。
- 安装实测：`dsh plugin --profile web add /path/to/dsh-pf-route-config` 触发 DSH profile `pnpm-workspace.yaml` 保护返回 `ERR_PNPM_ADDING_TO_ROOT`（exit 1）；改用 `dsh plugin --profile web add -w /path/to/dsh-pf-route-config` -> `exit 0`（`+ @local/dsh-pf-route-config 0.1.0`），已写入 `README.md` 与 `docs/DETAIL.md`。
- 启动实测：`--profile web --no-open --host 127.0.0.1 --port 0` -> stdout `dsh web: http://127.0.0.1:52127/?token=[REDACTED]`，stderr 为空（0 warnings）。
- Playwright 实页实测（`e2e-c4.mjs`，`exit 0`）：
  - 插件页与 `docs/DETAIL.md` 展示正常（`c4-01-plugins-detail.png`）。
  - 会话 `conversation.input.dock` 实测位置位于输入框上方（`panelBottom=485 <= editorTop=507`）。
  - 预览（`c4-02-zh-preview.png`）与取消后零磁盘写（SHA-256 保持 `6de9e050...`，无备份文件，DOM/storage 零令牌泄漏）。
  - 再次预览并点击明确确认保存（`c4-03-zh-saved.png`）：原子写盘成功（`70292defa80eb0d6186ede0988caeb0174ca50757d071f71adb5a59bb3b78976`），生成 `0600` 原字节备份；重放同一令牌被 Host 拒绝（`409 TOKEN_REPLAYED`）。
  - 负向权限校验：缺 UI 标记头 -> `403`；未鉴权上下文 -> `401`；向 `auditor` 写入可写模型 -> `400 READ_ONLY_EXECUTOR_REQUIRED`。
  - 显式撤回再确认（`c4-04-zh-rollback-preview.png`）：逐字节恢复至 `6de9e0508a3589faf989897a92f069c8722b11024459d32b337591e1389c4f32`，回滚重放拒绝（`409 TOKEN_REPLAYED`）。
  - 键盘（`Enter` 展开、`Escape` 收起）、中英切换（`zh-CN` / `en-US`）及明暗主题对比（`c4-05-en-light.png` / `c4-05-en-dark.png`）均实测通过，零 `pageerror`。
- 停服卸载清场：`dsh plugin --profile web remove -w @local/dsh-pf-route-config` -> `exit 0`，profile `package.json` 恢复为 `["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app"]`，`pgrep` 无残留宿主进程，`c4-config/models.json` 字节与初始 SHA-256 完全一致且无残留备份/临时文件。

### 4. 回执自检（C5）

- 见文末执行记录：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md --base="$PF_ROUTE_BASE" --json` -> `exit 0`（无错误）。

## 未验证

1. **Desktop Electron IPC / 文件入口**：按任务书 Non-goals，未在 DSH Desktop (`--profile desktop`) 或真实 `~/.dsh` 安装或测试。
2. **真实模型可用性 / 额度 / 费用实验**：全程无模型 API 凭据且代理锁定回环，未执行真实 LLM 调用或路由打分实验。
3. **跨进程重启后的一键撤回**：确认令牌与 `lastWrite` 状态仅存于 Host 进程内存，进程重启后需手工以同目录 `0600` `.pf-route-backup-*` 文件恢复（已在 `README.md` 与 `docs/DETAIL.md` 写明）。
4. **暗色主题切换方式说明**：C4 实测中使用 `colorScheme: 'dark'` 与根节点 `data-theme="dark"` / `.dark` 验证 DSH `--dsw-*` 暗色令牌渲染效果，未在设置面板点击内置外观切换按钮逐帧复测。

## 自决记录

- **单包集成 Host + Web Client**：依据 DSH `0.3.0-rc.3` 官方 `dsh-timeline` 模式，将 `@local/dsh-pf-route-config` 作为单包同时提供 `dsh.bundle.patch`（插入独立 Host 插件 `pf-route-config`）与 `dsh.client`（`platform: web`，导出 `exports.inject = ['slots', 'locale']` 的 `client.js`），不引入额外 npm 依赖。
- **样式挂载方式**：实测 `dsh-client-modules` 不会自动注入注册对象上的 `styles` 字段，因此改为在 `client.js` `apply(ctx)` 中通过 `ctx.effect` 挂载和卸载 `<style data-pf-route-config-style="1">`，确保启用即生效、停用即清理且全面复用 `--dsw-*` / `--dsh-*` 主题令牌。
- **Host 鉴权与防跨站**：使用 `webCtx.webServer.register({ kind: 'prefix', path: '/pf-route-config', auth: 'required' })` 接入 DSH 同源/Token 鉴权，并额外强制 `peer.principal.kind === 'owner'`、`dsh-auth-*` 浏览器 Cookie、`Origin`/`Sec-Fetch-Site: same-origin`（POST 必检）及 `x-pf-route-ui: conversation.input.dock` 请求头。
- **文档同步 `-w` 安装参数**：实测 DSH profile 目录内置 `pnpm-workspace.yaml`，`dsh plugin add/remove` 需显式传 `-w`，已在 `README.md` 与 `docs/DETAIL.md` 如实写明。

## 需要人工复核

1. 审阅 18 个新增文件（含 `dsh-pf-route-config/` 全量源码、测试及 `checks.txt`/`manifest.json`）与 `doc_impact` 四项一致性。
2. 审阅 C4 隔离域证据及回执自检结论后，由 lead / 用户决定是否准予后续合入或真实 profile 安装（本次未做提交、gate 或真实安装）。

## 需要决定

无

## 经验系统交付检查

1. **命中采纳**：
   - `OP-006`（operator; tag 回执）：采纳，将 `doc_impact.update` 四项（`README.md`、`docs/DETAIL.md`、`checks.txt`、`manifest.json`）与 `## 变更文件` 及 `manifest.json` 逐一交叉核对，并排除 `node_modules` 符号链接与仓外运行物。
   - `L-002`（project; tag 回执）：部分采纳，在 `src/routing.js` 与 `src/service.js` 中对未知/非法输入集中做纯函数 fail-closed 校验，并以正反用例锁住红色/绿色行为及先红后绿流程；严格按边界未改动 PF 核心共享代码。
2. **拒绝项**：无。
3. **新增经验**：无新增（未新建 `GEN-*` 文件，未修改 `docs/kit` 或经验台账）。

## 本次发现

无新增
