---
title: 交付记录 · PF-RUN-EVIDENCE-01 一次写入的隔离运行原始证据包与范围核验
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-run-evidence-01
last_verified: 2026-12-22
verified_against: 52f87961b216516f52760cd87acf5768c1811475
---

# 交付记录 · PF-RUN-EVIDENCE-01 一次写入的隔离运行原始证据包与范围核验

## 一句话结果

新增纯函数核心 `src/core/run-evidence.ts`、仅用 Node 内建模块的独立 CLI `src/tools/run-evidence.ts` 与 33 个离线 node:test（`tests/run-evidence.test.ts`）：begin 以独占创建占用 root+label 并把唯一 invocationId/sessionId/workspace/baseline/task sha256 绑定进 claim；seal 只成功一次，保存七种原始角色原字节并原子发布可重验 manifest（缺失角色显式 missing+原因）；verify 从磁盘字节重算长度、sha256、文件集合与真实 git diff（`--no-renames`，含 committed/staged/untracked），复用 `src/core/glob.ts` 匹配 allowed/forbidden（forbidden 优先），从原件按 success/failure/unknown 重新分类并输出 observation-only（enforced:false）的派生分析。实现与 C1–C5 证据已提交在 I=`52f87961b216516f52760cd87acf5768c1811475`，C6 与回执随后提交。定向测试（33/33）、typecheck、docs:check、task validate、git diff --check 与 check-return（提交 D 上 exit 0、errors=0/warnings=0）均 exit 0；全量 `npm run check` 已由 lead 在 cwd 本 worktree、运行 HEAD `db4453f91906570c1c95d18d1cd94dafb3ea1814`（当时 clean）、DSH danger-full-access shell 独占代跑通过：exit 0，tests 2087 / pass 2087 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 264181.963292（日志 `/tmp/pf-lead-recheck-pf-run-evidence-01.log`，exit 文件 `/tmp/pf-lead-recheck-pf-run-evidence-01.exit` 内容 0）；先前并发 load 下的失败未在独占运行中重现。新经验已由 lead 用 lesson add 抓取为 OP-009（operator ledger）。status 保持 DONE_WITH_UNVERIFIED（其余范围未验证如实保留）。

## 变更文件

- `src/core/run-evidence.ts`
- `src/tools/run-evidence.ts`
- `tests/run-evidence.test.ts`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C1.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C2.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C3.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C4.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C5.md`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C6.md`

## 逐条判据结论

