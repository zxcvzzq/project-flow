---
title: 交付-PF-OBS-01A2
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, cc-qwen38-flash)
last_verified: 2026-12-04
verified_against: ccb0347
---

# 交付-PF-OBS-01A2 · MCP 只读入口与双入口一致性

## 一句话结果

在 `plugin/mcp-server.mjs` 注册只读 MCP 工具 `flow_project_status`：输入只接受 `root`/`limit`/`cursor`，转调同一 `flow project-status --json`（不在服务端复制任何判断）；新增 6 条测试锁定双入口深相等（墙钟字段除外、`snapshotId`/`nextCursor` 逐字节一致、翻页一致）、只读不变量（摘要/`git status`/index 前后相同）、越界 symlink 与默认 cwd 拒绝、非法参数 JSON-RPC -32602 与 exit 2 错误信封无栈；`npm run check` 691/691 通过，未写被扫描项目、未 push、未跑 gate。

## 变更文件

- `plugin/mcp-server.mjs`
- `tests/mcp-server.test.ts`
- `README.md`
- `plugin/README.md`
- `skills/project-flow/SKILL.md`
- `docs/DESIGN.md`
- `docs/engineering/experience/GEN-PF-OBS-01A2.md`
- `docs/engineering/tasks/交付-PF-OBS-01A2.md`

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| M1 | 通过。tools/list 含 `flow_project_status` 且 `annotations.readOnlyHint=true`、`inputSchema.additionalProperties=false`、properties 仅 cursor/limit/root；调用首个 content 块可 `JSON.parse`，`schema=project-status.v1`，含 asOf/snapshotId/projects/evidence/diagnostics/nextCursor，无 warning 追加块（单块） | 测试 #1（tools/list）+ #2（envelope）；实机 JSON-RPC 往返（验证证据 #4） |
| M2 | 通过。固定双项目夹具（git 仓库 + 任务包/回执/含坏行台账 + 非 git 嵌套项目）上，`limit=1` 时 MCP 与 `flow project-status --json` 的 envelope 深相等（仅墙钟 asOf/observedAt 归一）、`snapshotId` 与 `nextCursor` 逐字节相等；同一 cursor 翻页第二页亦深相等且 nextCursor=null | 测试 #3（deep-equal 断言含 scan/evidence/diagnostics 全体） |
| M3 | 通过。root 非数组/空数组/含空串、limit 非正整数、cursor 非字符串、未知键 → JSON-RPC -32602 且不启动进程；不存在根/坏 cursor → 单块 `{ok:false,error}` 信封 + isError、无栈（同参 CLI 直接 exit 2 对照）；调用前后被扫描项目全树 sha256 摘要、`git status --porcelain -uall`、`.git/index` 哈希全同；越界 symlink 目标项目名与外部路径零出现、diagnostics 含 symlink-skipped；无 root 且清空 FLOW_PROJECT_STATUS_ROOTS 时拒绝而非默认 cwd | 测试 #4/#5/#6/#7 |
| M4 | 通过。`npm run check` exit 0：691 pass（基线 685，新增 6）/0 fail；typecheck 0 错误；`npm run docs:check` 通过；变更文件全在 allowed（见上），未触 forbidden；check-return 以 2554e42（本批 setup）为 base exit 0（验证证据 #5）；未 push、未跑 gate | 验证证据 #5 |

## 验证证据

1. **红→绿对**：`node --test tests/mcp-server.test.ts` 首跑 **exit 1**（`tests 17 / pass 10 / fail 7`：既有 tools/list 名单断言 + 6 条新测试全部命中 `未知工具：flow_project_status`/`"undefined" is not valid JSON`）。实现 `callTool` 的 `flow_project_status` 分支与 TOOLS 注册后，同命令 **exit 0**（`tests 17 / pass 17 / fail 0`）。
2. **双入口对照细节**：测试在同一条用例里分别 spawn MCP server 与直接跑 `node src/cli.ts project-status --root=... --limit=1 --json`（两侧均强制 `FLOW_PROJECT_STATUS_ROOTS=''` 排除环境干扰），逐字段 deepEqual（projects/evidence/diagnostics/nextCursor/scan，墙钟哨兵归一）并断言 `snapshotId`、`nextCursor` 字符串逐字节相等；MCP 侧无第二个 content 块。
3. **只读不变量**：夹具 `git init` 后先取全树摘要（.git 外逐文件 sha256）、`git status --porcelain -uall` 与 `.git/index` sha256，经 MCP 调用后三项重取相等（测试 #6）；越界夹具（内部目录 symlink → 外部含哨兵名项目）结果 projects 仅含内部项目、`symlink-skipped` 诊断可见、输出文本零提及外部路径与哨兵（测试 #7）。
4. **实机往返**（不经测试框架）：`printf '<initialize/tools/list/tools/call>' | env -u FLOW_PROJECT_STATUS_ROOTS node plugin/mcp-server.mjs` → exit 0；`registered: true | count: 19`；`schema: project-status.v1 | ok: true | snapshotId: 7ed3f29e1d021eca | projects: [demo] | keys: true`。
5. **M4 汇总**：基线 `npm run check`（开工前）exit 0、685 pass；交付前复跑 exit 0、`tests 691 / pass 691 / fail 0`，typecheck 随 check 通过；`npm run docs:check` exit 0；`node src/cli.ts check-return --task docs/engineering/tasks/PF-OBS-01A2.task.json --receipt docs/engineering/tasks/交付-PF-OBS-01A2.md --base=2554e42` → exit 0、errors=0（DOC-01 四条 update 路径均在变更文件；warning 仅 CR-12 回执自指，同 A1 先例）。

## 派单预算

