---
title: 交付 · PF-EFF-07 calibration challenges for audit scoring
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 8e1ad71f3e6988be95e3f85d1f7c41c56e5ffee1
---

# 交付 · PF-EFF-07 calibration challenges for audit scoring

## 一句话结果

冻结了一套盲态、确定性的审计校准集：六个案例（三个 known-bad 各含且仅含一处具体实质缺陷——R1 证据自相矛盾、R2 越界改动文件、R3 状态与未验证项矛盾；三个 clean control 无实质缺陷但带非实质干扰项）+ 机器可读 manifest + 确定性评分脚本 + 盲态协议；盲包只含统一规则块/工件/主张，答案不落在文件名、排序或元数据里；评分脚本对未知 case id、重复 finding、缺项与坏输入一律 fail closed；六案全部映射到 S1–S6 或 clean-control 期望；typecheck、951 测试、docs:check 三项质量门禁全绿，但 check-return 因任务包自身 `forbidden_paths` 里一条匹配器不支持的声明（`tests/*.test.ts`，中间通配）报唯一 error，且该文件在 forbidden_paths 内、本包无权修改——C4 的 check-return 腿未达成，已停工上报；未改任何产品代码、未 push、未跑 gate。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成：六个冻结案例（3 known-bad 各一处实质缺陷、R1/R2/R3 三种互不重复的缺陷型态；3 clean control 无实质缺陷），每个案例含自包含工件/摘录、claim、expected verdict、简短 rationale、masking note；盲包泄题扫描 0 命中、规则块/claim 块六份字节一致、文件名与排序不带答案；无真实秘密或私有数据 | `docs/engineering/evidence/PF-EFF-07/C1.md` |
| C2 | 达成：机器可读 manifest + 确定性评分脚本；报告逐案 pass/fail、sensitivity、specificity、false positives、false negatives；未知 case id / 重复 finding / 坏 JSON / 缺项 / 非法 verdict 全部 fail closed（单行错误、无堆栈、无半截报告）；双跑字节一致 | `docs/engineering/evidence/PF-EFF-07/C2.md` |
| C3 | 达成：盲态协议写明 auditor 只见工件+claim（不见 expected verdict/rationale）、scorer 见封存 findings、双冻结 auditor 分歧记录不平均（不投票、不混指标、hold 报告）；六个案例逐一映射 S3+S1 或 clean-control 期望；限制与 small-n 警告成节 | `docs/engineering/evidence/PF-EFF-07/C3.md` |
| C4 | **未达成（被任务包缺陷阻塞）**：typecheck 通过、`npm run check` 951 passed / 0 fail、`npm run docs:check` 通过——三腿达成；第四腿 check-return 对 setup 基线 4b7131b 报唯一 error：`CR-04 unsupported path declaration in forbidden_paths: tests/*.test.ts`（中间通配，PF-EFF-03 匹配器明确拒绝的形态）。该声明位于本任务包 `forbidden_paths`，而任务包在本包 forbidden_paths 内、判据禁止修改，故无法在本包内清零。回执侧规则（CR-01/02/05/06/07/08/09/11/12/13、DOC-01）全绿。零产品代码改动、未 push、未跑 gate | `docs/engineering/evidence/PF-EFF-07/C4.md` |

## 事前自检（任务书 Pre-work self-check 回答）

