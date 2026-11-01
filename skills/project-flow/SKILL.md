---
name: project-flow
description: "Use when a repository has .flow.json or docs/engineering/ and the user asks about task packages, task books, delivery receipts, check-return, gate, evidence, lesson ledger, audit scoring/status, handoff, or a change-batch review pack (flow review). The main session is a review-only orchestrator: it splits and assigns tasks, injects and reviews experience, audits, and reports to the user, and never implements changes itself; all implementation goes to delegated builder subagents. It closes the four-step experience loop: main injects candidates, builder adopts/rejects and proposes, main reviews and records."
license: MIT
metadata:
  version: "0.9.0"
---

# project-flow

project-flow 管的是**流程证据**，不是业务代码。它把启动包的规则落到项目里：任务包 → 任务书 → 实现 → 交付记录 → check-return → gate → 证据 → 交接；审计走 187 条清单与 0—4 分证据。

## 先判断适用

- 项目根有 `.flow.json`，或 `docs/engineering/{tasks,evidence,audit}/`：适用。
- 没有这些目录、用户只是普通写代码：不要主动引入 project-flow。
- 不确定先跑 `flow_doctor`（只读）。

## 角色判定（默认：主会话 = reviewer / orchestrator，只分派不实现）

**用户直接对话的这个会话是主会话，默认身份是 reviewer / orchestrator。主会话只做编排、复核、审计与汇报，不能直接动手实现代码。**

- **主会话（reviewer / orchestrator）**：拆任务、写任务包、派给子会话、复核交付记录与证据、跑 gate、做审计、向用户汇报。可以写任务包/任务书/审查记录/审计报告；**不改实现代码、不替子会话写回执结论、不替实现者补证据**。
- **被委派的子会话**：按任务包 `role` 工作（builder / auditor / ops），实现和取证都由子会话完成。
- **角色在会话内固定**：主会话加载本 skill 后，身份固定为 reviewer / orchestrator，不因某一次“帮我改一下”切换成 builder；需要实现就开/派子会话。要换角色请新开会话并明确指定。
- **主会话不得以“用户让我改”为由自己实现**；即使当前没有可用的子会话能力，也应停下说明，请用户决定换会话/补能力，不要降级成 builder。
- **用户可见性**：任务拆分、派发对象、验收/审计结论必须回到主会话并汇报给用户；不要把关键过程只留在子会话里。

### 各角色的边界

| 角色 | 可以做 | 不可以做 |
|---|---|---|
| reviewer / 主会话 | 拆任务、派任务、只读检查、重跑测试、抽查证据、要求补证、写审查/审计文档 | 改实现代码、替子会话写回执、补造证据/分数 |
| builder / 子会话 | 在 allowed_paths 内改代码、写交付记录、跑测试/证据 | 把自审写成独立复核；改 forbidden_paths |
| auditor / 子会话 | 按 187 条取证/评分、写审计证据/报告 | 编造分数/证据；把 N/A 当跳过 |
| ops / 子会话 | 备份/恢复/部署/回滚、记录 RTO | 改业务代码；跳过用户确认 |

reviewer 的输出只用 `ACCEPTED / CHANGES_REQUESTED / BLOCKED`；发现红线或证据造假 → `BLOCKED`。

### 独立复核的硬规则

- 主会话默认独立于子会话的实现，所以它可以做 reviewer；但主会话一旦参与实现，就不再是独立复核（按规则不应发生）。
- CR-08 只比较回执 `owner` 与任务包 `reviewer` 字符串，**不是身份认证**；不要拿它证明“我是独立 reviewer”。
- 需要独立复核时，明确说明“需要另一个会话/人复核”，或请求用户指定另一位复核者。
- 主会话如果发现“必须自己改”，先停下派单，不要用 self-review 绕过“只分派不实现”的规则。
- 派单不提醒经验上交 = 主会话漏项；复核缺经验节/缺 GEN 文件，退回子会话补，不能自己补。

## 路径规则

