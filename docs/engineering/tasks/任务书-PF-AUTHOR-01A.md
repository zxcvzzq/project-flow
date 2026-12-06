---
title: PF-AUTHOR-01A 起草来源合同：authoring 解析、语义核验与三入口前置校验
doc_type: task
status: PREPARED
author: MiniMax M4 via CodeBuddy
owner: builder-dsh-deepseek
reviewer: lead
risk: L2
plan_version: 1
verified_against: 4eeaac54e1d9cf75d47110ed48b2e09b88be9991
authoring:
  seat: MiniMax M4 via CodeBuddy
  output_ref: 01a24bdf-9968-7c05-bdbe-303b32d64abf/PF-AUTHOR-01A/v1
  content_sha256: d8187d9b228360ddf8256e1210ddc44d08f7457f9ba94fa45c137828a3ac28db
  waiver:
    approval_ref: owner-msg-2026-12-06-m28950-m28954
    reason: Astra 额度至 2026-12-10 不可用；负责人 2026-12-06 授权在 Astra 恢复前用 MiniMax M4 试起草。
    substitute: MiniMax M4 via CodeBuddy
---

# PF-AUTHOR-01A 起草来源合同：authoring 解析、语义核验与三入口前置校验

## 起草、审签与派单

**本任务包与本任务书由 MiniMax M4（经 CodeBuddy）起草，不是 Astra 起草。** Astra 额度到 2026-12-10 不可用；负责人于 2026-12-06 授权在 Astra 恢复前用 MiniMax M4 试起草与审核。该授权的仓库内落点是计划 57 §2.1（“2026-12-06 负责人授权在 Astra 额度恢复前用 MiniMax M4 试起草/审核；替代起草必须写 waiver，`lead` 审签，未追认不得写成 Astra 起草”）与 §2.3 末条（“后续用 MiniMax M4 试起草 `PF-AUTHOR-01A`”），提交 `4eeaac54e1d9cf75d47110ed48b2e09b88be9991`；负责人当日的消息原文为“要不用minimax试试”“起草”。

因此本包带 waiver：

| 字段 | 值 |
|---|---|
| `authoring.seat` | `MiniMax M4 via CodeBuddy` |
| `authoring.waiver.substitute` | `MiniMax M4 via CodeBuddy`（与 seat 逐字相等） |
| `authoring.waiver.reason` | Astra 额度至 2026-12-10 不可用；负责人 2026-12-06 授权试起草 |
| `authoring.waiver.approval_ref` | `owner-msg-2026-12-06-m28950-m28954`（负责人当日“要不用minimax试试”“起草”两条消息的 ref；仓库内落点为计划 57 §2.1/§2.3 与提交 `4eeaac5`） |
| `authoring.content_sha256` | 见 front matter；由 lead 按下方算法计算，正文不重复该值以避免自引用 |
| `authoring.output_ref` | `01a24bdf-9968-7c05-bdbe-303b32d64abf/PF-AUTHOR-01A/v1`；首段取自起草会话 trace 的 `sessionId`，后两段等于包 `id` 与 `plan_version` |

摘要算法（01A 只核验形状，01B 必须按同一算法重算并比对）：令 P 为任务包 JSON 删除 `authoring.content_sha256`（以及 `dispatch_contract.seal_sha256`，若存在）后的对象，B 为任务书删除首个 front matter `content_sha256:` 行后的全文；对 UTF-8 字节串 `JSON.stringify([P,B])` 计算 SHA-256，对象键递归按字典序、无多余空白。起草会话 trace：`/Users/zhuzhaoqi/.codebuddy/traces/71844/trace_97d2593ac7de40cdbb8c239f25e82600.jsonl`，首条记录含该 `sessionId`。本包未导出会话原件，也未把该摘要当作身份或密码学证明。

`lead` 审核范围、路径、判据与依赖后签发；起草席不实现、不审计、不签发。独立审计席由 lead 另行指定，且不得是本包起草席。

## 依赖与基线

