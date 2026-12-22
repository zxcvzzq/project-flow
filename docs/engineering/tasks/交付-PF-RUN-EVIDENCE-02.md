---
title: 交付记录 · PF-RUN-EVIDENCE-02 前台 flow run 的 run-evidence 接线
doc_type: delivery_receipt
status: DONE
owner: builder-run-evidence-02
last_verified: 2026-12-23
verified_against: e00901b20ffca12a405a503f8099af4d4fe53719
---

# 交付记录 · PF-RUN-EVIDENCE-02 E1-B2 前台 flow run 的 run-evidence 接线

## 一句话结果

在冻结基线 S=`d4c47c09549aaedc3bf3c3c353fc703d82b90b0d` 上为前台 `flow run` 接入了成对显式 `--run-evidence-root`/`--run-evidence-label`：把实际 `--dir` realpath 核验为独立 clean clone、以 `delivery.base` 解析的完整 baseSha 绑定 begin，begin/seal I/O 抽到可导入服务 shared CLI，attempt 1 真实观察（原始 argv/stdin/stdout/stderr 字节、真实 exitCode/null、诚实 unknown metadata/missing roles）在结束后恰 seal 一次；证据与 B1 预算、`--managed`、`--dry-run` 显式互斥，legacy 无证据选项行为不变。实现提交 I=`e00901b20ffca12a405a503f8099af4d4fe53719`；新增 32 个离线测试；定向 145/145、typecheck、docs:check、task validate、全量 `npm run check`（2278/2278）均实际 exit 0；无阻塞未验证项。

## 变更文件

- `src/cli.ts`
- `src/commands/run.ts`
- `src/commands/run-evidence.ts`
- `src/tools/run-evidence.ts`
- `tests/run-evidence.test.ts`
- `tests/run-evidence-runner.test.ts`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C2.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C3.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C4.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C5.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C6.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过 | `src/cli.ts:234,307-308,931-932,962,1003-1004`；`src/commands/run.ts:490-552,1564`；`docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md`；9 个 C1 测试（成对/空值/非法 label、dry-run、两个预算选项、managed、legacy 无 runEvidence 且 fallback 保留、help）。 |
| C2 | 通过 | `src/commands/run.ts:719,731-760,914-937,947`；`src/commands/run-evidence.ts:191-247,249,479`；`docs/engineering/evidence/PF-RUN-EVIDENCE-02/C2.md`；9 个 C2 测试（task repo、非 checkout 根、linked worktree 共享 common-dir、脏、HEAD!=baseline、不可解析 base、无 delivery 块、label 占用保留旧 claim、只读 precheck）。 |
| C3 | 通过 | `src/commands/run-evidence.ts:55,123,128,249,479,619,858`；`src/tools/run-evidence.ts` 薄适配；`tests/run-evidence.test.ts:1145`；`docs/engineering/evidence/PF-RUN-EVIDENCE-02/C3.md`；旧 33 个 run-evidence 测试全过、服务导入无副作用、完整 fixture success+独立 verify exit 0。 |
| C4 | 通过 | `src/commands/run.ts:859-901,1089-1124,1171-1184,1380,1477-1494,1515,1564,1642-1655`；`src/commands/run-evidence.ts:109-114,128`；`docs/engineering/evidence/PF-RUN-EVIDENCE-02/C4.md`；11 个 C4 测试（生命周期/顺序、七角色 manifest、raw bytes CRLF/invalid UTF-8、unknown、timeout、spawn error、本地异常、auth、seal 失败不重试、ALREADY_SEALED、human 报告）。 |
| C5 | 通过 | `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C5.md`；新增 `tests/run-evidence-runner.test.ts` 32 个离线测试；定向 145/145、typecheck、docs:check、task validate、全量 `npm run check` 2278/2278 均 exit 0；独立 verify 对未改 pack `verification.status='verified'`，篡改一字节/删件 failed。 |
| C6 | 通过 | `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C6.md`；相对 S=`d4c47c09549aaedc3bf3c3c353fc703d82b90b0d` 仅 allowed_paths 内普通文件，`git diff --check S` exit 0，task validate exit 0；本地提交 I=`e00901b20ffca12a405a503f8099af4d4fe53719` + 证据/回执提交 D；未 push/未 gate/未合并 main。 |