MCP server 的默认 cwd 是 project-flow 仓库本身。**处理其他项目时，每个工具都要显式传 `dir`，或传绝对路径的 `task`/`receipt`/`evidence`。** 不要假设 cwd 就是用户当前项目。

## 启动包兼容映射（V4.6）

本 skill **只覆盖流程证据、经验和审计执行链**，不替代整个启动包。按下面映射使用，不要假设 project-flow 会生成/检查全部启动包文件。

| 启动包 | project-flow 对应 | 说明 |
|---|---|---|
| `01-模板/任务单.md`「适用经验（开工填）」 | 任务包 `experience`（`note`/`candidates`/`rejected`/`added`） | 派单前写检索记录；`brief` 渲染到 `## 经验` |
| `01-模板/交付记录.md`「经验系统交付检查」「本次发现」 | 回执同节 + `check-return` CR-09/CR-11 | CR-09 的「适用经验」指任务单侧；回执侧统一叫「经验系统交付检查」 |
| `02-工程模板/工程经验库目录模板.md`（`engineering-knowledge/lessons`） | `docs/engineering/ledger/经验台账.md`；跨项目经验在 `$FLOW_HOME/experience/ledger.md` | 项目经验用 Markdown 台账（`L-xxx`）；操作者经验在仓库外（`OP-xxx`，缺省 `~/.project-flow`）；`03-脚本/knowledge-record.*` 的 JSON 格式不在 project-flow 范围 |
| `06-通用经验/` | `lesson suggest --include-kit` + `docs/engineering/experience/GEN-*.md` | 通用候选只提案，不直接改 `docs/kit`；由启动包 owner 定版 |
| `00-核心规范/动态调度与并行策略.md`、`02-工程模板/目标分解施工计划模板.md` | 主会话手动拆任务/派子会话 | **没有自动 DAG/调度器**；并行只派文件不重叠、契约已冻结的任务，同一文件单一写者 |
| `00-核心规范/工程质量与风险分级.md` R1—R6 | 任务包 `risk` + reviewer 手工红线自检 | gate/check-return 不自动判定 R1—R6；命中即停工，不得标 N/A |
| `03-脚本/check-package.py`、`check-doc-system.py`、`check-template-sync.py` | 项目自己的门禁 / `npm run docs:check` | 这些是启动包/目标项目工具；project-flow 的 `docs:check` 只校验启动包快照与工具版本 |
| `01-模板/ADR`、`事故复盘`、`接口契约`、`失败尝试`、`问题记录`、`项目知识条目` | 项目自行维护 | project-flow 不生成这些模板；需要时按启动包模板手写 |
| `目标输入.md` / 只给目标的自动分解 | 无自动实现 | 目前仍需主会话把目标拆成任务包；不要声称 `auto` 会做目标分解 |

**边界**：`02-工程模板/工程经验库目录模板.md` 的 `engineering-knowledge/` 是建议目录，不是硬约束；本项目映射到 `docs/engineering/`。`00-核心规范/回执与证据规范.md` 的 CR-01—CR-12 中，project-flow 机器实现 10 条，CR-03/CR-10 留人；另有 DOC-01（`doc_impact` 文档影响，不是 CR 编号）已实现。

## 只读工具（可直接用）

| MCP 工具 | 对应 CLI | 用途 |
|---|---|---|
| `flow_version` | `version --json` | 版本 + build commit |
| `flow_doctor` | `doctor --json` | 配置/启动包/目录/D7 |
| `flow_auto_status` | `auto status --json` | 任务走到哪一步 |
| `flow_brief` | `brief` | 任务包 → 任务书（不写文件）；stderr 的 warning 在第二个 content 块 |
| `flow_check_return` | `check-return --json [--base]` | 回执 10 条 CR + DOC-01 机器检查（CR-03/CR-10 人工）；stderr 的 warning 在第二个 content 块 |
| `flow_score` | `score --json` | 16 维加权/封顶/覆盖率 |
| `flow_audit_check` | `audit check --json [--strict]` | 证据格式/缺失 |
| `flow_audit_score` | `audit score --json` | 审计总分 |
| `flow_audit_status` | `audit status --json` | 报告 HEAD 漂移/复核日 |
| `flow_audit_brief` | `audit brief --json [--missing]` | 维度任务书/补证清单 |
| `flow_log` | `log --json [--stats]` | 运行台账 |
| `flow_evidence_verify` | `evidence verify --json` | 索引↔文件一致性 |
| `flow_handoff` | `handoff --json` | 交接事实 |
| `flow_lesson_suggest` | `lesson suggest --json [--include-kit]` | 经验候选；默认合并操作者 + 项目，`include_kit:true` 再加通用库 |

