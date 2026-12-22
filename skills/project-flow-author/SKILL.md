---
name: project-flow-author
description: "Astra 作者席工作法：在 lead 已批准范围内，以任务包 JSON 为机器事实唯一来源，对照当前源码、schema、help 与测试起草和核对正式任务书；核对 authoring 声明与 canonical 联合摘要，执行只读自检后交 lead 审签。不替代 lead 审签、独立审计、gate 或 builder/auditor 的角色与权限，也不直接改实现。"
license: MIT
metadata:
  version: "0.1.0"
---

# Project Flow 作者席工作法（Astra）

本手册是 **Astra 作者席** 的写作工作法：把已批准的工作写成可执行的任务包与任务书，并用运行过的命令自检后交给 lead。它不是执行授权、签发记录、验收结论或独立审计。

## 1. 边界：是工作法，不是角色权限或签发

- 作者席只起草和核对合同：任务包 JSON、任务书、作者自检清单记录；**不直接改实现**（不改运行时代码、测试实现），不写 builder 交付回执，不代替 lead 审签。
- 本手册**不替代 lead 审签、独立审计、gate**，也不替代或改变 builder / auditor / reviewer / ops 的角色与权限。
- 作者席不自行签发、不派工、不运行 gate、不合并、不 push；签发、提交固定基线与派工由 lead 做。只有 lead 审签并冻结 setup 后，builder 才能按任务书施工。
- 若一条验收判据要求修改源码或测试，它属于可实现任务，只能派给 `builder` / `ops`（且写集在 `allowed_paths` 内）；不得把它派给只读的 reviewer / auditor。若只是评审，改写为只读回执、只读检查与证据。
- 可发现入口：`skills/project-flow-author/SKILL.md`（本手册）；可勾选自检清单：`skills/project-flow-author/references/author-checklist.md`。`AGENTS.md` 与 `skills/project-flow/SKILL.md` 只增加指向本手册的引用，不改变原角色权限。

## 2. 当前源码事实（以源码、help 与测试为准）

### 2.1 `authoring` 声明（PF-AUTHOR-01A，可选）

`src/core/authoring.ts` 的 `parseAuthoringShape`、`assertAuthoringDeclaration`、`validateAuthoring` 定义并校验现行声明：

- 字段：`authoring.seat`、`authoring.output_ref`、`authoring.content_sha256`，以及可选 `authoring.waiver.approval_ref` / `waiver.reason` / `waiver.substitute`（要求时三者都必须非空）。
- `seat` 必须恰为 `Astra`，或有 `waiver` 时恰为 `waiver.substitute`；`output_ref` 恰为三段 `<session>/<id>/v<正整数>`，第二段必须等于任务包 `id`，第三段必须等于 `v<plan_version>`；`content_sha256` 必须是 64 位小写十六进制。
- **现行 `validateAuthoring` 只证明声明形状与包内绑定**：它不读导出的原稿/原件，不重算 `content_sha256`，不证明来源或身份。`brief` / `dispatch` / `run` 的 CLI 入口当前传 `requireDeclaration: false`，`authoring` 是可选声明，**不是自动强制或来源证明**。
- **PF-AUTHOR-01B 仍未实现**：强制缺失声明、读取导出原稿、重算摘要与真实性核验都不在当前能力内；不得在任何任务书、提示或摘要中声称 PF-AUTHOR-01B 已完成、已自动强制或可自动签发。

### 2.2 canonical 联合摘要与 planning-only 摘要

