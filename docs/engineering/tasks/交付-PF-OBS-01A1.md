---
title: 交付-PF-OBS-01A1
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: eae3c41
---

# 交付-PF-OBS-01A1 · project-status.v1 只读核心

## 一句话结果

新增 `flow project-status --root=<dir> --json`：在显式授权根内做有界只读发现（同名项目隔离、多 worktree 归并、坏配置/坏 JSONL/超限/越界 symlink 全部降级为 diagnostics），把阶段/批次/运行/预算/阻塞/最近回执与裁决经单一纯投影核输出为 `project-status.v1` 事实信封（known/unknown/partial/conflict，未知不当 0），全量 `npm run check` 685/685 通过，未写任何项目文件。

## 变更文件

- `src/core/project-status.ts`（新增，纯投影核）
- `src/commands/project-status.ts`（新增，只读扫描/信封装配）
- `src/cli.ts`（命令分发、USAGE、project-status 处理函数）
- `src/core/agent-runs.ts`（新增导出 parseAgentRunLedgerText，共用台账文本规则）
- `tests/project-status-core.test.ts`（新增，18 例）
- `tests/project-status.test.ts`（新增，18 例 CLI 级）
- `tests/fixtures/project-status/golden.json`（黄金输出，FLOW_REGOLDEN 一次生成）
- `tests/fixtures/project-status/workspace/.flow.json`
- `tests/fixtures/project-status/workspace/docs/engineering/tasks/T-A.task.json`
- `tests/fixtures/project-status/workspace/docs/engineering/tasks/T-B.task.json`
- `tests/fixtures/project-status/workspace/docs/engineering/tasks/T-C.task.json`
- `tests/fixtures/project-status/workspace/docs/engineering/tasks/交付-T-A.md`
- `tests/fixtures/project-status/workspace/docs/engineering/tasks/交付-T-C.md`
- `tests/fixtures/project-status/workspace/docs/engineering/tasks/交付-AUDIT-TA.md`
- `tests/fixtures/project-status/workspace/docs/engineering/evidence/agent-runs.jsonl`
- `README.md`、`docs/DESIGN.md`（§5.20 契约）、`skills/project-flow/SKILL.md`
- `docs/engineering/experience/GEN-PF-OBS-01A1.md`（提案）
- `docs/engineering/tasks/交付-PF-OBS-01A1.md`（本回执）

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| O1 | 通过。`--json` 输出 schemaVersion=1、schema=project-status.v1，含 asOf/snapshotId/projects/evidence/diagnostics/nextCursor（+可选 scan）；非 JSON 有人类摘要；7 组非法参数全部 exit 2、错误信封、无栈 | tests/project-status.test.ts 前 4 例 + 下方命令记录 |
| O2 | 通过。两同名项目不同 projectId；多 worktree 按 git-common-dir（realpath 归一）并为一项目、同 blob 运行只计一次；坏 .flow.json / 坏 JSONL / 超 25 项目 / chmod-000 不可读目录 / 越界 symlink / symlink 配置各自隔离为 diagnostics，其余项目继续出数；`.env`、`.local`、`id_rsa` 哨兵零打开、零提及；运行前后文件摘要、`git status`、`.git/index` sha256 全同 | O2 组 9 例；验证证据 #4/#5 |
| O3 | 通过。显式 `batch_id` 并行批次 known（W1/W2、A/B）；无 batch_id 时 currentBatchIds=unknown（不按编号/mtime 猜）；计划未开工 planned known/delivered known 0；新行 delivered/ok known，旧行缺字段 → unknown（exit 0 不算交付）；缺回执 exit 0 → receiptPresence=missing + delivered unknown；两次 attempt 分列；缺成本/时长/结束时间按事实值（observedMinutes 由 durationMs、startedAt/endedAt 由 at 可解析性）；同一 run/attempt 不重复（dup-dropped 计数）；回执与裁决各自绑定 verified_against（d1…/d2…） | O3 例 + golden 语义断言 6 例 |
| O4 | 通过。黄金夹具输出与提交版 golden.json 字节一致（核心级）；CLI 路径与黄金 facts 深比较（id 归一，环境 git-unavailable 除外）；未知值 value=null 且 reason 可见；完整枚举空集合 known[]；截断/坏行 partial；旧台账缺字段不报错 | golden 2 例 + snapshot 稳定性例 |
| O5 | 见验证证据 #6：`npm run check` exit 0、685 pass、0 fail（基线 649+36）；typecheck 0；本回执变更文件全部在 allowed_paths；check-return 以 587f891（本批 setup）为 base exit 0 errors=0；未触 forbidden、未 push、未跑 gate | #6 命令记录 |

