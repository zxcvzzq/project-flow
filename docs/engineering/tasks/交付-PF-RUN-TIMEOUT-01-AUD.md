---
title: 交付记录 · PF-RUN-TIMEOUT-01-AUD
doc_type: delivery_receipt
status: AUDITED
owner: independent-auditor
last_verified: 2026-12-06
verified_against: 157a7a314c6f19f3e4bb601384b4de28de7ece52
---

# 交付记录：PF-RUN-TIMEOUT-01-AUD 独立审计（执行器超时记账修复）

## lead 校正（2026-12-06）

> 本回执初稿称“非 `flow run` 启动、实际约 30–35 分钟”；lead 对照全局 runner ledger 与命令墙钟后更正为：`flow run` runId `1a4c61ce-3dd1-4d98-8159-2f3bd6f425b6`，选 `dsh-audit`，exit 0，durationMs 511200（约 8.5 分钟）。C1–C6 结论与证据未变，仅校正执行来源与时间。

## Review conclusion

ACCEPTED — 在固定对象（base `6869379`、实现 `51b9270`、交付基线 `157a7a3`）上，C1–C6 均有审计员本人复跑/只读复核的原始证据；未发现 P0/P1/P2 缺陷，未验证项为已披露的跨环境/墙钟边界残留风险，不改变本批结论。

## 一句话结果

超时判定确实先于退出码分流且前两项不读 exitCode/signal，超时尝试完全跳过交付评估、经公共路径恰记一行并保留真实退出码与耗时；仓外 base 重放用同一交付测试实跑红（exit 1、`Receipt is missing or empty.`/`missing_receipt`），delivery 实跑绿（exit 1 之后 exit 0），五条质量门本人复跑全部 exit 0（`npm run check` 1185/1185），builder 范围 11/11 合规、6 个证据与回执一致，审计结论 **ACCEPTED**。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | `src/commands/run.ts:715-719` 三条件在 `:720-732` 退出码分流之前；`:717` 只读 spawn 错误码、`:718` 只读耗时/上限，均不读 exitCode/result.signal；超时分支 `:722` 先于 `classifyFailure`（`:730` 只在 else-if 内），`:727` failure='other'、`:728` signal 含配置毫秒数；封存分支 `:874` 带 `!timedOut`。详见 `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/code-review.md` |
| C2 | 满足 | 仓外 delivery worktree 目标用例 exit 0（1/1，564ms）；base `6869379` run.ts + delivery 测试重放 exit 1，actual `Receipt is missing or empty.`（missing_receipt 形态）；独立探针补齐 failure/signal/deliveryFailure/delivered/报告断言，并覆盖“磁盘已有合法回执”反例（旧逻辑 ok=true）。详见 `…/regression.md` |
| C3 | 满足 | 超时 `failure='other'` 使 `src/commands/run.ts:733` 交付分支与 `:874` 封存分支均不进入；`delivered=false`、`runOk=false`、`deliveryFailure` 未设置；公共 `attempts.push`（`:913`）与 quota/agent-runs 写账（`:915-938`）恰一行，保留 exitCode=0/durationMs=505，`:947` 非 quota 即 break。52/52 run 测试覆盖四类既有行为。详见 `…/delivery-isolation.md` |
| C4 | 满足 | 本人执行 `npm run typecheck` 0、`node --test tests/run.test.ts` 0（52/52）、`node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts` 0（1/1）、`npm run check` 0（1185/1185）、`npm run docs:check` 0、`git diff --check 6869379..157a7a3` 0；主工作区前后 clean。详见 `…/quality.md` |
| C5 | 满足 | `6869379..157a7a3` 11 条路径 11/11 在 builder allowed_paths、0 命中 forbidden；回执 `verified_against=51b9270`；6 个 builder 证据与回执逐项一致；三项未验证如实转录并评估残留风险；builder 回执在 delivery 检出复跑 check-return exit 0/errors=0。详见 `…/scope-chain.md` |
| C6 | 满足（附人工复核） | 未改产品/测试/任务包/计划/builder 文件；写入仅本包 allowed_paths；审计提交范围由 `git diff 157a7a3..审计提交` 事后证明；起草/实现/审计执行席为不同模型，但本会话名与 reviewer `lead` 同名，复核独立性交负责人裁定。详见 `…/independence.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md`（本回执，审计席新增）
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/code-review.md`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/regression.md`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/delivery-isolation.md`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/quality.md`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/scope-chain.md`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/independence.md`
- `docs/engineering/tasks/PF-RUN-TIMEOUT-01-AUD.task.json`（lead 在交付基线之后签发的 setup，不是审计席改动，也不是产品改动）
- `docs/engineering/tasks/任务书-PF-RUN-TIMEOUT-01-AUD.md`（同上；为满足 CR-12 对交付基线到审计提交的全范围声明而列出）

审计席自身只新增回执与 6 个证据文件；未改 src 代码、tests 测试、docs/DESIGN.md、builder 回执/证据/GEN、任务包/任务书、计划、台账。