- 起草时仓库 HEAD 为 `4eeaac54e1d9cf75d47110ed48b2e09b88be9991`，工作树干净（`git status --porcelain` 无输出）。起草开始时观测到的 HEAD 为 `537a74a0caafbf80e395ce9c221b69f282d4446f`，其间仓库前进了 `4eeaac5 chore(pf): replace GLM routing with MiniMax M4 drafting and review`；本包绑定后者。
- `PF-RUN-TIMEOUT-01` 已接收（计划 57 §2.2，裁决 `docs/engineering/review/审查-PF-RUN-TIMEOUT-01-2026-12-06.md`），因此本包可以改 `src/commands/run.ts`；先前草案中“该包获接收前不改 run.ts”的红线不再适用。
- 计划 57 §2.2 的包状态表仍写 `PF-AUTHOR-01`“待起草；Astra 额度到 2026-12-10，若用 qwen 替代须负责人追认”，与 §2.1、§2.3 的 MiniMax M4 授权不一致。本包按 §2.1、§2.3 起草，并把该不一致列入待决。

## 分包决定

完整 `PF-AUTHOR-01`（v2 草案）范围包含：字段与摘要字节契约、离线原件导出核验、任务书与包的双向一致性、缺来源强制拒绝、提示词与台账中的来源呈现、旧包补录流程。按一个 builder 批次必须落在执行器单次上限内（`models.json` 中 `dsh`、`agy-build` 的 `timeoutMs` 均为 `1800000`，即 30 分钟）的要求，完整范围无法在单批次内完成，因此拆分：

- **PF-AUTHOR-01A（本包）**：authoring 字段的解析与形状校验、语义核验模块、三入口共享前置校验、负例矩阵、文档与回执。
- **PF-AUTHOR-01B（后续，未起草）**：原件导出格式与 `FLOW_HOME` 读取、`content_sha256` 重算与比对、缺 authoring 的强制拒绝与既有任务包/夹具迁移、任务书与提示词及 `agent-runs` 台账中的来源呈现、旧包重新起草或获批补录步骤。

01A 单独可交付、可独立测试，且不改变任何旧包行为。

## 字段契约（01A 冻结）

任务包顶层可选对象，缺省即旧行为：

```json
{
  "authoring": {
    "seat": "Astra",
    "output_ref": "<session>/<task-id>/v<plan_version>",
    "content_sha256": "<64 lowercase hex>",
    "waiver": {
      "approval_ref": "<single safe segment>",
      "reason": "<non-empty>",
      "substitute": "<non-empty>"
    }
  }
}
```

规则：

1. `authoring` 必须是非数组对象；`seat`、`output_ref` 为非空字符串；`content_sha256` 为 64 位小写十六进制；`waiver` 可选，出现时必须是非数组对象且三个字段均为非空字符串。任一形状错误抛 `TaskPackageError`，消息点名 `authoring.<field>`。
2. `seat` 区分大小写。`seat === "Astra"` 通过；否则必须存在 `waiver` 且 `waiver.substitute` 与 `seat` 逐字相等。`Astra` 附带 `waiver`（未使用）合法。
3. `output_ref` 必须恰为三段，以 `/` 分隔：第一段为安全单段（不含 `/`、`..`、NUL，不是绝对路径）；第二段必须等于任务包 `id`；第三段必须匹配 `v<正整数>` 且数值等于任务包 `plan_version`。包未声明 `plan_version`、或该值不是正整数时拒绝。
4. `content_sha256` 在 01A 只核验形状。**01A 不读取任何原件、不重算摘要、不比对任务书**；因此通过 01A 核验只说明字段自洽，不构成来源证明。
5. 核验由 `src/core/authoring.ts` 的同一函数提供，签名为显式策略入参：缺 `authoring` 时，`requireDeclaration=false` 返回通过（01A 三个入口用此值，旧包逐字不变），`requireDeclaration=true` 抛错（01A 只在纯函数与测试层覆盖）。

## 判据

