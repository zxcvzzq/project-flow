---
title: "PF-EXP-01 修复：经验空候选与发现节判定"
doc_type: task
status: PREPARED
owner: builder-dsh-deepseek
reviewer: lead
risk: L2
plan_version: 1
verified_against: f0907b0
---

# PF-EXP-01-FIX 任务书

## 背景与交付

lead 对 PF-EXP-01 的裁决为 `CHANGES_REQUESTED`。原审计 C2 用例 07、08 将“已查”和“来源不可读”都显示成了「检索无命中」，该错误同时出现在 brief 和 dispatch。原审计 C3 另有两个反例：中文处置句被误告警，审计回执的英文缺陷节可以掩盖中文发现节缺失。

本包为待审签草案。lead 签发后由 `builder-dsh-deepseek` 修复 F-01（P1）、F-02/F-03（P2），提交实现、证据和回执。风险与复核级别均为 L2，预算 90 分钟，可延长 45 分钟。主执行席 `dsh-deepseek`，仅遇配额信号时依次回退 `codebuddy-hy4`、`agy-hydrogen-high`。沿用 owner 2026-12-06 选项 A，无 `dispatch_contract` 或 seal 要求。采用正常 builder 交付流程；lead 收件后另派独立 auditor。

## 签发与开工核查

1. lead 以 `f0907b0` 为起草基线，审查 JSON 与本书，在仓库根用 `node src/cli.ts brief --task=docs/engineering/tasks/PF-EXP-01-FIX.task.json` 和 `node src/cli.ts dispatch --task=docs/engineering/tasks/PF-EXP-01-FIX.task.json --executor=codex` 预览真实输出。核对 C1–C4、席位、经验、路径和回执要求。`dispatch` 此处只生成提示词。包与本书一起进入 setup 提交后，lead 随派单交付完整 setup SHA。
2. builder 在 `/Applications/My_everything/dsh/project-flow` 的签发工作树执行以下命令。核对开工 HEAD 等于 lead 提供的 SHA，确认相对 `f0907b0` 的 setup 差异属于已签发编排材料，工作树干净。在同一 shell 保留 `PF_SETUP_SHA`，并把完整值记入验证证据。合同的 `delivery.base=HEAD` 在此时取值，交付后的实际 diff 仍相对这个固定 SHA。
   
   ~~~sh
   node src/cli.ts auto status --task=docs/engineering/tasks/PF-EXP-01-FIX.task.json --json
   git status --short --untracked-files=all
   PF_SETUP_SHA=$(git rev-parse HEAD)
   git rev-parse HEAD
   git diff --name-status f0907b0 "$PF_SETUP_SHA"
   ~~~

3. 按任务包 `required_reading` 阅读裁决、原任务包和任务书、独立审计回执、C2/C3 证据、DESIGN 的 Experience 表及所列源码和测试。沿 `renderExperience`、`lineHasFullSourceId`、`findReceiptSection` 核对两个检查入口，再沿 `src/core/lesson.ts` 核对人工收录入口。
4. 在仓外临时目录重建审计反例，先记录基线实际输出，再用同一输入验证交付版本。原始证据目录中的脚本如有固定输出路径，读取其输入或在临时副本运行。基线、范围或依赖有冲突时保留现场并报告 lead。

## 判据

### C1 · F-01 空候选渲染

`三源均无命中` 是唯一标记，按连续字面串识别。它是记录人对三源结果的明确声明。不要分析同义词、否定句或来源名称来猜测结果。对非空 note 保留原文；检查状态时可判空，输出时不要重写 note。

| 输入 | `## Experience` 预期 |
|---|---|
| 省略整个 `experience` | 保留旧包 `No hits` 等原始字节。 |
| 显式对象，note 缺失、为空或纯空白 | 先显示「未记录经验检索」和带实际 role 的三源命令，再列已提供的明细。 |
| C2/03，note 含「三源均无命中」，三个数组为空或省略 | `### Search record` 下先列原文，随后单独一行「检索无命中」。 |
| C2/07，note 为「已查。」；C2/08，note 为「已查三源，其中 kit 来源不可读，其余未确认。」 | 两例均先列原文，随后单独一行「未注入候选」。 |
| note 只记两个来源无命中；或空候选而 rejected/added 有记录 | 显示「未注入候选」，保留实际 ID、理由和顺序。即使 note 含标记，也不能用零命中摘要覆盖相冲突的结构化记录。 |
| 有候选 | 原文在先，随后按输入顺序呈现候选及已有来源字段，再列 rejected/added。 |

