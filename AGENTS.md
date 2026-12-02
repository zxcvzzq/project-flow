# AGENTS.md — project-flow 协作规则

本仓库是 project-flow 命令行工具本身。进入本仓库工作时，按下面规则执行。

## 先看状态

```bash
node src/cli.ts auto status --json
```

它按启动包顺序列出：config → task → brief → receipt → check-return → gate → evidence → handoff，并给出下一步。

- 有任务包时默认取 `docs/engineering/tasks/` 下最新的 `*.task.json`；也可 `--task=<文件>` 指定。
- 需要对照实际 diff 时加 `--base=HEAD`（或目标分支）。

## 自动推进的边界

```bash
node src/cli.ts auto next --json
node src/cli.ts auto run --json
```

- **自动**：生成任务书、跑 check-return、生成交接事实。
- **需要确认**：`gate` 会执行 `gate.json` 里的命令，必须加 `--yes`。
- **不自动**：改代码、写交付记录、归证据、commit、push、动生产、改任务包。
- `auto` 不编造回执/证据；缺回执或证据时它会停下并说明。

## 审计

```bash
node src/cli.ts audit init --dir=<项目> --scope=<范围>
node src/cli.ts audit brief --dimension=G --out=docs/engineering/audit/审计任务书-G.md
node src/cli.ts audit check --strict
node src/cli.ts audit score
```

审计判断与取证由模型/人完成；`audit` 只固定 187 条分母、证据格式与评分，不编造分数。

## 交付流程

1. 任务包用顶层扁平模型；`criteria` 非空，每条有 `id`。可选 `doc_impact`（`update` 仓库相对路径数组 / `note` 说明，至少一个；空/类型错/绝对路径/`..` 段 → 解析退出 2）：声明这次要同步的文档，没有就写 `note` 说明不更新的理由。
2. `auto next` 生成任务书（含角色卡与经验 top-3；固定渲染 `## 文档影响`：update 逐条列、note 显示；未声明写“未声明”并在 stderr 提醒，不改退出码）。
3. 施工：只改 `allowed_paths`，不碰 `forbidden_paths`。
4. 写 `交付-<任务ID>.md`，至少包含：
   - 一句话结果
   - 变更文件
   - 逐条判据结论
   - 验证证据（命令 + 退出码 + 关键输出）
   - 未验证
   - `## 自决记录`（子会话中途的自主判断）与 `## 需要人工复核`（需要人拍板的点）：自由文本，没有内容写“无/无新增”；缺节或空节时 `check-return` 只给 stderr warning，旧回执仍可用
   - 本次发现（没有写“无”；有新增按六字段 `- 字段：值` 写，否则 `lesson add` 收录失败）
5. `auto next` 跑 `check-return`；CR-12 有实际 diff 时加 `--base`。`doc_impact.update` 的每个路径必须出现在回执 `## 变更文件`（DOC-01，posix 归一化精确比较，缺失逐条 error、退出 1）；确实不更新就改任务包，不要漏报。
6. 回执通过后跑 `gate`（人工确认）；失败先修，不跳过。
7. 证据用 `evidence add` 归位；不猜主题。
8. 交接用 `handoff`；Markdown 汇总「交付记录自决与待复核」（只展开至少一节有内容的记录，旧记录只在节尾汇总条数）；判断与下一步留给人。

## 批次基线与收口

1. **派单前先提交 baseline**：`scaffold`/`brief` 生成的 `.flow.json`、`docs/engineering/`、任务包与任务书，先提交成一个 setup 提交；`check-return` 用该提交作 `--base`。不要在 setup 未提交时用 `--base=HEAD`——那会把编排产物算成 builder 的“实际改动”，而 `.flow.json` 在 forbidden 时会出现 CR-12/CR-04 死锁。首次接入新项目尤其如此。
2. **收口顺序**：代码 + 经验台账 + 审查记录全部提交 → 在最终 HEAD 上生成复核包（写到被忽略目录或仓库外）→ 需要时才 push。复核包是快照，HEAD 一动就重生成；提交复核包会让 `as_of` 立即过期。
3. **批次验收**：一个批次一份验收记录（结论 + 复核包路径 + 例外/未验证），不强制每任务一份；高风险或有争议的任务再单独写。
4. **自决记录**：一条决策一行（决策 / 理由 / 影响），细节放验证证据，不要把整段排查过程塞进去。

## 变更批次复核包

```bash
node src/cli.ts review --tasks=<ID[,ID]> [--dir=<项目目录>] [--out=<文件>] [--force] [--json]
```

