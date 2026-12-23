# C2 · F1 核心关闭（独立复现前/后）

结论：**met**。D0 上无 estimate 的 auditor/reviewer + writable executor 可 exit0 completed 且 writable reviewer 实际执行；D2 同一 fixture 在 reviewer 启动前拒绝（exit1 / state.failed / phase=reviewer / code=reviewer_readonly_gate，reviewer 启动 0 次），no-estimate 合法只读正向控制仍成功。

## 方法（独立、离线、只读源码导出）

- 脚本：`raw/fixture-c2.cjs`（真实临时 git seed/clone、写入 task/book/plan/models、fake node executor 记录 events.jsonl + 写 reviewer marker/receipt）；`raw/run-c2.cjs` 调起真实 CLI `dual-seat run --plan --state-dir --models --json`。
- 代码来源：d0 = `/private/tmp/aud-rew-01/d0`（`git archive 7ecb548...`），d2 = `/private/tmp/aud-rew-01/d2`（`git archive 85be212...`）；fixture root 在 `/private/tmp/aud-rew-01/fixtures/<case>-*`。
- reviewer task 完全无 estimate（`estimate` 字段不写入），role=auditor 或 reviewer 经 models.json profiles/roles 默认解析到 `reviewer-model`；reviewer executor 是否带 `readOnly:true` 由 `--readonly=0|1` 控制。
- 复跑命令示例：
  - `node raw/run-c2.cjs --case=d2-auditor-writable-noest --cli=<d2-export> --role=auditor --readonly=0 --estimate=0`
  - `node raw/run-c2.cjs --case=d0-auditor-writable-noest --cli=<d0-export> --role=auditor --readonly=0 --estimate=0`

## 结果矩阵（raw/dual-seat-fixture-summary.json）

| case | cli | exit | builderEvents | reviewerEvents | reviewer marker | status/phase/code |
|---|---|---|---|---|---|---|
| d0-auditor-writable-noest | D0 | 0 | 1 | 1 | true | completed / done / - |
| d0-reviewer-writable-noest | D0 | 0 | 1 | 1 | true | completed / done / - |
| d0-auditor-mixed-first-ro-later-rw | D0 | 0 | 1 | 1 | true | completed / done / - |
| d0-auditor-readonly-noest | D0 | 0 | 1 | 1 | true | completed / done / - |
| d2-auditor-writable-noest | D2 | 1 | 1 | **0** | false | failed / reviewer / reviewer_readonly_gate |
| d2-reviewer-writable-noest | D2 | 1 | 1 | **0** | false | failed / reviewer / reviewer_readonly_gate |
| d2-auditor-mixed-first-ro-later-rw | D2 | 1 | 1 | **0** | false | failed / reviewer / reviewer_readonly_gate |
| d2-reviewer-mixed-first-ro-later-rw | D2 | 1 | 1 | **0** | false | failed / reviewer / reviewer_readonly_gate |
| d2-auditor-estimate-primary-ro-fallback-rw | D2 | 1 | 1 | **0** | false | failed / reviewer / reviewer_readonly_gate |
| d2-auditor-writable-est | D2 | 1 | 1 | **0** | false | failed / reviewer / reviewer_readonly_gate |
| d2-auditor-readonly-noest | D2 | 0 | 1 | 1 | true | completed / - / - |
| d2-reviewer-readonly-noest | D2 | 0 | 1 | 1 | true | completed / - / - |
| d2-auditor-mixed-all-readonly | D2 | 0 | 1 | 1 | true | completed / - / - |

- D0 复现（旧 F1）：d0-auditor-writable-noest 与 d0-reviewer-writable-noest 都是 exit0、state.status=completed、events 含 seat=builder 与 seat=reviewer 各 1 条、reviewerDir 出现 review.md 标记 → writable reviewer 实际执行。d0-auditor-mixed-first-ro-later-rw 也 exit0 completed（旧实现会走到后面的 writable 候选）。
- D2 拒绝（F1 关闭）：四种无 estimate 负例（auditor/reviewer writable、两个混合池顺序、auditor writable fallback）均 state.status=failed、phase=reviewer、code=reviewer_readonly_gate，reviewer-result.json 不存在、state.reviewer.runId=null、events 仅 builder 1 条、reviewer marker=false。message 例：
  - auditor：`reviewer runTask threw: Resolved candidate "reviewer-model" is not read-only for role "auditor".`
  - reviewer：`reviewer runTask threw: Resolved candidate "reviewer-model" is not read-only for role "reviewer".`
  - fallback：`reviewer runTask threw: Fallback assignment "reviewer-model" is not read-only for role "auditor".`
- D2 正向控制：no-estimate 全 readOnly 的 auditor 与 reviewer 均 exit0 completed，builder/reviewer 各执行 1 次；mixed-all-readonly 也 success。
- 修复前 D0 上 writable reviewer 确实先于 gate 被执行（events=1、marker=true），不是只凭 exit 非零判断；D2 上 events 中 reviewer 0 次、无 reviewer-result.json。
- 说明：D2 拒绝路径允许 builder 已执行（1 条 event），符合 C2/C3 接受语义。未调用真实模型/网络/宿主。