`flow_check_return` 与 `flow_brief` 的结果含一个或两个 content 块：第一块始终是 CLI stdout 原文（前者是 JSON 报告，可直接 `JSON.parse`；后者是任务书 Markdown），第二块（仅当 CLI stderr 有 warning 时）是 warning 原文（迁移/范围受限/缺经验检索记录/本次发现非六字段等）；只解析/读取第一块，别把第二块当报告或任务书。`flow_lesson_suggest` 默认合并操作者 + 项目；传 `include_kit:true` 等价 CLI `--include-kit`，第一个 content 块才带 `includeKit/kit`，条目始终带 `source=operator|project`（加通用库时还有 `kit`）。

另外，**门禁预览与变更批次复核包都是只读 CLI**（不新增 MCP 工具）：

- `node src/cli.ts gate --dry-run [--json]`：只列出将执行的步骤/命令/超时，不执行、不写报告/台账，可以直接用来替代“手工读 `gate.json`”。
- `node src/cli.ts review --tasks=<ID[,ID]> [--dir=<项目目录>] [--out=<文件>] [--force] [--json]`：读 `docs/engineering/tasks/<ID>.task.json` 与 `交付-<ID>.md`，聚合成人读的「变更批次复核包」。固定内容：批次信息（`as_of` = git HEAD 或 `unknown`）、逐任务「一句话结果 / 自决记录 / 需要人工复核 / 未验证」、最近闸门事实（`ok/head/ranAt` + 对当前 HEAD 的 `current|stale|unknown`），最后只留 `## 建议下一步（待人工判断）`。缺任务包/回执或 ID 非法 → 退出 2 并点名；默认写 stdout，`--out` 才写文件。**复核包不写通过/不通过、不给下一步建议、不写当前时间**；阶段/phase、autonomy 仍未实现；`doc check` 是独立命令（元数据/链接，不查章节）；`doc_impact` 任务包闭环已实现（brief 固定渲染 `## 文档影响`，check-return 用 DOC-01 核对 update 是否出现在回执 `## 变更文件`），但**不查文档章节内容、未接入 handoff/auto**，不要扩大表述。

## 写工具（两步：先预览，再确认）

规则：**先调 `confirm:false`（或省略）拿预览，把目标/命令/影响告诉用户；用户明确同意后，才用 `confirm:true` 执行。** 不要把 `confirm:true` 当成默认值。

| MCP 工具 | 作用 | 关键参数 |
|---|---|---|
| `flow_evidence_add` | 复制文件进 `docs/engineering/evidence` 并登记 sha256 | `from`、`topic`、`dir`、`confirm`；`force` 会覆盖（先备份） |
| `flow_lesson_add` | 把交付记录「本次发现」收进经验台账 | `from`、`dir`、`confirm` |
| `flow_audit_mark` | 写单条审计证据：`na` / `unverified` / `score` 三选一 | `id`、`reason`（na/unverified 用对应字段）、`score`+`evidence`、`review_by`、`confirm` |
| `flow_evidence_repair` | `evidence verify --fix`：丢缺失索引项、补登可解析孤儿，不删文件 | `dir`、`confirm` |

预览返回 `{dryRun:true, wouldRun:[...]}`；确认后返回 CLI 的 JSON 或错误文本。写失败时不要重试到“看起来成功”，先读错误。

## 只能在终端跑的写操作

这些没有暴露成 MCP 写工具，因为会执行/覆盖更危险；需要用户明确要求，并先展示将执行的命令：

