---
title: 交付 · PF-ROUTE-CONFIG-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: edef7c37df00db56a3136f760baaf4320efc32f5
---

# 交付回执 · PF-ROUTE-CONFIG-01（Rework R1）

## 一句话结果

已在隔离仓从范围基线 `edef7c37df00db56a3136f760baaf4320efc32f5`（基于 R1 返修起点 `54b9b7e6f18d9500fea774c1add94814df2ae0f0`）完成独立 DSH Web 插件包 `@local/dsh-pf-route-config` 及证据、回执共 18 件白名单文件交付与 P1-01..P1-03、P2-01..P2-08 逐项修复（零越界、零新依赖、零原型依赖），并在全新私有隔离域 `ROOT/impl-r1/runtime/c4-host` 完成 DSH `0.3.0-rc.3` 真宿主与浏览器端到端实测及 `npm run typecheck`/`npm test`/`npm run docs:check` 全绿验证。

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
- `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS | `node --test dsh-pf-route-config/test/bundle.test.mjs` exit 0（4/4 通过）；核验 Node 24、DSH `0.3.0-rc.3`、`cordis.patch.yml`、显式 `PF_ROUTE_MODELS_PATH`、无新依赖/CLI/旧原型、`client.js` 严格取消反馈与禁写刷新重试，`README.md` 与 `docs/DETAIL.md` 齐备；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C2 | PASS | `node --test dsh-pf-route-config/test/routing.test.mjs` exit 0（6/6 通过）；基于 CST 字节区间精确替换仅修改目标 profile 的 `prefer`/`adaptive`/`strategy`，非目标字节、单行格式、整数样式键序、字符串转义及 `-0`(`Object.is`)/`1.0`/`1e2` 原样保留，精度丢失数值（`1.0000000000000001`/`9007199254740993.0`/超大浮点/上下溢）以 `LOSSY_INPUT` 拒绝，覆盖 7 个 profile 及全部 `auditor*`/`reviewer*`（含 `auditor2`/`reviewers`/`reviewer2`）全链 `readOnly===true` 强制；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C3 | PASS | `node --test dsh-pf-route-config/test/service.test.mjs` exit 0（7/7 通过）；覆盖缺省/越权/父目录及祖先符号链接检查、严格 `[0, 120000)` ms TTL、严格 `/cancel` 与 `/rollback-cancel` 类型绑定、并发单胜、独占协作锁 `.models.json.pf-route-lock`、`rename(2)` 前 SHA-256 二次复核（apply/rollback 双方向）、`rename` 后异常不误报 `WRITE_ABORTED`（`WRITE_COMMITTED_UNVERIFIED`）、外部合法写入不盲覆盖（`POST_WRITE_EXTERNAL_CONFLICT`）、恢复失败如实报错（`POST_WRITE_RECOVERY_FAILED`）及过期备份与 `consumedTokens` 有界清理；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C4 | PASS | 在全新隔离域 `ROOT/impl-r1/runtime/c4-host` 实装 DSH `0.3.0-rc.3` Web 宿主并完成 R1 Playwright 真实浏览器端到端实测（`C4_E2E_PASS`），覆盖插件详情、`conversation.input.dock`、预览取消零写、取消失败反馈与清框、再预览确认保存、重放拒绝、`/rollback-cancel` 取消与再预览回滚字节复原、禁写刷新重试、中英、明暗、键盘、零 `pageerror` 与卸载清场；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C5 | PASS | 完成针对旧 F 缺陷的行为级先红（exit 1，`11 pass / 6 fail`）→ 修复后绿（`17/17`）→ 复跑（`17/17`）、`npm run typecheck`、`npm test`（1922/1922）、`npm run docs:check`、`manifest.json` 18 件与 `doc_impact` 4 项核对及 `check-return` 自检（含原样披露输出）；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/manifest.json` |

## 验证证据

### 1. R1 行为级先红后绿与复跑（C1/C2/C3/C5）

