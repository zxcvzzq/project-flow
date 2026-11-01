---
title: 交付记录 · DOCSYS-01
doc_type: task
status: READY_FOR_REVIEW
owner: builder（DOCSYS-01 子会话）
last_verified: 2026-11-01
verified_against: a4df2c2 + 未提交工作区
risk: L2
---

# 交付记录：DOCSYS-01 文档系统最小版：doc init + doc check

## 一句话结果

新增 `flow doc init`（幂等创建 `docs/README.md`、`docs/summaries/README.md`、`docs/design/` 与 `docs/.doc-system.json`，已存在跳过、不覆盖、不自动纳管已有文档）与 `flow doc check`（以该配置为唯一纳管清单，校验 9 项 front matter、枚举/日期、active current-state/contract 的 `verified_against`、deprecated `replaced_by`、本地 Markdown 链接；**不查章节**；退出 0/1/2，`--json` 契约固定）；本仓库 6 篇文档接入且 `doc check --dir=.` 为 0，`gate.json` 增加 `doc-check` 步骤；未实现 `doc_impact`/任务包闭环、章节检查、Python 一致性测试与 MCP 工具。

## 变更文件

- `src/cli.ts`（doc 分发、doc init/check 参数与输出、用法/JSON 契约说明）
- `src/commands/doc.ts`（init/check 命令层：配置读取、纳管路径校验、元数据/替代/链接检查、输出）
- `src/core/doc-system.ts`（纯函数：配置解析、front matter、9 项元数据、链接提取）
- `tests/doc-system.test.ts`（38 条：D1—D7 正反例、init 幂等、JSON 契约、狗粮、gate 预览）
- `docs/README.md`（新建：文档总入口，index）
- `docs/summaries/README.md`（新建：摘要层占位，index）
- `docs/.doc-system.json`（新建：本仓库纳管 6 篇）
- `docs/DESIGN.md`（front matter；命令契约 §5.15；§0/§2.1/§2.3/§16 同步）
- `docs/RUNBOOK.md`（front matter；§0/§2/§11/§12 用法与 v1 边界）
- `docs/TECH-DEBT.md`（front matter）
- `gate.json`（增加 doc-check 步骤）
- `README.md`（17 个命令、doc 用法与状态）
- `CHANGELOG.md`（未发布条目）
- `docs/engineering/experience/GEN-DOCSYS-01.md`（通用经验提案，已脱敏）

回执自身不计入实际改动；任务包/任务书已在 setup baseline a4df2c2，不声明。未改 docs/kit、package.json、.flow.json、gate/push/guard/lesson 命令、docs/engineering 的 audit/evidence/ledger/review/plan；未 commit/push/跑 gate。

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| D1 | 通过 | 配置固定 `docs/.doc-system.json`：缺失 → 人类提示 `flow doc init`、JSON 错误信封 `code=config`、退出 2；非法 JSON/`managed_docs` 非字符串数组/字段类型错 → 2；空清单未显式 `allow_empty_managed_docs` → 2，显式 true → 0 且 `checked=0`；越界/缺失/非 `.md` 分别点名 → 退出 1（`tests/doc-system.test.ts` D1 组；临时项目实测 missing→2、empty→2、bad→1） |
| D2 | 通过 | 临时项目 `doc init`：新建两个 README、`design/`、配置（exit 0），配置 `managed_docs=["README.md","summaries/README.md"]`；第二次全“跳过”、文件与配置逐字不变；预先放 `docs/README.md`/`DESIGN.md` 后 init 只跳过、不覆盖、不纳管 DESIGN；`--json` 返回 created/skipped |
| D3 | 通过 | 9 字段缺失/空逐个报错；`doc_type`/`maintenance_mode`/`status` 非法、`last_verified` 非 `YYYY-MM-DD` 报错；active current-state/contract 的 4 个占位值（含大小写）报错，needs-verification 放行、active 绑定版本放行；deprecated 缺 `replaced_by`/本地目标不存在报错，存在目标与 http(s) 放行；空正文 design、generated 无三节、普通 `06-通用经验/LESSON-*.md` 都通过（证明不查章节/三节/legacy 例外） |
| D4 | 通过 | 断链按文件所在目录解析并点名（`docs/design/a.md` → `missing.md`）；http(s)/mailto/#/data、fenced/inline code 内示例全部忽略；标题/查询串/fragment 只校验路径；图片路径按链接检查；空目标报“链接目标为空”；百分号编码路径按解码后解析 |
| D5 | 通过 | `--json` 恰好 `{schemaVersion:1,ok,docsDir,checked,errors:[{path,message}]}`（无多余键）；有 error 仍是报告对象（`ok:false`）退出 1、stderr 空；配置/用法错误走错误信封退出 2、stderr 空；同输入两次 stdout 逐字一致；人类模式逐条 `[error] <path>：<msg>` + `checked=N errors=M`；无堆栈 |
| D6 | 通过 | `docs/DESIGN.md`(design)、`docs/RUNBOOK.md`(guide)、`docs/TECH-DEBT.md`(record)、`docs/README.md` 与 `docs/summaries/README.md`(index) 已补 front matter，design memo 未改写；`docs/.doc-system.json` 纳管 6 篇；`node src/cli.ts doc check --dir=.` → exit 0、`checked=6 errors=0`；无断链需修 |
| D7 | 通过 | `gate.json` 为 `check`（`npm run check`，180s）+ `doc-check`（`node src/cli.ts doc check --json`，30s）；`gate --dry-run` 与 `--dry-run --json` 都列出两步且不执行/不写报告；gate 实现未改（失败即停/报告绑定语义不变），未跑真实 gate |
| D8 | 通过 | README 17 个命令与 doc 用法、DESIGN §2.1/§2.3/§5.15/§16、RUNBOOK §0/§2/§11/§12、CHANGELOG 未发布同步；三处都写明 v1 只查元数据/链接、不查章节、完整规则以启动包检查器为准；38 条测试先红后绿；`npm run check` 536 条全绿；`npm run docs:check` 0；无新增依赖、未改 `docs/kit` |