- 读 `<dir>/docs/engineering/tasks/<ID>.task.json` 与 `交付-<ID>.md`，聚合成人读的复核包：批次信息（`as_of` = git HEAD 或 `unknown`）、逐任务「一句话结果 / 自决记录 / 需要人工复核 / 未验证」、最近闸门事实（`ok/head/ranAt` + 对当前 HEAD 的 `current|stale|unknown`），最后只留 `## 建议下一步（待人工判断）` 标题。
- **不编造判断**：复核包不写“通过/不通过”、不给下一步建议、不写当前时间；同输入逐字一致。是否接受任务、下一步做什么仍由人决定。
- 缺任务包或回执、ID 非法（只允许字母/数字/下划线/短横线）→ 退出 2 并点名；默认只写 stdout，`--out` 才写文件（覆盖需 `--force`）；`--json` 契约见 `flow help`。
- gate 事实的“过期/无法判断”不能当成当前通过；先重跑 gate 再看复核包。
- v1 只在终端跑（不新增 MCP 工具）；推送默认护栏已实现（`flow guard` / `flow push`）；文档系统 v1（`flow doc init/check`，元数据/链接，不查章节）与 `doc_impact` 任务包闭环（brief `## 文档影响` + check-return DOC-01）已实现；**阶段/phase 状态机、autonomy 仍未实现**，不要声称已有；`doc_impact` 不检查文档章节内容，也未接入 `handoff`/`auto`。

## 推送护栏

```bash
node src/cli.ts guard status [--json]     # installed / outdated / missing / not-git
node src/cli.ts guard install [--force]   # 装/覆盖 pre-push；已有不同 hook 需 --force（先备份）
node src/cli.ts push --review=.scratch/复核包.md [--dry-run] -- origin main
node src/cli.ts push --now --reason="理由" [--dry-run] -- origin main
```

- **默认走 `flow push`，不直接 `git push`、不自动 push**。`flow push` 顺序校验：非 git→2；工作区脏→1；gate 报告缺失/未通过/不适用当前 HEAD 与工作区→1；`--review` 与 `--now` 同给→2；两者都无→1；`--now` 空理由→2；复核包 `as_of` 不匹配 HEAD→1。先重跑 `gate`，再看复核包。
- **复核包写到 `.scratch/` 等被 `.gitignore` 忽略的路径**：提交复核包会让 HEAD 前进，`as_of` 立即过期。`as_of` 必须是当前 HEAD 的完整 SHA 或前缀。
- **`--now --reason` 留痕**：只有确实跳过复核时才用，理由原样进 `runs.jsonl` 的 argv，`flow log --command=push` 可查。`--now` 不能替代 gate。
- **令牌与 hook**：真实推送前写 `<git-dir>/flow-push-token`（0600、`<HEAD> <epoch>`、TTL 300s），成败都清理；`guard install` 把 POSIX sh hook 写到 git 实际读取的 hooks 目录（worktree 用 common hooks）。本仓库默认**不自动安装** hook，需要时由人显式执行。
- **默认护栏不是硬保证**：`--no-verify`、未安装 hook、`core.hooksPath`、其他工作树都能绕开；硬保证来自远端保护或人工审批。`guard status` 报 missing/outdated 不阻断任何命令，只是事实。
- 只用临时目录里的本地 bare 仓库测试推送；不向任何真实远端 push、不改远端保护。

## 角色

- **主会话 = reviewer / orchestrator**：拆任务、写任务包、派给子会话、复核回执与证据、跑 gate、做审计、向用户汇报；**不直接改实现代码**。角色在会话内固定，不因单次请求切换成 builder。
- **实现必须由子会话完成**（builder/auditor/ops）；主会话不替子会话写回执结论、不补造证据。
- 主会话即使被要求“你改一下”，也应改为派单；没有子会话能力时停下说明，请用户决定。
- 任务拆分、派发对象、验收/审计结论要汇报给用户，不能只留在子会话里。

## 多模型团队派单

