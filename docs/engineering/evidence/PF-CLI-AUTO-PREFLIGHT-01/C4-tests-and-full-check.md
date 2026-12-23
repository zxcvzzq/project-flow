# C4 · 离线测试、先红后绿、定向回归与 OP-008 独占全量门禁

判据 ID：C4　结论：PASS（builder 自测；独立审阅由 lead 进行）

## 测试套件

`tests/task-preflight.test.ts`：仅用 Node 内置 `node:test` / `node:assert/strict`、`node:crypto`、`node:child_process`（本地 git 初始化与运行）与临时目录；无网络、无真实模型、无新依赖；共 35 个独立 test。覆盖：C1 导出/help/参数与输入错误 6 个；C2 合法性、缺书、CRLF、重复摘要、单字节篡改、planning-only 冒充、output_ref 版本、角色写集、双花括号、待填、STALE_TASK_ID（criteria/receipt/allowed_paths）、合法历史引用、旧包 skipped、书↔包 identity 16 个；C3 冻结输入正常/双源合并/冲突/缺失/篡改/符号链接/路径穿越/可写重叠/目录・越界目录/零写入 9 个；C4 跨入口一致性、human/JSON 输出、无 stack、真实任务包 4 个。

## 先红 → 后绿（真实运行，exit 1 → exit 0）

- 先红：在 `src/core/task-preflight.ts` 与 `src/commands/task-preflight.ts` 尚不在仓库（临时移出、随后恢复，不进入提交）时，测试套件先落盘并运行 `node --test tests/task-preflight.test.ts` → **exit 1**（`ERR_MODULE_NOT_FOUND`，tests 1 / pass 0 / fail 1）；原始输出 `C4-red.log`（第 1–35 行）。
- 后绿：恢复实现后同一命令 `node --test tests/task-preflight.test.ts` → **exit 0**，tests 35 / pass 35 / fail 0 / cancelled 0 / skipped 0 / todo 0（`C4-green.log` 末尾汇总）。
- 退出码汇总 `C4-exits.txt`：`C4-red … exit=1`、`C4-green … exit=0`。

## 定向回归、类型检查、文档校验

- `node --test tests/task-preflight.test.ts tests/task-tools.test.ts tests/authoring-source-evidence.test.ts tests/exec-contract.test.ts tests/e1-four-entry.test.ts` → exit 0，tests 109 / pass 109 / fail 0（`C4-targeted-tests.log`）。
- `npm run typecheck` → exit 0，无诊断（`C4-typecheck.log`）。
- `npm run docs:check` → exit 0，`文档校验通过（启动包 v4.6，工具 0.1.0）。`（`C4-docs-check.log`）。

## OP-008 独占全量门禁

- 授权：先向 lead 发 `READY_FOR_FULLCHECK PF-CLI-AUTO-PREFLIGHT-01` 并停等；收到 lead 的 `RUN_FULLCHECK` 授权后，于 2026-12-24T00:40:46+0800 先采样 `ps -axo pid,ppid,etime,command`（剔除采样自身 bash -c 后 0 条 `node --test` / `npm run check` / `npm test` 进程），再独占启动单一 `npm run check` 后台 job（`bash-79f744a68c544e3d`），期间未再启动任何其它测试进程；00:46:34 复采仍为 0 条。
- 命令：`npm run check`（= `npm run typecheck && npm test` → `tsc --noEmit` 与 `node --test tests/*.test.ts`）。
- 结果：**exit 0**；汇总 `ℹ tests 2538` / `ℹ pass 2538` / `ℹ fail 0` / `ℹ cancelled 0` / `ℹ skipped 0` / `ℹ todo 0` / `ℹ duration_ms 341651.476333`；job startedAt=1798044046858 finishedAt=1798044389688（wall 342830 ms）、`FULL_CHECK_EXIT=0`。
- 原始日志 `C4-full-check.log`（2579 行，311370 字节，sha256 `fdbfaa9cdec4e7f2ddde1a45c8ef5625de10b086007abf93d34b559405a071f2`，末行 `FULL_CHECK_EXIT=0`）；采样记录 `C4-full-check-sampling.txt`。