- **canonical 联合摘要**使用 `src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(raw, book)`：解析任务 JSON，删去 `task.authoring.content_sha256`（若存在还删 `dispatch_contract.seal_sha256`）；要求任务书是精确 LF 文本、以 `---` 开始的前置 frontmatter 中恰有一行合法 `content_sha256` 摘要行（`  content_sha256: <64 hex>` 且父块是 `authoring:`，或顶层一行），删该行取 body；最后对 `JSON.stringify([ordered(task), body])` 求 sha256。它不 trim、不规范化输入；CRLF、混合换行、BOM、重复或位置歧义的摘要行必须拒绝。任务 JSON 的 `authoring.content_sha256` 与任务书里的摘要行必须都等于这个两两摘要。
- **`canonicalPlanningPackageDigest(raw)` 只是 planning-only 自摘要**（源码注释原文：“12/15 planning self-digest only. Never used as authoritative 01B evidence.”）：它只规范化并哈希任务 JSON，删掉其中的 `authoring.content_sha256`，不包含任务书正文。**它不是联合摘要，不是权威绑定或来源证明，不能用来冒充或替换 `canonicalAuthoringTaskBookDigest` 的结果。**
- `checkSyntheticAuthoringSource(raw, catalogue, taskBook?)` 只做 `synthetic-only` 的内存合成目录检查，每条决定都带 `releaseAuthorized: false`；它不能证明输入真实性，也不是生产来源证明，不代表已经自动强制。
- 既有测试 `tests/authoring-source-evidence.test.ts` 锁定上述边界：`canonicalPlanningPackageDigest` 的跨语言向量、历史 `PF-AUTHOR-01A` 与 `PF-AUTHOR-01A-AUD` 两对声明摘要重算、只删除指定的自引与一行摘要、拒绝 CRLF/混合换行/歧义摘要，以及 “planning-only digest cannot impersonate an authoritative bound pair”。运行 `node --test tests/authoring-source-evidence.test.ts` 读回当前结果。

核对 canonical 联合摘要的完整只读命令（在仓库根运行，两个参数依次是任务包 JSON 与任务书；期望 exit 0 且 `equal:true`）：

```bash
node --input-type=module -e "import {readFileSync} from 'node:fs'; import {canonicalAuthoringTaskBookDigest} from './src/core/authoring-source-evidence.ts'; const raw=readFileSync(process.argv[1],'utf8'); const book=readFileSync(process.argv[2],'utf8'); const declared=JSON.parse(raw).authoring.content_sha256; const actual=canonicalAuthoringTaskBookDigest(raw,book); console.log(JSON.stringify({actual,declared,equal:actual===declared})); process.exit(actual===declared?0:1);" docs/engineering/tasks/<ID>.task.json docs/engineering/tasks/任务书-<ID>.md
```

## 3. 作者流程（六步，必须按序）

每一步都是“已批准范围 → 核当前源码 → JSON 单一事实源 → 摘要/绑定 → 只读自检 → 交 lead 审签”的一环，不能跳步或口头替代。

1. **已批准范围**：读 lead 批准的范围与冻结基线（OID 写全），读任务包 JSON 和正式任务书；逐项确认 `id`、`role`、`allowed_paths`、`forbidden_paths`、`criteria`、`non_goals`、`delivery`/`estimate`。无批准、范围冲突、基线不清即停，不猜。
2. **核对当前源码 / schema / help / 测试**：打开当前 `src/core/authoring.ts`、`src/core/authoring-source-evidence.ts`、`src/core/task-package.ts`、`src/core/brief.ts`、`src/commands/brief.ts` 与 `tests/authoring-source-evidence.test.ts`；运行 `node src/cli.ts help` 与 `node src/cli.ts task validate --task=<file> --json` 读回当前命令、字段与退出码。旧文档与源码/测试冲突时以当前源码、help 与测试为准，并把冲突记入草稿。
3. **任务包 JSON 是唯一机器事实源**：所有判据、写集、角色、预算与 authoring 字段先改 JSON，再用 `node src/cli.ts brief --task=<file> --out=<scratch-file> --force` 渲染到仓库外或忽略的 scratch 文件，读回渲染结果逐条比对。**禁止用 lead 摘要（或压缩提示）替代任务包/任务书**：摘要只是指路，遗漏任何明示条件（例如漏写 C1）即返回任务包与正式任务书；不得按摘要删改判据。正式任务书必须由 JSON 渲染而来，不手写第二份互相矛盾的副本。
4. **核 authoring 绑定与 canonical 联合摘要**：核对 `output_ref` 三段与 `id`/`plan_version` 一致、`content_sha256` 为 64 位小写 hex；运行 §2.2 的 `canonicalAuthoringTaskBookDigest` 命令，要求 `equal:true` 且 exit 0，并确认任务书前置的 `authoring.content_sha256` 与声明相同。任何不等、异常或歧义（CRLF、重复摘要行、v1 对 v3）都停止并交回作者修正；不签、不派工。
5. **只读自检**：按 `skills/project-flow-author/references/author-checklist.md` 逐项运行命令并读回：`node src/cli.ts task validate --task=<file> --json`（期望 exit 0、`ok:true`、`errors:[]`）、brief 重渲染读回、canonical 摘要 `equal:true`、当前测试 / `npm run docs:check`（以及任务判据要求的 `npm run typecheck`、`npm run check`、先红后绿）。记录 cwd、完整命令、exit code、关键输出、产物与未验证项。
- **文档影响交叉核对**：任务包 `doc_impact` 的每个 `update` 路径都必须同时出现在任务书 `## Document impact`、回执 `## 变更文件` 和实际 diff；缺失声明只提醒补写，声明了却未实际改动由 DOC-01 报错，未声明或未自动强制不等于可以省略。
6. **交 lead 审签**：把任务包 JSON、由 JSON 渲染出的正式任务书、自检记录、未验证与未决事项完整交回 lead。lead 复核范围、路径、判据、依赖，提交并签发；lead 另行冻结 setup 后 builder 才可开工。作者不签发、不派工、不跑 gate、不把自述当独立审计。