- **任务包 `role` 决定执行位**：`builder` / `ops` 可写；`auditor` / `reviewer` 只读。主会话不靠口头约定记角色，`dispatch` / `run` 会把它写进 prompt 和台账。
- **先出 prompt，再决定是否真跑**：`flow dispatch --task=...` 只生成可粘贴的派单 prompt；确定要让执行器自己跑时再用 `flow run --task=...`。`run` 的 `--profile` 可省略，按 `models.json` 的 `roles[role]` 或同名 profile 解析。
- **审核位独立**：`auditor` / `reviewer` 必须用只读执行器（如 codex `-s read-only`），由 `dispatch` 加载 `skills/project-flow-auditor/SKILL.md`（不是执行者规程），不得修改仓库；回执仍写 `docs/engineering/tasks/交付-<任务ID>.md`，正文按审计格式写，结论落在 `ACCEPTED` / `CHANGES_REQUESTED` / `BLOCKED`。只读位可让执行器加 `-o {receipt}`，把“最后一条消息”落成回执（模型不碰仓库）；因此审核 prompt 要求完整回执作为最后消息，不能只回摘要。实施者不能改审核结论；主会话只裁决。
- **派单台账是证据**：每次真实尝试写 `docs/engineering/evidence/agent-runs.jsonl`（runId/taskId/role/reviewer/profile/model/executor/attempt/exitCode/failure/receiptPath）。审核角色据它判断“谁执行、谁审核、是否同一模型”；不要靠回忆。日常用 `flow runs --task=<ID> --role=<角色> --json` 只读查询（台账缺失按空结果 exit 0、坏行计入 `invalid` 并提示），不要手工翻 JSONL，也不要伪造台账行。
- **失败处理**：额度信号（429/限额等）才换下一个候选；登录/密钥问题立即停，先修登录；其它失败直接停。`run` 不主动探测额度，也不自动切回。
- **权限边界**：执行器权限由 `models.json` 的命令决定，`run` 不额外提权、不自动 commit/push/gate。copilot 需先登录（`/login` 或 `GH_TOKEN`），未登录会按 auth 失败停下；不要把未登录的 copilot 当可用执行位。
- **并行**：`run` 一次只跑一个任务；并行仍由主会话按文件不重叠手工编组，本项目不内置调度器/自动 DAG。
- **DSH subagent**：用 `flow dispatch --out=<文件>` 生成 prompt，再交给 `subagent` 工具执行；回执仍统一写 `docs/engineering/tasks/交付-<任务ID>.md`，角色边界与角色规程不变。`agent-runs.jsonl` 只记 `flow run` 启动的外部执行器；subagent 的模型与会话信息写进回执或批次审查记录，不要伪造台账行。

## 经验回路

0. **派单前强制查三源**：一条命令 `lesson suggest --include-kit`（操作者库 `$FLOW_HOME/experience/ledger.md` + 项目台账 + `.flow.json` 的 `kit.path/06-通用经验/README.md` 条目表；条目带 `source=operator|project|kit`，三源合并后仍受 `--limit` 约束，同分 operator → project → kit）。操作者库缺失不是错误（JSON `operator` 状态可见）；通用库未配置/目录/README 缺失时 stderr 警告 + JSON `kit` 状态，不能当“无命中”。检索结论写进任务包 `experience.note`，候选写 `experience.candidates`（通用 ID 用 `LESSON-GEN-xxx`，`hit` 标 `kit/06-通用经验`；操作者 ID 用 `OP-xxx`），未选写 `rejected` + 理由；三源都无命中也要在派单 prompt 写“操作者库无命中；项目库无命中；通用库无命中”。操作者收录默认写 `$FLOW_HOME/experience/ledger.md`（`OP-xxx`），并做脱敏扫描；项目经验用 `--to=project`。没有检索记录不派单（`experience` 的 candidates/rejected/added/note 任一非空即算有记录，判据统一在 `src/core/experience.ts` 的 `hasExperienceRecord`，`brief`/`check-return` 共用；`brief` 在派单前、`check-return` 在回执时对全空记录给 warning，不是 error；MCP `flow_brief` 把该 warning 放在第二个 content 块）。`check-return` 还会对 `## 本次发现` 非“无/无新增”且非六字段 `- 字段：值` 给 warning（提示 `lesson add` 会失败，不改 findings/退出码）。
1. **主会话给出经验**：把上面选中的 0—3 条写进任务包 `experience.candidates`；`brief` 渲染到任务书 `## 经验`（有 `note` 时先 `### 检索记录`，无 candidates 但有 note 时写“未注入候选”）。
2. **主会话派单时提醒**：创建子会话的 prompt 必须带“经验上交”要求（采用/未采用/新增；所有新经验六字段；通用经验另写 `docs/engineering/experience/GEN-<任务ID>.md`，且必须脱敏；无新增写“无新增”；不改 `docs/kit`）。没提醒 = 主会话漏项。
3. **子会话采用/提出**：任务书 `## 经验` 必读；回执 `## 经验系统交付检查` 写“采用 / 未采用（理由）/ 新增”；所有新经验写 `## 本次发现` 六字段（触发信号/一句话结论/证据/适用范围/失效条件/复核日期），每字段一行、以 `-` 开头（`- 字段：值`，中英文冒号均可，值不能为空；编号列表/缺字段/空值会让 `lesson add` 失败）；通用经验再另写 `docs/engineering/experience/GEN-<任务ID>.md`，**重写成通用摘要、不是复制项目原文**，只提案，不改 `docs/kit`；没有就写“无新增”。
4. **主会话复核并记录**：核对采用/拒绝理由与 diff/测试；先用 `lesson add --from=交付-<任务ID>.md` 收录候选（默认写操作者库，只收六字段 `- 字段：值` 行；`check-return` 的格式 warning 就是提前提示这一步会失败）。跨项目经验留操作者库（`OP-xxx`）；单项目经验用 `--to=project` 留项目台账（`L-xxx`）；通用候选再 `lesson promote --id=OP-xxx|L-xxx`，由启动包 owner 决定，不自动晋级；决定写进审查记录并汇报用户。

