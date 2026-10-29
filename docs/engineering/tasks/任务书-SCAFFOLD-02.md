---
title: 任务单 · SCAFFOLD-02
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L1
---

# 任务单 · SCAFFOLD-02 scaffold 忽略本地产物 + 首任务基线提示

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L1
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/commands/scaffold.ts、tests/scaffold.test.ts、README.md、docs/DESIGN.md、CHANGELOG.md、docs/engineering/experience/**、docs/engineering/tasks/SCAFFOLD-02.task.json、docs/engineering/tasks/任务书-SCAFFOLD-02.md、docs/engineering/tasks/交付-SCAFFOLD-02.md、src/cli.ts、tests/cli.test.ts
- 禁止路径：docs/kit/**、package.json、.flow.json、src/commands/gate.ts、src/commands/push.ts、src/commands/guard.ts、docs/engineering/plan/**、docs/design/**、docs/engineering/audit/**、docs/engineering/evidence/**、.gitignore
- 风险：L1

### 必读片段

- src/commands/scaffold.ts
- tests/scaffold.test.ts
- docs/design/协作模型-v1-2026-10-28.md（v0.3 决策更新）

## 目标与非目标

### 目标

让 scaffold 在目标项目追加一个幂等的 managed .gitignore 块（只含 docs/engineering/evidence/gate-latest.json 与 runs.jsonl），不覆盖原 .gitignore、不重复追加；并在生成的 docs/engineering/README.md 里写清“先提交 baseline 再派单”“复核包放忽略目录或仓库外”“gate 产物已由 ignore 块排除”。不改 gate/run-log 的产物路径，不自动提交。

### 非目标

- 不把 .scratch/ 或 dist/ 加进 managed 块（项目自行决定）
- 不改 gate 报告/运行台账的默认路径
- 不自动 commit / 不自动 push / 不装 hook
- 不加 doctor 的 baseline 检查（流程规则另写文档）
- 不实现 phase/autonomy/doc check

## 工作项

### S1. 目标目录没有 .gitignore 时，scaffold 创建一个，含注释标记与正好两条忽略项：docs/engineering/evidence/gate-latest.json、docs/engineering/evidence/runs.jsonl；不写 .scratch/、dist/ 或其它项目特定路径；创建结果出现在返回的 created 列表中。

- 证据：待填

### S2. 目标目录已有 .gitignore 时只追加缺失项，不覆盖、不重排原内容；两条都已存在（无论是否带标记）时不重复追加；已有标记块但缺一条时只补缺的那条或整块幂等处理，二选一但测试锁住；同一目标连续 scaffold 两次，第二次不再改动 .gitignore。

- 证据：待填

### S3. --force 仍不覆盖 .gitignore（append-only），而 README.md/.flow.json 的既有 --force 覆盖语义不变；scaffold 对已存在 README 仍按原逻辑跳过或覆盖。

- 证据：待填

### S4. 生成的 docs/engineering/README.md 增加“派单前 / 收口”提示：先提交 baseline（.flow.json + docs/engineering + 任务包/任务书），check-return 用该提交作 --base；复核包写到被忽略目录或仓库外（提交会让 as_of 过期）；gate 产物已由 .gitignore 管理块排除，不要靠删除产物凑干净工作区。文案简洁，不复制启动包正文。

- 证据：待填

### S5. 测试覆盖：无 .gitignore 新建、有内容追加、已包含两条不重复、连续两次幂等、--force 不覆盖、README 生成内容含三条提示；原有 scaffold 测试（目录/版本/跳过/force）全绿。

- 证据：待填

### S6. README、DESIGN §5.1（scaffold 契约）、CHANGELOG 未发布同步；不新增运行时依赖、不改 docs/kit、不改 gate 产物路径；npm run check 与 npm run docs:check 全绿。

- 证据：待填

### S7. scaffold 的人类输出必须显示追加动作：本次往已有 .gitignore 追加 managed 块时打印一行“追加 .gitignore（managed 块）”；新建时仍由“新建 .gitignore”覆盖；两条已在、未改动时不打印追加行。src/cli.ts 只加这一行输出，不改其它命令行为；tests/cli.test.ts 覆盖“追加有输出 / 幂等无输出”。

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| S1 | 目标目录没有 .gitignore 时，scaffold 创建一个，含注释标记与正好两条忽略项：docs/engineering/evidence/gate-latest.json、docs/engineering/evidence/runs.jsonl；不写 .scratch/、dist/ 或其它项目特定路径；创建结果出现在返回的 created 列表中。 | 待填 |
| S2 | 目标目录已有 .gitignore 时只追加缺失项，不覆盖、不重排原内容；两条都已存在（无论是否带标记）时不重复追加；已有标记块但缺一条时只补缺的那条或整块幂等处理，二选一但测试锁住；同一目标连续 scaffold 两次，第二次不再改动 .gitignore。 | 待填 |
| S3 | --force 仍不覆盖 .gitignore（append-only），而 README.md/.flow.json 的既有 --force 覆盖语义不变；scaffold 对已存在 README 仍按原逻辑跳过或覆盖。 | 待填 |
| S4 | 生成的 docs/engineering/README.md 增加“派单前 / 收口”提示：先提交 baseline（.flow.json + docs/engineering + 任务包/任务书），check-return 用该提交作 --base；复核包写到被忽略目录或仓库外（提交会让 as_of 过期）；gate 产物已由 .gitignore 管理块排除，不要靠删除产物凑干净工作区。文案简洁，不复制启动包正文。 | 待填 |
| S5 | 测试覆盖：无 .gitignore 新建、有内容追加、已包含两条不重复、连续两次幂等、--force 不覆盖、README 生成内容含三条提示；原有 scaffold 测试（目录/版本/跳过/force）全绿。 | 待填 |
| S6 | README、DESIGN §5.1（scaffold 契约）、CHANGELOG 未发布同步；不新增运行时依赖、不改 docs/kit、不改 gate 产物路径；npm run check 与 npm run docs:check 全绿。 | 待填 |
| S7 | scaffold 的人类输出必须显示追加动作：本次往已有 .gitignore 追加 managed 块时打印一行“追加 .gitignore（managed 块）”；新建时仍由“新建 .gitignore”覆盖；两条已在、未改动时不打印追加行。src/cli.ts 只加这一行输出，不改其它命令行为；tests/cli.test.ts 覆盖“追加有输出 / 幂等无输出”。 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

操作者库 3 条（OP-001—003）本任务无命中；项目库无命中；通用库按 tag=测试 命中 LESSON-GEN-001，按 tag=脚手架/忽略 无命中。

### LESSON-GEN-001（命中：kit/06-通用经验；标签 测试）

- 规则：测试先证明命中目标，再验证正反路径
- 为什么：scaffold 的 ignore 追加要同时锁住“没有文件时创建”“已有内容时追加”“已有两条时不重复”“连续两次幂等”四种路径
- 证据：docs/kit/06-通用经验/LESSON-GEN-001-测试目标与独立判据.md

### 未采用

- OP-003：误命中：讲 git hooks 路径，与本任务无关
- L-001：误命中：讲跨入口判定一致性，本任务只有 scaffold 一个入口

## 角色卡（/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/builder.md）

---
title: 角色卡 · 施工员
doc_type: role_card
status: ACTIVE
owner: 启动包维护者
last_verified: 2026-10-25
verified_against: 6840c51
risk: L2
---

# 施工员（builder）

## 适用任务
- 按任务包实现改动，交付可复核的回执与证据。
- 需要在一个明确的允许路径范围内工作。

## 必读片段
- 任务包 `required_reading`；至少包含项目架构/契约与相关红线页。
- `../00-核心规范/任务状态与完成定义.md`：什么时候算完成。
- `../01-模板/交付记录.md`：回执格式。
- `../00-核心规范/回执与证据规范.md`：CR-01—CR-12 与证据 JSON。

## 允许 / 禁止
- 允许：任务包 `allowed_paths` 内的改动、运行项目测试/构建命令。
- 禁止：越过 `forbidden_paths`、改生产环境、改任务包/回执骗过检查。

## 判据
- 每条判据有可观察结果与证据；先红后绿。
- 未验证项如实写；状态不得把未验证写成 DONE。
- 改动路径 ⊆ 允许路径；有实际 diff 时用 `--base` 对照声明。

## 输出 schema
- 交付记录：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 本次发现 / 建议 / 经验系统交付检查。

## 红线
- R1—R6 任一命中：停工并上报；不把“没发现”写成“已排除”。

## 证据要求
- 命令 + 退出码 + 关键输出；失败尝试也留记录。
- 回执 `verified_against` 指向实际代码版本。

## 红线自检

逐条确认未触碰；命中任一条即停止并上报：

- [ ] 待填

## 输出 schema

- 表格列：判据 | 结论 | 证据
- 固定节：一句话结果、变更文件、逐条判据、验证证据、未验证、自决记录、需要人工复核、经验系统交付检查、本次发现
- 字数上限：1200

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-SCAFFOLD-02.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