## 验证证据

先红→后绿（真实）：

- 初版抽取后 `node --test tests/run-evidence.test.ts` → exit 1：32/33 pass，1 fail `unexpected tool import ../commands/run-evidence.ts`（旧纯导入白名单不允许新服务）；扩展白名单允许 `../commands/run-evidence.ts`（保留 `node:*` 与 core，旧断言未删未弱化）后该文件 exit 0，tests 33 / pass 33 / fail 0。
- 新增 runner 套件首次调试（服务 capture 目录修正前/测试路径修正前）`node --test tests/run-evidence-runner.test.ts` → exit 1（第二次观测：tests 32 / pass 29 / fail 3：`mkdtempSync` 已建目录再 `mkdirSync` 的 EEXIST、pack realpath `/var`→`/private/var`、ledger 仅保留 ended 行；初版含更多 traceback/EISDIR 现象）；修正 `writeRunnerCaptureFiles` 的 `mkdirSync(..., {recursive:true})` 与测试路径/ledger/sentinel 夹具后同一命令 → exit 0，tests 32 / pass 32 / fail 0。
- `npm run typecheck` 首跑 → exit 1（测试未使用导入 `lstatSync`/`createHash` 与 `roleMap` 形参类型 TS6133/TS2741）；修正测试类型后 → exit 0。

最终命令与退出码（cwd=/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-02）：

- `node --test tests/run-evidence-runner.test.ts tests/run-evidence.test.ts tests/run.test.ts tests/run-budget.test.ts` → exit 0；tests 145 / pass 145 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 30862.787458（`/tmp/pf-b2-targeted-final.log`）。
- `npm run typecheck` → exit 0（`/tmp/pf-b2-typecheck-final.log`）。
- `npm run docs:check` → exit 0：`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --json` → exit 0：`ok:true`、`errors:[]`、`warnings:[]`。
- `npm run check`（按 OP-008 独占完整一次）：exit 0；tests 2278 / pass 2278 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 275913.060375（`/tmp/pf-b2-fullcheck2.log`）。说明：先前一次调用被父工具 120s 执行窗口中断，截断日志 `/tmp/pf-b2-fullcheck.log` 的 pending-promise 报告不是完整结果；确认无残留进程后用足够窗口独占重跑取得 exit 0，未改基线测试/脚本/源码，未绕过。
- `git diff --check d4c47c09549aaedc3bf3c3c353fc703d82b90b0d` → exit 0；`git -c core.quotePath=false diff --name-status --no-renames S` 仅 allowed_paths 内普通文件（见 C6）。
- `node src/cli.ts check-return --task docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --receipt docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md --repo . --base=d4c47c09549aaedc3bf3c3c353fc703d82b90b0d` → exit 0：`check-return: passed (no formal issues).`、`errors=0 warnings=0`（提交 D 上实测）。

## 未验证

无

## 自决记录

- 决策：begin 自身的预检拒绝（含 label 占用）在 runner 中映射为 `RunInputError` → exit 2（`error.code='input'`），不构造带 runEvidence 的 RunResult；理由：规则“只有参数/目录/基线等预检拒绝才 exit 2”，且这些拒绝发生在 spawn/ledger 之前；影响：label 占用测试断言 exit 2 且旧 claim/无 ledger/无 spawn。
- 决策：runner 捕获的 `capture.json` 显式写出 `completion/outputComplete/usage/tempWrites/tempAllowlist/toolPermissions: null` 与四个 missingRoles 原因，`exitCode` 用 spawn 的真实 status（可 null）；理由：C4 诚实 unknown，不伪造；影响：所有普通 fake 结果 classification=unknown、RunResult.ok=false、CLI exit 1。
- 决策：本地同步 `spawnSync` 异常在证据模式下转为 failed attempt（exitCode null、localError 记录）并继续走同一 seal 路径；legacy 模式保持原异常路径；理由：C4 要求本地异常仍 seal 且只有预检输入错误才 exit 2。
- 决策：seal 失败不抛出，折叠进 `RunResult.runEvidence.error/verification.errors/reasons` 并置 ok=false、exit 1，不重试不覆盖；理由：C4 要求不可吞错、可审计、非 0；影响：pack 保留失败现场（claim + extra/sentinel），runEvidence 明确失败。
- 决策：seal 后删除临时 capture 目录（try/finally best-effort），pack/workspace 不动；理由：capture 与 pack/workspace 分离且不遗留临时目录。

