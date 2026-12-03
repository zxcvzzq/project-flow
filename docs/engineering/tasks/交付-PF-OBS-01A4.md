---
title: 交付-PF-OBS-01A4
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, cc-qwen38-flash)
last_verified: 2026-12-04
verified_against: 1ca70a86ae68a3169124cb11a97884b182481616
---

# 交付-PF-OBS-01A4 · 真实 GenUI 卡片及独立详情

## 一句话结果

在启动 setup `a6046f3` 上交付懒加载独立详情适配器 `plugin/observatory-detail.mjs`
（`observatory-detail.v1`：只按已索引 (docId, revision, locator) 三元组取安全正文，准入类型/
敏感名/evidence 元数据化/目录逃逸全部结构化拒绝，旧 revision 有界 git 定位或明确报错，信封无墙钟、
双入口深相等）+ MCP 第 16 只读工具 `flow_document_body`（启动零加载、调用才 spawn、坏适配器局部
降级）+ `skills/project-flow/observatory/` 卡片→详情→保留键规程；真实仓库实录（宿主默认 stdio
入口、snapshotId、保留键回显、旧版定位成功、负例矩阵）与非 ASCII 脏文件复验齐备；定向 10+6 先红
后绿、npm run check 722/722、docs:check 通过；**宿主 GUI 实机验收（启用/断开/禁用、冷启动、点卡
片→独立页→返回、截图）按 M4 条款记录 BLOCKED**（缺被授权宿主窗口；冻结宿主无第三方独立详情扩展
入口），未以静态 HTML/模拟宿主冒充，未 push、未跑 gate。

## 变更文件

