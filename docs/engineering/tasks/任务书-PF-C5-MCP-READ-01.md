---
title: "PF-C5-MCP-READ-01 · C5 首片 · 只读 MCP 列表到详情的快照与历史版本核验"
doc_type: task
status: PREPARED
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L2
review_level: L2
plan_version: 2
last_verified: 2026-12-20
verified_against: d9ea245c5cad604114c5b77deab113b27fcc78a4
authoring:
  seat: Astra
  output_ref: 01a2931d-26ed-70b0-8ad2-215cc2feddf7/PF-C5-MCP-READ-01/v2
  content_sha256: 029c1e6f2240bf87291209b367d50b29fe097ebacd068535f1c2e921c9b2a9bf
---

# PF-C5-MCP-READ-01 · 只读 MCP 列表到详情

**prepared 仅表示定稿待审、待签发，未授权开工。**

## 目标与放行

用同一合成项目的两次真实内容快照，贯通现有 MCP 列表、按索引取详情与过期快照拒绝混用的验证。纠正两份观测 skill 文档的返回字段和刷新指令，新增离线回归。只交这条读链的证据。

lead 已确认本片仅覆盖现有 flow_project_status、flow_document_body 两个只读 MCP 工具与两份观测 skill 的数据链回归。本片不替代 PF-PANEL-01 或完整 C5，不关闭 M3/M4，不减免旧任务的三项前件。现行规则仅允许 MCP + skill，pilot 的 UI 插件及自定义桥与之冲突。真实宿主片继续 BLOCKED，须由负责人就具体架构例外或受支持的原生通道另决。本片不授权真实宿主、UI 插件、自定义桥、Chromium、profile 或安装。

来源 I 为 `/Applications/My_everything/dsh/project-flow` 的 main `d9ea245c5cad604114c5b77deab113b27fcc78a4`，tree `a6c9a9fa63f44af128ff63d7a0f5534bed178f11`。`repo.path` 只定位来源。lead 已确认分片、三源结果与取舍、隔离安排和预算。独占根为 `/private/tmp/pf-c5-mcp-read.WNqBf5`，准备 clone 为 `/private/tmp/pf-c5-mcp-read.WNqBf5/prep/repo`，分支 `layout/pf-c5-mcp-read-01-setup`。准备仓当前仍在 I。

1. lead 审核 v2 后，将本版包书原字节提交为 setup，记录实际提交 S 及包书摘要。S 由提交产生，不在本版预填。禁止在来源仓或准备仓施工。
2. lead 从实际 S 建 builder 与独审隔离副本，核对身份、冻结输入、环境白名单、只读依赖和可撤销写租约，另行签发后方可派发。只允许已审的编排文件差异。无签发、基线漂移、工作区不净、已有同名交付或权限不足时停止。不得以解析成功、来源 I 或默认 HEAD 代替实际 S。
3. 本片不依赖运行态、就绪或通知数据。PF-PANEL-01 的 PF-ATTEMPT-OBS-01、PF-READY-01、PF-DSH-ACK-01 仍须另核版本裁决。本片不验证独验完成数、当前执行者或实际点击。不得使用旧包身份、旧窗口、旧探针或旧截图交付。

## 必读与写集

先读包内 required_reading 指定的冻结版本。重点核对 `plugin/observatory-detail.mjs` 第 327–338、382–437、442–478 行与 card-format 第 31–36 行。只允许下列仓库相对路径。

- `skills/project-flow/observatory/SKILL.md`
- `skills/project-flow/observatory/card-format.md`
- `tests/c5-mcp-read.test.ts`
- `docs/engineering/evidence/PF-C5-MCP-READ-01/**`
- `docs/engineering/tasks/交付-PF-C5-MCP-READ-01.md`
- `docs/engineering/experience/GEN-PF-C5-MCP-READ-01.md`

证据目录只收本片脱敏文本、记录与清单，GEN 文件只在有可泛化新发现时写。写集之外一律禁止。特别保护以下路径。

- `AGENTS.md`
- `.flow.json`
- `gate.json`
- `package.json`
- `package-lock.json`
- `models.json`
- `models.example.json`
- `src/**`
- `plugin/**`
- `dsh-plugin/**`
- `scripts/**`
- `docs/kit/**`
- `docs/engineering/plans/**`
- `docs/engineering/review/**`
- `docs/engineering/evidence/agent-runs.jsonl`
- `docs/engineering/evidence/quota.jsonl`
- `docs/engineering/tasks/PF-C5-MCP-READ-01.task.json`
- `docs/engineering/tasks/任务书-PF-C5-MCP-READ-01.md`
- `tests/mcp-server.test.ts`
- `tests/observatory-detail.test.ts`
- `skills/project-flow/SKILL.md`

## 派单预算

