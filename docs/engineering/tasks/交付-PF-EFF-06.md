---
title: 交付记录 · PF-EFF-06
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, PF-EFF-06)
last_verified: 2026-12-04
verified_against: b20518464a5ae7526e41bcd0e4edef76d38e5d3b
---

# 交付记录：PF-EFF-06 integrate scope, ledger and receipt facts with a single writer

## 一句话结果

PF-EFF-03/04/05 遗留的接线全部完成：run、dispatch、check-return 三个入口都改用 src/core/glob.ts 单一匹配器并在任何 git/执行器调用之前以 exit 2 拒绝不支持的路径声明（逐字点名，例如 `tool*.ts`）；project-status 与 scorecard 的默认扫描无需任何环境变量即并入当前 clone 的外置 runner-ledger 分区（legacy 行仍可读、字节相同的重叠行折叠一次）；check-return 的提交块封固改用 src/core/receipt.ts 的统一 helpers（删除了命令层的第二实现，FACT-02 双哈希与 stale 精确哈希行为逐字不变）；typecheck 0 错误、全量 1032/1032、未触碰任何 forbidden path、未 push、未跑 gate；一处越界自纠（src/cli.ts 帮助文本已回退，见「需要人工复核」）。

## 判据矩阵

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 通过：三入口 preflight 共享 matchPathDeclaration/matchesAny（新增共享消息函数 unsupportedPathDeclarationsMessage）；`tool*.ts` 类中间通配在 check-return 修复前 exit 1 且 CR-12 证明 git 已跑 → 修复后 exit 2 且无 CR-12；dispatch 修复前 exit 0 出 prompt → 修复后 exit 2 且不写 --out；run 修复前报 delivery.base → 修复后点名两个声明、零分区创建；tests/glob.test.ts 静态扫描（pathMatches/globToRegExp/endsWith('*')/matcher 重定义）+ 三入口 wiring pin 防再犯 | `docs/engineering/evidence/PF-EFF-06/C1.md` |
| C2 | 通过：git clone 的分区 agent-runs.jsonl 作为额外 ledger blob 进入 project-status 默认扫描（env/home 注入 seam 仅为测试；runnerLedgerEnv:{} + home 注入证明无 FLOW_HOME 也命中），scorecard scatter 模式用同一 scanLedger 读分区 root 并按 canonical JSON.stringify 折叠字节相同行；r-diverged 同键不同内容保留为 run-key-conflict=1；假执行器端到端 flow run 后 worktree 内 agent-runs.jsonl/quota.jsonl 均不存在、分区行可读；clone key `project-flow-618be4ea66ffff2f`（本 clone 所有 worktree 共享） | `docs/engineering/evidence/PF-EFF-06/C2.md` |
| C3 | 通过：sealing helpers（resolveCommitSha/isAncestorOrEqual/workingBlobSha/committedBlobSha/readCommittedReceipt + SealingGit 传输缝 + 导出的 COMMIT_HEX/BLOB_HEX）唯一实现于 src/core/receipt.ts；check-return.ts 本地实现 6 处全部删除（基线 grep 留档）；FACT 消息逐字不变，check-return-diff F1–F16 未动且全绿；两条行为 pin：工作区删 `## 交付事实` → FACT-02 exit 1 且消息同时含工作区 hash-object 与 committed blob 两个完整哈希；stale → 唯一 FACT-02，消息逐字含 `hashes to <working>`/`blob is <committed>`；全程机械 git 调用，无模型重跑 | `docs/engineering/evidence/PF-EFF-06/C3.md` |
| C4 | 通过：typecheck exit 0（基线为 24 错；check-return-core.test.ts 缺 import 的遗留修复后基线实为 14 fail，留档于 C4.md）；`npm test` exit 0：tests 1032 / pass 1032 / fail 0 / cancelled 0 / skipped 0（≥970）；新回归红基线复现于 `git worktree add --detach /tmp/eff06-base 5c1558f`（C1/C2 行为与单一实现静态 pin 全红；C2 清洁工作树与 C3 两条 FACT 行为在基线即绿，如实标注 re-pin）；变更 17 文件 ⊆ allowed_paths，forbidden 无命中；未 push、未 gate；外部台账路径与 clone key 已报 | `docs/engineering/evidence/PF-EFF-06/C4.md` |

## 变更文件

- `src/commands/check-return.ts`
- `src/commands/dispatch.ts`
- `src/commands/project-status.ts`
- `src/commands/run.ts`
- `src/commands/scorecard.ts`
- `src/core/glob.ts`
- `src/core/receipt.ts`
- `tests/check-return-core.test.ts`
- `tests/check-return.test.ts`
- `tests/glob.test.ts`
- `tests/project-status.test.ts`
- `tests/run.test.ts`
- `tests/scorecard.test.ts`
- `docs/engineering/evidence/PF-EFF-06/C1.md`
- `docs/engineering/evidence/PF-EFF-06/C2.md`
- `docs/engineering/evidence/PF-EFF-06/C3.md`
- `docs/engineering/evidence/PF-EFF-06/C4.md`
- `docs/engineering/tasks/交付-PF-EFF-06.md`

