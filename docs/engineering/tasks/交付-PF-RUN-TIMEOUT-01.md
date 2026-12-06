---
title: 交付记录 · PF-RUN-TIMEOUT-01
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-codebuddy-glm53
last_verified: 2026-12-06
verified_against: 51b9270b882d2b2e94ae111be7845c639e551217
---

# 交付记录：PF-RUN-TIMEOUT-01 执行器超时后返回 0 时按超时记账

## 一句话结果

`flow run` 现在在退出码分流之前识别执行器超时（`spawnError.code === 'ETIMEDOUT'` 或 `durationMs >= rendered.timeoutMs`，两者均不读 exitCode 与终止信号；SIGTERM 近上限容差保留）：即使子进程收到 SIGTERM 后由处理器返回 0，也按 failure='other' + 含配置毫秒数的超时 signal 记账，保留真实退出码与耗时，跳过全部交付分支（回执/提交/check-return/封存），经既有公共路径恰好写一行台账，且不触发自动回退；新增 1 条 542ms 的真实子进程回归用例先红（复现 "Receipt is missing or empty." 误报）后绿，全量 `npm run check` 1185/1185 通过。

## 变更文件

- `src/commands/run.ts`
- `tests/run.test.ts`
- `docs/DESIGN.md`
- `docs/engineering/experience/GEN-PF-RUN-TIMEOUT-01.md`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01/red-before-fix.txt`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01/green-after-fix.txt`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01/run-test-full.txt`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01/typecheck.txt`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01/npm-run-check.txt`
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01/docs-check.txt`

回执自身按仓内惯例不计入本清单（check-return 的 CR-12 亦将回执路径从实际变更中排除）。以上实现与证据文件提交于 51b9270，本回执与 GEN 候选随后提交。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | src/commands/run.ts:716 在退出码分流之前计算 timedOut：`spawnError?.code === 'ETIMEDOUT'`、`durationMs >= rendered.timeoutMs`、`result.signal === 'SIGTERM' && durationMs >= rendered.timeoutMs - 1000` 三项均不读 exitCode；src/commands/run.ts:722 的超时分支整体优先于 classifyFailure 的输出文本分类，实际 exitCode 与 durationMs 原样保留在尝试上，failure='other'，signal 为含配置毫秒数的 "executor timed out after N ms"。修复前同构场景的 signal 为 "Receipt is missing or empty."（red-before-fix.txt，exit 1）。 |
| C2 | 满足 | 超时 ⇒ failure='other'，`exitCode === 0 && failure === 'none'` 的回执捕获/提交/check-return/交付判定分支不再进入；src/commands/run.ts:874 的非零退出封存分支显式加 `!timedOut` 守卫，超时尝试（无论退出码）都不封存新合同产物。回归用例断言 deliveryFailure 为 undefined、delivered=false、ok=false；renderRunReport 人读报告不含 missing_receipt、"Receipt is missing"、"Receipt expected at"（tests/run.test.ts:1752）。 |
| C3 | 满足 | tests/run.test.ts:1752 新增回归用例：真实子进程（node -e）安装 SIGTERM 处理器并在其中 exit 0，由执行器 timeoutMs=500 的计时触发；断言实际 exitCode=0、failure='other'、signal 匹配 /executor timed out after 500ms/、deliveryFailure undefined、delivered=false、报告无缺回执提示。用例耗时约 542ms（< 2 秒）。修复前实跑 exit 1（signal='Receipt is missing or empty.'、deliveryFailure='missing_receipt'），修复后 exit 0；前后实际输出分别存于 evidence/PF-RUN-TIMEOUT-01/red-before-fix.txt 与 green-after-fix.txt。 |
| C4 | 满足 | 超时尝试照旧走 attempts.push 与 appendQuotaLedger/appendAgentRunLedger 公共写账路径，无提前 return/break 丢账；台账恰一行（agentRunLines 与 ledgerLines 均 length=1），exitCode=0 与 durationMs>=500 原样入账，行内无 deliveryFailure 字段；failure='other' 使候选循环按既有 `if (failure !== 'quota') break` 停止，不回退。既有 52 条 run 测试全绿（run-test-full.txt：tests 52 / pass 52），配额回退、认证停止、其他失败停止、正常成功、普通非零退出封存行为均由既有用例覆盖未变；FailureKind 枚举、模型选择、报告与台账结构、交付合同零字段变更（npm run check 1185/1185）。 |
| C5 | 满足 | docs/DESIGN.md:548 新增 "Executor timeout (PF-RUN-TIMEOUT-01)" 条目，简述超时判据（ETIMEDOUT 或 durationMs 达到 executors 超时上限，SIGTERM 容差保留）、优先级（先于退出码与输出文本分类）与记录语义（保留真实退出码/耗时、恰一行公共记账、跳过全部交付分支、不自动回退）。`git diff --name-only 6869379 HEAD` 的全部路径（3 个实现文件 + evidence 目录 6 个文件 + GEN 候选 + 回执自身）均在 allowed_paths 内且不命中 forbidden_paths（CR-12 比较时排除回执路径）；`git diff --check 6869379 HEAD` exit 0。typecheck、tests/run.test.ts、npm run check、docs:check 与相对签发 setup 的差异检查均通过，命令、退出码与关键输出见下节。 |

