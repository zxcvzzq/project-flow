---
title: P0A-02 CLI 参数解析与两个静默 bug
doc_type: task
status: READY
owner: 施工子 Agent B
reviewer: 主会话
last_verified: 2026-10-24
verified_against: 4abe660
risk: L2
---

# 任务单 · P0A-02 CLI 参数解析与两个静默 bug

## 基本信息

- 标题：用 `node:util.parseArgs` 替换手写解析，修掉两个静默通过，补命令级测试
- 主责 Agent：施工子 Agent B
- 审查人：主会话（非实现者）
- 验收人：主会话
- 状态：READY
- 验证等级：L2（改 CLI 契约与退出码）
- 需求 ID：DESIGN §10.1、§10.2-2、§10.3「写 check-return 前」
- 来源施工目标 / 总计划 ID：P0-a 地基
- 本任务对应的 Outcome ID：P0-a
- 依赖任务 / 契约：与 P0A-01 并行；A 负责 `package.json` / `tsconfig.json` / 安装 devDeps，B **不得**碰这些文件
- 允许修改路径：`src/cli.ts`、`tests/cli.test.ts`（新建）
- 禁止修改路径：`package.json`、`package-lock.json`、`tsconfig.json`、`src/commands/**`、`src/kit.ts`、`tests/index.test.ts`、`tests/scaffold.test.ts`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、`.flow.json`
- 共享资源与隔离方式：同一工作区；A 只 `chmod +x src/cli.ts`、不改内容；B 拥有 `src/cli.ts` 内容
- 预计工作量与关键路径影响：1—2 小时；不阻塞 A，但阻塞所有后续命令

## 施工自检（开工前必答，5 行）

- 权限与范围：不适用——本地 CLI，无鉴权入口；本任务只改参数解析与退出码。
- 事务与副作用：无业务写入；测试只写 `os.tmpdir()` 下的临时目录，结束不清理也不影响仓库。
- 幂等与并发：解析是纯函数式；与 A 并行，文件不重叠；不跑 `npm install`、不跑 `tsc`。
- 拒绝路径：本次负向用例覆盖 4 类——未知标志、缺 `--out` 的 `--check`、`--write` 与 `--check` 互斥、`--kit` 指向不存在路径；全部要求退出 2 且不产生副作用。
- 红线自检：R1—R6 均不适用（无账号/数据/生产/备份/事务/发布），理由见「风险与兼容性」。

## 目标与非目标

- 目标（一句话）：让 CLI 对错误参数**显式失败**，不再静默回落；同时保持现有合法行为不变。
- 非目标：不改 `commands/` 里的业务逻辑、不改 `kit.ts`、不引入依赖、不写 `--json`（后续任务）。
- 背景与当前行为：
  1. `node src/cli.ts index docs --check`（无 `--out`）打印表格并退出 0——`--check` 被静默忽略；
  2. `node src/cli.ts scaffold X --kit /nope`（空格传参）把 `--kit` 当布尔，回落默认启动包并**成功铺目录**；
  3. `--nope` 等未知标志被忽略；`--write --check` 没有互斥校验。
  根因：手写 `parseFlags` 只认 `--key=value`，且没有标志依赖/互斥校验（DESIGN §10.1）。

## 工作项

1. **先写会红的测试** `tests/cli.test.ts`（用 `node:test` + `node:child_process.spawnSync` 调 `process.execPath` + `src/cli.ts`）：
   - C1 `index <tmp> --check`（无 `--out`）→ 退出 2，stderr 含 `--out`；
   - C2 `scaffold <tmp>/new --kit /nope`（**空格形式**）→ 退出 2，且 `<tmp>/new` 不被创建；
   - C3 `index <tmp> --nope` → 退出 2，stderr 含 `--nope`；
   - C4 `index <tmp> --out=x --write --check` → 退出 2；
   - C5 `version` → 退出 0；
   - C6 `scaffold <tmp>/ok --kit=<fake kit>`（有效路径）→ 退出 0，目录被创建（回归）；
   - C7 `index <tmp> --out=<file> --write` 后再 `--check` → 退出 0（回归）。
   - 测试辅助：用 `mkdtempSync(join(tmpdir(),'flow-cli-'))`；fake kit 只需写一个含 `## V4.4` 的 `版本说明.md`。