1. **C1 · 解析与语义。** 共享解析器（`src/core/task-package.ts`）按上节规则 1 解析可选 `authoring`；`src/core/authoring.ts` 按规则 2–4 做语义核验。错误点名具体字段。无 `authoring` 的旧包解析结果、警告、渲染与 stderr 逐字不变。
2. **C2 · 三入口共用同一前置核验。** `brief`、`dispatch`、`run` 在渲染、写 `--out`、解析候选、启动执行器、写 `agent-runs.jsonl` / `quota.jsonl` 之前调用同一函数、作用于同一份已解析快照。失败抛各命令既有输入错误类型（`BriefInputError` / `DispatchInputError` / `RunInputError`），CLI 退出码 2，消息点名任务与字段，无堆栈；dispatch 失败时 `--out` 不新建、已存在文件字节不变；run 失败时假执行器未启动、台账无新增；直接函数调用、CLI 与 dry-run 一致。
3. **C3 · 负例矩阵与干净对照。** 负例：`authoring` 缺失（`requireDeclaration=true`）、`authoring` 非对象、`seat` 非 Astra 且无 waiver、`seat` 非 Astra 且 `waiver.substitute` 不等于 `seat`、waiver 缺字段或类型错、`output_ref` 段数不为三、含 `..` 或绝对路径或 NUL、第二段不等于 `id`、第三段不等于 `v<plan_version>`、包缺 `plan_version`、`content_sha256` 非 64 位小写十六进制。干净对照：Astra 无 waiver、非 Astra 加完整 waiver 且 `substitute` 等于 `seat`、Astra 附带 waiver。坏来源与其它输入错误（非法 `experience`、非法路径声明）叠加时，来源错误先返回。
4. **C4 · 回归与范围。** 差异限于 `allowed_paths`；不改 `gate.json`、`package.json`、`src/cli.ts`、任务包与任务书、计划、台账、模型配置与 MCP 服务；不新增 CLI 命令或参数；`check-return`、`gate`、`review`、`handoff`、`runs`、`auto`、`audit` 与 `dispatch_contract` 封本路径行为不变；既有失败测试不得删除、跳过或弱化。`npm run typecheck`、定向测试、`npm run check`、`npm run docs:check` 通过。
5. **C5 · 文档、交付与信任边界。** `docs/DESIGN.md` 增补字段、规则、失败语义、旧包兼容与信任边界（01A 不核验原件与摘要；缺来源强制拒绝、原件核验、摘要重算与来源呈现属 01B）。回执按 `output_schema` 十节写全；相对签发 setup 的 `check-return` 退出 0。

## 写集

| 允许路径 | 用途 |
|---|---|
| `src/core/authoring.ts` | 新增：类型、语义核验与共享入口 |
| `src/core/task-package.ts` | 可选 `authoring` 的形状解析与类型 |
| `src/core/brief.ts` | 仅把共享解析出的 `authoring` 透传到 `BriefTaskPackage`，不改渲染 |
| `src/commands/brief.ts` | 渲染与 `writeOutput` 之前的前置核验 |
| `src/commands/dispatch.ts` | 提示词渲染、角色手册读取与 `--out` 之前的前置核验 |
| `src/commands/run.ts` | 候选解析、执行器启动与台账写入之前的前置核验 |
| `tests/authoring.test.ts` | 新增：矩阵、纯函数与三入口副作用断言 |
| `tests/task-package-core.test.ts` | `authoring` 解析正反例与旧包不变断言 |
| `tests/brief.test.ts`、`tests/dispatch.test.ts`、`tests/run.test.ts` | 三入口正反例与旧包逐字不变断言 |
| `docs/DESIGN.md` | authoring 合同一节 |
| `docs/engineering/tasks/交付-PF-AUTHOR-01A.md` | builder 回执 |
| `docs/engineering/evidence/PF-AUTHOR-01A/**` | 本包实测输出 |
| `docs/engineering/experience/GEN-PF-AUTHOR-01A.md` | 有通用经验时提交脱敏提案 |

写集外只读。显式禁写：`gate.json`、`package.json`、`package-lock.json`、`src/cli.ts`、`models.json`、`models.example.json`、`src/core/models.ts`、`src/core/contract-seal.ts`、`src/core/rules.ts`、`src/commands/check-return.ts`、`src/commands/gate.ts`、`src/commands/auto.ts`、`plugin/mcp-server.mjs`、`docs/engineering/plans/**`、`docs/engineering/ledger/**`、本任务包与本任务书、`docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/quota.jsonl`、`docs/kit/**`。

