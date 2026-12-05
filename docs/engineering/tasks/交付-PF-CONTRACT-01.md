---
title: 交付记录 · PF-CONTRACT-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: external-executor (builder)
last_verified: 2026-12-05
verified_against: dcb2990559cf51ff9b41ab12c37324f4b593ec4a
---

# 交付记录 · PF-CONTRACT-01

## 一句话结果

接入 v1.1 派单封本校验。普通 `dispatch` 与 `run` 共享一份已校验的任务包快照，封本、绑定资产或探针核验失败时在输出提示词与启动执行器前返回 exit 2。

## 变更文件

- `docs/DESIGN.md`
- `docs/engineering/experience/GEN-PF-CONTRACT-01.md`
- `docs/engineering/tasks/交付-PF-CONTRACT-01.md`
- `src/commands/dispatch.ts`
- `src/commands/run.ts`
- `src/core/task-package.ts`
- `src/core/contract-seal.ts`
- `tests/contract-seal.test.ts`
- `tests/dispatch.test.ts`
- `tests/run.test.ts`
- `tests/task-package-core.test.ts`

## 逐条判据结论

| 判据 | 施工验证 | 证据 |
| --- | --- | --- |
| C1 | 通过 | 两入口断言非法字段 exit 2；独立生成的合法封本通过。基线与当前 CLI 对同一旧任务包生成的 355 行提示词及 stderr 逐字相同。 |
| C2 | 通过 | 分开注入原始封本摘要和任务包投影摘要错误，分别命中对应检查；含仓库根、未提交/工作区不一致、仓库内封本、目录、符号链接、编码、结构、审批字段、角色缺失和 HEAD 文件模式反例。 |
| C3 | 通过 | 从 64 个零生成封本再回填指针，投影保持不变。临时 Git 仓库逐项提交改动：条款顺序、任务包其他字段、gate、包清单、脚本、配置、测试、二进制夹具、探针，旧封本均被拒绝，升版重批后通过，旧封本、提示词与提交对象均保留。 |
| C4 | 通过 | 覆盖有效与空探针集合、缺少/多出/重复 ID、空交接或角色、角色相同、路径保护或写集重叠、缺少 HEAD 文件与摘要不符。 |
| C5 | 通过 | 同一摘要反例使两入口均 exit 2、stdout 为空、`--out` 无文件、假执行器无哨兵、两份台账无新增；不同 `run --dir` 也在启动前拒绝。 |
| C6 | 通过本地检查 | 隔离副本全量检查、构建、文档检查及固定基线回执对照通过。git 索引在原工作区不可写，提交在同基线本地副本完成。 |

## 验证证据

- 先红。接入校验前执行 `node --test tests/contract-seal.test.ts`，exit 1，`pass 0`、`fail 2`，两条反例都没有报告预期的 `seal_sha256` 或 `task_package ... projection`。
- 后绿。接入后同一命令包含扩展矩阵，exit 0，`pass 16`、`fail 0`。最终版本在隔离副本的全量检查再次执行该矩阵。
- 兼容对照。用开工 HEAD 的 `git archive HEAD src skills` 与工作树分别执行 `dispatch --task=docs/engineering/tasks/PF-CONTRACT-01.task.json --executor=codex --out=<临时文件>`，均 exit 0。提示词和 stderr 各执行 `cmp`，均 exit 0。两份提示词 SHA-256 均为 `f43cf3bbb1c91015bf01410383d01556da964f3cb5ac81549643e92a2362514a`。
- `npm run check` 在交付副本 exit 0，`tsc --noEmit` 通过，`tests 1052`、`pass 1052`、`fail 0`。
- `npm run docs:check` 和 `npm run build` 在交付副本均 exit 0，文档校验报告启动包 v4.6，构建产出版本信息。
- `git diff --check` 和固定基线的 `git diff --name-only` 对照均 exit 0，范围为上述允许路径。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CONTRACT-01.task.json --receipt=docs/engineering/tasks/交付-PF-CONTRACT-01.md --base=cf220c40bf355d9e2758f8a5587124774d4d96a4 --json`，交付副本 exit 0，`errors: 0`。回执载体由 CR-12 对照排除，声明该文件会产生一项非阻塞提示。
- Codex 在原工作区执行显式路径的 `git add -- <文件>` exit 128，`Unable to create .../.git/index.lock: Operation not permitted`，实现验证在同一基线的本地副本完成。lead 复核 `contract-seal` 16 项、全量 `npm run check` 1052 项、`docs:check` 与 `build` 后，在原工作区以 Codex Sol 为作者机械提交实现 `dcb2990`；本回执引用该提交并随后单独提交。

## 未验证

- 真实批准人和探针交接过程、正式 gate、独立审计及 Windows/Linux 实机。正反例使用 macOS / Node 24 的临时 Git 仓库、合成审批与本地执行器。
- `run --managed` 走既有独立接收入口，本次冻结范围覆盖 `buildDispatchPrompt` 与 `runTask`。
- 单次校验无法从当前版本识别同版本换封本的历史，升版和保留既有证据依赖审批流程。

## 自决记录

- 以 `cf220c40bf355d9e2758f8a5587124774d4d96a4` 固定实际改动基线，派单所载 `07f87e0` 之后的准备提交已更新任务包和任务书。
- 以执行目录所属 Git 仓库固定单一 HEAD 供所有 blob 读取，封本相对路径从仓库根解析。
- 以通过核验的任务快照生成封本模式提示词并提供给 `run`，让路由和交付规则与已批准的内容一致。
- Codex 在同基线临时副本完成实现验证；lead 复核后在原仓库机械提交实现 `dcb2990`，回执引用该提交并单独提交，避免实现提交无法被 PF 看到。

## 需要人工复核

独立 auditor 应从占位指针重建封本，分别重放资产和探针篡改，再逐字对照旧任务提示词。请 lead 核对实际封本保管人与资产清单。

## 经验系统交付检查

- 采用 L-001。先在两个入口观察未拒绝的反例，再接入唯一前置校验。
- 采用 L-002。用现有任务包解析验证声明，保留无声明包的旧提示词和警告。
- 采用 LESSON-GEN-013。先验证正例，再断言反例错误字段、退出码与副作用。
- 沿用派单拒选。LESSON-GEN-009 对应破坏性操作或目标闸门，本包无对应操作。LESSON-GEN-016 与 L-001 重叠，LESSON-GEN-017 与 L-002 重叠。
- 保留首轮发现形成的通用经验提案 `docs/engineering/experience/GEN-PF-CONTRACT-01.md`，待主会话审阅。本轮无新增候选。

## 本次发现

- 触发信号: 两份按顺序生成的记录各自内嵌另一份记录的完整字节摘要
- 一句话结论: 冻结格式前用真实序列化字节生成一套材料，检查每个摘要能否按数据依赖顺序计算
- 证据: 首轮填入任一摘要使另一份记录漂移，v1.1 投影正例证明只排除回填指针即可按顺序生成
- 适用范围: 外置批准清单、内置摘要指针与互引制品
- 失效条件: 摘要由第三份独立记录承载，或摘要格式已定义无循环的输入范围
- 复核日期: 2027-03-05

## 建议

按已批准的 v1.1 规范组织独立审计。

## 需要决定

无新增
