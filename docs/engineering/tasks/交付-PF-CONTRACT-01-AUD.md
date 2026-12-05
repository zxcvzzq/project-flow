---
title: 交付 · PF-CONTRACT-01-AUD 独立审计：派单契约封本
doc_type: delivery_receipt
status: AUDITED
owner: external-executor (auditor)
last_verified: 2026-12-05
verified_against: df9446ecf844bcccdbc5b3936f9e0916d2662988
---

# PF-CONTRACT-01-AUD 独立审计回执

## Review conclusion

CHANGES_REQUESTED —— C1–C4 的独立重跑全部完成（独立生成封本、36 项正反例矩阵、legacy 逐字对照、快照竞态、全量检查与回执对照均绿），但发现一个可复现的 P1 边界绕过：`flow run --managed` 对同一份被前台 `dispatch` 以 exit 2 拒绝的已提交封本任务包仍以 exit 0 接收、写入 `job_submitted/plan_frozen/attempt_started` 并启动执行器，违反 schema §5“`flow run` 在启动执行器、写台账之前重算校验”。另有 5 项 P2 残余（后台 check-return 重读任务包、role card/skill 未纳入封本、同版本换封本、工作区脏资产、必需资产路径硬编码）。请 lead 先裁决 `--managed` 是否属于冻结范围；若属于，F1 阻塞本批。

## 一句话结果

独立重建封本并重放完整篡改矩阵后，dispatch 与前台 runTask 的封本闸门通过；`flow run --managed` 绕过该闸门，结论 CHANGES_REQUESTED。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 封本重建与逐元素篡改 | 达成：从 64 个零的占位指针独立生成封本；合法封本派单成功，task_package 投影、criteria、gate/package/plan/script/config/test/fixture、探针字节、author/custodian、probe_ids、protected_paths、allowed_paths 重叠、角色缺失、task_id/approval_ref/schema/plan_version、仓内/符号链接/缺失/BOM/原始哈希、工作区/HEAD 不一致共 31 个拒绝用例全部 exit 2，且无 prompt/--out/执行器哨兵/台账；升版保留旧封本/旧提示词/旧提交，旧封本拒绝、新封本通过 | `docs/engineering/evidence/PF-CONTRACT-01-AUD/C1.md` |
| C2 legacy 逐字兼容与已校验快照 | 达成：两个无封本任务包的 prompt/stderr/stdout 与 `cf220c4` 逐字相同；`run --dry-run` stdout/stderr 相同；git wrapper 确定性竞态证明 dispatch 与 run 均用已校验快照渲染/执行，注入的新 objective 未进入 8,796 字节提示词；工作区已变更的封本包在 `--out` 前被拒绝。P2：run 的 post-run check-return 仍按路径重读任务包 | `docs/engineering/evidence/PF-CONTRACT-01-AUD/C2.md` |
| C3 边界与绕过审查 | 达成（审查完成，并发现 P1）：seal 必须是仓库外普通文件、原始字节哈希、HEAD blob、角色、criteria 规范哈希、探针角色/保护路径/写集不相交均独立复核；仅 `seal_sha256` 被排除出投影；同版本换封本与脏工作区资产可接受（P2 限制）；`flow run --managed` 绕过封本校验并启动执行器（P1） | `docs/engineering/evidence/PF-CONTRACT-01-AUD/C3.md` |
| C4 全量闸门与交付范围 | 达成：`contract-seal` 16/16、`npm run check` 1052/1052、`docs:check`、`build`、`git diff --check` 均 exit 0；builder 回执在 `df9446e` + base `cf220c4` 下 check-return `errors: 0`；builder 交付 11 个路径全部在 allowed_paths、无 forbidden；审计未改产品/测试/夹具/任务包/回执 | `docs/engineering/evidence/PF-CONTRACT-01-AUD/C4.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-CONTRACT-01-AUD.md`
- `docs/engineering/evidence/PF-CONTRACT-01-AUD/C1.md`
- `docs/engineering/evidence/PF-CONTRACT-01-AUD/C2.md`
- `docs/engineering/evidence/PF-CONTRACT-01-AUD/C3.md`
- `docs/engineering/evidence/PF-CONTRACT-01-AUD/C4.md`
- `docs/engineering/evidence/PF-CONTRACT-01-AUD/harness.mjs`
- `docs/engineering/evidence/PF-CONTRACT-01-AUD/race.mjs`
- `docs/engineering/evidence/PF-CONTRACT-01-AUD/managed-bypass.mjs`
- `docs/engineering/experience/GEN-PF-CONTRACT-01-AUD.md`

