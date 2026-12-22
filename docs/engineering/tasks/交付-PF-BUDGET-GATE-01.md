---
title: 交付记录 · PF-BUDGET-GATE-01 显式批准的可重放本地预算预留与结算闸
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-budget-gate-01
last_verified: 2026-12-22
verified_against: 63f4c0e1452446d4e9514ea874b1b5ffa540753f
---

## 一句话结果

新增离线本地预算预留/结算/账本核心与独立 CLI：显式批准参数（无默认额度）、按单次帽预留且单活动、仅明确 complete+合法 usage 才按实际结算、其余按最坏预留全额结算、usage 超 cap 如实记录并标 exceeded 阻断后续预留、账本 append-only JSONL + 独占锁 + fsync + 纯重放 fail closed；定向测试 37/37、typecheck、docs:check、task validate 均通过。全量 `npm run check` 被 lead 因并发检查终止、未取得通过，状态 DONE_WITH_UNVERIFIED，待 lead 独占代跑。

## 变更文件

- `src/core/budget-gate.ts`
- `src/tools/budget-gate.ts`
- `tests/budget-gate.test.ts`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/C1.md`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/C2.md`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/C3.md`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/C4.md`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/C5.md`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/C6.md`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/budget-gate.test.log`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/cli-scenario-transcript.txt`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/docs-check.log`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/full-check-not-passed.txt`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/red-before-green.log`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/task-validate.log`
- `docs/engineering/evidence/PF-BUDGET-GATE-01/typecheck.log`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 显式批准与上限状态 | 满足（本地 CLI 范围） | `docs/engineering/evidence/PF-BUDGET-GATE-01/C1.md` |
| C2 预留、单活动与本地拒绝 | 满足 | `docs/engineering/evidence/PF-BUDGET-GATE-01/C2.md` |
| C3 流完成才结算与最坏情形 | 满足 | `docs/engineering/evidence/PF-BUDGET-GATE-01/C3.md` |
| C4 fsync、重启重放与故障边界 | 满足 | `docs/engineering/evidence/PF-BUDGET-GATE-01/C4.md` |
| C5 离线测试与全量自检 | 定向测试/typecheck/docs:check/task validate 通过；全量 `npm run check` 未取得通过（未验证） | `docs/engineering/evidence/PF-BUDGET-GATE-01/C5.md` |
| C6 范围、交付门与只读输入 | 满足（仅 allowed_paths 新增普通文件、本地提交、task validate 通过）；check-return 结果见验证证据 | `docs/engineering/evidence/PF-BUDGET-GATE-01/C6.md` |

## 验证证据

冻结基线 S=`1e8f2db8b210d851b3f1fec68984d0da6196a7fe`；受测实现提交 D=`63f4c0e1452446d4e9514ea874b1b5ffa540753f`（`feat(pf): add local budget gate core and standalone CLI (PF-BUDGET-GATE-01)`）。

