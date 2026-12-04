---
title: 交付-PF-EFF-05
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 9351465264f45bcdfc26ac8b79d92c4a9e22782d
---

# 交付记录：PF-EFF-05 receipt facts and committed-blob sealing

## One-line result

check-return 现在把回执声明的事实与 git 现实对账：新增纯函数 `extractDeliveryFacts`（`## 交付事实` 围栏 JSON，缺项/坏型/自相矛盾一律显式报 issue、绝不猜测）与 FACT-01..FACT-05 校验层（committed blob 密封、head/base/verified_against 时效、声明数 vs 实际 diff 数、证据路径与 blob）；未提交或过期回执现在以精确 error 失败（exit 1），不调用模型；无事实段的旧回执行为逐字节不变。全部测试先红后绿。

## Criteria matrix

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 通过：schema + parser 落地于 `src/core/receipt.ts`，12 个 `facts C1:` 单测覆盖缺项、坏型、越界、矛盾（passed+failed>total、重复 blob 冲突、不安全路径、未知字段、双 JSON 块、red/green 时序） | `docs/engineering/evidence/PF-EFF-05/C1.md` |
| C2 | 通过：`verifyDeliveryFacts` 只经 git 只读 plumbing 对账；未提交 → FACT-02 且不再跑其它 FACT；工作区 blob ≠ committed → FACT-02 双哈希点名并改用 committed blob 验证余下规则；head 落后 / verified_against 矛盾 / base 不一致 → FACT-03 点名具体 commit | `docs/engineering/evidence/PF-EFF-05/C2.md` |
| C3 | 通过：F1..F13 正反夹具（含 counts match/mismatch、uncommitted、stale verified_against、missing evidence path），红→绿两态命令与退出码留痕 | `docs/engineering/evidence/PF-EFF-05/C3.md` |
| C4 | 通过：typecheck 0；`npm run check` 958/958 exit 0（≥933）；`git diff --name-only de3e012` 仅含允许路径，run.ts/dispatch.ts/cli.ts/rules.ts/delivery.ts 未触碰；对本回执的 check-return 终验见「验证证据」 | `docs/engineering/evidence/PF-EFF-05/C4.md` |

## Changed files

- `src/core/receipt.ts`
- `src/commands/check-return.ts`
- `tests/check-return-core.test.ts`
- `tests/check-return-diff.test.ts`
- `docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md`
- `docs/engineering/evidence/PF-EFF-05/C1.md`
- `docs/engineering/evidence/PF-EFF-05/C2.md`
- `docs/engineering/evidence/PF-EFF-05/C3.md`
- `docs/engineering/evidence/PF-EFF-05/C4.md`
- `docs/engineering/experience/GEN-PF-EFF-05.md`
- `docs/engineering/tasks/交付-PF-EFF-05.md`

## Verification evidence

先红（实现前，基线 de3e012，测试先行提交）：

- `node --test tests/check-return-core.test.ts` → exit 1：`SyntaxError: … does not provide an export named 'extractDeliveryFacts'`（整个文件加载失败）。
- `node --test tests/check-return-diff.test.ts` → exit 1：tests 19 / pass 8 / fail 11，红 F3..F13；F1/F2 在红态即绿（正向对照与旧行为守卫，防止把「新检查缺席」误当绿）。
- 盲区实证（self_check 第 2 条「曾经通过、现在失败」）：临时仓库场景（implement `9254860`，回执 commit `763ff54`，其后非回执代码提交 `5239e22`），同一场景：基线 CLI `check-return --base=5e1f2bd` → **exit 0**（errors=0，完全无视过期密封）；新 CLI → **exit 1**，`[error] FACT-03 receipt is stale: facts were sealed at 9254860… but 1 committed path(s) changed after it: src/app.ts`。日志 /tmp/pf-eff-05-redgreen/blind-before.log 与 /tmp/pf-eff-05-blind-*/check.log（临时目录，场景已固化为 F7 用例）。