在 `tests/brief-core.test.ts` 与 `tests/brief.test.ts` 中把原先以“两库无命中”代表明确零命中的用例拆成正反两例。对同一包各运行 brief、dispatch 两次，从完整输出切取 `## Experience` 至下一二级标题，直接比较字节，保留空行和换行。另比同入口的两次完整输出。不要只断言两个入口彼此相等，还要逐例断言摘要和原文。

### C2 · F-02 来源 ID 与 F-03 发现节

**来源 ID。** 在精确的 `## 本次发现` 中，`采纳 L-001的做法` 应闭合，`未采纳 L-002：理由` 仍闭合。保留原有来源前缀 `OP-`、`L-`、`KIT-`、`GEN-`、`LESSON-GEN-`、完整后缀和前置边界。`采纳 NULL-001`、`采纳 XL-001`、`采纳 L-`、只有动作、只有 ID、动作与 ID 分行均须保留 EXP-01。使用同一进程连续检查多个样例，锁定结果的确定性。

**发现节。** 对已经切分的二级节按 `section.title === '本次发现'` 取节。EXP-01 和 CR-11 均经 `findReceiptSection` 查此节，可在 `src/core/receipt.ts` 将精确选择限于这个关键字。`lesson add` 单独调用通用 `findSection`，继续保留原有英文别名、包含匹配及首个命中顺序。`tests/sections.test.ts` 同时覆盖通用查找与回执检查的差异；保留已有英文别名断言。

用其他规则均满足的回执，分别断言 JSON findings、stderr 和进程退出码：

| 回执结构 | 预期 |
|---|---|
| `## Findings` 写「采纳 L-001」，精确中文节写自由文字，分别交换前后顺序 | 两种顺序均无 CR-11，有非阻断 EXP-01，exit 0。 |
| 精确中文节写「采纳 L-001的做法」，英文节写自由文字 | 无 CR-11，无 EXP-01，exit 0。 |
| 只有 `## Findings`、只有 `## 本次发现与建议`、只有 `## 本次发现 (Findings)` | 均属缺少精确节，报 CR-11，exit 1；缺节沿用现有语义，不另报 EXP-01。 |
| 精确中文节为空，英文节含有效处置 | CR-11 报空节，有 EXP-01，exit 1。 |
| 精确中文节写完整「无新增」 | 无 CR-11，无 EXP-01，exit 0。 |

同步修正 `tests/check-return-core.test.ts` 中认可中文后缀标题的旧断言；保留 CR-09 对 `## 经验系统交付检查` 的现行规则，以及损坏输入 exit 2 的覆盖。

### C3 · 回归与零写回

- 对省略 `experience` 的旧包，以同一文件、角色和调用参数对照基线及交付的 brief/dispatch stdout、stderr 和退出码。
- 重放审计 C3 历史样本，逐份记录标题、退出码、findings 及 EXP-01。精确标题样本维持原结果；单列 `交付-PF-EFF-04-AUD.md` 的双语标题按新合同触发 CR-11 的预期差异。所有历史原件只读。
- 在临时项目与临时 `FLOW_HOME` 中验证 `lesson add` 仍能从 `## Findings` 捕获历史六字段输入。另用一套隔离三源，在 suggest、brief、dispatch、check-return 前后比较文件清单和哈希，检查是否新增提案或改写库。把显式 `lesson add` 的写入与只读入口的证据分开记录。
- 类型检查、定向测试、全量测试、文档检查与提交前组合检查均须实测 exit 0。

### C4 · DESIGN 与变更范围

更新 `docs/DESIGN.md` 约 1190–1210 行的 Experience 表和相邻说明。给出明确标记与缺源 note 各一例，写明结构化明细优先、EXP-01/CR-11 的精确标题要求，以及 `lesson add` 仍按通用别名查找的兼容边界。说明仅有英文或带后缀标题的回执会被 CR-11 报缺节。DOC-01 只核对文件声明，lead 另核正文。验收使用签发 setup 至交付的完整 diff 和真实 `check-return` 结果。

## Allowed / forbidden

builder 仅可写以下精确路径：

~~~text
src/core/brief.ts
src/core/experience.ts
src/core/receipt.ts
tests/brief-core.test.ts
tests/brief.test.ts
tests/experience.test.ts
tests/sections.test.ts
tests/check-return-core.test.ts
tests/check-return.test.ts
docs/DESIGN.md
docs/engineering/tasks/交付-PF-EXP-01-FIX.md
docs/engineering/evidence/PF-EXP-01-FIX/verification.md
docs/engineering/experience/GEN-PF-EXP-01-FIX.md
~~~