以上 9 个路径均在本审计任务 allowed_paths 内；未声明任何 lead setup 文件、产品、测试、夹具、任务包或 builder 回执路径。

## 验证证据

### 1. 先红后绿：独立 harness 对旧基线与当前实现

先红。用 `git archive cf220c4` 导出无封本实现，跑同一套独立夹具：

```text
$ node docs/engineering/evidence/PF-CONTRACT-01-AUD/harness.mjs \
    --cli=/tmp/pf-audit/base/src/cli.ts --label=base-cf220c4
"label": "base-cf220c4", "checks": 36, "failed": 31
→ exit 1
```

31 个失败正是需要封本闸门的篡改用例：旧实现忽略 `dispatch_contract`，全部以
`dispatch=0` 接受并写出 prompt；5 个通过项是本来就应通过的 legit/算术用例。

后绿。同一 harness 对当前 HEAD：

```text
$ node docs/engineering/evidence/PF-CONTRACT-01-AUD/harness.mjs \
    --cli=src/cli.ts --label=current
"label": "current", "checks": 36, "failed": 0
→ exit 0
```

36/36 通过：合法封本 exit 0；31 个拒绝用例 dispatch exit 2、run exit 2、stdout 为空、
`--out` 不存在、执行器哨兵不存在、`FLOW_HOME` 与仓库两份台账均未创建、stderr 点名
目标字段/路径且无栈；升版轮换保留旧封本/旧提示词/旧提交。

### 2. legacy 逐字兼容

```text
PF-CONTRACT-01 prompt: identical (f43cf3bbb1c91015bf01410383d01556da964f3cb5ac81549643e92a2362514a)
PF-CONTRACT-01 stderr: identical (0 bytes)
PF-CONTRACT-01 stdout: identical (102 bytes)
PF-CONTRACT-01-AUD prompt: identical (bb8f3c37f6b108da9b2ca7e53f9e4da469f33226c955fe1a92aa0228cb6454f0)
PF-CONTRACT-01-AUD stderr: identical (0 bytes)
run dry-run stdout identical (372 bytes); stderr identical (0 bytes)
```

### 3. 已校验快照的确定性竞态

`race.mjs` 把拦截的 `git` wrapper 放在 PATH 首位，阻塞封本校验的第一次 git 调用；
此时快照已读入，probe 把磁盘上的 `task.json` 改写为注入 objective（不提交），再放行。

```text
PASS dispatch renders verified snapshot :: exitCode 0, promptHasOriginal true,
  promptHasInjected false, worktreeTaskDirtyAfter true
PASS run consumes verified snapshot :: exitCode 0, promptHasOriginal true,
  promptHasInjected false, worktreeTaskDirtyAfter true
→ exit 0
```

### 4. P1 绕过：`flow run --managed`

```text
$ node docs/engineering/evidence/PF-CONTRACT-01-AUD/managed-bypass.mjs --cli=src/cli.ts
dispatch: exitCode 2, outExists false,
  "dispatch: Seal plan_version must match dispatch_contract.plan_version 2."
managed: exitCode 0, "managed job accepted: JOB-f485bcdd-…",
  executorSentinel true,
  journalEvents ["job_submitted","plan_frozen","attempt_started","attempt_process_observed"]
→ exit 0
```

同一份已提交任务包：前台 dispatch 以 exit 2 拒绝且不写 `--out`；`run --managed` 以
exit 0 接收、写 journal 并启动命令。

### 5. 全量检查

```text
$ node --test tests/contract-seal.test.ts
tests 16 / pass 16 / fail 0  → exit 0
$ npm run check
tests 1052 / pass 1052 / fail 0  → exit 0
$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。  → exit 0
$ npm run build
build-info：project-flow@0.1.0 983b67991f5f  → exit 0
$ git diff --check  → exit 0
```

### 6. builder 回执与交付范围

```text
# 在 df9446e 的干净 clone 中
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-CONTRACT-01.task.json \
    --receipt=docs/engineering/tasks/交付-PF-CONTRACT-01.md \
    --base=cf220c40bf355d9e2758f8a5587124774d4d96a4 --json
ok true, summary {"errors": 0, "warnings": 1}, findings []
→ exit 0
$ git diff --name-only cf220c4..df9446e
11 paths, all allowed true, any forbidden false
```