后绿（实现后）：

- `node --test tests/check-return-core.test.ts` → exit 0：37/37。
- `node --test tests/check-return-diff.test.ts` → exit 0：19/19（含原有 Q1..Q5 用例不变绿）。
- `npm run check` → exit 0：typecheck 0 错误，tests 958 / pass 958 / fail 0。

本回执自身的密封对照（self_check 第 1 条，精确哈希）：批前基线（facts.base）`de3e012d773ad2ec7a16f551958ea20c52e0d16b`；实现/证据提交（facts.head，即 verified_against）`9351465264f45bcdfc26ac8b79d92c4a9e22782d`；证据 blob：C1 `c24b8ace8bf560d870bb2c80df96635bda3280e9`、C2 `494ea42db3111ed3b9b2e69bbdd956f90cfe50b4`、C3 `1de8e810d8495acf65cfa46c3a965fc34dad47b8`、C4 `b90892767133d41995c7c73b40e938d0422aa81e`。回执不声明自身 blob（自指不可能成立）；由 check-return 比较 `git rev-parse HEAD:docs/engineering/tasks/交付-PF-EFF-05.md` 与工作区 `git hash-object` 结果完成密封。

密封自检 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-05.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-05.md --base=de3e012` 共三段实况：回执提交前 → exit 1，`FACT-02 receipt is not committed at HEAD 9351465…`（设计好的红，证明未密封回执不再被放行）；receipt-only 提交后 → exit 0，errors=0，warnings=1（唯一 warning 是 CR-12 对回执载体自身的「声明但未计入 diff」，与 PF-ROUTING 批次口径一致）；追加本段文字后再次 receipt-only amend 并复跑 → 对最终 committed blob 仍然 exit 0、errors=0。

## Unverified

- PF-EFF-06 接线未做（本包 non-goal）：事实块的自动生成、run/dispatch 消费、flow help 的「11 rules」文案更新均未实现。
- 仅在本机 macOS + 当前 git 版本验证；Windows/Linux、不同 git 版本的 `rev-parse HEAD:<path>` / `hash-object` / 非 ASCII 路径行为未实测。
- 大规模仓库/超长 diff 下 FACT 层的 git 子进程开销未压测（maxBuffer 沿用既有 10MB 常量）。
- `flow evidence add` 台账归档未执行（编排侧步骤，留给主会话）。
- 未跑 gate、未 push（按边界属于主会话）。

## Self-decisions

- 环境自决 / worktree 的 `node_modules` 是指向已空目录的悬空符号链接（会话中途被并行进程清空），`node_modules/` 忽略规则不匹配 symlink，会污染 `--base` diff：解除符号链接并在本 worktree `npm install`（仅 devDeps），`package-lock.json` 已还原为提交态；不改任何仓库文件。
- 红线实现选择 / 「committed blob 权威」：blob 漂移时重解析 `git show HEAD:<path>` 后的事实跑完余下规则；完全未提交时只出 FACT-02、其余规则不跑——避免用工作区副本冒充已交付物。
- 计数语义 / `changedCount` 排除回执自身（回执是声明载体而非交付 diff）；回执仍列入 Changed files，因此 CR-12 对「声明了回执但 diff 排除回执」给 warning（不阻断），与 PF-ROUTING 批次口径一致。
- FACT 规则 opt-in / 无 `## 交付事实` 段时一条都不触发，保证旧回执与 933 条既有用例逐字节不变；强制化属 PF-EFF-06。
- 收尾时序 / sealed 运行结果语句是在 D2 之后追加并 receipt-only amend 的：head..HEAD 仍只涉及回执路径，FACT-03 允许；追加后对最终 blob 复跑确认仍 exit 0（见上，命令见下）。

## Human review required

