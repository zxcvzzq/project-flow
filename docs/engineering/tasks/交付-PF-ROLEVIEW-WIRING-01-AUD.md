---
title: 交付记录 · PF-ROLEVIEW-WIRING-01-AUD 独立只读验收
doc_type: delivery_receipt
status: AUDITED
owner: auditor-roleview-wiring-01
last_verified: 2026-12-23
verified_against: f357a8ad4615012ccad65c690f12c99dbae53cd0
---

# 交付记录 · PF-ROLEVIEW-WIRING-01-AUD

## Review conclusion

ACCEPTED_WITH_LIMITATION —— 原 C1–C6 均有独立源码/实跑/字节/范围证据且通过：D=f357a8ad 单父 S=17cee0b、12 路径全在 allowed_paths；role-view 四角色 CLI/绑定/full 基线/run fake stdin/独占全量 2470/2470 均独立复核；余下仅范围外限制与既有 eval-matrix 计时敏感断言的残留风险（见未验证），不构成 B4 收口或 gate 结论。

## 一句话结果

以 main 2d0cf0f8f2f405b7d1846e60dc9e15576d8adc0e 为起点，对 D=f357a8ad4615012ccad65c690f12c99dbae53cd0 的 role-view 普通 CLI/dispatch/run 接线完成独立只读验收：定向 117/117、独立脚本 26/26+33/33、typecheck/docs:check、独占全量 2470/2470（exit0，duration_ms 319846.805542）通过；未发现 P0/P1，结论 ACCEPTED_WITH_LIMITATION。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 基线、被审对象与只读边界 | met | `C1-baseline-and-scope.md`：main=2d0cf0f clean；D HEAD=f357a8ad，单父 S=17cee0b，tree=a1a9580…，worktree clean；diff 12 路径；core/tools 未改 |
| C2 role-view CLI 行为与错误合同 | met | `C2-role-view-cli.md` + `raw/independent2.*`/`raw/independent3.*`：直接调 compileRoleView/checkRoleView；builder/auditor/reviewer/ops compile 字节等于 core view，check 通过、篡改 exit1 ROLE_VIEW_DRIFT；缺参/未知 flag/读失败/覆盖拒绝 exit2 无栈，失败不留 out，JSON 字段齐全 |
| C3 dispatch 选择、绑定与 full 兼容 | met | `C3-dispatch-binding.md`：full D vs S 逐字节相同 sha=a5bca770…0628e3、stderr 空；role-view stdout==--out==core view；task/book sha+length、id/plan/role、legacy 无书七类拒绝 exit2 且不改/不建 out；绑定用捕获 taskBytes/bookBytes |
| C4 run 使用所选提示与失败边界 | met | `C4-run-use-boundaries.md`：fake stdin 2999 bytes sha=17b845b9…0f8f91 == core view；dry-run exit0 预览 role-view、零启动零写；坏模式/缺合同/失配/full+contract 在 spawn/台账前 exit2；错合同+预算/evidence flags 无写入；managed+显式参数 exit2 无 job |
| C5 离线测试、红绿与独占全量 | met（有限制） | `C5-tests-and-full-check.md`：定向 117/117 exit0 duration 16243ms；typecheck/docs exit0；独立独占全量 2470/2470 exit0 duration 319846.8ms；builder 首跑失败 raw 含 e1 源检查（已修）与 eval-matrix 7!==8，独立定向复跑 1/1 通过；根因推断见未验证 |
| C6 写集、回执、检查与三选一结论 | met | `C6-scope-receipt-verdict.md`：12 路径全 allowed、无依赖/符号链接/二进制、diff --check exit0；task validate/receipt-helper/check-return 均 exit0，check-return 唯一 warning=CR-12 回执自指；结论仅限接线与离线功能 |

## 变更文件

- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C1-baseline-and-scope.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C2-role-view-cli.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C3-dispatch-binding.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C4-run-use-boundaries.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C5-tests-and-full-check.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/C6-scope-receipt-verdict.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/base-dispatch-D.err`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/base-dispatch-D.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/base-dispatch-S.err`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/base-dispatch-S.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/base-run-D.err`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/base-run-D.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/base-run-S.err`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/base-run-S.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/builder-check-return.json`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/builder-raw-excerpts.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/builder-receipt-helper.json`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/builder-validate.json`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/dispatch-out.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/docscheck.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/eval-matrix-rerun.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/independent-fullcheck.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/independent2.mjs`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/independent2.out.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/independent3.mjs`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/independent3.out.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/own-red.json`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/own-pass.json`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/targeted.txt`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/raw/typecheck.txt`
- `docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01-AUD.md`

## 验证证据

- cwd=D：`node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts` → exit 0；tests 117/pass 117/fail 0/duration_ms 16243.258833。
- cwd=D：`npm run typecheck` → exit 0；`npm run docs:check` → exit 0（启动包 v4.6，工具 0.1.0）。
- cwd=D：`npm run check`（独立独占，OP-008）→ exit 0；tests 2470/suites 0/pass 2470/fail 0/cancelled 0/skipped 0/todo 0/duration_ms 319846.805542；START 17:49:30 END 17:54:51；运行前/中/后采样只有本次 check（运行中 pid 81812/81898），无第二个 PF check/test。
- cwd=D：`node --test --test-name-pattern="executor timeout and nonzero exit are arm-level failures" tests/eval-matrix.test.ts` → exit 0；tests 1/pass 1/fail 0/duration_ms 40229.765417。
- 独立脚本（/private/tmp/pf-rv-aud-it，raw 已复制）：`independent2.mjs` 26/26 PASS；`independent3.mjs` 33/33 PASS（四角色 CLI、七类绑定负例、dry-run 零写、预算/evidence flags 零写、managed 三组合、full+contract）。
- full 兼容：D 与 S 只读导出（/private/tmp/pf-rv-aud-it/S）各自跑 `dispatch --task=tests/fixtures/brief/valid.json` → 均 exit0，stdout 字节相同 sha256=a5bca7704ad35483731430af02e0072e892bb73d8fbf0b46afa488111c0628e3，stderr 相同；`run --task=tests/fixtures/brief/valid.json --models=<tmp> --profile=probe --dry-run` → 均 exit0，stdout 相同 sha256=0dbb9585854a16dcc621736b1463f61897d53879f095cdabcc3f9dd5a9cc76c4。
- builder 门（cwd=D）：task validate → exit 0（errors/warnings 空）；receipt-helper → exit 0（findings 空）；check-return --base=17cee0b… → exit 0（errors 0，warnings 1=CR-12 自指回执）。
- 先红（本审计回执临时移除 `## 未验证` 节的真实运行，随后恢复）：同一 `check-return … --base=2d0cf0f8f2f405b7d1846e60dc9e15576d8adc0e --json` → exit 1；errors 2（CR-06 无先红后绿记录、CR-07 缺 `## 未验证`），warnings 1（CR-12 自指），原始输出见 `raw/own-red.json`。
- 后绿（本审计补全回执后真实运行）：同一 `check-return … --base=2d0cf0f8f2f405b7d1846e60dc9e15576d8adc0e --json` → exit 0；ok:true，errors 0，warnings 1（仅 CR-12 回执自指），原始输出见 `raw/own-pass.json`。
- 另：builder 历史红 11 tests/pass 3/fail 8 → 绿 11/11 的原始日志在 /private/tmp/pf-rv-red.txt、pf-rv-green.txt，已核对摘录，不作为本审计历史时序。

## Findings

- 无 P0/P1 阻断缺陷。
- P2 观察（不阻断，建议 lead 知悉）：① `--managed --exec-contract=<file>`（不带 `--prompt-format`）仍先被通用配对校验拒绝，exit2、无 job、无 ledger，但文案是 `--exec-contract is only allowed with --prompt-format=role-view.`，未明说 managed 不支持；带显式 full/role-view 时文案为 managed unsupported。② builder 首次全量含既有 `tests/eval-matrix.test.ts:704` 的 120ms 计时敏感断言失败（7!==8），未保留该次原始进程采样；本审计独立全量与定向复跑通过，风险见未验证。

