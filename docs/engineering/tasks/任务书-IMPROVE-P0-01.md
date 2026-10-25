---
title: 任务单 · IMPROVE-P0-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L2
---

# 任务单 · IMPROVE-P0-01 审计改进 P0：运行留痕、并发一致性与 CI

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L2
- 仓库：/Applications/My_everything/dsh/project-flow
- HEAD：1461d9a（工作区改动；未提交）
- 只读：否
- 允许路径：src/**、tests/**、scripts/**、.github/**、.nvmrc、.gitignore、package.json、README.md、docs/DESIGN.md、docs/engineering/**
- 禁止路径：docs/kit/**
- 风险：L2

### 必读片段

- docs/DESIGN.md
- docs/engineering/audit/改进方案-project-flow-2026-10-26.md
- docs/kit/00-核心规范/回执与证据规范.md

## 目标与非目标

### 目标

按审计改进方案 P0 批次，补运行台账与 runId、通用文件锁、证据一致性校验、备份/恢复演练、最小 CI 与文档止血；不改变既有 JSON 契约的语义。

### 非目标

- 不做 P1/P2 的性能基线、覆盖率、audit mark 等
- 不引入运行时依赖
- 不 push、不改启动包正文
- 不做服务型监控/告警/登录

## 工作项

### IP0-1. gate 每次运行追加 docs/engineering/evidence/runs.jsonl，含 runId/时间/actor/HEAD/工作区哈希/命令/退出码/耗时；flow log 可读并可 --stats

- 证据：待填

### IP0-2. lesson 与 evidence 共用文件锁，支持等待、陈旧锁检测与 --break-lock；并发 evidence add 不丢条目

- 证据：待填

### IP0-3. evidence add --force 覆盖前备份旧文件、索引失败可回滚；flow evidence verify 能报告缺失/孤儿/哈希不一致

- 证据：待填

### IP0-4. npm run backup 产出 git bundle + 未跟踪文件包 + manifest；npm run restore:drill 在临时目录恢复并跑 doctor/audit check，实际演练一次

- 证据：待填

### IP0-5. .github/workflows/ci.yml 与 .nvmrc 就位；npm run deps:check 可用；CI 不跑 gate、不注入密钥

- 证据：待填

### IP0-6. DESIGN/README 文档漂移修正；npm run docs:check 校验 kit 版本一致性

- 证据：待填

### IP0-7. npm run check 全绿，既有 339 条测试不回归；新增测试覆盖运行台账、锁、证据 verify

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| IP0-1 | gate 每次运行追加 docs/engineering/evidence/runs.jsonl，含 runId/时间/actor/HEAD/工作区哈希/命令/退出码/耗时；flow log 可读并可 --stats | 待填 |
| IP0-2 | lesson 与 evidence 共用文件锁，支持等待、陈旧锁检测与 --break-lock；并发 evidence add 不丢条目 | 待填 |
| IP0-3 | evidence add --force 覆盖前备份旧文件、索引失败可回滚；flow evidence verify 能报告缺失/孤儿/哈希不一致 | 待填 |
| IP0-4 | npm run backup 产出 git bundle + 未跟踪文件包 + manifest；npm run restore:drill 在临时目录恢复并跑 doctor/audit check，实际演练一次 | 待填 |
| IP0-5 | .github/workflows/ci.yml 与 .nvmrc 就位；npm run deps:check 可用；CI 不跑 gate、不注入密钥 | 待填 |
| IP0-6 | DESIGN/README 文档漂移修正；npm run docs:check 校验 kit 版本一致性 | 待填 |
| IP0-7 | npm run check 全绿，既有 339 条测试不回归；新增测试覆盖运行台账、锁、证据 verify | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：只改 allowed_paths（src/、tests/、scripts/、.github/、package.json、.nvmrc、.gitignore、README.md、docs/DESIGN.md、docs/engineering/）；不碰 docs/kit/**。
- 事务与副作用：gate 先写 gate-latest.json 再追加 runs.jsonl；evidence 在 index.json.lock 内读改写，--force 先备份旧文件、索引失败回滚；备份只读项目，写 .backups/（gitignored）。
- 幂等与并发：锁用 token 释放；台账追加不重写历史；verify --fix 只丢缺失项/补登孤儿，不删文件；备份与演练可重复执行。
- 拒绝路径：锁被占用 exit 2；verify 有剩余问题 exit 1；坏 JSON/坏参数 exit 2；不打印堆栈；JSON 模式 stderr 为空。
- 红线自检：未触碰生产环境、未改客户数据、未写密钥、未 push；未把“未验证”写成“已排除”。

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

- 交付记录：docs/engineering/tasks/交付-IMPROVE-P0-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
