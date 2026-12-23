# C1 · 冻结导出合同、CLI 参数/帮助契约与无 runtime.json 依赖

判据 ID：C1　结论：PASS（builder 自测；独立审阅由 lead 进行）

## 实现

- 新增纯核心 `src/core/task-preflight.ts`：不 import `node:*`、不读 `process.env`、不用 `Date.now`/`new Date()`/`Math.random`；导出 `preflightTaskPackage(options)`（以及 `renderTaskPreflightReport`、`mergeTaskPreflightFrozenInputs`、`isSafeFrozenInputPath`）。
- 新增只读命令层 `src/commands/task-preflight.ts`：精确导出 `export const TASK_PREFLIGHT_USAGE: string` 与 `export function runTaskPreflight(argv: string[]): number`，并重导出 `preflightTaskPackage`。只读导入 `node:crypto/fs/path/util`、`../core/task-package.ts`、`../core/task-preflight.ts`、`./task.ts`。
- 支持 `--task=<task.json> [--book=<book.md>] [--dir=<dir>] [--role=<role>] [--frozen-inputs=<file.json>] [--json]`；`--help` / `-h` / `help` stdout 输出 USAGE 并 exit 0。
- 退出码：0 无 error findings；1 有 error findings；2 用法错误、缺失/不可读/非 UTF-8 的 --task 或 --frozen-inputs 文件、非法 JSON、非法 --role、不存在 --dir、坏 --frozen-inputs 文件格式；全部无 stack。`--json` 错误信封为 stdout 单行 `{schemaVersion:1,ok:false,command:"task-preflight",error:{code,message}}`，stderr 为空。
- USAGE 正文与 human 报告均明示 `boundary: "author-preflight-only"`，并写明不替代 lead 审签、独立审计或 PF-AUTHOR-01B 外部来源证明；JSON 报告有 `boundary:"author-preflight-only"` 字段。
- 全程不要求也不读取 runtime.json / 预算文件（fixture 目录内无 runtime.json、quota.jsonl，仍 exit 0）。未改 `src/cli.ts` 与 `src/commands/task.ts`（见 C5）。

## 证据

- `C1-smoke.log`：`--help` exit 0 且 stderr 0 字节；缺 --task JSON envelope + exit 2；非法 --role JSON envelope + exit 2；真实任务包 `--json` exit 0（boundary/authoring/frozenInputs 摘要），stderr 0 字节。
- `C4-green.log` 第 1–6 行（C1 六个独立 test）：exports/help/USAGE boundary；缺 --task/未知 flag/重复 flag/空值/位置参数 exit 2；缺失/不可读/非 UTF-8/非法 JSON 任务文件 exit 2；非法 --role 与不存在 --dir exit 2（另有合法 --role 一致与不匹配 finding）；坏 --frozen-inputs 文件五种格式 exit 2；core 纯净且无 runtime.json 依赖。
- `C4-exits.txt`：red=1，green=0（35/35），targeted=0（109/109），typecheck=0，docs:check=0。