### 7. 审计回执 check-return

```text
$ node src/cli.ts check-return \
    --task=docs/engineering/tasks/PF-CONTRACT-01-AUD.task.json \
    --receipt=docs/engineering/tasks/交付-PF-CONTRACT-01-AUD.md \
    --base=983b67991f5f4c81d20ecd4b1bbeeb8f69a4ef82 --json
→ exit 0
{"summary":{"errors":0,"warnings":1},"findings":[
  {"rule":"CR-12","severity":"warning",
   "message":"declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-CONTRACT-01-AUD.md`"}]}
```

该唯一 warning 是 CR-12 对回执载体自身的预期排除（实际改动集不含回执），不是范围
或内容错误。

## 未验证

- `flow run --managed` 的 gate 修复本身未验证（本任务只读，不能改 `src/cli.ts` 或
  `src/commands/managed-job.ts`）；本次只验证了绕过存在。F1 的修复或明确的 schema
  排除需要 owner 裁决。
- managed 的恢复/重放路径（`flow job recover` 等）未逐条重放；本次只证明 acceptance
  入口会写账并启动执行器。
- 真实批准人、真实审计员→ops 探针交接、真实外部执行器未参与；role 字段只是声明
  （schema §7），没有密码学身份校验。
- role card / role playbook 在封本校验之后读取（`src/commands/dispatch.ts:408`、`src/commands/dispatch.ts:409`），
  未验证其字节是否属于批准范围；当前 schema 不要求绑定。
- 同版本换封本依赖外部历史，当前工具无法识别；本次只证明同版本重签会被接受。
- 仅在 macOS arm64 / Node 24 上执行；Windows/Linux 未跑。
- run 的 post-run check-return 按路径重读任务包未做动态注入验证，依据
  `src/commands/run.ts:815`、`src/commands/run.ts:828` 的静态代码判定。

## 自决记录

- 审计回执以派单基线 `983b679` 为 check-return base（`delivery.base: HEAD`）；
  builder 交付另在 `df9446e` 的干净 clone 中以 `cf220c4` 为 base 复核，避免把
  lead 的 setup 提交算进 builder 范围。
- 派单硬检查第 9 条要求“变更文件只列回执”，但 CR-12 会逐条比对真实改动，且本任务
  C1–C4 明确要求在 `docs/engineering/evidence/PF-CONTRACT-01-AUD/` 留证据；两者
  冲突时选择真实申报全部审计产物（均在 allowed_paths 内），未申报任何产品/测试/
  任务包路径。
- 依据 schema §5“`flow run` 在启动执行器、写台账之前重算校验”，将 `run --managed`
  视为冻结范围内；若 owner 明确排除，F1 降级为文档/范围问题，需同步修改 schema
  与 builder 回执 C5。
- 所有检查均在临时 git 仓库或只读 clone 中执行；未运行 gate/commit/push，未改
  `src/`、`tests/`、fixtures、任务包或 builder 回执；`npm run build` 只写 ignored
  `dist/`。

## 需要人工复核

- **F1 范围裁决（阻塞）**：`flow run --managed` 是否属于本次冻结的“flow run”？若
  属于，需先修复再验收；若不属于，需 owner 在 schema §5/§8 明确排除并收紧 builder
  回执 C5 的“通过”措辞。
- **P2 接受/修复**：F2（post-run check-return 重读任务包）、F3（role card/skill 未
  绑定）、F4（同版本换封本）、F5（脏工作区资产）、F6（必需资产路径硬编码为
  `gate.json`/`package.json`，比 schema §3 的“每个角色至少一项”更严）。
- builder 回执把实现提交归为 lead 机械提交（`dcb2990` author Codex Sol、committer
  lead）；这不是实现缺陷，但请 lead 确认提交链与作者记录符合流程。
- 本审计未参与实现，无利益冲突。

## 经验系统交付检查

- 采用 LESSON-GEN-003（独立复核）：不引用 builder 的测试输出，用独立 harness 重放
  36 项矩阵并先红后绿。
- 采用 L-001（多入口一致性测试）：对 dispatch 与 run 两个入口分别断言同一拒绝，
  并进一步发现未覆盖的 `--managed` 入口。
- 未采用 L-002：本任务不需要用 warning 兼容新契约，legacy 由既有代码验证。
- 新增通用经验：`docs/engineering/experience/GEN-PF-CONTRACT-01-AUD.md`（已脱敏，
  待主会话审阅/晋升）。

## 本次发现

- 触发信号: 给命令的前台路径加上启动前校验，但同一命令还有作业队列/托管/恢复模式也会启动执行器
- 一句话结论: 在声称 run 已受闸门保护前，反查所有 spawn/exec 与台账写入点，把每个执行入口都接到同一个校验函数
- 证据: 同一份已提交任务包，前台 dispatch 以 exit 2 拒绝，run --managed 以 exit 0 接收、写 journal 并启动哨兵命令
- 适用范围: 多执行路径 CLI、任务队列、托管作业、恢复/重放与后台 worker
- 失效条件: 所有启动与写账都经过单一不可绕过入口，或产品在冻结契约中明确排除某些模式
- 复核日期: 2027-03-05

## 需要决定

- needs: lead
- blocking: true
- question: `flow run --managed` 是否属于 PF-CONTRACT-01 的冻结范围？若属于，F1 必须修复后才能验收；若不属于，是否批准修改 schema §5/§8 明确排除并收紧 builder 回执 C5？
- options: (a) 在 `acceptManagedRun` 写 journal/启动前调用共享封本校验（需扩展 allowed_paths 到 `src/commands/managed-job.ts` 并重新验收）；(b) owner 明确把 managed 排除出冻结范围，更新 schema 与 builder 回执 C5，保留 F1 为已知范围限制。
- recommendation: 选 (a)，因为 schema §5 已写明 `flow run` 在启动执行器、写台账之前必须重算校验；若排期不允许，至少选 (b) 并留下 owner 批准记录。
- consequence: 选 (a) 并复验后本批可重审为 ACCEPTED；选 (b) 需接受“managed 入口不受封本保护”的已知风险并同步文档；两者都不做则本批维持 CHANGES_REQUESTED。

## Findings

- **F1 / P1 / 阻塞** — `flow run --managed` 绕过封本校验。位置
  `src/cli.ts:906`（分发到 `acceptManagedRun`）、`src/commands/managed-job.ts:532`
  （入口）、`:549`（仅 parse）、`:615`（先写 `job_submitted`/`plan_frozen`）、
  `:621`（启动 attempt）。事实：`managed-bypass.mjs` 用同一份已提交封本包，前台
  dispatch exit 2（`plan_version` 不匹配），managed exit 0、写 journal、启动哨兵。
  影响：任何带 `--managed --cmd` 的 flow run 都可在未校验封本的情况下启动执行器，
  违反 schema §5 与 builder C5。建议：先裁决范围；若在范围内，在写账/启动前复用
  共享校验并重新验收。
- **F2 / P2** — run 的 post-run check-return 重新按路径读取任务包
  （`src/commands/run.ts:815`、`:828`），而不是使用 `dispatch.verifiedTask`。影响：
  executor 运行期间任务包变化时，最终 check-return 可能按新 criteria/paths 判定回执。
  建议：把已验证快照写成临时文件传入，或在 check-return 前重新校验封本。
- **F3 / P2** — role card 与 role playbook 在封本校验之后读取
  （`src/commands/dispatch.ts:408`、`src/commands/dispatch.ts:409`、`src/commands/dispatch.ts:445`）。影响：这些字节变化不会使封本失败，
  但会改变 prompt。建议：把 role card/skill 纳入 `script`/`config` 资产或明确声明
  它们不属于批准内容。
- **F4 / P2** — 同版本换封本被接受（`plan_version`/`approval_ref` 不变，重算
  task_package 投影并写新 seal 指针）。schema §6 要求升版；工具没有外部历史可比对。
  建议：外部追加式批准/封本台账，或 owner 明确接受为流程限制。
- **F5 / P2** — 未提交的资产字节不在 HEAD blob 绑定内（schema §4/§5 的既定语义）；
  `run` 仍会在该脏工作区启动执行器。建议：封本任务要求 clean worktree，或在启动前
  核对工作区资产与 HEAD。
- **F6 / P2** — 必需资产路径被硬编码为 `task_package`=当前任务包、`gate`=`gate.json`、
  `package_manifest`=`package.json`（`src/core/contract-seal.ts:219`）；schema §3 只
  要求“每个角色至少一项”，未固定路径。影响：路径不同但符合 schema 的封本会被拒绝
  （过严而非绕过）。建议：对齐 schema 与实现。