## 验证证据

1. **红→绿对 1（snapshotId 时间耦合）**：`node --test tests/project-status-core.test.ts` 首跑 exit 1：`✖ computeSnapshotId ignores asOf but binds content … actual: '35f52cb92a435bff', expected: '075a230196c78a69'`（观察时刻混进了内容哈希，游标会随时钟过期）。将 asOf/worktree.observedAt 从哈希输入剔除后重跑同命令 exit 0（17 pass / 0 fail）。
2. **红→绿对 2（worktree 分组）**：`node --test tests/project-status.test.ts` 首跑 exit 1：`✖ O2: multi-worktree … AssertionError: one project for the shared common dir, 2 !== 1`（git-common-dir 一为相对路径、一为含 /private 前缀的绝对路径）。分组键改 resolve+realpath 后同命令 exit 0（18 pass / 0 fail）。
3. **本仓库 dogfood**：`node src/cli.ts project-status --root=. --json` exit 0；1 项目 `project-flow`、HEAD 587f891、32 任务包、3 份 AUDITED 裁决 token（FIX1-AUD/FIX3-AUD/RUNS-01-AUDIT 各自绑定 df834e2/de2edb8/d4db6bc）、本 worktree 无台账 → `runs: unknown … never zero`、`blockers partial`、9 份非 ASCII 命名回执 → `receipt-name-ignored`。
4. **只读不变量**：`O2: running project-status leaves the workspace byte-identical and git status unchanged` exit 0 —— 全树 sha256 摘要、`git status --porcelain -uall`、`.git/index` sha256 三项运行前后相等（临时 git 仓库夹具）。
5. **禁读目标零打开**：夹具放置 `.env`/`config.local.json`/`id_rsa`/tasks 目录内 `.env.tasks` 并 chmod 000；`O2: forbidden read targets …` exit 0：输出与 diagnostics 零提及哨兵名、四个文件模式仍为 000（若被打开会先报 EACCES 诊断或改变元数据）。读路径为构造性白名单（仅三类文件名 + 固定台账路径）。
6. **O5 汇总**：`npm run check` → exit 0，`tests 685 / pass 685 / fail 0`；`npm run typecheck` → exit 0；`npm run docs:check` → 通过；`node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01A1.task.json --receipt=docs/engineering/tasks/交付-PF-OBS-01A1.md --base=587f891` → exit 0、errors=0、warnings=1（唯一告警为 CR-12 回执自指，与 PF-ROUTING-02A-FIX3 同型，非阻断）。

## 派单预算

- 计划 30 + 延期 15 分钟；实际时长以台账 durationMs 为准（本会话由宿主计量，未自报精确分钟数，留待 `flow runs` 查询）。预算内完成，未超时。

## 需要决定

无

## 未验证

- **打开次数未按系统调用级取证**：macOS 无 strace/dtrace 权限，"禁读目标打开次数 0" 由白名单构造 + chmod-000 哨兵 + 输出/元数据不变三重间接证明；真实只读挂载下的运行未演练（PF-OBS-01 §四 A1 测试矩阵项，留给主会话或后续批次）。
- **真实多项目工作区端到端**：dogfood 只覆盖本仓库单项目（无台账、无 batch_id、无 worktree 归并）；含真实 agent-runs.jsonl 与真实 git worktree 的多项目工作区未抽样。
- **跨平台**：仅 macOS arm64 + Node 24.14.1；Linux/Windows 的路径分隔符、`/tmp` 链接形态、git 行为差异未测。
- **并发快照**：扫描期间他进程追加台账半行时的 partial 表现论已定义、未实测。
- **双入口一致性只闭合了一半**：core 黄金与 CLI 路径一致性已锁；MCP/UI 第二入口属 A2+，届时须直接复用 `src/core/project-status.ts`（L-001 的完整闭环不在本批）。

