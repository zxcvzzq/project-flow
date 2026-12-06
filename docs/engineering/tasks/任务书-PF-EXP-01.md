---
title: 任务书 · PF-EXP-01 经验闭环可见性与收口
doc_type: task
status: PREPARED
owner: builder-dsh-deepseek
last_verified: 2026-12-06
verified_against: b620f953c47e4059814f116f9de3ee7d99e0c403
---

# PF-EXP-01 经验闭环可见性与收口

## 交付目标与席位

派单者能从任务书和派单提示词看见查过哪些经验、选了什么、缺哪一步。评阅者能从回执辨认哪些经验得到采用、哪些被排除，以及是否有值得人工收录的新发现。

| 席位 | 交件与权限 |
|---|---|
| Astra | 提交本包及任务书草案；本轮止于起草 |
| lead | 复核兼容边界、写集、判据和真实 CLI 预检，签发并提交 setup；独审后裁决 |
| builder | 从签发的 setup 续跑实现 C1–C5，提交实现、证据和回执。首选 `dsh-deepseek`；确认失败时依次回退 `codebuddy-hy4`、`agy-hydrogen-high`、`codex-sol` |
| 独立 auditor | 在独立只读会话按冻结包复跑正反例，核对实际 diff、证据和历史输出，向 lead 交审计结论；与起草、实现席分离 |

风险和复核均为 L2。主预算 120 分钟，延长额度 60 分钟。负责人裁决授权先起草；开工以 lead 签发的 setup 为准。

## 签发与开工基线

1. 起草基线为 `caa46e99e2d031b3b068391805439b28536f0426`。本包已由 lead 复核并签发；包、任务书与真实 CLI 预检结果随 setup 提交。
2. lead 将同一份 JSON 保存到 `/tmp/PF-EXP-01.task.json`，先确认临时输出路径可覆盖，再在仓库根执行以下两条命令。两者均须退出 0，并在真实提示词中核对任务 ID、C1–C5、经验段和交付路径。这里的 `--executor=codex` 只用于生成提示词。
   
   ~~~sh
   node src/cli.ts brief --task=/tmp/PF-EXP-01.task.json
   node src/cli.ts dispatch --task=/tmp/PF-EXP-01.task.json --executor=codex --out=/tmp/pf-exp-01.prompt.md --force
   ~~~

3. lead 将核定的包与本任务书一起提交，把 setup 完整 SHA 交给 builder 和 auditor。派单时随生成的 prompt 附已签任务书。
4. builder 在交付分支执行 `git status --short` 和 `git rev-parse HEAD`。本包是续跑包：首次 codebuddy 尝试留下 14 个未提交文件，交付未成立；builder 必须保留并核对这些改动，不得 reset。`PF_SETUP_SHA=$(git rev-parse HEAD)` 在开工时固定，最终校验使用该 SHA。\n5. 续跑的两个已知失败：`tests/check-return-core.test.ts:402`（旧行为期望非法 experience 只告警，冻结 C1 要求退出 2）和 `tests/mcp-server.test.ts:590`（夹具用「无。」，冻结 C3 要求「无新增…」）。两个测试文件已加入 `allowed_paths`；按冻结判据修正测试，不得放宽 C1/C3。

## 起点与必读

- 先读任务包 `required_reading` 的六份文件。负责人裁决读 §5–6，计划 57 读 §8.1、§8.2、§9。PF-CHECK-01 仅作包、任务书和交付事实的格式参照。
- 读 `src/core/task-package.ts`、`src/core/brief.ts`、`src/core/experience.ts`。共享解析器尚无 `experience`；brief 单独解析并渲染。现有 `hasExperienceRecord` 接受非空 note 或任一非空数组；它回答“有没有记录”，不能单独证明查过三个库。
- 对读 `src/commands/brief.ts`、`src/commands/dispatch.ts`。brief 不调用 suggest。dispatch 的普通任务和已封本任务都有生成 brief 的路径，须共用同一经验段渲染。
- 读 `src/core/receipt.ts`、`src/core/rules.ts`、`src/commands/check-return.ts`。CR-09 检查「经验系统交付检查」，CR-11 检查「本次发现」。已有六字段格式提示服务于 `lesson add`。
- 读 `src/core/lesson.ts`、`src/commands/lesson.ts`，确认六字段、无新增口径和写入落点。读 `src/commands/auto.ts`、`src/commands/scaffold.ts`、`src/commands/index.ts`，确认这些入口无需新增经验写入。
- 读白名单中的七个测试文件。特别检查 `tests/brief.test.ts` 的四候选截断用例，以及 `tests/brief-core.test.ts` 中将省略字段和显式空对象合为同一结果的断言。

