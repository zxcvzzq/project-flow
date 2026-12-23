---
title: "交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01 · 双席返修：关闭无 estimate writable reviewer 绕过并补全命令/退出码证据"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dual-seat-rework-01
last_verified: 2026-12-23
verified_against: 10991526f9bf0a04fc0051edaabe3e00877e31fb
---

# 交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01

## 一句话结果

F1 已在共享 `runTask` 最终候选解析点修复：auditor/reviewer 的无 estimate/role-profile 默认候选、混合池与 fallback 任一 writable 均在 ledger/attempt/spawn 前以输入错误拒绝，dual-seat 可观测 reviewer 启动 0 次；F2 已按语义命名独立 manifest/原始日志记录先红（exit1，7 tests/2 pass/5 fail）→后绿（exit0，7/7）。按 lead 批准的 f233a63 将 main 上四个任务/任务书文件落到新 setup 父提交 S2=`10991526f9bf0a04fc0051edaabe3e00877e31fb`（父为原 `78170af`），并把实现提交 rebase 为 S2 的唯一直接子提交 D2；两处旧 routing fixture 仅将 `executors.fake` 标为 `readOnly: true`，未删弱断言。最终树实跑：必需定向 148/148 exit0（34874ms）、typecheck exit0、docs:check exit0、独占 `npm run check` exit0（2503/2503，0 fail，325876ms，采样无并发）、task validate exit0、receipt-helper check exit0、check-return --base=S2 exit0。结论 READY_FOR_REVIEW，待 lead 派独立复审，不称 ACCEPTED。

## 变更文件

- `src/commands/run.ts`
- `tests/dual-seat.test.ts`
- `tests/run.test.ts`
- `tests/model-routing.test.ts`
- `tests/routing-shadow.test.ts`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C1-baseline-scope.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C2-f1-fix.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C3-callers-boundaries.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C4-tests.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C5-verification-and-f2-logs.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C6-scope-delivery.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/c3-d0-repro.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/c3-d0-repro.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/c3-d2-repro.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/c3-d2-repro.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/callers-grep.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/callers-grep.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/check-return-pre-rebase-failed.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/check-return-pre-rebase-failed.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/check-return.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/check-return.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/docs-check-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/docs-check-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/docs-check-post-fix.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/docs-check-post-fix.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/full-check-exclusive-final.process-sampling.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/full-check-exclusive-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/full-check-exclusive-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/full-check-exclusive.process-sampling.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/full-check-exclusive.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/full-check-exclusive.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/post-fix-green-targeted.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/post-fix-green-targeted.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/pre-fix-red.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/pre-fix-red.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/receipt-helper-check-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/receipt-helper-check-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/receipt-helper-check.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/receipt-helper-check.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/targeted-tests-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/targeted-tests-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/targeted-tests-post-fix.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/targeted-tests-post-fix.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/task-validate-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/task-validate-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/task-validate-post-fix.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/task-validate-post-fix.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/typecheck-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/typecheck-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/typecheck-post-fix.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/logs/typecheck-post-fix.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/c3-d0-repro.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/c3-d2-repro.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/callers-grep.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/check-return-pre-rebase-failed.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/check-return.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/docs-check-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/docs-check-post-fix.manifest.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/full-check-exclusive-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/full-check-exclusive.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/post-fix-green-targeted.manifest.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/pre-fix-red.manifest.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/receipt-helper-check-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/receipt-helper-check.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/targeted-tests-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/targeted-tests-post-fix.manifest.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/task-validate-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/task-validate-post-fix.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/typecheck-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/typecheck-post-fix.manifest.json`
- `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | 原冻结 S_rework=`78170af`（父 D0=`7ecb548`，祖父 S0=`ab1b870`）；按 f233a63 生成新 setup 父 S2=`10991526f9bf0a04fc0051edaabe3e00877e31fb`（父 78170af，仅含 f233a63 四个任务/任务书文件改动）；原 branch `pf-dual-seat-workflow-01` 仍指 D0、未改 main、未 push/gate/merge；方案见 `C1-baseline-scope.md`；最终 D2 为 S2 唯一直接子提交、D0 后代，完整 SHA 见交付回报 |
| C2 | 满足 | 共享 `runTask` 新增 `assertResolvedCandidatesReadOnlyEligible`（`src/commands/run.ts:146-156`）并在最终候选解析点（`src/commands/run.ts:1007-1011`）对 auditor/reviewer 全部候选要求 `executor.readOnly===true`，在任何 ledger/attempt/result/spawn 前抛 `RunInputError`；未只在 dual-seat 特判；有 estimate 原错误文案/行为保留；`C2-f1-fix.md`、C3/C4 实跑 |
| C3 | 满足（managed 缺口记 Findings） | D0 副本真实复现 exit0/completed/reviewer events 1；D2 副本 exit1/failed phase=reviewer/code=`reviewer_readonly_gate`/reviewer events 0、无 reviewer-result/runId；flow run（前景）、flow model explain（dryRun）、dual-seat 均覆盖；dispatch 不执行；managed 独立路径不读 models/readOnly 的缺口见 `C3-callers-boundaries.md` 与需人工复核 |
| C4 | 满足 | `tests/dual-seat.test.ts:1037-1111` 与 `tests/run.test.ts:1941-2049` 新增 7 个测试覆盖 ①—⑥；旧 routing 两处 fixture 仅加 `readOnly: true`，原断言逐处说明不再覆盖只读门且未删弱；先红 exit1 7 tests/2 pass/5 fail → 绿 exit0 7/7；最终必需定向 148/148 exit0；`C4-tests.md` |
| C5 | 满足 | 全部日志语义命名、独立 manifest（argv/cwd/exit/计数/duration/日志路径+sha256）；保留旧真实失败：`pre-fix-red` exit1、`full-check-exclusive` exit1（2503/2500/3 fail）、`check-return-pre-rebase-failed` exit1；修复后 `full-check-exclusive-final` 独占 exit0（2503/2503，325876ms，采样 1373 行无并发）；定向 148/148，typecheck/docs/task validate/receipt-helper 均 exit0，check-return exit0 errors0/warnings1（CR-12 回执自列路径预期 warning）；`C5-verification-and-f2-logs.md` |
| C6 | 满足 | 相对 S2 的写集仅 allowed_paths（见变更文件与 C6 证据）；无新依赖/符号链接/二进制；`git diff --check` exit0；十节回执 READY_FOR_REVIEW；未 push/gate/merge；`C6-scope-delivery.md` |