2. **记录先红**：在改实现前跑 `node --test tests/*.test.ts`，把 C1/C2/C3/C4 的失败输出贴进交付记录。
3. 重构 `src/cli.ts`：
   - 用 `import { parseArgs } from 'node:util'`；
   - 每个命令声明自己的 options 与合法组合；`strict: true`、`allowPositionals: true`；
   - 统一 `fail(message, code = 2)`：写 stderr，带命令用法与修法，**不打印堆栈**；
   - `--kit` 的 `--kit=value` 与 `--kit value` 都要工作；
   - `--exclude` 可重复，合并为数组；
   - `--check` 必须配 `--out`；`--write` 与 `--check` 互斥；未知标志/缺值 → 2；
   - 保持合法路径不变：无 `--out` 打印；`--out` 无 `--write` 打印；`--check` 一致 0 / 不一致 1；`scaffold` 成功 0、启动包无效 2。
4. 跑全量测试，记录绿。

## 验收判据

| ID | 可观察结果 | 验证方法 | 通过条件 | 证据位置 |
|---|---|---|---|---|
| B1 | `--check` 缺 `--out` 显式失败 | C1 | 退出 2，stderr 含 `--out`，stdout 不含索引表 | 交付记录 |
| B2 | 空格形式 `--kit` 生效 | C2 | 退出 2，目标目录不存在 | 交付记录 |
| B3 | 未知标志显式失败 | C3 | 退出 2，stderr 含 `--nope` | 交付记录 |
| B4 | 互斥组合显式失败 | C4 | 退出 2 | 交付记录 |
| B5 | 原有行为不回归 | C5/C6/C7 + 既有 5 条 | 全部通过 | `node --test tests/*.test.ts` |
| B6 | 先红后绿有记录 | 交付记录 | 包含改实现前的失败输出与改后通过输出 | 交付记录 |
| B7 | 无越界改动 | `git status --short` | 只出现 `src/cli.ts`、`tests/cli.test.ts`、交付记录 | 交付记录 |

## 风险与兼容性

- 权限/隐私/安全风险：无。
- 数据迁移/事务/副作用：无。
- API/配置兼容性：CLI 参数行为收紧（以前被忽略的非法参数现在退出 2）。这是有意为之；README 的用法不变，未知标志从“忽略”变为“报错”。
- 回滚或前向修复方案：单文件回滚；测试可单独删除。
- 红线逐条：R1 无越权面；R2 不引入密钥；R3 无备份；R4 无凭证；R5 无事务写入；R6 无生产环境。

## 文档影响（必填）

| 阶段 | 影响判断 / 需更新文档 | 权威来源 | 责任人 | 完成证据或无需更新理由 |
|---|---|---|---|---|
| 计划前 | README「已知问题」两条将在修复后过期 | README | 主会话 | 本任务不改 README；验收后由主会话同步 |
| 实现后 | CLI 用法不变，无需新增文档 | DESIGN §5 | 主会话 | 退出码语义与 DESIGN 一致 |
| 验证前 | 无生成物 | — | — | — |
| 评审/交付 | 交付记录 | 本任务书 | B | 交付记录文件 |

## 验证计划

- 静态检查：本任务不跑 `tsc`（A 负责接入；主会话合并后复跑）
- 单元测试：`node --test tests/*.test.ts`
- 集成/端到端：CLI 级子进程测试即本任务的集成层
- 负向测试：C1—C4
- 环境限制及未验证项：`--json` 输出、`brief`/`check-return` 不在本任务范围

## 交付方式

- 分支 / worktree：无，直接改工作区（文件所有权隔离）
- 交付记录路径：`docs/engineering/tasks/交付-P0A-02-CLI.md`
- 交给谁审查与验收：主会话
- **不要 `git add` / `git commit` / `git push`**

## 经验与知识检索

- 开工前检索关键词/模块/风险：`parseArgs`、`--kit`、`--check`、退出码、静默回落
- 相关规则、决策、经验 ID：DESIGN §10.1、§10.3；D5「不静默」
- 采用或不适用的理由：
  - L-001「静默回落 = 事故」（DESIGN §10.1）：两条 bug 都属此类，必须显式失败。
  - L-002「先红后绿」：先提交失败用例输出，再改实现。
  - L-003「路径写错会静默通过」（work_sheet_server 教训）：负向用例必须证明路径真的通到目标行为，不能只断言 404/非零。
- 需要验证的旧知识：`node:util.parseArgs` 支持 `multiple` 与 `strict`（Node 24 已确认）

## 交付与恢复

- 失败尝试记录：如有，记录命令与输出
- 当前状态快照/交接位置：工作区 HEAD `4abe660`
- 新增问题/经验/知识/规则 ID：无新增（或如实登记）
- 若无新增，明确写“无新增”。
