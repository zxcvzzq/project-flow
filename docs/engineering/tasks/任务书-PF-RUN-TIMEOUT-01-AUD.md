# 任务书 — PF-RUN-TIMEOUT-01-AUD（独立审计）

> 状态：草案，待 lead 审核签发。
> 起草：qwen3.8-flash（Claude Code CLI；替代起草）。常规起草人 Astra 的 Codex 额度到 2026-12-10 才恢复；负责人在 2026-12-06 要求继续推进，lead 据此使用 qwen3.8-flash 替代起草。负责人尚未对替代起草作出明确批准，替代起草豁免待追认；若负责人拒绝追认，本包作废并按 Astra 起草重做。起草人不是本链实现者，也不得复核自身实现。
> 角色：auditor，read_only=true；reviewer=lead；risk/review=L2；owner=independent-auditor。

## 1. 固定对象（必须先核对再动手）

| 事实 | 值 |
| --- | --- |
| 仓库 | `/Applications/My_everything/dsh/project-flow` |
| 交付基线（本包 repo.head / delivery.base，签发后不得漂移） | `157a7a314c6f19f3e4bb601384b4de28de7ece52` |
| 审计 setup 提交（派发时的 HEAD，开工时记录） | 以 `git rev-parse HEAD` 为准；必须含本包/本书，且工作区 clean |
| builder 交付 setup 基线（builder 自身 diff 比较用） | `6869379d04f42eaf6e0e23880ff7d899dfc8a71d` |
| 实现提交（CodeBuddy GLM 5.3） | `51b9270b882d2b2e94ae111be7845c639e551217` |
| 回执 / GEN / 证据提交 | `70a4958b57d8f970d443a2c008176647e4ff7418`（路径修正并入 157a7a3） |
| 回执 | `docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md`，status DONE_WITH_UNVERIFIED，verified_against=51b9270 |
| builder 证据 | `docs/engineering/evidence/PF-RUN-TIMEOUT-01/` 共 6 个文件 |

开工第一步：记录 `git rev-parse HEAD`；确认 `git cat-file -e 157a7a314c6f19f3e4bb601384b4de28de7ece52` 成功、当前 HEAD 是其后代、`git status --short --untracked-files=all` 为空。任一不满足立即停止并 BLOCKED 上报，不得自行追平。

## 2. 目标

独立验证 PF-RUN-TIMEOUT-01（执行器 SIGTERM 后以 0 退出时仍按超时记账）是否满足其任务包 C1–C5：超时判定先于退出码分流且与 exitCode/signal 无关；超时尝试完全跳过交付评估、仅经公共路径记一次账、不自动回退；回归可独立复现且旧逻辑确实红；全量质量门由审计员本人复跑；范围、回执与证据链一致。最终给出 `ACCEPTED / CHANGES_REQUESTED / BLOCKED` 结论。GEN 晋升、墙钟文案等决策不在本任务内，归 lead / 启动包 owner。

## 3. 非目标

- 不改任何产品代码、测试、文档、任务包、计划；判据不满足只记录，不顺手修复。
- 不调用真实供应商复现 30 分钟超时；不覆盖 Windows 信号语义（转记为未验证）。
- 不运行 `flow gate`、`auto run`、`flow push`；不写 `agent-runs.jsonl` / `quota.jsonl`（台账由 `flow run` 自动维护，禁止手工伪造）。

## 4. 写集与禁区

**允许写入（仅此五项，仓库内）**：
- `docs/engineering/evidence/PF-RUN-TIMEOUT-01-AUD/**`（本审计证据）
- `docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md`（审计回执）
- `docs/engineering/tasks/PF-RUN-TIMEOUT-01-AUD.task.json`、`docs/engineering/tasks/任务书-PF-RUN-TIMEOUT-01-AUD.md`（本包/本书，正常已由 lead 在签发提交中包含，审计席不再改动）
- `docs/engineering/experience/**` 中**新增**的经验文件（如 `GEN-PF-RUN-TIMEOUT-01-AUD.md`）；`GEN-PF-RUN-TIMEOUT-01.md`、`GEN-PF-GATE-01B-FIX.md` 等既有文件禁改。

