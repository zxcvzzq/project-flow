---
title: 交付记录 · PF-CONTRACT-01-FIX
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: external-executor (builder)
last_verified: 2026-12-05
verified_against: 692d90bca6214ac44b3d01e61a96b6328eb9fb1b
---

# 交付记录 · PF-CONTRACT-01-FIX

## 一句话结果

为 `flow run --managed` 接入与 `dispatch`/`run` 相同的封本前置校验：已提交但
`dispatch_contract` 与批准封本不一致的任务包，在创建运行状态目录、写 journal 或启动
执行器之前以 exit 2 拒绝，且托管账本根逐字节不变；合法封本与无封本的旧任务包保持原有
接收行为，冻结的 v1.1 格式未改。

## 逐条判据结论

| 判据 | 结论 | 证据 |
| --- | --- | --- |
| C1 | 通过。已提交但 `plan_version` 与封本不一致的任务包：`dispatch` exit 2、`run --managed` exit 2（`error.code=input`），无哨兵执行器、无新 run 目录、无新 journal 事件，已有账本根逐文件 SHA-256 前后相同。 | `docs/engineering/evidence/PF-CONTRACT-01-FIX/C1.md` |
| C2 | 通过。合法封本 `run --managed` exit 0，`accepted=true/launched=true`，journal 记录 `job_submitted`/`plan_frozen`/`attempt_started`，执行器哨兵出现；无封本旧包仍 `accepted=true/launched=false/state=queued`。 | `docs/engineering/evidence/PF-CONTRACT-01-FIX/C2.md` |
| C3 | 通过。任务包只读一次原始 `Buffer`；校验位于解析之后、`mkdirSync(stateDir)`/`ledger.commitState`/`launchAttempt` 之前；仅追加换行（JSON 语义不变）即被 `worktree bytes differ` 拒绝，账本根保持不存在，错误为 `ManagedJobInputError`/exit 2 而非内部错误；恢复已提交字节后同一包通过。 | `docs/engineering/evidence/PF-CONTRACT-01-FIX/C3.md` |
| C4 | 通过。`node --test tests/managed-job-cli.test.ts` 25/25、`npm run check` 1055/1055、`npm run docs:check`、`npm run build`、`git diff --check` 均 exit 0；改动全部落在允许路径，回执记录基线与逐条命令。 | `docs/engineering/evidence/PF-CONTRACT-01-FIX/C4.md` |

## 变更文件

- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX/C1.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX/C2.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX/C3.md`
- `docs/engineering/evidence/PF-CONTRACT-01-FIX/C4.md`
- `docs/engineering/experience/GEN-PF-CONTRACT-01-FIX.md`
- `docs/engineering/tasks/交付-PF-CONTRACT-01-FIX.md`
- `src/commands/managed-job.ts`
- `tests/managed-job-cli.test.ts`

## 验证证据

- 先红（实现前，新测试先写）：

  ```text
  $ node --test --test-name-pattern="PF-CONTRACT-01-FIX" tests/managed-job-cli.test.ts
  exit=1
  ✖ PF-CONTRACT-01-FIX C1 ... rejected by dispatch and run --managed with no ledger side effect
  ✖ PF-CONTRACT-01-FIX C3 ... fails as ManagedJobInputError/exit 2
  ℹ tests 3 / pass 1 / fail 2
  AssertionError: Expected values to be strictly equal: 0 !== 2
  ```

  `dispatch` 已拒绝同一包，而 `run --managed` 仍 exit 0：正是审计
  `docs/engineering/evidence/PF-CONTRACT-01-AUD/C3.md` §5 的 P1 旁路。

- 后绿（实现后，同一测试文件）：

  ```text
  $ node --test --test-name-pattern="PF-CONTRACT-01-FIX" tests/managed-job-cli.test.ts
  exit=0
  ✔ C1 / ✔ C2 / ✔ C3
  ℹ tests 3 / pass 3 / fail 0
  ```

- 目标文件全量回归：`node --test tests/managed-job-cli.test.ts` exit 0，
  `tests 25 / pass 25 / fail 0`。

- `npm run check`（`tsc --noEmit` + 全量测试）exit 0，`tests 1055 / pass 1055 /
  fail 0`；`npm run docs:check` exit 0（启动包 v4.6，工具 0.1.0）；
  `npm run build` exit 0；`git diff --check` exit 0（无输出）。

- 基线与范围：基线 `321c7e59d18a`；`git diff --name-only 321c7e5..HEAD` 列出上述
  9 个路径（含回执载体），CR-12 实际对照 8 个（回执载体被排除）；全部在
  `allowed_paths` 内，无 `forbidden_paths` 命中。

- 回执自检：

  ```text
  $ node src/cli.ts check-return --task=docs/engineering/tasks/PF-CONTRACT-01-FIX.task.json --receipt=docs/engineering/tasks/交付-PF-CONTRACT-01-FIX.md --base=321c7e59d18a
  exit=0
  [warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-CONTRACT-01-FIX.md`
  errors=0 warnings=1
  ```

  该唯一 warning 是回执载体被 CR-12 的 `actualChangedPaths` 显式排除所致（回执本身不计入
  实际改动），属非阻塞提示；提交本回执后在同一基线复跑，结果相同（`errors=0`、
  `warnings=1`，同一条载体提示）。

## 未验证

- 只在 macOS arm64 / Node `v24.14.1` 执行；Windows/Linux 实机未跑。
- 封本由测试在临时 Git 仓库中合成（真实仓库外封本文件、投影/`HEAD` blob 哈希）；未用
  生产或真实外部封本做端到端托管接收，也未演练真实批准人/封本轮换流程。
- 正式 `gate`、独立审计与评分属主会话职责，本次未执行；本回执不声明审计结论。
- 拒绝路径只证明串行请求无副作用；两个托管进程并发接收同一封本包时的账本 CAS 竞态
  未在本包验证（既有 ledger 语义，不改动）。
- 行为变化提示：已提交但工作区字节与 `HEAD` 不一致的 sealed 包现在会被托管入口拒绝
  （schema §5 的要求），旧的无封本包不受影响；未在真实用户仓库回放该变化。

## 自决记录

- 校验放在共享解析之后、所有状态副作用之前，而不是只放在启动执行器之前：C3 要求拒绝
  时账本根逐字节不变，`mkdirSync(stateDir)` 本身就是副作用。
- 任务包只读一次 `Buffer`，解析与校验共用同一份字节；不二次读取、不重新序列化。
- 复用 `src/core/contract-seal.ts` 的 `verifyContractSeal`，把 `ContractSealError` 包装为
  既有 `ManagedJobInputError`；`dispatch`/`run` 路径未改。
- 仅在任务包声明 `dispatch_contract` 时校验，无封本旧包保持原路径。
- 同步更新 `docs/DESIGN.md` 的封本小节，说明托管入口也走同一预检；冻结的
  `PF-CONTRACT-01-SCHEMA.md` 与任务包未改。

## 需要人工复核

- 请 lead 确认上述行为变化（已提交但工作区字节不同的 sealed 包在托管入口 exit 2）是
  期望语义；若需要允许未提交的 sealed 包，必须先改冻结规范，不能在本包内放宽。
- 请复核 C1 的“账本根逐字节不变”断言是否覆盖主会话关心的全部副作用面（run 目录、
  journal、attempt、执行器哨兵均已覆盖）。
- 回执与证据在提交后由主会话按既有流程复核；本回执不声明独立审计结论。

## 经验系统交付检查

- 采用 `GEN-PF-CONTRACT-01-AUD`：添加入口闸门时穷举全部启动/写账路径。`--managed` 是
  同一 `run` 命令的第二入口，本次直接复用 `verifyContractSeal`，而不是复制简化校验。
- 未采用候选：任务包 `experience.rejected` 为空；项目台账与通用库的检索记录以派单任务书
  的 `### Search record` 为准，本包没有额外命中。
- 新增：`docs/engineering/experience/GEN-PF-CONTRACT-01-FIX.md`（脱敏提案），把“入口
  校验必须在第一次持久化副作用之前，并用状态根字节不变证明”记为通用经验。

## 本次发现

- 触发信号: 托管/队列入口先创建运行状态目录或提交账本，再启动子进程；补前置校验时只断言“子进程未启动”
- 一句话结论: 把入口校验放在第一次持久化副作用之前，并用状态根目录逐字节不变证明拒绝路径无副作用
- 证据: 合成仓库中只在启动前校验的实现仍以 exit 0 创建运行目录并写事件；校验前移后拒绝时账本根不存在或摘要不变，哨兵未启动
- 适用范围: 托管作业、任务队列、恢复/重放、先落账后启动的 CLI 入口
- 失效条件: 状态创建与账本提交在架构上不可能早于校验，或产品明确接受拒绝时留下空状态目录
- 复核日期: 2027-06-05

## 建议

主会话按流程运行正式 `gate` 并复核本回执与证据；如需进一步收敛，可让独立审计在临时
仓库中重放“同封本升版”和“工作区字节漂移”两个反例，确认托管入口与 `dispatch` 行为一致。

## 需要决定

无新增