### 3.1 明令禁止

- 禁止用 lead 摘要或压缩提示替代任务包 JSON 或正式任务书；摘要漏掉任何判据（例如漏写 C1）时不得开工，必须补齐并回到 JSON 与正式任务书。
- 禁止漏写任何任务包已列出的条件（C1、C2……全部）或把未批准的条件添进任务书；`check-return` 的 CR-02 与 DOC-01 会按任务 id 和文档影响逐条核对。
- 禁止声称当前已自动强制作者声明或 PF-AUTHOR-01B 已完成。
- 禁止把只读 reviewer/auditor 派去写源码或测试。

## 4. 每条判据的执行路线（必须写全）

任务书/任务包的每条验收判据（C1、C2……）都必须给出下列执行路线；缺一项判为不可执行，不得签发。

| 路线项 | 必须写什么 | 反例（禁止） |
|---|---|---|
| 角色 | 执行角色（builder / auditor / reviewer / ops）与权限（只读或可写）；与任务包 `role` 一致 | 给只读 reviewer 派写入判据 |
| 工具 | 使用的 CLI、Node 测试、git、文件读取等具体工具 | “跑测试看看” |
| 工作目录 | cwd 的绝对路径，或明确的“仓库根”并给定位命令（如 `git rev-parse --show-toplevel`） | 让读者猜 cwd |
| 输入 | 精确文件路径、JSON 字段、冻结输入或环境前置 | “现有数据” |
| 精确命令或发现命令的方法 | 可直接复制运行的完整命令；当前不知道命令时，写清从哪个 help/源码符号/测试发现（例如 `node src/cli.ts help`、读 `src/commands/brief.ts`），以及缺少哪个前置就停 | 编造 flag、只写“见脚本” |
| 预期退出码 | 每条命令期望的 exit code（如 0；负例期望非 0）；以及关键输出关键词/测试数 | 只写“应该通过” |
| 关键输出 | 需要保存的 stdout/stderr 片段、`ok:true`、`equal:true`、测试数 or 红转绿摘要 | 不写怎么算对 |
| 证据路径 | `docs/engineering/evidence/<ID>/C<N>.md`（或任务包指定路径） | 写“见聊天记录” |
| 失败时如何记/停 | 记录命令、cwd、exit code、stderr 摘要、停在哪一步并报 lead；不得降级为口述 | 失败后静默跳过 |

**每条判据的执行路线模板**（把尖括号替换为实值）：

