---
title: 交付-PF-EFF-04-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-04
verified_against: 3bf90fc
---

# 交付-PF-EFF-04-AUD · PF-EFF-04 independent audit: runner ledger isolation

## Review conclusion

CHANGES_REQUESTED — C1–C4/V1 的主路径全部经独立复现验证为绿，但存在一个可复现的 P1 缺陷（F1）：git 探测失败时静默回退到仓内台账，使真实 git 项目重新出现 R4/R5A 污染，触碰任务红线“Do not accept an in-worktree ledger for a git project”；另有 P2 边界发现 F2。

## 一句话结果 (One-line result)

独立审计确认 PF-EFF-04 的外置台账、合并读、锁追加与响亮失败在正常环境下全部成立（自建临时克隆 + 双 worktree + 全新 FLOW_HOME 实测，944/944、typecheck 0、红绿对复现），但 git 探测失败会被当作“非 git 目录”静默回退仓内写入（F1，P1，已复现其 check-return exit 1 后果），故结论为 CHANGES_REQUESTED。

## 逐条判据结论 (Criteria matrix / Criterion coverage)

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 主路径达成；F1 反例下不完全达成（git 探测失败 → 静默仓内写入） | `docs/engineering/evidence/PF-EFF-04-AUD/C1.md` |
| C2 | 达成（合并/折叠/冲突保留/锁/响亮失败均独立复现）；F2（P2）：identity-blind 默认视图折叠仅身份字段不同的同键冲突 | `docs/engineering/evidence/PF-EFF-04-AUD/C2.md` |
| C3 | 达成（2 个并发真实 run + 16 条并发锁追加：零丢失、零重复、锁清理） | `docs/engineering/evidence/PF-EFF-04-AUD/C3.md` |
| C4 | 达成（红 exit 1 点名两路径 / 绿 exit 0；typecheck 0；944/944；builder diff 无越界） | `docs/engineering/evidence/PF-EFF-04-AUD/C4.md` |
| V1 | 达成（审计员自建 fixture，真实 CLI 路径，未依赖 builder 测试或演示目录） | `docs/engineering/evidence/PF-EFF-04-AUD/V1.md` |

## 变更文件 (Changed files)

- `docs/engineering/tasks/交付-PF-EFF-04-AUD.md`
- `docs/engineering/evidence/PF-EFF-04-AUD/C1.md`
- `docs/engineering/evidence/PF-EFF-04-AUD/C2.md`
- `docs/engineering/evidence/PF-EFF-04-AUD/C3.md`
- `docs/engineering/evidence/PF-EFF-04-AUD/C4.md`
- `docs/engineering/evidence/PF-EFF-04-AUD/V1.md`

未改任何产品代码、测试、任务包、models*.json、.flow.json、docs/kit、仓内历史台账；未 push、未跑 gate。

## 验证证据 (Verification evidence)

先红后绿对（审计员亲跑，同一 fixture `/tmp/pf-eff04-aud/clone`、同一命令）：

RED — 模拟旧写入者的仓内污染（两本台账各一行未跟踪）：

```
$ node src/cli.ts check-return --task=…/AUDC.task.json --receipt=…/交付-AUDC.md --repo=/tmp/pf-eff04-aud/clone --base=HEAD --json
exit=1  ok=false errors=2
CR-12: actual change not declared in ## 变更文件: `docs/engineering/evidence/agent-runs.jsonl`
CR-12: actual change not declared in ## 变更文件: `docs/engineering/evidence/quota.jsonl`
```

GREEN — 同一 fixture 去除污染（新写入者不会创建的状态）与真实 run 后的 wt-a：

```
$ check-return … --repo=/tmp/pf-eff04-aud/clone --base=HEAD --json  → exit=0 ok=true errors=0 ledger findings=0
$ check-return … --repo=/tmp/pf-eff04-aud/wt-a  --base=HEAD --json  → exit=0 ok=true errors=0 ledger findings=0
```

其余关键命令与退出码（完整输出见各证据文件）：

