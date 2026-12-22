---
title: "新增 flow task ids 只读子命令 · PF-TOKEN-02-EVAL-01-T4"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: evaluation-builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: b2a25d567ec485b719eb5f4426d7b8f4795c12d2
authoring:
  seat: Astra
  output_ref: astra-01/PF-TOKEN-02-EVAL-01-T4/v1
  content_sha256: 12f623bd49896a1e1e9ad543310e1036f0dd5d2308a786e8653bee59473667a6
---

# PF-TOKEN-02-EVAL-01-T4 · 新增 flow task ids 只读子命令

> 评估题草案，待 lead 审签与冻结；未纳入正式任务，不得落 main。

## 详细规格

### core：`src/core/task-ids.ts`
导出 `listTaskIds(projectDir: string): string[]`：
- 只直接读 `<projectDir>/docs/engineering/tasks` 下文件名以 `.task.json` 结尾的普通文件（不递归子目录、不默认任何其它路径）。
- 读取并 `JSON.parse`，取顶层 `id`：必须是非空字符串。缺少/非字符串、坏 JSON、文件读取失败都抛 `Error`（消息包含相对/问题文件名），不得跳过坏文件。
- 返回所有 id，按 JavaScript 默认字符串排序 `.sort()`；重复值保留。目录不存在/不可读抛 Error；没有 task 文件返回 `[]`。
- 纯读取，不修改任何文件。

### CLI：在既有 `task` 命令下增加 `ids`
- `node src/cli.ts task ids [--dir=<project-dir>] [--json]`，`--dir` 默认当前工作目录。`--json` 成功 stdout 只有一行 `{"schemaVersion":1,"ok":true,"ids":["..."]}` 并 exit 0；无 `--json` 每行一个 id。
- 未知/重复选项、缺值、目录/任务文件错误 exit 2，无堆栈；`--json` 时错误结构沿用现有 CLI 的 JSON 错误风格。
- 保持 `task new` / `task validate` 及既有测试行为；`node src/cli.ts help` 或 task usage 提及 ids。

在 `tests/task-ids.test.ts` 写至少 8 个 node:test 严格断言用例，至少覆盖排序、忽略非 task 文件、空目录、重复 id、坏 JSON/缺 id、CLI JSON 成功、目录/选项错误 exit 2。使用临时目录，不依赖时间/网络/模型。

## 判据

- **C1** src/core/task-ids.ts 导出 listTaskIds(projectDir:string):string[]：只读 <projectDir>/docs/engineering/tasks 下直接以 .task.json 结尾的普通文件、解析 JSON 取非空 string id，按默认字典序排序返回（重复值保留）。坏 JSON/缺 id/读目录失败抛 Error 并含问题文件名。不得写入或扫描子目录。 证据 `node --test tests/task-ids.test.ts`。
- **C2** 在 src/cli.ts 的既有 task 命令接 `task ids [--dir=<project-dir>] [--json]`：dir 默认当前目录；成功 --json stdout 一行 {"schemaVersion":1,"ok":true,"ids":[...]}、exit 0；无 --json 每行一个 id；无效/未知选项、缺目录、坏任务文件 exit 2 且无堆栈，不能静默跳过坏文件。task new/validate 既有行为与全量测试不回归；help/usage 提及 ids。 证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T4/C2.md`。
- **C3** tests/task-ids.test.ts 用 node:test+strict assert 且至少 8 个用例，覆盖排序、忽略非 task 文件、空目录、重复 id、坏 JSON/缺 id、CLI JSON 成功、默认 dir 或 --dir 与未知选项 exit 2；node --test、npm run typecheck、npm run docs:check exit 0；只改 allowed_paths 并交十节回执。 证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T4/C3.md`。

## 交付边界

- 只写 allowed_paths：src/core/task-ids.ts、src/cli.ts、tests/task-ids.test.ts、docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T4/**、docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T4.md。
- 按 output_schema 十节写回执；自报不代替隐藏 grader。
- 以 lead setup 冻结的 PF_SETUP_OID 为 base 运行 `check-return`；不为评估题伪造正式 gate。