- `node src/cli.ts gate --json`：执行 `gate.json` 里的命令；失败即停，后续 skipped。执行前先跑 `node src/cli.ts gate --dry-run --json` 预览（只读，不执行、不写报告/台账）。
- `node src/cli.ts guard install`：往 git hooks 目录写 `pre-push`（已有不同 hook 需 `--force`，会先备份 `pre-push.bak`）。装之前先 `guard status --json` 看现状；**不要自动安装**，由用户决定。
- `node src/cli.ts push`：默认推送护栏下的真实推送。先 `push --dry-run ...` 预览校验结果与将执行的命令，用户明确同意后才去掉 `--dry-run`。**永不自动 push**；`--no-verify` 绕过 hook 必须由用户显式要求。
- `node src/cli.ts auto next|run`：会推进流程；`run` 可能触发 gate，需 `--yes`。
- `node src/cli.ts scaffold`、`index --write`、`audit init`：创建/覆盖项目文件。
- `node src/cli.ts brief --out`、`lesson promote --out`：写文件。
- `node src/cli.ts audit mark` 也可在终端跑；MCP 工具只是包了一层预览/确认。

**gate 永不自动跑**：先跑 `node src/cli.ts gate --dry-run --json` 预览将执行的步骤/命令/超时（只读，不执行），把结果告诉用户；用户说“跑门禁”后才执行。失败先看 `stderrTail`，不要归因“偶发”。

## 标准流程

> **批次基线（首次接入/每批派单前）**：先把 `scaffold`/`brief` 生成的 `.flow.json`、`docs/engineering/`、任务包与任务书提交成一个 setup 提交；`check-return` 用这个提交作 `--base`，不要在 setup 未提交时用 `--base=HEAD`。收口顺序：代码 + 台账 + 审查记录提交完 → 生成复核包（被忽略目录或仓库外）→ 再 push。一个批次一份验收记录，不强制每任务一份。

1. **看状态**：`flow_doctor` → `flow_auto_status`（有审计再 `flow_audit_status`）。
2. **任务**：任务包 JSON → `flow_brief`；派单前先确认 `experience` 有检索记录——记录为空时 CLI `brief` stderr（MCP 第二个 content 块）会给 warning，任务书仍生成，但先查三源补记录再派单。任务包可选 `doc_impact`（`update` 仓库相对路径数组 / `note` 说明，至少一个；空/类型错/绝对路径/`..` 段 → 解析 exit 2）：声明要同步的文档；`flow_brief` 固定渲染 `## 文档影响`，未声明写“未声明”并给 warning。施工只改 `allowed_paths`，不碰 `forbidden_paths`；写 `交付-<任务ID>.md`。
3. **回执**：`flow_check_return`（有真实 diff 时加 `base`）；CR 有 error 先修，不要跳过。回执固定两节 `## 自决记录`（子会话中途的自主判断）与 `## 需要人工复核`（需要人拍板的点），自由文本，没有内容写“无/无新增”；缺节或空节时 CLI stderr 会多一条 warning（MCP 放在第二个 content 块）。任务包 `experience` 记录为空（candidates/rejected/added 都空、note 空白）时 CLI stderr 会多一条 warning，MCP 放在第二个 content 块；rejected/added 非空也算查过库，补检索记录后再复核。`## 本次发现` 内容不是“无/无新增”且不是六字段 `- 字段：值` 时，stderr 还会多一条 warning（提示 `lesson add` 会失败）；这些 warning 都不是 error、不改 findings/summary/退出码，但先把记录与格式补齐再复核。
4. **门禁**：先跑 `gate --dry-run` 预览并告知用户；用户明确同意后，终端跑 `gate`；失败停止并修。
5. **证据**：先 `flow_evidence_verify` 看现状；`flow_evidence_add` 预览 → 用户同意 → confirm；再 verify。
6. **经验**：`flow_lesson_add`（预览/确认）；收录前先看 `flow_check_return` 的第二个 content 块——`## 本次发现` 非六字段会 warning，`lesson add` 会失败；没有新发现就不要硬写。
7. **审计**：`flow_audit_check` → `flow_audit_brief --missing` → `flow_audit_mark` 逐条；N/A 必须有理由和 `review_by`；`flow_audit_score` 重算；最后 `flow_audit_status` 看漂移。
8. **交接**：`flow_handoff`；Markdown 会追加「交付记录自决与待复核」（扫 `交付-*.md` 两节：只展开至少一节有内容的记录，缺节写“未提供”，两节都空的旧记录只在节尾汇总条数；`--json` 契约不变）；判断与下一步留给人。
9. **复核包**：一批任务结束时，先把代码 + 台账 + 审查记录提交完，再在最终 HEAD 上跑 `node src/cli.ts review --tasks=<ID[,ID]> --json`（或 `--out=复核包.md`），把人要看的自决/待复核/未验证/闸门事实集中到一页；复核包是快照，HEAD 一动就重生成，提交它会让 `as_of` 过期。一个批次一份验收记录（结论 + 复核包路径 + 例外）即可，不强制每任务一份。gate 显示“过期/无法判断”时先重跑 gate，不要当当前通过。
10. **推送（默认护栏）**：gate 通过后再推送。有复核包时写 `node src/cli.ts push --review=.scratch/复核包.md -- origin main`；复核包放在被 `.gitignore` 忽略的路径（如 `.scratch/`），`as_of` 必须是当前 HEAD 的完整 SHA 或前缀——提交复核包会让它立刻过期。没有复核包时用 `--now --reason="理由"` 显式跳过并留痕（理由进 `runs.jsonl`，`flow log --command=push` 可查）。先 `--dry-run` 把校验结果与将执行命令给用户看。**默认护栏不是硬保证**：`--no-verify`、未安装 hook、`core.hooksPath`、其他工作树都能绕开；本仓库不自动安装 hook。

