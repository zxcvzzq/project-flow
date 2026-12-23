# C5 — 旧命令回归、守卫与统一错误契约复验

时间：2026-12-23T17:32Z 前后。

## 命令与结果

`cd /Applications/My_everything/dsh/project-flow && node /private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c5.mjs > docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/logs/C5-run.log 2>&1` → shell exit **0**；`SUMMARY {"total":67,"failed":0}`。基线比较对象为临时导出的 S_W2 `376e8583…` 代码树；夹具均在 `/private/tmp`。归档 `harness/c5.mjs`、`harness/c5-results.json`。

## 旧命令 OP-002 回归（同夹具，S_W2 vs D_BATCH）

逐项比较 stderr、stdout 与退出码：`task new`、`task validate`、`evidence add`、`evidence list`、`evidence verify`、`check-return`、`brief`、`dispatch` 默认 full（非 role-view）、`role-view compile/check`、`version` 的默认人类输出与 JSON（适用者）均逐字节相同且退出 0；`task new` 生成字节与 `evidence add` 写后文件快照也相同。`dual-seat status` 对不存在的空 state-dir，两版均退出 2 且 JSON/人类输出相同（state_not_found）；这是回归等价，不是新缺陷。

## 守卫/回归测试

`node --test tests/cli.test.ts tests/json-contract.test.ts tests/e1-four-entry.test.ts tests/run-evidence-runner.test.ts tests/run-budget-evidence-runner.test.ts tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts` → exit 0；见 `logs/C5-guard-tests.log`（由审计在 D_BATCH 独立运行）。新增入口未触碰 `e1-four-entry` 守卫文件。

## 5 个新入口错误契约

覆盖 delivery check、task preflight、evidence manifest create/verify、contract compile/check、receipt skeleton/check：缺必填项、未知 flag、空值、坏/缺失文件、非法 JSON 每类均实跑 exit 2；stdout 单行 JSON（schemaVersion=1, ok=false, error.code 为字符串），stderr 严格为空，且无 `\n    at ` / TypeError / SyntaxError 堆栈。带 `--out` 的拒绝样例还断言目标文件不存在。共 34 个 E 系列断言全部 pass（C5-E1…E5，见 C5-run.log）。

## 审计自身修订记录

首轮夹具误用 `--allowed=docs/engineering/evidence/**` 被 `task new` 正确拒绝；其后夹具的 receipt 缺 CR-06 先红后绿记录，使新旧 check-return 等价地 exit 1；补齐夹具的记录后重跑 67/67（两版一致 exit 0）。第二轮失败原件保留 `logs/C5-run.attempt2-fixture-missing-red-green.log`，均非产品缺陷。