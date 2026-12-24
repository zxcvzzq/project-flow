---
title: 交付记录 · PF-TASK-PANEL-V2-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-panel-v2-01
last_verified: 2026-12-25
verified_against: 080af007e2417d56d4c28018f2676b426360334a
---

# 交付记录：PF-TASK-PANEL-V2-01 PF 任务面板升级

## 一句话结果

按 PANEL-V2-DESIGN.md 完成八项诉求：进度 Tab 前置默认并在挂载时与路由状态并行加载、面板唯一固定当前阶段 `reviewScope=plan`（无历史入口，unknown 不回退）；progress 核心新增 `formatDisplayTitle`、Rule A/B/C 严格采纳判定与最近 5 条富化排序；新增 `$FLOW_HOME/active-runs` + `flow task active start|stop|list` 与仓内/外部 agent-runs、显式标记、可选 sched claim 三源只读运行信号；Host 修复绝对路径脱敏并透传 `--now` 与安全校验的 `--sched-state-dir`；client.js 全链路改题「PF 任务面板 / PF Task Panel」、重构进度视图并重写集中 `--pf-*` Design Tokens CSS；同步两份插件文档。离线验证：先红 exit 1 → 后绿 exit 0；定向 root 159/159、插件 5 套 76/76、node --check ×5、typecheck、docs:check 全部 exit 0；OP-008 独占 `/usr/bin/time -p npm run check` 真实 exit 0（tests 2863 / pass 2863 / fail 0）。状态 `READY_FOR_REVIEW`。

## 变更文件

