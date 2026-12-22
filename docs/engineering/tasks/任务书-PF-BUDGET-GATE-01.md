---
title: "PF-BUDGET-GATE-01 · 显式批准的可重放本地预算预留与结算闸"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-22
verified_against: 128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4
authoring:
  seat: Astra
  output_ref: astra-01/PF-BUDGET-GATE-01/v1
  content_sha256: f4651ee18b88d60d42857818a286c3363f4b107b97d36d55edd808e2456bc01c
---

# PF-BUDGET-GATE-01 · 显式批准的可重放本地预算预留与结算闸

> 状态：Astra 第二批预备草案；**未审签、未派工、未落 tracked**，不得据此开工。lead 复核后另行 setup 并签发。作者不实施、不审计自己的包。

## 1. 定位、基线与已核源码

- 作者观察 H：`128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4`（tree `96cdc056b565c9fa64d6a49949adb0f1d5eb4432`，main）；真实施工基线以 lead 派工冻结的完整 S（PF_SETUP_OID）为准，`delivery.base: HEAD` 只由执行入口派工时解析。
- 依赖 `PF-STAGE-AUD-02` 正式接受。起草时主仓 `src/` 里没有预算批准/预留账本模块；`src/commands/run.ts` 的 attempt、timeout 和 quota fallback（quota 失败会按既有候选逻辑切换）与 `src/core/run-usage.ts` 的 nullable Usage 是待读事实，不是本包可修改对象。本包新增独立组件，不接 runner。
- “账本 fsync”指本包自有的显式 `--ledger` 文件，不是现有 `quota.jsonl`/`runs.jsonl`/`agent-runs.jsonl`。不得改那些账本或把本地估算当官方账单。

## 2. 必须实现的行为（给 builder）

1. 新增 `src/core/budget-gate.ts`（纯重放/判定 + 可注入或明确分层的持久 I/O）与 `src/tools/budget-gate.ts` 独立 CLI。命令：`init` / `reserve` / `settle` / `status`，参数按 C1–C3。无默认 cap、无环境默认、无 reset/recharge。
2. 账本为 append-only JSONL：首行显式 approval header（schemaVersion、kind、approvalRef、unit、totalCap、perRequestCap），后续 reserve/settle 事件带 requestId 与金额；state 只能从文件从头重放得到。若账本损坏/截断/未知/冲突 => fail closed 且不写坏文件。
3. 数值只用非负安全整数（单位为调用方 unit）；总额检查在加法上不得溢出/用浮点。`reserve` 永远预留 full per-request-cap；active 至多一个；不允许 reserve 时也不能暗中启动任何执行/转发。
4. `settle` 仅 active request；有合法 usage 且有 `--complete` 才按实际结算；缺任一即按已预留全额作为 worst-case 消耗并记 reason。usage>cap 如实记录、标记 exceeded、不再允许 reserve。重复 same settle 幂等；冲突/非法输入不改账。
5. 每次成功变更必须夺锁、重读、校验、append、fsync 成功后才返回；写或 fsync 失败不得报告成功。并发 reserve 必须只能一个成功；状态查询是纯读不写。
6. 输出有明确 authority/source 字段表示 `local-only` 保守账本，不要声称 official bill 或 provider-enforced cap。
7. 证据要记录先红/后绿、真实命令、退出码和测试计数；不照抄估算或别包结果。

## 3. 写集与禁止范围

- allowed_paths（只有这些可写）：`src/core/budget-gate.ts`、`src/tools/budget-gate.ts`、`tests/budget-gate.test.ts`、`docs/engineering/evidence/PF-BUDGET-GATE-01/**`、`docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md`。
- 其余全部只读；特别禁止改 `src/cli.ts`、`src/commands/**`（含 `src/commands/run.ts`）、`src/core/run-usage.ts`、现有账本/规则/任务包/书/证据/文档/配置。外扩 stop。

## 4. 判据（C1–C6，与 task JSON 同文）

- **C1** 显式批准与上限状态。新增 `src/core/budget-gate.ts` 与 `src/tools/budget-gate.ts`。`init --ledger=<file> --approval-ref=<nonempty> --total-cap=<正整数> --per-request-cap=<正整数> --unit=<nonempty> [--json]`，per-request-cap≤total-cap；缺少任一必填、0/负数/非整数、空 approval/unit 者 exit 2 且不建账本；代码不得有默认额度或从环境/旧批准取值的兜底。init 建可重放 JSONL 账本；对同一 ledger 再次 init 必须拒绝且不改原字节。没有 reset/recharge 命令。只读 status 不得写账本；状态必须如实带 approval-ref、unit、totalCap、perRequestCap，证明额度只来自这次显式批准。证据 `docs/engineering/evidence/PF-BUDGET-GATE-01/C1.md`。