- 先红：实现前 `node --test tests/budget-gate.test.ts` → exit 1，`ERR_MODULE_NOT_FOUND`（`src/core/budget-gate.ts` 尚不存在），见 `docs/engineering/evidence/PF-BUDGET-GATE-01/red-before-green.log`。
- 后绿：`node --test tests/budget-gate.test.ts` → exit 0，`37 tests, 37 pass, 0 fail`（约 141s），见 `docs/engineering/evidence/PF-BUDGET-GATE-01/budget-gate.test.log`。
- `npm run typecheck` → exit 0，见 `docs/engineering/evidence/PF-BUDGET-GATE-01/typecheck.log`。
- `npm run docs:check` → exit 0，见 `docs/engineering/evidence/PF-BUDGET-GATE-01/docs-check.log`。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-BUDGET-GATE-01.task.json --json` → exit 0，`ok:true, errors:[], warnings:[]`，见 `docs/engineering/evidence/PF-BUDGET-GATE-01/task-validate.log`。
- 真实 CLI 场景逐命令退出码/输出及坏账本前后 sha256：`docs/engineering/evidence/PF-BUDGET-GATE-01/cli-scenario-transcript.txt`。
- 范围与空白检查：见 `docs/engineering/evidence/PF-BUDGET-GATE-01/C6.md` 的实际 `git diff --name-status --no-renames S` 与 `git diff --check S` 输出（exit 0，仅 allowed_paths 内新增普通文件）。
- check-return 自检：对 `--repo . --base=1e8f2db8b210d851b3f1fec68984d0da6196a7fe` 运行 `node src/cli.ts check-return --task docs/engineering/tasks/PF-BUDGET-GATE-01.task.json --receipt docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md --repo . --base=1e8f2db8b210d851b3f1fec68984d0da6196a7fe`；本回执写入后先在工作树自检、提交证据/回执后再对最终 HEAD 复跑确认（结果随交付消息报 lead；本回执不再改写以免 blob 漂移）。

## 未验证

- 全量 `npm run check` 未取得通过（未验证）：曾在 worktree 启动，lead 通知有 3 个 worktree 并发跑全量 check 导致 load ~227、时序/flaky 测试误红并终止了本支进程组（后台任务状态 killed/SIGTERM，日志无 `FULL_CHECK_EXIT` 行）。中断前日志出现 `tests/fixed-layout-init.test.ts`、`tests/project-status.test.ts` 的 `Promise resolution is still pending but the event loop has already resolved` 及 `tests/managed-job-cli.test.ts` M4 restart recovery 断言不一致；这些在并发争用下发生，不声称通过，也不归因为本实现。按 lead 明确指示未重跑全量，留待 lead 独占、全权限在 `${D}` 上代跑。详见 `full-check-not-passed.txt`。
- 未在当前沙箱验证 c2-native-observer watchdog 是否受 `/bin/ps` EPERM 影响（全量在跑完前被终止）；需 lead 全权限代跑确认。
- 未接 `src/cli.ts`、run/dispatch/managed-job 或任何真实执行器；未做真实费用/token 测量、官方计费对账或供应商强制限额验证（任务明确 non-goal）。未在 Linux/Windows 或其他 Node 版本实跑（仅 macOS + Node v24.14.1）。

## 自决记录

- 锁路径用既有 `withLock(ledger + '.lock', …, { waitMs: 5000 })`，未修改 `src/core/lock.ts`；`status` 不加锁、不建锁文件，纯读+纯重放。
- usage 超过 per-request-cap 的 `settle` 返回 exit 0、`ok:true`、`exceeded:true`，并如实记 `charged=usage`、`state.spent` 实际值；超支阻断由后续 `reserve` 返回 exit 1 `EXCEEDED` 与 `state.exceeded` 表达。理由：结算事实必须持久记录且不截断，超支不是“结算失败”。证据明确记录该 exit 码与原因。
- 写/fsync 失败时对本次事务刚追加的字节做 `ftruncateSync` 回滚（并在 details 报 `rolledBack`），不修改更早字节、不修复既有坏账；回滚失败不报成功。init fsync 失败时关闭并删除自己刚创建的文件。
- 账本校验从严：每行精确字段集合（多余/缺失字段拒绝）、`seq` 连续、`v` 仅 1、reserve 的 `reserved` 必须等于 `per-request-cap`、settle 的 charged/reason/exceeded 必须与参数规则计算一致；任何违反按 `LEDGER_CONFLICT`/`LEDGER_INVALID_EVENT` fail closed，无迁移/修复/跳过。
- `settle` 额外接受布尔旗标 `--incomplete` 表示“明确 incomplete”（必填签名未列出，但为 C3 的明确 incomplete 提供显式表达）；同时给 `--complete --incomplete` 判为 `INVALID_ARGUMENT` exit 2。
- 参数解析严格：只接受 `--name=value` 形式（布尔旗标无值）；usage/cap 仅接受规范十进制正整数（usage 允许 0），拒绝前导零、`+`、指数、小数、负号与超出安全整数；错误以结构化 JSON（带 `--json`）或 stderr 人类可读文本返回，均无栈。
- 幂等判定：同 requestId 已在 settlements 且 usage/complete/incomplete 完全相同 → exit 0、`idempotent:true`（即使另有新 active 也不动它）；参数不同 → exit 1 `SETTLE_CONFLICT`；不改账。
- `init` 在锁内以 `wx` 创建、写 header 并 fsync；已存在（含二次 init）→ exit 1 `LEDGER_EXISTS` 且不改原字节；所有参数校验在任何文件操作之前，失败不建账本。
- 输出/状态/账本 header 一律带 `authority:'local-only'`，只称本地保守记录，不称官方账单或供应商强制限额。

## 需要人工复核

无新增；独立复核、gate 与全量检查由 lead 按流程执行。

## 需要决定

- needs: lead
- blocking: true
- question: 请在独占、全权限环境对本交付（受测实现提交 63f4c0e1452446d4e9514ea874b1b5ffa540753f）代跑 `npm run check`，确认全量检查是否通过（typecheck + tests/*.test.ts 全部测试，含 c2-native-observer watchdog 与并发下曾误红的用例）？
- options: （A）lead 独占全权限在受测提交上代跑 `npm run check`，通过后通知 builder 最小更新 C5/回执并提交；（B）若失败，返回具体失败项给 builder 修复后重新验证。
- recommendation: A：本支定向测试 37/37、typecheck、docs:check、task validate 均 exit 0；全量检查因并发争用被 lead 终止，未取得终态，需在无并发负载下由 lead 单独复跑。
- consequence: 全量检查当前未验证；本交付不得按 DONE/ACCEPTED 或正式验收处理，是否继续验收由 lead 决定。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 150 |
| Extension minutes | 90 |
| Source | package |
| Confidence | medium |
| Basis | 新增持久预算账本、重放/并发锁/fsync/故障与最坏结算语义、独立 CLI 和大量离线正反用例；状态与边界是高风险，不含任何真实花费权限。 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | true（已满足：实现提交 D=`63f4c0e1452446d4e9514ea874b1b5ffa540753f`；证据/回执在后续本地提交） |
| checkReturn | true（自检与提交后复跑结果随交付消息报 lead） |
| delivery.base | HEAD（S=1e8f2db8b210d851b3f1fec68984d0da6196a7fe） |

## 经验系统交付检查

- adopted OP-001（operator，tag 写入）：显式 ledger 路径与来源域、`status` 读路径零副作用（不写账本、不建锁文件）、写路径在独占锁内读账→追加单行→fsync、每事件字段精确校验；见 C1/C4 与测试第 7、26–34 行。
- adopted L-001（project，tag 纯函数）：状态判定收敛到共享纯函数 `replayLedger`，同一账本文本在 CLI `status` 与纯重放得到深度相等 state（测试第 7、25 行），避免两套状态转移漂移。
- adopted L-002（project，tag 纯函数）：缺 usage/缺 complete/明确 incomplete 统一由共享策略按最坏 `per-request-cap` 结算并记 reason；正反用例锁住未知不为 0、不当成功（测试第 15–19 行）。
- not adopted OP-007：dev-server HMR 忽略策略与预算账本无关。
- not adopted OP-006：doc_impact 由现有 check-return 管，本包只有 note，不改该机制。
- not adopted OP-002：本预算闸以结构化 JSON+退出码为主，不新增依赖 stderr 的非阻断 warning 约定。
- new：无新增（见下）；未写 `docs/engineering/experience/GEN-*.md`（不在 allowed_paths，亦无新经验）。

## 本次发现

无新增
