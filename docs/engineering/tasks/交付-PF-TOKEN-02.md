---
title: 交付记录 · PF-TOKEN-02 从执行合同确定性生成无损角色视图
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-token-02
last_verified: 2026-12-22
verified_against: 52d236303036db1e1ac64f283c62c77794fa526f
---

# 交付记录 · PF-TOKEN-02 从执行合同确定性生成无损角色视图

## 一句话结果

新增纯函数核心 `src/core/role-view.ts`、独立 CLI `src/tools/role-view.ts` 与 30 个 `node:test`，从已验收的 `project-flow-exec-contract` 原文为 builder/auditor/reviewer/ops 确定性生成完整无损、角色只叠加非权威指导的视图，并以源合同重编译整份逐字节校验拒绝任何漂移与旧摘要；实现与测试在本地提交 `52d236303036db1e1ac64f283c62c77794fa526f`，证据与回执在其后的本地提交 D。定向测试 30/30、既有 exec-contract 26/26、typecheck、docs:check、task validate、diff check 与 check-return 均通过；`npm run check` builder 自跑 exit 1（tests 2084 / pass 2082 / fail 2，失败为既有的 `tests/managed-job-cli.test.ts` M4 与 `tests/perf.test.ts` P1，疑似并行全量测试争用所致），随后由 lead 在独占全权限 shell 代跑取得 exit 0（tests 2084 / pass 2084 / fail 0 / cancelled 0 / skipped 0，duration_ms 293693.984，HEAD `9402dd476fd30b8977f7514b47fd29753665fbc4`，日志 `/tmp/pf-lead-recheck-pf-token-02.log`、`.exit` 为 `0`），C5 满足；回执仍保持 status=`DONE_WITH_UNVERIFIED`（其他未验证项仍在）。

## 变更文件

- `src/core/role-view.ts`
- `src/tools/role-view.ts`
- `tests/role-view.test.ts`
- `docs/engineering/evidence/PF-TOKEN-02/C1.md`
- `docs/engineering/evidence/PF-TOKEN-02/C2.md`
- `docs/engineering/evidence/PF-TOKEN-02/C3.md`
- `docs/engineering/evidence/PF-TOKEN-02/C4.md`
- `docs/engineering/evidence/PF-TOKEN-02/C5.md`
- `docs/engineering/evidence/PF-TOKEN-02/C6.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过 | `src/core/role-view.ts` 导出纯函数 `compileRoleView(contractRaw, role)` 与 `checkRoleView(contractRaw, role, viewRaw)`；成功 view 含 `schemaVersion:1`、`kind:'project-flow-role-view'`、`role`、`contractSha256`（原文 UTF-8 sha256）、`contractByteLength`、`contract`（原样解析对象逐值 deepEqual）、非权威声明 `roleGuidance`；八类哨兵与未知额外字段保留测试通过。见 `docs/engineering/evidence/PF-TOKEN-02/C1.md`。 |
| C2 | 通过 | 四角色同一 contract 的 `contract` JSON 值、`contractSha256`、`contractByteLength` 完全一致，仅 `role` 与非权威 `roleGuidance` 不同，guidance 准确写明 builder/ops 按合同可写、auditor/reviewer 只读且不得用视图改变合同/权限/证据要求；`checkRoleView` 从源合同与 role 重新编译后整份逐字节比较（不信任 view 自报 hash），删改 objective/条件/路径/经验/停止规则/回执义务/source hash、role 不符、guidance 改动、伪造 hash 与单字节/空白/尾换行改动均返回 `ROLE_VIEW_DRIFT`。见 `docs/engineering/evidence/PF-TOKEN-02/C2.md`。 |
| C3 | 通过 | 只接受 `project-flow-exec-contract`、`schemaVersion:1`、必填形状完整且无 `{{...}}` 占位合同；坏 JSON/空/缺字段/未知 role 均失败不产 view；核对 `digest_function==='canonicalAuthoringTaskBookDigest'`、`joint_digest===declared_digest===authoring.content_sha256`、`planning_only_authority===false`、`legacy_planning_only_accepted===false`；仅 planning 摘要复用/旧标志返回稳定 `LEGACY_PLANNING_DIGEST`，联合/声明/authoring 不符返回 `AUTHORING_DIGEST_MISMATCH`；成功 view 原样带所有 source hash，`roleGuidance` 明示只消费上游已验合同、不重算/不独立认证 task/book 原字节。见 `docs/engineering/evidence/PF-TOKEN-02/C3.md`。 |
| C4 | 通过 | `node src/tools/role-view.ts compile --contract=<file> --role=<role> --out=<file> [--force] [--json]` 与 `check --contract=<file> --role=<role> --view=<file> [--json]` 可脱离 runner 独立运行；帮助锁定 exit 0 成功 / exit 1 语义拒绝 / exit 2 参数或 IO 错误；同 contract+role 输出字节一致，不写时钟/cwd/uid/随机数/环境默认值；无 `--force` 拒绝覆盖已有 out（exit 2），失败不留半成品且不损坏已有目标；同目录临时文件写入后原子 rename；成功 JSON 含 role、contractSha256、viewSha256、ok；check 只读并按重编译字节比较。见 `docs/engineering/evidence/PF-TOKEN-02/C4.md`。 |
| C5 | 满足 | `node --test tests/role-view.test.ts` exit 0：tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0；`node --test tests/exec-contract.test.ts` exit 0：tests 26 / pass 26 / fail 0；`npm run typecheck` exit 0；`npm run docs:check` exit 0；`npm run check` builder 自跑 exit 1（tests 2084 / pass 2082 / fail 2；既有 M4 与 P1，保留记录），随后 lead 在独占全权限 shell 以 HEAD `9402dd476fd30b8977f7514b47fd29753665fbc4` 代跑 exit 0：tests 2084 / pass 2084 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 293693.984，日志 `/tmp/pf-lead-recheck-pf-token-02.log`、`.exit`=0，两条失败未重现（详见 C5 与「需要决定」lead 裁决）。 |
| C6 | 通过（交付门待提交后核对） | 相对冻结基线 S=`1e8f2db8b210d851b3f1fec68984d0da6196a7fe`，`git diff --name-status --no-renames S` 仅显示 allowed_paths 内 10 个新增普通文件，`git diff --check S` exit 0；无符号链接、无新依赖、未改 forbidden_paths；`node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02.task.json --json` exit 0；实现+测试提交 I 与后续证据/回执提交 D 均为本地提交，不 push、不 gate。见 `docs/engineering/evidence/PF-TOKEN-02/C6.md`。 |

## 验证证据

### 红绿对（同一 check-return 命令：先真实红灯 exit 1，修正回执后绿灯 exit 0）

先以不完整草稿回执运行：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02.md --repo=. --base=1e8f2db8b210d851b3f1fec68984d0da6196a7fe --json
EXIT=1
{"schemaVersion":1,"ok":false,"summary":{"errors":19,"warnings":0},"findings":[{"rule":"CR-02","severity":"error","message":"criterion C1 does not appear in the receipt body",...}]}
(19 errors；含 CR-02 缺 C1–C6、缺节等)
```

