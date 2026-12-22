# C4 证据 — 被审包 C1–C6 逐条抽验与定向测试

审计对象：PF-RUN-EVIDENCE-02（前台 run-evidence 接线单包）。
任务判据原文：docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json；回执逐条 :35-40；被审证据
docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md…C6.md（blob/SHA 绑定见 chain-integrity.md）。
以下命令均在 final worktree cwd 实际执行；本席未改任何被审文件。

## 1. 本席实跑命令与退出码（最终复跑）

| 命令 | exit | 关键输出 |
|---|---|---|
| node --test tests/run-evidence-runner.test.ts | 0 | tests 32 / pass 32 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 14366.982667；stderr 空（rerun-runner-32.*） |
| node --test tests/run-evidence-runner.test.ts tests/run-evidence.test.ts tests/run.test.ts tests/run-budget.test.ts | 0 | tests 145 / pass 145 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 31534.493042；stderr 空（rerun-targeted-145.*） |
| npm run typecheck | 0 | tsc --noEmit 成功，stderr 空（rerun-typecheck.*） |
| npm run docs:check | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0）。（rerun-docs-check.*） |
| node src/cli.ts help | 0 | 输出 :9-10 列出成对 --run-evidence-root/--run-evidence-label 及与 --dry-run/--budget-*/--managed 互斥（help-output.txt） |

补充：早前同样命令亦记录在 runner-32.log、targeted-145.log、runner-tests.log、targeted-tests.log、typecheck.log、docs-check.log（均 exit 0）；以 rerun-* 为准。
测试共 32 项（新增文件 tests/run-evidence-runner.test.ts 仅用 node:test/assert、临时目录/local git/fake executable；无网络/真实模型，见 :1-27 与全文件检索无 http/fetch/node:net）；
按测试名归属 C1=9、C2=9、C3/C4 fixture=2、C4=11、C5=1。

## 2. 被审 C1–C6 逐条抽验

