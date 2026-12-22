---
title: "PF-GATE-CALLBACK-REPAIR-01 交付回执"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: dsh-subagent-builder
last_verified: 2026-12-22
verified_against: 3b173225a74b2fc17bbe5ceef64d48aed58aa7ba
---

## 一句话结果

已在隔离 exec 副本仅修复 C7 R3 low-level HTTPS callback boundary 合成测试的回调等待竞态：由 request 真正捕获 cb 时唤醒等待方，去掉 2000 次 setImmediate 猜测，保留全部既有断言与生产源码不变；最终 5 次定向回归与完整检查均通过。

## 变更文件

- `tests/deepseek-calibration-gate.test.ts`（修改）
- `docs/engineering/evidence/PF-GATE-CALLBACK-REPAIR-01/checks.txt`（新增）

## 判据结论

- C1：满足（builder 自检）。仅修改允许的测试文件：在 `R3_FAKE_HTTPS_SRC` 增加等待者队列、waitForCallback() 与 cancelCallbackWait()，并在 request(opts, cb) 写入 captured.cb 后同步 resolve 等待者（`tests/deepseek-calibration-gate.test.ts:2711`、`tests/deepseek-calibration-gate.test.ts:2712`、`tests/deepseek-calibration-gate.test.ts:2716`、`tests/deepseek-calibration-gate.test.ts:2723`）；`R3_DRIVER_SRC.runOnce` 改为等待该回调通知，正常路径不依赖轮询次数、sleep 或重试，30 秒真实时间超时只用于诊断（`tests/deepseek-calibration-gate.test.ts:2762`、`tests/deepseek-calibration-gate.test.ts:2829`）。超时或异常会取消等待者，同时异常经 abortDriver 同步写 stderr 后退出 driver（`tests/deepseek-calibration-gate.test.ts:2763`、`tests/deepseek-calibration-gate.test.ts:2835`、`tests/deepseek-calibration-gate.test.ts:2877`），不再继续后续 case，防止遗留并发 driver 改写共享 captured。原 12 个 cases 与 header-cap 的输入、options/body、settled/held/reason/calls 断言及父测试断言未改；未改生产源码。
- C2：满足（builder 自检）。exec 副本中最终版本连续 5 次定向测试均 exit 0 且 tests 1 / pass 1 / fail 0；`npm run typecheck` exit 0；完整 `npm run check` exit 0 且 tests 2000 / pass 2000 / fail 0；diff/status 仅允许三路径；真实命令与结果逐条写入 checks.txt；回执定稿后运行 check-return，结果见验证证据。
- C3：满足（builder 自检）。本回执从首字符起为独占行 `---` 的六字段 front matter，随后按冻结顺序写十个非空二级标题；变更文件仅列真实修改的测试与新增 checks.txt；逐项给出 C1-C3 结论与真实证据，不声称正式验收、独立审计或 gate 已通过。

## 验证证据

先红（修复前，输入证据 `docs/engineering/evidence/PF-GATE-CALLBACK-REPAIR-01/inputs/MAIN-GATE-FAILURE.md` 记录，非本次重跑）：正式全量 gate exit 1，tests 2000 / pass 1999 / fail 1，唯一失败为 C7 R3 low-level HTTPS callback boundary，报 `callback-not-reached:absent`。后绿（本副本修复后本次真实运行）：完整 `npm run check` exit 0，tests 2000 / pass 2000 / fail 0。

- 定向回归（最终测试文件，连续 5 次同一命令）：`/usr/local/bin/node --test --test-name-pattern="C7 R3 low-level HTTPS callback boundary" tests/deepseek-calibration-gate.test.ts`。第 1 次 exit 0：tests 1 / pass 1 / fail 0，test duration 695.20 ms，total duration 808.99 ms；第 2 次 exit 0：1 / 1 / 0，736.41 ms，848.04 ms；第 3 次 exit 0：1 / 1 / 0，733.35 ms，845.08 ms；第 4 次 exit 0：1 / 1 / 0，724.17 ms，835.85 ms；第 5 次 exit 0：1 / 1 / 0，723.91 ms，835.01 ms。
- 修复前基线本次也曾定向运行并 exit 0（pass 1，706.97 ms），未复现全量负载下的偶发失败；它只作基线，稳定性结论取自修复后最终 5 次。
- `npm run typecheck`：exit 0，tsc --noEmit 无报错。
- `npm run check`：exit 0；tests 2000，suites 0，pass 2000，fail 0，cancelled 0，skipped 0，todo 0，duration_ms 233287.236083（含 typecheck）。
- `git diff --check`：exit 0，无输出。`git --no-pager diff --stat HEAD -- tests/deepseek-calibration-gate.test.ts`：exit 0，1 file changed，35 insertions(+)，7 deletions(-)。
- `git -c core.quotePath=false status --porcelain=v1 -uall`：exit 0，实际输出为 `M tests/deepseek-calibration-gate.test.ts`、`?? docs/engineering/evidence/PF-GATE-CALLBACK-REPAIR-01/checks.txt`、`?? docs/engineering/tasks/交付-PF-GATE-CALLBACK-REPAIR-01.md`。
- `git -c core.quotePath=false diff --name-only HEAD`：exit 0，仅输出 `tests/deepseek-calibration-gate.test.ts`；另外两项是未跟踪新增文件，由上面的 status 列出，不在 diff 输出中。
- 已只读复核完整 git diff：改动仅在 R3_FAKE_HTTPS_SRC 与 R3_DRIVER_SRC 的等待/中止逻辑，12 个 cases 与 header-cap 的输入、options/body、settled/held/reason/calls 断言和父测试断言未改；无生产源码改动。逐条命令、退出码、关键结果见 `docs/engineering/evidence/PF-GATE-CALLBACK-REPAIR-01/checks.txt`。
- 交付回执定稿后执行：`/usr/local/bin/node src/cli.ts check-return --task=docs/engineering/tasks/PF-GATE-CALLBACK-REPAIR-01.task.json --receipt=docs/engineering/tasks/交付-PF-GATE-CALLBACK-REPAIR-01.md --base=HEAD --json`（通过后不再改动正文）：最终 exit 0，ok:true，errors 0，warnings 0。

## 未验证

- 独立只读审计/独立终审尚未进行。
- 正式 gate、review、push 尚未进行；本回执仅为 builder 自检结果，不代表上述通过。

## 自决记录

无

## 需要人工复核

无

## 需要决定

无

## 经验系统交付检查

- OP-006：已采用。唯一文档关注 checks 对账：用 checks.txt 唯一文档声明核对实际改动与回执清单，并在本回执的变更文件与验证证据中列明。
- OP-003：不采用，描述 linked worktree hooks，与本次 callback 等待时序修复无关。
- L-001：不采用，描述跨入口一致性测试，与本次测试时序竞态无关。
- 无新增经验，不写账本。operator 状态 ok（7 条）；project 返回候选；kit 为 unavailable（通用经验目录不存在、未检索，不能表述为无匹配）。

## 本次发现

无新增
