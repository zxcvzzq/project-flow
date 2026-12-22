---
title: "PF-E1-FOUR-ENTRY-01 交付回执"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-23
verified_against: 91073294f0454e08817bce2e90bae15cc0fe4755
---

## 一句话结果

已在 `flow brief`、`flow dispatch`、`flow run` 前台、`flow run --managed` 四条真实入口（及 `auto next`、`model explain` dryRun、MCP `flow_brief` 共享函数别名）接入同一 `src/commands/e1-admission.ts` 单次 task/book 原始字节快照与 `src/core/e1-admission.ts` 纯函数 `decideE1Admission`：显式 authoring 重算 `canonicalAuthoringTaskBookDigest` 并与任务包/任务书声明双比对、fail closed 且拒绝先于任何输出/落盘/runId/账本/stateDir/进程副作用；无 authoring 旧包保持原行为；旧 `dispatch_contract` seal 仍独立完整核验，未接入新 `exec-contract`；新增 26 项测试并跑通定向 135/135、全量 `npm run check` 2222/2222、typecheck、docs:check 与 task validate。

## 变更文件

- `src/core/e1-admission.ts`
- `src/commands/e1-admission.ts`
- `src/commands/brief.ts`
- `src/commands/dispatch.ts`
- `src/commands/run.ts`
- `src/commands/managed-job.ts`
- `src/cli.ts`
- `tests/e1-four-entry.test.ts`
- `tests/brief.test.ts`
- `tests/dispatch.test.ts`
- `tests/run.test.ts`
- `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C1.md`
- `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C2.md`
- `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C3.md`
- `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C4.md`
- `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C5.md`
- `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C6.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 已完成：入口册与改动后真实调用链逐点记录，四入口/三别名经实际 CLI 或入口函数验证 | [C1.md](docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C1.md)（基线 2f4b30a 与改动后 file:line；四入口均走共享 `captureE1Admission`；`C1/C2 all four real entries give the identical stable reason code for one failing snapshot` 对同一失败夹具四真实入口均得 `task-authoring-digest-mismatch`；三别名见 C4） |
| C2 | 已完成：单快照 loader + 纯判定；双摘要与书唯一声明相等才 allow；legacy 不变；旧 seal 独立、exec-contract 未接入；显式 `--book` 四入口可用 | [C2.md](docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C2.md)（`src/commands/e1-admission.ts:87/125/161`、`src/core/e1-admission.ts:114`；矩阵覆盖缺/坏书、错 task 摘要、错书声明、CRLF、未声明 authoring 旧包、`--book`、同快照不重读；canonical 对/seal 错与 seal 对/canonical 错两向在 dispatch/run/managed 均测） |
| C3 | 已完成：拒绝先于输出/文件/账本/stateDir/runId/进程；错误为既有输入错误族 exit2 无 stack，前后树快照一致 | [C3.md](docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C3.md)（brief/dispatch 失败 stdout 空且 `--out` 哨兵字节保持；run 前台无 marker/ledger/runId/worktree 且 `FLOW_HOME` 不创建；managed 无 ledger/stateDir/runId/PID、不调用 `--cmd`；`treeSnapshot` 前后一致） |
| C4 | 已完成：四入口合法 authoring 正例到各自原边界；MCP/auto/model explain 三别名正反覆盖或如实说明 | [C4.md](docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C4.md)（brief/dispatch `--out` 写出、run `--dry-run` 原路径、managed `queued` 无 cmd；MCP 同 brief argv 正反；auto next 真实缺书拒绝且不写，合法显式 authoring 因书即任务书路径不进入 auto brief 分支，改用同选项 generateBrief 函数级正例并如实记录；model explain 正反） |
| C5 | 已完成：唯一纯函数 `decideE1Admission`，复用 validateAuthoring/assertAuthoringDeclaration/canonical，无 I/O/时钟/进程/缓存/入口依赖；四命令模块无直接 canonical 或 exec-contract | [C5.md](docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C5.md)（allow→改一字节立即拒→恢复与顺序重复稳定；源码检查测试；类型/定向/全量通过） |
| C6 | 已完成：26 项新测试 + 旧 authoring 正例夹具合法化（保留 legacy/负例断言）；定向/类型/docs/task validate/全量 check exit0；范围仅 allowed_paths；未 push/gate；已本地提交 | [C6.md](docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C6.md)（命令、退出码、计数、红绿对、范围与提交）；实现提交 `91073294f0454e08817bce2e90bae15cc0fe4755` |

## 验证证据

### 先红后绿（真实行为对）

- RED：对已接入共享准入但旧 authoring 正例夹具仍为占位 `content_sha256:'a'*64` 且无合法书的实现增量，恢复基线 `S` 的 `tests/brief.test.ts`、`tests/dispatch.test.ts`、`tests/run.test.ts` 后执行 `node --test tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts` → exit `1`；输出 `ℹ tests 109 / pass 106 / fail 3`，三条失败为 brief/dispatch/run 的 `PF-AUTHOR-01A C2: ... accepts a valid authoring declaration...`，实际错误 `E1 admission refused (book-missing)`（run 为 `RunInputError`）。
- GREEN：将三份测试夹具改为合法 task+book（`canonicalAuthoringTaskBookDigest` 计算并同时写入 `task.authoring.content_sha256` 与书 frontmatter 唯一 `content_sha256`）后同一命令 → exit `0`；输出 `ℹ tests 109 / pass 109 / fail 0`。

### 实现与测试命令

- `node --test tests/e1-four-entry.test.ts` → exit `0`；`ℹ tests 26 / pass 26 / fail 0`。
- `node --test tests/e1-four-entry.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts` → exit `0`；`ℹ tests 135 / pass 135 / fail 0`。
- `npm run typecheck` → exit `0`（`tsc --noEmit` 无错误）。
- `npm run docs:check` → exit `0`（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）。
- `npm run check`（独占完整运行）→ exit `0`；`ℹ tests 2222 / pass 2222 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 275272.485042`；未出现 `/bin/ps` watchdog 失败，无需 lead 代跑。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json --json` → exit `0`；`ok:true`、`errors:[]`、`warnings:[]`。
- `node --test tests/managed-job-cli.test.ts tests/auto.test.ts tests/mcp-server.test.ts tests/contract-seal.test.ts` → exit `0`；`ℹ tests 69 / pass 69 / fail 0`（相关回归）。
- 范围：`git -c core.quotePath=false diff --name-status --no-renames S` 仅列出本回执 ## 变更文件 中的 allowed_paths 普通文件；`git diff --check S` exit `0`；无 forbidden 路径改动。

