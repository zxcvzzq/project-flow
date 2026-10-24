---
title: P1C-01 git diff 对照与全流程案例
doc_type: task
status: READY
owner: 施工子 Agent Q
reviewer: 主会话
last_verified: 2026-10-25
verified_against: 812bc79
risk: L2
---

# 任务单 · P1C-01 git diff 对照与全流程案例

## 基本信息

- 标题：`check-return` 增加 `--base` 实际 diff 对照（CR-12）；补初始化→任务书→回执→门禁→证据→交接真实案例
- 主责 Agent：施工子 Agent Q
- 审查人：主会话
- 状态：READY
- 验证等级：L2
- 来源：DESIGN v0.10 §15.1 RV-10、RV-17
- 允许修改路径：`src/core/rules.ts`、`src/commands/check-return.ts`、`src/cli.ts`（只加 `--base`、帮助、规则数）、`tests/**`、`docs/engineering/tasks/交付-P1C-01-diff与案例.md`
- 禁止修改路径：其他 `src/**`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录
- 依赖：HEAD `812bc79`
- 预计工作量：1 天

## 施工自检（5 行）

- 权限与范围：不适用——本地 CLI，读 git/回执。
- 事务与副作用：`check-return` 只读；E2E 测试只写临时目录。
- 幂等与并发：纯检查；同输入同输出。
- 拒绝路径：git 读取失败/`--base` 非法 → exit 2；实际改动未声明 → exit 1（CR-12）。
- 红线自检：R1—R6 不适用。

## A. CR-12 实际 diff 对照

现状：`check-return` 只核对回执 `## 变更文件` 的声明路径，漏报实际改动即可绕过。

要求：
- 新增 `--base=<ref>`（可选）。提供时：
  - 在 `--repo`（默认 cwd）内运行 git：`git rev-parse --show-toplevel`、`git diff --name-only <base>...HEAD`、`git status --porcelain`（含未跟踪）。
  - 归一为仓库相对 posix 路径；排除回执文件自身（若在仓库内）与 `.git`。
  - 新增 **CR-12**：实际改动路径必须 ⊆ 回执 `## 变更文件` 声明；有未声明路径 → error，点名路径。
  - 声明了但实际没改：只 warning（不阻断）。
  - `--base` 非法/仓库读不到 → exit 2。
- 未提供 `--base`：
  - 保持现有 CR-04/05/08/09/11 行为；
  - stderr 增加 warning：“未提供 --base，越界检查仅基于回执声明；实际改动可能漏报（范围受限）”。
  - 非 git 仓库同理，不报错。
- `IMPLEMENTED_RULE_IDS` 加 CR-12；帮助规则数 9→10；`--json` 的 findings 含 CR-12，warnings 可含范围受限/声明多余。
- 测试（临时 git 仓库）：
  - 实际改动与声明一致 → exit 0，无 CR-12；
  - 实际多改一个未声明文件 → exit 1，仅 CR-12；
  - 声明多一个没改的文件 → exit 0 + warning；
  - `--base` 不存在/非 git → exit 2；
  - 不带 `--base` → exit 0 + 范围受限 warning；
  - 回执文件在仓库内时不被误判（排除）。

## B. 全流程真实案例（RV-17）

新增 `tests/e2e-flow.test.ts`（或等价），在临时目录构造最小启动包与项目，串起：

1. `scaffold`（`--kit` 指向临时最小 kit：版本说明/标准/清单/角色卡）；
2. 写一份**扁平** task.json + 回执；
3. `brief` 生成任务书（exit 0）；
4. `check-return` 校验回执（exit 0；可用 `--base` 对照）；
5. `gate` 跑一步 `node -e "process.exit(0)"`（exit 0；报告生成）；
6. `evidence add` 登记一个临时文件（exit 0，index 正确）；
7. `handoff` 读 gate 报告（适用性 current）。

- 全部在临时目录，不读活启动包；测试结束清理。
- 断言每步 exit 0 与关键产物存在；这是“能用”的证据，不追求覆盖所有边界。

## 验收判据

| ID | 可观察结果 | 验证方法 | 通过条件 |
|---|---|---|---|
| Q1 | 实际 diff 一致 | 临时 git | exit 0 |
| Q2 | 漏报实际改动 | 临时 git | exit 1，仅 CR-12，点名 |
| Q3 | 声明多余 | 临时 git | exit 0 + warning |
| Q4 | 无 `--base`/非 git | 夹具 | exit 0 + 范围受限 warning |
| Q5 | `--base` 非法 | 夹具 | exit 2 |
| Q6 | 全流程 | E2E 测试 | 七步全 0，gate/handoff 可用 |
| Q7 | 全量闸门 | `npm run check` | 289 + 新增全绿 |
| Q8 | 边界 | `git status` | 只允许路径 |

## 交付

- 交付记录 `docs/engineering/tasks/交付-P1C-01-diff与案例.md`（先红/后绿、Q1—Q8、偏离）
- 不要 git add/commit/push
- 最后回报：改动文件、命令+退出码、未验证项、偏离

## 复核结论（2026-10-25，主会话）

- ACCEPTED；296/296。
- `--base` 时实际改动 ⊆ 声明；漏报 exit 1（仅 CR-12），声明多余 warning；无 `--base` 明确“范围受限”。
- E2E 七步（scaffold→brief→check-return→gate→evidence→handoff）全 0，handoff 适用性 current。
- 未验证：`--repo` 子目录、rename/copy、Windows 路径；E2E 是最小流程。
- 审查记录：[`../review/审查-P1C-01-2026-10-25.md`](../review/审查-P1C-01-2026-10-25.md)。
