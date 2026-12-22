---
title: 交付记录 · PF-RUN-CONTINUE-01 离线续写决策核心
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder
last_verified: 2026-12-22
verified_against: cf89ba85ccb04005f604f6a0d47148e1ff32ec2f
---

# PF-RUN-CONTINUE-01 交付记录

## 一句话结果
新增离线纯分类/续写决策核心 `src/core/run-continue.ts`、独立只读 CLI `src/tools/run-continue.ts` 与 42 条离线测试；不触碰 runner/CLI 入口，不运行真实模型，不能宣称已有真实同会话续写。

## 变更文件
- `src/core/run-continue.ts`
- `src/tools/run-continue.ts`
- `tests/run-continue.test.ts`
- `docs/engineering/evidence/PF-RUN-CONTINUE-01/C1.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-01/C2.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-01/C3.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-01/C4.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-01/C5.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-01/C6.md`
- `docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md`

## 逐条判据结论
| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过：实查 run.ts 270–281/752–763/808–815/836–851 与 models.ts:483，普通 runner 永远 fresh invocation、FLOW_SESSION_ID 仅入账；run.ts 无 role-session 引用；`git diff S -- src/commands/run.ts src/cli.ts` 为空；诚实边界已写 | `docs/engineering/evidence/PF-RUN-CONTINUE-01/C1.md` |
| C2 | 通过：十类分类逐一构造，显式 schema/校验器，缺字段/类型错/未知枚举/矛盾 fail closed，quota/auth/timeout/硬帽优先于截断 | `docs/engineering/evidence/PF-RUN-CONTINUE-01/C2.md` |
| C3 | 通过：仅 output_truncated + 无信号 + sessionId 非空相等 + caps/usage 已知且严格小于 + continuationCount<max 时 continue_same_session；sampleId/attemptId/sessionId 原值、次数+1、用量加总、caps 不变、记录原因与上限、nextState 可再判；其余全 stop | `docs/engineering/evidence/PF-RUN-CONTINUE-01/C3.md` |
| C4 | 通过：quota/auth/timeout/budget（含等于 cap、budgetGate denied、任一硬帽、未知 budget gate）立即 stop 且粘滞；haltState 不覆盖旧锁存；无 reset/recharge/retry/换模型路径；每个错误与截断共存及重复调用均有测试 | `docs/engineering/evidence/PF-RUN-CONTINUE-01/C4.md` |
| C5 | 通过：独立 CLI `decide --state= --observation= --json` 合法 exit 0 且字段齐全、nextState 仅 continue；schema 错 exit 2 无 stack 不写文件；工具只读/只打印 JSON/不 spawn/不写账本/不联网；42 用例全过；typecheck/docs:check/task validate 均 exit 0；全量 `npm run check` 见验证证据 | `docs/engineering/evidence/PF-RUN-CONTINUE-01/C5.md` |
| C6 | 通过：相对 S 仅新增 allowed_paths 内普通文件，`git diff --check S` 空，`git diff S -- run.ts src/cli.ts` 空，无新依赖/符号链接；task validate exit 0；实现提交 I=cf89ba85ccb04005f604f6a0d47148e1ff32ec2f，证据/回执随后的本地交付提交；未 push/未 gate | `docs/engineering/evidence/PF-RUN-CONTINUE-01/C6.md` |

## 验证证据

### 先红后绿（真实先后运行，cwd=worktree 根）

红（实现 `src/core/run-continue.ts` 尚缺时运行 `node --test tests/run-continue.test.ts`，exit 1）：

```
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../src/core/run-continue.ts' imported from '.../tests/run-continue.test.ts'
✖ tests/run-continue.test.ts (199.343916ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1
RED_EXIT=1
```

绿（同一命令，实现后，exit 0）：

```
$ node --test tests/run-continue.test.ts
ℹ tests 42
ℹ suites 0
ℹ pass 42
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
GREEN_EXIT=0
```

### 定向与静态检查