### 关键行为证明（详见各 C 证据）

- 同一快照：`captureE1Admission` 每入口只读 task/book raw bytes 一次，之后 `generateBrief`/`buildDispatchPrompt`/`runTask` 用同一 snapshot；覆盖磁盘后注入同一 snapshot 仍用原 bytes（C2 测试）。
- 双摘要：`canonicalAuthoringTaskBookDigest(taskRaw,bookRaw)` 必须同时等于 task 声明与书唯一声明；缺失/不可读/CRLF/声明缺失或歧义/摘要不符均 fail closed 并有稳定 code（C2/C5 矩阵）。
- 旧 seal 独立：canonical 通过但 seal 错仍被 `verifyContractSeal` 拒；seal 正确但 canonical 错在准入即被 `task-authoring-digest-mismatch` 拒（dispatch/run/managed 两向）。
- 拒绝先副作用：brief/dispatch `--out` 哨兵不变；run 无 runId/ledger/marker/worktree 且 `FLOW_HOME` 不建；managed 无 ledger/stateDir/runId/PID、不执行 `--cmd`；调用前后文件树快照一致（C3）。
- 无缓存：同进程 allow→改一字节立即拒→恢复/重复调用顺序稳定；纯函数无模块级可变缓存（C5）。

## 未验证