主会话是编辑不是作者；候选只能来自 `lesson suggest` 或人，不编造；没有新增不硬凑。

**通用经验脱敏**：标题、一句话结论、六字段、来源指针都要重写；删项目/客户/产品/系统名、仓库名、路径、主机/IP/端口、库表/接口、工单/提交号、业务专有名词和真实数据；只留技术触发条件、做法、边界、反例、抽象证据。来源用 `SRC-xxx` 或“内部项目（已脱敏）”。自检标准：另一个项目的人不知道来源项目也能用。

## 启动包兼容

- 任务单「适用经验」= 任务包 `experience`；交付记录「经验系统交付检查」= 回执同节。CR-09 的「适用经验」指任务单侧，不要和回执节名混用。
- 项目经验库映射到 `docs/engineering/ledger/经验台账.md`；跨项目操作者经验库在仓库外 `$FLOW_HOME/experience/ledger.md`（缺省 `~/.project-flow`，不随项目备份）；`engineering-knowledge/` 与 JSON `knowledge-record.*` 不是本仓库的硬约束。
- 启动包的动态调度/目标分解模板没有自动实现；并行只派文件不重叠、契约已冻结的任务，同一文件单一写者。
- R1—R6 红线由 reviewer 手工自检，gate/check-return 不自动判定；命中即停工。
- `check-package.py`/`check-doc-system.py`/`check-template-sync.py` 是启动包/目标项目工具；本项目 `docs:check` 只校验快照与版本。
- ADR、事故复盘、接口契约、失败尝试、问题记录、项目知识条目由项目自行维护，project-flow 不生成。
- 只给目标的自动分解未实现；仍需主会话拆任务包。

## 硬规则

- 不打印堆栈；CLI 错误走 `{schemaVersion:1,ok:false,error}` 或人类可读提示。
- 写文件先检查冲突；`--force` 只在明确覆盖时用。
- 不把“没发现”写成“已排除”；未验证项如实列。
- 不自动 commit/push；提交前跑 `npm run check`；确需推送时走 `flow push`（默认要求 gate 与复核包，或 `--now --reason` 留痕）。
- DSH 集成只走 MCP + skill：`plugin/mcp-server.mjs` 提供 14 只读 + 4 安全写（写操作先预览、`confirm` 后执行）工具；`skills/project-flow/SKILL.md` 提供流程说明。**不要恢复 DSH 页面插件**：`dsh-plugin/` 已于 2026-10-26 删除，旧 `dsh-project-flow` 曾导致 `ui-conversation` web boot 失败。

## 常用命令

```bash
npm run check
node src/cli.ts auto status --json
node src/cli.ts auto next --json
node src/cli.ts review --tasks=<ID[,ID]> --json   # 变更批次复核包（只读；建议下一步留白）
node src/cli.ts runs --task=<ID> --json  # 只读查询派单台账（默认倒序 20 条；坏行计入 invalid）
node src/cli.ts guard status --json      # 推送默认护栏状态
node src/cli.ts push --dry-run --review=.scratch/复核包.md   # 只校验推送前置，不推送
node src/cli.ts auto next --json --yes   # 仅当已确认要跑 gate
node src/cli.ts auto run --json --yes --max-steps=10
```

配置与约定见 `.flow.json`、`gate.json`、`docs/DESIGN.md`。