## 验证证据

### 先红（仓外 base 旧逻辑重放，exit 1）

命令（cwd=`$WORK/base`，detached `6869379` + `git checkout 157a7a3 -- tests/run.test.ts`，run.ts 保持旧版）：

```
node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts
```

结果：**exit 1**，`tests 1 / pass 0 / fail 1`，失败断言：

```
AssertionError [ERR_ASSERTION]: the signal names the configured limit
  actual: 'Receipt is missing or empty.'
  expected: /executor timed out after 500ms/
```

独立探针同一旧逻辑：`signal='Receipt is missing or empty.'`、`deliveryFailure='missing_receipt'`、`delivered=false`、`ok=false`；若磁盘已有合法回执，旧逻辑 `ok=true / delivered=true / failure='none'`（把超时当成功）。

### 后绿（delivery 检出，exit 0）

命令（cwd=`$WORK/delivery`，detached `157a7a3`）：

```
node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts
```

结果：**exit 0**，`tests 1 / pass 1 / fail 0`（首败：无）。独立探针：`exitCode=0`、`failure='other'`、`signal='executor timed out after 500ms'`、`deliveryFailure` 无该键、`delivered=false`、`ok=false`、attempt 数 1；quota/agent-runs 各 1 行且保留 `exitCode=0`、`durationMs=505`；报告无 `missing_receipt`/`Receipt is missing`。

### 全量质量门（本人执行，主工作区前后 clean）

| 命令 | 退出码 | 关键输出 |
|---|---|---|
| `npm run typecheck` | 0 | `tsc --noEmit`，无错误 |
| `node --test tests/run.test.ts` | 0 | tests 52 / pass 52 / fail 0 |
| `node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts` | 0 | tests 1 / pass 1 / fail 0 |
| `npm run check` | 0 | tests 1185 / pass 1185 / fail 0（duration 216130ms） |
| `npm run docs:check` | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） |
| `git diff --check 6869379..157a7a3` | 0 | 无输出 |

### 本包 check-return

命令（在审计提交上运行）：

```
node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-TIMEOUT-01-AUD.task.json \
  --receipt=docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md \
  --base=157a7a314c6f19f3e4bb601384b4de28de7ece52 --json
```

结果（审计提交前工作树，exit 0）：

```json
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":1},"findings":[
  {"rule":"CR-12","severity":"warning","message":"declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md`","path":"docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md","line":33}
]}
```

- 唯一 warning 是“回执声明了自身、但 CR-12 把回执路径从实际变更中排除”，与硬检查“变更文件须列出回执路径”一致；errors=0，允许的既有 CR-12 类警告。
- 审计提交后在同一提交上复跑，结果同为 exit 0 / errors=0（见 `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/independence.md`）。

## Findings

无 P0/P1/P2 缺陷。反例与负结果已保留：base 旧逻辑同一用例 exit 1（缺回执形态）；磁盘已有合法回执时旧逻辑 ok=true。未验证的跨环境/墙钟边界列在 `## 未验证`，不冒充“已排除”。

## 派单预算

- 生效预算：60 分钟；延长：30 分钟；来源：任务包 `estimate`。
- 实际使用：511.2 秒（约 8.5 分钟；`flow run` runId `1a4c61ce-3dd1-4d98-8159-2f3bd6f425b6`，`dsh-audit`，exit 0，delivered true）。未超预算，未触发 fallback 席。
- 执行席：`dsh-audit`（executor `dsh`，agent `dsh`，modelName `deepseek-v4-flash`），由 `flow run --profile=auditor` 启动；审计会话是独立 headless 进程，不是交互式 `lead` 会话。

## 未验证

- **真实供应商 30 分钟超时未复现**：任务包 non-goal 明确排除真实 CodeBuddy 1,800,000ms 复现；本地用 500ms 真实子进程 + 宿主 `spawnSync` 同构验证（`status=0 / signal=null / error.code='ETIMEDOUT'`）。残留风险低–中：真实 CLI 若忽略 SIGTERM 或自行 exit 0，分类依赖 `durationMs >= timeoutMs` 兜底，未在 30 分钟真机验证。
- **Windows 信号语义未覆盖**：仅在 macOS + Node v24.14.1 验证；`ETIMEDOUT`/耗时判据是跨平台 Node 行为，但 `signal==='SIGTERM'` 容差在 Windows 下不适用。残留风险中，需 Windows 环境补测。
- **`durationMs >= rendered.timeoutMs` 墙钟边界未构造夹具**：`>=` 含 spawn 开销，理论上一笔恰在时限内完成的合法运行可能被记为超时；默认 30 分钟下影响可忽略，是否留余量交人工复核。
- **审计执行席独立性**：本会话名与 `reviewer: lead` 同名，执行席与复核席是否实质上分离，本会话无法自证，交负责人/独立复核人裁定（见 `## 需要人工复核`）。
- **无真实远端/真实台账环境验证**：按红线未接触远端与供应商账号；台账行为由仓外 fake executor 探针验证，走同一公共写账函数。

