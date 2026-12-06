---
title: 任务书 · PF-EXP-01-FIX-AUD 独立审计 PF-EXP-01-FIX 经验空候选与发现节判定
doc_type: task
status: PREPARED
owner: independent-auditor
reviewer: lead
last_verified: 2026-12-06
verified_against: 7dedbe4
---

# PF-EXP-01-FIX-AUD 独立审计任务书

审计席对 F-01 空候选、F-02 同句汉字边界、F-03 精确发现节分别给出可复现结论。lead 负责签发、归档、提交和最终裁决。风险与复核均为 L3。预计 120 分钟，可延长 60 分钟，置信度 medium。首选 `dsh-audit`，仅遇配额信号依次回退 `grok-47-ro`、`gpt-astra-ro`；认证或其他执行故障保留原始诊断。

## 席位与版本

| 身份 | 绑定 | 用途 |
|---|---|---|
| B · 施工 setup | `7dedbe4dec1b1bb874024fb36fe870f2598f83c0` | 施工包、任务书、历史行为和施工差异基线。本任务书 frontmatter 的 `7dedbe4` 指向 B。 |
| D · 实现提交 | `33694eadf2328c6ba59e3d603312d19f762be883` | 实际运行行为探针和回归的版本。审计回执 `verified_against` 只填此完整 SHA。 |
| R · 最终施工交付快照 | `922b375aeb51af7977a3892f059129dd1ede2787` | 审计包 `repo.head`。从此提交读取 `READY_FOR_REVIEW` 施工回执和最终施工证据，对 B 运行施工 check-return。 |
| A · 审计 setup | lead 提交本 JSON 与本任务书后，在签发的干净检出执行 `git rev-parse HEAD` 取得 | 记录实际完整 SHA 并当场固定 `delivery.base=HEAD`。A 用于审计交件范围检查。 |

委托中“审计回执绑定 D=922b375”有两个不同的绑定对象。Git 中 `922b375` 的父提交是 `33694ea`。审计回执在 `## 交付事实` 以完整 SHA 绑定交付快照 R，同时在 frontmatter 以完整 SHA 绑定被测实现 D。这样可以从回执重现行为测试，也能定位这些测试所审查的最终交付声明。

## 只读边界与隔离夹具

使用未参与施工的新席位。包和任务书由 lead 提交，审计席只读真实仓库。不得改源码、测试、设计、施工材料、经验台账或派单台账；不得运行 `flow gate`、自动推进、真实模型派单、提交、推送或操作 KIE。`dispatch` 仅生成提示文本。`requireCommit` 由 lead 在交件后履行。

1. 在签发目录记录 `git status --porcelain=v1 --untracked-files=all`、B/D/R/A 的提交和树 ID。核实 D 的父提交为 B、R 的父提交为 D、R 是 A 的祖先；检查 `R..A` 只引入签发的审计材料。身份不符即保留输出、暂停版本相关结论。
2. 在仓库外以 `mktemp -d` 建工作目录。使用指向本地仓库的 `git clone --no-hardlinks --no-checkout` 创建独立副本，只在副本内分别检出 B、D、R。R 保持干净，供真实差异检查。记录 Node、npm、TypeScript 及依赖来源；测试使用与锁文件匹配的临时依赖，不向真实依赖树写入。
3. 在临时目录创建合成项目、`FLOW_HOME/experience/ledger.md`、项目 `docs/engineering/ledger/经验台账.md` 和临时 kit 的 `06-通用经验/README.md`。项目 `.flow.json` 的 `kit.path` 指向该临时 kit，`FLOW_HOME` 及缓存指向临时目录。逐个核实解析后的绝对路径和符号链接目标。三源各放可辨识条目，先确认 CLI 实际读到这些来源。`lesson add` 的显式写入另用独立副本。
4. 将命令、fixture、预期、stdout、stderr、退出码、前后清单及 SHA-256 分文件保留。为每次尝试分配独立目录；管道后的退出码须取被测 CLI 的真实状态。失败也生成索引，复跑另存。宿主或 lead 将证据按原字节归档至 `docs/engineering/evidence/PF-EXP-01-FIX-AUD/`，保留 `C1.md` 至 `C5.md` 与相对路径索引。
5. 在读取施工回执、施工验证报告、实现补丁和新增测试正文前，依据 B 合同和上一轮问题描述自拟 C1/C2/C5 夹具、预期与比较方法，记录其哈希。先跑独立行为探针，再打开施工自证材料做交叉核对。若临时写入或命令执行受限，保存失败，注明影响的判据与补证条件。

## 独立探针顺序

### 1．C1 空候选与跨入口字节

对同一合法任务包、同一项目路径，运行 `node src/cli.ts brief --task=...` 和 `node src/cli.ts dispatch --task=...`。命令中的任务参数取实际生成的绝对路径，执行记录保存完整 argv。每个入口各运行两次，保留完整双流。从输出中按标题边界截取内嵌 `## Experience` 的原始字节，以 `cmp` 比较两入口。重复性比较同一入口的完整输出。状态断言只匹配独立状态行，避免 note 回显造成假命中。