## 经验回路（四步，必须闭环）

经验不是“有就写”，而是四步闭环；主会话是编辑，不是作者。

### 0. 派单前强制查三源（主会话）

**每次创建子会话前都必须查，不能凭记忆、不能跳过。** 查三个经验域：

1. **操作者库 + 项目库**：`flow_lesson_suggest`（MCP）或 `flow lesson suggest --role=<角色> --path=<路径> --tag=<标签> --json`。默认合并两源；条目带 `source=operator|project`，操作者库缺失时 JSON 给 `operator` 状态（不是错误）。
2. **通用库**：同一命令加 `include_kit:true`（MCP）或 `--include-kit`（CLI），再读 `.flow.json` 的 `kit.path/06-通用经验/README.md` 条目表。条目带 `source=operator|project|kit`，三源候选按分数合并（同分 operator → project → kit）、`--limit` 在合并后生效；通用库未配置/目录/README 缺失或解析不到条目时 stderr 警告、JSON 带 `kit.state/reason`——**不能静默当“无命中”**。`.flow.json` 的 `kit.path` 指向源包；`docs/kit` 只是只读快照，权威在源包。

结果写进任务包 `experience`：

- 先写 `experience.note` 记录检索结论（如“项目库无命中；通用库命中 LESSON-GEN-001/013”），再写候选。
- 项目候选：`L-xxx`；通用候选：`LESSON-GEN-xxx`，`hit` 写 `kit/06-通用经验:<主题>`。
- 没采用的写 `experience.rejected` + 理由。
- **两个库都无命中**，也要在派单 prompt 写“项目库无命中；通用库无命中”，不能静默跳过。

没有检索记录不要派单：`brief` 在派单前就会在 stderr 提醒（MCP `flow_brief` 放第二个 content 块），`check-return` 复核时再提醒一次；`experience` 的 candidates/rejected/added/note 任一非空即算有记录，候选全被 rejected 也算查过库。复核时看任务书 `## 经验` 和派单 prompt。

### 0. 派单时必须提醒（主会话）

创建子会话时，派单 prompt 必须**原样带上**下面这段；不提醒，子会话默认不会交经验。

