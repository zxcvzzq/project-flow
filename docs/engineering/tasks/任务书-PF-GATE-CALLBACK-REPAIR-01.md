---
title: "PF-GATE-CALLBACK-REPAIR-01 · C7 回调边界合成测试等待时序修复"
doc_type: task
status: PREPARED
preparation_status: prepared
author: lead
role: builder
owner: builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 3
last_verified: 2026-12-22
verified_against: 2bf39a39b95dd651721bf8d2e3c8fd098bd7654d
authoring:
  seat: lead
  output_ref: pf-gate-callback-repair-20261222/PF-GATE-CALLBACK-REPAIR-01/v3
  content_sha256: 73f80c88f9ebc26b0623373e9932f29b1a18c959a644a41ce1cfbda2e170e438
---

# PF-GATE-CALLBACK-REPAIR-01 · 短任务书

只修一个测试时序弱点，不碰生产逻辑。工作目录只用 `/private/tmp/pf-c6b4-formal.HFv6sf/gate-callback-repair/exec/repo`。**不要修改主仓 `/Applications/My_everything/dsh/project-flow`。** 先读 `tests/deepseek-calibration-gate.test.ts` 约 2660–2940 行及任务包。你的 `verified_against` 是 exec 副本 `git rev-parse HEAD` 的完整 S5 OID。

## 根因与目标

`R3_FAKE_HTTPS_SRC` 的 `request(opts, cb)` 把回调写入 `captured.cb`；`R3_DRIVER_SRC.runOnce` 却在 2000 次 `setImmediate` 循环里猜异步加载何时完成；全量测试负载下尚未来得及调用 request 就抛 `callback-not-reached:absent`。两次 2000 测试全量 gate 都是这个 1/2000 失败（`tests/deepseek-calibration-gate.test.ts:2893`）。

实现一个条件驱动的等待：当 request 真正捕获回调时立即通知等待方（例如 fake-https 维护 waiter/promise 并导出，driver 等待它）；正常路径不得靠调大循环次数、sleep 或重试测试。可保留足够长的真实时间安全超时，仅用于清晰诊断；超时后不要留下仍在运行、改写共享 captured 的下一次用例。保留 12 个 cases 和 header-cap 的全部输入、处理结果及 assertions（options、body、settled/held/reason/calls），不改生产代码、不弱化预期、不跳测。

## 验证（实际运行并保留真实结果）

1. 在 exec 副本至少连续 5 次运行 `/usr/local/bin/node --test --test-name-pattern="C7 R3 low-level HTTPS callback boundary" tests/deepseek-calibration-gate.test.ts`，每次 exit 0 且该测试通过（允许一次修复迭代；最终必须记录最后这 5 次）。
2. `npm run typecheck` exit 0。
3. `npm run check` 完整通过：exit 0、fail 0（记录 tests/pass/fail 摘要，不粘贴巨量日志）。
4. `git diff --check`、`git -c core.quotePath=false status --porcelain=v1 -uall`、`git -c core.quotePath=false diff --name-only HEAD`，确认实际只有 allowed 路径变化。测试框架自行创建的临时目录不算主动越界；禁止主动写任何其它文件。
5. 写入 `docs/engineering/evidence/PF-GATE-CALLBACK-REPAIR-01/checks.txt`：逐条记录命令、退出码、关键真实结果；不要编造或写未执行的命令。
6. 写回执后从副本根运行：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-GATE-CALLBACK-REPAIR-01.task.json --receipt=docs/engineering/tasks/交付-PF-GATE-CALLBACK-REPAIR-01.md --base=HEAD --json`，为纯格式最多允许 3 次；最终须 exit 0、ok true、errors 0、warnings 0。成功后不再改回执；最终输出磁盘回执内容即可。不要提交、gate、merge、push。

## 回执

路径 `docs/engineering/tasks/交付-PF-GATE-CALLBACK-REPAIR-01.md`。第一行 `---`，六字段：title `PF-GATE-CALLBACK-REPAIR-01 交付回执`；doc_type `delivery_receipt`；status `READY_FOR_REVIEW`；owner `dsh-subagent-builder`；last_verified `2026-12-22`；verified_against 实际 S5 40 位 OID。

之后恰按原序写十个非空二级标题：`一句话结果`、`变更文件`、`判据结论`、`验证证据`、`未验证`、`自决记录`、`需要人工复核`、`需要决定`、`经验系统交付检查`、`本次发现`。
- 变更文件只列 `tests/deepseek-calibration-gate.test.ts` 与 `docs/engineering/evidence/PF-GATE-CALLBACK-REPAIR-01/checks.txt` 两项，不列回执自己、任务包/book/inputs。
- 判据结论逐项给 C1/C2/C3 的真实结论，不称正式验收、不称独立审已通过。
- 验证证据要含目标测试连续 5 次、typecheck、完整 check、diff/status、check-return 的真实命令、码、关键输出。自决/人工/决定如实写（可写无）；未验证列独立审、正式 gate/review/push。
- 经验系统交付检查：OP-006 已采用（唯一文档关注 checks 对账）；OP-003/L-001 不采用（与本次无关）；无新增；operator 7 条校验成功，project 有候选，kit unavailable 未检索（不得称无匹配）。本次发现 `无新增`。

## 边界

只许改 allowed 三路径：测试文件、checks.txt、回执。不提交/不 gate/不 merge/不 push；不联网/不子代理/不读凭据；不修改旧证据、任务包/book/inputs、src、scripts、配置或根目录其它文件。遇到工具/环境异常或修复必须超出范围，停下并如实报告。