- **C1 通过**：`src/core/run-evidence.ts` 提供 claim/manifest 类型与校验，`src/tools/run-evidence.ts` 提供 `begin`/`seal`/`verify` 独立 CLI；label 限单路径段并以 `mkdirSync(root/label)` 原子独占，claim 用 `wx` 独占写，二次/并发 begin 只一个成功且原 claim 字节不变；seal 由 manifest 存在检查 + `.seal-lock` 独占锁 + `linkSync` 独占发布保证至多成功一次，失败/成功包都不可覆盖；无 claim、无 manifest 残包与非法 label 均非成功。证据：`docs/engineering/evidence/PF-RUN-EVIDENCE-01/C1.md`；测试 9 个（含 8 并发 begin 恰好 1 胜者、重复 label exit 2 且字节不变）。
- **C2 通过**：manifest 逐项列出 request/stdout/stderr/final/budget-before/budget-after/session-trace 七种角色的相对路径 `raw/<role>`、byteLength、sha256，缺失角色显式 `status:'missing'` + reason（未给原因也回退非空原因）；顶层含 label/invocationId/sessionId/exitCode/completion/scope/manifestSha256；原件按字节复制不做换行/编码归一化（夹具含 CRLF 与 0xFF 0xFE 无效 UTF-8），verify 从磁盘重算全部长度/sha256/文件集合并拒绝缺失、多出未列文件、改一字节、删 manifest、改/重算 manifest 哈希、路径逃逸与符号链接；分析输出固定 `derived:true` 且带 manifestSha256，不写回原件。证据：`docs/engineering/evidence/PF-RUN-EVIDENCE-01/C2.md`；测试 9 个。
- **C3 通过**：begin 用只读 git 事实核对 workspace 独立 checkout（realpath 与 task.repo.path 不同、git common dir 不同、toplevel 等于自身、HEAD==baseline、status 干净）；seal/verify 用真实 `git diff --name-status -z --no-renames <baseline>` 合并 `ls-files --others` 未跟踪文件，直接复用 `src/core/glob.ts` 的 `matchesAny` 对照 claim 内嵌任务的 allowed/forbidden（forbidden 优先），不符逐条列 `outOfBounds` 与 violations；tempWrites 未入 allowlist 记违规，temp/toolPermissions 缺失或未知 → scope unverified + classification unknown；`isolation` 恒为 `observation-only`/`enforced:false`，toolPermissions 声明的 enforcement 只记 `claimedEnforcement` 并被忽略。证据：`docs/engineering/evidence/PF-RUN-EVIDENCE-01/C3.md`；测试 6 个。
- **C4 通过**：`classifyRunEvidence` 为 seal/verify 共用纯函数，只产出 `success|failure|unknown`，不读取 capture 的 `claimedSuccess`；仅完整性通过、七角色 present、exitCode 0、completion complete、outputComplete true、usage input/output/total 明确、temp 合法且 toolPermissions 已声明、无范围违规才 success；非零退出/明确 incomplete/写范围违规且证据完整为 failure；缺角色、缺/非法 exitCode/completion/outputComplete/usage、完整性失败、范围未知为 unknown（缺 usage 时 `run.usage=null` 不为 0）；summary 含 classification/verification/scope/isolation/reasons/manifestSha256 与“不是任务验收”的 note；verify 不改原件，`--out` 只写 pack 外新文件（覆盖或写进 pack exit 2）。证据：`docs/engineering/evidence/PF-RUN-EVIDENCE-01/C4.md`；测试 7 个（含纯函数/seal/verify 一致性、`--out` 覆盖与路径保护）。
- **C5 通过（lead 独占代跑全量 check 通过）**：`tests/run-evidence.test.ts` 33 个离线 node:test（≥20），用临时 git 仓/独立 clone/假本地 harness 覆盖 end-to-end、重复与并发 label、缺失/多出/篡改/字节保留、范围新增修改删除/forbidden、temp/toolPermissions 已知未知、success/failure/unknown 边界、失败也保留不可覆盖、分析不改原件、退出码与 `--out` 保护；`node --test tests/run-evidence.test.ts` exit 0（tests 33 / pass 33 / fail 0）；`npm run typecheck`、`npm run docs:check`、task validate、`git diff --check` 均 exit 0。全量 `npm run check` 由 lead 2026-12-22 在 cwd `/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-01`、运行 HEAD `db4453f91906570c1c95d18d1cd94dafb3ea1814`（当时 clean）、执行者 lead 的 shell（DSH danger-full-access）独占代跑：exit 0，tests 2087 / pass 2087 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 264181.963292；日志 `/tmp/pf-lead-recheck-pf-run-evidence-01.log`，exit 文件 `/tmp/pf-lead-recheck-pf-run-evidence-01.exit`（内容 0）。此前并发 load 下的失败未在独占运行中重现，无需修复；C5 记为满足。证据：`docs/engineering/evidence/PF-RUN-EVIDENCE-01/C5.md`。
- **C6 通过（本地提交与范围已满足；全量 check 已由 lead 独占代跑通过）**：相对冻结基线 S=`1e8f2db8b210d851b3f1fec68984d0da6196a7fe` 的差异仅为 allowed_paths 内普通新增文件（`src/core/run-evidence.ts`、`src/tools/run-evidence.ts`、`tests/run-evidence.test.ts`、C1–C6 证据与回执），无符号链接、无新依赖、未改 `src/cli.ts`/`src/commands/**`/既有源码/测试/规则/任务包/任务书/只读输入；`git diff --check S` exit 0；`node src/cli.ts task validate ... --json` exit 0（errors=[], warnings=[]）；未 push、未 gate、未合并 main；本地提交 I=`52f87961b216516f52760cd87acf5768c1811475`（实现+测试+C1–C5 证据）与后续 D/E（C6、回执、check-return 记录）。证据：`docs/engineering/evidence/PF-RUN-EVIDENCE-01/C6.md`。

## 验证证据

先红（真实过程）：首次 `node --test tests/run-evidence.test.ts` → exit 1：`SyntaxError [ERR_INVALID_TYPESCRIPT_SYNTAX]: Expected ',' got '<lexing error>'`（测试内嵌假 harness 转义写错）；修复夹具后再次运行 → exit 1，33 个测试中 24 个失败，seal 返回 `verification.errors: ["unexpected-file:.seal-lock"]`（runSeal 在释放 `.seal-lock` 前读取 pack 快照，锁文件被完整性强验判为多出未列文件）。后绿：修改 `runSeal` 在快照重验前释放锁（finally 保留兜底清理），`node --test tests/run-evidence.test.ts` → exit 0，tests 33 / pass 33 / fail 0。