## 验证证据

### 先红（修复前，实现提交之前）

- `node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts` → **exit 1**，tests 1 / pass 0 / fail 1；断言失败：actual `'Receipt is missing or empty.'`，expected `/executor timed out after 500ms/`（与计划 57 §2.3 记载的事故误报同文）。完整输出：`docs/engineering/evidence/PF-RUN-TIMEOUT-01/red-before-fix.txt`。

### 后绿（修复后）

- `node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts` → **exit 0**，tests 1 / pass 1 / fail 0，用例耗时 541.9ms（`green-after-fix.txt`）。
- `node --test tests/run.test.ts` → **exit 0**，tests 52 / pass 52 / fail 0（`run-test-full.txt`）。
- `npm run typecheck` → **exit 0**，tsc --noEmit 无输出（`typecheck.txt`）。
- `npm run check` → **exit 0**，tests 1185 / pass 1185 / fail 0，duration 202506ms（`npm-run-check.txt`）。
- `npm run docs:check` → **exit 0**，"文档校验通过（启动包 v4.6，工具 0.1.0）。"（`docs-check.txt`）。
- `git diff --check 6869379 HEAD` → **exit 0**；`git diff --name-only 6869379 HEAD` → 3 个实现文件 + evidence 目录 6 个文件 + GEN 候选 + 回执自身，全部在 allowed_paths 内。
- 环境事实：实测本机 `spawnSync`（timeout=400ms、子进程 SIGTERM 处理器内 exit(0)）返回 `status=0 / signal=null / error.code='ETIMEDOUT' / 墙钟≈时限`，确认判据所设两条独立信号在该形态下同时成立。

### 回执自检

- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-TIMEOUT-01.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md --repo=. --base=6869379 --json` → **exit 0**，stdout `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`；stderr 仅一条 EXP-01 提示（`## 本次发现` 为新增六字段记录而非闭合声明，属提示不改退出码）。提交本回执后在最终 HEAD 重跑，输出相同（exit 0，errors=0）。

## 未验证

- **真实供应商 30 分钟执行器超时未复现**：计划 57 §2.3 记载的 CodeBuddy 1,800,000ms 事故未在本地重放（本任务 non-goal 明确排除调用真实供应商复现故障，且一次复现需 30 分钟）；本地以 500ms 真实子进程构造同构场景（SIGTERM 处理器内 exit 0，spawnSync 返回 status=0 + error.code='ETIMEDOUT'）。长时限真机行为与本地夹具的一致性由 spawnSync 同一实现路径保证，未实测。
- **跨平台信号语义**：仅在 macOS（Node v24.14.1）验证；Windows 下 spawnSync 超时的信号/错误码形态未覆盖。
- **墙钟边界**：`durationMs >= rendered.timeoutMs` 以宿主墙钟（含进程启动开销）计算，一次恰在时限边缘完成的合法运行理论上可能被记为超时；未构造边界夹具（默认时限 30 分钟，实际影响可忽略，已列入自决记录与人工复核）。

## 自决记录

