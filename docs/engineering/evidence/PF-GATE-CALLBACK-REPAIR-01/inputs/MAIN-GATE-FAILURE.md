# 落地后正式 gate 失败与停止报告 — PF-C6B4-TOOL-CLOSEOUT-01

- 日期：2026-12-22（Asia/Shanghai）。本件补充并取代原正式验收记录第 5 节的“当前落地状态”；原有技术结论、四项 P2 和例外披露仍有效。
- 负责人在本轮已“批准了”原记录 A：允许合入本地 main，并在最终 HEAD 正式 gate/review 后 flow push。Lead 依此推进，但**最终 main 的正式 gate 未通过，已按 A 的失败条件立即停止：没有生成正式 review、没有 push、没有改候选或放宽 guard。**

## 已进行的落地

- 从隔离候选仓库 fetch D2 `2bf39a39b95dd651721bf8d2e3c8fd098bd7654d`（tree `84228ae6054e0b5026e6e5e55a01ecd2f84ad044`）到主仓对象库；确认原 main `8f407ca126759aa7aa967fe6e1c89d163f10081e` 是其祖先，`git merge --ff-only` 成功。主仓 HEAD 现在为该 D2，工作树 clean。
- 主仓原唯一未跟踪备份 `.models.json.pf-route-backup-1797871168610-6678c6c3` 的原字节未动（SHA-256 仍 `873a00b2e6c6639b799a3838fc8339fab44ace597d0cf823e3f0aeefc130c24e`，20788 B）。为满足 push guard 的 clean 条件，仅按批准方案将它的**精确文件名**追加到主仓本地 `.git/info/exclude`；前后副本各留档。未删除、未移动、未提交、未加入 git。
- 记录：`formal/main-landing.log` SHA-256 `9666b83869c98ef7e9cbf78f8cadb2c241ef4ab84709297dc44715aacf462a79`；`.git/info/exclude` 前摘要 `569973e1dad320c108a500595ce0d88003f41a9a9f367aaed54ff2e2a76072cc`，后摘要 `f22be851e9cb5242aa98d6a7375c6360758c2fb22d7c8b5e6edd9299920a79c9`。

## 最终 main gate 的失败事实

- 对最终主仓 HEAD 运行原样 `node src/cli.ts gate --dir=/Applications/My_everything/dsh/project-flow --json`，exit **1**。报告 `formal/main-gate.json`（SHA-256 `0182e47346b6ec1e493f72976974b799b15bc6938318c2cf49bf9b01d422acff`），runId `9d912316`，head D2，`worktreeDirty:false`，worktreeHash 为空树摘要 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。
- `check` 失败，231239 ms：tests 2000、pass 1999、fail 1；唯一失败仍为 `tests/deepseek-calibration-gate.test.ts:2859` 的 `C7 R3 low-level HTTPS callback boundary accepts transparent representations, refuses unsupported before parsing`，在 `tests/deepseek-calibration-gate.test.ts:2893` 报 `AssertionError [ERR_ASSERTION]: absent: callback-not-reached:absent`。`doc-check` 跳过。原 stderr 为空，stdout/exit/time 原文均保留。
- 同一 D2 在隔离克隆的正式 gate 也有相同模式：第一次 runId `c9e244e4` 同样 1999/2000 且仅此测试失败（保留于 `formal/attempt1/gate.json`）；单测重跑通过；第二次完整 gate runId `fed28da1` 2000/2000、doc 7/7 通过（`formal/gate-report.json`）。因此这是本机全量测试中**反复出现但非稳定复现**的测试时序/负载波动，不是文档收口改动直接造成的确定性失败；尚无确定性修复，不能宣称测试稳定通过。
- 两度全量失败后不再盲目重跑、不伪造或覆盖失败报告、不跳过该测试、不放宽 gate.json 或 push guard。按已批准 A 的“若再次失败则停并报告”，立即停止在本地落地状态。

## 当前状态与待负责人决定

- 本地 `main` = D2 `2bf39a39b95dd651721bf8d2e3c8fd098bd7654d`，工作树 clean；这是获准合入的结果，但**本地 main 目前没有通过的正式 gate**。没有生成最终 `.scratch/review-pack…`，没有执行 push dry-run 或 `flow push`，没有写 push token，**origin/main 仍为 `8f407ca126759aa7aa967fe6e1c89d163f10081e`，远端未被推送**。
- 旧隔离成功 gate 记录保留，但不拿它冒充最终 main 当前 gate 通过；`review`/`flow push` 必须以当前 main 的通过 gate 为前提。
- 可以继续的方向（需负责人明确决定，不自动扩大范围）：A. 授权另开一个受控、独立隔离的小修，针对上述测试等待逻辑的时序脆弱性做最小修复并取原始失败/通过证据，再经审计/采纳、正式 gate/review 与获授权的 flow push；这会新增变更范围，不能直接改正式候选。B. 暂停，保留当前本地已合入但未 gate/未推送状态，或另授权将本地 main 回退到合入前 `8f407ca1…`；不对候选作任何未经授权的继续变更。不把“再原样重跑碰运气”列为已接受方案。
