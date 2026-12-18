---
title: 交付记录 · PF-ARCHIVE-RESTORE-01 · 一次性恢复演练、无执行预演与夹具内精确单项清理（F3 返修）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-builder-d4
last_verified: 2026-12-19
verified_against: f1964fe8fdf8b86b55bf9b5cf615517fb9fd4a3c
---

> 返修验证对象：`f1964fe8fdf8b86b55bf9b5cf615517fb9fd4a3c`（父 `ec8b3db9172dbf63f86bbe20b686ab6417bc052e`，基线 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3`）固定当前源码与测试。回执、证据索引与 manifest 的最终字节由后续纯文档本地提交绑定，其 OID 由外部交接给出，不在文件内自引用。历史提交、初版原件和 F1/F2 原件均保留；本轮仅按独立 follow-up 的 F3 返修，不宣告独立验收。

## 一句话结果

F3 返修已完成：真实删除（`deletions=1`）后只要整体后检不干净，`executeDisposableArchiveCleanup` 与持久审计都如实返回 `RECOVERY_REQUIRED`，不再报普通 `DENIED`；只读恢复将该类最终审计判为 `FINAL_RECONCILIATION_REQUIRED` 并给出人工对账原因，干净执行仍为 `FINAL_PRESENT`，删除前拒绝仍为 `DENIED/deletions=0`。确定性测试用真实 API 在夹具删除后向恢复根证据追加漂移，验证结果、持久审计、恢复分类/原因与只读摘要不变。仅操作一次性合成夹具，真实资源删除 0，未访问网络、运行真实 gate、合并、推送或宣告正式验收。

## 变更文件

- `src/core/archive-restore.ts`
- `scripts/archive-cleanup.mjs`
- `tests/archive-restore.test.ts`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/cleanup.md`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/manifest.json`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-args-rejected.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-baseline-project-status.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-focused-test.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-full-check.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-matrix.json`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-typecheck.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/rework-matrix.json`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/rework-focused-test.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/rework-typecheck.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/rework-full-check.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-f3-typecheck.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-f3-focused-test.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-f3-matrix.json`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-f3-full-check.log`

## 逐条判据结论

- C1 通过（本地自检，非独立验收）：保留隔离归档/其他根恢复与无执行预演；在新建合成夹具内，一次绑定授权只能精确删除 `refs/heads/fixture-history` 的一个绑定提交，其他 ref、HEAD、归档回执、恢复根 ref 与 store 保留。最终审计持久真实 schema/授权/删除对象/执行与后检，且绑定预写 intent 的 SHA-256。当前矩阵 16/16 通过，正向删除 1，重放 DENIED/0；聚焦 13/13 通过。
- C2 通过（已修复 F3）：未合入、未归档、会话锁、草稿/到期/错误对象/伪造跨夹具授权、授权后过期或脏工作区等仍在删除前拒绝，不消耗不属于执行的 token 或误消耗跨夹具 token，真实删除 0；F1 的物理元数据边界与 F2 的预写意图/写入失败恢复保留。若实际删除后检查失败（本次为恢复证据漂移），结果为 `RECOVERY_REQUIRED` 且 `deletions=1`、真实保留删除对象和失败原因；审计也持久 `RECOVERY_REQUIRED`，只读恢复为 `FINAL_RECONCILIATION_REQUIRED` 并带 `human-reconciliation-required`、`final-audit-non-clean`，不会报无原因 `FINAL_PRESENT`。不回滚、不自动重试。仅合成夹具，真实仓库/用户/共享/生产资源删除 0。
- C3 通过（待独立复核）：本轮源码与测试在同一提交 `f1964fe8fdf8b86b55bf9b5cf615517fb9fd4a3c`，仅两文件；文档、证据、回执、manifest 在后续本地提交。下列变更集在允许路径内，未重写历史、未改主线或原候选。manifest 绑定除自身外 27 个实际文件的字节长度、SHA-256、actor、时间、角色及验证目标；回执记录命令、退出码、关键输出、既有失败、原件与未验证项。旧 raw 原件字节保留，F3 新原件另存 `raw/cleanup-f3-*`。

## 验证证据

- 历史先红/后绿与保留：最初定向回归在功能尚未实现时先红（失败），实现后后绿（通过），最初红原件 `raw/red-sanitized.log` 保留；F1/F2 返修与旧正向原始输出 `raw/cleanup-*`、`raw/rework-*` 也保持原字节，不被本次 F3 当前日志覆盖。本轮唯一新增阻塞 F3 的复查见独立 follow-up 回执；未伪称已获其通过。
- 固定对象：代码/测试提交 `f1964fe8fdf8b86b55bf9b5cf615517fb9fd4a3c`，tree `0b6274cebc145485a3a9d1b89a9f5b714feb68ee`，父 `ec8b3db9172dbf63f86bbe20b686ab6417bc052e`；`git diff-tree --no-commit-id --name-status -r HEAD` 仅 `M src/core/archive-restore.ts`、`M tests/archive-restore.test.ts`。
- 类型检查：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp ./node_modules/.bin/tsc --noEmit`，退出 0，无诊断；`raw/cleanup-f3-typecheck.log` 0 字节，SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。
- 聚焦：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node --test tests/archive-restore.test.ts`，退出 0，tests 13 / pass 13 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 37122.642625；`raw/cleanup-f3-focused-test.log` 1849 字节，SHA-256 `a58ed73eb11c86b0533ed0676d0e1ae6d0738cbd596efc0ba32f1de1d9cbd3a6`。原 3 个恢复/预演、初版清理、F1 的 22 时点元数据回归和 F2 预写/恢复均仍通过，新增第 13 项 F3 回归。
- 脚本矩阵：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node scripts/archive-cleanup.mjs`，退出 0，schema `archive-cleanup-evidence.v1`、`fixtureOnly=true`、`acceptsPathArguments=false`、`ok=true`、total 16 / passed 16 / failed 0，17 个一次性夹具根；`raw/cleanup-f3-matrix.json` 12757 字节，SHA-256 `78317c585d08ced6b836446362620e19c4c5106233520416c2545fe67bc0f4a6`。任意参数 `unexpected` 的既有拒绝仍退出 2，`raw/cleanup-args-rejected.log` 保留。
- 当前正向对象：夹具根 `/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp/pf-archive-restore-fixture-yplFA4`（只读保留）；授权 `6cc69db5-b7f4-4dc6-a59d-b228c8800e0f`；实际执行 attempt `27144c8d-ac9f-4ab2-9b37-a325d415866a`；结果 EXECUTED、deletions 1、reasons 空、postcheck.ok true、targetRefAbsent true；唯一 deleted `{kind:git-ref, ref:refs/heads/fixture-history, commit:795af79ad97fc740e5e98fa33c49cfb181d8bb43}`。源 HEAD/primary 仍均指 `795af79ad97fc740e5e98fa33c49cfb181d8bb43`；源与恢复 clean，归档回执、未跟踪证据、恢复根自己的 ref、store 保留。
- 当前正向证据：独占 0600 intent `cleanup-intent-27144c8d-ac9f-4ab2-9b37-a325d415866a.json`，22406 字节，schema `archive-cleanup-intent.v1`、phase PREPARED、execution.result PENDING，SHA-256 `da7ba5eacf49fd04828375e3a3dfa7907ad99245d7389c71509cecaca20c7376`；最终执行审计 `cleanup-audit-27144c8d-ac9f-4ab2-9b37-a325d415866a.json` 0600、38650 字节、SHA-256 `041a5d3c645a427d9541f3553140c020b0c99da10c370dec5520bdb691254811`，其 writeAhead.schema/sha256 与 intent 一致且 execution.result EXECUTED。重放 attempt `0dee4693-c353-4f17-8705-c1c8f68bda5c` 为 DENIED/deletions 0/authorization-consumed，其审计 0600、12681 字节、SHA-256 `874b01f3c84da37cec68193df72d0b173bfff809e8ac3f2f02a79f9ff9351226`；确是一份 intent 两份审计。clean 正向恢复分类在该测试中保持 FINAL_PRESENT（其 reasons 为空由干净的 classification 分支给出；旧 12 项仍全过）。
- F3 确定性回归（第 13 项）：测试自有 `fixture-test-bin/git` 包装器仅在 `update-ref -d` 调用真实 git，删除成功后向恢复夹具根的 `fixture-evidence.txt` 追加 `post-delete fixture drift`；PATH 在 finally 恢复，仅处理测试新建夹具。断言 execute `ok=false`、`result=RECOVERY_REQUIRED`、`deletions=1`、`deleted` 为唯一绑定对象，原因含 `post-recovered-drift`；`auditPersisted=true` 且返回审计与持久字节一致，审计 execution.result 同为 RECOVERY_REQUIRED、deletions 1、deleted 同对象、原因一致；postcheck.ok false、原因含漂移、targetRefAbsent true、primaryRefOid 仍绑定目标、writeAhead SHA 等于 intent；intentPersisted true 且仍 PREPARED/PENDING。只读恢复 attempt 为 `FINAL_RECONCILIATION_REQUIRED`，reasons 精确为 `human-reconciliation-required`、`final-audit-non-clean`，intent/final 审计摘要与执行返回相等，targetRefOid null、finalAuditSha256 为实际审计 SHA；恢复前后 treeDigest(root) 相等，审计与 intent 原字节不变，没有重写/补偿/自动重试。
- 完整套件（如实记录非全绿）：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp npm run check`，退出 1；typecheck 通过，随后 tests 1304 / pass 1302 / fail 2 / cancelled 0 / skipped 0 / todo 0，duration_ms 183495.40725。仅范围外 `tests/project-status.test.ts:421` O3 与 `:980` O4 的既有夹具时间投影差异，13 项 archive 聚焦全过；`raw/cleanup-f3-full-check.log` 192718 字节，SHA-256 `9ce2a20c652ff2847dd1febe961a58f567cc0f4f7ee08020f369760dbf828e4d`。干净基线 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3` 之前对同一文件的定向结果为 tests 33 / pass 31 / fail 2，原件 `raw/cleanup-baseline-project-status.log`；本轮未改范围外代码/测试，未宣称基线完整套件已经运行。
- 回执与 diff 验证：使用冻结只读任务包 `/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D4/input/PF-ARCHIVE-RESTORE-01.task.json`，在隔离 clone 以 `node src/cli.ts check-return --task=<冻结任务包> --receipt=docs/engineering/tasks/交付-PF-ARCHIVE-RESTORE-01.md --repo=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tree --base=cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3 --json` 形式执行；最终交付树实际情况：退出 0，stderr 为空，stdout 为 `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`（最终文档提交 OID 见外部收尾报告）。冻结任务包始终只读；未运行 gate。

