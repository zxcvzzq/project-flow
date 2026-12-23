# C3 — 退出码分层、legacy 兼容、warning 透传与只读零副作用

## 结论

通过（机械测试范围内）。

## 退出码与兼容行为

- exit 2 输入/环境错误覆盖：缺失/目录型不可读 task 或 receipt、不可读/缺失 stdout、非 UTF-8 的 task/receipt/stdout、非法 JSON task、非对象 task JSON、非 git 目录、不可解析 base、旧包显式 `--stdout`、git 不可启动（PATH 为空）。测试断言 JSON 错误信封合法、单行、stderr 空、无 stack、无伪造 report/steps；人类模式也无 stack。
- 旧任务包（顶层无 `output_schema`、无 `--stdout`）：`receiptPreflight` 精确为 `{status:"skipped", ok:null, reason:"output_schema_absent", findings:[], stdoutCompared:false}`，`skippedSteps:["receiptPreflight"]`，写入显式 warning；其余三步全过时总 exit 0。
- 顶层存在但格式非法的 `output_schema`：`receiptPreflight.status="failed"`，总 exit 1，不走退出 2。
- 回执可读且 UTF-8 但 frontmatter 损坏：`receiptPreflight` 报 `FRONT_MATTER_MISSING`，`checkReturn` 的 `CheckReturnInputError` 折叠为 `status:"failed"` 的 `CHECK_RETURN_INPUT_ERROR` finding（summary.errors=1），其余子检继续，总 exit 1。
- warning 透传（OP-002）：taskValidate 的迁移/冲突 warnings、checkReturn 的 experience/doc_impact warnings、CR-12 warning-severity findings 同时保留在步骤原字段与顶层 `warnings`；JSON 下 stderr 严格为空；人类模式在 stdout 的 warnings 段逐条出现。测试覆盖回执把自身 receipt 路径列入 `## 变更文件` 触发的 CR-12 self-reference warning。

## 严格只读证据

- 测试对临时 git 仓库整目录（含 `.git/` 内文件）做路径→SHA-256 快照，并比较 `git status --porcelain`；分别跑正向 exit 0、tracked 尾随空白 exit 1、无效 base exit 2 前后，快照与状态全部相同，无 `.git/index.lock` 或任何 `.lock` 残留。
- 复用 `checkReturn` 内部的 `git status` 未自带 `--no-optional-locks`；命令层仅在同步调用 `validateTaskFile`/`checkReturn` 期间临时设置 `GIT_OPTIONAL_LOCKS=0` 并在 finally 原值恢复，避免 git 的可选 index refresh 改动 `.git/index`。实测修复后上述三路径快照一致；未修改 check-return 源模块。
- 唯一命令写入是 stdout/stderr；测试夹具全部位于系统 tmpdir 并在 teardown 清理。

## 验证证据

- `node --test tests/delivery-check.test.ts` → exit 0，28 pass（`C4-red-before-green-green.log`）。
- 定向回归 → exit 0，167 pass（`C4-directed-regression.log`）；`npm run typecheck` → exit 0；`npm run docs:check` → exit 0。
