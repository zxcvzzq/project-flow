---
title: 任务单 · IMPROVE-P1-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L2
---

# 任务单 · IMPROVE-P1-01 审计改进 P1：基线、上限、手册与发布追溯

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L2
- 仓库：/Applications/My_everything/dsh/project-flow
- HEAD：1461d9a（工作区含 P0/P1 未提交改动）
- 只读：否
- 允许路径：src/**、tests/**、scripts/**、.github/**、package.json、package-lock.json、CHANGELOG.md、docs/DESIGN.md、docs/RUNBOOK.md、docs/engineering/**
- 禁止路径：docs/kit/**
- 风险：L2

### 必读片段

- docs/engineering/audit/改进方案-project-flow-2026-10-26.md
- docs/DESIGN.md

## 目标与非目标

### 目标

按审计改进方案 P1 批次，补性能基线、覆盖率阈值、安全/性能测试、列表上限、RUNBOOK、0.1.0 版本与 build-info、doctor D7 与时间字段策略；不引入运行时依赖。

### 非目标

- 不做 P2 的 audit mark/status 与适用性改判
- 不引入 prometheus/OTel/UI
- 不 push、不改启动包正文
- 不拆 cli.ts、不做自动重试

## 工作项

### IP1-1. npm run bench 测量 doctor / auto status 冷启动 P50/P95，写入证据目录并给出预算判定

- 证据：待填

### IP1-2. npm run test:coverage 使用 Node 24 原生覆盖率与阈值（88/70/94），CI 跑该命令

- 证据：待填

### IP1-3. tests/security.test.ts 与 tests/perf.test.ts 覆盖路径/主题注入、gate 配置类型、2000 条索引列表上限

- 证据：待填

### IP1-4. evidence list / lesson list 支持 --limit/--all，JSON 带 total/truncated，默认 100 条

- 证据：待填

### IP1-5. docs/RUNBOOK.md 覆盖安装升级回滚、锁、索引损坏、gate 超时、备份恢复、审计重跑

- 证据：待填

### IP1-6. 版本升到 0.1.0；build 写 dist/build-info.json；version --json 带 build；新增 CHANGELOG

- 证据：待填

### IP1-7. doctor 新增 D7：最近 gate 报告与当前 HEAD/工作区不一致时 warn；DESIGN 写时间字段/UTC 策略

- 证据：待填

### IP1-8. npm run check 全绿，既有测试不回归；docs:check 通过

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| IP1-1 | npm run bench 测量 doctor / auto status 冷启动 P50/P95，写入证据目录并给出预算判定 | 待填 |
| IP1-2 | npm run test:coverage 使用 Node 24 原生覆盖率与阈值（88/70/94），CI 跑该命令 | 待填 |
| IP1-3 | tests/security.test.ts 与 tests/perf.test.ts 覆盖路径/主题注入、gate 配置类型、2000 条索引列表上限 | 待填 |
| IP1-4 | evidence list / lesson list 支持 --limit/--all，JSON 带 total/truncated，默认 100 条 | 待填 |
| IP1-5 | docs/RUNBOOK.md 覆盖安装升级回滚、锁、索引损坏、gate 超时、备份恢复、审计重跑 | 待填 |
| IP1-6 | 版本升到 0.1.0；build 写 dist/build-info.json；version --json 带 build；新增 CHANGELOG | 待填 |
| IP1-7 | doctor 新增 D7：最近 gate 报告与当前 HEAD/工作区不一致时 warn；DESIGN 写时间字段/UTC 策略 | 待填 |
| IP1-8 | npm run check 全绿，既有测试不回归；docs:check 通过 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：只改 allowed_paths；P1 新增 scripts/bench.mjs、scripts/build-info.mjs、tests/security.test.ts、tests/perf.test.ts、tests/doctor-gate.test.ts、docs/RUNBOOK.md、CHANGELOG.md；不碰 docs/kit/**。
- 事务与副作用：bench 写 .scratch 临时文件并调用 evidence add（--force 更新同日基线）；build 写 dist/build-info.json（dist gitignored）；不修改业务数据。
- 幂等与并发：bench 可重复跑，同主题/日期用 --force 更新；列表上限不改变索引；版本号单一来源。
- 拒绝路径：coverage 低于阈值 exit 1；bench 超预算 exit 1；gate 配置/用法错误 exit 2；不打印堆栈。
- 红线自检：未触碰生产、客户数据、密钥；未 push；未把“未验证”写成“已排除”。

## 经验

无命中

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
- 固定节：一句话结果、变更文件、验证证据
- 字数上限：1600

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-IMPROVE-P1-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