| Criterion | 声明/定位（被审回执与证据） | 本席只读命令/读回 | 退出码/关键输出 | 判定 |
|---|---|---|---|---|
| C1 范围、显式选项与兼容边界 | 回执 :35；C1.md:3-14；src/cli.ts:233-234,921-964,1003-1004；src/commands/run.ts:489-533,1564 | 读源码确认：选项成对/非空/isValidLabel/--dry-run/预算两选项均在 runTask 开头抛 RunInputError；CLI --managed 在 acceptManagedRun 前 exit 2；evidenceOption===undefined 时 runEvidence 不注入；实跑新增的 9 个 C1 测试（tests/run-evidence-runner.test.ts:255-409）与 help | tests 32/32；C1 9/9；help :9-10 含两选项和互斥；RunResult.runEvidence 条件 :1564；旧 145 定向全过 | met |
| C2 独立 clean clone、baseline、begin 绑定，拒绝先于副作用 | 回执 :36；C2.md:3-16；src/commands/run.ts:721-761,911-947；src/commands/run-evidence.ts:159-230,249-278,479-555 | 读回：resolveGitSha(dir,delivery.base) 证据模式强制且校验完整 OID；precheck 检查 realpath≠task repo、toplevel、common-dir 不同、HEAD==baseline、porcelain 全空、root/label 未占用；claim workspace=realpath、baseline=baseSha、taskSha256=admission.taskBytes、sessionId=runId、label；limit=1；新增 9 个 C2 测试（:411-573）覆盖真实 clone/worktree/脏/不可解析 base/label 占用及无副作用 | tests 32/32；C2 9/9；precheck 无写；beginRunEvidence 在 queue/start/spawn 前（:914 vs :1060-1101）；拒绝时无 claim/ledger/spawn 断言通过 | met |
| C3 可导入 I/O 服务与既有 CLI | 回执 :37；C3.md:3-14；src/commands/run-evidence.ts:1-150,479,619,858；src/tools/run-evidence.ts:13-18,96-133 | 读回：tools 只做 argv/emit/退出码适配并调用同一 begin/seal/verify；service 顶层只定义函数/常量，无 argv/stdout/exitCode/I/O 副作用（:1-150；测试 :575-581 子进程 import 输出为空）；src/core/run-evidence.ts 未在 diff；旧测试 diff 仅白名单增加 ../commands/run-evidence.ts（tests/run-evidence.test.ts:1139-1149）；seal 顺序 :733 写 manifest→:734-740 删锁→:742 快照/自验；旧 33 测试随定向 145 全过 | tests 145/145；import 退出 0 且 stdout/stderr 空；完整 fixture 服务+独立 CLI verify exit 0（:583-627，测试内断言）；core 未改 | met |
| C4 Runner 生命周期、raw bytes、诚实 unknown | 回执 :38；C4.md:3-16；src/commands/run.ts:489-533,719-761,841-947,1089-1187,1379-1388,1479-1519,1564,1642-1655；src/commands/run-evidence.ts:102-149 | 读回：begin 在 runId:828 之后、queue:1063/start:1077/spawn:1101 之前；seal 恰一次（attempt 后 :1380；catch :1492；标志 :860-861）；raw Buffer（spawn 去 encoding :1101-1107；stdout/stderr Buffer 原样 :1125-1130，CRLF/无效 UTF-8 保留）；exitCode=spawnResult.status（:1176，不 replacement）；metadata completion/outputComplete/usage/tempWrites/tempAllowlist/toolPermissions=null 与 missingRoles 原因（:133-148）；普通 fake unknown → ok=false/exit 1（:1381-1387,1515-1523）；完整 fixture 可 success；RunResult 字段 :251-264 和 human :1642-1655；实跑新增 11 个 C4 测试（:633-909）覆盖普通 fake、顺序、raw bytes、timeout、spawn error、本地同步异常、auth、seal 失败不重试、ALREADY_SEALED、human | tests 32/32；C4 11/11；32/32 及 145/145 均 exit 0；普通 fake 测试断言 unknown；完整 fixture verify exit 0 | met |
| C5 离线测试、独立 verify 与全量自检 | 回执 :39,44-58；C5.md:1-14；tests/run-evidence-runner.test.ts:1-952；外部日志见 full-check-and-verdict.md | 本席实跑 32、145、typecheck、docs:check 全部 exit 0；读回新测试 32≥22、无网络/真实模型；C5 测试 :915-952 断言独立 CLI verify 磁盘原件成功、篡改 stdout 一字节与删 stderr 均 status 1/failed；读回 builder /tmp 全量日志统计 2278/2278、fail 0（无独立重跑，限制见 C5 证据）；I→D diff 仅 7 文档无 src/tests | 32/32、145/145、typecheck 0、docs:check 0；verify 测试内 clean exit 0、tamper/deleted exit 1；builder 全量仅只读核对 | met（全量重跑未验证，见下） |
| C6 范围、交付门与只读边界 | 回执 :40；C6.md:3-13；docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md | 本席 git diff --name-status S5..D 13 路径全 allowed/无 forbidden；git diff --check S5 exit 0；task validate exit 0/errors[]/warnings[]；submission D 存在、worktree clean、无 push/gate；回执十节完整、check-return exit 0/0/0；见 scope-and-boundaries.md、check-return.md | 13/13 allowed；diff --check 0；task validate 0；check-return JSON ok true/errors 0/warnings 0 | met |

## 3. 负例/反向证据

- 被审 task C4 要求“普通 fake classification=unknown 不得 success”：测试 :633-741 断言 exit 1、runEvidence.ok=false、classification='unknown'；本席复跑通过。
- C4 要求“exitCode 用真实 status 或 null，不推断 completion/outputComplete”：run.ts:1176 使用 spawnResult.status；run-evidence.ts:133-148 将 completion/outputComplete/usage/temp/toolPermissions 置 null；测试 :717-741、:795-833 断言 null；复跑通过。
- C4 原始字节：测试 :743-769 用 CRLF、0xff/0xfe/0x80/0x00 注入，逐字节 deepEqual 通过；不是 UTF-8 往返。
- C5 独立 verify 负例：测试 :915-952 对 runner pack 独立 verify 成功，篡改一字节/删 raw 角色均失败；复跑通过。
- C3 旧断言未弱化：git diff S5..D -- tests/run-evidence.test.ts 仅导入白名单扩展 5 行（无删除断言）。
- 未发现被审 C1–C6 的 P0/P1/P2 验收缺陷。
结论：C4 met（全量自检的外部日志限制不构成 C1–C4 证据缺陷）。
