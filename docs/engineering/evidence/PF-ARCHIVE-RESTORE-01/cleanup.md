# PF-ARCHIVE-RESTORE-01 — disposable fixture cleanup evidence

此页是隔离复核、独审 F1/F2 返修及后续 F3 返修后的证据索引；原始输出均在 `raw/`。所有演示只操作模块新建的一次性 Git 夹具，不含真实仓库路径、网络、真实模型、真实 gate 或生产资源清理入口。初版 `raw/cleanup-*.log`、`raw/cleanup-matrix.json` 与 F1/F2 阶段 `raw/rework-*` 保留原字节；下面先记当前 F3 结果，随后保留 F1/F2 说明作为历史回归背景。

## 当前正向清点：预写意图后确实删除且只删除一件合成 ref

命令（在隔离 clone，`TMPDIR` 为分配目录下的 `tmp`）：

```text
TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node scripts/archive-cleanup.mjs > docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-f3-matrix.json
```

- 退出码：0；原始 `raw/cleanup-f3-matrix.json` 为 `archive-cleanup-evidence.v1`，`ok=true`、`fixtureOnly=true`、`acceptsPathArguments=false`，`summary={total:16,passed:16,failed:0}`、17 个夹具根。
- 脚本没有路径参数；带任意参数退出 2，原始输出保留在 `raw/cleanup-args-rejected.log`。
- 正向夹具根：`/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp/pf-archive-restore-fixture-yplFA4`（保留供只读核对）。
- 授权 id `6cc69db5-b7f4-4dc6-a59d-b228c8800e0f`；实际执行 attempt `27144c8d-ac9f-4ab2-9b37-a325d415866a`，结果 `EXECUTED`、删除计数 1、原因集为空。
- 唯一删除对象：`{kind:"git-ref", ref:"refs/heads/fixture-history", commit:"795af79ad97fc740e5e98fa33c49cfb181d8bb43"}`。
- 同一夹具事前已有独占 0600 的不可变 `cleanup-intent-27144c8d-ac9f-4ab2-9b37-a325d415866a.json`（22406 字节，`archive-cleanup-intent.v1`，`phase=PREPARED`，`execution.result=PENDING`，SHA-256 `da7ba5eacf49fd04828375e3a3dfa7907ad99245d7389c71509cecaca20c7376`）；最终执行审计含对应 `writeAhead.schema/sha256`。
- 同一夹具事后：目标 ref 不存在；`HEAD` 与 `refs/heads/fixture-primary` 仍指同一提交 `795af79ad97fc740e5e98fa33c49cfb181d8bb43`；源/恢复根 clean；原回执及未跟踪证据、恢复根自己的 ref、内容寻址 store 保留；`postcheck.ok=true`、`targetRefAbsent=true`、`postcheck.reasons=[]`，持久审计 `execution.result=EXECUTED`。
- 执行审计 `cleanup-audit-27144c8d-ac9f-4ab2-9b37-a325d415866a.json` 位于该夹具根（0600，38650 字节，SHA-256 `041a5d3c645a427d9541f3553140c020b0c99da10c370dec5520bdb691254811`）。
- 第二次使用同一 token：`DENIED`、删除 0、原因 `authorization-consumed`；重放 attempt `0dee4693-c353-4f17-8705-c1c8f68bda5c` 的独立拒绝审计（0600，12681 字节）SHA-256 `874b01f3c84da37cec68193df72d0b173bfff809e8ac3f2f02a79f9ff9351226`，确有一份 intent 与两份持久审计。

## 独审 F3 返修：删除后检查失败不得伪装成干净终态

- 独立 follow-up 回执 `PF-D4-CLEANUP-AUD-followup.unsigned.md`（SHA-256 `9288280f1277f66bd96279f06126a6a125bbc7041e066d3ab118a9dd14bce767`）确认 F1 和两项 F2 分支通过，但提出 MEDIUM F3：真实删除后若后检失败（如恢复夹具证据漂移），返回 `DENIED/deletions=1`，恢复却为无原因的 `FINAL_PRESENT`。
- 修复：只要有实际删除（`deletions=1`）而整体不完全干净，返回与最终持久审计均用 `RECOVERY_REQUIRED`；仍如实记录实际删除的对象/计数、失败原因和完整 `postcheck`（`ok=false`），不退回普通 DENIED，不因后检失败回滚或自动重试。
- 只读恢复把绑定有效 intent 且审计结构匹配的最终记录分类：仅干净 `EXECUTED`（deletions 1、`postcheck.ok=true`、目标缺失、primary 保留且 reasons 为空）或干净删除前拒绝 `DENIED`（deletions 0、deleted/postcheck null）为 `FINAL_PRESENT`、原因空；其他存在最终审计但不干净的记录，包括 F3 的 `RECOVERY_REQUIRED/deletions=1` 和旧式 `DENIED/deletions=1`，为 `FINAL_RECONCILIATION_REQUIRED`，原因 `human-reconciliation-required`、`final-audit-non-clean`。查询仍只读，不补写、不重放、不自动修复。
- 确定性真实 API 回归（聚焦测试第 13 项）：测试自有的 `fixture-test-bin/git` 包装器只在一次 `update-ref -d` 中执行真实 git，成功后向夹具恢复根的 `fixture-evidence.txt` 追加 `post-delete fixture drift`。结果 `ok=false`、`result=RECOVERY_REQUIRED`、`deletions=1`、唯一绑定 `deleted`；`postcheck.ok=false` 且含 `post-recovered-drift`；返回的持久审计逐字节一致且 `writeAhead` 绑定实际 intent；恢复 attempts[0] 为 `FINAL_RECONCILIATION_REQUIRED`，带人工对账/非干净原因，finalAuditSha256/intentSha256 与执行返回一致，targetRefOid null。恢复前后 `treeDigest(fixture.root)` 相等，审计与 intent 字节未变。包装器 PATH 在 finally 恢复，夹具由测试创建并清理；真实仓库、用户/共享/生产资源删除为 0。