其余路径只读，包括所有任务包、任务书、历史回执、原审计证据、review、plans、gate、`package.json`、`src/cli.ts`、真实经验库和启动包。本 FIX 的验证文件用于记录新证据；`GEN-PF-EXP-01-FIX.md` 仅在确有通用新发现时创建。范围不含新功能、历史回填、自动收录或晋升。

## 命令与 self-check

在仓库根执行。每项记录实际命令、退出码和关键输出。定向测试中的两份 lesson 测试只读。

~~~sh
npm run typecheck
node --test tests/brief-core.test.ts tests/brief.test.ts tests/experience.test.ts tests/sections.test.ts tests/check-return-core.test.ts tests/check-return.test.ts tests/lesson-core.test.ts tests/lesson.test.ts
npm test
npm run docs:check
npm run check
git diff --check "$PF_SETUP_SHA"
git diff --name-status "$PF_SETUP_SHA"
git status --short --untracked-files=all
~~~

- [ ] C1 已记录 03、07、08 的实际摘要、note 原文、跨入口字节比较和重复运行结果。
- [ ] C2 已记录 ID 正反例、英文节前后顺序、缺精确节与空精确节的三类输出：JSON、stderr、exit。
- [ ] C3 已列历史精确标题样本与双语标题例外，核对旧包字节、人工收录及只读入口前后三源清单和哈希。
- [ ] C4 已核 DESIGN 两处口径，逐项比对实际 diff、未跟踪文件、白名单与回执声明。

## 经验

本次三源命令为 `node src/cli.ts lesson suggest --role=builder --path=src/core/experience.ts --tag=experience --include-kit --limit=3 --json`。操作者库可读（7 条），通用库可读（17 条），返回的唯一候选为项目库 `L-001`。用同一输入锁定跨入口判定，优先用于 C1 的 brief/dispatch 对照和 C2 的 CR-11/EXP-01 对照。

在回执 `## 经验系统交付检查` 中写明 `L-001` 已采用及对应测试，或未采用及理由，并列明新增情况。所有新增经验在 `## 本次发现` 按六个非空字段逐行写 `- 字段：值`：触发信号、一句话结论、证据、适用范围、失效条件、复核日期。无新增时单独写「无新增」。通用经验另写脱敏 GEN 提案；人工收录与晋升由 lead 和启动包 owner 按职责处理。

## 回执与提交

按任务包 `output_schema.sections` 写 `交付-PF-EXP-01-FIX.md`。`## 判据对照` 逐条列 C1–C4 的结果和验证文件位置；`## 变更文件` 用反引号列出实际路径，含 `docs/DESIGN.md` 及新增证据。`## 验证证据` 给出可复跑命令、实际退出码和关键输出，定位到具体用例或代码行。`## 自决记录` 每项一行写决定、理由、影响。`## 未验证` 列范围、原因和责任人；`## 需要人工复核` 列交给 lead 的判断。没有事项的节按仓库回执规范明写「无」。

在 `npm run check` 通过后正常提交白名单内的实现、文档、验证记录和回执。在最终交付树复跑以下命令，向 lead 返回 setup SHA、交付 SHA、命令结果及警告原文。`check-return` 必须使用签发的真实任务包、实际回执和开工时固定的基线，预期 exit 0、`errors=0`。

~~~sh
git rev-parse HEAD
git status --short --untracked-files=all
git diff --name-status "$PF_SETUP_SHA" HEAD
git diff --check "$PF_SETUP_SHA" HEAD
node src/cli.ts check-return --task=docs/engineering/tasks/PF-EXP-01-FIX.task.json --receipt=docs/engineering/tasks/交付-PF-EXP-01-FIX.md --base="$PF_SETUP_SHA" --json
~~~

## 未验证与人工复核

本书处于 `PREPARED`，修复效果、测试结果和最终 diff 待 builder 交付。lead 签发时核对单一字面标记、冲突记录的保守显示及 `lesson add` 别名兼容口径。收件后另派独立 auditor，在交付 SHA 上重放 C2/03、07、08、紧接汉字与脏前缀反例、英文节顺序及缺节反例，复核历史样本、全量回归和范围。正式 gate 与接收裁决由 lead 负责。