补齐十节回执与本证据后，同一命令：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02.md --repo=. --base=1e8f2db8b210d851b3f1fec68984d0da6196a7fe --json
EXIT=0
{"schemaVersion":1,"ok":true,...}（最终实际输出见本次提交前的最终运行；ok=true、errors=0）
```

### 其它真实命令与退出码（cwd = worktree 根）

```
$ node --test tests/role-view.test.ts
ℹ tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0
ℹ duration_ms 12718.084916
EXIT=0

$ node --test tests/exec-contract.test.ts
ℹ tests 26 / pass 26 / fail 0
EXIT=0

$ npm run typecheck
> tsc --noEmit
EXIT=0

$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
EXIT=0

$ node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02.task.json --json
{"schemaVersion":1,"ok":true,"taskPath":"docs/engineering/tasks/PF-TOKEN-02.task.json","id":"PF-TOKEN-02","role":"builder","head":"128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4","base":"1e8f2db8b210d851b3f1fec68984d0da6196a7fe","errors":[],"warnings":[]}
EXIT=0

$ git diff --check 1e8f2db8b210d851b3f1fec68984d0da6196a7fe
EXIT=0（无输出）

$ node src/tools/role-view.ts --help
usage: ... compile ... check ... --help; exit codes: exit 0 success; exit 1 semantic rejection (invalid contract, invalid role, role-view drift); exit 2 argument or IO error, including refusing to overwrite an existing --out without --force; ...
EXIT=0

$ npm run check
EXIT=1
ℹ tests 2084 / pass 2082 / fail 2 / cancelled 0 / skipped 0 / todo 0 / duration_ms 1046200.250917
失败：tests/managed-job-cli.test.ts:964 M4 restart recovery（expected [] / actual ['succeeded:a1']）；tests/perf.test.ts:62 P1 perf 列表 2437ms 超过 2s 粗阈值
日志：/tmp/pf-token-02-npm-check.log