1. **先红（在未改动的旧候选 `F=54b9b7e6` 源码上运行新增 R1 行为回归测试）**：
   - Command: `node --test dsh-pf-route-config/test/*.test.mjs`（日志 `ROOT/impl-r1/logs/red-run.txt`）
   - Exit code: `exit 1`
   - Key output: `tests 17, pass 11, fail 6`（真实行为失败：`client.js` 缺 `/rollback-cancel` 与取消失败处理；`routing.js` 改写 `-0` 为 `0`、重排 `"2","1","10"`、展开单行、放行 `auditor2`/`reviewers` 及精度丢失浮点；`service.js` 删备份后仍报 `POST_WRITE_RESTORED`、覆盖 `afterRenameCorrupt`/`beforeRename` 外部写入、post-rename 抛错误报 `WRITE_ABORTED`、`120000ms` 未过期、允许 `0777`/symlink 父目录、错删回滚令牌）
2. **后绿（Run 1）**：`node --test dsh-pf-route-config/test/*.test.mjs`（`ROOT/impl-r1/logs/green-run-1.txt`）
   - Exit code: `exit 0`
   - Key output: `tests 17, pass 17, fail 0, skipped 0`
3. **复跑（Run 2）**：`node --test dsh-pf-route-config/test/*.test.mjs`（`ROOT/impl-r1/logs/green-run-2.txt`）
   - Exit code: `exit 0`
   - Key output: `tests 17, pass 17, fail 0, skipped 0`
4. **分组定向运行**：
   - `node --test dsh-pf-route-config/test/bundle.test.mjs` -> `exit 0`（`tests 4, pass 4, fail 0`）
   - `node --test dsh-pf-route-config/test/routing.test.mjs` -> `exit 0`（`tests 6, pass 6, fail 0`）
   - `node --test dsh-pf-route-config/test/service.test.mjs` -> `exit 0`（`tests 7, pass 7, fail 0`）

### 2. 仓库全量检查（C5）

- `npm run typecheck` (`tsc --noEmit`, `ROOT/impl-r1/logs/typecheck.txt`) -> `exit 0`
- `npm test` (`node --test tests/*.test.ts`, `ROOT/impl-r1/logs/npm-test.txt`) -> `exit 0`（`tests 1922, pass 1922, fail 0, skipped 0, duration_ms 218064.289542`）
- `npm run docs:check` (`ROOT/impl-r1/logs/docs-check.txt`) -> `exit 0`（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）

### 3. R1 隔离 DSH 0.3.0-rc.3 真宿主与实页证据（C4）