## 未验证

- 仅本地自检与确定性合成夹具，不等于独立 follow-up 复验、正式接受或真实用户/共享/生产资源清理授权。没有真实网络、真实模型、正式 gate、提交到主线、推送或合并。
- 完整 `npm run check` 退出 1，2 个既有 O3/O4 失败仍在范围外；未改基线测试，未把定向基线结果写成已跑完整基线套件。类型检查退出 0，archive 13/13 与 matrix 16/16 退出 0。
- F3 测试只注入一个确定的删除后恢复证据漂移；不证明任意文件系统错误、断电或并发故障下都能自动对账。恢复不自动重试/回滚，仍要求人读 intent 与最终审计后决定；旧式最终审计若为 DENIED 且 deletions=1，会被归为待对账而非普通拒绝，不伪称对它做过实际现场测试（该分支由共同非干净判定覆盖）。
- F1/F2 的未验证边界仍在：元数据校验与 Git 调用非原子，同 UID 并发替换真实目录为别处挂载绑定可产生 TOCTOU；fsync 依赖文件系统兑现持久性，崩溃窗口不是事务；不可访问的根可能连最终审计也不能落盘，此时只有先前 intent 可供只读恢复。无操作者身份证明，摘要与独占文件不构成数字签名。

## 自决记录