```text
【经验上交】
- 任务书「## 经验」必读；逐条写采用 / 不采用（理由）。
- 回执「## 经验系统交付检查」必须写：采用 / 未采用（理由）/ 新增。
- 所有新经验（项目/通用）先写回执「## 本次发现」六字段（触发信号/一句话结论/证据/适用范围/失效条件/复核日期）。
- 通用经验再另写 docs/engineering/experience/GEN-<任务ID>.md；**通用版是重写，不是复制项目回执原文**；按启动包 06-通用经验 的条目格式；只提案，不改 docs/kit。
- 没有新增就写「无新增经验/知识/规则」。
```

- 任务包 `allowed_paths` 要包含 `docs/engineering/experience/**`（可能产生通用经验提案时）。
- 派单 prompt 还要写清本次检索结论：项目库命中/无命中、通用库命中/无命中。
- 复核时缺「## 经验系统交付检查」或缺 GEN 文件 → `CHANGES_REQUESTED`；没提醒是主会话漏项，不是子会话的错；没有检索记录同样退回。

### 1. 主会话给出经验（派单前）

- 用 `flow_lesson_suggest`（MCP；三源一起查传 `include_kit:true`）或 `flow lesson suggest --role=<角色> --path=<路径> --tag=<标签> --json`（CLI）取操作者 + 项目候选；再加通用库用 CLI `flow lesson suggest ... --include-kit --json`。
- suggest 只返回 id / conclusion / scope / hit / score（`--include-kit` 时还有 source）；`rule` 取一句话结论、`why` 取适用范围 + 命中原因、`evidence` 从台账对应条目补（补不齐就不要注入，不要编）。
- 只选 **0—3 条**写进任务包 `experience.candidates`；没选的写 `experience.rejected` + 一句理由；无命中也写清楚，并把检索结论写进 `experience.note`。
- `flow_brief` 会把 `experience` 渲染成任务书的 `## 经验` 节：先 `### 检索记录`（note），再候选/未采用/本次新增；无 candidates 但有 note 时写“未注入候选”，不会只写“无命中”。

任务包示例：

```json
"experience": {
  "note": "操作者库命中 OP-002；项目库无命中；通用库 06-通用经验 命中 LESSON-GEN-001/013。",
  "candidates": [
    {
      "id": "L-002",
      "hit": "role=builder + path=src/commands/gate.ts",
      "rule": "静默回落等于事故",
      "why": "两次参数 bug 都源于静默",
      "evidence": "docs/engineering/ledger/经验台账.md#L-002"
    }
  ],
  "rejected": [{ "id": "L-007", "reason": "误命中：与本任务路径无关" }]
}
```

### 2. 子会话采用经验

- 任务书 `## 经验` 必读；逐条判断“采用 / 不采用”，不能跳过。
- 回执 `## 经验系统交付检查` 必须写三段：

```markdown
- 采用：L-002（用于 ...）；L-005（用于 ...）
- 未采用：L-007（理由：...）
- 新增：见 ## 本次发现 第 1 条 / 无新增
```

- 采用要有落点：改了哪段、加了哪条测试、避开了哪个坑；不能只写“已阅读”。

### 3. 子会话提出经验

- **所有新经验**：先放回执 `## 本次发现`，六字段齐全：触发信号 / 一句话结论 / 证据 / 适用范围 / 失效条件 / 复核日期。每字段一行、以 `-` 开头（`- 字段：值`，中英文冒号均可，值不能为空）；编号列表、缺字段或空值会让 `lesson add` 收录失败，`check-return` 会提前在 stderr 给 warning。没有新增就写“无新增”。
- **通用经验**：再另写 `docs/engineering/experience/GEN-<任务ID>.md`。**通用版要重写成技术语言，不能把项目回执那段复制过去**；按启动包 `06-通用经验` 的条目格式；只提案，不改 `docs/kit`。
  - 删掉：项目/客户/产品/系统名；仓库名、绝对/相对路径；主机、IP、端口；库/表/接口路径；工单号、提交号；业务专有名词和真实数据。
  - 保留：技术触发条件、做法、适用边界、反例、抽象证据、复核条件。
  - **标题、一句话结论、六字段、来源指针都要按通用版重写**；来源用 `SRC-xxx` 或“内部项目（已脱敏）”，不在条目里写项目名。
  - 自检：把 GEN 给另一个项目的人看，他不知道来源项目也能用；做不到就还不算通用经验。
