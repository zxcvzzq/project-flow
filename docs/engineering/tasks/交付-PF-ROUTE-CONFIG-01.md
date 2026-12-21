---
title: 交付 · PF-ROUTE-CONFIG-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: edef7c37df00db56a3136f760baaf4320efc32f5
---

# 交付回执 · PF-ROUTE-CONFIG-01（attempt03 · Rework R2）

## 一句话结果

本回执为隔离返修尝试 **attempt03**（唯一 builder Hydrogen-high）：从 R1 冻结基点 **F2=`c8598c14c91085ca0113fe1c7ed3dccbeda3e535`**（原合同范围基线 `S=edef7c37df00db56a3136f760baaf4320efc32f5`）起返修前次 R1 独立终审 **CHANGES_REQUESTED**（P0=0、P1=1、P2=5：目标 profile 内非目标字段周围空白/缩进/分隔符/混合 EOL 被静默重写且文档过度承诺，外加非法 UTF-8 签发死令牌、陈旧锁无有界恢复且释放失败被吞、冲突遗留备份未在后续成功保存清理、可无损表示数 `0e5`/`9007199254740992.0` 误拒、Client 取消失败后丢弃内存重试机会）。本轮已完成 P1-01 及 P2-01..P2-05 修复、R2 行为级先红后绿与两遍复跑（21/21）、`typecheck`/`npm test`(1922/1922)/`docs:check`、`git diff --check`、以及全新隔离域 `ROOT/impl-r2/runtime/c4-host` 的 DSH `0.3.0-rc.3` 真宿主与 Playwright 实页全流程实测与卸载清场；**仍仅为未合入、未安装到真实配置的隔离技术候选，不宣称 ACCEPTED 或正式验收**。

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