## 验证证据

先红（实现前把用例放到基线 `a4df2c2` 的干净导出里跑）：
- `node src/cli.ts doc check --dir=.`（基线）→ **exit 2**，`未知命令：doc`。
- `node --test tests/doc-system.test.ts`（基线 + 新用例）→ **exit 1**，`pass 0 / fail 1`，`ERR_MODULE_NOT_FOUND ... src/core/doc-system.ts`。
- 实现后先补狗粮文件之前跑同一测试 → **exit 1**，仅 D6/D7 的 4 条狗粮/gate 用例红（`.doc-system.json` 不存在、gate 仍 1 步）；补齐文档与 `gate.json` 后转绿。

后绿：
- `node --test tests/doc-system.test.ts` → **exit 0**，`tests 38 / pass 38 / fail 0`。
- `npm run check` → **exit 0**，typecheck 通过；`tests 536 / pass 536 / fail 0`。
- `npm run docs:check` → **exit 0**，`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- `node src/cli.ts doc check --dir=.` → **exit 0**，`checked=6 errors=0`。
- `node src/cli.ts doc check --dir=. --json` → **exit 0**，`{"schemaVersion":1,"ok":true,"docsDir":"…/docs","checked":6,"errors":[]}`；两次输出逐字相等。
- `node src/cli.ts gate --dry-run --dir=.` → **exit 0**，列出 `check`（180000ms）与 `doc-check`（30000ms）两步；`--json` 同。
- `node src/cli.ts doc init --dir=.`（本仓库）→ **exit 0**，4 项全“跳过”（幂等）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/DOCSYS-01.task.json --receipt=docs/engineering/tasks/交付-DOCSYS-01.md --base=HEAD` → **exit 0**，`errors=0 warnings=0`；实际改动 ⊆ `## 变更文件`（CR-12），未声明任务包/任务书。
- 临时项目 `doc init` → **exit 0**，新建 4 项；随后 `doc check --dir=.` → **exit 0** `checked=2 errors=0`；再跑 init 全跳过。
- 负例实测（临时项目）：缺配置 → 2 并提示 `flow doc init`；空清单 → 2；`last_verified` 坏日期 + active current-state 占位 `verified_against` + 断链 + deprecated 缺替代 → 人类输出 4 条 error、`checked=2 errors=4`、exit 1；同目录 `--json` 为 `ok:false` 报告对象、exit 1。

## 未验证

- 未跑真实 `gate`（任务边界只允许 `--dry-run`）；`doc-check` 步骤在真实 gate 里的失败即停/报告绑定沿用现有 gate 实现，未做端到端 gate 运行验证。
- 未在 Windows/Linux 实机验证：路径分隔符、CRLF 文档、符号链接纳管项；仅 macOS 临时目录。
- 未做与启动包 `check-doc-system.py` 的一致性对比（非目标）：两边规则有意不同（v1 不含章节/generated/legacy LESSON），未用同一夹具对照输出。
- 未覆盖 reference-style 链接、跨文件锚点、超大文档（DESIGN 91KB 已通过但未做性能基线）、并发写入文档。
- 未新增 MCP 工具、未做 `doc_impact`/任务包/check-return 闭环、未做 summaries 生成；这些是任务非目标。
- 未更新 `AGENTS.md`、`skills/project-flow/SKILL.md`、`docs/design/协作模型-v1-2026-10-28.md` 中“doc check 未实现/延后”的旧表述（不在 allowed_paths 或任务要求不改写），需 reviewer 决定。

## 自决记录