## 自决记录

- 裁决 token 采用启发式扫描（行首 ACCEPTED/CHANGES_REQUESTED/BLOCKED 优先，其次行内 结论 token，跳过代码围栏）：任务包/回执无结构化裁决字段，evidence locator 带 `file:line` 供人工复核 —— 影响：latestDecisions 口径需在 A2 冻结前由 lead 认可。
- 回执/任务包文件名含非 ASCII id 时按 `receipt-name-ignored` 跳过而非报错：保持"taskId 仅限文件名安全字符"的既有条约一致。
- `snapshotId` 剔除墙钟字段（asOf、observedAt）：换取游标/缓存的时间无关性。
- git 探测固定 `--no-optional-locks` + `GIT_OPTIONAL_LOCKS=0` + 5s 超时：防索引写入与挂起。
- 项目发现注册到 `.flow.json` 所在目录即停止下钻（项目拥有子树）：避免嵌套目录重复计数；根自身是项目时整体注册。
- 预算 actual 用"台账时长求和"并明确标注非墙钟；cost/tokens 无来源即 unknown，不折算 0。

## 需要人工复核

- `gate` 未运行（属主会话步骤，需 `--yes`）；本批是否放行的最终验收结论由主会话/lead 判定。
- 裁决 token 启发式作为 v1 口径是否接受（见自决记录第 1 条）。
- 黄金夹具的 FLOW_REGOLDEN 再生成通道只应在契约变更时使用，请复核 golden.json 与实现同批提交。

## 经验系统交付检查

- **采纳 L-002（跨入口收敛同一纯函数）**：全部判据落 `src/core/project-status.ts`（无 fs/时钟/进程），命令层只做有界 IO；台账规则复用新导出的 `parseAgentRunLedgerText`，回执段落复用 `extractReviewSections`——未复制第二套判断。效果：核心 18 例可脱离 CLI 直接喂夹具文本断言。
- **采纳 L-001（同一输入跑多入口的一致性测试）**：同一黄金夹具经 core 直调与 CLI 全链路双路径深比较（O4 两组测试），MCP 入口留待 A2 复用同一投影再补全闭环。
- **采纳 LESSON-GEN-003（独立复核，不只信成功输出）**：只读/未知-0 断言全部由负向用例证明（坏配置、坏 JSONL、cap、symlink、000 哨兵、文件摘要与 git index 前后比对），而非仅看 exit 0。
- **新增**：两条通用经验见 `## 本次发现` 与 `docs/engineering/experience/GEN-PF-OBS-01A1.md`（已脱敏，PROPOSED，待 `lesson add`/promote 流程）。

## 本次发现

- 触发信号：只读投影 API 同时输出扫描时刻与内容快照 id，并用该 id 绑定分页游标或缓存失效
- 一句话结论：内容哈希必须显式剔除墙钟派生字段（扫描时刻、观察时间），否则同输入每次得到新 id，游标绑定与缓存失效整体失效；该不变量要写成红绿测试锁定
- 证据：本批测试"computeSnapshotId ignores asOf"先红（asOf 不同 snapshotId 即不同）后绿（剔除时间字段后同内容同 id、异内容异 id）
- 适用范围：任何承诺"同输入字节一致 + 游标/缓存绑定快照"的只读观测接口（CLI/MCP/HTTP）
- 失效条件：契约改为"每次调用即新快照"、不做跨调用绑定时无需剔除
- 复核日期：2027-03-04
- 触发信号：用 VCS 元数据路径（如 git --git-common-dir 输出）作为多副本/多工作树的身份分组键
- 一句话结论：该输出可能随位置呈相对/绝对两种形态，且临时目录常带符号链接前缀（macOS /var、/tmp 类），分组键必须先 resolve+realpath 归一；归一只读路径元数据，不违反文件只读边界
- 证据：本批 worktree 分组测试先红（同仓库两树被拆成 2 个项目）后绿（归一后并为一项目且各树保留各自 HEAD）
- 适用范围：按仓库/命名空间聚合多副本的只读扫描器、索引器
- 失效条件：改用稳定身份 id（远端 URL、仓库 uuid 等不依赖本机路径的键）时
- 复核日期：2027-03-04