- C1：`FLOW_HOME=… flow run --dir=wt-a --json` → exit 0，`inWorktree=false`，外置路径 slug 与独立重算的 sha256 前 16 位一致；`git status -uall` 仅回执；非 git scratch → exit 0，`inWorktree=true` 旧位置。
- C2：合并读含 legacy+新行；字节级重叠折叠为 1；同键异值保留 2（exitCodes [0,9]）；活锁占用 → `AgentRunsInputError`（约 2s 等待后，无行写入）；持锁 run → `ledgerWarnings` 恰 1 条且人类报告打印 warning 行；FLOW_HOME=普通文件 → 两条 warning、零仓内写入；FLOW_HOME=相对路径/空 → exit 2、执行器未启动；外部文件 chmod 000 → 读取抛 EACCES 错误。
- C3：双 worktree 并发真实 run → 各 1 行、runId 互异；16 条并发 appendLedgerLine → 19 行中 16 条 stress 行全在、零重复、`.lock` 清理。
- C4：`npm test` → exit 0，tests 944 / pass 944 / fail 0；typecheck（tsc 7.0.2 --noEmit --typeRoots 兄弟 worktree @types）→ exit 0；`git diff --name-only 71bb6cf..df43a03` 全部在当前 allowed_paths 内、零 forbidden；builder 交付在 df43a03 临时克隆 + 修正后任务包下 check-return → exit 0（0 errors 0 warnings，D1 已被 lead 的 e056887 解决）。
- F1 复现：PATH 前置失败 git shim 对真实 git 项目 idproj 运行 → exit 0、`inWorktree=true`、仓内出现两本台账、无任何 warning；随后 check-return → exit 1 点名两路径（R4/R5A 回归）。
- 负面用例：非 git 目录 + checkReturn:true → exit 2 结构化 JSON 错误（无堆栈）；坏 FLOW_HOME → exit 2 无堆栈。

## 审计缺陷清单 (Defects)

- **F1 · P1 · `src/core/agent-runs.ts:233-259`（gitProjectRoot catch-all → ''）与 `:281-283`（'' → 非 git 回退）**
  - 事实：git 探测的任何失败（git 不在 PATH、rev-parse 失败、5s 超时、safe.directory 属主拒绝）都被吞掉并等同于“非 git 目录”，真实 git 项目随即静默写入仓内台账，`ledgerWarnings=null`、人类输出无提示。已用失败 git shim 复现（C1.md），并复现其 check-return exit 1 点名两路径的后果（C4.md）。
  - 影响：在 git 降级环境（最小容器、CI 属主不一致、慢文件系统）下，本任务要消灭的 R4/R5A 故障类静默回归；与模块自身契约“resolution … failure is always raised as an error”（agent-runs.ts:14-15）矛盾；触碰任务红线“Do not accept an in-worktree ledger for a git project”。
  - 建议：区分“确非仓库”（rev-parse 明确 not-a-repository）与“探测失败”（ENOENT/超时/其他错误）；探测失败时响亮失败（AgentRunsInputError → exit 2，与坏 FLOW_HOME 同类）或至少产出 ledgerWarning，绝不静默回退仓内。修复面小且局部（gitProjectRoot + runnerLedgerPaths）。
  - 限制：shim 触发与属主触发走同一 catch-all 代码路径；属主场景未直接复现（无 root）。带 delivery 契约的任务包会先在 resolveGitSha 处 exit 2，暴露面主要是无契约/legacy 包。
- **F2 · P2 · `src/core/agent-runs.ts:370-374`（投影后 JSON 去重）与 `src/cli.ts:1300`（flow runs 默认 includeModelIdentity=false）**
  - 事实：去重键是投影后的记录而非原始字节；identity-blind 视图下，同 runId+attempt 仅 modelName/agent/effort 不同的两行（非字节级相同）被折叠为 1。复现：true 视图 2 行、false 视图 1 行（C2.md）。
  - 影响：C2“同键内容冲突两行都保留”在默认 `flow runs` 视图对身份字段冲突不成立；路由/反馈等关键消费方均传 true，不受影响。
  - 建议：跨源去重改用原始行字节（或把身份字段纳入去重键），与“byte-identical overlap”的文档措辞对齐。

## 未验证 (Unverified)

- 跨机器 / NFS 等网络文件系统上的锁竞争（仅本地 APFS 双进程验证）；需 ops 在目标环境补验。
- 大台账（数千行）下每次调用 git 探测 + 双文件读的性能；需 builder/ops 基准测试。
- Windows / 大小写不敏感文件系统上的克隆根规范化；本环境为 macOS。
- submodule / bare 仓库的克隆键边界（git common dir 的父目录语义）未测；需 builder 补边界用例。
- F1 的 safe.directory 属主触发未直接复现（无 root；用失败 shim 走同一代码路径）；需 lead 裁决时知悉。
- `flow project-status` / `flow scorecard` 默认扫描仍硬编码仓内 LEDGER_REL（project-status.ts:76、scorecard.ts:63，已核实仍在）：属声明的 non-goal（PF-EFF-06），本审计未改线也未跑真实 scorecard CLI 喂数。
- 历史仓内台账迁移演练：non-goal，未做。
- 本 worktree 无法原样运行 `npm run check`（node_modules 符号链接指向主检出的空目录，安装被权限拒绝，exit 127）；已用等价命令分别验证 typecheck 与全量测试（见 C4.md），单一命令的整体复跑需主会话在可安装环境补验。

