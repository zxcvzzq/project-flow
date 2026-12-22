# C1 链完整性、字节与 setup lock 绑定（独立复核）

被审单包：`PF-TOKEN-02-EVAL-01`（B4 D2 真实工具多题对照）。
固定点 S8=`2c717a0d0781cfa841da0c39ed29c2086a1dedd1`（tree `50ae6589f3f5ab5bb41166143065112c957e5066`），final D=`bb16722f49d661e0fd5e95584fe13daad461e815`（tree `84ec95b013b0a60ddd9515e9d28ff714fed5e1e4`）。

## 提交链与 clean（原始：`auditor09-chain.txt`、`auditor09-d2-worktree-status.txt`）

- `git log --reverse --format='%H %P %s' S8..D` 仅一条：`bb16722… 2c717a0d… docs(pf): deliver PF-TOKEN-02-EVAL-01 D2 real-call evidence and receipt`；D.parent=S8；S8 是 D 祖先 exit 0。
- D 不是 main 的祖先（exit 1）；`git branch -a --contains D` 仅 `+ pf-token-02-eval-01`；D 尚未并入 main。
- 开工 main HEAD=`c534803911480751ac7fcbe60d82d2f5dca3a1d3`，是本次审计 setup 提交（父=S8，只新增本审计 task/book）；main 的历史包含 S8；不是字面上的「main 停在 S8」（由本审计 setup 造成）。main tracked 文件 clean；本审计只新增未跟踪证据/回执。
- 被审 worktree `.worktrees/pf-token-02-eval-01`：branch=`pf-token-02-eval-01`，HEAD=`bb16722f49d661e0fd5e95584fe13daad461e815`，tree=`84ec95b013b0a60ddd9515e9d28ff714fed5e1e4`，`git status --porcelain=v1 -uall` 为空（输出文件 0 B）。

## task/book 字节与 canonical（原始：`auditor09-frozen-hashes.txt`、`auditor09-canonical.txt`）

- `docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json`：S8 与 D 同为 blob `a5f7ba7e…`、32018 B、SHA-256 `3bee863ce580f32823ecf5ea4605597103e60bf51024c258c8e9c9045861aa3a`。
- `docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md`：S8 与 D 同为 blob `bc9cab8d…`、23429 B、SHA-256 `dfe4f0625ef72f7e822f193075d8eca4d3fde767cf870fa753969b515dd0b1ee`。
- `cmp` 对 S8/D 两个版本逐文件 exit 0；task/book 未在交付提交中被修改。
- 在本席 Node 中加载当前 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 对 S8 与 D 两组字节各自复算，均得 `ecc2056edd4f83cd9c29711b9b706bdf98c60e71d7a76b20a9d916e930450544`，等于 task.authoring.content_sha256 与任务书 frontmatter 的 `authoring.content_sha256`；seat=`Astra`，output_ref=`astra-01/PF-TOKEN-02-EVAL-01/v1`，无 waiver 字段。

## setup lock 与冻结项（原始：`auditor09-frozen-hashes.txt`、`auditor09-lock-binding.txt`）

- 预登记 `3fe5728d…`（21088 B）、lock `99a1db5b49c1ea526779570b9210bdd221a1114582f2378da5a48714d39bfdb8`（40759 B）、`frozen/config.json` `dc4e6cd6…`（11342 B）、`frozen/prepared-manifest.json` `3651bef5…`（17422 B）、隐藏 grader `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`（7210 B）在 S8 与 D 的 blob/bytes/SHA-256 完全相同，`cmp` exit 0。
- lock 实际 SHA-256=`99a1db5b…`，`evalSourceBase=b2a25d567ec485b719eb5f4426d7b8f4795c12d2`，`approvalRef=LEAD-P3-BUDGET-2026-12-23`。
- `frozenFiles` 6/6 磁盘 bytes/SHA-256 与 lock 一致（models-eval、executor wrapper、profile patch、relay、README、repo models.json）。
- 8 臂的 `runtimePath/runtimeSha256/runtimeBytes`、`promptPath/promptSha256/promptBytes` 对磁盘逐一复算 8/8 OK；manifest 与 lock 的 8 臂字段逐项比对 0 差异；V 臂 contract/view 磁盘哈希与 manifest 一致。`bad=0`。
- lock 记录 8 个 prep clone 均 `cloneCleanAtLock=true`、cloneHead 均为 `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`（evalSourceBase）；lock 里的预运行 clean 状态不可重放，本席只读到其记录值；事后 clone 状态与运行结果见 `criterion-evidence.md`（T3-F 运行后自带提交 `ab0b0943…`）。

## activation 与首请求时序（原始：`auditor09-lock-binding.txt`）

- `activation.json` 存在（SHA-256 `361558136fac…`）：`lock.sha256=99a1db5b…` 等于 lock 实际 SHA；`approvalRef=LEAD-P3-BUDGET-2026-12-23`；`createdAt=2026-12-22T20:56:57Z`。
- `results.startedAt=2026-12-22T20:57:07.014Z`，activation 早 10014 ms。
- `ledger.admittedBeforeFirstRequest=0`、`settledBeforeFirstRequest=0`、`existsAtActivation=false`。
- 被审回执 frontmatter（实读回执第 1–8 行）：`status: DONE_WITH_UNVERIFIED`、`owner: ops-d2`、`last_verified: 2026-12-23`、`verified_against: 2c717a0d0781cfa841da0c39ed29c2086a1dedd1`（S8，不是 D）；不是 DONE。

## 结论

C1 met。除「lock 记录的历史 clean 状态不可重放」与「main 字面在 S8」的已知 setup 后继差异外，所有可独立复算的 OID、tree、祖先关系、字节、SHA-256、canonical 摘要、lock/activation 绑定均一致。