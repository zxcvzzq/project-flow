---
title: 审查-PF-RUN-BUDGET-02-2026-12-23 · E1-C managed 路径预算闸
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-23
verified_against: 422bd1e4595fcf27ba3014b28d1b0cd851f26ba0
---

# 审查 · PF-RUN-BUDGET-02（E1-C，2026-12-23）

## 结论

- **PF-RUN-BUDGET-02：ACCEPTED（E1-C：managed 路径的显式本地预算闸，离线实现）**。C1–C6 经独立审计逐条复算为 met。
- **PF-STAGE-AUD-10（独立审计）：ACCEPTED，建议被 lead 采纳。**
- 本片补上了 managed 路径在受理/启动/接管四处的预占与显式结束/取消路径的结算；**不认证完整 E1 收口、B4/B1/B2/B3 或 D2 重审**；仍无真实模型/网络调用。

## 对象与水位

- 冻结基线 S9 = `735161787ad170bc553649532a9416cc30f68cb3`（tree 017e52fb…）。
- 实现提交 I = `33c03b34e08f0e08132104f1371d6a1d1b21b284`；最终交付 D = `695edb7ad6a2c87bb5071fa62169a48adf57a406`（tree bc5f48ab…）；S9→I→D，diff 21 路径（4 源码 + 2 测试 + 14 evidence + 回执）。
- 审计在 main `422bd1e4595fcf27ba3014b28d1b0cd851f26ba0` 执行；审计产物提交 `af1abdd2b849d781068bc0c717a7b6696ea51fc2`；merge main = `5a51f81c00e92e1342617bf554289a58065b4a0d`。

## lead 复核与验证

- `check-return`（final，`--base=S9`）：exit 0、errors 0 / warnings 0；回执 status=DONE_WITH_UNVERIFIED、## 未验证 6 条、verified_against=I。
- 新增 tests/managed-job-budget.test.ts（24 个）；定向三文件 74/74；typecheck、docs:check exit 0；auditor 独立复现红（S9 git archive + 新测试 exit 1，24 tests/2 pass/22 fail）与绿 74/74。
- 全量 npm run check：builder 自报 exit 0、2380/2380、duration 289644.36（第一次 120s 中断，独占重跑绿，见 C5/证据 full-check.log）；lead 未另跑全量。
- 代码抽验（auditor）：4 处 launch 均 reserve 先于 worktree/attempt_started/spawn；结束观察/takeover/cancel/drain/policy/本地异常均 settle；无可信 usage 一律 completed:false 最坏；settle error/exceeded park；job status 只读、无新增定时器轮询；不改 budget-gate/core managed reducer/run.ts/job-supervisor。
- 独立审计（auditor-stage-10）无 P0/P1/P2；非阻断观察：help 静态描述未补预算说明（usage 有）；证据目录出现一组非本席创建的 aud10-* 文件（mtime 06:10–06:12），已按 CR-12 列入变更文件、内容与独立结果一致。
- lead 直接复核：审计回执 check-return exit 0；merge 无冲突；本记录写后在最终 HEAD 上跑 gate。

## 采纳审计建议与裁定

1. **采纳审计结论**：PF-RUN-BUDGET-02 单包 ACCEPTED；PF-STAGE-AUD-10 ACCEPTED。
2. **范围**：只认 managed 预算离线实现（全生命周期预留/结算、无可信 usage 最坏结算、只在显式 recover/cancel/stop --drain 结算，无 supervisor）。E1 整项仍待剩余前件；不改 B1/B2/B3/D2 的既有验收。
3. **独立性**：审计由 lead 另派的 DSH 子会话 auditor-stage-10 执行，与 builder-run-budget-02、lead 不同；runs total 0，不能证模型异源/盲评；接受为不同会话的独立审计。
4. **全量限制**：全量由 builder 自己跑并留日志；lead、审计均未重跑；审计只读核对。接受该限制，未验证项保留。
5. **O-1（P2，observational）**：证据目录出现一组非本席/非 lead 创建的 aud10-* 文件（06:10–06:12），内容与审计结果一致并已列入 ## 变更文件；来源未确认，不当作审计结论，随证据提交。
6. **非阻断观察**：flow help 静态描述未新增预算说明，usage（RUN_USAGE/JOB_USAGE）已更新，C1 以 usage 满足；接受，不要求返工。
7. **经验**：本包 ## 本次发现 的新经验已由 lead 抓为 OP-011（预算绑定作为 frozen plan 可选元数据、四处 launch 前按稳定 requestId reserve、显式结束/取消时缺 usage 最坏全额结算）。未改经验账本/kit。
8. **不做**：本包无真实模型/网络调用、无新的预算授权；未 push。

## 未验证（保留）

- 全量未由 lead/审计重跑；日志无 cwd/commit 绑定；120s 中断无原始日志。
- 外部硬杀/SIGKILL 自动恢复未验证；exceeded=true 的 incomplete settle 注入、LOCK_*/LIMIT* CLI 故障注入未验证；真实模型/网络/凭据/官方账单未验证；仅 macOS arm64 + Node v24.14.1。
- gate 结果见 `docs/engineering/evidence/gate-latest.json` 与 flow 日志。

## 下一步

- 在合并后最终 HEAD 上跑 gate 并生成 review pack。
- E1 余项、C6/C3/C5 真实调用与 E3/E4 前件仍待负责人/lead 决定预算与范围；未 push。
