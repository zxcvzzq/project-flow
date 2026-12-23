# C2 · task validate、authoring 联合摘要、身份绑定、旧任务 ID 与占位符机检

判据 ID：C2　结论：PASS（builder 自测；独立审阅由 lead 进行）

## 实现要点

- `taskValidate`：命令层直接调用 `validateTaskFile({ taskPath, dir?, expectedRole?, cwd })`（`src/commands/task.ts` 未改）并原样并入 findings；含 shared parser、brief 可渲染性、角色写集合同、`repo.head`/`delivery.base` 提交解析、TBD/TODO 占位。
- 占位符：对 task JSON 原文与任务书原文用与 `src/core/exec-contract.ts` 相同的 `\{\{[^{}\r\n]*\}\}` 正则报 `UNRESOLVED_PLACEHOLDER`（field=task/book，message 带行号与命中文本）；对 task JSON 叶子字符串与任务书 frontmatter 字段值等于 `待填`/`<待填>` 报 `UNRESOLVED_PLACEHOLDER`（精确 field，如 `self_check[0]`、`book.frontmatter.owner`），不扫正文 prose；合法 fixture 正文含 `待填` 仍 exit 0。
- authoring 声明：直接调用 `validateAuthoring(task.authoring, { id, planVersion, requireDeclaration:true })`，错误码 `AUTHORING_INVALID`、field 取 `AuthoringError.field`；读取 `--book` 或同目录 `任务书-<id>.md`；书为严格 UTF-8、纯 LF（拒绝 CRLF、NUL、BOM；TextDecoder fatal）；frontmatter 恰一行合法 `content_sha256`（缺失/重复/格式或归属块不合法分别有 `BOOK_CONTENT_SHA256_MISSING/DUPLICATE/INVALID`）。
- 摘要：调用 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 重算联合摘要并与任务 JSON `authoring.content_sha256`、书 frontmatter `content_sha256` 三方比对（`AUTHORING_DIGEST_MISMATCH`）；若声明值仅等于 `canonicalPlanningPackageDigest(taskRaw)`，明确报 `LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE`（exit 1，绝不放行）。重算抛错报 `AUTHORING_DIGEST_INVALID`。
- 无 `authoring` 的旧任务包：`authoring: { status: "skipped", reason: "authoring_not_declared" }`，绝不 `passed`；缺默认书只告警、不报错（显式 `--book` 缺书仍报 `BOOK_MISSING`）。
- 书↔包身份（书已读时）：frontmatter title 必须等于 task.title 或绑定当前 id（兼容 brief 的 `Task book · <id>` 形态）；H1 必须包含当前 id；frontmatter `plan_version` 必须等于 task.plan_version；frontmatter `authoring.output_ref` 必须等于 task.authoring.output_ref；违者 `BOOK_ID_MISMATCH`（field=book.title / book.h1 / book.plan_version / book.authoring.output_ref）。
- 旧任务 ID：只扫 `allowed_paths`、`criteria[].evidence`、`output_schema.receipt`、task `authoring.output_ref` 及书 frontmatter title / H1 / `authoring.output_ref`，用大写任务 ID token 正则找 != 当前 task.id 的 token，报 `STALE_TASK_ID` 并定位 field；`required_reading` / `forbidden_paths` / `dependencies` 中引用其他任务 ID 不扫、不误杀。

## 证据（全部为 `C4-green.log` 中的独立 test，exit 0）

| 要求 | 覆盖 test（green log 行） |
|---|---|
| 合法 authoring+waiver 任务包/书 exit 0 | 行 7（report 字段、authoring passed、三方摘要相等、frozenInputs skipped 精确形状） |
| 缺书 exit 1 | 行 8 `BOOK_MISSING`（含显式 --book 缺书） |
| CRLF / 非 UTF-8 书 | 行 9 `BOOK_ENCODING_INVALID` |
| 重复摘要行 | 行 10 `BOOK_CONTENT_SHA256_DUPLICATE` |
| 单字节篡改 | 行 11 `AUTHORING_DIGEST_MISMATCH`（field=book.content_sha256） |
| planning-only 冒充 | 行 12 `LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE` |
| output_ref 版本不符 v1 对 plan_version 3 | 行 13 `AUTHORING_INVALID` field=authoring.output_ref |
| 角色写集越界 | 行 14 `ROLE_READ_ONLY_PATH`（task validate 同判） |
| 双花括号占位 | 行 15 `UNRESOLVED_PLACEHOLDER`（task 与 book 两处） |
| 待填 占位（不误杀正文） | 行 16 `self_check[0]` / `book.frontmatter.owner`，含 prose `待填` 的干净 fixture exit 0 |
| 借用旧任务证据/回执（STALE_TASK_ID） | 行 17（criteria[0].evidence、output_schema.receipt）、行 18（allowed_paths[4]） |
| 合法历史引用不误杀 | 行 19（required_reading/forbidden_paths/dependencies 引用其他任务 ID 仍 exit 0） |
| 旧任务包无 authoring 记 skipped | 行 20（skipped+reason；删书仍 exit 0 带 warning） |
| 书↔包身份绑定 | 行 21（title/plan_version/output_ref 不符 → BOOK_ID_MISMATCH；brief 形态 title 可通过）、行 22（H1 不含当前 id → BOOK_ID_MISMATCH；书 title/output_ref 残留其他 id → STALE_TASK_ID） |

其它：`C1-smoke.log` 中真实 `PF-CLI-AUTO-PREFLIGHT-01.task.json` + 同目录任务书 preflight exit 0、authoring passed、findings 0。`C4-exits.txt` 记录 green exit 0。
