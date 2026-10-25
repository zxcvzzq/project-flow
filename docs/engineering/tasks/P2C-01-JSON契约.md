---
title: P2C-01 JSON/错误契约冻结
doc_type: task
status: READY
owner: 施工子 Agent S
reviewer: 主会话
last_verified: 2026-10-25
verified_against: 63392e1
risk: L2
---

# 任务单 · P2C-01 JSON/错误契约冻结（RV-15）

## 基本信息

- 标题：所有 `--json` 输出加 `schemaVersion`；`--json` 失败输出结构化错误 JSON；冻结兼容策略
- 主责 Agent：施工子 Agent S
- 审查人：主会话
- 状态：READY
- 验证等级：L2（跨命令输出契约）
- 来源：DESIGN §17.3、RV-15
- 允许修改路径：`src/cli.ts`、`src/commands/*.ts`（只为 JSON 形态/错误映射所必需）、`src/core/*.ts`（只读类型/包装所必需）、`tests/**`、`docs/engineering/tasks/交付-P2C-01-JSON契约.md`
- 禁止修改路径：`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录
- 依赖：HEAD `63392e1`
- 预计工作量：1 天

## 施工自检（5 行）

- 权限与范围：不适用——本地 CLI。
- 事务与副作用：无写入（除既有命令）。
- 幂等与并发：输出纯数据；同输入同输出。
- 拒绝路径：`--json` 下错误必须输出合法 JSON，不能混人类文案到 stdout。
- 红线自检：R1—R6 不适用。

## A. 成功 JSON 契约（schemaVersion 1）

所有 `--json` 成功时 stdout 恰好一个 JSON 对象：

- 对象型（check-return/doctor/score/handoff/gate）：在原对象顶层加 `"schemaVersion": 1`。
- 数组型（lesson list、evidence list）：改为 `{"schemaVersion":1,"entries":[...]}`。
- 单条型（evidence add）：改为 `{"schemaVersion":1,"entry":{...}}`。
- lesson suggest：在 `{entries,limit}` 上加 `"schemaVersion":1`。
- 字段只增不改；原有字段名/类型保持（数组包装是本次唯一破坏性变更，插件按 v1 读）。

## B. 错误 JSON 契约

当 argv 里出现 `--json` 且命令失败（exit 1/2）时：

- stdout 恰好一个对象：
  ```json
  {"schemaVersion":1,"ok":false,"error":{"code":"input","message":"…","hint":"…","path":"…"}}
  ```
- `code` 取值：`usage`、`input`、`config`、`evidence`、`conflict`、`internal`。
- `hint`/`path` 可选（无则不输出）。
- stderr 为空；退出码保持 1/2。
- 不带 `--json` 时保持现有人类错误文本不变。
- `check-return` 的“检查跑完但有 findings”仍是成功对象（`ok:false` + findings），不是错误信封；只有输入/读取/解析失败才走错误 JSON。
- `score` 证据非法（exit 1）属于错误信封（`evidence`），不是报告。
- `lesson add` 重复/缺字段（exit 1）属于错误信封（`input`/`conflict`）；`gate` 失败是报告（exit 1，`ok:false`），不是错误信封。

## C. 实现建议

- `src/cli.ts` 统一：
  - `const JSON_MODE = process.argv.includes('--json')`（注意 `--json` 作为值的情况不存在）；
  - `emitJsonError(code, message, hint?, path?, exitCode)` 写 stdout 并返回退出码；
  - `fail()` 在 JSON_MODE 下走 `usage` 错误信封；
  - 各 `report*Error` / `internal` 分支在 JSON_MODE 下走信封。
  - 成功输出统一 `withSchema`/`entries`/`entry` 包装。
- 不改命令核心逻辑；不改人类输出。
- 更新帮助：说明 `schemaVersion=1` 与错误 JSON。
- 更新所有既有 `--json` 测试断言；新增错误 JSON 测试（至少 usage/config/input/evidence/internal 各一条，覆盖 check-return、score、lesson、evidence、gate 代表命令）。

## 验收判据

| ID | 可观察结果 | 验证方法 | 通过条件 |
|---|---|---|---|
| S1 | 对象型成功 | doctor/check-return/score/handoff/gate `--json` | 顶层 schemaVersion=1，原字段在 |
| S2 | 数组/单条/检索 | lesson list、evidence list、evidence add、lesson suggest | schemaVersion + entries/entry 形状正确 |
| S3 | 错误 JSON | 各命令 `--json` 坏输入 | stdout 仅错误对象，stderr 空，exit 1/2 |
| S4 | 人类模式不变 | 不带 `--json` | 现有文本/退出码不回归 |
| S5 | 成功但 ok=false | check-return findings / gate failed | 仍是报告对象，非错误信封 |
| S6 | 全量闸门 | `npm run check` | 310 + 新增全绿 |
| S7 | 边界 | `git status` | 只允许路径 |

## 交付

- 交付记录 `docs/engineering/tasks/交付-P2C-01-JSON契约.md`（先红/后绿、S1—S7、兼容说明）
- 不要 git add/commit/push
- 最后回报：改动文件、命令+退出码、契约样例、未验证项、偏离

## 复核结论（2026-10-25，主会话）

- ACCEPTED；326/326。
- 成功 schemaVersion/数组与单条包装、失败错误信封、六类 code、人类模式回归均符合。
- 记录：成功时 stderr 可有警告；无 `--json` 的命令不承诺成功形状；`lesson add` conflict 映射暂不可达；无机器 schema 校验。
- 审查记录：[`../review/审查-P2C-01-2026-10-25.md`](../review/审查-P2C-01-2026-10-25.md)。