## 施工顺序与验收判据

### C1　先固定历史输出，再收拢解析

1. 用 setup 代码、同一相对任务路径、同一角色卡和同一执行器标签，对完全省略 `experience` 的旧包保存完整 brief 和完整 dispatch prompt 对照。新实现在相同输入下逐字节相等；保留原退出码、既有告警和顺序。不能拿两次新实现互比代替历史对照。
2. 将现有四个字段的解析归入 `TaskPackageCommon`。`experience` 可省略；出现时须为非 null、非数组对象。`note` 为可选字符串。三个列表如出现须为数组，元素须为对象。保留候选既有可选字符串 `id/hit/rule/why/evidence`，排除项和新增项沿用 `id/reason`。空数组合法。
3. 第四个候选改为输入错误，替换旧截断测试。正例覆盖零条、三条及已有包实际使用的部分字段。反例覆盖 `null`、错列表类型、错元素、错子字段类型、四条候选。brief、dispatch、check-return 应通过共享入口报错，点名字段并退出 2；失败的 dispatch 不生成 `--out`。
4. 对 setup 已提交的 `docs/engineering/tasks/*.task.json` 逐包做解析回归。若新限制拒绝真实旧包，向 lead 提交包名与字段冲突，保留历史原件。

### C2　按输入状态渲染

| 输入 | brief 和 dispatch 内嵌经验段 |
|---|---|
| 整个 `experience` 缺省 | C1 历史字节边界，保留旧正文和提示。新派单显式写入 `experience` 即进入以下分支 |
| 显式对象，note 缺失、空串或纯空白 | 首先显示「未记录经验检索」及可复制命令。builder 的完整示例为 `flow lesson suggest --include-kit --role=builder --limit=3 --json`，其他角色代入包内实际值。已有候选、排除和新增条目仍逐项展示 |
| note 记录检索完成、候选为空且无命中 | 原样先展示 note，再显示「检索无命中」 |
| note 记录命中、有候选 | 先展示 note，再按输入顺序展示候选及来源 |
| 查到条目后全部排除，或某来源不可读 | 保留 note 的实际结论和排除理由。不得把「未注入候选」或「库缺失」写成三源均无命中 |

由 lead 在 note 写明查询命令、三源状态和选择结果。对自由文本不能可靠判读的空列表，展示已记录的 note 和「未注入候选」；文档给出可直接使用的明确零命中示例。无需解析任意自然语言。以上各例既比较两个入口的完整经验段，也比较同入口重复运行的字节。渲染只读任务包及既有角色材料。

### C3　回执收口与兼容

- 保留 `## 经验系统交付检查` 的用途。builder 逐条写采纳、未采纳及理由、新增，并点名来源。CR-09 继续检查该节。新检查只读 `## 本次发现`；其他章节碰巧提及 ID 不能代答。
- `## 本次发现` 单独写 `无新增经验/知识/规则` 即可闭合。另一种形式是至少一条处置记录，同一条内含明确动作及完整来源 ID，例如 `- 采纳 L-001：用同一夹具核对两个入口。` 或 `- 未采纳 L-002：本次未改变收录格式。` 支持 OP-、L-、KIT-、GEN-，并覆盖真实 kit 返回的 `LESSON-GEN-…` 全称。测试应拒绝裸前缀、脏词中的子串、只有 ID 或只有动作。
- 有新发现时，在同节保留 `- 触发信号`、`- 一句话结论`、`- 证据`、`- 适用范围`、`- 失效条件`、`- 复核日期` 六行，每行使用冒号和非空值。可另列有来源的处置行。仅有处置行时没有新增条目可收录，避免发出要求补六字段的误报；实际开始填写的六字段记录若有残缺，原格式提示仍须出现。全新发现没有可引用的旧经验时，如实保留六字段和告警，交 lead 复核，禁止编造来源。
- **兼容边界**：经验对象在旧包中已广泛使用；字段存在、文件时间和任务 ID 均无法可靠划定新旧回执。因此本次新增的 `EXP-01` 采用非阻断 stderr 告警。其他检查均通过时，合规内容退出 0 且无此告警；旧式 `无`、自由文字或缺来源处置触发该告警，仍退出 0。CR-09、CR-11 原有的缺节或空节错误仍退出 1。输入错误仍退出 2。
- 测试分别断言规则 ID、章节、告警有无和实际退出码。对兼容告警，仅断言退出 0 会把漏检也判成通过。

