# C6 范围、交付门与 R2 自检

## 一句话结果

R2 按冻结 caps/runOrder 实际执行 7/8 臂（6 budget_truncated、T4-V global_stopped、T4-F not_run_global_stop），0/8 自然结束；已执行 7/7 grader pass，5 臂有回执，独立 run-evidence verify 6/7 exit0/verified（T2-F exit1/ok=false）；R2 ledger committed 596,554,628u、remaining 123,445,372u。交付只写 allowed paths；task validate、typecheck、docs:check、npm run check 全部 exit0；最终 receipt check-return exit0/errors 0/warnings 0、receipt-helper exit0/0 findings；本地提交（不 push、不 gate、不 merge）。本交付不自行判定 B4 通过或收口。

## 预检（任务书 Pre-work self-check）

- 范围与权限：只写 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`；不改预登记/lock/frozen/题包/任务书/grader/R1/源码/测试/配置；不 push/gate/merge。
- 事务与副作用：R2 新 ledger 在首调前不存在，由 `eval-matrix run` 首调自动 init；每次 reserve 成功后转发并立即 settle；7 个已执行臂各一次 invocation、无重试/补跑/换模型；T4-F 因全局停未开始；不向 R1/旧池写入或重放。
- 幂等与并发：8 臂严格按冻结 runOrder 串行（最后 T4-F not_run）；meta 代理与 relay 仅 R2 使用；`npm run check` 只由本 ops 启动一次（15:11 后，wall 495s），**但 lead 事后通报 E3 auditor 同时间也启动了 full check（调度失误），两条 full check 链重叠**；lead 指示本 ops 不重跑、由 auditor 独占补跑，未动 auditor 文件。
- 拒绝路径：每次本地拒绝未转发、未 reserve、未计费；5 次 ARM_SETTLED_CAP（T1-F--57、T1-V--52、T2-V--46、T3-V--61、T3-F--51）+ 1 次 INSUFFICIENT_REMAINING/global_cap_exhausted（T4-V--49）；无 PER_REQUEST_CAP_EXCEEDED。T2-F 第 32 次 HTTP 502 按固定 125,000,000u incomplete 结算，非认证/额度错误，不触发全局停；无重试。
- 红线：未改预登记/题面/baseline/prompt/runtime/判据/grader/caps/臂定义；未将答案/grader 放入 clone/prompt/env；未把 unknown 当 0、未编造 readings；未把 R2 称 B4 验收/完整多题/官方账单/served-model；未使用 R1 数据补 R2。

## 范围检查

- check-return base（PF_SETUP_OID）：`1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6`。相对该提交的实际变更仅在 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`，均为普通文件，无重命名/二进制/符号链接/依赖变更；`git diff --check` exit 0（提交前 staged diff 检查；输出在 `checks/git-diff-check.txt`）；`checks/git-diff-name-status.txt` 保存提交前 `git diff --cached --name-status --no-renames 1aeedd…` 的 101 个 A 文件清单；提交后再次运行 `git diff --name-status --no-renames 1aeedd… HEAD` 确认同样为 101 个 A 文件、0 个非 allowed 路径（结果在对话汇报）。
- R2 冻结文件与 R1 证据/账本均为只读，运行结束复核 lock SHA-256 仍为 `cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1`；R2 预登记/题包/书/frozen/hash 未变（preflight 83/83 已记录；可复核 hashes 见 C1/C2）。
- 8 个评估 clone 的改动只在 `/private/tmp/pf-token-02-eval-01-r2/clones/**`，不属于本仓库交付；本仓库未改源码/测试/配置/文档/gate/R1 任何文件。
- 交付证据已含：R2 原始 results/ledger 副本（同字节同 SHA）、records 原件路径、run-evidence pack（7 个已执行）、独立 verify 原始输出、冻结 grader 原始输出、回执三查原始输出、metrics.json（derived=true）与 C1–C5 报告；不伪造缺失的 T4-F pack/回执。

## 验收命令与退出码（实际运行）