```text
- 判据：C<N>
- 执行角色：<角色与只读/可写>
- 工具：<node --test / node src/cli.ts / git / 文件读取>
- 工作目录：<绝对 cwd，或仓库根 + `git rev-parse --show-toplevel`>
- 输入：<任务包 JSON / 任务书 / 源码 / 文件>
- 精确命令或发现方法：<完整命令；未知时写 `node src/cli.ts help` 或源码/测试定位，以及缺前置时的停点>
- 预期退出码：<0 | 非 0，以及关键输出>
- 关键输出：<ok:true / equal:true / N tests passed / 具体字段>
- 证据路径：docs/engineering/evidence/<ID>/C<N>.md
- 失败时如何记/停：<记录 exit code 与关键输出到证据，停报 lead，不以口述代替>
```

**发现命令的方法**：先跑 `node src/cli.ts help` 看已注册命令与 flag；需要字段/路径合同时读 `src/core/task-package.ts`、`src/core/authoring.ts`、`src/core/authoring-source-evidence.ts`、`src/core/brief.ts`、`src/commands/brief.ts` 当前源码；需要行为样例时读对应 `tests/*.test.ts`。若找不到命令、flag 或所需前置文件，写明“无法确认、缺少哪个前置、已停报 lead”，不得猜命令或把未运行写成通过。

## 5. 工具计划表（必须执行与可选建议分开）

### 5.1 必须执行（must）

| 步骤 | 执行角色 | 工具 | 精确命令或来源 | 只读/写入 | 产物 | 失败处理 |
|---|---|---|---|---|---|---|
| M1 合同与范围 | Astra 作者 | git、读文件 | `git rev-parse --show-toplevel`；`git status --porcelain`；读任务包 JSON、正式任务书与 required_reading | 只读 | 范围/角色/写集/判据/预算核对 | 无批准、缺字段、基线或路径不清 → 停报 lead |
| M2 核源码/help/测试 | Astra 作者 | node、读文件 | `node src/cli.ts help`；读 `src/core/authoring.ts`、`src/core/authoring-source-evidence.ts`、`src/core/task-package.ts`、`src/core/brief.ts`、`src/commands/brief.ts`、`tests/authoring-source-evidence.test.ts`；`node --test tests/authoring-source-evidence.test.ts` | 只读 | 当前符号、字段、边界与退出码结论 | 命令失败或符号不存在 → 记录 exit 与输出；不把旧文档当权威，停报或修正 |
| M3 由 JSON 渲染任务书 | Astra 作者 | node CLI | `node src/cli.ts brief --task=<task.json> --role-card=<role-card.md> --out=<scratch-file> --force`，随后读回 `<scratch-file>` | 写 scratch/授权文书 | JSON 渲染出的任务书草案与读回比较 | 非 0 / `BriefInputError` → 修 JSON；缺角色卡或前置 → 停报 lead；不手改另一份 |
| M4 只读结构校验 | Astra 作者 | node CLI | `node src/cli.ts task validate --task=<file> --json` | 只读 | `ok:true`、`errors:[]` 或 findings | 非 0 findings 或 exit ≠0 → 修 JSON/任务书，仍失败停报 |
| M5 authoring 绑定与 canonical 摘要 | Astra 作者 | node | §2.2 的 `canonicalAuthoringTaskBookDigest` 完整核对命令；并用 `task validate` 回读声明字段 | 只读 | `{actual, declared, equal:true}` 与 exit 0 | `equal:false` / 异常 / 版本或摘要行歧义 → 停，不回写单边、不签发 |
| M6 文档与测试只读自检 | Astra 作者（测试执行按合同角色） | node/npm | `npm run docs:check`；任务判据要求的 `node --test tests/<file>.test.ts`、`npm run typecheck`、`npm run check`；先红后绿保留两次输出 | 只读 | exit code、测试数、读回摘要 | 非 0 → 原样记录、修复后同命令重跑；仍失败停报并写未验证 |
| M7 自检清单与交回 | Astra 作者 | 读回/交付 | 逐项使用 `skills/project-flow-author/references/author-checklist.md`；按任务合同运行 `node src/cli.ts check-return --task <task.json> --receipt <receipt> --repo . --base <S> --json`（由合同角色执行）；把记录交 lead | 只读 + 写入授权记录 | 勾选记录、命令证据、未验证与未决 → lead 审签 | 任一未验证 → 写入未验证并停；不自行签发、不跑 gate |

