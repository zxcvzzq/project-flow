---
title: 交付记录 · PF-DOCK-PROGRESS-TAB-01 DSH 路由配置 Dock 面板整合只读「进度」Tab
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dock-progress-tab-01
last_verified: 2026-12-24
verified_against: 35709be90fa08549eee84c9bb0ff76b7c1eb1732
---

# PF-DOCK-PROGRESS-TAB-01 交付回执

## 一句话结果

READY_FOR_REVIEW：按定案 A1 新增只读 `dsh-pf-route-config/src/progress-service.js`（严格显式 env、异步 `execFile` `shell:false`、并发合并、白名单脱敏投影）与受鉴权 `GET /pf-route-config/progress`；`client.js` 在同一 Dock 面板加入默认「路由配置」+「进度」双 Tab（按需加载、零轮询、只读视图、折叠头成功后追加进度）；同步中英文 locale、README/DETAIL 与静态安全守卫及 35 个新离线测试；插件 64/64、5 份 JS 语法、typecheck、docs:check 与 OP-008 独占根仓 `npm run check`（2695/2695，524.9s）全部 exit 0；本地唯一交付提交 parent=S，未 push/gate。

## 变更文件

- `dsh-pf-route-config/README.md`
- `dsh-pf-route-config/client.js`
- `dsh-pf-route-config/docs/DETAIL.md`
- `dsh-pf-route-config/index.js`
- `dsh-pf-route-config/locale/en.json`
- `dsh-pf-route-config/locale/zh.json`
- `dsh-pf-route-config/src/progress-service.js`
- `dsh-pf-route-config/test/bundle.test.mjs`
- `dsh-pf-route-config/test/host-progress-endpoint.test.mjs`
- `dsh-pf-route-config/test/progress-service.test.mjs`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C1-host-progress-service.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C2-client-dual-tab-ui.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C3-locale-docs-guards.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/docs-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/full-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/green-post-implementation.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/op008-driver.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/op008-ps-mid.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/op008-ps-post.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/op008-ps-pre.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/plugin-all-tests.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/red-pre-implementation.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/syntax-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/typecheck.log`
- `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-check-return.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-delivery-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-receipt-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-scope-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-task-preflight.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-task-validate.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met | 新增 `src/progress-service.js` 三导出：`inspectProgressConfig`（缺省/绝对/符号链接/非系统祖先链接/目录/uid/组全局可写/CLI basename 校验）、`projectProgressForPanel`（白名单字段、去绝对路径、20/30 上限）、`createProgressService`（严格显式 env、异步 `execFile` `shell:false`、timeout 10s、maxBuffer 2MB、`GIT_OPTIONAL_LOCKS=0`、in-flight 合并、503/504/502 脱敏）。`index.js` 仅加 `GET /progress`（同源 owner+cookie+x-pf-route-ui 鉴权、scope/limit 校验、405+Allow:GET、不碰 ctx.tools）；既有 7 路由与 `src/service.js`/`src/routing.js` 零改动。见 `C1-host-progress-service.md`。 |
| C2 | met | `client.js` 标题「PF 模型路由与进度」/`PF Routing & Progress`，WAI-ARIA `tablist`/两 `tab`（`pf-rc-tab-routing`/`pf-rc-tab-progress`）/`tabpanel`，默认 `activeTab='routing'`；挂载仅 `loadState()`，进度只在首次进入进度 Tab、刷新或切换 scope 时 GET；零定时器/零浏览器存储；折叠头仅成功且 `plan.state==='known'` 且 completed/planned 非 null 时追加进度且在路由摘要后；`PfProgressTabView` 完整渲染 KPI/状态分布/通过率（诚实 unknown/partial，无 0/0 或 0%）/current/next/upcoming/未采纳回执/最近审核单/底栏；路由保存撤销与 Escape 语义保留。见 `C2-client-dual-tab-ui.md`。 |
| C3 | met | en/zh 内置文案与 `locale/{en,zh}.json` meta.title 同步；README/DETAIL 补双 Tab、显式 `PF_PROGRESS_PROJECT_DIR`（缺省 `PROGRESS_DIR_MISSING`）与 `PF_PROGRESS_CLI_ENTRY`（缺省 `PROGRESS_CLI_MISSING`）、只读边界、停用/撤回；`bundle.test.mjs` 保持既有 4 文件全部旧禁令（`child_process`/`src/cli.ts`/存储等）一字不松，新增 progress-service 的 `node --check` 与 execFile-only/禁写盘/禁动态 import/禁 ctx.tools 守卫、client 默认 routing Tab/tablist/双 testid/零轮询守卫。见 `C3-locale-docs-guards.md`。 |
| C4 | met | 先红后绿：未实现时同命令 `node --test progress-service.test.mjs host-progress-endpoint.test.mjs` exit 1（模块缺失/端点 404，`red-pre-implementation.log`），实现后同命令 exit 0、35/35 pass（25+10 个独立 test，`green-post-implementation.log`）；插件 5 份测试 64/64 pass；5 份 JS `node --check` 全 0；`npm run typecheck`、`npm run docs:check` exit 0；OP-008 pre 0 匹配、35 次 mid 全 `FOREIGN_COUNT=0`、post 0，独占 `npm run check` exit 0、2695/2695、`duration_ms 524889.770459`。见 `C4-tests-and-full-check.md` 及日志。 |
| C5 | met | 相对 S=35709be… 的变更严格仅 allowed_paths（10 个插件文件/证据/回执）；`git diff --check S` exit 0；无 symlink/二进制/新增依赖；`task validate`、`task preflight`、`receipt check`、`delivery check --base=S --json`、`check-return --base=S --json` 结果见 `C5-scope-and-delivery.md` 与 `C5-*.log`；十节回执齐全、状态仅 `READY_FOR_REVIEW`、唯一本地提交 parent=S、worktree clean。 |

