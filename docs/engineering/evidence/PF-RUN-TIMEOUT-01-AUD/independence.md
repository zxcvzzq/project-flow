# C6 独立性与只读核验 — PF-RUN-TIMEOUT-01-AUD

- 执行时间：2026-12-06 22:20–22:47（Asia/Shanghai）
- 审计对象：`157a7a314c6f19f3e4bb601384b4de28de7ece52`（交付基线）
- 审计 setup 提交（派发时 HEAD）：`cd9af4c9c3e83d111695934c0274d453103ebbc2`（含本包/本书；工作区 clean）

## 1. 只读事实

- 本次审计未修改任何产品代码、测试、`docs/DESIGN.md`、任务包/任务书（builder 与本包）、计划、台账、builder 回执/证据/GEN 既有文件、`gate.json`、`package.json`、`models*.json`、`.flow.json`、`docs/kit/**`。
- 未运行 `flow gate`、`auto run`、`flow push`、`git push`；未接触真实远端、供应商账号或 KIE 环境。
- 写入仅限本包 allowed_paths：`docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/**` 与 `docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md`。C2 的检出/夹具全部在仓库之外 `mktemp -d`，用后 `git worktree remove --force` + `git worktree prune`，主工作区 `git status --porcelain -uall` 保持 0 行。
- `node_modules` 仅以只读 symlink 供仓外 worktree 使用，未在 KIE/依赖目录写入，未 `npm install`。
- 派单台账 `node src/cli.ts runs --task=PF-RUN-TIMEOUT-01-AUD --role=auditor --json` 返回 `total:0`（本审计不是 `flow run` 启动，未写 `agent-runs.jsonl`；按仓库约定，subagent 的席位信息写入回执，不伪造台账行）。

## 2. 席位与模型关系（交 lead 裁定）

| 席位 | 模型/工具 | 事实来源 |
|---|---|---|
| 起草席 | qwen3.8-flash（Claude Code CLI，`cc-qwen38-flash`；替代 Astra，豁免待负责人追认） | 任务包 `drafter`、任务书 §1 |
| 实现席 | CodeBuddy GLM 5.3（`owner: builder-codebuddy-glm53`） | builder 任务包/回执 |
| 审计执行席（本会话） | DSH root agent（会话名 `lead`；harness 声明模型 `deepseek-flash`），以 `executor: external-executor` 接单 | 本会话 dispatch/system 信息 |
| 审计复核席 | `lead`（任务包 `reviewer`） | 任务包 `reviewer` |

关系与限制：

- 起草席、实现席、审计执行席是三个不同模型/工具，**审计执行席未参与起草或实现**，不属于“复核自身产出”。
- **但本会话名与 `reviewer: lead` 同名**：如果 `lead` 复核由本会话产出的审计结论，存在“执行席与复核席同一会话”的外观。此事不能由本会话自行宣告独立，必须由负责人/另一复核人裁定；已写入回执 `## 需要人工复核`。
- 本会话不是任务书首选 `dsh-audit`、也不是 fallback `grok-47-audit-exec`；派单记录见本文件 §1（无 `flow run` 台账行），模型身份以 harness 声明为准，未自行编造。

## 3. 只读是流程性约束，不是 OS 级强制

- 当前 DSH 沙箱为 **workspace-write**，不是内核级只读；审计席的“只读”由角色边界 + 事后 `git diff` 核验实现。
- 因此独立性判断必须看事后范围证据（§4），不能只看“角色声明”。

## 4. 审计提交范围（提交后核验）

`git -c core.quotePath=false diff --name-only 157a7a314c6f19f3e4bb601384b4de28de7ece52..HEAD`（审计提交，9 条）：

```
docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/code-review.md
docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/delivery-isolation.md
docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/independence.md
docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/quality.md
docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/regression.md
docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/scope-chain.md
docs/engineering/tasks/PF-RUN-TIMEOUT-01-AUD.task.json
docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md
docs/engineering/tasks/任务书-PF-RUN-TIMEOUT-01-AUD.md
```

用本包 `allowed_paths`/`forbidden_paths` 逐项判定：

```
OK  …/evidence/PF-RUN-TIMEOUT-01-AUD/code-review.md          allowed#2 forbidden#-1
OK  …/evidence/PF-RUN-TIMEOUT-01-AUD/delivery-isolation.md   allowed#2 forbidden#-1
OK  …/evidence/PF-RUN-TIMEOUT-01-AUD/independence.md         allowed#2 forbidden#-1
OK  …/evidence/PF-RUN-TIMEOUT-01-AUD/quality.md              allowed#2 forbidden#-1
OK  …/evidence/PF-RUN-TIMEOUT-01-AUD/regression.md           allowed#2 forbidden#-1
OK  …/evidence/PF-RUN-TIMEOUT-01-AUD/scope-chain.md          allowed#2 forbidden#-1
OK  …/tasks/PF-RUN-TIMEOUT-01-AUD.task.json                  allowed#0 forbidden#-1
OK  …/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md                     allowed#3 forbidden#-1
OK  …/tasks/任务书-PF-RUN-TIMEOUT-01-AUD.md                    allowed#1 forbidden#-1
total=9 violations=0
```

- 6 个证据 + 审计回执是审计席本次新增；`PF-RUN-TIMEOUT-01-AUD.task.json` 与 `任务书-PF-RUN-TIMEOUT-01-AUD.md` 是 lead 在交付基线 `157a7a3` 之后签发的 setup，不是产品改动，也不是审计席改动。
- 无 `src/**`、`tests/**`、`docs/DESIGN.md`、builder 回执/证据/GEN、计划、台账等禁区路径。
- 提交后在工作区 clean 的审计提交上复跑 `check-return --base=157a7a3 --json`：**exit 0，errors=0，warnings=1**（唯一 warning 为回执声明自身被 CR-12 排除，属预期）。

## 5. builder 自测的引用边界

- builder 的 6 个证据文件、`npm run check` 输出、red/green 输出仅作**比对对象**；C2/C4 的结论均来自审计席本人本次运行（见 `regression.md`、`quality.md`）。
- 未把 builder 的 exit 0、外层包装 exit 0 或记忆当作独立证据。

## 结论

C6 **满足（附人工复核项）**：未触碰禁区；写入仅 allowed_paths；审计提交范围可由 `git diff` 事后证明；席位/模型关系如实记录，`lead` 同名复核问题交负责人裁定。