| 命令 | exit | 关键输出 |
|---|---|---|
| `node --test tests/run-continue.test.ts` | 0 | tests 42 / pass 42 / fail 0 |
| `npm run typecheck` | 0 | `tsc --noEmit` 无输出错误 |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json --json` | 0 | `ok:true`，`errors:[]`，`warnings:[]` |
| `git diff S -- src/commands/run.ts src/cli.ts` | 0 | 空 |
| `git diff --check S` | 0 | 空 |

### 全量 `npm run check`（未取得通过 / 未验证）

1. 第一次全量（日志 `/tmp/pf-rc-check.log`）退出码 1：`tests 2096 / pass 2092 / fail 4 / cancelled 0 / skipped 0 / todo 0`；4 个失败项均为时序/性能敏感项：`tests/managed-job-cli.test.ts` 的 M2 takeover 与 M4 restart recovery、`tests/perf.test.ts` 的 P1 perf（2s）、`tests/run.test.ts` 的 PF-RUN-TIMEOUT-01（timed-out executor exits 0）。当时三个并发 `npm run check` 使 load 升至 227，lead 判定为并发负载导致的误红、非本包代码问题并终止了并发进程组。
2. 第二次全量被 lead 以 SIGTERM 终止（无退出码、无汇总）；此后按 lead 指示不再重试全量，等待 lead 独占、全权限在最终 HEAD 上代跑 `npm run check`。

定向结果：`node --test tests/run-continue.test.ts`（42 pass / 0 fail）、`npm run typecheck`、`npm run docs:check`、`node src/cli.ts task validate ...`、`git diff --check S` 均 exit 0。

## 未验证
1. 全量 `npm run check` 未取得通过：第一次全量 exit 1（tests 2096 / pass 2092 / fail 4），失败项为 `tests/managed-job-cli.test.ts` 的 M2 takeover、M4 restart recovery，`tests/perf.test.ts` 的 P1 perf（2s），`tests/run.test.ts` 的 PF-RUN-TIMEOUT-01；当时三个并发 full check 令 load 升至 227，lead 判定为并发负载导致的误红、非本包代码问题并终止并发进程组。第二次全量被 lead 以 SIGTERM 终止（无汇总）。按 lead 指示不再重试，等待 lead 独占、全权限在最终 HEAD 上代跑。
2. 本包明确不运行真实模型/供应商/网络/凭据，不执行真实同会话续写，也不接 `src/commands/run.ts`、`src/cli.ts` 或任何 dispatch 入口；真实续跑能力、真实观测字段来源与后续接线留给后续任务，不在本包验收范围。

## 自决记录
- 预检：范围仅 allowed_paths，task JSON/任务书/runner/role-session/旧证据只读；副作用仅新增文件与本地提交，不 push/不 gate；纯函数无写副作用且幂等；拒绝路径覆盖坏 JSON/文件找不到/未知选项/未知子命令/类型错/未知枚举；红线未触。
- 决策：核心只接受显式观察字段与状态，不推断缺省值；校验失败统一返回 unknown/stop reason UNKNOWN，不抛异常；影响：未知输入 fail closed，调用方需提供完整字段。
- 决策：`haltState` 只做锁存且不覆盖已有锁存；无 reset/recharge 入口；影响：停止粘滞仅靠状态字段，无法通过重复 classify 解锁。
- 决策：测试用离线本地 fake stream 与临时目录，不 spawn 真/假 executor（CLI 测试只 spawn 自己的只读 CLI 进程）；影响：全套离线、无网络。

## 需要人工复核
无。

## 需要决定
- needs: lead
- blocking: true
- question: 请 lead 独占全权限在本 worktree 最终 HEAD（受测实现提交 cf89ba85ccb04005f604f6a0d47148e1ff32ec2f + 本回执/证据交付提交，以 git rev-parse HEAD 为准）上代跑 `npm run check` 并回传退出码与汇总。
- options: A) lead 独占、全权限在最终 HEAD 运行 `npm run check` 并回传结果；B) 保持未验证不以此收口。
- recommendation: A：先由 lead 独占跑全量，通过后通知我最小更新 C5/回执再提交。
- consequence: 全量通过前本包保持 DONE_WITH_UNVERIFIED；若全量出现本包相关失败则返工，无关基线失败由 lead 记录例外。

## 经验系统交付检查
- adopted L-001（project，纯函数）：核心与独立 CLI 共用同一 `decide()`，并以 `C5: CLI and core agree on the same valid inputs and the same continue sequence` 一致性测试锁住同一输入序列的 action/reason/nextState。
- adopted L-002（project，纯函数）：判据集中于接受 unknown 的共享纯函数，缺 usage/完成/上限证明一律 unknown 或 CAP_UNKNOWN + stop，正反用例同时锁定。
- not adopted OP-001（不管理用户级共享状态/合并脱敏；本包只做内存纯决策）。
- not adopted OP-002（不新增依赖 stderr 的 warning）。
- not adopted OP-003（不安装 git hook、不涉及 linked worktree 路径逻辑）。
- not adopted OP-006（doc_impact 核对由现有 check-return 管，本包只有 note）。
- not adopted OP-007（dev-server HMR 与续写决策无关）。
- new：无新增；详见 `## 本次发现`。

## 本次发现
无新增