（注：共 18 件合同白名单路径；`docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md` 为回执单列项，由 lead 按批处理基线规则裁定。）

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS | `node --test dsh-pf-route-config/test/bundle.test.mjs` exit 0（5/5 通过）；核验 Node 24、DSH `0.3.0-rc.3`、`cordis.patch.yml`、显式 `PF_ROUTE_MODELS_PATH`、零新增依赖/CLI/旧原型、`client.js` 严格取消反馈与 P2-05 瞬态取消失败内存保留重试按钮，`README.md` 与 `docs/DETAIL.md` 与实际边界一致；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C2 | PASS | `node --test dsh-pf-route-config/test/routing.test.mjs` exit 0（8/8 通过）；P1-01 改为 CST 最小原文区间编辑（`applyTextEdits`）并强化 `assertOnlyTargetRouteMutated`（校验目标外全字节、非目标入口、相邻非目标间隔、首尾填充及逐行缩进），覆盖 E 组全部 7 种空白/空行/行尾空格/混合缩进/同行多键/单行逗号/混合 EOL 变体逐字节保真；P2-04 放行 `0e5`/`0.0e10`/`-0e5`/`9007199254740992.0`/`9007199254740994.0`/`1.5e20` 等可精确表示数同时仍以 `LOSSY_INPUT` 拒 `1.0000000000000001`/`9007199254740993.0`/超大精度失真/上下溢；全链 `auditor*`/`reviewer*` `readOnly===true` 强制；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C3 | PASS | `node --test dsh-pf-route-config/test/service.test.mjs` exit 0（8/8 通过）；P2-01 使用 `TextDecoder('utf-8',{fatal:true,ignoreBOM:true})` 拒 `0x80` 非法 UTF-8（`writable:false`、`MODELS_INVALID_UTF8`、拒签预览令牌、统一字节摘要）；P2-02 实现同属主/合法格式/`acquiredAt >= 300s`/`kill(pid,0)===ESRCH` 单次有界陈旧锁回收（`STALE_LOCK_RECLAIMED`）并保护存活/异主/未到期锁，释放失败记录 `LOCK_RELEASE_FAILED` 与 `lockStatus`/`lockWarning`；P2-03 登记 `pendingConflictBackups` 并在下次成功 `apply` 核验摘要后清理；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C4 | PASS | 在全新私有隔离域 `ROOT/impl-r2/runtime/c4-host` 实装 R2 产物与独立合成副本 `ROOT/impl-r2/runtime/c4-config/models.json`（`0600`），实测 DSH `0.3.0-rc.3` 真宿主与 Playwright 真浏览器端到端（`C4_E2E_PASS`），覆盖插件详情、dock 位置、预览取消零写、P2-05 模拟 `/cancel` 500 隐藏确认按钮并点击`重试取消`成功作废令牌、明确确认保存、重放拒绝、`/rollback-cancel` 与回滚字节复原、禁写刷新重试、键盘、中英、明暗、零 `pageerror` 与卸载清场；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt` |
| C5 | PASS | 在未改动的 F2 上完成 R2 行为级先红（exit 1，`17 pass / 4 fail`）→ 先修 P1-01 核验 → 全修后两遍复跑（exit 0，`21/21`）、`npm run typecheck`（exit 0）、`npm test`（exit 0，`1922/1922`）、`npm run docs:check`（exit 0）、`git diff --check`（exit 0）、`manifest.json` 16 仓内件 + 7 运行件 SHA-256 校验与 `check-return` 自检；见 `docs/engineering/evidence/PF-ROUTE-CONFIG-01/manifest.json` |

### R1 独立终审 P1/P2 逐项处置对照

1. **P1-01（目标内非目标格式静默重写与失实保证）**：已修复。`src/routing.js` 的 `patchTargetProfileText` 改为仅对 `prefer` 值区间、`adaptive`/`strategy` 键区间及必要分隔执行非重叠 `applyTextEdits`；`assertOnlyTargetRouteMutated` 新增相邻非目标间隔、首尾填充与逐行缩进逐字节校验，异常即 fail-closed 拒签令牌。`README.md` 与 `docs/DETAIL.md` 已同步收窄并精确描述保真边界。
2. **P2-01（非法 UTF-8 签发死令牌）**：已修复。`src/service.js` 在 `readSafeCurrentState`、`inspectPostWriteDisk`、`tryVerifiedRestoreFromBackup`、`previewRollback`、`rollback` 统一改用 `TextDecoder('utf-8',{fatal:true,ignoreBOM:true})`，`0x80` 返回 `writable:false`（`MODELS_INVALID_UTF8`）并拒绝签发预览令牌，摘要统一源自原始字节。
3. **P2-02（陈旧锁永久阻塞与释放失败被吞）**：已修复并明确边界。`acquireCooperativeLock` 仅在同 UID、合法 JSON、`acquiredAt` 已达 `300_000ms` 且 `kill(pid,0)` 返回 `ESRCH` 时执行单次原子 `inode/dev` 复核后接管并记入 `STALE_LOCK_RECLAIMED` 审计；存活 PID、异主、未满 300s 或损坏锁绝不自动删除；`release()` 失败记录 `LOCK_RELEASE_FAILED` 与 `lockWarning` 并通过 `getState().lockStatus` 可见；`README.md`/`DETAIL.md` 已写明手工删 `.models.json.pf-route-lock` 的运维边界及 POSIX check-then-unlink 极短窗口。
4. **P2-03（冲突遗留备份累积）**：已修复并更新文档。`src/service.js` 将 `POST_WRITE_EXTERNAL_CONFLICT` 与 `POST_WRITE_RECOVERY_FAILED` 产生的 `0600` 备份记入 `pendingConflictBackups`，在同进程下次成功 `apply` 时经 `cleanupOwnedBackup` 核验路径与 SHA-256 后清理；文档已如实限定“冲突未决或宿主重启后磁盘保留 `.pf-route-backup-*` 供恢复或人工清理”。
5. **P2-04（过度拒绝可精确表示数）**：已修复。`src/routing.js` 在 `readNumberNode` 先用 `canonicalDecimalParts` 判断 `rawParts.zero`（使 `0e5`/`0.0e10`/`-0e5` 无损通过而 `1e-400` 仍拒），并用 `isExactBinary64` 判定精确 IEEE-754 binary64（放行 `9007199254740992.0`/`9007199254740992`/`9007199254740994.0` 等，仍以 `LOSSY_INPUT` 拒绝 `1.0000000000000001`/`9007199254740993.0`/`9007199254740993000000000000000000000000.0`/`1e400`）。
6. **P2-05（Client 取消失败丢弃重试机会）**：已修复。`client.js` 的 `handleCancelPreview` 与 `handleCancelRollback` 在 5xx/网络等瞬态失败时不再清零 `previewTokenRef`/`rollbackTokenRef`（仍仅存瞬时 JS `useRef`，零 DOM/storage/日志泄漏），隐藏`确认保存`/`确认撤回`按钮并显示`重试取消`（及`关闭提示（等待到期）`）；仅当 Host 返回 2xx 或 `404`/`410` 时清除内存引用。

## 验证证据

### 1. R2 行为级先红、P1 阶段验证与后绿复跑（C1/C2/C3/C5）

1. **R2 先红（在未改动的 F2=`c8598c14` 源码上运行 R2 新增行为回归测试）**：
   - Command: `node --test dsh-pf-route-config/test/*.test.mjs`（日志 `ROOT/impl-r2/logs/red-run-r2.txt`）
   - Exit code: `exit 1`
   - Key output: `tests 21, pass 17, fail 4, skipped 0`（4 个新 R2 回归全红：`C1/C4-R2 (P2-05)` 取消前清零 tokenRef；`C2-R2 (P1-01)` `blankLineInside` 等 E 组格式重建；`C2-R2 (P2-04)` `0e5` 误判 `LOSSY_INPUT`；`C3-R2 (P2-01..03)` `0x80` 误判 `writable:true`）
2. **P1-01 先修中间核验**：
   - Command: `node --test dsh-pf-route-config/test/routing.test.mjs`（`ROOT/impl-r2/logs/p1-01-check.txt`）
   - Exit code: `exit 1`（`tests 8, pass 7, fail 1`：`C2-R2 (P1-01)` 已绿，仅余尚未修的 `C2-R2 (P2-04)` 红）
3. **最终后绿 Run 1 & 复跑 Run 2**：
   - `node --test dsh-pf-route-config/test/*.test.mjs` Run 1（`ROOT/impl-r2/logs/green-run-1.txt`）-> `exit 0`（`tests 21, pass 21, fail 0, skipped 0, duration_ms 437.009417`）
   - `node --test dsh-pf-route-config/test/*.test.mjs` Run 2（`ROOT/impl-r2/logs/green-run-2.txt`）-> `exit 0`（`tests 21, pass 21, fail 0, skipped 0, duration_ms 473.797458`）
4. **分模块定向测试**：
   - `node --test dsh-pf-route-config/test/bundle.test.mjs`（`ROOT/impl-r2/logs/bundle.test.txt`）-> `exit 0`（`tests 5, pass 5, fail 0`）
   - `node --test dsh-pf-route-config/test/routing.test.mjs`（`ROOT/impl-r2/logs/routing.test.txt`）-> `exit 0`（`tests 8, pass 8, fail 0`）
   - `node --test dsh-pf-route-config/test/service.test.mjs`（`ROOT/impl-r2/logs/service.test.txt`）-> `exit 0`（`tests 8, pass 8, fail 0`）

### 2. 仓库全量与卫生检查（C5）

- `npm run typecheck` (`tsc --noEmit`, `ROOT/impl-r2/logs/typecheck.txt`) -> `exit 0`
- `npm test` (`node --test tests/*.test.ts`, `ROOT/impl-r2/logs/npm-test.txt`) -> `exit 0`（`tests 1922, pass 1922, fail 0, skipped 0, duration_ms 229867.675333`）
- `npm run docs:check` (`ROOT/impl-r2/logs/docs-check.txt`) -> `exit 0`（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）
- `git diff --check` -> `exit 0`（无告警）

### 3. R2 隔离 DSH 0.3.0-rc.3 真宿主与实页证据（C4）

- 全新隔离域：`ROOT/impl-r2/runtime/c4-host`（全新私有 `HOME`、`DSH_HOME`、`XDG_*`、仅回环代理 `http://127.0.0.1:9`、无模型凭据）；合成目标 `PF_ROUTE_MODELS_PATH=ROOT/impl-r2/runtime/c4-config/models.json`（`0600`，初始 SHA-256 `6de9e0508a3589faf989897a92f069c8722b11024459d32b337591e1389c4f32`）。
- 安装实测：`dsh plugin --profile web add -w /private/tmp/pf-route-panel-slice.sFx0nY/impl-r2/repo/dsh-pf-route-config` -> `exit 0`（`+ @local/dsh-pf-route-config 0.1.0`）。
- 启动实测：`--profile web --no-open --host 127.0.0.1 --port 0` -> stdout `dsh web: http://127.0.0.1:60577/?token=[REDACTED]`，stderr 为空（0 bytes）。
- Playwright 实页实测（`ROOT/impl-r2/runtime/c4-host/e2e-c4.mjs`，`exit 0`，`C4_E2E_PASS`，`requestsCount=193`，`externalBlocked=0`，`pageErrors=[]`，`consoleErrors=[]`）：
  - 插件详情页（`ROOT/impl-r2/runtime/c4-host/evidence/c4-01-plugins-detail.png`）展示 `@local/dsh-pf-route-config` 及 R2 更新后的 `docs/DETAIL.md`。
  - 会话 `conversation.input.dock` 位于输入框上方（`panelBottom=485 <= editorTop=507`）。
  - 预览（`ROOT/impl-r2/runtime/c4-host/evidence/c4-02-zh-preview.png`）与取消零磁盘写（`6de9e050...`、`applyCancelOkHits=1`）、DOM/storage 零令牌。
  - P2-05 取消失败与内存重试：模拟 `/cancel` 500 时隐藏`确认保存`、显示`未能向宿主确认取消`与`重试取消`按钮、DOM/storage 零令牌；恢复路由后直接点击`重试取消`，Host 收到 `/cancel`（`applyCancelOkHits=2`）显示`已取消预览，未执行任何写入`，随后重放原令牌返回 `403`。
  - 再预览明确确认保存（`ROOT/impl-r2/runtime/c4-host/evidence/c4-03-zh-saved.png`）：原子写盘成功（`70292defa80eb0d6186ede0988caeb0174ca50757d071f71adb5a59bb3b78976`），生成 `0600` 备份；重放被拒（`409 TOKEN_REPLAYED`）；缺 UI 头 `403`、未鉴权 `401`、`auditor` 可写模型 `400 READ_ONLY_EXECUTOR_REQUIRED`。
  - 撤回预览取消（`rollbackCancelOkHits=1`）零写盘；再预览与确认（`ROOT/impl-r2/runtime/c4-host/evidence/c4-04-zh-rollback-preview.png`）逐字节恢复至 `6de9e0508a3589faf989897a92f069c8722b11024459d32b337591e1389c4f32`，回滚重放被拒（`409 TOKEN_REPLAYED`）。
  - 模拟禁写状态下显示`当前已禁写`与可点`刷新`；`Enter`/`Escape` 键盘交互、`zh-CN`/`en-US` 及浅/深外观（`ROOT/impl-r2/runtime/c4-host/evidence/c4-05-en-light.png`、`c4-05-en-dark.png`；暗色由 Playwright `colorScheme='dark'` + 脚本模拟根 DOM `data-theme="dark"`/`.dark` 触发）均通过。
- 停服卸载清场：`dsh plugin --profile web remove -w @local/dsh-pf-route-config` -> `exit 0`，profile `package.json` 恢复为 `["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app"]`，`pgrep` 无残留进程，`c4-config/models.json` 恢复为 `6de9e0508a3589faf989897a92f069c8722b11024459d32b337591e1389c4f32` 且无残留 `.pf-route-*` 文件。

### 4. 回执自检（C5）

- Command: `node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md --base="$SETUP_OID" --json`（`SETUP_OID=edef7c37df00db56a3136f760baaf4320efc32f5`）
- Exit code: `0`（`schemaVersion: 1`, `ok: true`, `errors: 0`, `warnings: 1`, stderr 为空）
- CR-12 警告原样实录（因 `## 变更文件` 自列回执自身共 18 项，而 `check-return` 将回执自身从实际变更集合中排除，原样交 lead 裁定）：
  - `rule: "CR-12"`, `severity: "warning"`, `path: "docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md"`, `line: 35`, `message: "declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md`"`

## 未验证

1. **Desktop Electron IPC / 文件入口**：按任务书 Non-goals，未在 DSH Desktop (`--profile desktop`) 或真实 `~/.dsh` / 真实仓 `models.json` 安装或测试。
2. **真实模型可用性 / 额度 / 费用实验**：全程无模型 API 凭据且代理锁定回环，未执行真实 LLM 调用或路由打分实验。
3. **跨进程重启后的一键撤回**：`lastWrite`、`pendingConflictBackups` 与令牌仅存于 Host 进程内存，进程重启后需手工以同目录 `0600` `.pf-route-backup-*` 文件恢复（已在 `README.md` 与 `docs/DETAIL.md` 写明）。
4. **暗色主题设置按钮路径**：R2 C4 Playwright 实测以 `colorScheme: 'dark'` 与脚本模拟根节点 `data-theme="dark"` / `.dark` 触发 DSH 暗色令牌渲染，未模拟点击内置设置面板外观切换按钮。
5. **OS 内核与外部并发物理边界**：未做真实双进程并发压测；POSIX/macOS 上对不遵守 `.models.json.pf-route-lock` 的外部写者，在 `rename(2)` 前 SHA-256 复核与 `rename(2)` 系统调用之间仍存在不可消除的内核极短窗口（依赖 `POST_WRITE_EXTERNAL_CONFLICT` 保留外部写入）；陈旧锁回收在检查与 `unlink` 之间亦存在极短 POSIX 窗口；POSIX 权限检查不涵盖 OS ACL 或特权 root 写者（均已在 `README.md` 与 `docs/DETAIL.md` 披露）。

## 自决记录

- **P1-01 最小原文区间编辑取代目标对象重建**：在 `src/routing.js` 采用非重叠区间编辑（`applyTextEdits`）并用 `assertOnlyTargetRouteMutated` 校验目标外全字节、非目标入口、相邻非目标间隔、首尾填充与逐行缩进，如不可保真即 fail-closed 拒签令牌。
- **P2-01 严格 UTF-8 解码与摘要统一**：在 `src/service.js` 全链路使用 `TextDecoder('utf-8',{fatal:true,ignoreBOM:true})` 并校验往返 SHA-256，阻止 `0x80` 等非法字节进入预览或签发死令牌。
- **P2-02 有界陈旧锁回收与释放失败可见**：仅在同属主、合法 JSON、`acquiredAt >= 300s` 且 `kill(pid,0)===ESRCH` 时单次核验 `dev/ino` 后回收，释放失败与遗留锁状态通过 `auditLog`（`LOCK_RELEASE_FAILED`/`STALE_LOCK_RECLAIMED`）和 `getState()`（`lockStatus`/`lockWarning`）公开，绝不静默吞错或误删存活/异主锁。
- **P2-03 冲突备份登记与后续清理**：登记 `pendingConflictBackups`，在同进程下次成功 `apply` 时核验路径与 SHA-256 后清理，并在文档明确冲突未决/重启后的保留与手工清理边界。
- **P2-04 精确二进制浮点与零尾数判断**：以 `canonicalDecimalParts` 识别零尾数指数（`0e5` 等）并以 `isExactBinary64` 放行 `2^53` 等精确 IEEE-754 值，同时维持对所有真实丢精度/溢出的 `LOSSY_INPUT` 拒绝。
- **P2-05 取消失败瞬态令牌仅内存保留重试**：在 `client.js` 通过 `cancelPendingRetry` 隐藏确认按钮并保留 `useRef` 内存引用供`重试取消`，仅在 Host 确认作废或 `404`/`410` 终态时清除。

## 需要人工复核

1. 审阅 R2 返修后的 18 个文件（含 `src/routing.js`、`src/service.js`、`client.js`、测试集、`README.md`、`docs/DETAIL.md`、`checks.txt`、`manifest.json`）及对 R1 独立终审 P1-01 与 P2-01..P2-05 的逐项关闭与披露证据。
2. 审阅已披露的 POSIX 极短窗口、ACL 范围、暗色脚本模拟触发方式及 `check-return` 唯一的 CR-12 警告后，由 lead 与独立审计员复核裁定（本次未做提交、gate、push 或真实安装）。

## 需要决定

无

## 经验系统交付检查

1. **命中采纳**：
   - `OP-006`（operator; tag 回执）：采纳，将 `doc_impact.update` 四项（`README.md`、`docs/DETAIL.md`、`checks.txt`、`manifest.json`）与 `## 变更文件`（18 件）及 `manifest.json` 逐一交叉核对。
   - `L-002`（project; tag 回执）：部分采纳，保持 fail-closed 纯函数检验与 R2 行为级 RED→GREEN 正反用例对照；不修改 PF 核心共享代码。
2. **拒绝项**：无。
3. **新增经验**：无新增（未新建 `GEN-*` 文件，未修改 `docs/kit` 或经验台账）。

## 本次发现

无新增