| 输入，只改变列出的字段 | D 的预期 |
|---|---|
| 空候选，note 为 `核对完毕：三源均无命中。`，rejected/added 省略；再试均为空数组 | 均显示 `检索无命中`，保留 note。 |
| 空候选，分别给 `已查。`、`通用库不可读。`、`三源均 无命中` | 均显示 `未注入候选`，保留原文。 |
| 有标记但 rejected 非空；另例仅 added 非空 | 均显示 `未注入候选`，相应条目及理由逐项保留。 |
| 缺 note、空字符串、纯空白；分别用 builder 和 auditor | 显示未记录检索及对应角色的检索命令，无零命中状态行。 |
| 有标记且有两个候选 | 按输入顺序显示候选及字段，无零命中状态行。 |
| 整个 `experience` 字段省略 | 用完全相同的输入和可见路径分别运行 B、D；逐入口比较完整 stdout、stderr、退出码，保留旧 `No hits` 字节。 |

对歧义、不可读两组在 B 运行同一探针，保存 B/D 状态行差异。此组复核 F-01。

### 2．C2 同句汉字、章节优先级与收录兼容

先构造一份其余规则均满足的施工型回执。用真实 `check-return --task=... --receipt=... --json` 确认控制组，再逐次替换发现节。将退出码、JSON 中各 finding 的规则和严重度、stderr 的 `EXP-01` 分列记录。闭合告警在 stderr，不能从 JSON 的 warning 计数推断。

| 单变量或成对探针 | D 的预期 |
|---|---|
| `## 本次发现` 内容为 `采纳 L-001的做法` | exit 0，无 EXP-01。 |
| 分别换成 `采纳 NULL-001`、`采纳 XL-001`、`采纳 L-`；另例第一行写 `采纳`、第二行写 `L-001` | 各 exit 0，stderr 点名 EXP-01。 |
| 精确节为未闭合文字，`## Findings` 为 `无新增`；两节交换顺序 | 两次均 exit 0 且有 EXP-01。交换两节内容再测两种顺序，均 exit 0 且无 EXP-01。 |
| 删除精确节；仅保留 `## Findings`、`## 本次发现补充` 或 `### 本次发现` | 各 exit 1，CR-11 指向缺少本次发现。 |
| 精确节为空；在前或后另放非空 `## Findings` | 各 exit 1，CR-11 指向空节；另记实际 stderr。 |

使用同一探针在 B/D 复现 F-02、F-03 的行为差异。再将仅含 `## Findings`、六字段完整的合成发现分别交给 B 和 D 的 `lesson add --from=... --to=project`。两次从同一份临时项目台账初态启动，对照退出码、stdout/stderr、生成条目和内容哈希。显式收录的产物只进入这组临时库。

### 3．C3 回归、历史行为与三源完整性

在 D 的测试副本逐条执行以下命令。分别保存日志、退出码、测试计数和失败用例名，五条均须 exit 0。

~~~sh
npm run typecheck
node --test tests/brief-core.test.ts tests/brief.test.ts tests/experience.test.ts tests/sections.test.ts tests/check-return-core.test.ts tests/check-return.test.ts tests/lesson-core.test.ts tests/lesson.test.ts
npm test
npm run docs:check
npm run check
~~~

从 B 固定历史输入，包含 `tests/fixtures/check-return/good/receipt.md` 及配套任务包，并枚举 B 中可配对且有精确二级发现节的历史施工回执。记录纳入、排除及原因。用 B/D 的 CLI 读取同一份历史输入，比较退出码与完整 JSON `findings`；保留既有失败和 warning，逐项解释任何差异。非精确标题另按 C2 预期记录。

在控制组执行前及每个只读入口执行后，对三源目录递归生成按相对路径排序的清单，包含文件类型、链接目标及每个常规文件的 SHA-256。覆盖 `lesson suggest --include-kit`、`brief`、`dispatch`、`check-return`；用同一清单算法核对新增、删除和内容改动。显式 `lesson add` 的库与该组分开。

### 4．C4 设计文档、真实差异与施工回执

逐行引用 D 中 `docs/DESIGN.md` §8.2.1 的表格及相关文字，将唯一标记、空 note、rejected/added、精确发现节、`lesson add` 别名映射到 C1/C2 的原始案例。记录文档行号、实测输出和任何矛盾。

分别保存 `git diff --name-status --no-renames` 在 B..D、D..R、B..R 的结果及 `git diff --check` 的结果。逐路径使用 **B 的施工包** 判定权限，并与 R 的施工回执逐项对账，包括 `docs/DESIGN.md`。D..R 的实际差异包含施工回执和 `docs/engineering/evidence/PF-EXP-01-FIX/verification.md` 两个文件；阅读两处补丁，确认其内容及对证据的影响。发现实现、测试或合同漂移即报告。

