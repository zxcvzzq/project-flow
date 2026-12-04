---
title: 交付记录 · PF-EFF-03
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder（PF-EFF-03 派单施工子会话）
last_verified: 2026-12-04
verified_against: 69cd6bb（批次基线；实现与本回执随本批提交交付）
risk: L2
---

# 交付记录：PF-EFF-03 one scope and preflight path matcher

## 一句话结果

check-return 规则匹配与 delivery 提交范围匹配现在共用 `src/core/glob.ts` 里唯一导出的
声明 matcher（精确路径、`<dir>/**`、`<dir>/*`、段内后缀 `*` 四类形态）；delivery 私有
`pathMatches` 与旧自由 glob 引擎已删除，中间通配（`tool*.ts`、
`sql/*_validation_trials.sql` 等）在两个入口都会在匹配/执行任何 git 命令之前被拒绝并逐字
点名声明原文；跨入口一致性表 + R5A/R3 回归 + 各形态正例共 18 条新用例锁住契约，全量
951/951 绿，typecheck 0，run/dispatch/gate/cli/任务包零改动。

## 变更文件

- `src/core/glob.ts`
- `src/core/rules.ts`
- `src/core/delivery.ts`
- `tests/glob.test.ts`
- `tests/delivery.test.ts`
- `tests/check-return-core.test.ts`
- `docs/engineering/evidence/PF-EFF-03/C1.md`
- `docs/engineering/evidence/PF-EFF-03/C2.md`
- `docs/engineering/evidence/PF-EFF-03/C3.md`
- `docs/engineering/evidence/PF-EFF-03/C4.md`
- `docs/engineering/evidence/PF-EFF-03/probe-before.mjs`
- `docs/engineering/evidence/PF-EFF-03/probe-after.mjs`
- `docs/engineering/evidence/PF-EFF-03/e2e-middle-wildcard/task.json`
- `docs/engineering/evidence/PF-EFF-03/e2e-middle-wildcard/receipt.md`
- `docs/engineering/experience/GEN-PF-EFF-03.md`

本回执自身（docs/engineering/tasks/交付-PF-EFF-03.md）随同一提交进入仓库，但不列入上面的声明：
check-return 计算实际改动时会自动排除回执，声明它会得到一条必现的 CR-12 假告警（沿用本仓库既有回执惯例）。
任务包与任务书已在批次基线 69cd6bb 提交内，不属于本批实际改动。

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 通过：`matchPathDeclaration`/`matchesAny` 是 production 代码里唯一的路径声明匹配实现；rules.ts（CR-04/CR-12）与 delivery.ts（提交范围）都只经由它；delivery 私有 `pathMatches` 与 glob 正则引擎已删。grep 证明无第二实现（`docs/engineering/evidence/PF-EFF-03/C1.md`） | `docs/engineering/evidence/PF-EFF-03/C1.md` |
| C2 | 通过：中间通配在 matcher 层抛错点名声明、在 check-return CR-04/CR-12 层报 error 点名声明、在 delivery 层先于任何 git 执行短路返回并点名声明；命令级 exit 1 实跑与统一前后行为对照见证据；仍不支持的声明形态逐条列名 | `docs/engineering/evidence/PF-EFF-03/C2.md` |
| C3 | 通过：R5A `tool*.ts` 与 R3 `sql/*_validation_trials.sql` 各锁 2 条回归（matcher + delivery 真实 git 提交），精确/`/**`/`/*`/后缀 `*` 正例齐备，9 行声明×路径表在 rules 与 delivery 两入口逐行断言同一三态结论；先红在旧基线 worktree 实跑（6 fail），后绿全过 | `docs/engineering/evidence/PF-EFF-03/C3.md` |
| C4 | 通过：typecheck exit 0；`npm run check` exit 0，951/951（≥933/933 基线）；run/dispatch/gate/cli 及全部 forbidden 路径零改动（`git diff --name-only 69cd6bb` 佐证）；check-return 对冻结基线 errors=0（见下） | `docs/engineering/evidence/PF-EFF-03/C4.md` |

## 验证证据

先红（新测试写在旧实现上；临时 detached worktree `git worktree add --detach <tmp> HEAD` 复制入三个测试文件）：

- `node --test tests/glob.test.ts tests/delivery.test.ts tests/check-return-core.test.ts` → **exit 1**，
  `tests 11 / pass 5 / fail 6`：R5A、R3、支持形态正例、跨-entry 一致性四条全红（旧 delivery 对
  `tool*.ts` 报误导性 "Commit contains extra path outside allowed_paths"，`src/config*` 在 delivery
  跨 `/` 而 rules 不跨），两个新文件加载失败（旧 glob.ts 无导出）。
- 统一前行为探针 `node docs/engineering/evidence/PF-EFF-03/probe-before.mjs` → exit 0，输出证明
  两 matcher 分叉：`matchGlob("tool*.ts","toolfoo.ts") = true` vs delivery
  `{"ok":false,...,"message":"Commit contains extra path outside allowed_paths: toolfoo.ts"}`。

后绿（实现后同一批命令）：

- `node --test tests/glob.test.ts` → **exit 0**，`tests 10 / pass 10 / fail 0`。
- `node --test tests/delivery.test.ts` → **exit 0**，`tests 9 / pass 9 / fail 0`（含 9 行跨入口表）。
- `node --test tests/check-return-core.test.ts` → **exit 0**，`tests 29 / pass 29 / fail 0`。
- `npm run typecheck` → **exit 0**；`npm run check` → **exit 0**，`tests 951 / pass 951 / fail 0`。
- `node docs/engineering/evidence/PF-EFF-03/probe-after.mjs` → **exit 0**：两入口对
  `tool*.ts`、`sql/*_validation_trials.sql` 均判 rejected 且报错点名声明，`src/**` 均判 covered。
