---
title: 交付记录 · PF-CONTRACT-01-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor (auditor)
last_verified: 2026-12-05
verified_against: 9132354
---

# 交付记录 · PF-CONTRACT-01-FIX-AUD

## 一句话结果

独立审计 **ACCEPTED**：托管接收入口现在会在任何状态副作用之前执行 v1.1 派单封本校验，原始 P1 旁路在独立重放中已关闭，合法封本与旧的无封本包保持原有行为，修复未越过冻结边界；原审计列出的 6 项 P2 残余仍在本包范围之外。

## Review conclusion

ACCEPTED — C1–C4 均有独立重放的命令、退出码与原始日志；未验证项均为环境/流程边界，不影响本批结论。

## 逐条判据结论（Criterion coverage）

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 原始旁路已关闭：plan_version 漂移、已提交字节漂移均被 `dispatch` 与 `run --managed` 以 exit 2 拒绝，无 state/journal/attempt/sentinel，账本根逐字节不变；合法封本仍被接收并启动；旧无封本包仍被接收。 | **Met** | `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C1.md`；`logs/probe-prefix-321c7e5.log`、`logs/probe-postfix-HEAD.log`、`logs/original-bypass-prefix-321c7e5.log`、`logs/original-bypass-postfix-HEAD.log` |
| C2 单次字节快照且在全部副作用之前校验；仅追加一个换行即 `ManagedJobInputError`/exit 2，账本根不存在或逐字节不变；恢复已提交字节后通过。 | **Met** | `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C2.md`；`src/commands/managed-job.ts:544,550,563-569,635,640,646` |
| C3 独立跑全量质量门；check-return 以 `321c7e5` 为基线 errors=0；交付只改允许路径；审计未改产品代码、测试、夹具、任务包或 builder 回执。 | **Met** | `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C3.md`；`logs/gate-summary.log`、`logs/checkreturn-builder.log` |
| C4 边界复核：`src/cli.ts`、`dispatch.ts`、`run.ts`、`contract-seal.ts`、冻结 schema 与原始任务包未变；无第二托管接收入口；`ContractSealError` 映射为 `ManagedJobInputError`/exit 2；记录原审计的 P2 残余。 | **Met** | `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C4.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-CONTRACT-01-FIX-AUD.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/probe.mjs`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C1.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C2.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C3.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/C4.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/logs/gate-summary.log`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/logs/probe-prefix-321c7e5.log`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/logs/probe-postfix-HEAD.log`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/logs/original-bypass-prefix-321c7e5.log`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/logs/original-bypass-postfix-HEAD.log`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/logs/checkreturn-builder.log`

只读审计：以上全部是回执与证据文件；src/、tests/、夹具、builder 任务包/回执、冻结 schema 均未修改。

## 验证证据

环境：macOS arm64，Node `v24.14.1`；执行 HEAD `687b3e4`（交付提交 `9132354`，实现提交 `692d90b`；`9132354..687b3e4` 只新增本审计的任务包/任务书）。探针 `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/probe.mjs` 自建临时 Git 仓库与封本，只 spawn 真实 CLI，不 import `src/`。

### 先红（修复前快照 `git archive 321c7e5`，exit 1）

```text
$ node docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/probe.mjs \
    --cli=/tmp/pf-fix-audit/prefix-321c7e5/src/cli.ts --label=pre-fix-321c7e5
exit 1
PASS 11 / FAIL 9
FAIL A managed rejects plan_version divergence (exit 2, input error)
     :: {"status":0,...,"accepted":true,"launched":true,"pid":56385,...}
FAIL A managed rejection starts no executor
FAIL A managed rejection leaves ledger byte-identical
     :: {"beforeSha":"3132d5a3…","afterSha":"cf0014fa…","filesBefore":9,"filesAfter":17}
FAIL A2 managed rejects committed content divergence (exit 2, input error) :: {"status":0,...}
FAIL A2 managed rejection starts no executor
FAIL A2 managed rejection leaves ledger absent
FAIL B managed rejects worktree byte drift (exit 2, input error) :: {"status":0,...}
FAIL B managed drift rejection starts no executor
FAIL B managed drift rejection leaves ledger absent
```

同一快照上复用原审计复现器：`exit 0`，`bypassReproduced: true`，`managed.exitCode=0`、`executorSentinel=true`、journal 含 `job_submitted/plan_frozen/attempt_started/attempt_process_observed`。

### 后绿（HEAD `687b3e4`，exit 0）