# lead 独占全权限 shell 代跑（DSH danger-full-access，工作树 clean，HEAD 9402dd476fd30b8977f7514b47fd29753665fbc4）
$ (lead) npm run check
EXIT=0
ℹ tests 2084 / pass 2084 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 293693.984
日志：/tmp/pf-lead-recheck-pf-token-02.log；/tmp/pf-lead-recheck-pf-token-02.exit 内容 0（这是 lead 代跑，不是 builder 自跑；原两条失败未重现）
```

CLI 成功摘要样例含固定字段 `role`、`contractSha256`、`viewSha256`、`ok`；全部 C1–C4 反例与正例见 `docs/engineering/evidence/PF-TOKEN-02/C1.md`–`C4.md`。

## 未验证

- C5 的 `npm run check`：builder 自跑 exit 1 已保留原始记录；lead 在独占全权限 shell 代跑 exit 0（tests 2084 / pass 2084 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 293693.984，HEAD `9402dd476fd30b8977f7514b47fd29753665fbc4`，日志 `/tmp/pf-lead-recheck-pf-token-02.log`，`.exit` 为 `0`），此前两条既有失败未重现，故 C5 满足。如实说明：该全量结果来自 lead 代跑，不是 builder 本会话自跑。
- 未做并发多进程同时写同一 out、断电/磁盘故障注入下的原子写压力测试；只覆盖任务书要求的覆盖保护、失败不留半成品与半成品清理路径。
- 未验证 Windows/其它 Node 版本；只在 macOS + Node v24.14.1 上运行。
- 未调用真实模型、网络、凭据，也未测量或声称 token/费用节省（非目标）；未接线 `src/cli.ts`、runner、现有 dispatch/brief/check-return（非目标）。

## 派单预算

- 估算：120 有效分钟，可延长 60 分钟；confidence=medium；basis=新增纯函数合同投影/校验核心、独立 CLI、四角色矩阵与哨兵/漂移/错误 fixture 测试。
- 实际：本会话墙钟约 35 分钟（2026-12-22 22:29–23:05 左右，含全量 check 约 17 分钟等待）；calls/tokens=unknown；未安装依赖、未产生费用。

## 自决记录

- 决定：`contract` 直接使用 `JSON.parse(contractRaw)` 的原对象完整保留（含未知额外字段），序列化固定为 `JSON.stringify(view, null, 2) + '\n'`。理由：契约要求逐值 deepEqual 且确定性字节；影响：无字段裁剪/重建，重复编译字节一致。
- 决定：`checkRoleView` 不采信 view 自报的 contractSha256/viewSha256，先整体验证源合同，再以同源纯函数重编译并做整份字符串逐字节比较。理由：避免伪造 hash/guidance/条件绕过；影响：任何空白/尾换行/字段/role 改动均为 `ROLE_VIEW_DRIFT`。
- 决定：只消费上游已验合同，不重算/不独立认证 task/book 原字节；限制写入 `roleGuidance` 与证据，source hash 原样保留。理由：非目标明确禁止越权重新认证；影响：信任边界清晰。
- 决定：提交拆分为 I=`52d236303036db1e1ac64f283c62c77794fa526f`（实现+测试）与 D（证据+回执）；`verified_against` 写受测实现提交 I 的完整 OID。理由：回执无法包含所在提交自身哈希且派工明示此口径；影响：D 只追加证据与回执，不改受测代码/测试。
- 决定：全量 check 失败如实保留原输出与退出码，status 用 `DONE_WITH_UNVERIFIED`，不修改任何基线测试/源码/脚本。理由：失败用例在 allowed_paths 外且疑似并行负载争用；影响：需 lead 独占复跑（见「需要决定」）。
- 更新：lead 已在独占全权限 shell 代跑 `npm run check` exit 0（tests 2084 / pass 2084 / fail 0 / duration_ms 293693.984，HEAD `9402dd476fd30b8977f7514b47fd29753665fbc4`，日志 `/tmp/pf-lead-recheck-pf-token-02.log`），裁决通过、无需修；据其通知最小更新 C5 与回执并提交，status 仍保持 `DONE_WITH_UNVERIFIED`（其他未验证项仍在）。
- 失误披露：本会话曾错误启动第二个全量 check 与首个后台 check 重叠，可能加剧资源竞争；未改代码/脚本，已停止重复运行并将该事实写入 C5 与未验证。

## 需要人工复核

无。

## 需要决定

- needs: lead
- blocking: false
- question: `npm run check` builder 原运行 exit 1（typecheck 通过；tests 2084 / pass 2082 / fail 2），失败为未改动的既有 `tests/managed-job-cli.test.ts` M4 restart recovery 与 `tests/perf.test.ts` P1 列表 2437ms 超过 2s 阈值；运行期间主机有并行全量测试且本会话误重复启动过一个重叠 check，疑似资源争用，且两条失败用例不在本任务 allowed_paths 内。请 lead 在独占/低负载环境全权限复跑 `npm run check` 并裁决是否接受本交付。
- options: (a) 由 lead 在独占/低负载环境（DSH danger-full-access）以同一 HEAD 复跑 `npm run check`，通过后通知我做 C5/回执最小更新并再提交；(b) 先定位并修复这两条既有失败再重跑全量。
- recommendation: 采用 (a)：新增 30 tests、既有 exec-contract 26 tests、typecheck、docs:check、task validate、diff check 与 check-return 均通过；两条失败用例及其源文件均未改动，且观测到明显并发负载与耗时超阈值，优先在独占环境复跑确认。
- consequence: 裁决前 C5 不得视为全量通过、回执保持 DONE_WITH_UNVERIFIED；若独占复跑仍失败，需回到基线定位并重新评估本交付，实现与测试本身无需改动。
- 裁决: lead 2026-12-22 在独占全权限 shell（DSH danger-full-access）、cwd `/Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02`、HEAD `9402dd476fd30b8977f7514b47fd29753665fbc4`（worktree clean）代跑 `npm run check`：exit 0，tests 2084 / pass 2084 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 293693.984；日志 `/tmp/pf-lead-recheck-pf-token-02.log`，`/tmp/pf-lead-recheck-pf-token-02.exit` 为 `0`。原两条失败未重现；lead 裁决通过、无需修，C5 记为满足；blocking 改 false，回执 status 仍保持 DONE_WITH_UNVERIFIED（其他未验证项仍在）。

## 经验系统交付检查

- L-001（adopted）：`checkRoleView` 复用 `compileRoleView` 的同一纯函数判定（先验证源合同再重编译逐字节比较），不复制条目条件；测试对同一坏合同分别走 compile 与 check 断言稳定 finding 码（如 `AUTHORING_DIGEST_MISMATCH`、`INVALID_ROLE`）。
- L-002（adopted）：所有校验收敛到接受 `unknown` 的共享纯函数并 fail-closed：坏 JSON/空/缺字段/占位/未知 role/错误摘要字段均显式给出稳定错误码且 `view=null`；正反用例（四角色成功 vs 各反例拒绝）同时锁定会红/不会红。
- OP-001（not adopted）：本任务只读一份显式合同并写显式输出，不涉及用户级共享状态合并/脱敏。
- OP-002（not adopted）：本工具不新增非阻断 warning/stderr 消费者；语义拒绝通过 JSON findings 与 exit 1 表达。
- OP-003（not adopted）：不安装 git hook，也不涉及 linked worktree hook 路径。
- OP-006（not adopted）：本任务只有 doc_impact note，不改 doc_impact↔实际文件核对机制。
- 检索记录：operator=ok（7 条）、project 命中 L-001/L-002（已注入并采纳）、kit=unavailable（通用经验目录不存在，未检索，不能写“无匹配”）；未改任何账本/kit/GEN 文件。
- new：1 条候选（见「本次发现」）；lead 已通过 `lesson add` 记入 operator ledger 为 OP-008（全量测试独占运行），未写 GEN 文件、未改任何账本/kit。

## 本次发现

- 采纳 L-001、L-002；未采纳 OP-001、OP-002、OP-003、OP-006。
- 触发信号: 多个会话或重复启动在同一主机并行运行全量 `npm run check`/`node --test tests/*.test.ts` 时，既有定时/性能用例出现非确定性失败（性能阈值超时、竞态断言状态偏移）
- 一句话结论: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- 证据: PF-TOKEN-02 全量 `npm run check` exit 1：tests 2084 / pass 2082 / fail 2（tests/managed-job-cli.test.ts:964 M4 期望 [] 实得 ['succeeded:a1']；tests/perf.test.ts:62 P1 list 2437ms 超过 2s）；运行期间 ps 可见多个并行 npm test/node --test 进程及本会话重叠 check；定向 30/30 与既有 exec-contract 26/26 通过
- 适用范围: 在共享主机上并行派工的子会话及其全量测试/性能门禁；单测和定向测试仍可并行
- 失效条件: 测试运行器提供隔离的独占资源配额或全量套件不再含时序敏感的性能/竞态断言
- 复核日期: 2026-12-22