| 命令 | exit | 关键输出 / 记录 |
|---|---:|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --json` | 0 | `ok:true`、`errors:[]`、`warnings:[]`（`checks/task-validate.json`） |
| `npm run typecheck` | 0 | `tsc --noEmit` 无错误（`checks/typecheck.log`） |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。`（`checks/docs-check.log`） |
| `npm run check` | 0 | `tests 2410 / pass 2410 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 491726.23475`（wall 495s；`checks/check.log`；**与 E3 auditor check 外部重叠，独占性未由本 ops 证明；lead 指示不重跑**） |
| `node src/tools/receipt-helper.ts check --task=…R2.task.json --receipt=…R2.md --json`（最终） | 0 | `ok:true`、`findings:[]`（`checks/receipt-helper-final.json`） |
| `node src/cli.ts check-return … --repo . --base=1aeedd0… --json`（最终） | 0 | `ok:true`、`summary.errors:0`、`summary.warnings:0`、findings `[]`（`checks/check-return-green.json`） |
| 先红 `check-return`（仅占位回执） | 1 | `ok:false`、`summary.errors=87`、`summary.warnings=0`（`checks/check-return-red.json`） |
| `node src/tools/run-evidence.ts verify --pack=<pack> --json` ×7 | 6×0，1×1 | 6 个 exit0 且 `verification.status=verified`；**T2-F exit1/ok=false/classification=unknown，invalid-usage:usage-missing**；T4-F 未执行无 pack |
| 冻结隐藏 grader `grade-eval-tasks.mjs <T#> --repo=<clone>` ×7 | 7×0 | 7/7 已执行臂 pass：T1 6/6、T2 7/7、T3 4/4、T4 7/7；T4-F 未运行；原始输出 `grader/<arm>.json` |
| `git diff --check`（staged） | 0 | 无输出（`checks/git-diff-check.txt`） |
| 本地 `git commit`（仅 allowed paths） | 0 | 提交只在本地；不 push、不 gate、不 merge（提交 OID 由对话向 lead 汇报，不在待提交文件内自引用） |

## 评估结果摘要（与 C3/C4/C5 一致）

- 8 臂状态：T1-F、T1-V、T2-F、T2-V、T3-V、T3-F 为 `budget_truncated`；T4-V 为 `global_stopped`（`global_cap_exhausted`）；T4-F 为 `not_run_global_stop`。0/8 自然结束。
- 冻结隐藏 grader：7/7 已执行臂 pass（T1-F 6/6、T1-V 6/6、T2-F 7/7、T2-V 7/7、T3-V 4/4、T3-F 4/4、T4-V 7/7）；T4-F 未判分；7/7 已执行臂无 allowed/forbidden 越界。
- 回执：5 臂有（T1-F、T1-V、T3-V、T3-F、T4-V），仅 T3-V 三查严格全绿；T1-F check-return exit0/errors0/warnings1；T2-F、T2-V、T4-F 无回执。
- 独立 verify：6/7 已执行 pack exit0 且 `verification.status=verified`；T2-F exit1/ok=false（reason `invalid-usage:usage-missing`，verification.status=verified 但 classification-determined=false），原样保留未重试；T4-F 无 pack。
- R2 预算：ledger committed **596,554,628u**，remaining **123,445,372u**，active=null；342 forwarded / 348 attempts（6 本地拒绝）；T2-F 154,141,292u 含 125,000,000u 固定 incomplete 结算；token-known 6 臂 input 730,302 / output 121,189 / cache_read 12,982,656 / cache_creation 0。
- R1 只读分轮，未并入 R2；未改 R1 与旧池。B4 收口仍待独立审阅/lead 采纳。

## 未验证 / 仍待独立审阅

- **C5 未完全满足**：T2-F run-evidence 独立 verify exit1/ok=false；T4-F 未运行无 pack/grader/receipt。未重试、未改原件。
- 全部 7 个已执行臂都在触帽/全局停结束；不能推断无帽下能否完成；T4-F 未开始；未补跑/未自动 R3。
- T2-F tokens/本地估计 unknown（502，一次 incomplete 固定 125m）；重复读/total read/distinct paths、人工时间、served-model 均 unknown；费用是本地估计非官方账单。
- **全量 check 独占性**：本 ops 的 check exit0（2410/2410），但 lead 确认与 E3 auditor full check 重叠（调度失误）；lead 指示不重跑，auditor 独占补跑；本 ops 不证明独占条件下的结果。
- B4/C3/C5/C6/E1/E3/E4 等不是本轮可自判完成项；B4 收口/正式 gate/独立审阅/lead 采纳未做；未 push/gate/merge。

## Deviations / 事件

- 相对预登记的偏差：无手动更改 caps/输入/模型/臂定义。运行期自然事件按规则记录：T2-F 第 32 次 HTTP 502/缺 usage → 固定 125,000,000u 结算；由此 spent 越过 595m 门槛，T4-V 第 49 次尝试 `INSUFFICIENT_REMAINING` 触发 global_cap_exhausted，T4-F not_run_global_stop；独立 verify 的 T2-F 失败原样保留。
- 调度事件：E3 auditor 与本次 npm run check 重叠（lead 通知，调度失误）；本 ops 收到通知后未重跑 full check，也未动 auditor 文件；待 auditor 独占补跑结果由 lead/审阅核对。
- 首调前无 deviation；预登记/lock/frozen/题包/grader 均未改（只读）。