- **C2** 预留、单活动与本地拒绝。`reserve --ledger=<file> --request=<id> [--json]` 必须在任何外部调用前按 per-request-cap 预留（不按调用者可能声称的小值）；账本不变量为 spent+activeReserved≤totalCap，且同一账本同一时间最多一个活动 request。已有活动请求、无剩余（remaining<per-request-cap）或重复 request 都不得产生第二个活动；拒绝返回非 0 的结构化结果且账本活动状态不变。成功 reserve 后状态含 requestId、reserved=per-request-cap、remaining、canReserve=false。预算闸不提供执行/转发入口，也不得 import child_process/http 或 spawn 调用；测试用假 executor hook 计数=0 证明拒绝时未转发。无自动重试、自动换模型或自动充值路径。证据 `docs/engineering/evidence/PF-BUDGET-GATE-01/C2.md`。

- **C3** 流完成才结算与最坏情形。`settle --ledger=<file> --request=<id> [--usage=<nonnegative integer>] [--complete] [--json]` 只对当前 active request 合法；同时给出明确 complete 与合法 usage 才按 usage 结算并释放差额，缺 usage、缺 complete 或明确 incomplete 一律按已预留 per-request-cap 全额结算且记原因。usage 大于 per-request-cap 时仍须如实记录实际（不能隐藏或截成 cap），标 exceeded 并禁止后续 reserve，退出码/原因写进证据；成功结算后 active 清空、spent 准确累计。重复的同一 settle 应幂等且不二次扣；冲突参数或无活动请求被拒绝且不改账；非法 usage 失败不改账。usage 未知绝不能当 0；输出/状态必须标明本地保守记录（如 authority:'local-only'），不得写成官方账单或供应商强制限额。证据 `docs/engineering/evidence/PF-BUDGET-GATE-01/C3.md`。

- **C4** 账本 fsync、重启重放与故障边界。账本是 append-only JSONL，state 必须只由从第一行起重放全部事件得到（不信内存/缓存/另存快照）；每次成功变更须在独占锁内重新读账→追加单行→对账本 fsync 成功→才返回成功或新 state，写/fsync 失败不得报成功。重启后 `status` 必须给同一 state 与汇总，重放不重新预留、不重复扣。坏 JSON/截断行、未知事件/版本、缺 header、冲突重复事件都必须 fail closed 且不截断、不跳过、不修复；没有自动恢复或清零。两个并发 reserve 中只能一个成功，另一个不得产生第二个活动请求或丢失写入。测试须包含零字节/截断/冲突/fsync 失败/双进程竞争（可只读复用 `src/core/lock.ts` 的 withLock，不得改它）并在证据记实际结果。证据 `docs/engineering/evidence/PF-BUDGET-GATE-01/C4.md`。

- **C5** 离线测试与全量自检。新增 `tests/budget-gate.test.ts`（node:test/assert、临时目录、无网络/真实模型/时钟依赖）用真实 CLI + 纯重放覆盖至少：缺批准/零负非整数、恰等于 total 的边界、差 1 拒绝、已有 active 拒第二条、complete+usage 结算 0/部分、缺 usage、缺 complete、incomplete、usage 超 cap、重复 settle 幂等、失败不改账、重启重放一致、坏行/截断/未知事件拒绝、fsync 失败、并发两进程、不能 re-init、status 只读；至少 20 个测试。cwd 仓库根：`node --test tests/budget-gate.test.ts` exit 0，`npm run typecheck`、`npm run docs:check`、`npm run check` exit 0。若沙箱限制全量，原样记退出/错误为未验证，交 lead，不禁用或绕过检查。证据 `docs/engineering/evidence/PF-BUDGET-GATE-01/C5.md`。

- **C6** 范围、交付门与只读输入。相对 lead 派工中冻结的 setup S，`git -c core.quotePath=false diff --name-status --no-renames S` 与 `git diff --check S` 只显示 allowed_paths 内的普通文件：新增 `src/core/budget-gate.ts`、`src/tools/budget-gate.ts`、`tests/budget-gate.test.ts`、本任务证据与回执；不得修改 `src/cli.ts`、`src/commands/**`（含实际 runner `src/commands/run.ts`）、既有测试/规则/任务包/任务书/证据/文档/配置，无新依赖、无符号链接。`node src/cli.ts task validate --task=docs/engineering/tasks/PF-BUDGET-GATE-01.task.json --json` exit 0。按 delivery 合同形成本地受测提交 D 和十节完整回执（逐条 C1–C6、真实命令/退出码/证据、未验证、自决记录、需要人工复核、需要决定、经验检查、本次发现）；不 push、不 gate；若派工未给本地提交授权、前置依赖未验收或基线不一致就停报 lead。证据 `docs/engineering/evidence/PF-BUDGET-GATE-01/C6.md`。

