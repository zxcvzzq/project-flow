---
title: 交付记录 · PF-DOCK-PROGRESS-TAB-01-REWORK-01 最小修复 Electron 宿主进度子进程环境变量
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dock-rework-01
last_verified: 2026-12-24
verified_against: b82064285cbe692f8e46b635f4a7bf4a5e12240c
---

# PF-DOCK-PROGRESS-TAB-01-REWORK-01 交付回执

## 一句话结果

READY_FOR_REVIEW：仅在 `buildChildEnv()` 为该次 `execFile` 子进程新增 `ELECTRON_RUN_AS_NODE: '1'`，未改宿主 `process.env`、未扩大白名单，保留 `shell:false`、超时/maxBuffer、只读与脱敏；先红后绿同命令 exit 1（27 测 3 败，真实默认 runner 返回 502 `PROGRESS_INVALID_OUTPUT`）→ exit 0（27/27）；真实打包 Electron 以显式 Node 模式只读探针 exit 0 且 JSON 可解析；插件 66/66、5 份 JS 语法、typecheck、docs:check、OP-008 独占全量 `npm run check`（2695/2695）全部 exit 0；仅改 allowed_paths，唯一本地提交 parent=S，未 push/gate/重启 DSH。

## 变更文件

- `dsh-pf-route-config/src/progress-service.js`
- `dsh-pf-route-config/test/progress-service.test.mjs`
- `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C1-green-after-fix.exit`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C1-green-after-fix.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C1-red-green-and-minimal-fix.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C1-red-initial.exit`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C1-red-initial.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C2-tests-env-and-doc-sync.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-directed-tests.exit`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-directed-tests.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-docs-check.exit`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-docs-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-electron-probe-and-directed-tests.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-electron-probe-command.txt`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-electron-probe.exit`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-electron-probe.stderr.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-electron-probe.stdout.json`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-node-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-plugin-js-files.txt`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-typecheck.exit`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C3-typecheck.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-exclusive-full-check.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-full-check.exit`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-full-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-mid-ps.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-op008-ps-summary.txt`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-post-ps-filtered.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-post-ps.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-post.timestamp`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-pre-ps-filtered.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-pre-ps.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C4-pre.timestamp`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-check-return.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-delivery-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-receipt-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-scope-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-task-preflight.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/C5-task-validate.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/attempt1-tool-timeout/C4-full-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/attempt1-tool-timeout/C4-mid-ps.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/attempt1-tool-timeout/C4-pre-ps-filtered.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/attempt1-tool-timeout/C4-pre-ps.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/attempt1-tool-timeout/C4-pre.timestamp`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/attempt1-tool-timeout/README.txt`
- `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met | 旧实现先加测试：`node --test dsh-pf-route-config/test/progress-service.test.mjs` 真实 exit 1，`tests 27 / pass 24 / fail 3`，捕获 env 断言 `undefined !== '1'`，真实默认 `defaultExecRunner` 因门控输出非 JSON 报 `PROGRESS_INVALID_OUTPUT`。随后仅 `buildChildEnv()` 的环境字面量加 `ELECTRON_RUN_AS_NODE: '1'`，同命令 exit 0、27/27。见 `C1-red-green-and-minimal-fix.md` 与 `C1-red-initial.log` / `C1-green-after-fix.log`。 |
| C2 | met | 永久测试覆盖：捕获 runner 的 `opts.env` 精确含 `ELECTRON_RUN_AS_NODE='1'`、`GIT_OPTIONAL_LOCKS='0'`、`GIT_TERMINAL_PROMPT='0'`，键集严格为 7 个白名单键；宿主临时 `PF_REWORK_SENTINEL_SECRET` 与恶意 `ELECTRON_RUN_AS_NODE='host-sentinel'` 仅在 `try/finally` 中设置，子进程 env 与真实 `defaultExecRunner` 临时 `cli.js` 均不见哨兵且宿主 `process.env` 未被改写；子进程观测 `NODE_MODE='1'` 并返回 200 投影，无 `/Applications/...` 硬编码、无新依赖/网络。设计文档 §2.1 仅加示例 env 一行与一条约束说明。见 `C2-tests-env-and-doc-sync.md`。 |
| C3 | met | 真实 `/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT` 只在 `env -i ... ELECTRON_RUN_AS_NODE=1 GIT_OPTIONAL_LOCKS=0 GIT_TERMINAL_PROMPT=0` 的显式 Node 模式下，对临时只读夹具仓运行 `progress --dir=... --review-scope=all --review-limit=1 --json`：exit 0、stderr 空、JSON 含 `schemaVersion:1, ok:true, command:"progress"`；未重启 DSH、未启动 GUI/点击。插件 5 份测试 `tests 66 / pass 66` exit 0，5 份 JS `node --check` 全 0，typecheck exit 0，docs:check exit 0。见 `C3-electron-probe-and-directed-tests.md` 及原始日志。 |
| C4 | met | 首次运行因外层工具 120s 超时被终止且无判定，原始日志封存在 `attempt1-tool-timeout/`（README 注明非测试判决）；复核没有残留后从头重跑。OP-008 pre/post 仅本任务 driver shell 命中，外部匹配 0；mid 104 次采样中 103 次在跑均根于 PID 39039，自测匹配 6–13，外部匹配恒 0，末次为退出后空采样。`/usr/bin/time -p npm run check` 真实 exit 0，2695/2695 pass、0 fail/cancelled/skipped/todo；`real 527.30`。见 `C4-exclusive-full-check.md`、`C4-full-check.log`、`C4-op008-ps-summary.txt` 与 pre/mid/post 原始日志。 |
| C5 | met | 相对 S=`b82064285cbe692f8e46b635f4a7bf4a5e12240c` 仅 allowed_paths（实现 1、测试 1、设计文档 1、证据目录、回执）；`git diff --check S` exit 0；无 symlink/二进制/新依赖；`task validate`、`task preflight`、`receipt check`、`delivery check --base=S --json`、`check-return --base=S --json` 真实 exit 0（DOC-01 过）；十节回执齐全、状态仅 `READY_FOR_REVIEW`；唯一本地提交 parent=S、worktree clean，无 push/gate/merge。见 `C5-scope-and-delivery.md` 与 `C5-*.log`。 |

## 验证证据

- 红→绿（同一命令，纯代码修复只改 1 行 env）：`C1-red-initial.exit=1`（`tests 27 / pass 24 / fail 3`）→ `C1-green-after-fix.exit=0`（`tests 27 / pass 27 / fail 0 / cancelled 0 / skipped 0 / todo 0`）。
- 定向全插件：`node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs` → exit 0，`tests 66 / pass 66 / fail 0 / cancelled 0 / skipped 0 / todo 0`（`C3-directed-tests.log`，未修改的 `bundle.test.mjs` 静态守卫全部继续通过）。
- 语法与静态：5 份插件 JS 逐个 `node --check` 全部 exit 0（`C3-node-check.log`）；`npm run typecheck` exit 0；`npm run docs:check` exit 0（`C3-*.log`）。
- 真实 Electron 只读探针：完整命令在 `C3-electron-probe-command.txt`；`C3-electron-probe.exit=0`，`C3-electron-probe.stderr.log` 0 字节，`C3-electron-probe.stdout.json` 解析出 `schemaVersion:1, ok:true, command:"progress"`。
- OP-008 独占全量：`/usr/bin/time -p npm run check` → `C4-full-check.exit=0`，`tests 2695 / pass 2695 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 526020.492292`，`real 527.30 / user 1646.92 / sys 542.40`（`C4-full-check.log`）；采样计数见 `C4-op008-ps-summary.txt`（外部匹配 pre=0、mid 全 0、post=0）。
- 机械自检（最终 staged 状态）：`task validate`、`task preflight`、`receipt check`、`delivery check --base=S --json`（含 DOC-01）、`check-return --base=S --json` 均真实 exit 0；范围/空白/禁止路径/符号链接/二进制核验见 `C5-scope-check.log`；原始输出见 `C5-*.log`。 `check-return` 仅 1 条 CR-12 warning（git 默认 `core.quotePath` 转义中文回执名误报未改，`-c core.quotePath=false` scope 核验确认已改）；证据日志仅去除行尾空白以满足 `git diff --check S` 后重跑全部机械自检。

## 未验证

- 未重启真实 DSH 宿主及未点击真实浏览器 UI（留待 lead 合并后实测）；本返修只在 Node 单测、临时 CLI 夹具、真实打包 Electron 的只读 Node 模式探针上验证，未验证真实 UI 点击后的 200 渲染。
- 仅在 macOS / Node v24.22.3 / npm 环境实测；Windows/Linux 与其他 Node 版本未验证。
- 独立只读审计、gate、合入 main、push 均未由 builder 执行；结论仅 READY_FOR_REVIEW。
- 第一次 `npm run check` 因外层工具超时中止，未形成测试结论（attempt1 原始日志保留并明确标注）；最终结论只来自后续完整执行的 attempt2。

## 自决记录

- 决定：不导出 `buildChildEnv` 也不改公共导出面；用既有 `_execRunner` 捕获 `opts.env` + 未改动模块公共接口的真实 `defaultExecRunner` 临时 `cli.js` 覆盖行为。理由：满足最小写集与安全守卫，不便于测试而放宽生产代码。
- 决定：Electron 探针不把 `ELECTRON_RUN_AS_NODE` 放进宿主/调用方全局环境，而用 `env -i` 仅给该只读子进程传入 `PATH/HOME/ELECTRON_RUN_AS_NODE/GIT_OPTIONAL_LOCKS/GIT_TERMINAL_PROMPT`。理由：严格避免无该变量拉起打包应用干扰运行中的 DSH，并保持子进程 env 独立。
- 决定：首次全量 check 被外层工具超时中止后，不伪造 exit；保留原始 attempt1 日志并确认无残留，再从 pre 采样、独占运行、mid 周期采样、post 采样完整重跑。理由：OP-008 结论必须来自完整且可核对的独占运行。
- 决定：按派工绑定使用字面量 S=`b82064285cbe692f8e46b635f4a7bf4a5e12240c` 作为 `--base`（环境未注入 `PF_REWORK_S_OID`）。
- 决定：首轮 `git diff --check S` 发现证据日志含 `ps` 行尾填充空格及两处行尾空白/EOF 空行后，仅去除行尾空白并重跑全部范围与机械自检至 exit 0；PID/PPID/命令、测试文本与退出码不变，初始失败事实保留在 `C5-scope-and-delivery.md`。

## 需要人工复核

- 请 lead 在合入后重启真实 DSH 并从 Dock「进度」Tab 实测 `GET /pf-route-config/progress` 返回 200 投影（本 builder 未重启/未点 UI），并确认 §2.1 文档补充与真实 UI 事实一致。

## 需要决定

无

## 经验系统交付检查

- 采纳 OP-002：只改子进程环境，不改 CLI stdout/stderr 或退出码，继续把非 JSON 映射为 502 `PROGRESS_INVALID_OUTPUT`，不新增 warning/stderr 杂讯。
- 采纳 OP-008：全量检查前 pre、运行中 104 次 mid、完成后 post `ps` 采样落仓，确认零外部并发测试后独占运行，真实 exit 0。
- 拒绝 L-001（只修既有单入口子进程环境，不跨入口复用）、OP-003（不操作 git hooks）、OP-009（不涉及临时锁/清单）、OP-012（不涉及运行预算闸）。
- 检索记录：operator.state=ok（entries=12，命中 OP-002/OP-008）；project 命中 L-001；kit.state=unavailable（通用库目录不存在，未检索，不称无匹配）。

## 本次发现

无新增经验
