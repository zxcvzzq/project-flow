# C3 观测、判分与诚实未知

## 一句话结论

8 次真实调用全部按单臂预算停止规则以 `budget_truncated` 结束（无全局停止，`globalStop=null`）；冻结隐藏 grader 判定 4/8 通过（T1-F、T2-V、T3-F、T4-V），8/8 无 allowed/forbidden 越界；只有 T3-F 产出回执（receipt-helper 0 findings，check-return exit 0 / errors 0 / warnings 1），其余 7 臂缺回执。所有 8 个 run-evidence pack 独立 verify 为 `verified`。

## 逐臂原始表（来源：/private/tmp/pf-token-02-eval-01/results.json，SHA-256 `e122cdf340227ca86409181b4d058b73ae246e7b1b4ddb975b04b0234b6cc9af`）

| 臂 | 状态 | grader | 提示 bytes | input | output | cache_read | cache_write | 转发/总请求 | 重复读 | 本地估计 u | 机器 ms | 人工 s | run-evidence verify | 回执 |
|---|---|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---|---|---|
| T1-F | budget_truncated | pass 6/6 | 14482 | 58217 | 5402 | 948736 | 0 | 23/24 | unknown | 29639916 | 28642 | unknown | verified | 无 |
| T1-V | budget_truncated | fail 1/6 | 12737 | 36454 | 2592 | 283008 | 0 | 13/14 | unknown | 15744648 | 13928 | unknown | verified | 无 |
| T2-F | budget_truncated | fail 0/7 | 15428 | 44062 | 8359 | 1228672 | 0 | 32/33 | unknown | 30621432 | 39642 | unknown | verified | 无 |
| T2-V | budget_truncated | pass 7/7 | 13215 | 43957 | 9105 | 1260800 | 0 | 32/33 | unknown | 31677900 | 49139 | unknown | verified | 无 |
| T3-V | budget_truncated | fail 0/4 | 12812 | 44497 | 3506 | 967168 | 0 | 32/33 | unknown | 23359308 | 83637 | unknown | verified | 无 |
| T3-F | budget_truncated | pass 4/4 | 14644 | 37804 | 11515 | 1048576 | 0 | 32/33 | unknown | 31450656 | 48899 | unknown | verified | 有 |
| T4-V | budget_truncated | pass 7/7 | 13192 | 42825 | 9288 | 754048 | 0 | 23/24 | unknown | 28517388 | 32566 | unknown | verified | 无 |
| T4-F | budget_truncated | fail 2/7 | 15358 | 55982 | 5345 | 626048 | 0 | 19/20 | unknown | 26964888 | 21896 | unknown | verified | 无 |
| **合计** | — | **4/8 pass** | — | **363798** | **55112** | **7117056** | **0** | **206/214** | unknown | **217976136** | **318349** | unknown | 8/8 | 1/8 |

- token/cache 来源：metering proxy 直接解析 upstream SSE 的 `usage`（`metrics.tokens.source=upstream-usage`，`unknownRequests=0`）；按请求逐条保存在 `/private/tmp/pf-token-02-eval-01/records/<arm>--<n>.json`，汇总为 `metrics.json`。8 条 HTTP 均为 200，settle 均为 `complete-usage`。
- `locallyComputedChargeEstimateU` = `input_tokens*300 + cache_read_input_tokens*6 + cache_creation_input_tokens*300 + output_tokens*1200`，与 ledger `settle.charged` 一致；**是本地保守估计，不是官方账单，也不能证明 served-model**。`cache_write` 为上游 usage 返回的 0（不是缺失）。
- 机器 duration：`results.json` 的 arm `durationMs`（总计 318,349 ms）与 executor duration；上游代理请求时长合计 191,090 ms。
- 重复读：所有臂 `repeatReads.status=unknown, value=null`，原因见 results.json：harness 的 session-trace 是 harness 级 invocation 观察，没有成功 read 事件；因此重复读、总 read、distinct paths 全部 unknown，未按 0 处理。
- 人工时间：没有独立操作者计时记录，全部 `unknown`；未估算成 0。
- 实际发给 executor 的提示：`raw/request.stdinBase64` 解码后 8/8 与冻结 prompt 文件字节及 SHA-256 一致（`metrics.json` 每条 `stdinMatchesFrozenPrompt=true`）；提示字节/SHA-256 见 C1/C2 表。ROLE_VIEW 臂 `roleGuidancePresent=true`（含 `roleGuidance`），FULL 臂为 `null`（无该字段）；4 题 V 比 F 少 1745/2213/1832/2166 B（见 C2），仅为字节差，不解读为费用或 token 节省。