- 计划 30 + 延期 15 分钟；实际时长以宿主计量为准（本会话未自报精确分钟数，台账由 `flow runs` 查询）。交付含实现/测试/文档/回执与两次提交，未扩大范围。

## 需要决定

无

## 未验证

- **DSH 真实宿主客户端**：工具清单在宿主会话启动时加载，需新开 DSH 会话/重启才会出现 `mcp__project_flow__flow_project_status`；本次只按协议层（stdio JSON-RPC）验证，未重启宿主实测渲染（同 DSH-INT-01/EXP-MCP-01 口径）。
- **禁读目标哨兵未在 MCP 入口重跑**：`.env`/凭据零打开由 A1 的 CLI 测试锁住（扫描侧代码本批零改动，MCP 转调同一路径）；MCP 侧新增的只读证明是摘要/status/index 不变与 symlink 越界拒绝。
- **系统调用级打开取证**：macOS 无 strace/dtrace 权限，沿用 A1 的构造性白名单 + 间接证明口径；真实只读挂载演练仍未做。
- **跨平台**：仅 macOS arm64 + Node v24.14.1；Linux/Windows 的路径分隔符与 git 行为差异未测。
- **大工作区与并发**：cap 截断（truncated/partial）行为由 A1 测试覆盖，双入口一致性只在固定小夹具上证明；扫描期间并发改动的跨入口表现未抽样。

## 自决记录

- MCP 入口用 `runFlow` spawn 同一 CLI（`project-status --json`）而非 import 投影模块：与既有 18 工具同构、天然满足"不复制判断"红线，且 src/** 不在 allowed_paths —— 影响：多一次进程启动，错误信封/exit 语义与 CLI 完全同构。
- 输入命名 `root`（数组）映射重复 `--root=`；`root` 缺省时不在 MCP 层报错，交给 CLI 判定（FLOW_PROJECT_STATUS_ROOTS 或 exit 2）：保持双入口"同输入同结果"；未知键则在 MCP 层先行拒绝（-32602，不启动进程），收紧只读面。
- `limit` 不设上限、仅正整数：与 CLI `parseCount` 完全一致，扫描成本由 STATUS_SCAN_CAPS 控制，页大小不改变快照内容。
- 双入口深比较采用测试内墙钟哨兵归一（asOf/observedAt）+ snapshotId/nextCursor 逐字节相等：契约允许的墙钟差唯一，内容差会同时破坏归一后深比较与哈希相等（见 GEN-PF-OBS-01A2-2）。
- 未新增 DESIGN 修订表 v0.39 行、未改 AGENTS.md 的"14 只读"（前者属发版步骤、后者不在 allowed_paths）：留给主会话，见需要人工复核。

## 需要人工复核

- `gate` 未运行（属主会话步骤，需 `--yes`）；本批放行的最终验收结论由主会话/lead 判定。
- `AGENTS.md` 仍写"14 read-only + 4 safe-write"（不在本任务 allowed_paths），`docs/DESIGN.md` §1/§18 已改 15；请主会话决定是否随下一批更新 AGENTS.md。
- DESIGN 修订表是否为本批追加 v0.39 行（A1 批次同样未追加，版本号由发版统一定）。
- 自决"root 缺省时由 CLI/env 判定授权根"：若 lead 要求 MCP 层强制显式传 root（禁止 env 兜底），改一行校验即可，测试已就位。

## 经验系统交付检查

- **采纳 L-002（跨入口收敛同一纯函数）**：`flow_project_status` 只转译参数并转调 CLI，`plugin/mcp-server.mjs` 内无任何 project-status 判断/字段解释；同输入下两入口消费同一投影。效果：MCP 侧测试直接复用 CLI 错误信封与游标语义，未出现第二套口径。
- **采纳 L-001（先写多入口一致性测试再实现）**：6 条测试先行全红（"未知工具"），实现后全绿；深比较同时锁住 envelope 全字段与游标字节级一致，符合"正反用例会红"。
- **采纳 LESSON-GEN-003（独立复核，不只信成功输出）**：只读边界与错误路径全部由负向用例证明（-32602、exit 2 信封、无栈断言、摘要/index 不变、symlink 越界、无 root 拒绝）；且红跑暴露过一条"空过假绿"的测试并当场补强（见 GEN-PF-OBS-01A2-1）。
- **新增**：两条通用经验见 `## 本次发现` 与 `docs/engineering/experience/GEN-PF-OBS-01A2.md`（已脱敏，PROPOSED，待 `lesson add`/promote 流程）。

## 本次发现

- 触发信号：为只读入口写"无副作用"测试，用调用前后快照比对，而被测入口可能尚未注册或调用失败
- 一句话结论：不变量断言前必须先断言调用响应存在且产物可解析，否则可选链断言空过、假绿掩盖未验证
- 证据：本批"扫描不写"测试在工具未注册时假绿（红跑仅 6 失败），补 content/schema 前置断言后转红、实现后转绿
- 适用范围：入口注册、错误路径与"无副作用"声明的任意测试（CLI/MCP/HTTP）
- 失效条件：测试框架或协议层强制解析调用结果、缺失响应即判失败时
- 复核日期：2027-03-04
- 触发信号：两个入口宣称消费同一投影，测试要求同输入快照输出深相等，而投影含扫描时刻/观察时间类墙钟字段
- 一句话结论：在测试内把墙钟字段归一为哨兵后再 deepEqual，并用内容哈希与游标字符串的逐字节相等补强，防止归一掩盖真实差异
- 证据：本批一致性测试断言 asOf/observedAt 归一后 envelope 深相等 + snapshotId/nextCursor 逐字节相等，先红后绿
- 适用范围：任何"同输入同信封"的多入口一致性测试（新旧 API 并行、灰度对照）
- 失效条件：契约允许注入固定 asOf 时应注入固定值而非事后归一
- 复核日期：2027-03-04