- 本包范围内无未验证项：四入口/三别名正反例、单快照/双摘要/legacy/旧 seal 两向、拒绝先副作用、无缓存、错误无栈、定向 135、全量 2222、typecheck、docs:check 与范围检查均已执行并有退出码。
- 按任务非目标未触达且不属本包验证：真实模型调用/网络、真实 DSH MCP host handshake、真实 managed detached executor/真实宿主、真实 E1 签发/原件库/owner 记录与 seal/信任根、E1-B 的预算/证据/续写接入；完整 E1 仍 BLOCKED。独立审查与 gate 由 lead/主会话另行执行，本 builder 未自评通过独立审查、未运行 gate、未 push、未合并 main。

## 派单预算

- 有效分钟：180，可延长：90；source=package，confidence=medium；basis=新增共享纯准入与单次快照 loader，改四入口/CLI `--book`/三份旧 authoring 测试，补离线四入口/别名/无副作用/无缓存矩阵；不接真实模型或信任根。
- 实际：本会话约 35 分钟有效推进（含全量 check 独占运行约 4.6 分钟等待）；calls/tokens=unknown；未安装依赖、未联网、未产生费用。

## 自决记录

- 决定：把 canonical/authoring 判定集中在 `src/core/e1-admission.ts` 纯函数，把单次原始字节读取集中在 `src/commands/e1-admission.ts` loader；原因 C5 要求纯函数复用既有校验且 I/O helper 允许放在 commands；影响四入口与别名共用同一实现。
- 决定：`--book` 缺省按 task 同目录 `任务书-<task.id>.md`，显式 `--book` 覆盖且仅 authoring 任务读书，legacy 不因 `--book` 改变；原因 C2 明确要求；影响 CLI/Options 透传到四入口。
- 决定：dispatch/run 之间传递同一个 snapshot 对象而非按路径重读，并移除旧的重读/变更重试分支；原因单快照与拒绝先副作用；影响新增内部 `snapshot` 选项只供同进程复用。
- 决定：auto next 的合法显式 authoring 正例不伪造——auto 仅在任务书不存在时进 brief 分支，而合法书就是该路径；改用真实 auto 缺书拒绝路径 + 同选项形状 `generateBrief` 函数级正例；影响 C4 证据如实说明。
- 决定：三份既有测试的旧 authoring 正例夹具改为生成合法 task+book，保留 legacy 与所有负例断言；未删除/弱化测试；影响定向与全量均通过。

## 需要人工复核

无。

## 需要决定


- needs: lead
- blocking: false
- question: 是否接受本交付进入 lead 复核、独立审查与 gate 流程？
- options: (a) 接受交付并进入 lead 复核/独立审查/gate；(b) 指出需修改项并退回后修订重提。
- recommendation: 采用 (a)：26 项新测试、定向 135/135、全量 `npm run check` 2222/2222、typecheck、docs:check、task validate、范围与 check-return 均通过，无未验证阻塞项。
- consequence: 接受后可继续 gate/收口；退回则按意见修订并新提交，不回退当前实现提交。

## 经验系统交付检查

- adopted L-001：先加同一 task/book 无记录输入分别过四入口的一致性测试（`C1/C2 all four real entries give the identical stable reason code for one failing snapshot`），再以共享纯函数收敛，避免复制条件分支。
- adopted L-002：收敛为接受 available/unknown 的共享纯判定，正反矩阵同时锁住 allow/refuse 与稳定 code（legacy 不阻断、authoring 未知 fail closed）。
- adopted OP-008：全量 `npm run check` 独占运行，未并发其他全量检查；exit 0（2222/2222），未出现 `/bin/ps` watchdog 失败。
- not adopted OP-009：本包不改 run-evidence 封存流程，只读集成 shared admission。
- not adopted OP-006：本包不改 doc_impact 声明机制/文档检查（由既有 check-return/DOC-01 管）。
- not adopted OP-002：本包不引入/改非阻断 warning 基础设施，准入拒绝走既有输入错误族。
- not adopted OP-003：不安装 git hook；只改四入口内部共享准入。
- not adopted OP-001：非用户级共享状态合并/脱敏；快照只在单次入口调用内存生命周期，无持久状态。
- new：无新增（本次发现写无新增；未改项目/operator 台账或 kit；任务书记录的 kit=unavailable 保持原状）。

## 本次发现

无新增
