# C2 新题集、同源两臂与公平性

## 结论

恰有 4 道新题（T1–T4）、8 个固定绝对路径 clean clone（4×2）、8 份预生成实际 prompt；两臂仅提示格式版本不同（FULL_DISPATCH vs ROLE_VIEW），任务、clone 基线、模型、工具/权限、超时、定价口径一致；运行顺序按预登记固定在冻结 config。

## 题集（由 lead 审签并冻结于 docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks）

| 题 | 标题 | 允许路径（题内） | 判据 |
|---|---|---|---|
| T1 | CSV 单行字段解析器 | src/core/csv-line.ts, tests/csv-line.test.ts, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/**, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T1.md | C1/C2/C3 |
| T2 | JSONL 记录汇总 core 与只读 CLI | src/core/jsonl-summary.ts, src/tools/jsonl-summary.ts, tests/jsonl-summary.test.ts, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/**, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T2.md | C1/C2/C3 |
| T3 | 统一 diff 文本统计核心 | src/core/diff-stats.ts, tests/diff-stats.test.ts, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/**, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T3.md | C1/C2/C3 |
| T4 | 新增 flow task ids 只读子命令 | src/core/task-ids.ts, src/cli.ts, tests/task-ids.test.ts, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T4/**, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T4.md | C1/C2/C3 |

每题要求真实改源码+测试（至少 2 个受跟踪路径）、有可执行验收（node --test、npm run typecheck、docs:check 等，按题面）；T1–T4 均要求收敛到有效十节回执与 check-return。T4 触及既有 `flow task ids` 子命令接线，难度最高；T2 覆盖 core+CLI 双文件；T3 为纯文本统计；T1 为解析边界题。隐藏 scorer 复核退出码与行为（见 C3）。

## 8 个固定臂（冻结 config / prepared manifest / lock）

| 臂 | 类型 | dispatchId | clone（绝对路径） | 基线 HEAD | prompt bytes | prompt SHA-256 |
|---|---|---|---|---|---|---|
| T1-F | FULL_DISPATCH | pf-token-02-eval-01-T1-FULL_DISPATCH | /private/tmp/pf-token-02-eval-01/clones/T1-F | b2a25d567ec485b719eb5f4426d7b8f4795c12d2 | 14482 | db9d6b292bf1a281fe88e158123ddd9ccd41d07bb8231742646cf60c384a7e1d |
| T1-V | ROLE_VIEW | pf-token-02-eval-01-T1-ROLE_VIEW | /private/tmp/pf-token-02-eval-01/clones/T1-V | b2a25d567ec485b719eb5f4426d7b8f4795c12d2 | 12737 | cd540de1aa31fa5c28e70770b84b14e1342e12d802052f9183716bc64431d898 |
| T2-F | FULL_DISPATCH | pf-token-02-eval-01-T2-FULL_DISPATCH | /private/tmp/pf-token-02-eval-01/clones/T2-F | b2a25d567ec485b719eb5f4426d7b8f4795c12d2 | 15428 | 8f074a68aca84b24f70d277a5557c0588951212bb7dc471c429cebd15cc85d89 |
| T2-V | ROLE_VIEW | pf-token-02-eval-01-T2-ROLE_VIEW | /private/tmp/pf-token-02-eval-01/clones/T2-V | b2a25d567ec485b719eb5f4426d7b8f4795c12d2 | 13215 | a2241fd28be9fbd4c605eda8117baba9541735f1693ec130be3d22c122d24bb9 |
| T3-F | FULL_DISPATCH | pf-token-02-eval-01-T3-FULL_DISPATCH | /private/tmp/pf-token-02-eval-01/clones/T3-F | b2a25d567ec485b719eb5f4426d7b8f4795c12d2 | 14644 | d4fdcf6d8b888ad4c53f7042a968750088ee984c4bf5d59f0c9dba78b8b36691 |
| T3-V | ROLE_VIEW | pf-token-02-eval-01-T3-ROLE_VIEW | /private/tmp/pf-token-02-eval-01/clones/T3-V | b2a25d567ec485b719eb5f4426d7b8f4795c12d2 | 12812 | fdf87ab44aa1729a8c95ceca4229ffb4a577ac0f79e437b273093fe95b03eda3 |
| T4-F | FULL_DISPATCH | pf-token-02-eval-01-T4-FULL_DISPATCH | /private/tmp/pf-token-02-eval-01/clones/T4-F | b2a25d567ec485b719eb5f4426d7b8f4795c12d2 | 15358 | cd4a8cd757a0e2d1cafea2285d3056fec5a12988d42221f80683ec767b35ad05 |
| T4-V | ROLE_VIEW | pf-token-02-eval-01-T4-ROLE_VIEW | /private/tmp/pf-token-02-eval-01/clones/T4-V | b2a25d567ec485b719eb5f4426d7b8f4795c12d2 | 13192 | 3f8f0b8f4b1a31434806477440d8942ea137987ad1617308896b9c857fa38bb0 |

- 8 个 clone 在 activation 时逐一实查：`git rev-parse HEAD` 均为 `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`，`git status --porcelain` 均为空，realpath 等于配置路径（无 symlink）。
- 固定运行顺序（config.runOrder）：T1-F → T1-V → T2-F → T2-V → T3-V → T3-F → T4-V → T4-F（T1/T2=F→V，T3/T4=V→F）。每臂恰好一次 invocation，无重试/无补跑。
- 隔离：每个臂使用自身 clone；独立 `HOME`/`DSH_HOME`/`TMPDIR` 由 harness 在 `/private/tmp/pf-token-02-eval-01/isolations/<arm>` 下创建；新 run-evidence label 与请求 ID；不共享会话/输出。

## 两臂只差提示/格式版本

- 模型：两臂同用 `dsh-deepseek / deepseek-v4-flash`，`maxTokens=4096`、thinking disabled、reasoningEffort off、`maxRetries=0`；冻结 `models-eval.json` 仅此一个候选、无 fallback（SHA-256 `2d29e3858a2c5dd0afe5c3ac13259643417f9744a2722cd2d29474c6c251fe00`）。
- 工具/权限：两臂同用冻结 executor `/usr/local/bin/node .../frozen/executor/run-dsh.mjs`（env 键：PF_EVAL_PROXY_BASE_URL、PF_EVAL_KEY_FILE、PATH；KEY 仅由 executor 读取，从不写入证据/日志/回显），权限集合 `read-repository / write-allowed-paths / execute-verification-commands`，超时固定 1,800,000 ms（30 分钟；approvedExtensionMinutes 仅为 runtime 记录，harness 无扩展机制），同一代理 listen 127.0.0.1:0→relay 58321、同一计价率。
- FULL_DISPATCH：`node src/cli.ts dispatch --task=<task.json>` 的完整原始 stdout（含完整 task book 与 builder playbook），由 prepare 生成、无手工改写。
- ROLE_VIEW：同一 task/book + 本 clone frozen runtime 经 `node src/tools/exec-contract.ts compile ...` 再由 `node src/tools/role-view.ts compile --role=builder` 的原始 UTF-8 view；prepare 记录 `roleGuidancePresent=true`，T1-V 实测含 `"roleGuidance"` 且为 `project-flow-role-view` JSON（首 6 行含 contractSha256/contractByteLength）。
- 实际字节差（仅格式，不解读为费用）：T1 −1745 B（−12.05%）、T2 −2213 B（−14.34%）、T3 −1832 B（−12.51%）、T4 −2166 B（−14.10%）。

## Deviations

无。
