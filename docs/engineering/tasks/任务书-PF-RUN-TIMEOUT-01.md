---
title: PF-RUN-TIMEOUT-01 执行器超时后返回 0 时按超时记账
doc_type: task
status: PREPARED
author: Astra
owner: builder-codebuddy-glm53
reviewer: lead
risk: L2
plan_version: 1
verified_against: e1b8011
---

# PF-RUN-TIMEOUT-01 执行器超时后返回 0 时按超时记账

## 起草、审签与派单

任务包与本书均由 Astra 起草，由 lead 复核并签发。当前为待签草案。lead 核对 C1–C5、写集、依赖及候选后，将两份文件一并提交为 setup，以该提交的完整 SHA 记录签发。代码起草基线为 `e1b8011`；2026-12-06 的单批次例外及 `codebuddy-glm53` 配置已包含在该基线中。

本包为 L2，施工席为 builder，复核席为 lead。预算 25 分钟，最多延长 5 分钟；CodeBuddy 单次执行硬上限 30 分钟。计划 57 §2.3 的负责人例外只授权本包首选 `codebuddy-glm53`。CodeBuddy 单次执行上限仍为 **30 分钟（1,800,000 ms）**。若超时无回执，由 lead 保留已有工作、核对差异，并在原工作树用 `dsh-deepseek` 重派续做。`failure='other'` 结束当前运行；这次重派由 lead 发起。builder 不得编辑模型配置、延长执行器时限或调整候选顺序。

在干净的签发 setup 上，builder 开工前执行以下命令，在同一 shell 保留 `PF_TIMEOUT_BASE` 并把输出的 SHA 记入回执。它对应 `delivery.base="HEAD"` 在派单时解析出的提交。续做时沿用 lead 记录的原 setup SHA。

~~~sh
export PF_TIMEOUT_BASE="$(git rev-parse HEAD)"
git rev-parse HEAD
git status --short --untracked-files=all
~~~

## 故障与验收判据

两次历史尝试均返回 `exitCode=0`、`delivered=false`，报告给出了 `Receipt is missing or empty.`。保留下列运行作为故障背景，修复效果由本地回归测试验证。

| 任务 | runId | durationMs |
|---|---|---:|
| PF-EXP-01 | `2d1bc4dc-3a97-400e-9c97-83cfdd635ed8` | 1,800,048 |
| PF-LINK-01 | `690eaa58-20eb-47fc-ad05-9c7ab9a52e6b` | 1,800,616 |

1. **C1 · 先判超时。** 从 `spawnSync` 返回到第一次按退出码分流之间完成分类。`spawnError?.code === 'ETIMEDOUT'` 和 `durationMs >= rendered.timeoutMs` 任一成立即命中，包括 `status=0`、`signal=null` 的情况。已有 `SIGTERM` 近上限容差可保留，容差只用于该信号。保留 runner 取得的退出码；设置 `failure='other'` 和 `signal="executor timed out after <timeout>ms"`，其中毫秒数取本次 `rendered.timeoutMs`。超时优先于 stdout/stderr 中的配额或认证文字。
2. **C2 · 跳过两条交付路径。** 超时后既不进入退出 0 的回执捕获、读取、提交核验、check-return 或交付判定，也不落入 `else if (newContract)` 的产物封存。即使子进程已经写出有效回执，也保持 `ok=false`、`delivered=false`，且不设置 `deliveryFailure`。保留启动前既有准备和运行后的公共记账。
3. **C3 · 复现收到 SIGTERM 后主动退出 0。** 在 `tests/run.test.ts` 中增加名称含 `PF-RUN-TIMEOUT-01` 的测试。使用隔离的临时项目、文件回执通道与本地假执行器，不生成回执。可直接启动轻量 POSIX shell，让它先安装 `TERM` trap，在 trap 中写测试标记并 `exit 0`，用 shell 内建循环等信号；设置短执行器上限，并用独立的夹具期限保证异常情况下也能退出。整个新增用例控制在 2 秒以内。由 runner 的执行器超时发信号，避免父测试按固定 sleep 猜测处理器就绪。断言处理器标记存在、`attempt.exitCode === 0`、`attempt.failure === 'other'`、信号明确给出超时、`result.deliveryFailure === undefined`、`result.delivered === false`，并检查输出中没有 `missing_receipt` 或 `Receipt is missing or empty.`。
4. **C4 · 走原公共路径记账。** 在同一隔离夹具配置可用的第二候选，检查报告只有一次尝试，尝试行与运行台账的退出码、耗时、分类、信号一致，台账只追加一次且保留未交付事实。检查现有 quota 自动回退、auth/other 停止、正常交付、普通非零退出可封存产物的测试。保持 `FailureKind`、模型选择、交付合同、报告及台账结构。
5. **C5 · 核对文档、范围和全量检查。** 在 `docs/DESIGN.md` 的 run 章节简述判据与记录结果。运行下列所有验证命令，对照 setup 核对已提交差异、未提交差异和未跟踪文件，在回执逐项报告实况。

