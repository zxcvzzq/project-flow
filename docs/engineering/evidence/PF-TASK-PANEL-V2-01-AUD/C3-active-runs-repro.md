# C3 · 三源运行中信号、flow task active、TTL 与零污染

- 独立脚本 `scripts/c3-active-runs.mjs` 在系统临时 FLOW_HOME + 临时 git 仓上运行，使用真实 D CLI；运行结果 exit 0，夹具不写仓库。
- active start 后仓库文件内容哈希与 before 相同、git status 空、仓内 agent-runs.jsonl 不存在；写入文件为 `$FLOW_HOME/active-runs/<projectKey>.jsonl`；重复 start 无 --force ⇒ exit 1 `ACTIVE_RUN_EXISTS`，缺任务包 ⇒ exit 2 `TASK_PACKAGE_MISSING`（均单行 JSON、stderr 空、无 stack）；stop 后 active list=0 且仓库哈希仍相同。
- progress 无需 --now 重复运行 stdout 字节完全一致；`ACT-1` 在 TTL 内为 in_progress/active_marker，`--now=02:01` 过期后为 ready 且诊断 `active_run_expired`；收到回执 `ACT-2` 自动变 in_review 且 activeRunSource=null。
- 三源均独立识别：外部 PF-EFF-04 runner ledger（`agent_runs`，session=sess-ext）、显式 active marker（`active_marker`）、可选 `--sched-state-dir` claim（`sched_claim`）；sched lease 到期返回 ready + `sched_claim_expired`。progress 前后仓库/FLOW_HOME 哈希均不变（严格只读）。
- 判定：C3 met。

## 原始独立复跑输出

```text
start: exit=0; repoSha same=216786b257314d83225d25e5be06b24e9133c8af88d451030b34ee2dd9eb9343; ledger=active-runs/c3-repo-HnjnzN-2e84dfd08db71680.jsonl
list: active=ACT-1:active-mv1mo000-f3ebef97
duplicate without force: exit=1 code=ACTIVE_RUN_EXISTS
missing package: exit=2 code=TASK_PACKAGE_MISSING
progress active marker: in_progress source=active_marker; repeatedBytesEqual=true; readOnly=true
TTL expiry: status=ready; diagnostic=active_run_expired
stop: exit=0; list active=0; progress source=null
receipt auto-exit: status=in_review source=null
external agent-runs: in_progress source=agent_runs session=sess-ext path=runner-ledger/projects/c3-repo-HnjnzN-2e84dfd08db71680/docs/engineering/evidence/agent-runs.jsonl
sched claim: in_progress source=sched_claim session=claim-1
sched claim expiry: status=ready; diagnostic=sched_claim_expired
C3 AUDIT SCRIPT PASS
```