## Document impact

更新 `docs/DESIGN.md`（字段、规则、失败语义、旧包兼容、01A 信任边界）。回执 `## 变更文件` 必须逐字列出 `docs/DESIGN.md`。

## 派单预算

`estimate.minutes=25`、`extensionMinutes=5`。主选 `dsh-deepseek`，回退 `agy-hydrogen-high`；两者在 `models.json` 中均已配置，且 `dsh` 与 `agy-build` 执行器的 `timeoutMs` 均为 `1800000`。不使用 CodeBuddy GLM 或任何 GLM 模型。仅配额信号触发自动回退；认证失败先修登录；其余失败停止。已有部分成果时优先恢复原会话并记录 session ID 与恢复次数。

## 验证命令与交件顺序

开工前在干净 setup 上取基线，并在同一 shell 保留：

~~~sh
export PF_AUTHOR_BASE="$(git rev-parse HEAD)"
git rev-parse HEAD
git status --short --untracked-files=all
~~~

先只加入 C3 的负例用例，在原实现上跑定向测试，记录暴露缺核验的失败断言；实现后重跑同一命令。交付前跑全量：

~~~sh
node --test tests/authoring.test.ts
node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts
npm run typecheck
npm run check
npm run docs:check
git diff --check "$PF_AUTHOR_BASE"
git diff --name-only "$PF_AUTHOR_BASE"
git status --short --untracked-files=all
~~~

交付分支收口后执行最终检查（不要在合并审计/裁决提交后以 main 重跑 builder 回执）：

~~~sh
git rev-parse HEAD
git diff --check "$PF_AUTHOR_BASE" HEAD
git diff --name-only "$PF_AUTHOR_BASE" HEAD
node src/cli.ts check-return --task=docs/engineering/tasks/PF-AUTHOR-01A.task.json --receipt=docs/engineering/tasks/交付-PF-AUTHOR-01A.md --base="$PF_AUTHOR_BASE"
~~~

## 回执

builder 在 `requireCommit=true` 合同下提交实现、测试、设计说明与 `交付-PF-AUTHOR-01A.md`，按 `output_schema.sections` 十节填写：`## 变更文件` 逐行列出仓库相对路径；`## 逐条判据结论` 分别给出 C1–C5 的证据位置；`## 验证证据` 写命令、退出码与关键输出；`## 未验证` 如实登记；`## 自决记录` 每行一项决定、原因及影响；`## 需要人工复核` 与 `## 需要决定` 无事项时写“无”。不得声称已核验原件或摘要。

## Experience

三源检索已执行 `node src/cli.ts lesson suggest --include-kit --role=builder --path=src/core/task-package.ts --limit=3 --json`，返回 `entries=[]`；另以 `--tag=authoring` 与不带 `--path` 各跑一次，仍为空。JSON 报告 `operator state=ok`（7 条）、`kit state=ok`（17 条）；项目台账 `docs/engineering/ledger/经验台账.md` 存在且可读，命令未单独回报项目台账状态字段。operator ledger: no match; project ledger: no match; generic library: no match。未注入候选。

回执 `## 经验系统交付检查` 写明采用、未采用及理由、新增情况；`## 本次发现` 有新增时按触发信号、一句话结论、证据、适用范围、失效条件、复核日期写六行 `- 字段：值`，无新增写“无新增”。通用经验另交 `GEN-PF-AUTHOR-01A.md` 脱敏提案。

## 未验证与待决

- `authoring.waiver.approval_ref` 引用的是负责人对话消息 ref 与计划 57 提交，不是独立的审批系统记录；如需更强证明，由负责人在仓库内补一条批准记录。
- `authoring.content_sha256` 由 lead 用上述算法一次性计算并回填；尚未由 01B 的实现独立重算，也未导出会话原件，因此不构成来源的密码学证明。
- `authoring.output_ref` 首段已由 CodeBuddy trace 首条记录回查为真实 `sessionId`，但该 trace 不是仓库内证据。
- 独立审计席未指定；不得由本包起草席担任。