### 5.2 可选建议（optional，不是放行条件）

| 步骤 | 执行角色 | 工具 | 精确命令或来源 | 只读/写入 | 产物 | 失败处理 |
|---|---|---|---|---|---|---|
| O1 符号快速定位 | Astra 作者 | rg / 读文件 | `rg -n "validateAuthoring|canonicalAuthoringTaskBookDigest|canonicalPlanningPackageDigest" src tests`（或编辑器搜索） | 只读 | 当前定义与测试位置 | 搜不到 → 回 M2 读源码确认，不猜存在性 |
| O2 渲染差异读回 | Astra 作者 | diff/git | `git diff --no-index -- <scratch-file> <正式任务书>`（有差异时 exit 1，是提示不是失败） | 只读 | 渲染与现行任务书的差异 | 差异非预期 → 回 M3 由 JSON 重新渲染，不手改单边 |
| O3 任务状态只读查看 | Astra 作者 | node CLI | `node src/cli.ts auto status --json`（只读；不执行 `auto next`/`gate`） | 只读 | 当前阶段提示，仅作参考 | 状态与合同不一致 → 报 lead，不以自动状态替代 task JSON |

无论可选步骤结果如何，M1–M7 都必须执行并留证。失败记录必须包含 cwd、完整命令、exit code、关键输出与停点；未运行的项写“未验证”，不得写成通过。

## 6. 冻结长夹具或验证器（必须）

凡判据依赖长脚本、长 JSON/目录夹具或需要逐字一致的验证器（经验阈值：超过约 20 行、含嵌套数据或批量表、难以逐字手抄），必须把它冻结为只读输入文件。**禁止把长脚本全文或它的“摘要”贴进任务书让人手抄**；任务书只写冻结记录并链接该文件。记录必须包含：

- **路径**：冻结文件的仓库相对路径（提交到基线、只读，读者不得改写）；
- **sha256**：该文件原始字节的 64 位小写十六进制摘要；
- **完整调用命令**：从写明的 cwd 可整段复制的 argv（含解释器与全部参数），不写省略号；
- **验证范围**：该输入在该命令下证明哪些判据、期望 exit code 与关键输出；
- **不验证范围**：它不覆盖的环境、来源真实性、性能或其他版本。

冻结输入被当作只读：运行前用 `shasum -a 256 <frozen-path>` 与记录对账，sha256 不符立即停；运行后把 sha256、完整命令、exit code 与关键输出写入证据。若书里只写“长脚本见摘要”或省略正文，判为没有可执行的验证路线，不得签发。短到可完整内联且无需手抄的命令（例如 §2.2 的 canonical 摘要核对）可以直接给出完整命令；本任务不需要冻结长脚本。

## 7. 真实教训正反例（七个）

以下七例来自任务书/派工/回执核对中的真实高频失误。每例都写“错在哪 / 怎么改 / 机检或门”。

### 例 1：借用旧任务的证据目录，任务 id 不符

- **错在哪**：新任务 `ID-B` 的回执引用了上一任务的证据目录 `docs/engineering/evidence/<旧任务ID>/C1.md`，或把旧证据改个标题继续用；目录名的任务 id 与当前任务不符，当前 `allowed_paths` 只授权 `docs/engineering/evidence/<当前ID>/**`。即使正文写对了任务名，证据实际落在旧目录也会越出写集/污染旧记录。
- **怎么改**：把新证据写到 `docs/engineering/evidence/<当前ID>/C<N>.md` 并重新运行命令生成真实输出；任务包/任务书/回执里的全部路径改成当前任务目录，不复制旧目录、不改旧证据。
- **机检/门**：`node src/cli.ts task validate --task=<file> --json` 核对证据/回执与任务 id 的绑定；`check-return --base <S>` 的 CR-04/CR-12 报未声明或越界实际路径；`git diff --name-status --no-renames <S>` 核对目录；lead 审签与 gate 前读回。