- 判据 C1 要求两项超时信号独立于 exitCode/signal：实现把 `durationMs >= rendered.timeoutMs` 直接并入 timedOut 计算并上移到退出码分流之前，未新增阈值或容差；超时分支整体优先于 classifyFailure。影响：超时残留输出中的配额/认证样式文本不再参与分类（符合"超时优先于输出文本分类"）。
- 退出 0 的交付分支未额外加 `!timedOut` 守卫（超时已使 failure='other'，`exitCode === 0 && failure === 'none'` 天然不成立，加守卫属冗余）；非零退出的封存分支按 C2 显式加 `!timedOut`（src/commands/run.ts:874）。
- 墙钟边界按判据字面采用 `>=` 比较不加余量：默认 30 分钟时限下误差占比可忽略，风险已在未验证节披露，交人工复核。
- 证据文件与实现同批提交（51b9270），本回执与 GEN 候选在其后提交（70a4958），typecheck.txt 的一个 EOF 空行按 `git diff --check` 要求在收尾提交中修剪；verified_against 指向实现提交 51b9270b882d2b2e94ae111be7845c639e551217（验证时的工作树即该提交内容）。
- 测试辅助 writeModels 增加 per-bead timeoutMs 透传，不改既有 bead 字段语义；回归用例复用 contractTask/run/agentRunLines/ledgerLines 既有夹具，未新建目录约定。
- 通用经验候选按脱敏要求改写为 spawnSync 宿主程序的通用判据（GEN-PF-RUN-TIMEOUT-01.md，来源标 SRC-014 内部项目已脱敏），未改 docs/kit，晋升与否留给启动包维护者。

## 需要人工复核

- **墙钟边界口径**：`durationMs >= timeoutMs`（含 spawn 开销）是否可接受，或需为"恰在时限内完成"的合法运行留余量；当前按任务包判据字面实现。
- **超时后的报告收尾行**：沿用既有 exhausted 通用文案（"All candidate models failed: see <quota path>; add candidates or wait for quota to recover."）；如需超时专属文案或提示"按计划 57 §2.3 例外改派 dsh-deepseek"，属后续任务。
- **GEN 候选晋升**：`docs/engineering/experience/GEN-PF-RUN-TIMEOUT-01.md` 是否入选通用库由启动包维护者决定（lesson promote，不自动晋升）。
- **EXP-01 stderr 提示**：`## 本次发现` 为新增六字段记录，check-return 的闭合提示（要求"无新增"或带源 ID 的采纳/未采纳行）仅出现在 stderr，不影响 errors/exit；若 lead 希望消除提示，需先经 `lesson add` 生成 OP/L 编号后补一行处置。

## 经验系统交付检查

- 检索记录（任务包 experience.note）：`lesson suggest --include-kit --role=builder --path=src/commands/run.ts --tag=超时 --limit=3 --json`，entries 为空；operator ledger: no match; project ledger: no match; generic library: no match。
- 采用：无候选可采纳；按既有失败分类与公共记账路径实现，未引入新枚举/字段。
- 未采用：无。
- 新增：1 条（见 `## 本次发现` 六字段与通用候选 `docs/engineering/experience/GEN-PF-RUN-TIMEOUT-01.md`，提案未改 docs/kit）。

## 本次发现

- 触发信号: 带 timeout 的同步子进程调用在时限处收到 SIGTERM，执行器的信号处理器以退出码 0 结束；宿主只看到 exit 0，把超时尝试误判为"成功"或"回执缺失"，排障被引向配额/登录等错误方向。
- 一句话结论: 同步子进程的超时判定必须在退出码分流之前，用 spawn 错误码 ETIMEDOUT 或实测耗时达到上限识别，与退出码和终止信号无关；超时优先于输出文本分类，记账保留真实退出码与耗时并跳过该次尝试的全部交付评估。
- 证据: 实测 spawnSync（timeout=400ms、子进程安装 SIGTERM 处理器并 exit(0)）返回 status=0 / signal=null / error.code='ETIMEDOUT'；先红（旧逻辑下同构用例 exit 1，signal="Receipt is missing or empty."，deliveryFailure=missing_receipt）后绿（新逻辑 exit 0，signal="executor timed out after 500ms"，无交付失败码，台账恰一行）。
- 适用范围: 任何用同步子进程带超时调用外部执行器（CLI 工具、agent 客户端）并按退出码/输出文本分类失败、写运行台账的宿主程序。
- 失效条件: 宿主迁移到异步进程管理并能可靠观测终止原因，或执行器改用不可捕获的终止信号（如 SIGKILL）使退出码歧义消失。
- 复核日期: 2027-03-06

## 需要决定

无
