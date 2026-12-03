---
title: 交付-PF-ROUTING-02B1 受管进程、截止与安全交接
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-subsession (external-executor, PF-ROUTING-02B1)
last_verified: 2026-12-04
verified_against: 35af1928b7c9e9db06cd0654eee5e2fdd24d4215
---

# 交付-PF-ROUTING-02B1

## 一句话结果

在可调用的 PF 模块上实现了冻结 02B-contract-v1 的 JOB 状态机与命令层 supervisor：真实本地短子进程 + 注入时钟/持久化/通知替身，12 场景对 expected.json 逐字段全等，竞争接管与写失败均不重复启动，npm run check 735/735 exit 0。

## 变更文件

- `src/core/managed-job.ts`
- `src/commands/job-supervisor.ts`
- `tests/job-supervisor.test.ts`
- `docs/engineering/evidence/PF-ROUTING-02B1/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02B1/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02B1/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02B1/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02B1/M5.md`
- `docs/engineering/experience/GEN-PF-ROUTING-02B1.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02B1.md`

## 逐条判据

版本链：批次基线（check-return base）7805e3757df21f39b55e7f4647a1cddac4c48651 → D1（代码/测试）35af1928b7c9e9db06cd0654eee5e2fdd24d4215 → D2（证据+回执+GEN）本回执提交，详见 `docs/engineering/evidence/PF-ROUTING-02B1/M5.md`。

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | events/expected blob `f8fa79d7…`/`3dcff396…`；managed-job.ts @35af1928 | 12 场景状态+计数+三元组逐字段一致；仅受理无交付；exit 0 缺回执不可交付 | 12/12 全等；S0 交付 null；S11 与真实进程均 missing_receipt/needs_assignment 且不重派 | `node --test tests/job-supervisor.test.ts` / 0 | [M1](../evidence/PF-ROUTING-02B1/M1.md) |
| M2 | createFakeClock(T0)；同上 | 提前 0 检查、无进展撤权、有进展一次延期、同刻先验交、resume/替班不重置额度、重启决策一次 | 六项断言全过；违例 extension/重放/oldProcessRelaunched 均报错 | 同上 / 0 | [M2](../evidence/PF-ROUTING-02B1/M2.md) |
| M3 | 临时 git 仓库 + detached 子进程组（含 sleep 孙进程） | 撤权→确认回收(ESRCH)→冻结 11 键→替班新 worktree→迟到隔离；隔离失败停车 | 全序列成立；三种同刻违序注入全部拒绝；停车三元组 false/false/null | 同上 / 0 | [M3](../evidence/PF-ROUTING-02B1/M3.md) |
| M4 | 注入 RunStore（内存/file）+ RecordingSink | CAS 败者与写失败者不启动；S4/S10、quota、auth、硬预算与每次副作用有账 | cas_conflict/io_failed 零 spawn；16 行文件台账含同 txId 终态+待投递；quota 换人保额度、auth 停车、预算耗尽停车 | 同上 / 0；`node /tmp/pf02b1/demo-supervisor.mjs` / 0 | [M4](../evidence/PF-ROUTING-02B1/M4.md) |
| M5 | 本 worktree HEAD 链 | 定向+check 通过；docs:check；SHA/原始输出/红绿/契约 blob/白名单齐备 | 定向 44/44（连续 3 次）；check 735/735；docs:check 过；diff ⊆ allowed 且 plans/台账零改动 | `npm run check` / 0；`npm run docs:check` / 0 | [M5](../evidence/PF-ROUTING-02B1/M5.md) |

## 验证证据

先红（实现未存在，测试先行）：

```text
$ node --test tests/job-supervisor.test.ts ; echo EXIT=$?
Error [ERR_MODULE_NOT_FOUND]: Cannot find module
  '/…/src/core/managed-job.ts' imported from …/tests/job-supervisor.test.ts
EXIT=1
```

后绿（同一命令，实现完成后，另连续 3 次稳定）：

```text
$ node --test tests/job-supervisor.test.ts ; echo EXIT=$?
ℹ tests 44  ℹ pass 44  ℹ fail 0
EXIT=0
$ npm run check ; echo EXIT=$?
ℹ tests 735  ℹ pass 735  ℹ fail 0
EXIT=0
```