### 例 2：output_ref 的版本段与 plan_version 不一致（v1 对 v3）

- **错在哪**：任务包 `plan_version: 3`，但 `authoring.output_ref` 还是从上一版复制的 `astra-01/<ID>/v1`；第三段没有跟着 plan_version 走。或者改了 `output_ref` 却漏改任务书前置摘要与 `content_sha256`，两边不再是同一对字节。
- **怎么改**：`output_ref` 固定三段 `<session>/<id>/v<正整数>`，第三段必须等于 `v<plan_version>`（`v3` 配 `plan_version: 3`），第二段等于任务 id；改版本时把 `plan_version`、`output_ref`、任务书与 `authoring.content_sha256` 一起更新，重新渲染任务书并重算 canonical 联合摘要。
- **机检/门**：`node src/cli.ts task validate --task=<file> --json` 与 `brief` 的 authoring 形状校验会报出字段（`authoring.output_ref`）；§2.2 的 `canonicalAuthoringTaskBookDigest` 回读 `equal:true` 才能通过；`tests/authoring-source-evidence.test.ts` 有 `output_ref` 版本不匹配的合成反例。

### 例 3：书里说 3 个文件，而允许路径/实际写集是 4 个文件

- **错在哪**：任务书摘要或回执正文写“改动 3 个文件”，但 `allowed_paths` 列了 4 个文件、`git diff --name-status --no-renames <S>` 与回执 `## 变更文件` 实际也是 4 个。数字与清单互相矛盾，说明摘要盖住了真实写集或有一个文件未核对。
- **怎么改**：以任务包 `allowed_paths` 与实际 diff 为准；逐路径对齐 `## 变更文件`（一行一个反引号包裹的仓库相对普通文件），把书内数字改为实际的 4 个文件，并确认每个变更都在 allowed_paths 且不在 forbidden_paths。未实际改动的路径不要列入。DOC-01 要求任务包 `doc_impact.update` 的每个路径也必须在清单中逐一出现。
- **机检/门**：`git diff --name-status --no-renames <S>` 与 `git status --porcelain` 读回实际写集；`check-return --base <S> --json` 的 CR-04/CR-12/DOC-01 核对声明与实际；lead 审签复核；`node src/cli.ts task validate --task=<file> --json` 核对路径合同。

### 例 4：给只读 reviewer / auditor 派写入源码或测试的判据

- **错在哪**：任务包 `role` 是只读的 `auditor` 或 `reviewer`，判据却要求“在 `src/` 增加实现并补 `tests/` 单测”，或者把 `src/**`、`tests/**` 写进 `allowed_paths`。只读角色不能改仓库；只读槽位只能读证据/回执和给结论，不是实现者。
- **怎么改**：若确实需要实现，把任务角色改为可写的 `builder` 或 `ops`，由 lead 分派并在其 `allowed_paths` 内实施；若保持只读审计/评审，把判据改写为只读检查（读文件、运行已有只读测试、记录命令与 exit code、给出 `ACCEPTED` / `CHANGES_REQUESTED` / `BLOCKED`），`allowed_paths` 只保留自己的回执/证据路径，不写源码或测试。不得用口头约定绕过角色限制。
- **机检/门**：`node src/cli.ts task validate --task=<file> --json` 的角色路径合同报 `ROLE_READ_ONLY_PATH` / `CROSS_ROLE_WRITE_PATH`；`dispatch`/`run` 解析同一合同会拒绝；`check-return` CR-04 与实际 diff 也会暴露越界写入；lead 审签。

### 例 5：lead 自写压缩提示漏掉任务包 C1

