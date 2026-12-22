# C1 预登记先于真实调用并可验证地冻结

## 结论

在首次真实上游请求前，setup 已在 ops 不可写路径冻结预登记、lock、题包/书、grader 哈希、8 个固定 clone 与 8 份实际 prompt 的字节/哈希；ops 只写了 `activation.json`，引用 lock 的实际 SHA-256 并记录首个请求前新 ledger 不存在（admitted=0）。全程未修改预登记/题面/基线/prompt/runtime/判据/grader/预算值。

## 冻结事实（activation 时从磁盘重算）

| 项 | 路径 | bytes | SHA-256 |
|---|---|---|---|
| setup lock | docs/engineering/plans/PF-TOKEN-02-EVAL-01/PF-TOKEN-02-EVAL-01.lock.json | 40759 | 99a1db5b49c1ea526779570b9210bdd221a1114582f2378da5a48714d39bfdb8 |
| 预登记 | docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md | 21088 | 3fe5728d12e2aa42de623e930f4f0720bf587801f2458532f763ba30d6f180a0 |
| frozen config | docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/config.json | 11342 | dc4e6cd61310ed16e9d4ae6fd52902088c88c0d1d863d4fc1585d5426ea2214b |
| prepared manifest | docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/prepared-manifest.json | 17422 | 3651bef508ea8460040403d927fb6b03d221c738eb52268c41c694f58996288b |
| 隐藏 grader（只记哈希，未入 prompt/clone/env） | docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs | 7210 | 754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f |

- lock `state=SETUP_FROZEN_PREPARED_PENDING_ACTIVATION`，`approvalRef=LEAD-P3-BUDGET-2026-12-23`，`evalSourceBase=b2a25d567ec485b719eb5f4426d7b8f4795c12d2`，`setupBaseCommit=15b433e6a6adf7a9744f63a4a482bfcc6c1718e0`；施工工作树 HEAD 为 `2c717a0d0781cfa841da0c39ed29c2086a1dedd1`（setup 冻结提交，lock/prompts/runtimes 均在此提交内）。
- lock 与 frozen/**、预登记、题包/书、grader 均在 ops allowed_paths 之外，且列于 forbidden_paths；本次三项只读文件哈希重算与 lock/prepared manifest 完全一致。
- 模型固定为 `dsh-deepseek / deepseek-v4-flash`（task 描述别名 deepseek-v4-flash，`models-eval.json` 仅保留该候选、无 fallback，SHA-256 `2d29e3858a2c5dd0afe5c3ac13259643417f9744a2722cd2d29474c6c251fe00`）；executor 命令 `/usr/local/bin/node .../frozen/executor/run-dsh.mjs`，超时 1,800,000 ms，两臂同一命令/环境键。

## activation（首个真实请求之前）

- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/activation.json` 创建于 `2026-12-22T20:56:57Z`（`2026-12-23T04:56:57+08:00`），是本次唯一在前调用写入的 ops 文件。
- activation 引用 lock 实际 SHA-256 `99a1db5b49c1ea526779570b9210bdd221a1114582f2378da5a48714d39bfdb8` 与 approvalRef `LEAD-P3-BUDGET-2026-12-23`；写明该时刻新独立 ledger `/private/tmp/pf-token-02-eval-01/ledger.jsonl` 不存在：`admittedBeforeFirstRequest=0`、`settledBeforeFirstRequest=0`、`existsAtActivation=false`。
- 首个真实请求由冻结 harness `node src/tools/eval-matrix.ts run --config=<frozen config> --manifest=<prepared manifest> --json` 发起；仅在 activation 写入后启动。harness 在首请求前重验全部 frozen file / clone / runtime / prompt / model-tool hash，任何漂移 exit 2 不 begin 不 spawn。
- 启动后 ledger 出现 `init`（seq 1，approvalRef 与 caps）与首个 `reserve`（`T1-F--1`，80,000,000u），证实此前无 admit。

## 冻结 prompt 与实际哈希（由 prepared manifest 与磁盘逐项对照）

| 臂 | bytes | SHA-256 | roleGuidance |
|---|---|---|---|
| T1-F | 14482 | db9d6b292bf1a281fe88e158123ddd9ccd41d07bb8231742646cf60c384a7e1d | 否 |
| T1-V | 12737 | cd540de1aa31fa5c28e70770b84b14e1342e12d802052f9183716bc64431d898 | 是 |
| T2-F | 15428 | 8f074a68aca84b24f70d277a5557c0588951212bb7dc471c429cebd15cc85d89 | 否 |
| T2-V | 13215 | a2241fd28be9fbd4c605eda8117baba9541735f1693ec130be3d22c122d24bb9 | 是 |
| T3-F | 14644 | d4fdcf6d8b888ad4c53f7042a968750088ee984c4bf5d59f0c9dba78b8b36691 | 否 |
| T3-V | 12812 | fdf87ab44aa1729a8c95ceca4229ffb4a577ac0f79e437b273093fe95b03eda3 | 是 |
| T4-F | 15358 | cd4a8cd757a0e2d1cafea2285d3056fec5a12988d42221f80683ec767b35ad05 | 否 |
| T4-V | 13192 | 3f8f0b8f4b1a31434806477440d8942ea137987ad1617308896b9c857fa38bb0 | 是 |

## 答案/判分器隔离

- lock `cloneMustNotContain` 固定为 `docs/engineering/plans/PF-TOKEN-02-EVAL-01`（含 graders）、`frozen`、`PF-TOKEN-02-EVAL-01.task.json` 与任务书、旧 `.frozen`、本任务 evidence、`src/core/eval-harness.ts`；harness 在 prepare 与 run 前逐 clone 检查不得存在。
- grader 仅在控制目录供调用后独立判分，未复制进任何 clone/prompt/env；本评估期间未将其内容用于影响模型（ops 仅记录哈希）。

## Deviations

无。