## 验证证据

- F1/F2 先红→后绿（同一测试选择，修 run.ts 前/后）：`node --test --test-name-pattern=no-estimate tests/dual-seat.test.ts tests/run.test.ts`，`manifests/pre-fix-red.json` exit 1，tests 7/pass 2/fail 5/cancelled 0/skipped 0/todo 0，duration 3566ms（红失败确因缺守卫）；`manifests/post-fix-green-targeted.json` exit 0，tests 7/pass 7/fail 0，duration 4700ms。
- D0 反例与 D2 行为：`manifests/c3-d0-repro.json` 输出 D0 CLI exit0/completed/reviewer events 1；`manifests/c3-d2-repro.json` 输出 D2 CLI exit1/failed phase reviewer/code reviewer_readonly_gate/reviewer events 0、无 reviewer-result。
- 最终必需定向（6 文件，含 model-routing 与 routing-shadow）：`node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts` → `manifests/targeted-tests-final.json` exit 0，tests 148/pass 148/fail 0/cancelled 0/skipped 0/todo 0，duration 34874ms，stdout `logs/targeted-tests-final.stdout.log`。
- `npm run typecheck` → `manifests/typecheck-final.json` exit 0（748ms）；`npm run docs:check` → `manifests/docs-check-final.json` exit 0（148ms，文档校验通过，启动包 v4.6，工具 0.1.0）。
- 独占全量 `npm run check`：最终 `manifests/full-check-exclusive-final.json` exit 0，tests 2503/pass 2503/fail 0/cancelled 0/skipped 0/todo 0，duration 325876ms；进程采样 `logs/full-check-exclusive-final.process-sampling.log`（1373 行，20:21:12–20:26:40 +0800，仅本任务 runner/子进程，无其它 PF check/test）；之前真实失败 `manifests/full-check-exclusive.json` exit1（2503/2500/3 fail，旧 routing fixture 冲突）保留，经 f233a63 批准仅改两处 fixture 后真绿。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json --json` → `manifests/task-validate-final.json` **exit 0**，JSON `ok:true`、`errors:[]`、`warnings:[]`，duration 271ms，stdout sha256 `9ec886de827fa7f4ce1c85416cee7411be9d0a452a2620f2f85ba9504b728571`。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md --json` → `manifests/receipt-helper-check-final.json` **exit 0**，JSON `ok:true`、`findings:[]`（机械 preflight，不替代 check-return/独立审计），duration 91ms，stdout sha256 `2c9192ac5bc25ea7872461ce0e2dfabbb017ac6c2ff1a6cb0bdee5a405730ddf`。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md --base=10991526f9bf0a04fc0051edaabe3e00877e31fb --json` → `manifests/check-return.json` **exit 0**，JSON `ok:true`，`errors:0`，`warnings:1`；唯一 warning 为 CR-12 “declared in ## 变更文件 but not actually changed” 指向回执自身（check-return 的 `readActualChangedPaths` 明确排除回执路径，见 `src/commands/check-return.ts:374-376`），属既有规则预期警告、无 error；stdout `logs/check-return.stdout.log` (452 B, sha256 `d8b1610059b9cd2fb955db9383bf2ad1acb9a2af269da139ecec03e2c1212879`)，stderr 空。修订前旧 base 的失败记录保留为 `manifests/check-return-pre-rebase-failed.json`（exit1 errors1/warnings1，CR-05 回执笔误，已修复重做）。
- 透明说明：为满足最终 `git diff --check` exit0，捕获后的原始 stdout/stderr 日志仅去掉行尾空白与多余文件尾空行，并同步更新 manifest 的 bytes/sha256（manifest 的 `log_normalization` 字段注明）；argv、cwd、exit_code、tests 计数、duration 及失败/红态内容均未改动或删除。
- 所有命令 argv/cwd/exit/计数/duration/原始日志路径与 sha256 在 `C5-verification-and-f2-logs.md` 与 `manifests/*.json`。

## 未验证

- 未调用真实模型、网络、宿主或凭据；真实模型行为、宿主进程/文件系统隔离、OS 沙箱、真实身份签名、并发多用户/多进程安全均未验证；本修复仅为配置/角色能力层（executor 声明 `readOnly: true`）的路径约束，不是 OS 沙箱。
- `flow run --managed` 独立路径未修，且只读检查发现它不读 models.json/executor.readOnly、不按 task.role 约束，`--managed --cmd` 可为 reviewer/auditor 任务启动任意命令（`C3-callers-boundaries.md` Findings）；需要人工复核与后续任务，不在本包范围。
- 未做独立审计/gate/merge/push；只交 READY_FOR_REVIEW，独立复审由 lead 派 `PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD`。
- 最终 D2 提交后的 check-return 再次复跑确认 clean 的结果见交付回报（不在提交后循环写入日志制造新 HEAD）。

## 自决记录

- 决策：接受 lead 修订 f233a63，新建 S2 setup 父提交（父 78170af，只含四个任务/任务书文件改动），原实现提交 ed297ac 内容不变地 rebase 到 S2 之上。理由：满足新 base、父链与单提交要求且不改 D0/原 branch/main。影响：最终 D2 直接父为 S2，`check-return --base=S2`。
- 决策：旧 routing 测试选择「fixture executor 加 readOnly:true 保留原策略断言」而非改为期望拒绝。理由：C4 明示允许且可保留 builder weighted/fallback、review 固定 profile、audit pool 不随 v1 重排等策略覆盖；逐处说明见 C4（这些断言不再覆盖 writable-review 只读门，gate 负例由 run/dual-seat 新测试覆盖）。影响：仅两行 fixture + 注释，不删弱断言、不改回旧语义。
- 决策：保留修订前真实失败日志（`full-check-exclusive` 3 fail、`check-return-pre-rebase-failed` exit1、`pre-fix-red` 5 fail），不改其原始输出，另以语义 id 记录最终成功运行。理由：F2 要求保留失败/中断试次、不把红态命名绿、不补造历史。影响：最终日志同时展示真实红→修复→真绿。
- 决策：不修 managed 路径，只记 Findings。理由：任务书明确 `flow run --managed` 是另一路径，如仍有缺口仅记 Findings/人工复核/后续任务。
- 决策：守卫放在共享 `runTask` 最终 `candidates` 解析点（覆盖 role/profile 默认、混合池、estimate chain 后），不前置改 dual-seat 预检/错误码。理由：F1 根因与最小改动；保留既有 `reviewer_readonly_gate` 映射与有 estimate 的 `Assignment`/`Fallback assignment` 错误语义。

## 需要人工复核

- 请 lead/独立 auditor 重点复核 F1 守卫位置与全部候选覆盖、D0→D2 可观测边界、既有 estimate 错误语义未改，以及两处旧 routing fixture 的最小改动是否符合 f233a63（未删弱断言、只读门负例仍由 dual-seat/run 测试覆盖）。
- 请复核 `flow run --managed` 的 Findings（C3）：该独立路径不读取 executor.readOnly/models 配置、不按 role 限制，`--cmd` 任意命令可为 review 任务启动；建议另立后续任务定义 managed 只读策略/合同，本包未扩张修复。
- 真实模型/网络/宿主/OS 沙箱/签名/并发仍未验证；只交 READY_FOR_REVIEW，不称 ACCEPTED。

## 需要决定

无

## 经验系统交付检查

- 任务书检索记录：operator.state=ok、entries=12、kit.state=unavailable（通用库目录不存在，未检索，不称无匹配）；命中 OP-012、OP-003/008/009/012 与 L-001。
- 采纳 OP-008：最终独占 full check 前/中/后每 3 秒采样进程并存档 `logs/full-check-exclusive-final.process-sampling.log`（1373 行），无并发干扰；唯一全量进程完整跑完 exit0 2503/2503；此前真实失败 exit1 与 3 fail 原样保留不删、不称 pass。
- 采纳 L-001：同一份 no-estimate writable fixture 同规则在 dual-seat、flow run、flow model explain（dry-run）多入口分别测试，并通过共享 runTask 守卫复用判定；未 mock 守卫。
- 拒绝 OP-012（本返修不涉及预算 reserve/begin 生命周期）、OP-003（不改 linked worktree hooks）、OP-009（不涉及临时锁封存顺序）、OP-006（不改 doc_impact/不扩大范围）。
- 新增经验：无新增（未新建 GEN-*，不写 docs/kit/经验台账）。`## 本次发现` 记无新增。

## 本次发现

无新增
