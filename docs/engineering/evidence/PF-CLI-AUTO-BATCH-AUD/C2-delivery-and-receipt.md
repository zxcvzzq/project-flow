# C2 — flow delivery check 与 flow receipt 独立实跑复验

时间：2026-12-23T17:26Z 前后；只在 `/private/tmp/pf-cli-auto-batch-aud.7Hdvwa/` 建夹具并向审计 evidence 目录写日志。

## 命令与结果

`cd /Applications/My_everything/dsh/project-flow && node /private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c2.mjs > docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/logs/C2-run.log 2>&1` → shell exit **0**；`SUMMARY {"total":41,"failed":0}`。独立夹具由 D_BATCH 的 `node src/cli.ts` 真子进程驱动；归档 `harness/c2.mjs`、`harness/c2-results.json`。

## 源码核对（在 D_BATCH 只读）

- `src/core/delivery-check.ts` 为纯聚合与 git 诊断解析，无文件/git/时钟访问；`src/commands/delivery-check.ts:14,382` 真实调用 `validateTaskFile`，`:399,404` 调用 `parseReceiptTaskSpec/checkReceiptText`，`:421` 调用 `checkReturn`，`:441` 调用 `git --no-optional-locks diff --check <resolvedBase>`；`:122-142` 对同步校验调用临时设置并恢复 `GIT_OPTIONAL_LOCKS=0`。
- `src/commands/delivery-check.ts` 对 git 子进程退出码：仅 0 且无 hit 才 passed；2 为 failed 且 `exitCode:2`、总命令 exit 1；其它状态抛环境错误 exit 2；没有复制 CR/DOC 规则。`src/commands/receipt.ts:171,246` 直接调用 core 的 `parseReceiptTaskSpec/checkReceiptText`。

## 独立实跑观测

- `receipt skeleton` 与 `node src/tools/receipt-helper.ts skeleton` 逐字节相等，全 `待填` 且无预填结论（C2-1a..d）；已存在 `--out` 无 `--force` exit 2 且原文件不变，`--force` 原子替换后仍等于工具字节（C2-1e..g）。
- `receipt check` 未填骨架 exit 1、合规回执 exit 0（C2-2a..b）；`scopeNote` 与导出常量 `RECEIPT_HELPER_SCOPE_NOTE` **全串严格相等**（C2-2c）；尾换行后报 `STDOUT_MISMATCH`，含 0-based offset 与 1-based line（C2-2d）。
- `delivery check --base=<S>` 正向 exit 0、`boundary:"mechanical-preflight-only"`、四个步骤均 passed（C2-3a..c）。
- 负例均总检 exit 1 且后续步骤仍运行：角色写集越界 `WRITE_SET_EXPANSION`、缺节 `SECTION_MISSING`、frontmatter 损坏、`CR-12` 未声明改动、`DOC-01` 漏文档、`--stdout` 差字节 `STDOUT_MISMATCH`；逐项确认 git 退出 2 映射为 `gitDiffCheck.status=failed`、`gitDiffCheck.exitCode=2`、总 exit 1，且另三个子检仍 passed（C2-3f..m）。
- 旧任务包无 `output_schema`：未传 `--stdout` 时 `receiptPreflight` 为 `status=skipped`、`ok=null`、`reason=output_schema_absent`（不是 passed），总 exit0；显式 `--stdout` 则 exit 2（C2-4a,b）。`delivery check` 顶层 warnings 完整保留 `checkReturn` 与 task validate 的 warnings 对象；存在 warning 仍 exit0，`--json` 下 stderr 空（C2-4c..g）。
- 在同一字节快照中，`delivery check` 与 `receipt check` 运行前后目录 0 diff（C2-3d,e）。`--json` 单行 JSON 可解析且错误路径 stderr 为空。

## 审计自身修订记录

首轮 C2-2c 只断言 scopeNote 长度>20；由于任务要求“完整保留”，将断言加强为与 `RECEIPT_HELPER_SCOPE_NOTE` 严格相等后重跑，仍 41/41 通过。首轮日志保留为 `logs/C2-run.attempt1-present-only-scopeNote.log`；这是审计脚本断言加强，不是产品缺陷。