- **错在哪**：lead 自己写了一条很短的“压缩提示”（如“把角色书和测试写好即可”），漏掉任务包明确列出的 C1（frontmatter、角色书边界、两处可发现引用等）。builder 只看这条提示就会漏交 C1，回执缺 C1 或缺少必需引用，最终 `check-return` CR-02 报未覆盖判据、验收失败。
- **怎么改**：任务包 JSON 与正式任务书才是完整合同，lead 的压缩提示只是指针。开工前逐条比对任务包 `criteria`（C1–C6 每条），发现摘要漏项立即报 lead 重发完整派工并在自检中按任务包逐条留证；绝不按摘要缩减范围。回执逐条写 C1 的判据结论与证据，任务书保留必改文档与路径。
- **机检/门**：`check-return` 的 CR-02 要求每个 criterion id 都出现在回执正文（C1 不可缺）；DOC-01 按任务包 `doc_impact.update` 逐路径核对；测试与 `task validate` 对照任务包；lead 在审签/复核时逐条核对判据与文件引用。

### 例 6：把 planning-only 摘要说成当前联合摘要或权威绑定

- **错在哪**：把 `canonicalPlanningPackageDigest(raw)` 的结果填进 `authoring.content_sha256`，或在任务书/回执里把“planning self-digest”称为联合摘要或权威绑定。它只哈希任务 JSON、不包含任务书正文，改任务书一个字也不会变；源码注释明说 “planning self-digest only. Never used as authoritative 01B evidence.” 这不诚实地夸大了当前 authoring 能力。
- **怎么改**：联合摘要是 `canonicalAuthoringTaskBookDigest(raw, book)` 的两两结果；任务 JSON 的 `authoring.content_sha256` 与任务书前置的唯一摘要行都写同一个值。表述上保留边界：当前 `validateAuthoring` 只验声明形状与包内绑定，不证明来源；planning-only 摘要只用于 planning 自证，不是权威绑定，不声称 PF-AUTHOR-01B 或自动强制已完成。
- **机检/门**：运行 §2.2 的摘要命令必须 `equal:true`；`node --test tests/authoring-source-evidence.test.ts` 包含 planning-only 不能冒充权威成对摘要的用例及历史成对摘要向量；`checkSyntheticAuthoringSource` 的合成检查会对摘要不符返回 `digest-mismatch`；lead 审签核对措辞。

### 例 7：把长脚本摘要冒充全文

- **错在哪**：任务书写“验证脚本见摘要：遍历目录并检查 original/issuance/waiver…”或贴了截断的脚本/省略号，把摘要当成全文交给 builder 手抄重写。手抄会改变字节与语义，无法复现，也不是冻结输入；没有路径、sha256、完整调用命令、验证范围和不验证范围。
- **怎么改**：把长脚本/夹具冻结为只读输入文件（例如任务包证据或仓库既有路径），在任务书里写路径、原字节 `sha256`、从仓库根可整段复制的完整调用命令、验证范围与不验证范围；需要时读回文件本身，不把摘要伪装成全文。builder 运行前核对 sha256，不符就停；运行后记录命令、exit code 与输出。
- **机检/门**：审签前读冻结文件并复算 `shasum -a 256 <frozen-path>` 对照记录；`git diff --name-status --no-renames <S>`/`git diff --check <S>` 确认冻结文件未被改；`check-return` CR-05 检查回执引用的文件存在；测试/任务书审阅检查长脚本是否只给摘要而缺冻结记录。

## 8. 自检、交回与停止点

- **作者自检必须是运行命令并读回**：证据里写 cwd、完整命令、exit code、关键 stdout/stderr 与产物读回；不得以口头声明（“我检查过”“应该通过”）替代。
- 最低自检：`node src/cli.ts task validate --task=<file> --json` exit 0；`brief` 重渲染后读回一致；canonical 摘要 `equal:true`；`docs:check` 与任务判据要求的测试、`typecheck`、`npm run check` 有记录；`skills/project-flow-author/references/author-checklist.md` 可勾。
- **停止并报 lead**：基线、摘要、权限、预算或依赖不明；`authoring` 绑定或 canonical 摘要不一致；判据命令不存在或前置缺失（记录缺哪个前置并写未验证，不猜命令）；需要越界写、联网、真实模型调用或凭据；只读角色被派写入。
- **交回内容**：任务包 JSON、由 JSON 渲染的正式任务书、自检记录与未验证/未决。lead 复核并签发后 builder 才开工；作者不签发、不运行 gate、不 push、不代替独立审计。