- 隔离运行域：`ROOT/impl-r1/runtime/c4-host`（全新私有 `HOME`、`DSH_HOME`、`XDG_*`、仅回环代理 `http://127.0.0.1:9`、无模型凭据）；合成目标 `PF_ROUTE_MODELS_PATH=ROOT/impl-r1/runtime/c4-config/models.json`（`0600`，初始 SHA-256 `6de9e0508a3589faf989897a92f069c8722b11024459d32b337591e1389c4f32`）。
- 安装实测：`dsh plugin --profile web add -w /private/tmp/pf-route-panel-slice.sFx0nY/impl-r1/repo/dsh-pf-route-config` -> `exit 0`（`+ @local/dsh-pf-route-config 0.1.0`）。
- 启动实测：`--profile web --no-open --host 127.0.0.1 --port 0` -> stdout `http://127.0.0.1:57108/?token=[REDACTED]`，stderr 为空（0 bytes）。
- Playwright 实页实测（`ROOT/impl-r1/runtime/c4-host/e2e-c4.mjs`，`exit 0`，`C4_E2E_PASS`，`requestsCount=195`，`externalBlocked=0`，`pageErrors=[]`，`consoleErrors=[]`）：
  - 插件详情页展示 `@local/dsh-pf-route-config` 及更新后的 `docs/DETAIL.md`（`c4-01-plugins-detail.png`）。
  - 会话 `conversation.input.dock` 位于输入框上方（`panelBottom=485 <= editorTop=507`）。
  - 预览（`c4-02-zh-preview.png`）与取消后零磁盘写（`6de9e050...`）、无备份、DOM/storage 零令牌；模拟 `/cancel` 500 时页面不显示已取消，显示 `未能向宿主确认取消` 并清除失效确认框。
  - 再预览明确确认保存（`c4-03-zh-saved.png`）：原子写盘成功（`70292defa80eb0d6186ede0988caeb0174ca50757d071f71adb5a59bb3b78976`），生成 `0600` 备份；重放被拒（`409 TOKEN_REPLAYED`）；缺 UI 头 `403`、未鉴权 `401`、`auditor` 可写模型 `400 READ_ONLY_EXECUTOR_REQUIRED`。
  - 撤回预览取消确认触发 `/rollback-cancel`（`rollbackCancelHits=1`）零写盘；再次撤回预览与确认（`c4-04-zh-rollback-preview.png`）逐字节恢复至 `6de9e0508a3589faf989897a92f069c8722b11024459d32b337591e1389c4f32`，回滚重放被拒（`409 TOKEN_REPLAYED`）。
  - 模拟禁写状态下显示 `当前已禁写` 与可点 `刷新` 按钮，恢复路由后点击刷新恢复可写控件；`Enter`/`Escape` 键盘交互、`zh-CN`/`en-US` 及浅/深外观（`c4-05-en-light.png` / `c4-05-en-dark.png`）均通过。
- 停服卸载清场：`dsh plugin --profile web remove -w @local/dsh-pf-route-config` -> `exit 0`，profile `package.json` 恢复为 `["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app"]`，`pgrep` 无残留进程，`c4-config/models.json` 恢复为 `6de9e0508a3589faf989897a92f069c8722b11024459d32b337591e1389c4f32` 且无残留 `.pf-route-*` 文件。

### 4. 回执自检（C5）

- Command: `node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md --base="$SETUP_OID" --json`
- Exit code: `0`（`schemaVersion: 1`, `ok: true`, `errors: 0`, `warnings: 1`, stderr 为空）
- CR-12 警告原样实录（因 `## 变更文件` 自列回执自身共 18 项，而 `check-return` 将回执自身从实际变更集合中排除，原样交 lead 裁定）：
  - `rule: "CR-12"`, `severity: "warning"`, `path: "docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md"`, `line: 35`, `message: "declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md`"`

## 未验证

1. **Desktop Electron IPC / 文件入口**：按任务书 Non-goals，未在 DSH Desktop (`--profile desktop`) 或真实 `~/.dsh` 安装或测试。
2. **真实模型可用性 / 额度 / 费用实验**：全程无模型 API 凭据且代理锁定回环，未执行真实 LLM 调用或路由打分实验。
3. **跨进程重启后的一键撤回**：`lastWrite` 与令牌仅存于 Host 进程内存，进程重启后需手工以同目录 `0600` `.pf-route-backup-*` 文件恢复（已在 `README.md` 与 `docs/DETAIL.md` 写明）。
4. **暗色主题设置按钮路径**：R1 C4 Playwright 实测以 `colorScheme: 'dark'` 与根节点 `data-theme="dark"` / `.dark` 触发 DSH 暗色令牌渲染，未模拟点击内置设置面板外观切换按钮。
5. **不协作外部写者在最终 `rename(2)` 内核极短窗口**：POSIX/macOS 上 `rename(2)` 无法对不遵守 `.models.json.pf-route-lock` 协作锁的外部写者在“前检 SHA-256 与 `rename(2)` 系统调用之间”提供无条件原子 CAS；本实现已加协作独占锁、`rename` 前紧邻校验及 `rename` 后对外部合法写入的 `POST_WRITE_EXTERNAL_CONFLICT` 保护（不盲覆盖），且仅用进程内 `_testFaultHook` 与单机模拟锁竞争测试，未做真实双进程并发压测；POSIX 权限检查亦未涵盖 OS ACL 或特权 root 写者（已在 `README.md` 与 `docs/DETAIL.md` 如实披露）。