可复现定向先红→后绿（仅临时去掉“快照前删锁”，随后从备份逐字节恢复，恢复后 sha256=`11b64989660aecb8d2c903e0fd80d613b6aa9b04bb0f8918706fef2452caa45e`）：

- 先红：`node --test --test-name-pattern='C2: manifest lists all seven raw roles' tests/run-evidence.test.ts` → exit 1（tests 1 / pass 0 / fail 1），`seal should succeed: {"schemaVersion":1,...,"errors":["unexpected-file:.seal-lock"],...,"classification":"unknown","reasons":["integrity:unexpected-file:.seal-lock"]}`；
- 后绿：恢复源码后同一命令 → exit 0（tests 1 / pass 1 / fail 0）；恢复后完整重跑新测试文件 → exit 0，tests 33 / pass 33 / fail 0 / duration_ms 50466.310333。

命令与退出码：

- `node --test tests/run-evidence.test.ts` → exit 0：tests 33 / suites 0 / pass 33 / fail 0 / cancelled 0 / skipped 0 / todo 0。
- `npm run typecheck` → exit 0（`tsc --noEmit`，无输出）。
- `npm run docs:check` → exit 0：`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- `npm run check`（lead 独占代跑，DSH danger-full-access）：exit 0，tests 2087 / pass 2087 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 264181.963292；cwd `/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-01`，运行 HEAD `db4453f91906570c1c95d18d1cd94dafb3ea1814`（当时 worktree clean）；日志 `/tmp/pf-lead-recheck-pf-run-evidence-01.log`，exit 文件 `/tmp/pf-lead-recheck-pf-run-evidence-01.exit`（内容 `0`）。此前 2026-12-22 22:54 前后在并发 load 下启动的全量运行被 lead 终止，属并发资源问题（无有效 exit code，不记为通过）；该失败未在独占运行中重现。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json --json` → exit 0：`{"schemaVersion":1,"ok":true,"taskPath":"docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json","id":"PF-RUN-EVIDENCE-01","role":"builder","head":"128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4","base":"1e8f2db8b210d851b3f1fec68984d0da6196a7fe","errors":[],"warnings":[]}`。
- `git diff --check 1e8f2db8b210d851b3f1fec68984d0da6196a7fe` → exit 0（无输出）。
- 独立 CLI 真实样例（临时 git 仓 + 假 harness）：begin exit 0（invocationId=`b1b73926-e574-4ab4-81d9-815dfb06af15`，sessionId=`session-demo`，baseline=`6cc7d42bd04501d93235efbfaf53947fc3394d01`，taskSha256=`0e3b39e76767c287687c0682dbb4414728937caf2b705d3f9263c6a8932e8cee`）；seal exit 0、verify exit 0：classification=`success`、verification.status=`verified`、scope.status=`verified`、changes=[{status:'M',path:'allowed/base.txt',verdict:'within-allowed'}]、manifestSha256=`ddeefa9df0d8cf3c1ead2d1a29ce88b08acf3f7c32873de5a3cd3435646e6541`、isolation.mode=`observation-only`、isolation.enforced=false。
- 负面路径（测试覆盖，exit 2 结构化 JSON、stderr 为空、无堆栈）：重复/并发 begin 失败 `LABEL_ALREADY_CLAIMED`；无 claim seal `CLAIM_MISSING`；已封存再 seal `ALREADY_SEALED`；`--out` 已存在 `OUTPUT_EXISTS`、写进 pack/覆盖原件 `OUT_PROTECTED`；用法/IO 错误 `USAGE` 等。
- check-return：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md --repo=. --base=1e8f2db8b210d851b3f1fec68984d0da6196a7fe --json` → exit 0，stdout `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`，stderr 为空。先在 D=`97e6677f89a48d68fae1644381bed016b963aae7` 上通过；提交 E（仅更新 C6/回执中的 check-return 记录）后在同一命令与最终 HEAD 上复跑 exit 0、errors=0、warnings=0。

## 未验证

（此前登记的全量 `npm run check` 未验证项已消解：lead 2026-12-22 在最终 HEAD `db4453f91906570c1c95d18d1cd94dafb3ea1814`（当时 clean，DSH danger-full-access）独占代跑 `npm run check` → exit 0，tests 2087 / pass 2087 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 264181.963292；日志 `/tmp/pf-lead-recheck-pf-run-evidence-01.log`，exit 文件内容 0。此前并发 load 下的失败未在独占运行中重现。）
- 未运行 gate、未 push、未 merge；按任务边界交由 lead。
- 未接 `src/cli.ts`、`run`/`dispatch`/managed-job 或既有 evidence 索引；未做真实模型/网络/凭据调用（超出范围）。
- 未在 Windows/Linux 或 Git SHA-256 仓库上实跑；仅验证 macOS + Node v24.14.1 + 本机 git。
- 未验证真实 OS 级隔离/沙箱（本任务只实现并诚实标注 observation-only，enforced=false）。

## 自决记录

- 决定：claim 内嵌任务包原字节（taskBase64）并绑定 taskSha256，seal 用 claim 内嵌字节封存 `raw/task.json` 并重算哈希；理由：begin 后任务文件即使被改动也不改变已 claim 一次 invocation 的范围契约；影响：任务包原字节成为证据之一，manifest `taskSha256` 与 claim 绑定。
- 决定：缺失的原始角色在 manifest 写 `status:'missing'` 且总是带非空原因（capture 的 `missingRoles[role]` 优先，否则固定回退原因）；理由：显式缺失不得静默略过；影响：完整性可给出角色状态而分类因缺角色为 unknown，失败包仍封存且不可再 seal。
- 决定：证据完整但出现非零退出/明确 incomplete/写范围或 temp 违规 → `failure` 且 `ok:true`（exit 0 输出 summary）；缺数据/完整性失败/范围未知 → `unknown` 且 `ok:false`（seal/verify exit 1）；理由：失败运行也是证据完整的被观察结果，缺数据才是不足；影响：调用者按 classification 与 ok 区分。
- 决定：scope 中 temp 数据缺失或 toolPermissions 缺失/未知记为 `scope.status='unverified'`，classification 取 unknown（不降为 failure）；理由：未知写集不足以判定通过也不足以判定失败；影响：toolPermissions 与 temp 声明缺失时不会给出 success/failure。
- 决定：`toolPermissions` 自报 `enforced:true` 等只记 `claimedEnforcement:true` 并写 reason `tool-permission-enforcement-claim-ignored`，isolation 恒为 observation-only / enforced:false / osSandbox:false；理由：声明不能冒充 OS 证明；影响：不产生任何安全证明。
- 决定：seal 在写 manifest 后、`readPackSnapshot` 重验前删除 `.seal-lock`（finally 仍兜底清理）；理由：锁文件是本次流程的临时状态，不得被完整性校验当作“多出未列文件”；影响：seal 成功时 pack 仅含 claim/manifest/raw 文件，重验通过。
- 决定：并发 full check 的终止只如实记录、不重跑、不改基线测试；理由：lead 明确指示并发 full check 会导致序列/性能类误红，由 lead 独占代跑；影响：lead 随后在最终 HEAD `db4453f91906570c1c95d18d1cd94dafb3ea1814` 独占代跑 `npm run check` 通过（exit 0，tests 2087 / pass 2087 / fail 0），C5 记为满足，原 blocking 条目由 lead 裁决关闭（blocking=false）。
- 决定：提交拆分 I=`52f87961b216516f52760cd87acf5768c1811475`（实现+测试+C1–C5 证据）、D=`97e6677f89a48d68fae1644381bed016b963aae7`（C6+本回执）、E=`db4453f91906570c1c95d18d1cd94dafb3ea1814`（check-return 记录）、其后最小更新提交（C5/回执记录 lead 独占代跑通过与裁决）；`verified_against` 写受测实现提交 I；理由：回执无法指向包含自身的提交；lead 接受该口径（见 `## 需要决定`）。