```text
$ node docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/probe.mjs \
    --cli=/Applications/My_everything/dsh/project-flow/src/cli.ts --label=post-fix-HEAD
exit 0
PASS 20 / FAIL 0
PASS A managed rejects plan_version divergence (exit 2, input error)
     :: {"status":2,"body":{"ok":false,"error":{"code":"input",
         "message":"Seal plan_version must match dispatch_contract.plan_version 2.",...}}}
PASS A managed rejection starts no executor
PASS A managed rejection leaves ledger byte-identical
     :: {"beforeSha":"24382421…","afterSha":"24382421…","filesBefore":9,"filesAfter":9}
PASS A2 managed rejects committed content divergence (exit 2, input error)
     :: {"status":2,...,"message":"Seal task_package \"task.json\" sha256 does not match its projection.",...}}
PASS A2 managed rejection leaves ledger absent
PASS B managed rejects worktree byte drift (exit 2, input error)
     :: {"status":2,...,"message":"task_package \"task.json\" worktree bytes differ from the HEAD blob.",...}}
PASS B managed drift rejection leaves ledger absent
PASS B restoring committed bytes accepts the same package :: {"status":0,"body":{"accepted":true,...}}
PASS C valid sealed accepted+launched :: {"accepted":true,"launched":true,"state":"running",...}
PASS D legacy unsealed accepted, not launched, queued :: {"accepted":true,"launched":false,"state":"queued"}
```

同一 HEAD 上复用原审计复现器：`exit 1`，`bypassReproduced: false`，`managed.exitCode=2`、`executorSentinel=false`、无 journal 事件。

### 质量门（审计员独立执行）

| 命令 | Exit | 关键结果 |
|---|---|---|
| `node --test tests/managed-job-cli.test.ts` | 0 | `tests 25 / pass 25 / fail 0` |
| `npm run check` | 0 | `tests 1055 / pass 1055 / fail 0` |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| `npm run build` | 0 | `build-info：project-flow@0.1.0 687b3e47fbf2` |
| `git diff --check` | 0 | 无输出 |

### check-return（交付提交 `9132354`，基线 `321c7e5`）

在 `9132354` 的干净 clone 中执行（避免把本审计 setup 提交误算为 builder 改动）：

```text
$ node src/cli.ts check-return \
    --task=docs/engineering/tasks/PF-CONTRACT-01-FIX.task.json \
    --receipt=docs/engineering/tasks/交付-PF-CONTRACT-01-FIX.md \
    --base=321c7e5
[warning] CR-12 declared in ## 变更文件 but not actually changed:
  `docs/engineering/tasks/交付-PF-CONTRACT-01-FIX.md`
errors=0 warnings=1
exit=0
```

该唯一 warning 是回执载体被 `readActualChangedPaths` 排除所致（`src/commands/check-return.ts:355-357`），builder 回执已记录同一提示；`errors=0`。

### 变更范围

`git diff --name-only 321c7e5..9132354` 的 9 个路径全部在 builder `allowed_paths` 内，无 `forbidden_paths`；`git diff --name-only 9132354..HEAD` 只有本审计任务包与任务书。审计只写 `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/**` 与本回执。

## 未验证

- 只在 macOS arm64 / Node `v24.14.1` 执行；Windows/Linux 实机未跑。
- 封本与批准流程由探针在临时 Git 仓库合成；未使用真实批准人、真实外部封本或封本轮换流程，也未在真实用户仓库回放“已提交但工作区脏”的行为变化。
- 并发托管接收（两个进程同时接收同一封本包）未在本审计重放；这是既有 ledger 语义，本包未改。
- `flow job start/recover` 的恢复路径不重新校验封本（只消费已冻结 plan）；本审计只覆盖接收入口，未演练恢复路径。
- 原审计 R1（同版本换封本无 append-only 历史）、R2（非任务资产的 worktree 脏字节不在封本内）、R3（角色卡/playbook 未绑封本）、R4（run 事后 check-return 重读任务路径）、R5（批准/探针身份是声明而非密码学身份）、R6（恢复路径不复验封本）仍未验证/未解决，属冻结机制的既有 P2 残留。
- 正式 `gate`、审计评分与批次裁决属 lead 职责，本次未执行（也不得由 auditor 执行）。
- 本回执与证据文件尚未提交；审计角色只读，未执行 `git add/commit`。

## 本次发现

无新增

## Findings