- 主会话运行 `flow check-return --task=docs/engineering/tasks/PF-EFF-05.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-05.md --base=de3e012` 复核 errors=0，再决定 gate / push。
- GEN-PF-EFF-05.md 仅为提案：是否 `lesson add` 入 operator 台账、是否 promote 进通用库由主会话/启动包 owner 裁决。
- `flow evidence add` 归档 C1..C4 证据条目未执行，需主会话补。
- flow help 的「11 rules」文案未更新（cli.ts 越界）；PF-EFF-06 单写者处理。

## Experience delivery check

- 任务书 `## Experience` 检索记录：「RF-1 and R4 both failed on receipt/blob mismatch; this package makes the check factual.」；candidates 为空（未注入条目），故本回执无「采用/拒绝」可记——拒绝注入不是本会话决定，是主会话检索结果。
- project ledger: 无新增命中要求；generic library: 本次未注入（`docs/kit` 未读取、未改动）。
- 新增经验 1 条：见「本次发现」六字段 + `docs/engineering/experience/GEN-PF-EFF-05.md`（已按通用化口径改写，提案 only）。

## Findings

- 触发信号: 回执需要声明「与自身提交对象一致」的可校验事实，而文档无法内嵌自己的哈希
- 一句话结论: 密封必须外置——校验方比较 committed blob 与工作区 blob、以 committed 副本为权威；回执只声明外部对象（head/base/证据 blob），自指字段一律不设计
- 证据: F4/F5（未提交、漂移）与 blind-demo 同输入 exit 0→1；FACT-01..05 共 25 例新增测试先红后绿，全量 958/958
- 适用范围: 一切由版本库承载的交付回执/审计清单的机器可校验字段设计
- 失效条件: 校验方无 commit 库访问权，或回执可在密封后改动而不推进 HEAD（此时 blob 对账失明）
- 复核日期: 2027-03-04

## Decisions required

无

## 派单预算

- effective 60 + extension 25 分钟；primary cc-qwen38-flash（本会话）；fallback mimo-flash 未启用（无配额信号，未换道）。
- requireCommit: true / checkReturn: true / delivery.base: HEAD —— 已按「D1 实现+证据、D2 仅回执」两次本地提交满足，未 push。
- 实际分钟数未在本会话内记录（无计时器），如需核算以派发台账时间戳为准。

## 交付事实 (delivery facts)

```json
{
  "base": "de3e012d773ad2ec7a16f551958ea20c52e0d16b",
  "head": "9351465264f45bcdfc26ac8b79d92c4a9e22782d",
  "changedCount": 10,
  "commands": [
    { "command": "node --test tests/check-return-core.test.ts", "exitCode": 1, "total": 1, "passed": 0, "failed": 1 },
    { "command": "node --test tests/check-return-diff.test.ts", "exitCode": 1, "total": 19, "passed": 8, "failed": 11 },
    { "command": "node --test tests/check-return-core.test.ts", "exitCode": 0, "total": 37, "passed": 37, "failed": 0 },
    { "command": "node --test tests/check-return-diff.test.ts", "exitCode": 0, "total": 19, "passed": 19, "failed": 0 },
    { "command": "npm run typecheck", "exitCode": 0 },
    { "command": "npm run check", "exitCode": 0, "total": 958, "passed": 958, "failed": 0 }
  ],
  "evidence": [
    { "path": "docs/engineering/evidence/PF-EFF-05/C1.md", "blob": "c24b8ace8bf560d870bb2c80df96635bda3280e9" },
    { "path": "docs/engineering/evidence/PF-EFF-05/C2.md", "blob": "494ea42db3111ed3b9b2e69bbdd956f90cfe50b4" },
    { "path": "docs/engineering/evidence/PF-EFF-05/C3.md", "blob": "1de8e810d8495acf65cfa46c3a965fc34dad47b8" },
    { "path": "docs/engineering/evidence/PF-EFF-05/C4.md", "blob": "b90892767133d41995c7c73b40e938d0422aa81e" }
  ]
}
```