## 验证证据

先红（基线 5c1558f worktree 实况，逐条见 C1–C4.md）：

- `node src/cli.ts check-return --task=<tool*.ts 包> --receipt=... --base=$BASE` → **exit 1**，`errors=2`，其中 CR-12 行证明 git diff/status 已在不可判定的声明上先跑；同树 `dispatch` → **exit 0**（prompt 渲染）、`run --dry-run` → **exit 0**。
- 最终测试文件拷入基线 worktree：glob **1 fail**（file-level SyntaxError）；run **49/1**；check-return **40/1**；project-status **31/2**；scorecard **0/2**；未改动的 check-return-core（基线原文件）**29/14**（`ReferenceError: extractDeliveryFacts is not defined`，PF-EFF-05-FIX 遗留缺 import）。
- 密封前（本回执尚未提交时）`node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-06.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-06.md --base=5c1558f --json` → **exit 1**：`FACT-02 receipt is not committed at HEAD b20518464a5ae7526e41bcd0e4edef76d38e5d3b; the working-tree facts are not sealed`（设计好的红：未密封回执不放行）。

后绿（工作树，实现后）：

- 同三条 CLI 命令 → **exit 2 / exit 2 / exit 2**，输出逐字点名 `tool*.ts` 与 `sql/*_validation_trials.sql`，check-return 无 CR-12 行（git 未被调用），无栈输出。
- `node --test tests/glob.test.ts tests/run.test.ts tests/check-return.test.ts tests/project-status.test.ts tests/scorecard.test.ts tests/check-return-core.test.ts` → **exit 0**：184 / 184 / fail 0。
- `npm run typecheck` → **exit 0**；`npm test` → **exit 0**：tests 1032 / pass 1032 / fail 0 / cancelled 0 / skipped 0。
- receipt-only 提交（D2）后同密封命令复跑 → **exit 0**：\`"ok":true,"summary":{"errors":0,"warnings":1}\`，唯一 finding 为 CR-12 warning「declared in ## 变更文件 but not actually changed: 交付-PF-EFF-06.md」（回执载体自指，与 PF-EFF-05 批次口径一致）；stderr 另有「task package has no experience record」非阻塞警告（任务包 experience 块为空——主会话派单侧记录，不影响判据）。追加本段后再次 receipt-only 提交（D3）并对最终 committed blob 复跑，仍 **exit 0 / errors=0**（审计方可直接复跑核验）。

外部台账实况（`runnerLedgerPaths(process.cwd())`，无 FLOW_HOME）：root `/Users/zhuzhaoqi/.project-flow/runner-ledger/projects/project-flow-618be4ea66ffff2f`，agent-runs/quota 在其 `docs/engineering/evidence/` 下，`inWorktree: false`；clone key `project-flow-618be4ea66ffff2f`（clone 根 sha256 前 16 位，本 clone 所有 worktree 共享同一分区）。密封对照：batch baseline（facts.base、--base）`5c1558f580477ac6a52802150b72789ad4204486`；实现/证据提交（facts.head、verified_against）`b20518464a5ae7526e41bcd0e4edef76d38e5d3b`；证据 blob（D1 时点）：C1 `817cba28dbaf3320b09deca7c26bde98053f432a`、C2 `230e792bbfa14ce5164c1b476889bcbd30815f37`、C3 `2123f772e092f08e5946e7b19d16a8f2d092ddb8`、C4 `5917c8436ab778fe128cc3f3508c680ec5c81a06`；回执不声明自身 blob（自指），由 check-return 比较 HEAD blob 与工作区 hash-object 完成密封。

## 未验证

- 执行器全程为 fake executor / 临时 git 仓：未用真实外部模型跑 `flow run` 端到端（C1 停止语义与 C2 零写入均以可重复的本地夹具验证）。
- run.test.ts 的「零 worktree 写入」在基线即绿：re-pin PF-EFF-04 既有行为，非本任务新修复（C2.md 如实标注）。
- C3 两条 FACT 行为在基线同样绿（PF-EFF-05-FIX 已实现）；本任务的红基线在「单一实现」静态 wiring（glob.test.ts，基线为 file-level 红）。
- PF-EFF-05-FIX 声明的已知边界未封堵：提交新的 receipt-only 修订删除事实段（推进 HEAD 去密封）仍落回 opt-in 沉默；判据未含此项，是否强制由 lead 定夺（见「需要人工复核」）。
- MCP 面（plugin/mcp-server.mjs 对 project-status/scorecard/check-return 的包装）未单独重放新扫描；其覆盖来自套件内 mcp-server.test.ts 全绿。
- 仅在本机 macOS（darwin, Node v24.14.1）验证；POSIX/符号链接行为未在 Linux 复验。
- `flow help` 文案未更新（越界自纠，见「需要人工复核」第 2 条）。

## 自决记录

- sealing helpers 放进 receipt.ts 并注入 SealingGit 传输缝（而非让 receipt.ts 直接 execFileSync）：core 模块保持零进程管理，命令层继续拥有 gitText/execFile 语义；判据要求「helpers from src/core/receipt.ts」，注入缝是唯一不破坏既有纯度契约的落点；FACT 消息逐字不变。
- check-return 对不可判定声明选 exit 2（而非维持 CR-04 的 exit 1 findings）：声明都解析不了时 scope 无意义，且必须发生在首个 git 调用之前；rules.ts 的 CR-04 finding 通道原样保留给直接 core 调用方，check-return-core 既有 pin 不动。
- project-status/scorecard 复用既有诊断码（ledger-unreadable / symlink-skipped / file-too-large / ledger_invalid_line 等）而非新增：src/core/project-status.ts 与 src/core/scorecard.ts 不在 allowed_paths，Diagnostic/GuardNote 联合类型不可扩，reason 文本点名 external 来源。
- 外置 ledger 的 ContentBlob 保持 relPath `docs/engineering/evidence/agent-runs.jsonl`（分区镜像 in-repo 布局）：mergeBlobs 使整文件相同自然折叠、record 级折叠由既有投影完成；代价是 EvidenceBook 同 id 保首个（legacy 修订作为 locator），运行行本身不受影响。
- scorecard 合并以 canonical 投影行 JSON.stringify 为「字节相同」判据：与 readAgentRunRecords 既定口径一致（投影字段序固定），不比对原始行字节。
- 发现 allowed_paths 含不存在的 `src/commands/cli.ts`（真实文件为 `src/cli.ts`）后，把已写的帮助文本改动全部回退并回退了配套测试 pin，而不是让越界改动进树：边界优先于「help 应随 PF-EFF-06 更新」的计划意图。

## 需要人工复核

- 主会话终验：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-06.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-06.md --base=5c1558f` 应 exit 0 / errors=0（FACT-02 会比对最终 committed blob）；通过后再决定 gate / evidence add / 合并与 push，本会话未跑 gate、未 push。
- 任务包 allowed_paths 写的是 `src/commands/cli.ts`（仓库中不存在；CLI 在 `src/cli.ts`）。帮助文本里「11 rules」「in-worktree ledger 路径」等口径需要随本次接线更新，但 src/cli.ts 不在允许路径内，builder 不得越界：请修正任务包后由主会话（或补充任务）落帮助文本，或在验收记录中显式豁免。
- LANE-PROTOCOL §5 期望 PF-EFF-06 同时接线 lane 记录（dispatch/run 缺 §2.4 record 即拒、check-return 校验 effectiveLane）；本任务包判据 C1–C4 未含该项。若计划全量口径仍需封堵，需另开任务包，由 lead 定夺。
- 「未验证」第 4 条（HEAD 推进式去密封边界）需要 lead 决定维持现状还是立项封堵。