### C4　把读取和写回路径写入设计文档

| 主体与时点 | 操作与落点 |
|---|---|
| lead，派单前 | `flow lesson suggest --include-kit --role=builder --path=src/commands/check-return.ts --limit=3 --json`。读取 `$FLOW_HOME/experience/ledger.md`、项目 `docs/engineering/ledger/经验台账.md` 和 `kit.path/06-通用经验/README.md`。将实际检索结论写入包内 `experience.note`，选中的最多三条写 `candidates`，其余返回且排除的写 `rejected` 和原因 |
| builder，交付时 | 消费任务书经验段，把每条候选的处置写进回执。通用新发现另写脱敏提案 `docs/engineering/experience/GEN-PF-EXP-01.md`；无通用新发现时不建该文件 |
| lead，复核后 | 核对 diff 和实测证据。跨项目新增经验由人工执行 `flow lesson add --from=docs/engineering/tasks/交付-PF-EXP-01.md`，默认写 operator 库；项目专用时在同一命令加 `--to=project`。本包施工仅在临时库验证这些行为 |
| lead 与启动包负责人，晋升时 | lead 用 `flow lesson promote --id=` 加已收录的实际 OP 或 L 编号生成提案。负责人决定是否采纳。验证生成提案前后 operator、project、kit 的内容及文件清单相同 |

文档同步到 `docs/DESIGN.md`，在回执「变更文件」中列出该精确路径。本包采用文档说明，CLI 帮助所在的 `src/cli.ts` 受保护。

### C5　验证与证据

使用临时项目、独立 `FLOW_HOME` 和临时 kit。分别记录检索、brief、dispatch、check-return 前后各库的文件清单与内容摘要。单独调用 `lesson add` 验证默认与 `--to=project` 两种落点；用实际返回的 ID 调用 promote，检查提案输出及三库内容。所有夹具结果注明为隔离测试。

在仓库根执行并记录实际退出码：

~~~sh
npm run typecheck
node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/brief-core.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/check-return.test.ts tests/lesson.test.ts
npm test
npm run docs:check
git diff --check
~~~

提交前运行 `npm run check`；它包含 typecheck 和全量测试，可复用其完整日志。若全量测试无法完成，记录失败命令、已完成用例、阻因和剩余项，交 lead 处理。定向测试通过不能代替全量结果。

## 写集与交件

- 源码只可改 `src/core/task-package.ts`、`src/core/experience.ts`、`src/core/brief.ts`、`src/commands/brief.ts`、`src/commands/dispatch.ts`、`src/commands/check-return.ts`。共享代码已覆盖的入口无需另改。
- 测试只可改 C5 定向命令中的七个文件。文档及记录只可改 `docs/DESIGN.md`、`docs/engineering/evidence/PF-EXP-01/verification.md`、`docs/engineering/tasks/交付-PF-EXP-01.md` 及有通用新发现时的 `docs/engineering/experience/GEN-PF-EXP-01.md`。
- `verification.md` 按 C1–C5 记录固定输入、命令、预期、实际退出码、关键输出及失败反例。C1 给出历史对照来源和字节比较结果；C3 给出内层 CLI 告警；C4 给出三库前后摘要。仅有外层测试的绿色总数不足以复核这些条款。
- 先提交实现、设计文档和证据，取得交付 SHA；再按既有格式填写回执的 `交付事实`、实际命令、证据引用及其余规定章节，提交回执。`自决记录` 每项一行，写决定、原因、影响；无人工复核事项时写「无」。不预建空回执。
- 在交付分支、合入独审或裁决记录前执行最终校验：

  ~~~sh
  node src/cli.ts check-return \
    --task=docs/engineering/tasks/PF-EXP-01.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EXP-01.md \
    --repo=. --base="$PF_SETUP_SHA" --json
  ~~~

- auditor 在隔离副本核对 setup、交付 SHA 和回执提交，抽查字节对照、无来源反例与提案零写入证据。lead 根据独审作接收决定并按既有确认流程运行 gate。

## 停止条件与范围外事项

setup 不符、真实旧包被新校验拒绝、历史字节回归、需要白名单外改动或测试触及真实台账时，停止相关操作，向 lead 提交可复现输入。认证失败先处理登录；普通执行失败保留原始错误；仅配额信号触发候补席。预算用尽仍有未验证项时交阶段回执。

面板、ETA、路由、索引链接、常驻服务、新数据库、自动全局晋升、历史回执迁移、KIE、远端 push 和发布均在本包范围外。