**禁区（至少）**：`src/**`、`tests/**`、`docs/DESIGN.md`、builder 的回执/证据/任务包/任务书（`交付-PF-RUN-TIMEOUT-01.md`、`evidence/PF-RUN-TIMEOUT-01/**`、`PF-RUN-TIMEOUT-01.task.json`、`任务书-PF-RUN-TIMEOUT-01.md`）、`docs/engineering/plans/**`、`gate.json`、`package.json`、`models.json`、`models.example.json`、`docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/quota.jsonl`。

## 5. 执行席位与只读边界声明（重要限制，必须写进回执）

- 首选席 `dsh-audit`；额度信号（429/limit）时按序转 fallback `grok-47-audit-exec`。
- **只读是约定+流程性的，不是 OS 级强制**：`grok-47-audit-exec` 席通过角色（auditor）、workspace 沙箱和干净 worktree 实现只读；沙箱不保证内核级写拦截。因此独立性靠**事后核验**：审计提交范围由 `git diff --name-only 157a7a314c6f19f3e4bb601384b4de28de7ece52..审计提交` 逐项证明，回执 `## 独立性记录` 必须列出该输出。
- 起草席 qwen3.8-flash、首选审计席 dsh-audit、fallback 席 Grok 4.7、实现席 GLM 5.3 是四个不同模型。使用 fallback 时仍在回执写明起草席、执行席与实现席的模型关系，独立性裁定留给 lead。
- 若席以只读模式启动（`-s read-only` / `-o {receipt}`），审计员不直接写文件，完整回执作为最后一条消息交回，由 lead 落盘；两种模式回执内容要求相同。

## 6. 执行步骤

### 步骤 0 — 环境（约 5 分钟）
1. 核对 HEAD 与工作区 clean（见 §1）。
2. 临时目录：`WORK=$(mktemp -d)`。**所有检出/副本/夹具都放在 $WORK 下，不放仓库内**（参考 GEN-PF-GATE-01B-FIX：夹具与 TMPDIR 在两个检出之外）。

### 步骤 1 — C1 源码独立审阅（约 15 分钟，只读）
在 157a7a3 上阅读 `src/commands/run.ts`：
- `timedOut` 三条件（`spawnError?.code === 'ETIMEDOUT'`、`durationMs >= rendered.timeoutMs`、`signal==='SIGTERM' && durationMs >= rendered.timeoutMs - 1000`）是否全部位于退出码分流之前；前两项是否确实不读 `exitCode`/`result.signal`；
- `if (timedOut)` 是否先于 `classifyFailure`（`else if (exitCode !== 0)` 之后才会进文本分类），分支内 `failure='other'`、`signal='executor timed out after ${rendered.timeoutMs}ms'`、真实 exitCode/durationMs 是否保留在 attempt 上；
- 非零退出交付封存分支是否带 `!timedOut`（预期在 run.ts 约 :874）。
逐条写实际 file:line 到 `evidence/PF-RUN-TIMEOUT-01-AUD/code-review.md`（行号以你的检出为准，不许照抄本书数字）。