- 命令级拒绝：`node src/cli.ts check-return --task=docs/engineering/evidence/PF-EFF-03/e2e-middle-wildcard/task.json --receipt=docs/engineering/evidence/PF-EFF-03/e2e-middle-wildcard/receipt.md`
  → **exit 1**，`[error] CR-04 unsupported path declaration in allowed_paths: `tool*.ts``，errors=1。
- 本回执自检：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-03.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-03.md --base=69cd6bb` → **exit 0**，errors=0（输出原文见本段末尾）。
- 无第二 matcher：`grep -rn "pathMatches\|globToRegExp" src/ | grep -v core/glob.ts` → exit 1（无匹配）。

check-return 自检原始输出（工作区，提交前；`--base=69cd6bb` 为批次冻结基线）：

```console
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-03.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-03.md --base=69cd6bb
check-return: passed (no formal issues).
errors=0 warnings=0
CR-03 (evidence grading) and CR-10 (separate advice from conclusion) are not in v0.1; a human samples for them.
EXIT=0
```

## 未验证

- `flow run`/`flow dispatch` 在启动执行器**之前**调用 preflight 的接线属 PF-EFF-06（命令文件在本任务 forbidden_paths）；本包只落了 core 侧导出（`findUnsupportedPathDeclarations`）与两个入口内部的先校验后执行。启动前拦截的端到端未实测。
- 历史批次（R5A/R3 原始任务树，不在本 worktree）未用原始数据回放；回归用的是任务书给出的同形态声明样例。
- 未跑外部执行器全链路（`flow run --task` + gate + push guardrail）；仅按判据完成测试与 check-return 自检，gate 属主会话。
- `?`/中间 `**` 从"可用"改为"拒绝"对本仓库历史文档/回执的实际影响未逐一回放（本仓库现存 task 包已 grep，无该形态在 allowed/forbidden 中；其它仓库的历史包未查）。

## 自决记录

- 后缀 `*` 语义取"段内不跨 `/`"（rules 侧旧语义），放弃 delivery 旧的跨目录前缀匹配：更严格、与"一个 matcher"的直觉一致；影响面经 grep 确认无现存声明依赖跨目录后缀。
- `<dir>/**` 匹配目录自身（delivery 旧 superset 语义），对文件路径输入与旧 rules 语义等价。
- CR-04 在任务包声明非法时早退（只点名声明、不再逐文件报越界）：作用域不可判定时逐条"not in allowed_paths"是噪音；错误仍是 blocking error。
- CR-12 告警循环比对方向改为"声明模式 → 实际路径"（旧代码方向相反，导致 `src/**` 声明必出假告警、与 delivery 结论分叉）；属统一 matcher 的必然修复，非行为扩权。
- delivery 预检短路复用 `invalid_commit` 枚举值 + 明确文案"Commit scope check not run: unsupported path declaration ..."：不扩 `DeliveryFailure` union、不动 forbidden 的命令层消费代码。
- `npm install`（typecheck 需要 devDeps）曾触碰 `package-lock.json`（不在 allowed_paths），提交前已 `git restore` 还原，交付 diff 不含它。

## 需要人工复核

- 语义收紧确认：`src/*.ts`、`tests/**/x.ts`、`?`、`**` 裸声明从"部分入口隐式可用"变为"两个入口一律拒绝"。本仓库现存 task 包已检查无此形态；主会话若掌握其它批次用过这类声明，需要评估历史回执复核口径。
- PF-EFF-06 接线点确认：run/dispatch 应在启动执行器前调用 `findUnsupportedPathDeclarations` 并以 exit 2 停止（消息点名声明）；本包已备好 API 与测试样例。
- `docs/engineering/experience/GEN-PF-EFF-03.md` 为脱敏通用候选，是否进 `lesson add`/promote 由主会话决定。

## 经验系统交付检查

- 采纳：L-001（project ledger，"同一输入跑两个入口并用测试锁住"）。采纳结果：交付的跨入口一致性表（9 行 × rules/delivery 双跑、三态断言）即按此做法构建，正是它暴露了 CR-12 告警方向反转与后缀 `*` 跨目录两处旧分叉；采纳后测试 951/951 绿。
- 未采纳：无（任务包 candidates 仅 L-001 一条）。
- 新增：1 条通用候选 `docs/engineering/experience/GEN-PF-EFF-03.md`（受限声明语法 + 副作用前 fail-fast + 三态跨入口表），已按脱敏要求改写；未改 `docs/kit`。operator/project 台账由主会话 `lesson add` 决定，本回执不代写。
- 检索记录：operator ledger: no match；project ledger: L-001 命中（随任务包注入）；通用库: no match（沿用任务包 experience.note 的三源结论）。

## 本次发现

- 触发信号：同一作用域声明在回执检查按通配通过、在提交范围检查被当字面路径报"超出允许范围"，两入口结论互相矛盾
- 一句话结论：路径声明语法收敛为受限四类形态并共享单一 matcher，未列形态在副作用前报错点名声明；跨入口用三态表（覆盖/越界/拒绝）锁一致而不是布尔断言
- 证据：统一前探针实测分叉（C2.md），统一后 9 行声明×路径表两入口逐行同结论、R5A/R3 各双入口回归全绿（tests 951/951，exit 0）
- 适用范围：任何"声明式范围 + 多消费者"的门禁场景（文件作用域、权限前缀、CI 路径过滤）
- 失效条件：需要完整 glob/正则表达力并统一依赖标准 glob 库时；或声明只有单一消费者时
- 复核日期：2027-03-04

## 需要决定

无