- 顶层失败分类改为实际删除即待对账：若先写意图成功、确实删除 1 个对象但后检不干净，整体 ok false、result RECOVERY_REQUIRED、审计同值；否则若仍叫 DENIED，会把已发生副作用伪装成未执行。前检门禁失败仍保留 DENIED/deletions=0。
- 恢复新增显式 FINAL_RECONCILIATION_REQUIRED：只有完整绑定的干净 EXECUTED（deletions 1、postcheck.ok true、目标缺失、primary 保留、reasons 空）或干净 DENIED（deletions 0、deleted 与 postcheck null）才为 FINAL_PRESENT；其余绑定最终记录非干净并给固定原因，避免仅看 final 文件存在就误报干净。查询仍无写副作用。
- F3 只改少量结果/恢复分类并加一个真实 API 回归，未改预授权、删除门禁、预写/最终审计写入结构、授权消耗顺序、清理脚本或既有 raw。代码与测试单独一提交，docs/receipt/manifest 后补，保持旧历史与审计原件可追溯。
- 完整套件已知既有失败未归因补绿：范围外 O3/O4 被记作未验证，不跳过或弱化测试；新原件另存 `raw/cleanup-f3-*`，旧原件只读保留。

## 需要人工复核

- 请独立复核方重新检查 follow-up F3：实际删除+后检失败须 RECOVERY_REQUIRED 持久审计、只读恢复 FINAL_RECONCILIATION_REQUIRED 带两项原因；同时确认干净 EXECUTED 仍 FINAL_PRESENT、所有删除前拒绝仍 DENIED/0、F1/F2 无回归。
- 请核对最终文档提交仅绑定 docs/回执/证据/manifest；最终树摘要由外部报告提供，因为 manifest 无法嵌自身哈希，回执不自引用后补提交 OID。
- TOCTOU、文件系统断电持久性、真实资源使用和完整套件两项基线失败仍需人工了解并决定是否另行处理。

## 需要决定

- needs: lead
- blocking: false
- question: F3 的 RECOVERY_REQUIRED/FINAL_RECONCILIATION_REQUIRED 非干净恢复分类是否经独立复核接受，F1/F2 残余 TOCTOU 与断电边界是否需另立任务？
- options: A. 独立复核当前 F3 后再决定是否接受；B. 另立任务补强地址级原子绑定和跨崩溃恢复；C. 仅保留夹具能力，不扩大授权面。
- recommendation: 先独立复核 F3 非干净状态、持久审计及干净分支无回归；无真实清理需求时不扩大授权面，不自动重试或清理真实资源。
- consequence: 未获独立接受前不宣称正式完成；不扩大防护则同 UID 并发替换或断电等残余边界仍需由操作者避免和控制。

## 经验系统交付检查

- adopted：任务包候选 `LESSON-GEN-008`，仅用于约束夹具独占、单对象授权与删除前边界/证据；无新增通用规则。按提示已交付/未采纳及新增经验结果于此；不修改经验台账、docs/kit 或正式接受结论。

## 本次发现

无新增经验/知识/规则