## 独审 F1/F2 返修与新增回归（历史原件，现仍由同一聚焦回归覆盖）

- F1：演练时捕获源/恢复根的物理 `.git` 元数据布局并绑定到冻结对象；授权和执行每次在任何 Git 调用前重验，要求真实目录、根内规范解析、普通且非硬链接文件；拒绝外部/内部符号链接替换、gitfile、commondir、objects alternates 与固定元数据（HEAD、config、packed-refs、objects/info、目录结构）变化。普通 refs/reflogs 和本次合法提交产生的根内 loose objects 可变。授权后在执行前做确定性的替换/改配置等变异均零删除；实际回归见 `tests/archive-restore.test.ts`，聚焦原件 `raw/rework-focused-test.log`（12 项全过），其中一项覆盖 11 种元数据变异（含夹具内部合法 `pack-refs --all` 与外部路径/替换/配置文件变异）× 授权前/后 22 个时点；内部打包也是结构有效但冻结元数据已变，仍拒绝。
- F2：满足所有删除门槛后先落盘 `archive-cleanup-intent.v1`：独占临时文件、文件 fsync、回读、独占链接发布、根目录 fsync、最终回读，失败则不调用删除。删除成功后最终审计落盘失败不改报普通 DENIED：返回 `RECOVERY_REQUIRED` 并如实报告 deletions；只读恢复查询仅根据已验签的 intent 和当前确切目标报告 `PREPARED_TARGET_PRESENT/ABSENT/CHANGED`、`FINAL_PRESENT` 或 `INTENT_INVALID/TARGET_UNOBSERVABLE`，不自动重放、修复或归因操作者。聚焦原件覆盖根 0500 时 intent 无法落盘零删除，以及包装器注入的删除前/删除后最终审计失败两种恢复状态。F3 增补并保留：实际删除后 `postcheck` 失败也须 `RECOVERY_REQUIRED`/`FINAL_RECONCILIATION_REQUIRED`，不得呈现干净终态。
- 未验证边界：物理检查与 Git 之间不是原子事务。对同一 UID 在最终检查后、Git 启动前后并发把真实目录换成别处挂载/绑定的 TOCTOU，以及断电时文件系统自身不履行 fsync/目录持久性承诺，本实现无法绝对排除；没有宣称这些属性或真实资源删除权限。F3 注入是确定性的后检漂移，不是任意文件系统、断电或并发故障。

## 负例与保留的初版证据

授权前拒绝不签发 token 且无删除：草稿；到期时刻；错误 manifest/ref；未知夹具对象；新 active session 锁；分支新增未合入提交。有效夹具执行先消耗 token 再重验：其他对象/伪造/复制/错形授权、未知夹具、跨夹具 token 不消耗真 token；授权后过期、已跟踪回执变脏、活动 session 锁、分支移动到新未合入提交、归档回执或恢复证据字节改变均拒绝并耗 token。每个漂移用例后重放拒绝 `authorization-consumed`，目标 ref 保持原/变异 OID，不误伤 primary ref；所有负例零删除。F1/F2 历史原件见 `raw/rework-matrix.json`，当前矩阵 `raw/cleanup-f3-matrix.json` 仍为 16 项全过。初版正向根 `/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp/pf-archive-restore-fixture-fRL05N` 及 `raw/cleanup-matrix.json`、`raw/cleanup-focused-test.log`、`raw/cleanup-full-check.log` 保留为返修前历史，不用来声称当前代码的保证。

## 当前回归与验证原件

- F3 当前 `TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp ./node_modules/.bin/tsc --noEmit`：退出 0，无诊断（`raw/cleanup-f3-typecheck.log` 0 字节）。F1/F2 阶段 `raw/rework-typecheck.log` 保留。
- F3 当前 `TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node --test tests/archive-restore.test.ts`：退出 0，tests 13 / pass 13 / fail 0 / cancelled 0 / skipped 0，duration_ms 37122.642625（`raw/cleanup-f3-focused-test.log`）。原 3 个恢复/预演测试、初版 6 个清理测试、F1/F2 三个回归均保留，并新增 F3 后检漂移恢复回归（第 13 项）。F1/F2 原件 `raw/rework-focused-test.log`（12 项）保留。
- F3 当前 `TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp npm run check`：退出 1（typecheck 通过后运行完整 tests），tests 1304 / pass 1302 / fail 2 / cancelled 0 / skipped 0 / todo 0，duration_ms 183495.40725。仅范围外 `tests/project-status.test.ts:421` 的 O3 与 `:980` 的 O4 既有夹具时间投影差异；13 项 archive 聚焦测试全过（`raw/cleanup-f3-full-check.log`，192718 字节，SHA-256 `9ce2a20c652ff2847dd1febe961a58f567cc0f4f7ee08020f369760dbf828e4d`）。干净基线 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3` 的同两项以前定向复现，原件 `raw/cleanup-baseline-project-status.log`：tests 33 / pass 31 / fail 2；本轮未修改范围外测试。F1/F2 阶段 `raw/rework-full-check.log`（tests 1303 / pass 1301 / fail 2）保留为历史，不替代当前原件。
- `node scripts/archive-cleanup.mjs unexpected`：退出 2，`{"schema":"archive-cleanup-evidence.v1","ok":false,"error":"archive-cleanup accepts no arguments"}`，原件 `raw/cleanup-args-rejected.log`。

结论限于上述新建一次性夹具和本地自检；不声称独立复核、正式验收、真实资源清理权限或完整全绿。