## 派单预算

按任务包（package 来源）：有效 120 分钟、可延 60 分钟；primary=role/profile default；本次实际只读审计未调用真实模型/外部 executor。

## 未验证

- 真实模型/网络/宿主调用（non-goals）：未验证 role-view 的实际省 token/费用/正确率/完成率，不作任何质量或费用结论。
- `--managed` 的 role-view 提示模式未实现（任务书明确暂不支持），只验证了接收 job 前 exit2 无 job/无 ledger。
- 其他 OS/PowerShell/真实外部 executor 的 CLI 兼容未验证；fake executor 仅 Node 行内脚本（本机 macOS）。
- builder 首次全量失败的原始进程采样缺失：其 C5 仅有“运行前/后采样”文字，无原始 ps 文件；该次失败是否受并发负载影响不能排他以证；本审计仅以未改测试的 120ms timeout/后置 marker 机制推断为既有计时敏感断言，并用独立全量 + 定向复跑 1/1 复核。未来重负载下该既有测试仍可能偶发失败（需 builder/lead 后续单立任务处理，不在本批改测试）。
- builder 历史“先红→后绿”的时序仅能核对其保存的原始日志文件（mtime 17:15/17:17），不能独立重放当时时序；本审计自己的 red→green 为回执 check-return 初稿失败→补全通过。
- builder 回执“中途诊断”只记了 eval-matrix 失败，未写同一次首次全量另有 e1 源检查失败（已在 D 修复、raw 有记录）；不影响最终 D 的 C5 通过。

## 自决记录

- 仅写 allowed_paths：6 份 evidence md + `raw/` 输出 + 本回执；D/main 源码/旧证据/任务包只读，未 commit/push/gate/merge/checkout/reset/stash。
- 临时夹具/脚本只在 `/private/tmp/pf-rv-aud-it`；完成前复制必要 raw 输出到 evidence 后清理该临时目录。
- 独立脚本首轮曾因我给 dry-run 误加 `--ledger-root`/`--run-evidence-root`（run 不支持与 dry-run 组合）而 exit2，属审计脚本用法错误；移除后 33/33 通过，不影响产品结论。
- 写集列出本审计全部 evidence raw 文件与回执（check-return 以实际 git status 校验 CR-12；回执自引警告保留为 warning，不删证据）。

## 需要人工复核

- 请 lead 复核 builder 为通过既有 `tests/e1-four-entry.test.ts` 源检查而把 dispatch/run 命令模块内部错误文案写作“exec contract option”（CLI 层保留真 flag 名）的自决（builder 回执已列），以及是否接受 eval-matrix 既有计时敏感测试的残留偶发风险。
- 本回执不替代 gate/merge/后续任务决定。

## 经验系统交付检查

- 采纳：OP-002（验证默认 full stdout/stderr/exit 与基线字节）、OP-008（独占全量前/后采样）、L-001（同合同跨入口字节/错误一致性）；按任务书拒绝 OP-003/OP-009/OP-012（无 hook/证据封存/预算生命周期）。
- 经验交付：无新增经验；`## 本次发现` 写无新增。

## 本次发现

无新增。

## 需要决定

无

## 独立性记录

- 审前：main HEAD=2d0cf0f8f2f405b7d1846e60dc9e15576d8adc0e，status 空；D worktree HEAD=f357a8ad4615012ccad65c690f12c99dbae53cd0，status 空。
- 只读范围：D 与 main 的源码/测试/旧任务与证据/配置/模型只读；未修改 D；只写本 AUD 的 `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/**` 与 `docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01-AUD.md`。
- 审后：main HEAD 仍为 2d0cf0f8…，`git status -uall` 仅见本 AUD 的 30 个 evidence/raw 新文件 + 本回执；D worktree HEAD=f357a8ad…，status 仍空。
- 本审计为独立审计者（非 builder/非实现者），未调用真实模型/网络；结论仅供 lead 审阅，不等于 gate/后续授权。