## 自决记录

- C2 采用任务书步骤 2 的 worktree 重放方案，而非退化为仅 spawnSync 探针；因为 delivery 测试仅依赖 `tests/run.test.ts` 自身与 base 已导出的 `renderRunReport`，重放可安全完成。worktree 建在仓库外，用后 remove/prune，主工作区保持 clean。
- C2/C3 另加三个仓外探针（标准形态、台账行、磁盘已有合法回执），弥补“测试在 signal 断言处提前失败、看不到 deliveryFailure”的证据缺口；探针不写入仓库，不替代交付测试。
- check-return 的 `--base=157a7a3` 会把 lead 在交付基线后新增的本包/本书纳入实际 diff；按任务书 §9 在 `## 变更文件` 声明并注明为 setup 文档，避免 CR-12 误报；未改 setup 文件本身。
- builder 回执的 `check-return` 在 `157a7a3` worktree 复跑 exit 0；在含 audit setup 的当前 HEAD 上用 builder 的 `--base=6869379` 会因 setup 文件产生 CR-12 error，已作为“比较范围差异”保留原始事实，不计为 builder 缺陷。
- 未运行 `flow gate`/`auto run`/`flow push`/`git push`；未写 `agent-runs.jsonl`/`quota.jsonl`（审计派单非 `flow run`，台账查询 total=0）。
- 结论取 ACCEPTED 而非“带保留通过”：未验证项均为已知环境/边界，且不改变本批代码行为判据；若 lead 要求真实 30 分钟或 Windows 证据，应另开验证任务，不在本包降级判据。

## 需要人工复核

- **复核席独立性**：审计执行席 `dsh-audit`（deepseek-v4-flash）与 `lead` 同为 deepseek 模型，但为独立 headless 会话、无上下文继承；任务包 `reviewer` 仍为 `lead`。模型层独立性有限，请负责人或另一独立模型复核人裁定/复核。起草席 qwen3.8-flash、实现席 GLM 5.3、审计执行席 deepseek-v4-flash 为不同模型/席位，审计席未参与起草/实现。
- **墙钟边界口径**：`durationMs >= timeoutMs`（含 spawn 开销）是否可接受，或应为“恰在时限内完成”的合法运行留余量；当前按任务包判据字面实现。
- **超时后的报告收尾文案**：沿用既有 exhausted 通用文案（“All candidate models failed… add candidates or wait for quota…”）；是否改为超时专属文案/提示按计划 57 §2.3 改派，属后续任务。
- **GEN-PF-RUN-TIMEOUT-01 晋升**：是否晋升由启动包 owner 决定；本审计只核对六字段与推荐做法，不代行晋升。
- **未验证项接受度**：真实 30 分钟、Windows、墙钟边界是否作为已知限制接受；若不接受，需另派验证任务。
- **替代起草追认**：任务包记录 qwen3.8-flash 替代 Astra 起草、负责人追认未完成；本审计不改变该事实，提请负责人处理。

## 经验系统交付检查

- 检索记录（任务包 `experience.note`）：`lesson suggest --include-kit --role=auditor --path=src/commands/run.ts`，tag=超时 两次 entries 为空；tag=证据 命中 OP-006（列入 rejected）。
- 采用：`GEN-PF-RUN-TIMEOUT-01` 作为 C1/C2 的核对对象（核对其六字段与推荐做法，不等于晋升）；`GEN-PF-GATE-01B-FIX` 的“跨版本夹具放在检出之外”用于 C2 的仓外 worktree 方案。
- 未采用：`OP-006`（doc_impact 产品实现循环，与本审计无直接关系）。
- 新增：无（审计只产生证据与结论，不新增经验条目；审计方法本身沿用既有 playbook）。

## 本次发现

无新增。

## 需要决定

无

## 独立性记录

- 起草席：qwen3.8-flash（Claude Code CLI，替代 Astra，豁免待负责人追认）。实现席：CodeBuddy GLM 5.3。审计执行席：`dsh-audit`（`deepseek-v4-flash`，独立 headless 会话）；与起草/实现不同模型，与 `lead` 同模型但不同会话。
- 审计 setup 提交：`cd9af4c9c3e83d111695934c0274d453103ebbc2`（含本包/本书，工作区 clean）。
- 只读边界：DSH 沙箱为 workspace-write，非 OS 级只读；写入仅本包 allowed_paths，产品/测试/builder 文件未改。
- 审计提交范围（`git -c core.quotePath=false diff --name-only 157a7a3..HEAD`）：6 个审计证据文件 + 本回执 + lead 签发的本包/本书 setup，共 9 条，全部在本包 allowed_paths 内、0 命中 forbidden；完整输出与逐项判定见 `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/independence.md` §4。
- 台账：全局 runner ledger 有本审计行 runId `1a4c61ce-3dd1-4d98-8159-2f3bd6f425b6`（`dsh-audit`，511200ms，delivered true）；仓库内 `runs --task` 查询 `total:0` 是 ledger 外置所致。