- Scope and permissions：改动仅落在 5 类 allowed_paths（协议文档、tests/fixtures/pf-eff-calibration/**、evidence/PF-EFF-07/**、本回执、GEN 经验文件）；forbidden_paths 零触碰（src/**、tests/*.test.ts、models.json、任务包 JSON、docs/kit/** 均未出现在 diff）；无远端操作。
- Transactions and side effects：全部为新增文件（无覆盖既有文件）；git 侧仅两次本地提交（D1 工件 8e1ad71、D2 本回执+C4），不 push、不跑 gate；评分脚本只读、不写盘、无网络/时钟/随机数。
- Idempotency and concurrency：夹具与文档内容确定；评分脚本对同一输入双跑输出 sha256 一致；本 worktree 单一写者，无并发窗口。
- Rejection paths：评分脚本对未知 case id、重复 finding、缺案、坏 JSON、非法 verdict、缺 --findings 一律单行 JSON 错误退出（六条红路全部实测）；check-return 红路 23 errors 留证；红步失败通过补全回执修复，未删任何声明来消音。
- Red lines：三条逐条核对（见自决记录末条），均未越线——盲包不编码答案（文件名/排序/元数据均不带信号，泄题扫描 0 命中）、known-bad 未被削弱（冻结工件即契约）、blind pass 前不给 auditor 看 expected verdict（盲包与封存侧构造式分离）。

## 变更文件

`docs/engineering/plans/PF-EFF-CALIBRATION.md`
`tests/fixtures/pf-eff-calibration/manifest.json`
`tests/fixtures/pf-eff-calibration/score.mjs`
`tests/fixtures/pf-eff-calibration/cases/CAL-01.md`
`tests/fixtures/pf-eff-calibration/cases/CAL-02.md`
`tests/fixtures/pf-eff-calibration/cases/CAL-03.md`
`tests/fixtures/pf-eff-calibration/cases/CAL-04.md`
`tests/fixtures/pf-eff-calibration/cases/CAL-05.md`
`tests/fixtures/pf-eff-calibration/cases/CAL-06.md`
`docs/engineering/evidence/PF-EFF-07/C1.md`
`docs/engineering/evidence/PF-EFF-07/C2.md`
`docs/engineering/evidence/PF-EFF-07/C3.md`
`docs/engineering/evidence/PF-EFF-07/C4.md`
`docs/engineering/experience/GEN-PF-EFF-07.md`
`docs/engineering/tasks/交付-PF-EFF-07.md`

## 验证证据

### 0 先红后绿：评分脚本同命令、修正输入

同一命令、同一 findings 文件，先答错一处、再修正：

先红（CAL-06 误答 `clean`，漏掉 R3 状态矛盾）：

```
$ node tests/fixtures/pf-eff-calibration/score.mjs --findings=/tmp/pf-eff07-score/red-green.json
… "allMatched": false, "falseNegatives": ["CAL-06"], "sensitivity": 0.6667 …
→ exit 1
```

后绿（同一文件把 CAL-06 改为 `defect`，其余不动）：

```
$ node tests/fixtures/pf-eff-calibration/score.mjs --findings=/tmp/pf-eff07-score/red-green.json
… "allMatched": true, "falseNegatives": [], "sensitivity": 1 …
→ exit 0
```

这是本包唯一一条同命令先红后绿的退出码证据，证明评分脚本对 known-bad 漏判（false negative，用于校准挑战即 S3 事实）真的会变红，而非只报不判。

### 1 check-return 对 setup 基线（4b7131b）

先红（草稿回执，仅 front matter + 一句话结果）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-07.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-07.md --base=4b7131b
[error] CR-02 criterion C1 does not appear in the receipt body
[error] CR-02 criterion C2 does not appear in the receipt body
[error] CR-02 criterion C3 does not appear in the receipt body
[error] CR-02 criterion C4 does not appear in the receipt body
[error] CR-04 Missing ## 变更文件 section; cannot check changed paths
[error] CR-06 No red-before-green record: need "先红" before "后绿", or exit 1 before exit 0
[error] CR-07 Missing ## 未验证 section
[error] CR-09 Missing ## 经验系统交付检查 section
[error] CR-11 Missing ## 本次发现 section
[error] CR-12 actual change not declared in ## 变更文件: `docs/engineering/evidence/PF-EFF-07/C1.md`（另 11 条同型，D1 十二文件全列）
[error] DOC-01 doc_impact update path does not appear in ## 变更文件: `docs/engineering/plans/PF-EFF-CALIBRATION.md`
[error] CR-13 missing required section ## 需要决定
errors=23 warnings=0
→ exit 1
```

补全回执后复跑（同一命令）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-07.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-07.md --base=4b7131b
Warning: task package has no experience record (candidates/rejected/added/note are all empty or missing)
[error] CR-04 unsupported path declaration in forbidden_paths: `tests/*.test.ts` (docs/engineering/tasks/交付-PF-EFF-07.md) (fix: Use an exact path, `<dir>/**`, `<dir>/*` or a trailing `*`; a middle wildcard like `tool*.ts` is never matched)
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-07.md` (docs/engineering/tasks/交付-PF-EFF-07.md:49)
errors=1 warnings=1
→ exit 1
```

解读（关键）：

- 23 errors → 1 error：回执侧规则全绿。唯一 warning 是回执自声明路径（CR-12 将回执本身排除在实际差异外，与 PF-EFF-01 同口径，属预期）。
- **唯一剩余 error 不是本回执的声明，而是任务包 `forbidden_paths` 里的 `tests/*.test.ts`**。该形态是 PF-EFF-03 匹配器（`src/core/glob.ts`）明确拒绝的"中间通配"（文档以 `src/*.ts` 为反例）：只支持精确路径、`<dir>/**`、`<dir>/*`、结尾 `*` 四种。
- 时间线：PF-EFF-03 的匹配器落地 `ba6785b`（19:32）晚于 PF-EFF-01 的 check-return（其工件提交 `2350eb0`，19:26），所以旧任务包当时能过；PF-EFF-07 的 setup 提交 `4b7131b`（20:36）在匹配器之后冻结，任务包里的 `tests/*.test.ts` 因此成为活的 CR-04 error。同形态还出现在另外 5 个任务包里（PF-EFF-01、PF-EFF-01-FIX、PF-EFF-01-FIX-AUD、PF-OBS-02S、PF-OBS-02S-FIX）。
- 该声明位于 `docs/engineering/tasks/PF-EFF-07.task.json`，该文件在本包 `forbidden_paths` 内，且判据明文"do not edit the task package, criteria or allowed_paths"、"do not delete declarations just to silence the rules"。故本执行器**停工上报，不改任务包**。C4 的 check-return 腿未达成；修复归 lead（见需要决定）。

### 2 质量门禁（C4 前三腿）

```
$ npm run typecheck
> project-flow@0.1.0 typecheck
> tsc --noEmit
→ exit 0

$ npm run check
…
ℹ tests 951
ℹ suites 0
ℹ pass 951
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
→ exit 0

$ npm run docs:check
> node scripts/check-docs.mjs
文档校验通过（启动包 v4.6，工具 0.1.0）。
→ exit 0
```

951 passed / 0 failed，≥951 达标；三腿全绿。

### 3 评分脚本红路（fail closed，全文见 C2.md）

六条无效输入各为单行 JSON 错误、无堆栈、无半截报告：缺 `--findings` / 坏 JSON / 未知 case id / 重复 finding / 缺案 / 非法 verdict。invalid-input 退出为非零（fail closed）。

### 4 夹具与边界自查

- 盲包泄题扫描：sealed 词表与 `S1`–`S6` id 在 `cases/**` 0 命中（grep 无匹配）；六个文件 governing-rules 块 sha256 前缀同为 `a9c2b04dd8c9c3e6`、claim 块同为 `df763ca325157dd2`；文件名 CAL-01…CAL-06 中性且 clean/bad 按索引交错。
- 确定性：同输入双跑 sha256 同为 `4e6ee1bda80f3d3a…`，cmp 字节一致。
- 越界自查：`git status --porcelain -uall` 全部新增文件即上列 15 项，全部在 allowed_paths 内；forbidden_paths 零改动。
- 未运行 gate（归主会话）、未 push、未改任务包/判据/allowed_paths。

## 未验证

- **C4 的 check-return 腿未达成（失败态保留）**：命令真实跑过，`errors=1 warnings=1`，唯一 error 是任务包 `forbidden_paths` 的 `tests/*.test.ts`（中间通配）被 CR-04 preflight 拒绝。不是"没跑到"而是"跑到了且被任务包自身缺陷挡住"；本包无权修改任务包，故按红线停工上报，不删声明、不改判据。修复后本回执无需改动即可复绿（回执侧规则已全绿）。
- **第二个编码者复核（second-coder pass）未跑**：六案 expected verdict 是本执行者（案例作者）的手判；独立第二人/第二模型的盲态复核未执行。任务书自检项要求声明此项——如实记为 unverified，不得视为已确认。
- **真实盲审未跑**：尚未构造真实 auditor 会话对盲包做 blind pass，"competent auditor must catch" 是设计意图而非实测；端到端配对试点属 PF-EFF-08。
- **双冻结 auditor 分歧记录流程未演练**：协议 §7 已定义，未用两个真实冻结 auditor 跑过一次分歧记录。
- **评分脚本未接入产品入口**：score.mjs 是参考实现，未被 flow run / dispatch / 审计 runner 消费（本包 non-goal）。
- **环境**：只在 macOS arm64 + Node v24 验证；Windows/Linux、其他 Node 24.x 未测。
- 以上为"未验证/未达成"而非"已排除"；status=DONE_WITH_UNVERIFIED 与本节一致。

## 自决记录

- 决定：把"governing rules（R1/R2/R3）"块做成六份盲文件**逐字节一致**，claim 块也六份一致。原因：若各案只引用与自身缺陷相关的规则，"引用了哪条规则"本身就泄露缺陷型态；统一块让规则引用不携带信号。影响：六个盲文件的规则块 sha256 前缀相同（`a9c2b04dd8c9c3e6`），已机器校验。
- 决定：案例 ID 用中性 `CAL-01`…`CAL-06` 且 clean/bad 按索引**交错**（bad 落在 02/04/06）。原因：若 known-bad 连号排前，文件名与目录排序即泄露答案。影响：盲包列表本身无信号；manifest 的 kind 字段只在封存侧。
- 决定：verdict 词表固定 `defect`/`clean` 二值，findings 合同要求每案恰好一条。原因：二值让 sensitivity/specificity 分母清晰，"每案恰好一条"把缺项也变成 fail-closed 信号而非静默按 clean 计。影响：评分脚本对缺案 fail closed（实测），不会把漏答算成通过。
- 决定：无效输入错误形态沿用仓库既有夹具约定（`self-check.mjs`）：stdout 单行 JSON `{schemaVersion:1,ok:false,error}` + 非零退出，不打堆栈。原因：与仓库 fixture 契约一致，下游可解析。影响：六条红路输出同形。
- 决定：评分脚本的 findings 样例不入库（留在 /tmp），格式只写在 manifest `scoring.findingsFormat` 与协议 §4。原因：带真实 caseId 的可运行样例会经评分报告泄露期望答案；协议文档与 manifest 是封存侧，样例入库徒增泄题面。影响：C2 证据里的输入文件全部在 /tmp/pf-eff07-score/，可复跑但不进冻结夹具。
- 决定：红线"do not let the builder or auditor see expected verdicts"里的 builder 读作**被校准交付的 builder 与一切 blind-pass 执行者**，不含 PF-EFF-07 案例作者。原因：known-bad 种子的作者必然知道哪些案是坏的，否则无法下种；红线可执行面是"盲包不编码答案 + 不削弱 known-bad + auditor 会话只进盲包"。影响：三条可执行约束全部机器校验（C1 §3/§5），解释写入协议 §3 红线注记，需 lead 知悉。
- 决定：**不动任务包，停工上报 check-return 残余 error**。原因：唯一 error 是任务包 `forbidden_paths` 里 `tests/*.test.ts`（中间通配）被 PF-EFF-03 匹配器拒绝；任务包在本包 forbidden_paths 内、判据明文禁改，且"不得删声明来消音"。影响：C4 的 check-return 腿未达成，status 维持 DONE_WITH_UNVERIFIED 并在需要决定里开一条 lead 决策项；修复后本回执无需改动即可复绿。
- 决定：按 56 计划惯例分两次本地提交（D1 工件 8e1ad71f3e6988be95e3f85d1f7c41c56e5ffee1、D2 本回执+C4），回执 verified_against 绑 D1 完整 SHA。原因：requireCommit 且回执 blob 须与提交一致；影响：审计可分别取 D1/D2 blob 核验。
- 红线自查：三条红线逐条对照——盲包不编码答案（文件名/排序/元数据泄题扫描 0 命中）、known-bad 未被削弱（六案冻结即契约，协议 §3 写明难度调整须新冻结版本）、blind pass 前 auditor 不见 expected verdict（盲包与封存侧构造式分离，协议 §3）。

## 需要人工复核

- **任务包 `forbidden_paths` 需要 lead 修一条声明**：`tests/*.test.ts` 是 PF-EFF-03 匹配器不支持的中间通配形态（同形态还出现在 PF-EFF-01、PF-EFF-01-FIX、PF-EFF-01-FIX-AUD、PF-OBS-02S、PF-OBS-02S-FIX 五个任务包）。改成受支持形态（例如枚举精确文件名，或改用 `tests/*` 语义并核对是否误伤 fixtures 子树）后复跑 check-return，预期 errors=0（回执侧已全绿，本回执无需改动）。
- lead 在最终 HEAD（D2 提交后）复跑本回执验证证据里的命令一次，确认残余 error 仅剩任务包侧那一行、warning 仅剩回执自声明那一行。
- **second-coder pass 需要 lead 指派**：独立第二人/第二模型对六案 expected verdict 做一次盲态手判复核，确认或推翻后再解冻给 PF-EFF-08；复核完成前六案只算"作者手判冻结"。
- 红线解释（builder 一词不含案例作者）需 lead 确认；若 lead 认为案例作者也不得知道答案，下种方式需改（例如第三方下种、作者只做盲包排版）。
- 本次发现 1 条六字段经验与 GEN-PF-EFF-07.md（已脱敏，仅提案）是否 `lesson add` 捕获 / 走 promote，由主会话裁定。
- gate、批次 review pack 与正式验收归主会话执行；本执行器未跑 gate、未 push。

## 需要决定

- needs: lead
- blocking: true
- question: 任务包 `docs/engineering/tasks/PF-EFF-07.task.json` 的 `forbidden_paths` 含 `tests/*.test.ts`，这是 PF-EFF-03 匹配器不支持的中间通配形态，导致 check-return 恒定报一条 CR-04 error，C4 的 "errors=0" 无法达成。是否授权修改该任务包声明以清除这条 error？
- options: 一，授权把 `tests/*.test.ts` 改成受支持形态（如逐个列出 `tests/*.test.ts` 文件的精确路径，或改用 `tests/*` 并核对不误伤 fixtures 子树），随后复跑 check-return 收绿；二，保留该声明，接受 C4 未达成并把该形态作为已知任务包缺陷记入台账，后续批次统一清理六个同型任务包；三，把 CR-04 对 forbidden_paths 的 preflight 降级为 warning（改产品代码，PF-EFF-03 语义变更，影响面更大）。
- recommendation: 选一（就地改成受支持形态），理由是该声明本意是"禁改测试文件"，语义可用精确路径或 `tests/*` 表达，不损失约束力；且 PF-EFF-07 的回执侧已全绿，修完即可复绿。若 lead 倾向统一治理，则选二并在同一决定里点名六个同型任务包的清理批次。
- consequence: 选一后 C4 达成、本任务可进入验收；选二则 C4 记为未达成（阻塞项挂账），PF-EFF-08 取用本校准集不受影响（夹具与协议已冻结），但"check-return errors=0"作为交付门槛在这批任务上失守，后续每包都会重复撞同一堵墙；选三会改变 PF-EFF-03 冻结的匹配语义，需单独走变更与回归，不建议为单条声明这么做。

## 派单预算

- Effective minutes: 60；Extension minutes: 30；Source: package；Confidence: medium；Basis: Six small cases plus one scoring script and one protocol; MiMo Pro is the owner-selected builder trial. No product code.
- Primary: mimo-pro；Fallback identities: mimo-flash；Agent / model / effort: unknown / unknown / null；Calls / tokens: unknown / unknown。
- requireCommit: true（已满足：D1 8e1ad71f3e6988be95e3f85d1f7c41c56e5ffee1 含全部工件，D2 提交含本回执）；checkReturn: true（对基线 4b7131b 复跑：回执侧全绿、残余 1 error 来自任务包声明，见验证证据；errors=0 未达成）；delivery.base: HEAD = 4b7131b（启动 setup 提交）。
- 本执行器为 DSH 外部派发 builder 会话；未改派单配置、未自跑 gate。

## 经验系统交付检查

- 三源检索结论：`lesson suggest --include-kit --role=builder --json` → `entries: []`（operator ledger 7 条无命中 / 项目台账无命中 / 通用库 17 条无命中），exit 0。任务包 `experience` 字段整体为空（check-return 因此给出 "no experience record" warning，属预期，不影响 errors 计数）；任务书渲染为 "No hits"，本回执按任务书口径写明三源均无命中。
- 命中：无（三源无命中，无可采纳/未采纳条目）。
- 采纳：无；未采纳：无。
- 新增：1 条六字段发现（见"本次发现"），脱敏通用版已写入 `docs/engineering/experience/GEN-PF-EFF-07.md`——仅提案，未改 docs/kit、未写任何台账（`lesson add` 归主会话）。

## 本次发现

- 触发信号：盲态校准集要求"答案不得落在文件名、排序或元数据里"，但每个案例又必须给足可判定上下文（否则 R2 之类规则无从校验）
- 一句话结论：把判定所需的规则做成全部案例逐字节一致的统一上下文块、claim 也统一，案例 ID 中性且两类按索引交错，封存侧字段（期望判定/理由/masking/停止条件）只进 manifest 不进盲包——上下文充分与盲态可以同时成立，靠"块一致 + 字段分离"而非少给上下文
- 证据：六个盲文件 governing-rules 块 sha256 前缀同为 a9c2b04dd8c9c3e6、claim 块同为 df763ca325157dd2；sealed 词表与 S1–S6 id 在 cases/** grep 0 命中；clean/bad 按索引交错；每个工件自包含 task-package 摘录（含 allowed_paths）与 receipt 摘录，R2 可离线校验
- 适用范围：任何"给被试看工件、由被试给判定"的盲态校准/评测集，尤其当判定标准本身是显式规则表时
- 失效条件：判定标准无法写成统一规则块（只能逐案定制上下文）时块一致不成立；或被试可直接读到仓库里的封存侧文件（此时需把盲包导出为独立会话输入而非共享仓库）
- 复核日期：2027-06-04