## 自决记录

- **CST 区间精确替换取代整文件序列化（P1-02）**：在 `src/routing.js` 引入带字节区间和原始键序的 CST 解析，仅替换目标 profile 的 `prefer`/`adaptive`/`strategy` 文本区间，保证非目标字节、单行格式、整数样式键序、转义与 `-0`/`1.0`/`1e2` 原样保留，同时对会丢精度的数值（`1.0000000000000001`、超 safe-integer 尾数浮点、上下溢）以 `LOSSY_INPUT` 拒绝。
- **post-write 状态分类与恢复核验（P1-01/P2-02）**：在 `src/service.js` 区分“恢复写回并回读校验通过（`POST_WRITE_RESTORED`）”、“恢复失败或备份缺失（`POST_WRITE_RECOVERY_FAILED`）”、“发现有效外部写入（`POST_WRITE_EXTERNAL_CONFLICT`，保留外部文件与备份）”以及“`rename` 已落盘后的异常（`WRITE_COMMITTED_UNVERIFIED`，保留备份并登记 `lastWrite`）”，杜绝虚假恢复与错误 `WRITE_ABORTED`。
- **协作锁与残余窗口透明披露（P1-03）**：增加 `.models.json.pf-route-lock`（`O_EXCL` `0o600`）独占锁并将 SHA-256 复核紧贴 `renameSync` 前（apply/rollback 双方向），并在文档与未验证中如实披露不协作外部写者的 POSIX `rename(2)` 残余边界。
- **取消与边界卫生收口（P2-01/03/04/05/06/07）**：`auditor*`/`reviewer*` 改为完整前缀匹配；`cancelPreview`/`cancelRollback` 校验令牌类型/归属/存在性；TTL 严格采用 `[start, end)`（`now >= expiresAt` 过期）；路径安全检查扩展到父目录 `0o022`/属主与非系统祖先符号链接（放行 macOS root 属主 `/tmp`、`/var` 系统根链接）；`apply` 成功时清理已被覆盖的旧一次写入备份，并定期清理过期 `consumedTokens`；`client.js` 在取消失败与保存/预览/回滚失败时清除失效确认框、如实报错并在禁写/加载失败态提供刷新重试按钮。

## 需要人工复核

1. 审阅 R1 修复后的 18 个文件（含 `src/routing.js`、`src/service.js`、`index.js`、`client.js`、测试集、`README.md`、`docs/DETAIL.md`、`checks.txt`、`manifest.json`）及对独立审计 P1-01..P1-03、P2-01..P2-08 的逐项关闭证据。
2. 审阅已披露的 POSIX `rename(2)` 不协作外部写者残余边界、POSIX ACL 范围与暗色触发方式说明后，由 lead / 独立审计员裁定是否进入后续合入（本次未做提交、gate 或真实安装）。

## 需要决定

无

## 经验系统交付检查

1. **命中采纳**：
   - `OP-006`（operator; tag 回执）：采纳，将 `doc_impact.update` 四项（`README.md`、`docs/DETAIL.md`、`checks.txt`、`manifest.json`）与 `## 变更文件`（全部 18 件，含回执自身）及 `manifest.json` 逐一交叉核对，排除 `node_modules` 符号链接与仓外运行物。
   - `L-002`（project; tag 回执）：部分采纳，在 `src/routing.js` 与 `src/service.js` 集中做 fail-closed 纯校验并增加针对旧 F 缺陷的行为级 RED→GREEN 正反用例；不改动 PF 核心共享代码。
2. **拒绝项**：无。
3. **新增经验**：无新增（未新建 `GEN-*` 文件，未修改 `docs/kit` 或经验台账）。

## 本次发现

无新增