## 需要人工复核

无。

## 需要决定

- needs: lead
- blocking: false
- question: 原问题：全量 `npm run check` 尚未取得通过：2026-12-22 约 22:54 启动的 `npm run check` 与其它并发 full check 同跑导致 load>200，被 lead 于约 23:02 主动终止（无有效 exit code）；按 lead 指示未重跑。请 lead 在四支交付后独占、全权限在工作树 /Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-01 的最终 HEAD 上代跑 `npm run check` 并回传结果。
- options: (a) lead 全权限代跑 `npm run check` exit 0 后通知，本子会话最小更新 C5/回执并提交；(b) 若失败仅为既有 tests/c2-native-observer.test.ts 的 /bin/ps 沙箱 EPERM watchdog 项，请 lead 判定为环境基线未验证或另行处理；(c) 若出现其它失败，需修复后重新提交/复验。
- recommendation: 采用 (a)（已执行）：lead 独占代跑通过，无需修复；定向测试 33/33、typecheck、docs:check、task validate、git diff --check 均通过。
- consequence: 已消解：lead 独占代跑 `npm run check` exit 0（tests 2087 / pass 2087 / fail 0），C5 满足；status 仍保持 DONE_WITH_UNVERIFIED，仅因其余范围未验证如实保留。
- 裁决: lead 2026-12-22 裁决：独占复跑通过、无需修复、blocking=false。cwd /Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-01；运行 HEAD db4453f91906570c1c95d18d1cd94dafb3ea1814（当时 worktree clean）；执行者 lead 的 shell（DSH danger-full-access）；`npm run check` → exit 0，tests 2087 / pass 2087 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 264181.963292；日志 /tmp/pf-lead-recheck-pf-run-evidence-01.log，exit 文件 /tmp/pf-lead-recheck-pf-run-evidence-01.exit（内容 0）；此前并发 load 下的失败未在独占运行中重现。