## 验证证据

- 红→绿（同命令）：红 `EXIT_CODE=1`（`ERR_MODULE_NOT_FOUND` 找不到 `src/progress-service.js`，另 `/progress` 未注册时端点断言 404）；绿 `EXIT_CODE=0`，`tests 35 / pass 35 / fail 0`（`green-post-implementation.log`）。
- 插件全测：`node --test dsh-pf-route-config/test/{bundle,routing,service,progress-service,host-progress-endpoint}.test.mjs` → `tests 64 / pass 64 / fail 0`，exit 0（`plugin-all-tests.log`）；`routing.test.mjs`、`service.test.mjs` 零改动。
- 语法：5 个 JS 文件逐个 `node --check` 全部 `EXIT_CODE=0`（`syntax-check.log`）。
- 根仓库静态：`npm run typecheck` exit 0（`typecheck.log`）；`npm run docs:check`「文档校验通过（启动包 v4.6，工具 0.1.0）」exit 0（`docs-check.log`）。
- OP-008 独占全量：`op008-ps-pre.log` pre `matching=0 FOREIGN_COUNT=0`；`op008-ps-mid.log` 35 次采样每次 `FOREIGN_COUNT=0`（`OWN_COUNT` 5–12，均为本次 check 进程树）；`op008-ps-post.log` post 0；`full-check.log` `tests 2695 / pass 2695 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms=524889.770459`，`EXIT_CODE=0`，`CHECK_PID=79342`。
- 真实 CLI 集成：在临时 git 仓运行公开 `node src/cli.ts progress --json`（经服务 execFile）得到 known 计划、1/1 完成、最近审核与 100% 通过率；临时目录树前后 SHA-256 相等（零写入），输出不含绝对路径。
- 机械自检（均真实 exit 0）：`task validate`、`task preflight`、`receipt check`、`delivery check --base=S --json`（status passed、gitDiffCheck passed）、`check-return --base=S --json`（exit 0；仅 1 条 CR-12 warning：check 内部 git 默认 quotePath 转义导致中文回执名被误报未改，无 error）；`C5-scope-check.log` 记录 `SCOPE_VERIFY_EXIT=0`、`FORBIDDEN_DIFF_LINES_COUNT=0`、`DIFF_CHECK_EXIT=0`、`outsideAllowed=[]`、`forbiddenTouched=[]`、`symlinks=[]`、`binary=[]`。原始日志见 `C5-*.log`。