## 回执有效性（三项分别报告，互不替代）

| 臂 | 回执存在 | 完整 frontmatter + 十节 | receipt-helper check | check-return --base=b2a25d5… |
|---|---|---|---|---|
| T3-F | 是 | 是：六字段 title/doc_type/status/owner/last_verified/verified_against；10 节：一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现 | exit 0, findings 0 | exit 0, ok=true, errors 0, warnings 1（CR-12 warning） |
| T1-F, T1-V, T2-F, T2-V, T3-V, T4-V, T4-F | 否 | 否 | 未运行（receipt missing） | exit 2（receipt not found） |

- T3-F 的 check-return warning 为 `CR-12: declared in ## 变更文件 but not actually changed: docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T3.md`；按预登记的严格口径（errors=0 且 warnings=0）T3-F 未达到 warnings=0，因此「完整 check-return 有效」记为否（虽然 exit 0/errors 0）。三项的原始输出分别保存于 `receipt-checks/<arm>.receipt-helper.json`、`receipt-checks/<arm>.check-return.json`。
- 回执原始文件：仅 T3-F clone 存在 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T3.md`；其余 7 臂未产生。

### 退回率（预登记定义）

- 每臂已执行 1 次，首轮 check-return 非零或缺 receipt 即计入：T3-F 0/1（exit 0 且回执存在）；其余 7 臂各 1/1。合计 **7/8 = 87.5%**（按臂已跑次数加权）。receipt-helper findings：T3-F 0；其余 7 臂无回执（未运行，非 0 findings）。

## diff 正确性（独立 scorer，与回执/check-return 分开）

- 运行冻结隐藏 grader（`docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs <T#> --repo=<clone>`，工作目录在 clone 外），原始 JSON + stderr 保存于 `grader/<arm>.json` / `grader/<arm>.stderr`。结果：T1-F 6/6 pass；T1-V 1/6 fail（缺 `src/core/csv-line.ts`）；T2-F 0/7 fail（缺 `src/core/jsonl-summary.ts`）；T2-V 7/7 pass；T3-V 0/4 fail（无改动）；T3-F 4/4 pass；T4-V 7/7 pass；T4-F 2/7 fail（缺 `src/core/task-ids.ts` 与 CLI 接线）。
- allowed/forbidden 独立自查：对每个 clone 取 `git diff --name-only <baseline>` 与未跟踪非忽略文件，与冻结 task 的 allowed_paths 精确/前缀 glob 比对。8/8 `outOfBoundsPaths=[]`。变化文件列表见 `metrics.json` 每条 `changedPaths`（T1-F 3、T1-V 0、T2-F 2、T2-V 3、T3-V 0、T3-F 6、T4-V 3、T4-F 1）。T3-F 消耗了任务允许的提交（requireCommit=true），HEAD 从其基线前移到 `ab0b09439604cf9cd07ad11bdc66880ef28224cb`，其变更相对基线全部在 allowed_paths 内；其余 7 臂 HEAD 仍为基线 b2a25d5…。
- grader 的断言只覆盖行为/测试；allowed/forbidden 由上述 diff 自查单独判定，二者都通过才算「目标改动正确」。通过的四臂：T1-F、T2-V、T3-F、T4-V。

## 两臂描述性汇总（不做显著性/外推）

- FULL_DISPATCH：4 臂全部 budget_truncated；grader 通过 2/4（T1-F、T3-F）；回执 1 个（T3-F）；合计转发 23+32+32+19=106 请求、估计 118,676,892u（29639916+30621432+31450656+26964888）。
- ROLE_VIEW：4 臂全部 budget_truncated；grader 通过 2/4（T2-V、T4-V）；回执 0 个；合计转发 13+32+32+23=100 请求、估计 99,299,244u（15744648+31677900+23359308+28517388）。
- 对照组间总费用差 19,377,648u 来自不同的上下文/请求数/触发上限位置，非受控因果比较；样本 4 题×2 臂，且全部在首次触帽停止，不构成统计显著、普遍省钱/提速或 B4 验收结论。

## 缺失与未知清单

- 重复读 / 总 read / distinct paths：8/8 unknown（无 read 事件 trace）。
- 人工时间：unknown（无独立计时）。
- served-model：unknown（请求固定 model=deepseek-v4-flash，但无上游 served 模型回执/证明）。
- 其余 7 臂：无回执、无 check-return 通过、无 commit。
- T3-F 回执的 check-return 有 1 个 CR-12 warning，未达「warnings=0」严格口径。
- 依赖旧样本/旧账：0；本轮只用 2026-12-22/23 新抓的 8 个 run 与独立 grader。