- needs: lead
- blocking: false
- question: 回执 frontmatter 的 `verified_against` 无法指向包含回执自身的最终提交；本回执填写受测实现提交 I=`52f87961b216516f52760cd87acf5768c1811475`，后续 D/E 仅加入 C6、回执与 check-return 记录，是否接受此口径？
- options: (a) 接受 verified_against=I，最终交付提交取后续 HEAD（D/E）；(b) 由 lead 指定其它绑定口径并要求重写回执/重签。
- recommendation: 采用 (a)：I 是包含实现、测试与 C1–C5 证据的真实受测提交，D/E 不改实现/测试。
- consequence: 若不接受，需要更新 frontmatter 的 verified_against 并再次提交（最终 HEAD 与提交 OID 随之变化；实现与证据内容不变）。
- 裁决: lead 2026-12-22 接受该口径：`verified_against` 写受测实现提交 I=52f87961b216516f52760cd87acf5768c1811475，最终交付提交为 D=97e6677f89a48d68fae1644381bed016b963aae7 / E=db4453f91906570c1c95d18d1cd94dafb3ea1814 及其后的最小更新提交。

## 经验系统交付检查

- OP-001（adopted）：证据包是持久共享状态——显式限制 root/label 路径（单路径段、pack 排除符号链接与未列文件、`--out` 不得进包或覆盖）、verify 只读（测试断言 verify 前后 pack 字节一致）、原字节域与派生分析分离（derived:true + manifestSha256，不写回原件），不以未声明路径可写为默认。
- L-001（adopted）：seal/verify/CLI 共用 `classifyRunEvidence` 等纯函数；测试 `C4/L-001: seal, verify and the shared pure classifier agree on the same evidence` 对同一夹具分别跑 seal、verify 与纯函数分类，断言 classification 与 reasons 完全一致。
- L-002（adopted）：判据收敛到接受 unknown 的共享纯函数 `classifyRunEvidence`；缺 usage/completion/范围信息一律 unknown，并用正反用例（success/failure/unknown 边界、缺字段、zero/非零 exit）同时锁住两个方向。
- OP-007（not adopted）：dev-server HMR 忽略策略与本包无关。
- OP-006（not adopted）：doc_impact 核对由现有 check-return 管；本包仅 note，不改该机制。
- OP-003（not adopted）：不安装 git hook、不涉及 worktree hook 路径。
- new：1 条新经验已按 six-field 写入 `## 本次发现`（封存锁文件与最终快照顺序的回归）；lead 已用 `lesson add` 抓取为 **OP-009**（operator ledger）。本任务 allowed_paths 不含 `docs/engineering/experience/GEN-*.md`，未写 GEN 文件、未改账本/kit。

## 本次发现

- 采纳 OP-001：路径、写集与只读/派生边界显式约束；证据包原字节与派生分析分离。
- lead 已抓取为 OP-009（operator ledger）：本包 `## 本次发现` 的锁文件/最终快照顺序经验由 lead 用 `lesson add` 收录，未写 GEN 文件、未改账本/kit。

- 触发信号：封存包流程在读取最终完整性快照前尚未移除临时互斥锁文件，正常封存被“未列文件”校验报为多出文件。
- 一句话结论：临时锁文件必须在写 manifest 之后、读取最终快照/自验之前删除（finally 保留兜底），并用真实封存到 verify 的回归测试固定该顺序。
- 证据：本任务 runSeal 在写 manifest 后、快照前删锁后，`node --test tests/run-evidence.test.ts` 从 exit 1（33 中 24 失败，`unexpected-file:.seal-lock`）转为 exit 0（33/33）；临时去掉删锁可复现 `unexpected-file:.seal-lock`（先红 exit 1 / 后绿 exit 0）。
- 适用范围：任何以临时锁/事务标记文件实现互斥、且对封存目录执行“文件集合必须与清单严格一致”校验的封存流程。
- 失效条件：完整性校验明确把临时锁文件列入允许的临时项，或最终快照在独立副本上计算而不含锁文件。
- 复核日期：2027-06-22
