# C1 预登记与 R2 setup 先于首次真实调用冻结

## 一句话结论

R2 的预登记、lead 签收与 setup lock/frozen 在首个真实模型请求前已冻结；preflight 的 83 项检查全部通过（`allOk=true`、`failureCount=0`），ops 首调前只写 `activation.json`（4695 B，SHA-256 `db6b39b976ab6a6d5116117ee0e7c72e3018970e03f793d8232c84e254f7fbba`），引用 R2 lock SHA-256 `cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1`，并记录首请求前新 ledgerPath 不存在、`admittedBeforeFirstRequest=0`。首次调用由 lead 明确授予起点后启动；R2 ledger 仅由 `eval-matrix run` 首次调用自动初始化（首事件 `seq=1, type=init, approvalRef=`LEAD-P3-BUDGET-R2-2026-12-23），未手动创建或写 0 字节。

## 冻结证据与哈希

| 对象 | 路径 | bytes | SHA-256 |
|---|---|---:|---|
| R2 task package | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json | 42550 | bc29e858d777f075b5a01d049dfd056449de29d760a8951de5f19a88a5acb8eb |
| R2 task book | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01-R2.md | 50907 | bbd232649babc4fe1a319b515e69f035579e66a0cbffc69b96b148dbe210fa10 |
| R2 lock | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/PF-TOKEN-02-EVAL-01-R2.lock.json | 62077 | cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1 |
| R2 预登记 | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/预登记-PF-TOKEN-02-EVAL-01-R2.md | 16737 | 82db9f6f6d49dcf676210d88a812e6ac3975064dbfa1c09f53074899c72fba82 |
| R2 execution plan | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/R2-EXECUTION-PLAN.md | 15067 | a860558450756dba03f686a6e885dc347ddba309677c3c9a6847017719a2a0fb |
| R2 README | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/README.md | 4213 | d601d6cb6966bc4bde1ae1dec91884f82985a77b03aaf3b82031b31c7bcd6de0 |
| R2 lead sign | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/LEAD-SIGN-2026-12-23.md | 4005 | b1fba01b81bd0f4f04c167171c087aa90e8ea740a72f8525d8aa9a19b5a4c36f |
| R2 config | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/config.json | 13435 | 248c0b6d5eb25b93174092783535e5779313303d85aa7d5700cfde676ca5951f |
| R2 prepared manifest | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/prepared-manifest.json | 19584 | e5687d89e210ab04f244663ad8ea083dde7af9dae68a0d0ac79d50095c5194ec |
| 冻结隐藏 grader | /Applications/My_everything/dsh/project-flow/docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs | 7210 | 754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f |
| eval task MANIFEST | /Applications/My_everything/dsh/project-flow/docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/MANIFEST.json | 2841 | cc3a51cf0a40d941579f74466e746527b828ea6e41771d86c5529be31b5b31ad |
| R2 activation | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/activation.json | 4695 | db6b39b976ab6a6d5116117ee0e7c72e3018970e03f793d8232c84e254f7fbba |
| R2 preflight | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/preflight.json | 50326 | d6ed4443b7acba63b462dd8cf70658d37a471ca513c3f512d776898f5babe9bb |
| R2 relay healthz preflight | /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/relay-healthz-preflight.json | 134 | b498de9a0a43ae0c6bc09cd40905d488942dcde9c86519939dc0844f3a722fe4 |

- 执行 worktree：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup`，branch `pf-token-02-eval-01-r2-setup`，HEAD `1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6`（lead 指定的 PF_SETUP_OID；preflight 记录起始 `git status --porcelain` 为空）。lock 的 `setupBaseCommit` 字段为 `794d05dd63560706367af1722202cfaaafdb886e`（只读原样）。
- R2 `EVAL_ROOT=/private/tmp/pf-token-02-eval-01-r2`、`EVAL_SOURCE_BASE=b2a25d567ec485b719eb5f4426d7b8f4795c12d2`（与 R1 同）、approvalRef `LEAD-P3-BUDGET-R2-2026-12-23`、runOrder `T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F`。
- frozenFiles 32 个；preflight `frozenFiles count=true`，逐文件 `frozen:*` 哈希与 bytes 全通过。
- config.proxy 四 caps 与 C4/lock 一致：`totalCap=720000000`、`perRequestCap=125000000`、`armSettledCapU=70000000`、`armRequestCap=64`、`unit=u`；`upstreamUrl=http://127.0.0.1:58322/anthropic/v1/messages`、`ledgerPath=/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl`。
- lock budget 记录 `globalSpendCeilingU=595000000`（720m−125m 的实际可用支出上界），并非把 720m 当线性可用；per-request 固定预占 125m、incomplete/缺 usage/非 2xx/超时固定按 125m 最坏结算。
- R1 只读核对：`r1ReadOnly:lock`（`99a1db5b49c1ea526779570b9210bdd221a1114582f2378da5a48714d39bfdb8`）、`r1ReadOnly:preregistration`（`3fe5728d12e2aa42de623e930f4f0720bf587801f2458532f763ba30d6f180a0`）、`r1ReadOnly:grader`（`754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`）、`r1ReadOnly:evalTaskManifest`（`cc3a51cf0a40d941579f74466e746527b828ea6e41771d86c5529be31b5b31ad`）preflight 全部通过；R2 未复制 R1 的 prompts/runtime/clones/lock/可变 ledger/证据。
- 答案/grader/expected diff 只在模型不可读的 host 控制目录；R2 clone/prompt/env 不含它们（preflight `cloneMustNotContain` 检查项与 lock 记录；grader 仅以哈希和路径登记）。

## 首调前 activation 与 ledger 状态

- activation：`createdAt=2026-12-23T06:14:59.821Z`、`setupOid=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6`、`lock.sha256=cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1`、`ledger.path=/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl`、`ledger.existsAtActivation=false`、`ledger.admittedBeforeFirstRequest=0`、`ledger.settledBeforeFirstRequest=0`。
- preflight（2026-12-23T06:14:49.627Z）：`ledger absent pre-first-call=true`、`results absent pre-first-call=true`、`records/captures/run-evidence/isolations empty=true`、`worktree clean at PF_SETUP_OID=true`。
- relay 预检（`/Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/relay-healthz-preflight.json`）：`{"ok":true,"service":"pf-eval-upstream-relay","listen":"127.0.0.1:58322","upstream":"https://api.deepseek.com/anthropic/v1/messages"}`；HTTP 200、`ok=true`，PID/argv 与 R2 frozen relay 一致，端口 58322。
- 启动时序：preflight `06:14:49Z` → activation `06:14:59Z` → `eval-matrix run` 启动 `2026-12-23T06:15:30Z`（`run/started.txt`）。
- 首调后只读确认：R2 ledger 首事件为 `{"v":1,"seq":1,"type":"init","authority":"local-only","approvalRef":"LEAD-P3-BUDGET-R2-2026-12-23","unit":"u","totalCap":720000000,"perRequestCap":125000000}`；`ledger.jsonl` 在首调前不存在，由 eval-matrix/budget-gate 自动 init；无手动 `budget-gate init`，无 0 字节文件。

## Deviations

首调前无 deviation；未修改预登记、题面、baseline、prompt/runtime、判据、grader、caps 或臂定义。运行结束后的实测与偏差记录见 C4/C5 与 metrics.json。