## 需要决定

无

## 本次发现

无新增

## 经验系统交付检查

任务书 Experience: No hits（派单时三源检索无命中：operator ledger: no match；project ledger: no match；generic library: no match）。采纳 0 项、未采纳 0 项、新增 0 项：无新增经验/知识/规则。

## 交付事实

```json
{
  "base": "5c1558f580477ac6a52802150b72789ad4204486",
  "head": "b20518464a5ae7526e41bcd0e4edef76d38e5d3b",
  "changedCount": 17,
  "commands": [
    { "command": "npm run typecheck", "exitCode": 0 },
    { "command": "npm test", "exitCode": 0, "total": 1032, "passed": 1032, "failed": 0 },
    { "command": "node --test tests/glob.test.ts tests/run.test.ts tests/check-return.test.ts tests/project-status.test.ts tests/scorecard.test.ts tests/check-return-core.test.ts", "exitCode": 0, "total": 184, "passed": 184, "failed": 0 },
    { "command": "node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-06.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-06.md --base=5c1558f --json", "exitCode": 1 }
  ],
  "evidence": [
    { "path": "docs/engineering/evidence/PF-EFF-06/C1.md", "blob": "817cba28dbaf3320b09deca7c26bde98053f432a" },
    { "path": "docs/engineering/evidence/PF-EFF-06/C2.md", "blob": "230e792bbfa14ce5164c1b476889bcbd30815f37" },
    { "path": "docs/engineering/evidence/PF-EFF-06/C3.md", "blob": "2123f772e092f08e5946e7b19d16a8f2d092ddb8" },
    { "path": "docs/engineering/evidence/PF-EFF-06/C4.md", "blob": "5917c8436ab778fe128cc3f3508c680ec5c81a06" }
  ]
}
```
