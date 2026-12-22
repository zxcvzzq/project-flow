# C6 范围、交付与验收前自检

## 一句话结果

8 次真实调用全部执行且按预登记记 `budget_truncated`；原始证据、独立 verify、冻结隐藏 grader、回执与派生指标已写入允许路径；`task validate`、`npm run typecheck`、`npm run docs:check`、`npm run check` 全部 exit 0；交付回执经 receipt-helper (0 findings) 与 check-return (exit 0, errors 0, warnings 0) 自检；本地提交（未 push / 未 gate / 未合并）。

## 预检（对应任务书 Pre-work self-check）

- 范围与权限：只写 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md`；不写源码/测试/配置/预登记/题包/grader/lock/frozen；不 push/gate/merge。
- 事务与副作用：新 ledger 由冻结 harness 创建并串行 reserve/settle；原 `/private/tmp/pf-c6b4-*` 与冻结输入只读；真实调用每臂恰好 1 次、无重试/补跑/换模型。
- 幂等与并发：8 臂严格按冻结 runOrder 串行；全量 `npm run check` 在独占后台作业中运行（之前被 120s 工具超时中断的一次不作为结果）；无重复 check 进程并发。
- 拒绝路径：per-request/臂请求上限触发均为本地拒绝、未转发、不计费，arm 状态 `budget_truncated`，后续臂继续；总帽未触，无全局停止。
- 红线：未改预登记/题包/书/grader/模型/工具/caps；未读或改答案来影响模型（grader 只在调用后由 host 运行）；未把 unknown 当 0；未声称官方账单/served-model/B4 验收。

## 范围检查

- 交付基线（check-return `--base`）：`2c717a0d0781cfa841da0c39ed29c2086a1dedd1`（PF_SETUP_OID / 分支起点）；实际变更仅位于 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md`（见 receipt `## 变更文件`）。
- 未修改任何源码、测试、配置、预登记、题包、任务书、grader、lock、frozen 或既有任务/回执/证据/评审/账本。8 个评估 clone 的改动只发生在 `/private/tmp/pf-token-02-eval-01/clones/**`，不属于本仓库交付。
- 不 push、不 gate、不合并 main。

## 验收命令与退出码（实际运行）

| 命令 | exit | 关键输出 |
|---|---:|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json --json` | 0 | `ok:true`、`errors:[]`、`warnings:[]`，id=PF-TOKEN-02-EVAL-01，role=ops |
| `npm run typecheck` | 0 | `tsc --noEmit` 无错误 |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| `npm run check` | 0 | `tests 2355 / pass 2355 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 289982.693542` |
| `node src/tools/receipt-helper.ts check --task=…EVAL-01.task.json --receipt=…交付-PF-TOKEN-02-EVAL-01.md --json` | 0 | `ok:true`、`findings:[]` |
| `node src/cli.ts check-return --task=…EVAL-01.task.json --receipt=…交付-PF-TOKEN-02-EVAL-01.md --repo . --base=2c717a0… --json` | 0 | `ok:true`、`summary.errors:0`、`summary.warnings:0`、findings `[]` |
| `node src/tools/run-evidence.ts verify --pack=<...> --json` ×8 | 0（全部） | `verification.status=verified`，manifestSha256 与 results.json 一致 |

## 评估结果摘要（与 C3/C5 一致）

- 8 臂：全部 `budget_truncated`（无 global stop）；grader 4/8 通过（T1-F、T2-V、T3-F、T4-V）；8/8 无越界；仅 T3-F 有回执，receipt-helper exit 0 / 0 findings，check-return exit 0 / errors 0 / warnings 1（CR-12），未达 warnings=0；独立 verify 8/8 `verified`。
- 真实调用实际 committed（本地保守估计，非账单）：217,976,136u（总帽 360,444,000u，余 142,467,864u）；206 转发请求 + 8 本地拒绝；input 363,798 / output 55,112 / cache_read 7,117,056 / cache_creation 0 tokens。
- 缺失/未知：重复读 unknown（8/8）、人工时间 unknown、served-model unknown；7/8 无回执。

## Deviations

无。所有单臂触帽完全按预登记 §5/§6 的停止语义记录；未改变任何预登记输入、caps、模型、工具或臂定义。

## 未验证 / 仍待独立审阅

- 7 臂缺回执（未达到有效回执）；T3-F 回执 check-return 有 1 个 CR-12 warning（非严格 warnings=0）。
- 全部 8 臂被单臂预算上限截断，不能说明任务在无帽条件下能否完成；不得外推完整 B4 或其它任务项。
- 重复读/总 read/distinct paths、人工时间、served-model 未取得实际来源，均为 unknown。
- 本地费用估计不是官方账单；本轮无官方 usage 账单对账，也无 served-model 证明。
- B4 收口仍待独立审计、lead 采纳与正式 gate；本 ops 交付不自行判定 B4 通过。
