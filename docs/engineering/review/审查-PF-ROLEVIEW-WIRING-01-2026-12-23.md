---
title: 审查-PF-ROLEVIEW-WIRING-01-2026-12-23 · B4 role-view 普通入口接线验收
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-23
verified_against: f357a8ad4615012ccad65c690f12c99dbae53cd0
---

# 审查 · PF-ROLEVIEW-WIRING-01（B4 role-view 普通入口接线）lead 采纳（2026-12-23）

## 结论

- **PF-ROLEVIEW-WIRING-01 ACCEPTED_WITH_LIMITATION**：采纳独立只读审计 `PF-ROLEVIEW-WIRING-01-AUD` 的 ACCEPTED_WITH_LIMITATION 建议。
- 范围：把已验收的 `role-view` 接到普通 CLI（`flow role-view compile/check`）、`dispatch --prompt-format=role-view --exec-contract` 与 `run`（fake/真实同一提示字节）；默认 full 行为不变；`--managed` 暂不支持该模式。
- 本验收只证明**接入、绑定与离线行为**；不证明真实模型/网络/宿主的省 token、费用或质量收益，也不把 B4 称为正式收口。

## 审阅对象与证据

- 被审 D：`f357a8ad4615012ccad65c690f12c99dbae53cd0`（branch `pf-roleview-wiring-01`，单父 S=`17cee0b17958ed4e477fb8ae44dafb932cbd3807`）；审计 setup/main=`2d0cf0f8f2f405b7d1846e60dc9e15576d8adc0e`。
- 审计回执：`docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01-AUD.md`；证据：`docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/`。
- 独立复核：定向 117/117；独立脚本 26/26 + 33/33；typecheck、docs:check exit0；OP-008 独占 full check exit0，**2470/2470**（duration_ms 319846.805542）；D vs S 12 路径全在 allowed_paths；无 P0/P1。
- 审计自检：check-return exit0，errors=0/warnings=1（唯一 CR-12 为回执自指声明 warning）；task validate 与 receipt-helper 通过。

## 采纳与保留的限制/观察

- **采纳**：role-view compile/check 的 0/1/2 退出语义与 core view 原字节；dispatch 的 `--prompt-format` 与合同/任务/任务书/角色绑定；run 使用同一 view 字节（fake stdin 验证）；默认 full 与改动前逐字节一致；`--managed` 该模式在接收前拒绝；所有写入只在任务允许路径。
- **接受 builder 自决**：为通过既有 `tests/e1-four-entry.test.ts` 的源检查，dispatch/run 命令模块内部错误文案写作 `exec contract option`；CLI 参数名仍使用实际 flag 名，未改测试。
- **残留风险**：既有 `tests/eval-matrix.test.ts` 的 120ms 计时敏感断言曾在 builder 首次全量中失败（7!==8）；builder 未保存当次进程采样；本审计独立 full check 与定向复跑 1/1 通过，不能排除未来负载下偶发。该测试不属于本次改动。
- **未验证**：真实模型/网络/宿主调用、真实省 token/费用/质量、其他 OS/真实外部执行器、`--managed` role-view 模式（明确暂不支持）；B4 的真实评估收口不在此范围。

## 后续

- 采纳并合并 `pf-roleview-wiring-01` 分支；默认 full 行为保持不变。
- 下一步按负责人批准范围做 C5 真实刷新端到端验收（需已有 DSH 旧面板/窗口）；C6/C3 暂不做。