- `plugin/observatory-detail.mjs`
- `plugin/mcp-server.mjs`
- `tests/observatory-detail.test.ts`
- `tests/mcp-server.test.ts`
- `skills/project-flow/SKILL.md`
- `skills/project-flow/observatory/SKILL.md`
- `skills/project-flow/observatory/card-format.md`
- `docs/DESIGN.md`
- `README.md`
- `docs/engineering/tasks/交付-PF-OBS-01A4.md`
- `docs/engineering/evidence/PF-OBS-01A4/M1.md`
- `docs/engineering/evidence/PF-OBS-01A4/M2.md`
- `docs/engineering/evidence/PF-OBS-01A4/M3.md`
- `docs/engineering/evidence/PF-OBS-01A4/M4.md`
- `docs/engineering/evidence/PF-OBS-01A4/M5.md`
- `docs/engineering/evidence/PF-OBS-01A4/live-mcp.mjs`
- `docs/engineering/evidence/PF-OBS-01A4/a4v-field-diff.mjs`
- `docs/engineering/evidence/PF-OBS-01A4/host-inventory.mjs`
- `docs/engineering/evidence/PF-OBS-01A4/raw/red-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/green-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/red-mcp-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/green-mcp-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/green-check-full.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/docs-check.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/host-version.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/host-inventory.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/host-extension-points.md`
- `docs/engineering/evidence/PF-OBS-01A4/raw/mcp-live-transcript.json`
- `docs/engineering/evidence/PF-OBS-01A4/raw/mcp-live-oldrev.json`
- `docs/engineering/evidence/PF-OBS-01A4/raw/e2e-untracked-cjk.json`
- `docs/engineering/evidence/PF-OBS-01A4/raw/a4v-field-diff.txt`
- `docs/engineering/evidence/PF-OBS-01A4/raw/check-return-final.txt`
- `docs/engineering/experience/GEN-PF-OBS-01A4.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | setup `a6046f3` + D1 `1ca70a8`；宿主 DSH NEXT 2.0.24-next（只读检查） | 宿主版本、工具请求响应、授权项目、截图；A4V↔A3 对照；非 ASCII 复验 | 版本/请求响应/授权项目/对照/复验=完成；截图=BLOCKED（缺授权宿主窗口，红线禁止凭据/云端/端口） | `live-mcp.mjs pre` exit 0；`a4v-field-diff.mjs` exit 0；`live-mcp.mjs cjk` exit 0 | `M1.md` + `raw/host-version.txt` `raw/mcp-live-transcript.json` `raw/a4v-field-diff.txt` `raw/e2e-untracked-cjk.json` |
| M2 | 同上 + 真实 git 历史 | 懒加载独立详情；保留项目/批次/筛选+snapshotId；只按索引三元组取正文；旧 revision 定位或明确报错 | 懒加载 marker 断言通过；`retained`/`snapshotStale` 契约断言+实录通过；三元组门双入口深相等；旧版经 `source={kind:git,commit:6c27189b…}` 定位、ghost 版 `revision_unlocatable`；宿主点击路径未实机（并入 M4） | `--test tests/observatory-detail.test.ts` exit 0；`--test-name-pattern='flow_document_body'` exit 0；`live-mcp.mjs oldrev` exit 0 | `M2.md` + `raw/mcp-live-oldrev.json` `raw/green-*.txt` |
| M3 | 同上 | MCP 不可用/坏文档/超范围 ID/主动内容局部化；准入类型；敏感仅元数据；目录逃逸不可读 | 矩阵全项机器断言 + 真实负例（`not_indexed`/`evidence_metadata_only`/`-32602`/`adapter_unavailable`）；activeContent 只标不抓；symlink 逃逸 0 泄露 | 同上两条测试命令 exit 0；`live-mcp.mjs pre` exit 0 | `M3.md` + `raw/mcp-live-transcript.json` |
| M4 | DSH NEXT 2.0.24-next asar 清单（只读） | 独立宿主启用/断开/禁用+冷启动+返回筛选+截图/录屏 | **BLOCKED**：①无授权隔离宿主窗口（登录=真实凭据、启动=厂商云端流量、8787/8812 禁触、活动配置不可改）②冻结宿主无第三方独立详情扩展入口（kind 注册限 DSH 实验包；页面需 bundle 安装=越冻结）。判据自带"缺宿主或真正详情入口记 BLOCKED"条款生效 | `host-inventory.mjs` exit 0（未启动宿主） | `M4.md` + `raw/host-inventory.txt` `raw/host-extension-points.md` |
| M5 | 全量 | 定向+`npm run check`+`docs:check` 通过；固定 SHA/原始输出/失败成功日志/契约 blob/白名单差异齐备 | 定向 16 先红后绿；722/722；docs:check 0；D1/D2 SHA 固定；白名单差异 ⊆ allowed_paths（AGENTS.md/plugin/README.md 计数同步在白名单外，列入需要人工复核） | `npm run check` exit 0；`npm run docs:check` exit 0；check-return 见证据 | `M5.md` + `raw/green-check-full.txt` `raw/check-return-final.txt` |

## 验证证据

### 先红（实现前）

`node --test tests/observatory-detail.test.ts`（`plugin/observatory-detail.mjs` 尚不存在）→ **exit 1**：

```
ℹ tests 10  ℹ pass 1  ℹ fail 9
Error: Cannot find module '/Applications/My_everything/dsh/project-flow-obs-a4/plugin/observatory-detail.mjs'
```

（全文 `docs/engineering/evidence/PF-OBS-01A4/raw/red-focused.txt`）

`node --test --test-name-pattern='flow_document_body' tests/mcp-server.test.ts`（工具未注册）→
**exit 1**：`ℹ tests 6  ℹ pass 1  ℹ fail 5`（全文 `raw/red-mcp-focused.txt`）。

### 后绿（同一命令）

`node --test tests/observatory-detail.test.ts` → **exit 0**：`ℹ tests 10  ℹ pass 10  ℹ fail 0`
（`raw/green-focused.txt`）。

`node --test --test-name-pattern='flow_document_body' tests/mcp-server.test.ts` → **exit 0**：
`ℹ tests 6  ℹ pass 6  ℹ fail 0`（`raw/green-mcp-focused.txt`）。

### 全量与文档

- `npm run check` → **exit 0**：`ℹ tests 722  ℹ pass 722  ℹ fail 0`（`raw/green-check-full.txt`；
  本批净增 16 用例，706→722）。
- `npm run docs:check` → **exit 0**：`文档校验通过（启动包 v4.6，工具 0.1.0）`（`raw/docs-check.txt`）。
- check-return：见「## 未验证」上方的最终运行记录 `raw/check-return-final.txt`。

### 真实宿主入口实录（节选，全文 raw/）

- `live-mcp.mjs pre` → **exit 0**：tools/list 20 工具；`flow_project_status` 返回
  `schema=project-status.v1 snapshotId=84a41873d3a281fd`；`flow_document_body`（带保留键）返回
  `retained={projectId:prj-849fc24bf7,batch:PF-OBS-01A4,snapshotIdRequested:84a41873d3a281fd}`、
  `snapshotStale=false`、body 155,036 bytes；负例 id6=`not_indexed`、id7=`evidence_metadata_only`、
  id8=`-32602`（`../../etc/passwd` 被输入门拒绝）。
- `live-mcp.mjs oldrev` → **exit 0**：setup 提交版 DESIGN.md 的 (docId, revision, locator) 三元组
  定位成功，`source={kind:"git",commit:"6c27189b23ea9cc4979287a6f0a4af571376f92a"}` 且正文
  sha256==请求 revision。
- `live-mcp.mjs cjk` → **exit 0**：未跟踪非 ASCII 回执 `docs/engineering/tasks/交付-PF-OBS-01A4.md`
  投影 `freshness=unknown`（reason 含 uncommitted）、relPath 完整（A3-FIX 场景在本代索引复验）。

## 未验证

1. 宿主 GUI 全链路：启用/断开/禁用周期、聊天冷启动实机、点卡片→独立页→返回筛选、截图/录屏与
   响应对照（M4 BLOCKED；本批仅机器等价物 + 只读宿主清单）。
2. 真实宿主内 `propose_action`/typert 类 GenUI 卡形态（需宿主侧 bundle/kind 授权，冻结外）。
3. 大仓库宿主内 120s MCP 超时边界（实测单仓扫描 ~33s，未覆盖 10× 规模）。
4. 跨浏览器/跨平台呈现、像素级回归（A4V 审计同样列为未验证，归后续宿主窗口批）。
5. `plugin/README.md` 与 `AGENTS.md` 的工具计数同步（白名单外，见「需要人工复核」）。

## 自决记录

- 独立详情以"懒加载只读 MCP 入口 + skill 规程"落地，而非宿主页面：lead 冻结限定 GenUI 扩展点为
  现有 dsh-ui 渲染 + PF MCP 只读接口，宿主页需 bundle 安装属越界；影响=宿主像素验收转 M4
  BLOCKED，契约验收不缩水。
- 详情适配器做成独立脚本而非 CLI 子命令：`src/cli.ts` 不在 allowed_paths，且懒隔离（坏适配器不
  拖垮 MCP 会话）正需要进程边界；影响=宿主按文件路径调用，测试用 marker 证明零预加载。
- 详情信封不带墙钟字段（无 asOf）：为满足双入口逐字节深相等与缓存失效判断（snapshotStale 显式
  承担时效）；影响=客户端时效判断依赖 snapshotId 对照，DESIGN §5.20.2 已写明。
- 旧 revision 定位采用"公式一致性复验 + 有界 git 探针（≤25）"：不改 core、不复制新鲜度判断，
  docId=sha256(relPath#revision) 是冻结恒等式而非判断；影响=超窗口的旧版返回明确
  `revision_unlocatable` 而非静默失败。
- 授权根沿用 `flow_project_status` 语义（--root/FLOW_PROJECT_STATUS_ROOTS，绝不默认 cwd）：
  两入口同规则，避免第二套授权面；影响=详情入口永远不可能比卡片入口更宽。

## 需要人工复核

- M4 BLOCKED 的解除路径需要 lead 决定（见「需要决定」）：本批的宿主侧结论基于 2.0.24-next 的
  只读清单，若宿主团队认为现有 dsh-ui 已含可用的独立详情入口，需要指出具体扩展点名。
- `AGENTS.md`（"15 read-only + 4 safe-write"）与 `plugin/README.md`（"15 只读 + 4 安全写"标题、
  只读表）在本批后为 16+4：两文件不在本包 allowed_paths，请注册文件当值写者（OBS-B1/A4 轮换，
  56 号计划 §共享文件单写者）同步；README.md/DESIGN.md 本批已同步。
- D1/D2 提交拆分与 verified_against 簿记：回执 verified_against 指向 D1 实现提交（测试与代码所在），
  证据目录含 D2 追加；lead 复验请按 M5 的两个 SHA 对照。

## 需要决定

- needs: lead
- blocking: true
- question: 何时提供被授权的宿主 GUI 测试窗口（人工或经批准的可离线、无凭据隔离实例），以完成 M4 的启用/断开/禁用、聊天冷启动、卡片→独立详情→返回筛选与截图/录屏验收？
- options: ①lead 排期人工页测窗口并按 56 号计划在新 SHA 重跑双入口烟测；②批准宿主侧 bundle 安装（独立授权单）以获得真正独立详情页；③接受"会话内懒加载详情 + 契约化保留键"为 v1 形态，像素验收并入后续宿主批。
- recommendation: ③ 先行冻结本批机器验收结论，另开 ①的小窗口补截图/录屏；不选 ②（越当前冻结）。
- consequence: 选 ①/③ 前 A4 的宿主呈现面保持 BLOCKED，不得写入"宿主 UI 已验收"；选 ② 需新授权单与宿主回归预算。

- needs: lead
- blocking: false
- question: `AGENTS.md` 与 `plugin/README.md` 的 MCP 工具计数（15→16）由哪个包在何 SHA 同步？
- options: ①本包合并后由下一任注册写者（OBS-B1）顺带同步；②立即授予本树一次白名单外单行修订。
- recommendation: ①（避免共享文件换手违规；差异已登记 M5/需要人工复核）。
- consequence: 同步前两文档计数短暂滞后，不影响行为与测试。

## 派单预算

- 计划：45 有效分钟 + 15 延期（source=package，confidence=medium，primary cc-qwen38-flash，
  agent/model/effort=claude/qwen3.8-flash/high，calls=1，requireCommit=true，checkReturn=true，
  delivery.base=HEAD→启动时解析为 setup 完整 SHA `a6046f32919ade47470b3aa651fc25ec46d0666c`）。
- 实际：本会话为单执行器一次 attempt；主要耗时在宿主能力调查（asar 清单/插件文档判读）与
  懒加载/双入口测试面；未命中配额信号，未替补。总耗时超出 60 分钟名义预算（宿主红线约束的
  取证成本高于预估），如实记录供 lead 校准后续宿主包估算。
- Fallback identities（codebuddy-hy4、grok-build-fast）：未启用。

## 经验系统交付检查

- 采纳 L-001（hit: project；测试，"对两条入口使用同一输入检验判定一致"）：本批把它落为三处 —
  ①`observatory-detail` D1 断言详情信封 revision/locator 与卡片信封 evidence 同字段；②MCP 测试
  "same index, deep-equal body envelope across both entries"（MCP 块 vs 直接适配器调用深相等）；
  ③真实仓库 `live-mcp.mjs pre/oldrev` 用同一宿主入口实录三元组。采纳结果：无需修改判断逻辑即
  通过，双入口一致成立；无因采纳产生的额外返工。
- 排除 OP-003（任务包已记"本单无 Git hook 安装"）：同意排除，本批未触碰 hooks。
- 新增：2 条（见「本次发现」，均为六字段 `- field: value` 行式）；已用临时 `FLOW_HOME`
  实跑 `lesson add --from=本回执` 验证捕获成功（临时库落 1 条 OP-001 后销毁，真实操作者台账
  未动）。注意：`lesson add` 对整节按字段取首个非空值（一次运行捕获 1 条），
  第二条（宿主窗口分线经验）需 lead 再跑时临时只留该条、或按台账规范手录；
  其中管道 flush 一条为通用候选，已脱敏写入 `docs/engineering/experience/GEN-PF-OBS-01A4.md`
  （提案，未动 `docs/kit`，是否 promote 由启动包 owner 决定；宿主窗口一条偏项目/流程绑定，
  建议留操作者台账即可）。

## 本次发现

- 触发信号：子命令用 `process.stdout.write(...)` 后紧接 `process.exit()`，直接重定向到文件正常、被父进程以管道捕获时输出整段丢失且退出码仍为 0。
- 一句话结论：在需要"输出完成即退出"的 CLI 协议面（JSON-RPC stdio 子进程等）一律同步写 fd（`writeSync(1, ...)`）或设 `process.exitCode` 后自然退出，绝不在管道场景先 write 再 `process.exit()`。
- 证据：本批 `flow_document_body` 经 MCP 服务器捕获时返回 `adapter_output_invalid`（exit 0、stdout 空），同参数直接运行正常；改 `writeSync` 后定向 16 用例与真实实录（raw/mcp-live-transcript.json）全绿。
- 适用范围：Node/其他运行时的短生命周期子进程在管道/TMP 非文件 stdout 上同步退出；文件重定向常掩盖此竞态，不能作为验证面。
- 失效条件：宿主运行时保证退出前 flush 同步 stdio（行为契约变化）或改用带显式 flush 的封装层时。
- 复核日期：2027-03-04

- 触发信号：判据含"实机截图/冷启动/启用禁用"，但包内红线同时禁止真实凭据、厂商云端与被禁端口，且宿主扩展点清单显示所需入口需宿主侧注册改动。
- 一句话结论：宿主 UI 验收批在派单前先做只读宿主能力盘点（版本、扩展点、凭据/网络边界），把"契约面机器验收"与"呈现面人工窗口"拆成两条判据线，缺窗口即按判据记 BLOCKED 并附解除条件，绝不用静态页/模拟宿主顶替。
- 证据：本批 `raw/host-inventory.txt` `raw/host-extension-points.md` 支撑 M4 BLOCKED 结论；M1–M3 的契约面全部机器可验（722/722），两线未互相污染。
- 适用范围：任何"插件/宿主集成 + 红线环境"的界面验收任务（桌壳、IDE 插件、登录态应用）；无宿主访问限制的纯 CLI 批不适用。
- 失效条件：宿主提供经批准的离线/无凭据测试模式或专用页测窗口后，呈现面可并入机器验收，本经验降级为排程提示。
- 复核日期：2027-03-04