### 步骤 2 — C2 独立回归（约 25 分钟）
1. delivery 绿：在 `git worktree add --detach "$WORK/delivery" 157a7a314...` 中 `node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts`，再跑整个 `node --test tests/run.test.ts`；记录退出码与用例计数。
2. 旧逻辑红（重放）：`git worktree add --detach "$WORK/base" 6869379d...`，然后 `git -C "$WORK/base" checkout 157a7a314... -- tests/run.test.ts`（**只取测试，不取 run.ts**，此时 run.ts 仍是旧分流逻辑），运行同一用例，预期失败且形态是"缺回执/missing_receipt"而非超时。
3. 若第 2 步无法安全完成（例如测试还依赖 delivery 的其它文件），退而求其次：独立探针
   `node -I -e 'const {spawnSync}=require("node:child_process");const r=spawnSync(process.execPath,["-e","process.on(\"SIGTERM\",()=>process.exit(0));setInterval(()=>{},100);"],{timeout:500});console.log(JSON.stringify({status:r.status,signal:r.signal,code:r.error&&r.error.code}))'`
   期望 `status=0 / signal=null / code=ETIMEDOUT`，并在回执写明未重放旧实现的原因。
4. 断言核对（重放或读 delivery 断言均可，需注明方式）：`failure='other'`、signal 含 `500ms`、`deliveryFailure` undefined、`delivered=false`、输出无 missing receipt。
5. 结束前 `git worktree remove`（两个）+ `git worktree prune`，确认主工作区 `git status` 仍 clean。
全部原始输出存 `evidence/PF-RUN-TIMEOUT-01-AUD/regression.md`。

### 步骤 3 — C3 交付隔离与记账（约 10 分钟，只读）
顺着 `if (timedOut)` 追四条退出码分流（exit 0 回执/提交/check-return/交付判定；非零封存）确认超时全部跳过；确认台账仍恰追加一行且走的是既有公共报告路径（无提前 return/break/continue）；确认配额回退、认证停止、成功、普通非零封存四类既有行为未被触碰（对照 `git diff 6869379 157a7a3 -- src/commands/run.ts` 仅上述点）。结论写入 `evidence/PF-RUN-TIMEOUT-01-AUD/delivery-isolation.md`。

### 步骤 4 — C4 全量质量门（约 15 分钟，本人执行）
在 delivery 检出（或确认 clean 后的主工作区）逐条执行并记录 命令+退出码+关键输出（测试计数/首败）到 `evidence/PF-RUN-TIMEOUT-01-AUD/quality.md`：
`npm run typecheck`、`node --test tests/run.test.ts`、`npm run check`（记录实际分母，预期 1185/1185 附近，以实际输出为准）、`npm run docs:check`、`git diff --check 6869379d... 157a7a314...`。**builder 的 6 个证据文件只能作比对参照，不能代替你本次的运行输出。**

### 步骤 5 — C5 范围/回执/证据链（约 10 分钟）
`git diff --name-only 6869379d... 157a7a314...` 与 builder allowed/forbidden 逐项对照；核对回执 verified_against=51b9270、6 个证据文件与声明一致；把回执自报未验证（真实供应商 30 分钟、Windows、墙钟边界）如实转录并给出你的残留风险评估。写入 `evidence/PF-RUN-TIMEOUT-01-AUD/scope-chain.md`。

### 步骤 6 — 回执、提交、check-return（约 15 分钟）
1. 写 `docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md`，`Review conclusion` 首行给出 `ACCEPTED / CHANGES_REQUESTED / BLOCKED` 之一；其余按 §7 结构。
2. 单独一个审计提交（前缀 `audit(pf):`），只含 §4 写集文件。
3. `node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-TIMEOUT-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01-AUD.md --base=157a7a314c6f19f3e4bb601384b4de28de7ece52`，要求 exit 0、errors=0（允许既有警告，不允许新增 errors），结果贴入回执。
4. **不 push、不 gate**——提交留在本地，由 lead 收口。

## 7. 判据（验收清单）

