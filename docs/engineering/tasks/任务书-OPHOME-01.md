---
title: 任务单 · OPHOME-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L2
---

# 任务单 · OPHOME-01 操作者 home 与跨项目经验库（FLOW_HOME + lesson 三源）

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L2
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/cli.ts、src/commands/lesson.ts、src/commands/doctor.ts、src/core/home.ts、src/core/sanitize.ts、src/core/lesson.ts、tests/lesson.test.ts、tests/lesson-core.test.ts、tests/lesson-suggest.test.ts、tests/lesson-suggest-core.test.ts、tests/home.test.ts、tests/sanitize.test.ts、tests/doctor.test.ts、tests/doctor-gate.test.ts、tests/cli.test.ts、tests/mcp-server.test.ts、tests/json-contract.test.ts、README.md、docs/DESIGN.md、docs/RUNBOOK.md、CHANGELOG.md、AGENTS.md、skills/project-flow/SKILL.md、docs/engineering/experience/**、docs/engineering/tasks/OPHOME-01.task.json、docs/engineering/tasks/任务书-OPHOME-01.md、docs/engineering/tasks/交付-OPHOME-01.md
- 禁止路径：docs/kit/**、package.json、.flow.json、docs/engineering/audit/**、docs/engineering/evidence/**
- 风险：L2

### 必读片段

- src/core/lesson.ts
- src/commands/lesson.ts
- src/commands/doctor.ts
- src/core/lock.ts
- src/core/atomic.ts
- docs/kit/00-核心规范/工程经验系统.md
- docs/kit/06-通用经验/README.md
- AGENTS.md（经验回路）

## 目标与非目标

### 目标

新增 FLOW_HOME 解析与操作者经验台账（$FLOW_HOME/experience/ledger.md，条目 OP-xxx），让 lesson 的收录/检索/列表/晋级支持「操作者 / 项目 / 启动包」三源：lesson add 默认写操作者库并在写前做脱敏检查，lesson suggest 默认合并操作者 + 项目（--include-kit 再加启动包），source 用 operator/project/kit 区分，lesson promote 支持 OP-xxx，doctor 展示操作者 home 与库状态。项目台账 L-xxx 与 --to=project 行为保留。

### 非目标

- 不改任务包/任务书/回执格式（doc_impact 单独任务）
- 不做多机同步、并发协议或 Mnemon/外部服务适配
- 不把现有 L-xxx 自动迁移到操作者库
- 不新增 MCP 工具（MCP 继续透传 CLI JSON）
- 不改启动包与 docs/kit 快照
- 不做 UI、不联网

## 工作项

### H1. FLOW_HOME 解析为纯函数：显式 FLOW_HOME（支持开头 ~ 展开）优先；未设置时用 os.homedir()/.project-flow；FLOW_HOME 为空或相对路径退出 2 并点名变量；解析阶段不创建目录、不写文件。

- 证据：待填

### H2. 操作者台账固定为 $FLOW_HOME/experience/ledger.md：首次 add 才创建目录与表头（原子写，不留半条）；条目标题 ## OP-001 起递增，沿用状态/来源/收录日期/六字段/内容哈希；解析器按前缀区分 L- 与 OP-，现有 L- 解析行为不变。

- 证据：待填

### H3. lesson add 默认 --to=operator 写操作者库；--to=project 写项目台账（与现行为一致）；显式 --ledger 且未给 --to 时按 project 处理（保留旧用法，不静默忽略 --ledger）；只有 --to=operator 与 --ledger 同时出现才算冲突并退出 2；--to 非法退出 2；同一内容哈希重复收录退出 1（conflict）；复用现有文件锁，写入失败不留下半条。

- 证据：待填

### H4. 操作者收录前对六个字段做脱敏扫描：绝对路径（/Users、/home、/private、/var、/opt、/srv、/Volumes）、Windows 盘符路径、IPv4（127.0.0.1 除外）、邮箱、非 localhost 的 http(s) URL、16 位以上连续 hex/UUID；命中逐条列出并退出 1，--allow-unsafe 显式覆盖并打印「未脱敏，待复核」；项目收录不扫描（保持现行为）；正常中文与技术词不被误伤。

- 证据：待填

### H5. lesson suggest 默认合并操作者 + 项目两源；--include-kit 再加启动包；每条 source 取 operator|project|kit；去重、按分排序、--limit 在合并后生效；操作者库缺失不是错误（JSON 有明确状态/空 entries）；库损坏按读取/解析错误退出 2（与项目台账一致）；hit 文案含来源。

- 证据：待填

### H6. lesson list 支持 --source=operator|project|all（缺省 all，逐条带 source 与 ID 前缀）；lesson promote --id=OP-001 读操作者库，提案标明「操作者经验库/跨项目证据」，--id=L-001 仍读项目库；ID 不存在退出 1；JSON 仍 schemaVersion=1。

- 证据：待填

### H7. doctor 增加 home 检查：输出 home 路径、experience 目录是否存在、已收录条数；库缺失只提示不失败；FLOW_HOME 非法时失败并给出修法；--json 增加对应字段且保持 schemaVersion=1。

- 证据：待填

### H8. README / DESIGN / RUNBOOK / AGENTS / skill / CHANGELOG 同步三源经验回路与 FLOW_HOME；npm run check 全绿；不新增运行时依赖；JSON 契约变化（source、list 默认 all、doctor 字段）在 CHANGELOG 写明。

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| H1 | FLOW_HOME 解析为纯函数：显式 FLOW_HOME（支持开头 ~ 展开）优先；未设置时用 os.homedir()/.project-flow；FLOW_HOME 为空或相对路径退出 2 并点名变量；解析阶段不创建目录、不写文件。 | 待填 |
| H2 | 操作者台账固定为 $FLOW_HOME/experience/ledger.md：首次 add 才创建目录与表头（原子写，不留半条）；条目标题 ## OP-001 起递增，沿用状态/来源/收录日期/六字段/内容哈希；解析器按前缀区分 L- 与 OP-，现有 L- 解析行为不变。 | 待填 |
| H3 | lesson add 默认 --to=operator 写操作者库；--to=project 写项目台账（与现行为一致）；显式 --ledger 且未给 --to 时按 project 处理（保留旧用法，不静默忽略 --ledger）；只有 --to=operator 与 --ledger 同时出现才算冲突并退出 2；--to 非法退出 2；同一内容哈希重复收录退出 1（conflict）；复用现有文件锁，写入失败不留下半条。 | 待填 |
| H4 | 操作者收录前对六个字段做脱敏扫描：绝对路径（/Users、/home、/private、/var、/opt、/srv、/Volumes）、Windows 盘符路径、IPv4（127.0.0.1 除外）、邮箱、非 localhost 的 http(s) URL、16 位以上连续 hex/UUID；命中逐条列出并退出 1，--allow-unsafe 显式覆盖并打印「未脱敏，待复核」；项目收录不扫描（保持现行为）；正常中文与技术词不被误伤。 | 待填 |
| H5 | lesson suggest 默认合并操作者 + 项目两源；--include-kit 再加启动包；每条 source 取 operator\|project\|kit；去重、按分排序、--limit 在合并后生效；操作者库缺失不是错误（JSON 有明确状态/空 entries）；库损坏按读取/解析错误退出 2（与项目台账一致）；hit 文案含来源。 | 待填 |
| H6 | lesson list 支持 --source=operator\|project\|all（缺省 all，逐条带 source 与 ID 前缀）；lesson promote --id=OP-001 读操作者库，提案标明「操作者经验库/跨项目证据」，--id=L-001 仍读项目库；ID 不存在退出 1；JSON 仍 schemaVersion=1。 | 待填 |
| H7 | doctor 增加 home 检查：输出 home 路径、experience 目录是否存在、已收录条数；库缺失只提示不失败；FLOW_HOME 非法时失败并给出修法；--json 增加对应字段且保持 schemaVersion=1。 | 待填 |
| H8 | README / DESIGN / RUNBOOK / AGENTS / skill / CHANGELOG 同步三源经验回路与 FLOW_HOME；npm run check 全绿；不新增运行时依赖；JSON 契约变化（source、list 默认 all、doctor 字段）在 CHANGELOG 写明。 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

项目库命中 L-002（tag=经验库、path=src/commands/lesson.ts）；通用库命中 LESSON-GEN-001、LESSON-GEN-010（同一次检索）。

### L-002（命中：role=builder + path=src/commands/lesson.ts + tag=经验库）

- 规则：跨入口共享判据要收敛为同一个纯函数，并用正反用例同时锁住会红/不会红
- 为什么：这次 parseLedger/nextLessonId/suggest 要同时服务 L- 与 OP- 两个库，前缀判据必须只有一份
- 证据：docs/engineering/ledger/经验台账.md#L-002

### LESSON-GEN-001（命中：kit/06-通用经验；path=src/commands/lesson.ts）

- 规则：测试先证明命中目标，再验证正反路径
- 为什么：FLOW_HOME 解析、库缺失、脱敏拦截都要先写一个会红的用例，避免新路径是空转
- 证据：docs/kit/06-通用经验/LESSON-GEN-001-测试目标与独立判据.md

### LESSON-GEN-010（命中：kit/06-通用经验；tag=存储）

- 规则：外部依赖接入要提供零副作用自检命令
- 为什么：操作者库在仓库外；read 路径不得顺手建目录或静默回落默认值，doctor 要能只读地报告真实状态
- 证据：docs/kit/06-通用经验/LESSON-GEN-010-外部依赖零副作用自检.md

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
- 固定节：一句话结果、变更文件、逐条判据、验证证据、未验证、经验系统交付检查、本次发现
- 字数上限：1500

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-OPHOME-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