- **P0:** 无。
- **P1:** 无。原始 P1（`run --managed` 跳过封本校验）在独立重放中已关闭（红/绿见上）。
- **P2（继承自原审计，非本修复引入，仍开放）：**
  - **R1** — `src/core/contract-seal.ts:212-239` 只比较当前快照，未观察历史；同 `plan_version` 换封本仍可被接收。影响：无法证明“版本只增不减”。建议：外部 append-only 批准/封本日志（原审计 C3 §3）。
  - **R2** — `src/core/contract-seal.ts:235-239` 非任务资产只绑定 `HEAD` blob；worktree 中的 `gate.json`/脚本/夹具脏字节不使封本失效。托管入口会接受这样的包；前台 `run` 在该脏 worktree 执行，`--managed --cmd` 则在 `delivery.base`/HEAD 的独立 worktree 执行（`createWorktree`，`src/commands/managed-job.ts:712-720`），两种情况下脏的非任务字节都在封本之外。建议：启动前对非任务资产做 worktree 字节校验或拒绝脏树（原审计 C3 §4）。
  - **R3** — `src/commands/dispatch.ts` 在封本校验之后才读取角色卡/playbook（未改）；这些内容不是必需封本资产。影响：改 playbook 可改变 prompt 而不使封本失效。建议：按需把 role card/playbook 纳入 `script/config` 资产（原审计 C3 §7.1）。
  - **R4** — `src/commands/run.ts` 的事后 `check-return` 会重读任务路径（未改）。影响：验收阶段读取的字节可能不同于接收时。建议：把验证过的快照传给事后检查（原审计 C3 §7.2）。
  - **R5** — 批准人/保管人字段是声明字符串，不是密码学身份（schema §7）。影响：无法证明“谁真的批准/交接”。建议：外部签名或流程审计（原审计 C3 §7.5）。
  - **R6** — `flow job start/recover` 消费已冻结 plan，不重新校验封本（`src/cli.ts:1066-1073`）。影响：不是接收入口旁路，但恢复阶段无封本复核。建议：作为独立任务评估（原审计 C3 §7.4）。

**结论：** 本修复未新增 P0/P1/P2 缺陷；P2 均为原审计已记录、且不在本包 `non_goals` 范围内的机制限制。

## 自决记录

- 不用 builder 的测试输出作为证据：自建 `probe.mjs`（不 import `src/`），先对 `git archive 321c7e5` 跑红，再对 HEAD 跑绿；红/绿使用同一探针、同一 fixture。
- 预修复快照用 `git archive 321c7e5` 解包（字节与提交一致），不是临时改代码的副本；执行器只 spawn 真实 CLI。
- check-return 在 `9132354` 的干净 clone 中跑，以免把 `687b3e4`（本审计 setup）算进 builder 的 CR-12/CR-04 差异；clone 字节即交付提交字节。
- `## 变更文件` 列出全部证据文件，而不是只列回执：C1–C4 明确要求 `docs/engineering/evidence/PF-CONTRACT-01-FIX-AUD/` 下的证据文件，且 `check-return` 的 CR-12 会把未声明的实际新增文件判错；这些文件都在 `allowed_paths` 内，未触碰任何产品/测试/任务包。
- 审计角色只读，未执行 `git add/commit`；由 lead 按交付流程提交本回执与证据。

## 需要人工复核

1. **正式 gate 与审计评分**：lead 需在最终 HEAD 上运行 `gate`（auditor 禁止执行），并决定批次裁决与评分。
2. **行为变化确认**：已提交但工作区字节与 `HEAD` 不一致的 sealed 包，现在会在托管入口 exit 2。这是 schema §5 的要求（原审计 C3 §1 的 `worktree bytes differ`）；请 lead 确认这是期望语义，若要允许未提交 sealed 包必须先改冻结规范。
3. **P2 残余取舍**：R1–R6 是否接受为批次已知风险，或另开任务收敛。
4. **提交**：本回执与证据尚未提交；请 lead 按流程 stage/commit（不要 push；auditor 未执行 commit）。
5. **利益冲突**：无；auditor 未参与 `PF-CONTRACT-01-FIX` 的实现。

## 经验系统交付检查

- **采用**：`LESSON-GEN-003`（独立复核实际结果）。本审计没有复用 builder 的测试结论，而是对修复前/后两个字节快照重放同一独立探针，并保留红/绿原始日志。
- **未采用**：任务包 `experience.rejected` 为空；项目台账与通用库在派单任务书中无额外候选。
- **新增**：无新增。本轮只复用既有方法，未提出新的通用规则。

## 需要决定

无