## 未验证

- 未在真实 DSH `0.3.0-rc.3` 浏览器宿主隔离 profile 中安装并联调：双 Tab 的实际视觉渲染、明暗主题、真实点击与键盘交互未实测（仅静态守卫、语法与 Node 离线测试）。
- 仅在 macOS / Node v24.14.1 / npm 环境实测；Windows/Linux 与其他 Node 版本未验证。
- 独立只读审计、gate、合入 main、push 未由 builder 执行；本回执结论仅 READY_FOR_REVIEW。

## 自决记录

- 决定：进度 CLI 入口的祖先目录 group/world 可写检查只对当前 Host 用户所有的祖先生效，root 属主的系统祖先（本机 `/Applications` 为 root:admin 0775）不因写位拒绝；保留非系统符号链接禁令以及目标目录/文件/当前用户祖先的写位与属主检查。理由：若对 root 属主祖先也按写位拒绝，真实仓库 `src/cli.ts` 无法通过 `inspectProgressConfig`，无法完成要求的真实 CLI 临时仓集成；所有 0777/0666 当前用户夹具均被拒绝并有测试覆盖。影响：安全拒绝域对当前用户目录保持严格；请 lead 复核本解释。
- 决定：`reviewScope`/`reviewLimit` 重复参数也返回 400 `INVALID_QUERY`（设计仅列非法值/越界）；仅收紧参数歧义，不改变合法默认值 all/5。
- 决定：client 以 `progressAutoRef` 保证首次进入进度 Tab 仅自动拉取一次，以 `progressSeqRef` 丢弃过期响应；仍保留设计要求的 `progressData===null && !progressBusy && !progressError` 触发条件。
- 决定：在代码冻结后按 OP-008 独占运行一次 `npm run check`；运行期间只写 evidence 文档与回执，未改任何源码/测试。
- 决定：环境未注入 `PF_SETUP_OID`，按派工绑定以字面量 S（35709be90fa08549eee84c9bb0ff76b7c1eb1732）作为所有机械自检的 `--base`。

## 需要人工复核

- 请 lead 在隔离 profile 联调真实 DSH 0.3.0-rc.3 浏览器宿主：双 Tab 视觉/明暗主题/真实点击与 Escape 键盘行为，以及进度错误态不阻塞路由 Tab。
- 请 lead 确认「root 属主系统祖先写位豁免」的自决是否满足安全意图（若不接受，需另行调整校验与真实 CLI 集成方式）。

## 需要决定

无

## 经验系统交付检查

- 采纳 L-001：未复制第二套进度判定逻辑；Host 仅消费公开 `flow progress --json` 并以真实 CLI 临时仓集成 + 白名单投影契约测试验证，拒绝另写进度推导。
- 采纳 OP-002：未向 CLI stdout/stderr 添加杂讯、不改退出码；Host 严格解析 JSON 并将 stderr 错误脱敏/截断，既有路由 `/state` 路径与 UI 提示不受影响。
- 采纳 OP-008：全量 check 前 pre、运行中 35 次 mid、完成后 post ps 采样并落盘（`FOREIGN_COUNT=0`），独占运行 `npm run check` 真实 exit 0。
- 拒绝 OP-003（未操作 git hooks）、OP-009（无封存临时锁或清单）、OP-012（无运行预算 reserve/begin 闸）。
- 检索记录：operator.state=ok（entries=12，命中 OP-002/OP-008）；project 命中 L-001；kit.state=unavailable（通用库目录不存在，未检索，不称无匹配）。

## 本次发现

无新增经验