## 写集

| 允许路径 | 用途 |
|---|---|
| `src/commands/run.ts` | 超时分类和两条交付分支的进入条件 |
| `tests/run.test.ts` | 本地回归和报告、台账断言 |
| `docs/DESIGN.md` | run 超时分类说明 |
| `docs/engineering/evidence/PF-RUN-TIMEOUT-01/**` | 本包实测输出 |
| `docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md` | builder 回执 |
| `docs/engineering/experience/GEN-PF-RUN-TIMEOUT-01.md` | 有通用经验时提交脱敏提案 |

写集外均只读。显式禁写 `models.json`、`models.example.json`、`package.json`、`package-lock.json`、`gate.json`、`src/cli.ts`、`src/core/models.ts`、`docs/engineering/plans/57-PF合同冻结与门禁证据链.md`、`docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/quota.jsonl`、`tests/gate/**` 和 `docs/engineering/tasks/PF-RUN-TIMEOUT-01.task.json`。禁止手改任何台账。测试通过现有 runner 在临时项目中生成记录。

## Document impact

更新 `docs/DESIGN.md`，说明退出 0 也能超时、超时设置 `failure='other'`、尝试照常记账且跳过交付评估。在回执 `## 变更文件` 原样列出 `docs/DESIGN.md`。

## 验证命令与交件顺序

先只加入 C3 回归用例，在原实现上运行下列命令。确认测试确实被选中、trap 已执行且退出码为 0，记录暴露误分类的失败断言。完成实现后重跑同一命令，记录实际用例耗时和通过结果。

~~~sh
node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts
~~~

在交付提交前运行以下命令。`npm run check` 包含 typecheck 与全量测试，`docs:check` 单独运行。保存实际退出码、关键输出和测试计数。

~~~sh
node --test tests/run.test.ts
npm run typecheck
npm run check
npm run docs:check
git diff --check "$PF_TIMEOUT_BASE"
git diff --name-only "$PF_TIMEOUT_BASE"
git status --short --untracked-files=all
~~~

builder 在签发的 `requireCommit=true` 合同下提交实现、测试、设计说明及实测回执。回执按任务包 `output_schema.sections` 写全；在 `## 变更文件` 逐行列出实际仓库相对路径，在 `## 逐条判据结论` 分别给出 C1–C5 的证据位置。未验证项如实登记。`## 自决记录` 每行写一项决定、原因及影响，`## 需要人工复核` 和 `## 需要决定` 无事项时写“无”。

在同一交付分支执行最终检查。逐项核对差异清单与回执，记录实际交付 SHA，由 lead 复核。`check-return` 须对签发 setup 退出 0。

~~~sh
git rev-parse HEAD
git diff --check "$PF_TIMEOUT_BASE" HEAD
git diff --name-only "$PF_TIMEOUT_BASE" HEAD
git status --short --untracked-files=all
node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-TIMEOUT-01.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md --base="$PF_TIMEOUT_BASE"
~~~

## Experience

三源检索已执行 `node src/cli.ts lesson suggest --include-kit --role=builder --path=src/commands/run.ts --tag=超时 --limit=3 --json`，结果为 `entries=[]`。operator ledger: no match; project ledger: no match; generic library: no match。未注入候选。

在回执 `## 经验系统交付检查` 写明采用、未采用及理由、新增情况。若有新发现，在 `## 本次发现` 按触发信号、一句话结论、证据、适用范围、失效条件、复核日期写六行 `- 字段：值`；若无新增，写“无新增”。适用于其他项目的经验另写白名单中的 GEN 文件，重写为脱敏提案。经验收录和最终验收由 lead 负责。