| ID | 一句话 | 证据文件（evidence/PF-RUN-TIMEOUT-01-AUD/） |
| --- | --- | --- |
| C1 | 超时三条件先于分流、不读 exitCode；timeout 优先于文本分类；封存分支有 !timedOut；给出实际 file:line | code-review.md |
| C2 | delivery 绿 + base 重放红（或探针同构 + 说明），failure/signal/交付断言齐全 | regression.md |
| C3 | 超时跳过四条交付评估、台账恰一行保留真实退出码与耗时、不自动回退、四类既有行为兼容 | delivery-isolation.md |
| C4 | 五条质量门命令本人执行，逐条命令+退出码+关键输出 | quality.md |
| C5 | 范围/回执/证据链一致，未验证项如实转述，审计 check-return exit 0 errors=0 | scope-chain.md |
| C6 | 只读边界未被破坏，审计提交只含写集文件，席位与起草关系如实记录 | independence.md |

任何一条不满足 → 结论 CHANGES_REQUESTED（或环境/权限导致 → BLOCKED），写明缺什么，**不要替 builder 修**。

## 8. 证据要求

- 每条证据文件含：执行时间、对象 SHA、命令原文、退出码、关键输出（截断需注明"完整输出未保留"）；禁止只写结论不写命令。
- 未验证项要写"未验证 + 原因"，不得写成"已排除"。
- 不得引用 builder 运行输出充当 C2/C4 的独立证据。

## 9. 回执要求

按任务包 `output_schema` 章节写：`Review conclusion`（ACCEPTED/CHANGES_REQUESTED/BLOCKED 三选一）/ 一句话结果 / 逐条判据结论（C1–C6）/ 变更文件 / 验证证据 / Findings / 派单预算 / 未验证 / 需要人工复核 / 经验系统交付检查 / 本次发现 / 需要决定；并加 `## 独立性记录`（席位、模型、起草 waiver、审计 setup 提交、`git diff --name-only 157a7a314c6f19f3e4bb601384b4de28de7ece52..审计提交` 输出；若范围含本包/本书，注明其为 lead 签发的 setup 文档，不是产品改动）。空小节写"无"。`## 本次发现` 若有新增经验必须六字段逐行（`- field: value`），否则注明 `lesson add` 会失败；无新增写"无新增"。

## 10. 只读边界

只写 §4 写集；其余一切（含 `docs/engineering/experience/` 既有文件、台账、gate.json、models*.json、`.flow.json`、KIE 目录）只读。KIE 目录仅允许 `ln -s /Applications/My_everything/dsh/KIE-op11-p8/node_modules "$WORK/<检出>/node_modules"` 这一种只读用法——**不得在 KIE 目录内写入、不得 `npm install`**（会动 lockfile 并引入网络副作用）。`flow gate` 明确禁止运行；若流程判断需要 gate，停止并在回执"需要人工复核"里提请 lead 执行。

## 11. 预算

60 分钟 + 30 分钟延长（任务包 `estimate`）。建议分段：步骤 0–1（20 min）→ 2（25 min）→ 3（10 min）→ 4（15 min）→ 5（10 min）→ 6（15 min）。步骤 2 重放若 20 分钟内判断无法安全完成即切探针方案。超时到达：停止当前步骤，把已完成部分如实写入回执并交回，不得静默续跑。

## 12. 失败处理

- 额度/429 类信号：转 fallback 席 `grok-47-audit-exec`，保留已产出证据。
- 登录/凭据问题：立即停止上报，先修登录，不视作席位不可用继续切换。
- 其它失败（进程/网络中断且有部分产物）：优先恢复同一会话续跑（Codex `codex exec resume <session-id>` 或 `--last`），在回执记录 session id 与 resume 次数；仅当会话不可用或输入实质变化才新起。
- HEAD 漂移、工作区不 clean、检出无法保持 clean：停止，结论 BLOCKED，写明观察到的事实。
- 判据不过：CHANGES_REQUESTED + 具体缺项；不改代码、不降级判据、不修改任务包。

## 13. 交回

回执 + 审计提交留在本地，`flow runs --task=PF-RUN-TIMEOUT-01-AUD --role=auditor --json` 可查派单台账（只读查询）。后续 gate、晋升评审、push、批次验收记录均由 lead 执行并向负责人汇报。