## 自决记录 (Self-decisions)

- 环境修复受阻后的等价验证：`npm ci` 被权限拒绝，改用兄弟 worktree 的 tsc 7.0.2（与 package-lock 一致）+ `--typeRoots` 跑 typecheck（exit 0），`npm test` 直接跑（全部 import 为 node 内建，无需 node_modules）；未改本仓任何被跟踪文件。
- 变更文件列出回执 + 5 个证据文件而非仅回执：任务包 read_only=false 且判据明确要求证据文件，CR-12 要求实际改动全部声明；按 allowed_paths 内如实列出。
- 缺陷清单标题用「审计缺陷清单 (Defects)」而非「Findings」：sections.ts 的 SECTION_ALIASES 把 Findings 映射为 本次发现 的别名，同名会把缺陷列表误判为经验六字段段落（check-return 格式警告）；缺陷正文仍在回执内，矩阵与结论均引用 F1/F2。
- 评估 builder 交付时用 df43a03 临时克隆 + 当前（修正后）任务包：当前 HEAD 含 lead 的后续编排提交，直接对 71bb6cf 比对会把编排产物算进 builder 改动（4 条 CR-12 假阳性）；克隆在 /tmp，未动本仓。
- 压测子进程首次漏设 FLOW_HOME，16 行落入默认 `~/.project-flow` 的临时克隆分区；核实该分区仅含我的 stress 行后整目录删除（清理自身副作用），再显式设置 FLOW_HOME 重跑。
- F1 复现用 PATH 前置失败 git shim（无 root 改属主）；结论按同一 catch-all 代码路径推断，已在未验证中如实标注。

## 需要人工复核 (Human review required)

- F1 的裁决：是否按 CHANGES_REQUESTED 派单修复（区分探测失败与非 git），或接受显式例外（至少补 warning）；红线措辞未给 git 降级环境豁免，审计员无权自行豁免。
- F2 的去重语义取舍（原始字节 vs 投影键）由 lead 决定；不阻塞本批。
- builder 回执 D2（project-status/scorecard 喂数改线）确认仍开放，归 PF-EFF-06；本审计核实两文件仍硬编码仓内路径。
- 派发要求 requireCommit=true 与审计员 playbook“不 commit”存在张力：按任务书 Delivery 节执行，仅提交审计产物（回执+证据，提交 9f233c1），不 push、不 gate；如 lead 认为审计位不应提交，请回退该提交并明示规则。

## 经验系统交付检查 (Experience delivery check)

- 采纳：任务包 candidates 为空（“no candidates injected”），无注入项可采纳；检索记录由派单方记录于 experience.note。
- 未采纳：无。
- 新增：无新增（任务包注明“no new lesson until accepted”；审计缺陷记录于缺陷清单，不作为经验提案；未写 GEN-PF-EFF-04-AUD.md，未改 docs/kit）。

## 本次发现 (Findings)

无新增

## 需要决定 (Decisions required)

- needs: lead
- blocking: true
- question: F1（git 探测失败静默回退仓内台账，P1，已复现 R4/R5A 回归）如何处置？
- options: A 派单小修（区分探测失败与非 git，失败响亮报错或至少 warning）后复审；B 接受回退为显式例外但必须补 warning 与文档；C 按现状接受（与红线措辞冲突，不建议）。
- recommendation: A（修复面小：gitProjectRoot + runnerLedgerPaths；与模块自身“resolution failure always raised”契约一致）。
- consequence: 解决前，git 降级环境（缺 git、属主拒绝、探测超时）下本任务要消灭的故障类会静默回归；C 等于审计豁免红线，需 lead 显式担责。

- needs: lead
- blocking: false
- question: F2（identity-blind 默认视图折叠仅身份字段不同的同键冲突，P2）是否要求改为原始字节去重？
- options: A 改为原始行字节去重（对齐文档措辞）；B 维持投影去重并在 flow runs 文档注明该语义。
- recommendation: A（关键消费方已用 true，改动风险低）。
- consequence: 不阻塞本批；B 则要接受默认视图与 C2 措辞的长期偏差。