在干净的 R Git 副本根目录运行：

~~~sh
node src/cli.ts check-return \
  --task=docs/engineering/tasks/PF-EXP-01-FIX.task.json \
  --receipt=docs/engineering/tasks/交付-PF-EXP-01-FIX.md \
  --base=7dedbe4dec1b1bb874024fb36fe870f2598f83c0 \
  --json
~~~

记录真实 exit、`errors`、`warnings`、每项 finding、stderr 和 Git 路径清单。lead 预跑为 exit 0、errors 0、warnings 1；独立运行后再对照。区分两份路径数据：Git 的 B..R 差异实际包含施工回执，check-return 采集比较路径时排除正在检查的回执自身。只有诊断点名该回执且差集吻合，才将该 CR-12 记为已知机械项。其他差异、越界或错误分别裁定。

### 5．C5 输入错误、副作用与交件质量

对 `experience: null` 和 `experience.note` 为数字的两份坏包，分别实跑 brief、dispatch 和 check-return。后者搭配有效回执以隔离错误来源。每例要求 exit 2，诊断可定位字段，无栈回溯。给支持 `--out` 的入口指定原本不存在的临时文件，检查失败后文件仍不存在。对项目与三源比较执行前后的清单，日志放在比较范围之外。

检查 D 中上述只读入口到经验检索、渲染及校验的实际调用路径，并结合 C3 前后摘要判断有无自动写回、捕获或提升。保存具体文件及行号。结束时再次读取真实工作树状态，与开工记录对照。按证据索引验证引用存在、摘要可复算、每个判据均有本席执行记录，首次失败未被后续成功覆盖。

## 经验

本包从三源检索选入项目经验 `L-001` 和 `L-002`。前者用于同一输入的跨入口比较，后者用于判定告警与真实收录行为的正反例。回执逐条写采用落点或未采用理由。确有新的通用经验时，另交脱敏的 `docs/engineering/experience/GEN-PF-EXP-01-FIX-AUD.md`，只作提案。

## 文档影响

核对已交付的 `docs/DESIGN.md`，审计交件限于回执、审计证据及有事实依据的可选经验提案。任何不一致列入 Findings，交 lead 裁定。

## 回执与验收

只读席位最后一条消息交付完整 Markdown 回执，宿主或 lead 保存为 `docs/engineering/tasks/交付-PF-EXP-01-FIX-AUD.md`。frontmatter 含 `title`、`doc_type: delivery_receipt`、`status: AUDITED`、`owner: independent-auditor`、实际 `last_verified` 及 **`verified_against: 33694eadf2328c6ba59e3d603312d19f762be883`**。

| 必需二级章节 | 填写约定 |
|---|---|
| `## Review conclusion` | 首行写 `ACCEPTED`、`CHANGES_REQUESTED` 或 `BLOCKED`，给出决定性依据。五项均有独立证据且满足才可接受；可复现缺陷或交付缺证要求整改；身份、权限或环境妨碍关键判断则说明阻塞。 |
| `## 一句话结果` | 写 F-01/F-02/F-03 的实际复测结果。 |
| `## 变更文件` | 正文恰好一行：`- docs/engineering/tasks/交付-PF-EXP-01-FIX-AUD.md`。 |
| `## 逐条判据结论` | C1–C5 各列结论、证据路径、关键观测及限制。 |
| `## Findings` | 每项列 ID、P0/P1/P2、位置、事实、影响和建议；无则写“无”。 |
| `## 验证证据` | 引用本包 `C1.md` 至 `C5.md` 和原始输入、命令、退出码、双流、哈希；显式标记施工者证据的来源。 |
| `## 交付事实` | 记录 B/D/R/A 完整 SHA、版本关系、席位与会话、模型、环境、真实路径差异及 CR-12 对账。 |
| `## 未验证` | 写未运行或未判定的项目、实际原因、影响、补证责任人；全部完成时写“无”。 |
| `## 自决记录`、`## 需要人工复核`、`## 需要决定` | 三节分别填写；自决每行给出决定、理由和影响，空项写“无”。 |
| `## 经验系统交付检查` | 写采用、未采用及理由、新增情况；对照 L-001/L-002 给出证据落点。 |
| `## 本次发现` | 使用此精确二级标题。无新增写“无新增”；有新增按触发信号、一句话结论、证据、适用范围、失效条件、复核日期逐行写 `- 字段：值`。 |

lead 在仅含审计回执变更的交件副本上以实际 A 为 `--base` 检查审计回执，将审计证据单独归档。若比较范围已含其他产物，保留真实 CR-12 并在交付事实中解释，保持回执单行声明。施工回执检查和审计回执检查分别记录版本、基线和结果。正式 gate 与最终裁决留给 lead。