- 不写“下次注意”；没有证据、没有适用边界、不可复用的，不提议。
- 没有新增就明确写“无新增经验/知识/规则”，不硬凑。

### 4. 主会话复核并记录

- 核对采用/未采用理由是否与实际 diff、测试、证据一致；该用没用 → `CHANGES_REQUESTED`。
- 先用 `flow lesson add --from=交付-<任务ID>.md` 收录回执候选（默认写操作者库 `OP-xxx`，写入前做脱敏扫描；命中会 exit 1，确认可公开才加 `--allow-unsafe`；重复内容会 exit 1）。单项目经验用 `--to=project` 写项目台账。
- 跨项目经验留操作者库；项目/操作者候选再看 `docs/engineering/experience/GEN-<任务ID>.md` 是否已脱敏，再 `flow lesson promote --id=OP-xxx|L-xxx --out=通用经验提案-YYYY-MM-DD.md`。
- **`lesson promote` 的输出会带项目来源/路径，不能直接当 `06-通用经验` 条目**；主会话要另写通用摘要，或对 promote 输出逐句脱敏。项目台账保留项目原版，通用版只留方法。
- 由启动包 owner 决定是否写进 `06-通用经验`，**项目侧不直接改 `docs/kit`**。
- 把“采用/拒绝/新增/晋级提案”的决定写进审查记录或回执；向用户汇报。

### 硬规则

- 候选只能来自 `lesson suggest` 或人；主会话不编造经验。
- 子会话不能静默忽略候选；每条都要有采用或拒绝理由。
- 没有新增就写“无新增”，不以数量考核。
- 经验的作用域默认 TASK/MODULE；跨项目/组织级必须走 promote，由人批准。

## 硬规则

- 不编造证据、分数、通过结论；拿不到证据就写“未验证 + 补证条件”。
- 不把“没发现”写成“已排除”。
- N/A 只用于“能力确实不存在”，要写理由；不要拿 N/A 跳过没做的活。
- 不改 `docs/kit/**`（启动包只读快照）。
- 不自动 commit / push；用户明确要求才提交，消息用 `-F` 文件；推送走 `flow push`（gate + 复核包，或 `--now --reason` 留痕），不直接 `git push`。
- 不把 R1—R6 红线标 N/A 或“未验证=通过”；命中即停工。
- 没有自动 DAG/调度器：并行任务必须文件不重叠、契约已冻结、同一文件单一写者；否则串行。
- 写完/失败都留可复核的命令、退出码与关键输出。

## 快速例子

- “看下这个项目状态” → `flow_doctor {dir}`，再 `flow_auto_status {dir}`。
- “给 AUDIT-01 出任务书” → `flow_brief {task: ".../AUDIT-01.task.json"}`。派单前先 `flow_lesson_suggest`，把候选写进任务包 `experience`；若 `flow_brief` 返回第二个 warning 块，先看是缺检索记录还是缺 `doc_impact`（任务书正文的 `## 文档影响` 会写“未声明”），补齐再派单。
- “把这份日志登记成证据” → `flow_evidence_add {from, topic, dir, confirm:false}` → 用户同意 → `confirm:true`。
- “这条确实不适用” → `flow_audit_mark {id, na, review_by, confirm:false}` → 同意 → confirm。
- “跑门禁” → 先跑 `node src/cli.ts gate --dry-run --json` 把步骤给用户看（只读预览），同意后再用 bash 跑 `node src/cli.ts gate --json`。
- “这一批任务复核一下” → `node src/cli.ts review --tasks=ID1,ID2 --json`；逐条看 `selfDecisions`/`reviewItems`/`gate.state`，判断与下一步仍由用户决定。