## 5. 必须读取的来源（`required_reading`）

- `AGENTS.md` — 角色、路径、交付与硬线
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `skills/project-flow-builder/SKILL.md` — builder 操作与回执
- `docs/engineering/tasks/任务书-PF-BUDGET-GATE-01.md` — 本任务书（派工冻结版）
- `src/commands/run.ts` — 现有 runner 的 attempt/quota/usage 与 timeout 处理（只读基线）
- `src/core/run-usage.ts` — RunUsage 字段和 unknown/缺失语义（只读）
- `src/core/lock.ts` — withLock 跨进程锁语义（只读）
- `src/core/atomic.ts` — 现有原子写工具（只读）
- `src/core/run-log.ts` — 现有运行台账形态（只读）
- `src/core/agent-runs.ts` — 既有 ledger 的 append/fsync/严重错误语义（只读）
- `docs/engineering/tasks/交付-PF-TOKEN-01.md` — usage 归属与未验证边界（只读先例）
- `docs/engineering/tasks/交付-PF-RUN-FACTS-01.md` — runner 记账故障语义先例（只读）
- `tests/run-usage.test.ts` — usage 缺值/汇总的正反用例
- `docs/DESIGN.md` — 现有命令、输出契约和只读边界（以现行源码为准）

## 6. 停止点与红线

- 任何缺批准/权限/依赖、写集冲突、基线不一致、stdout/文件状态不确定、无法证明不重复扣或锁/fsync 失败 → 停，不绕过。
- 无 usage/完成信息或账本损坏时不得盲重试、自动充值/换模型/清账；按最坏预留或 fail closed 并写未验证。
- 若有人要求把本地估算当官方扣费/供应商硬上限、要真实模型/网络/密钥、或要求修改现有 runner 或旧账本 → 停报 lead。
- 不得吞掉失败退出码、不得用旧测试结果冒称新运行、不得伪造并发/故障证据。

## 7. 经验、文档影响与交付

2026-12-22 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=builder --tag=写入 --limit=8 --json` 命中 OP-001、OP-007；`--tag=纯函数 --limit=8 --json` 命中 OP-001、L-001、L-002；`--tag=回执 --limit=8 --json` 命中 OP-006、L-002；另逐标签查 `预算/账本/原子/崩溃` 无命中。operator=ok（7 条），project 返回 L-001/L-002，kit=unavailable（通用经验目录不存在，未检索，不能写“无匹配”）。注入 OP-001、L-001、L-002，其余 rejected。未改账本/kit，added=[]。

- 采纳 OP-001（operator; tag 写入）：预算是跨进程持久共享状态：采用读路径零副作用、显式路径与写入边界/来源上限，status 不改账本，写前只对显式 ledger 操作。
- 采纳 L-001（project; tag 纯函数）：纯 replay 与 CLI 调用必须使用同一账本判定；测试同一坏/边界输入在 core 与 CLI 给同一结论，避免两套状态转移漂移。
- 采纳 L-002（project; tag 纯函数）：缺 usage/完成信息时用共享策略一律按最坏预留而非零；正反测试锁住未知不能当成功。

- OP-007：dev-server HMR 忽略策略与预算账本无关。
- OP-006：doc_impact 核对由现有 check-return 管，本包只有 note，不改该机制。
- OP-002：本预算闸以结构化 JSON+退出码为主，不新增依赖 stderr 的非阻断 warning。

- `added: []`；不改 operator/project 账本、docs/kit 或历史证据。
- doc_impact：本包只新增内部预算闸核心、独立 CLI、测试、证据与回执；不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，帮助/四入口接线留给后续任务，所以无必须更新的既有文档。
- 回执：`docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md`，十节（顺序同 task JSON output_schema.sections）：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。每条判据列真实命令/退出码/关键输出与证据路径；未验证写清。
- delivery：requireCommit=true，checkReturn=true，base=HEAD（入口解析为固定 S；手工 check-return 用完整 S）；只做本地提交、不 push、不 gate。
- estimate：150 分钟 primary + 90 分钟 extension，confidence=medium；calls=null、tokens=null。只是起草估算，不是新的调用/花费授权。

## 8. 自检命令（cwd=仓库根）

- `node --test tests/budget-gate.test.ts`
- `npm run typecheck`
- `npm run docs:check`
- `npm run check`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-BUDGET-GATE-01.task.json --json`
- `git diff --check "${PF_SETUP_OID:?}"`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git status --short`