- `src/core/active-runs.ts`
- `src/commands/active-runs.ts`
- `src/core/progress.ts`
- `src/commands/progress.ts`
- `src/cli.ts`
- `tests/active-runs.test.ts`
- `tests/progress.test.ts`
- `dsh-pf-route-config/src/progress-service.js`
- `dsh-pf-route-config/index.js`
- `dsh-pf-route-config/client.js`
- `dsh-pf-route-config/locale/zh.json`
- `dsh-pf-route-config/locale/en.json`
- `dsh-pf-route-config/README.md`
- `dsh-pf-route-config/docs/DETAIL.md`
- `dsh-pf-route-config/test/bundle.test.mjs`
- `dsh-pf-route-config/test/progress-service.test.mjs`
- `dsh-pf-route-config/test/host-progress-endpoint.test.mjs`
- `docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C1-progress-core-and-adoption.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C2-active-runs-and-start-signal.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C3-host-service-and-redaction.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C4-panel-ui-css-and-docs.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C5-tests-and-full-check.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C6-scope-and-delivery.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/docs-check.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/docs-check.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/full-check.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/full-check.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/green-plugin.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/green-plugin.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/green-root.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/green-root.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/mechanical.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/node-check.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/plugin-five.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/plugin-five.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-mid-full.txt`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-mid.txt`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-post-full.txt`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-post.txt`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-pre-full.txt`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-pre.txt`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-plugin.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-plugin.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-root.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-root.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/scope.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/targeted-root.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/targeted-root.log`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/typecheck.exit`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/typecheck.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足（自测） | `formatDisplayTitle` 导出；任务/审核/未采纳字段增补；decisionDocs 仅用于 Rule A/B/C，不污染 passRate；单方 ACCEPTED 仍在 `unadoptedAuditReceipts`；按可证明日期倒序、同日 taskId 升序、无日期置后、截断 reviewLimit 并附 `unadoptedTotalCount`/`unadoptedOrderNote`；CLI 默认 scope all 保持，`--review-scope=plan` 切清旧项且 unknown 显式未知。见 `C1-progress-core-and-adoption.md`、`logs/green-root.log`（60/60）、`logs/targeted-root.log`（159/159）。 |
| C2 | 满足（自测） | 新增 `src/core/active-runs.ts` / `src/commands/active-runs.ts` 与 cli 最小注册；start 校验任务包/非空 session/TTL 1..480（默认 120）并用 withLock + 原子写盘写 `$FLOW_HOME/active-runs/<projectKey>.jsonl`；progress 只读聚合三源、回执/审查自动退出 in_progress、`--now` 过期降级并报 `active_run_expired`/`sched_claim_expired`，无 `--now` 字节确定；零 git 工作树与 agent-runs.jsonl 污染。`tests/active-runs.test.ts` 14 用例通过，见 `C2-active-runs-and-start-signal.md`、`logs/green-root.log`。 |
| C3 | 满足（自测） | `redactAbsolutePaths` 前边界修复（绝对路径起点才脱敏，`src/core/scheduler.ts` 保持原样）；`formatDisplayTitle` 兜底导出；Host/端点缺省 scope 改 plan；白名单投影增补 displayTitle/activeRun* 与审核/未采纳富化字段；`runProgress` 传 `--now` 与经安全校验的可选 `PF_PROGRESS_SCHED_STATE_DIR`（不安全 503 `PROGRESS_SCHED_DIR_UNSAFE`）；封闭 7 键 env 与 7 路由端点/鉴权零改动。见 `C3-host-service-and-redaction.md`、`logs/green-plugin.log`（55/55）。 |
| C4 | 满足（自测） | 标题统一 PF 任务面板/PF Task Panel（ID/前缀不变）；进度 Tab 前置且默认；挂载并行触发 loadState+loadProgress；唯一固定 `/progress?reviewScope=plan&reviewLimit=5`，client 内零「全部历史/All reviews/scopeAll/reviewScope=all/handleScopeChange」入口；无定时器/浏览器存储；等高双列 KPI、语义状态药丸条、统一 .pf-task-card、5 条丰富展示（date 或时间未知、role、displayTitle、总数提示、柔和琥珀边框）；.pf-rc-root 集中完整 --pf-* tokens，组件区无裸色值/非 4px 间距；路由保存/预览/取消/撤回/Escape 语义未改；README/DETAIL 同步。见 `C4-panel-ui-css-and-docs.md`、`logs/plugin-five.log`（76/76）、`logs/node-check.log`。 |
| C5 | 满足（自测） | 先红：基线 080af00 + 新测试，root exit 1、plugin exit 1；后绿：同一命令 root exit 0（60/60）、plugin exit 0（55/55）；定向 root 159/159 exit 0；插件 5 套 76/76 exit 0；5 份 JS node --check exit 0；typecheck exit 0；docs:check exit 0；OP-008 clean D 上 pre/mid/post ps 采样后独占 `/usr/bin/time -p npm run check` exit 0（2863/2863 pass，0 fail，real 442.45s），期间无外部并发、post 无残留。见 `C5-tests-and-full-check.md` 与 `logs/`。 |
| C6 | 满足（自测） | 相对 080af00 的实际变更全部在 allowed_paths 内；scheduler*/dsh-pf-route-config/src/{service,routing}.js 零改动；无新依赖/二进制/符号链接；`git diff --check` exit 0；task validate、task preflight、receipt check、delivery check --base=080af00 --json 与 check-return 全部 exit 0；回执十节齐全，状态 READY_FOR_REVIEW；仅本地提交，不 push/gate。见 `C6-scope-and-delivery.md`、`logs/scope.log`、`logs/mechanical.log`。 |

负责人 1–8 条映射：① Tab 进度在前默认+并行加载 → C4；② 面板唯一当前阶段 plan、无历史入口、unknown 不回退 → C1/C3/C4；③ 严格 Rule A/B/C 采纳、单方 ACCEPTED 不伪造 → C1；④ 最近 5 条审核单/未采纳回执（可证明日期或时间未知、title/displayTitle/role/taskStatus、总计） → C1/C3/C4；⑤ 路径脱敏前边界修复 + formatDisplayTitle 去源码路径括号 → C1/C3/C4；⑥ 三源只读运行信号 + flow task active + TTL/过期降级 + 回执自动结束 → C2；⑦ 集中 --pf-* Design Tokens + CSS 全面重写 + 路由语义零回归 → C4；⑧ 全链路标题 PF 任务面板 / PF Task Panel → C4。

## 验证证据

- 先红（基线 080af00 快照覆盖新测试）：`node --test tests/progress.test.ts tests/active-runs.test.ts` → **exit 1**；`node --test dsh-pf-route-config/test/{bundle,progress-service,host-progress-endpoint}.test.mjs` → **exit 1**（`logs/red-root.log/.exit`、`logs/red-plugin.log/.exit`）。
- 后绿：同命令 root `tests 60 / pass 60 / fail 0` **exit 0**；plugin `tests 55 / pass 55 / fail 0` **exit 0**（`logs/green-root.log/.exit`、`logs/green-plugin.log/.exit`）。
- 定向根仓：`node --test tests/progress.test.ts tests/active-runs.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/agent-runs.test.ts` → `tests 159 / pass 159 / fail 0` **exit 0**（`logs/targeted-root.log/.exit`）。
- 插件全部 5 套：`node --test dsh-pf-route-config/test/{bundle,progress-service,host-progress-endpoint,routing,service}.test.mjs` → `tests 76 / pass 76 / fail 0` **exit 0**（`logs/plugin-five.log/.exit`）。
- `node --check` 5 份 JS（index.js、client.js、src/progress-service.js、src/routing.js、src/service.js）→ 全部 exit 0（`logs/node-check.log`）；`npm run typecheck` → **exit 0**（`logs/typecheck.log/.exit`）；`npm run docs:check` → **exit 0**（`logs/docs-check.log/.exit`）。
- OP-008：clean D `1ca2f170141d5fbfba0aa46e17c2ca12bb621d97` 上 pre `ps` matches=0，mid 采样（约每 20s）为 12→10→7→…→0 且全部是本轮 check 进程树，post matches=0；独占 `/usr/bin/time -p npm run check` → **exit 0**，`tests 2863 / pass 2863 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 441361.072375`，`real 442.45 / user 1766.43 / sys 542.27`（`logs/full-check.log/.exit`、`logs/ps-pre*.txt`、`logs/ps-mid*.txt`、`logs/ps-post*.txt`）。
- 机械自检（结果详见 `logs/mechanical.log` 与 `logs/scope.log`）：task validate、task preflight、receipt check、delivery check `--base=080af007e2417d56d4c28018f2676b426360334a --json`、check-return 全部 exit 0；`git -c core.quotePath=false diff --name-status --no-renames 080af00...` 仅 allowed_paths，`git diff --check 080af00...` exit 0。

## 未验证

- 真实 DSH 宿主重启后的视觉观感与浏览器点击联调留待 lead 合入后实测（离线测试只能证明静态 CSS/DOM 契约、核心投影与本地 Node/HTTP 行为）。
- `active_marker` 是 lead/操作者显式登记，不等同于 OS 进程实时探活；忘记 stop 时依赖「收到回执/审查单自动退出」与 TTL 过期降级（默认 120 分钟）兜底。
- 未在真实外部模型 API / 真实网络 / 生产仓库上运行；插件行为测试使用本地临时目录与合成 CLI，非真实 DSH Host 启动。
- 未执行真实主机重启、真机主题对比度与键盘/鼠标交互验证；未执行 gate（由 lead 负责）。

## 自决记录

- 决策：CLI `flow progress` 默认 `--review-scope=all` 保持，而 Host service 与客户端缺省/唯一 `plan`；理由：合同要求既有 CLI 调用兼容，同时面板只看当前阶段；影响：旧脚本输出范围不变，面板无历史入口。
- 决策：`recordActiveRunStop` 可关闭 TTL 已过期的未停止 marker（仅 progress 投影按 `--now` 降级为 ready/pending）；理由：stop 是收口操作，过期不应让操作者永远无法关闭登记；影响：list/progress 仍以 observedAt 判定活跃。
- 决策：三源信号优先级 agent_runs > active_marker > sched_claim，且任务已有回执或审查单（`receiptExists` 或存在对应 subjectId 审查记录）时不进入 in_progress；理由：满足“收到回执/审查单自动退出”的诚实红线；影响：旧 marker 不会覆盖已完成/已交付状态。
- 决策：`--now` 仅由命令层 `Date.parse` 校验并把原 ISO 字符串传入纯核，纯核与命令源码不出现 `new Date(`/`Date.now(`；理由：保持既有“源码不读墙钟”守卫与省略 --now 的字节确定性；影响：非法 --now exit 2 INVALID_NOW。
- 决策：sched_claim 的 `activeRunStartedAt=acquiredAt`、`activeRunSessionRef=claimId`；理由：claim 文件无 sessionRef 字段；影响：面板可显示 claim 标识与开始时间。
- 决策：evidence 日志仅裁剪行尾空白/文件末尾空行以通过 `git diff --check`；理由：原始 Node test 输出含尾随空格；影响：测试计数、断言文本和退出码未变，原件语义保留。
- 决策：`reviews.recent` 的 `taskStatus` 仅来自当前 plan 任务投影，非 plan 任务为 null；`role`/`title` 优先任务包，缺失回落审查 frontmatter title；理由：合同口径；影响：跨 plan 视图保持诚实 null。

## 需要人工复核

- 请 lead 合入后在真实 DSH 0.3.0-rc.3 宿主中复核深浅色主题下的视觉观感、双列 KPI 等高、状态药丸对比度与点击/Escape 交互（离线无法覆盖）。
- 请 lead 复核 `active_marker` 的显式登记语义与 `recordActiveRunStop` 可关闭过期标记的自决口径。
- 请 lead 复核新增的 additive 字段（unadoptedOrderNote、activeRunSessionRef、dateSource、awaitingLeadAdoption 于面板投影）是否接受为 schemaVersion 1 兼容扩展。

## 需要决定

无

## 经验系统交付检查

- 采纳 OP-002：`flow task active` 的 `--json` 严格单行 stdout、stderr 为空，错误走 JSON envelope；`flow progress` 无新增非阻断 stderr warning。
- 采纳 L-001：跨入口判定一致性：`formatDisplayTitle` / 脱敏 / Rule A/B/C 均以同一批离线用例锁定核心与 Host 兜底实现一致，progress 与 active CLI 同输入共享纯函数。
- 采纳 OP-008：全量前 pre/mid/post ps 采样确认零外部并发；clean D 上独占一次完整 `npm run check` 得真实 exit 0。
- 拒绝项沿用任务书理由：OP-003（不涉及 git hooks）、OP-009（不涉及封存临时锁）、OP-012（不触碰预算账本）。
- 新经验：无新增（见 `## 本次发现`）；operator ledger 命中 OP-002/OP-008，project ledger 命中 L-001；通用库不可用未检索（不称无匹配）。

## 本次发现

无新增