一次离线施工，20 分钟软限，进度可核时最多延长 5 分钟。25 分钟硬停，含自检、回执和清理。独立席另约。仅一个隔离 builder，单次执行，不重试、不换席。仅用本地 Node 24、现有 Git 和已核只读依赖。模型、付费、外网、端口、真实宿主、浏览器（含 Chromium）、profile、插件、安装、生产、共享配置、真实数据预算全为 0。禁止凭据、写工具、通知、自动刷新、心跳、ACK、重连、自定义桥、提权、gate、提交施工仓、合入、推送及发布。不得读旧运行目录、复制插件或使用测试替身冒充 MCP。

lead 将提供私有 HOME、FLOW_HOME、XDG、TMPDIR、npm 缓存和 Git 配置白名单包装器、只读依赖及可撤销写租约。builder 仅在签发指定的私有临时根内生成、清理自建运行文件。租约撤销或隔离失效即停，保留失败证据并报告。

子进程用白名单环境，不继承身份、代理、远端、Git 覆盖、FLOW_PROJECT_STATUS_ROOTS 或 PROJECT_FLOW_CLI / PROJECT_FLOW_OBS_DETAIL 覆盖项。禁系统和全局 Git 配置、交互、hooks、签名、自动维护、外部依赖或仓外跳转。只在自建合成夹具里建本地 Git 历史。用例不得硬编码本机路径或依赖 pilot。临时资源逐次新建，正常和异常出口均关闭 stdio、回收本次子进程和自建临时夹具。先留存脱敏失败证据，清理不得覆盖先前记录。

## 验收与证据

以下均为待执行要求。证据根为 `docs/engineering/evidence/PF-C5-MCP-READ-01/`。

### C1　真实双入口和稳定快照 · positive.md

- 新测试用 Node 内置测试框架。创建两个同根不同项目，各有 .flow.json 和路径相同、内容可区分的合成文档，设置一个显式 batch_id 与一条可定位的合成任务回执，另设可识别的合成 evidence、敏感命名文档与含主动标记的许可文档。夹具作者信息完全虚构。记录提交与文件哈希。夹具写入和只读观察分阶段，观察前后比对 HEAD、状态与文件摘要。
- 通过标准输入输出启动本候选的 `plugin/mcp-server.mjs`。记录初始化、请求 ID、工具名、实参和返回，业务调用白名单只有 `flow_project_status` 与 `flow_document_body`。列表显式给定唯一授权根，取完整小样本，记录 schema、asOf、snapshotId、projectId、批次、索引与证据关联。先取列表再按明确动作取详情，禁止预取。核对列表不带正文标记、同相对路径不串项目。
- 从 documents 与 evidence 按 projectId、docId 对齐，携带实际 revision、locator、snapshot_id、project_id 和有值的 batch。验证正文逐字节相符、来源、retained 与 snapshotStale=false。并以相同输入直接运行 `src/cli.ts project-status --json` 和 `plugin/observatory-detail.mjs get --json` 对照，显式传相同 root 和参数。状态仅排除顶层 asOf 和 worktrees[].observedAt 墙钟差，详情全信封深比较。不得用对照入口替代 MCP。

### C2　旧链接与新正文 · positive.md

A、B 表示实测内容快照。保留 A 的项目、筛选条件与索引三元组。在夹具准备阶段同路径提交新正文，也更新需验历史拒绝的两类文档，得到 B。核对 snapshotId、被改文档的 docId 与 revision 确实变化。测试驱动显式发出以下独立请求并记录顺序。

| 请求 | 请求快照回显 | 响应快照 | 必须查到的事实 |
| --- | --- | --- | --- |
| 变更前按 A 读 | A | A | 当前副本、A 正文、非过期 |
| 变更后按保存的 A 读 | A | B | snapshotStale=true，source.kind=git，来源提交、revision 和正文都属 A |
| 明确重新取列表后按 B 读 | B | B | 非过期，B 正文、当前 revision，未复用 A 的历史结论 |

逐行核对 `retained.snapshotIdRequested`、顶层 `snapshotId`、返回项目与批次。对合法历史命中不得丢弃旧正文或把旧正文标成 B。历史修订和快照过期分别判断。观察记录中的显式新请求不能解释为自动刷新。不得用固定伪 ID 替代真实 A→B 转换。

### C3　拒绝与惰性内容 · negative.md

逐项列输入、预期、实际层次、结果码、正文标记和后续成功查询。当前与历史 evidence 都只给元数据，正文请求返回 `evidence_metadata_only`，合成敏感名均为 `sensitive_path`。另测合法格式的未索引 ID（不带历史定位）、当前 ID 错误 locator、额外 path 参数、无根且无环境授权。分别核 `not_indexed`、`locator_mismatch`、JSON-RPC 参数错误及缺根拒绝，区别进程退出码、RPC error 与工具 isError。不得回传被拒正文、栈或其他项目内容。主动标签和外链只进入许可正文，逐字返回且 `activeContent.renderHint=inert`，不执行或取回外部资源。记录封网机制和实际可观测范围，不以文本标志证明浏览器安全。若产品与判据冲突，保留失败并交 lead，禁止改产品或弱化断言。

### C4　Document impact · mapping.md