- 配置 `project` 取项目目录 basename，不读 `.flow.json`：init 不依赖其他配置，保持单文件、可脱机；若 reviewer 要跟 `.flow.json` 的 project 对齐，可后续小改。
- 文档 front matter 解析在 `src/core/doc-system.ts` 单独实现（不复用回执解析器）：`src/core/frontmatter.ts` 不在 allowed_paths，且其错误措辞面向回执；新解析器与启动包检查器同口径拒绝空键/重复键/坏行。
- `errors[].path` 用相对项目根的 POSIX 路径（如 `docs/a.md`），`docsDir` 用绝对路径；越界条目按解析后的相对路径展示。选择可读且同输入可复现；未统一为绝对或 docs 相对。
- `checked` 只统计“存在、是文件、是 .md、能读”的纳管项（与启动包检查器一致），元数据/链接有错也计入已检查。
- 断链检查包含图片、空目标与百分号编码；不查 reference-style 链接（v1 与启动包检查器一致），文档里写明子集。
- `doc init` 始终不覆盖已存在配置与 README；即使先有 `docs/README.md`，新配置仍写两个标准 README 路径（否则首次接入会得到空清单）。
- `doc init` 也支持 `--json`（任务只要求人类输出），与现有多数命令一致；JSON 字段 `{schemaVersion,ok,docsDir,created,skipped}`。
- `gate.json` 步骤顺序为 `check` → `doc-check`：代码/测试先跑，文档检查失败同样失败即停；未改 gate 实现。
- DESIGN 新增 §5.15（放在 §5.14 之后），未重排既有编号；未改历史变更行（v0.32 的“doc check 未实现”是历史事实）。
- 本仓库由真实 `doc init` 生成初始 README/summaries/配置后再改写为实际入口内容与 6 篇清单，未手写一份“假装 init 过”的配置。

## 需要人工复核

- 复核点 1：`AGENTS.md` 与 `skills/project-flow/SKILL.md` 仍写“doc check 仍未实现”，不在 allowed_paths；请 reviewer 决定是否在收口时同步（不改也不影响本任务判据，但会误导后续派单）。
- 复核点 2：`docs/design/协作模型-v1-2026-10-28.md` 是 2026-10-29 决策备忘录，正文仍写“`doc check` 延后/没有 doc check”；任务要求不改写该 memo，请确认按历史记录保留。
- 复核点 3：`docs/README.md` 与 `docs/summaries/README.md` 的内容是 builder 起草的项目入口/摘要占位，请按项目读者习惯复核措辞与导航。
- 复核点 4：`doc check` 的 JSON 里 `docsDir` 绝对、`errors[].path` 相对项目根；若希望统一口径（都相对项目根或都绝对），请拍板。
- 复核点 5：`doc init` 的 `project` 取目录名（见自决记录）；若要求与 `.flow.json` 的 `project` 一致，请拍板是否后续小改。
- 复核点 6：本仓库 `docs/.doc-system.json` 目前纳管 6 篇；`docs/engineering/` 流程文档与 `docs/kit/` 快照是否纳入由 reviewer/后续任务决定（纳入后需先修其 front matter/链接）。

## 经验系统交付检查

- 检索结论：操作者库 4 条（OP-001—004），tag=校验 命中 OP-002；项目库无命中；通用库命中 LESSON-GEN-006（文档单一来源）、LESSON-GEN-013（门禁自身可信度）。
- 采用 LESSON-GEN-006：纳管清单只从 `docs/.doc-system.json` 读，init/check/gate 不各维护一份；init 不扫描已有文档自动纳管。
- 采用 LESSON-GEN-013：先写会红的反例（缺字段/坏链接/空清单/越界）再实现；在基线 `a4df2c2` 上实测 `doc` 未知命令 exit 2、新测试 `ERR_MODULE_NOT_FOUND` 红；门禁用例覆盖 `--dry-run` 两步，`doc check` 已进 `gate.json`。
- 未采用 OP-002：核对后确实无关——它讲非阻断 warning 的 stderr 透传消费者，本任务以 error/退出码为主，没有该场景。
- 新增：`## 本次发现` 1 条；通用经验提案 `docs/engineering/experience/GEN-DOCSYS-01.md`（已脱敏，来源 `SRC-008`；只提案，未改 `docs/kit`）。

## 本次发现

- 触发信号：给项目加文档自动检查时，直接照搬“元数据 + 每类文档必需章节 + 生成物来源 + 历史例外”的全量规范，导致新项目初始化即红，或把“配置缺失”和“文档不合规”混成同一个失败码。
- 一句话结论：文档检查器先做“配置单一来源 + 初始化自洽 + 输入错误与内容错误分离 + 链接检查先剥代码块与行内代码”的最小闭环，章节/生成物/例外检查按真实痛点后补，并明确写出当前子集边界。
- 证据：空清单、坏配置、越界/缺失/非 Markdown、9 项元数据缺失/空、三组枚举、日期、版本占位、废弃替代、断链、代码块示例、百分比编码、空目标分别有正反例；基线 `a4df2c2` 上整组测试红（exit 1、pass 0），实现后 `tests/doc-system.test.ts` 38 条全绿、`npm run check` 536 条全绿；init 生成物在全新目录立刻通过自身检查且二次运行幂等。
- 适用范围：仓库内长期维护的 Markdown（设计/运行手册/契约/索引）需要机器可检查元数据与引用的项目，尤其是先小步接入、后续按需扩展规则的单人 + agent 场景。
- 失效条件：已有成熟文档平台提供元数据/引用校验；或文档极少（一两篇）、维护检查器成本高于收益；或团队要求一开始就强制章节结构（此时需要完整检查器而非 v1 子集）。
- 复核日期：2027-05-01