- 契约三件套 blob 与关键计数表：[M5](../evidence/PF-ROUTING-02B1/M5.md)、[M1](../evidence/PF-ROUTING-02B1/M1.md)。
- 白名单差异（base→D1 恰 3 路径；D2 追加文件均在 allowed 通配内）：[M5](../evidence/PF-ROUTING-02B1/M5.md)。
- builder 自检 check-return（D2 提交后）：`node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02B1.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02B1.md --base 7805e3757df21f39b55e7f4647a1cddac4c48651` → exit 0、errors=0、warnings=1；唯一 warning 是 CR-12 对回执自身路径的「declared but not actually changed」（check-return 设计上把回执从实际差异中剔除，而 DOC-01 又要求列出，见 `src/commands/check-return.ts:295` 注释），非本批产物问题，留 lead 单列确认。
- 通知端为 RecordingSink 测试替身；「回收无法确认」分支用 reapOverride 失败替身 + S7 夹具双证（真实成功路径为 ESRCH 断言）——均已在 M3/M4 证据明示。

## 未验证

- DSH 真实接收端：订阅/唤醒/ACK 可达性未验证（任务非目标，仅接口 + 替身）。
- CLI 注册与 `flow run --managed` 入口：未实现、未验证（非目标）。
- 真实供应商执行器（models.json 链）驱动：未验证——本包只驱动假执行器短进程。
- 权威台账并发串行化的多进程争用（真实两 supervisor 进程争同一文件锁）：仅同进程双实例 CAS 验证。
- cancel 与退出的期限内完成推断（§2「待核」分支）：仅验证 cancelled 终态与回收，未验证「无法证明期限内完成→记待核」的数据路径。
- 未验证项存在，故 status=DONE_WITH_UNVERIFIED。

## 自决记录

- 重放采用 (ts,seq) 归并 + reducer「先验交」事后收编，而非按事件类强排序 / 契约 tieSwap 要求判定不依赖数组顺序，且 S3 等 revoke-同刻-截止 场景需保留 seq 因果 / 影响：replayScenario 语义，12 场景+扰动全过。
- `kill(-pgid,0)` 的 EPERM 按「组仍存在」继续轮询到 ESRCH / 僵尸未回收窗口会假确认回收、破坏隔离红线 / 影响：reapProcessGroup；首轮 2 个抖动测试转稳定（已提炼为 GEN 提案）。
- 「回收无法确认」用注入替身 + S7 夹具双证，不在真实环境制造不可控进程 / SIGKILL 后组必然消失，真实反例不可稳定复现 / 影响：M3 证据边界段。
- 总预算核对式取 Σ已授权尝试软时限 ≤ 用户硬预算（不含延期项） / 夹具仅在 handoff_planned 给 totalBudgetCap 事实值，无逐事件断言 / 影响：launchAttempt/completeTakeoverSequence 的 budget 分支。

## 需要人工复核

- lead 于 D2 对 base `7805e375…` 复验 `flow check-return`（builder 自跑见上；errors 应为 0，warnings 单列）。
- `GEN-PF-ROUTING-02B1.md` 为 sanitized 提案，是否入册/进通用库由 lead 走 `lesson add`/`lesson promote` 裁决。
- 任务书 verified_against 为 `db53386…`，实际启动 HEAD 为 setup `7805e375…`（reroute 提交）；delivery.base=HEAD 已按启动 HEAD 解析，请 lead 确认此基线口径。

## 需要决定

无

## 经验系统交付检查

- 采用 L-001（project；「对两条入口使用同一输入检验判定一致」）：新增测试 `M2 L-001 same input through both entries…` 用同一 12 场景分别走「批式 replayScenario」与「(ts,seq) 归并逐条 reducer」两条入口 → 投影逐字段全等，且两条入口各自与 expected.json 全等；结果：命中并收敛，无差异。
- 排除 OP-003（任务包 rejected 沿用）：本单无 Git hook 安装，不适用。
- 操作者台账/项目台账/通用库三源检索记录见任务包 experience.note（lead 派单前已检索）；本 builder 会话未重复检索操作者台账（只读边界），如实注明。
- 新增经验 1 条：见「本次发现」六字段与 `docs/engineering/experience/GEN-PF-ROUTING-02B1.md`（sanitized 提案，未改 docs/kit，未写任何台账）。

## 本次发现

- 触发信号: 受管 supervisor 以 kill(-pgid,0) 断言进程组回收完成，真实进程测试出现偶发 EPERM 抖动（多数运行 ESRCH）。
- 一句话结论: 僵尸未回收窗口内进程组仍占位，EPERM≠已回收；隔离确认必须轮询到 ESRCH 才能放行替班/复用路径。
- 证据: 本包真实子进程组实验（SIGTERM→SIGKILL+轮询），修正前 3 次运行 2 次抖动、修正后连续 3 轮 44/44；tests/job-supervisor.test.ts 红绿记录见回执「验证证据」。
- 适用范围: POSIX 系上以进程组为回收单元的 supervisor/CI runner；「确认隔离后才替班」的安全序列。
- 失效条件: 平台提供组级非僵尸成员枚举原语时；孙进程自行换组（setsid）只覆盖原组。
- 复核日期: 2027-03-04。