- `skills/project-flow/observatory/SKILL.md`
- `skills/project-flow/observatory/card-format.md`

按 OP-006 将 `doc_impact.update` 的两条路径、`mapping.md`、实际差异与回执的变更文件逐项对账，不得漏改或虚报。对两份文档分别列修前原句与行号、修后行号、对应 C1–C3 响应定位。用 A/B 表说明 retained 中实际返回的键，未传时依响应处理，拒绝信封缺字段不补造。返回只恢复原卡与筛选上下文，旧卡标过期，不合并两个快照。过期或失败先说明并停，只有用户显式要求才可重读。清除“遇错自行刷新一次”的歧义。保留惰性显示、缺证显示未知与原因、partial 覆盖范围、冲突各方、独验与交付分列。不得用相同 taskId、最后运行或旧意见推定新版完成。文档使用现有语言和术语，不宣称已通过宿主验收。

### C5　自检与候选交接 · manifest.json

1. 签发后在隔离根记录基线、环境与工具版本。运行 `node --test tests/c5-mcp-read.test.ts`，再运行 `node --test tests/mcp-server.test.ts tests/observatory-detail.test.ts tests/project-status.test.ts tests/project-status-core.test.ts`，记录实际通过、失败、跳过数及关键输出。用 `git diff --check`、相对真实 setup 的差异和未跟踪清单核对写集，新增文件另查。文档映射由人工逐行复核。不能运行时记录原因，不将未跑记通过。
2. 清单逐件列相对路径、字节、SHA-256、actor、时间、输入版本、用例与命令记录，保存失败、负例、清场和未验范围。清单不自哈希，回执指向清单及其摘要。实际提交和回执 blob 由后续保管记录绑定，不循环预填。证据内禁收原环境、配置、凭据、仓库元数据或整包运行目录。
3. 写 `docs/engineering/tasks/交付-PF-C5-MCP-READ-01.md`。前言含 title、doc_type、status、owner、last_verified、verified_against，写实测版本。章节依次为一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。变更文件逐行一个反引号包裹的相对文件，含两处文档和全部实际新增件。逐条给 C1–C5 结论、命令、退出码、证据及局限。自决一事一行，无则写无。只交 READY_FOR_REVIEW 或如实阻断。
4. 以签发记录中的实际 setup OID 执行 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-C5-MCP-READ-01.task.json --receipt=docs/engineering/tasks/交付-PF-C5-MCP-READ-01.md --base="$SETUP_OID" --json`。预先核实变量非空且对应本次基线。终检输出由编排方在包外留存以免自改结果。保留失败，禁止跳检。requireCommit=false，交回实际差异、回执与原件，由 lead 根据实际差异和回执固定候选及回执 blob。独立只读席从该候选另建临时根复跑并自造跨项目、旧版反例。审计与裁决另交。

## Experience

### Search record

lead 在 main 干净工作树执行 node src/cli.ts lesson suggest --role=builder --path=skills/project-flow/observatory/SKILL.md --tag=mcp --tag=文档 --limit=8 --include-kit --json，exit 0。operator ledger 状态 ok，共 7 条，命中 OP-005、OP-006。project 无命中。kit unavailable，因目录 /Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验 不存在而未检索，不能判为无匹配。lead 选入 OP-006，拒绝 OP-005，本次检索无新增。stdout /private/tmp/pf-c5-formal.x51QYc/logs/lesson-suggest-c5-mcp-read.json（1680 B，SHA-256 89694067c6afa723cc4f47f3036cd4c84f4894fb8cd202f94f83abfdc772a01b），stderr /private/tmp/pf-c5-formal.x51QYc/logs/lesson-suggest-c5-mcp-read.stderr（242 B，SHA-256 4be87303942cf1ed8164de855bbddc54ec6c9c68cb3530714d60378122edf2ce）。

### 经验取舍

- 选入 `OP-006`（`operator; tag 文档`）。把文档影响做成任务包的可选可校验声明。任务书固定展示，回执对声明与实际变更文件作交叉核对。缺失声明只提醒，声明了却没改才报错。doc_impact 已声明两份观测 skill。回执和 mapping.md 必须逐项核对声明路径、实际差异和证据，防止漏改或虚报。来源为上述 stdout 中的 `entries[1]`，source 为 operator。
- 不选 `OP-005`。本片不改文档检查器、链接规则或章节检查，只校正两份现有观测说明并增加回归，故不采用。
- 本次检索无新增。施工回执须另据实际列采用、未采用及理由、新增。无新增写“无新增”。新增经验按触发信号、一句话结论、证据、适用范围、失效条件、复核日期逐行写 `- 字段: 值`。泛化建议另写本包 GEN 文件并脱敏，不改台账或 kit。

## 需要决定

lead 待审核本版、固定实际 S 并另行签发。范围内不能完成时停止，按 needs、blocking、question、options、recommendation、consequence 写明问题，needs 取 user、lead 或 astra。无新增决定写“无”。真实宿主片保持 BLOCKED，待负责人另决，不可用本片回执自动解锁。
