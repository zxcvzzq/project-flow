# C6 独立证据 · 写集、回执、机械检查与独立结论

## 写集（在 D worktree 只读执行）

命令：`git -c core.quotePath=false diff --name-status --no-renames ab1b87087837b06501fe323f6a2ffdcd9870467a 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`（cwd=D）。

- 共 23 行：`A` 22 个新文件 + `M src/cli.ts`。其中源码/测试：`src/core/dual-seat.ts`(A)、`src/commands/dual-seat.ts`(A)、`src/cli.ts`(M)、`tests/dual-seat.test.ts`(A)；其余 19 个为 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/*` 与 `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md`。全部落在原 PF-DUAL-SEAT-WORKFLOW-01 task 的 allowed_paths 内；非允许路径过滤（grep -vE）无输出（exit1 表示无匹配）。
- 单父 S：`git rev-parse D^` = `ab1b87087837b06501fe323f6a2ffdcd9870467a`；`git rev-list --count S..D` = 1；D tree=`f35d86cad16dd64ee7ecd7a7d16488dd4a574fcc`。D worktree 审前 `git status --porcelain` 0 行。
- `git diff --check S D` exit0；`git diff --numstat` 无 `-`（无二进制）；`git diff --summary` 全为 `create mode 100644`（cli.ts 仍 100755，未改权限）；无符号链接、无新依赖（未触 package.json/package-lock.json/models*.json/旧任务/评审/账本/计划/配置）。
- `src/cli.ts` diff（12 行）：新增 `runDualSeat/DUAL_SEAT_USAGE` import、usage 3 行、`help dual-seat` 分支、`case 'dual-seat'` 注册、错误 usage 映射；无其它逻辑更改。未改 `src/commands/run.ts`、`src/commands/dispatch.ts`、`src/commands/check-return.ts`、role-view/loop/planner/budget/evidence core。

## D 回执复核

`docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md`（D 版本）：
- front matter：`doc_type: delivery_receipt`、`status: READY_FOR_REVIEW`（不是 ACCEPTED）、`owner: builder-dual-seat-workflow-01`、`last_verified: 2026-12-23`、`verified_against: ab1b87087837b06501fe323f6a2ffdcd9870467a`。
- 十节结构齐：一句话结果、变更文件、逐条判据结论（C1–C6 均写“已实现（待独立审计）”而非 ACCEPTED）、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。
- 未验证如实列真实模型/真实 executor、runEvidence 分支、OS 沙箱、并发/重试、预算/签名/账单/面板、非 macOS、旧行为回归由既有测试覆盖；不称真实模型验收。
- 自决记录说明：state 每次持久化含 seatsBySeatId、usageSummary 未知表示、builder 成功后独立复核 workdir/HEAD、--models 透传与 runTask 抛错映射、本地 commit 不 push/gate/merge。需要人工复核点名 status failed exit0、usage 未知表示、真实模型另派。
- 经验：采纳 OP-008/L-001，拒绝 OP-012/003/006，本次发现“无新增”；不新增 GEN-*。

## 机械检查（D worktree，独立实跑）

`task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json --json` → exit0，`ok:true`，`errors:[]`，`warnings:[]`（`raw/c6-aud-task-validate.json`）。

`node src/tools/receipt-helper.ts check --task=… --receipt=… --json` → exit0，`ok:true`，`findings:[]`（`raw/c6-aud-receipt-helper.json`；其 scopeNote 声明只做机械预检）。

`node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md --base=ab1b87087837b06501fe323f6a2ffdcd9870467a --json` → exit0，`ok:true`，`summary:{errors:0,warnings:1}`；唯一 finding 是 CR-12 warning：回执自身在 `## 变更文件` 声明但按规则不计实际 diff（`raw/c6-aud-check-return.json`）。

## 逐条判据与结论（仅供 lead）

| Criterion | Verdict | 依据 |
|---|---|---|
| C1 入口/plan/旧行为 | met | C1 证据：帮助、15+15 负例 exit2 无 state 无进程无 stack、dry-run/status 只读、--models 透传与默认、main vs D 旧命令对比一致 |
| C2 预检/隔离/交接 | **not met** | F1（P1）：合法无 estimate 的 auditor/reviewer task + writable executor → 双席 exit0 completed 且 reviewer 实际执行；有 estimate 时才是 reviewer_readonly_gate。其余预检/clone/baseline/稳定 code 均独立通过 |
| C3 顺序/状态/结论 | met | runTask 只调用两次、状态原子与顺序（250 次观察 0 解析错误）、退出码、重跑拒绝、三选一结论与失败码独立实测 |
| C4 身份/用量/证据 | met（runEvidence 分支未验证） | 两结果文件真实完整、哈希重算一致、runId/seat/task/receipt 独立、usage 未知为 null 非 0、builder 前后不变 |
| C5 测试/红绿/回归 | met（附覆盖缺口） | 26 个独立测试全过、定向 113/113、typecheck/docs:check、独占全量见 C5；但 readonly gate 测试未覆盖无 estimate 形态（随 F1） |
| C6 写集/回执/检查 | met | 23 路径全 allowed、单父 S、无依赖/符号链接/二进制、validate/helper/check-return exit0；回执 READY_FOR_REVIEW |

## 结论

**CHANGES_REQUESTED** —— 原 C2（审计判据）的核心可观测“writable executor 被现有只读 gate 拒绝且 reviewer 未执行”存在 P1 反例：无 estimate 的合法 auditor/reviewer 任务会绕过 runTask 的只读资格检查，双席 exit0 completed 且 writable reviewer executor 已执行（F1）。C1/C3/C4/C6 有独立证据；C5 测试与全量通过但缺该形态覆盖。修复并补充测试后需复审。结论仅供 lead，不自行 gate/后续。