## 需要人工复核

无。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受本交付（frontmatter `verified_against` 指向实现提交 I=`e00901b20ffca12a405a503f8099af4d4fe53719`，证据/回执提交 D 为 I 之后本地提交）并进入独立复核/gate/合并流程？
- options: （A）接受并继续流程；（B）要求补充验证或修改。
- recommendation: A：C1–C6 已留证；32 个新增测试、定向 145/145、typecheck、docs:check、task validate、全量 `npm run check` 2278/2278 均实际 exit 0；范围仅 allowed_paths。
- consequence: 接受后 builder 无需改代码；若独立复核发现问题仍可退回修复。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 180 |
| Extension minutes | 120 |
| Source | package |
| Confidence | medium |
| Basis | 抽 begin/seal I/O 服务并保持独立 CLI/verify/旧测试不回归，接 runTask base/runId/attempt/queue/start/spawn 生命周期，raw-byte capture、unknown 分类与 32 个离线接线测试，再跑定向与全量；不接真实 provider/网络。 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | true（已满足：实现提交 I=`e00901b20ffca12a405a503f8099af4d4fe53719`；证据/回执为后续本地提交 D） |
| checkReturn | true（提交 D 上实测 exit 0：check-return passed, errors=0 warnings=0） |
| delivery.base | HEAD（S=`d4c47c09549aaedc3bf3c3c353fc703d82b90b0d`） |

## 经验系统交付检查

- 三源检索记录（任务书）：operator 命中 OP-002/OP-005/OP-006/OP-007/OP-008/OP-009/OP-010 等；project 命中 L-001/L-002；kit.state=unavailable（通用经验目录不存在，未检索，不写成“无匹配”）。
- adopted OP-009（operator，封存/校验）：seal I/O 从 tools 原样抽到 `src/commands/run-evidence.ts`，保留锁→manifest→删锁→最终快照/自验顺序；`tests/run-evidence.test.ts` 33 个旧测试全部保留并通过。
- adopted OP-010（operator，退出码/错误）：选项/目录/基线/label 等 spawn 前预检用 `RunInputError`（exit 2、input 结构、无栈）；运行期 unknown/failure/seal 失败折叠进 `RunResult.runEvidence`（ok=false、exit 1、保留稳定 code），不误报成参数错误。
- adopted OP-008（operator，并发/全量）：`npm run check` 按独占单进程执行，首次父工具窗口截断后确认无残留进程，用足够窗口独占完整重跑得 exit 0。
- not adopted OP-001：本包不改预算账本或新建共享协议，相关只读输入由既有 gate/evidence 管理。
- not adopted OP-002：本包不新增依赖 stderr 的非阻断 warning；输入错误走既有 RunInputError。
- not adopted OP-003：不安装 git hook，不涉及 linked worktree hook 路径。
- not adopted OP-004：文档托管块幂等合并不在本包。
- not adopted OP-005：文档检查器/config 经验不在本包；只改运行接线与证据服务。
- not adopted OP-006：doc_impact 由任务包 note 与 check-return 管；不新增 docs 更新机制。
- not adopted OP-007：dev-server HMR ignore 与运行证据接线无关。
- not adopted L-001：不新建跨入口共享判定，run-evidence core 已验收不改语义。
- not adopted L-002：unknown/拒绝集中纯判定已在已验收 run-evidence core；只接线并保留原语义。
- new：无新增（本包没有值得入库的新经验；allowed_paths 不含 GEN 路径，未写 GEN 文件）。

## 本次发现

无新增
