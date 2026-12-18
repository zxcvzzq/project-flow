# PF-ARCHIVE-RESTORE-01 — disposable fixture cleanup evidence

此页是隔离复核与独审返修后的证据索引；原始输出均在 `raw/`。所有演示只操作模块新建的一次性 Git 夹具，不含真实仓库路径、网络、真实模型、真实 gate 或生产资源清理入口。初版 `raw/cleanup-*.log`、`raw/cleanup-matrix.json` 保留原字节；下面的 `raw/rework-*` 是 F1（物理元数据边界）与 F2（预写审计意图）返修后的当前结果。

## 当前正向清点：预写意图后确实删除且只删除一件合成 ref

命令（在隔离 clone，`TMPDIR` 为分配目录下的 `tmp`）：

```text
TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node scripts/archive-cleanup.mjs > docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/rework-matrix.json
```

- 退出码：0（原始 `raw/rework-matrix.json` 的 `ok=true`，`summary={total:16,passed:16,failed:0}`；未写退出状态进该 JSON，实际进程退出码由本次执行收集）。
- 脚本没有参数可提供路径；带任意参数退出 2，初版原始输出保留在 `raw/cleanup-args-rejected.log`。
- 正向夹具根：`/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp/pf-archive-restore-fixture-gAheQd`（保留供只读核对）。
- 授权 id `8f91fb95-07c6-4890-a7d7-a83ea3070c35`；实际执行 attempt `e49600ec-e2c1-45cc-8264-680bcfcaf998`，结果 `EXECUTED`、删除计数 1、原因集为空。
- 唯一删除对象：`{kind:"git-ref", ref:"refs/heads/fixture-history", commit:"032cd14d0969d9ecbeef4b4a19e4040cf95c5829"}`。
- 同一夹具事前已有独占 0600 的不可变 `cleanup-intent-e49600ec-e2c1-45cc-8264-680bcfcaf998.json`（`archive-cleanup-intent.v1`，`phase=PREPARED`，SHA-256 `d5be669ba762ab9bb5a7e11bd50868799c9e6322d45e051ac59b680e7b7d3b8d`）；最终执行审计含对应 `writeAhead.schema/sha256`。
- 同一夹具事后：目标 ref 不存在；`HEAD` 与 `refs/heads/fixture-primary` 仍指同一提交 `032cd14d0969d9ecbeef4b4a19e4040cf95c5829`；源/恢复根 clean；原回执及未跟踪证据、恢复根自己的 ref、内容寻址 store 保留；`postcheck.ok=true`、`targetRefAbsent=true`、`postcheck.reasons=[]`。
- 执行审计 `cleanup-audit-e49600ec-e2c1-45cc-8264-680bcfcaf998.json` 位于该夹具根，SHA-256 `4c25c4ec2f0f898940d97e42f6421e0f2eb1422e5ad17a3881e3e8c58ed2634a`。
- 第二次使用同一 token：`DENIED`、删除 0、原因 `authorization-consumed`；重放 attempt `57736e40-e2f4-40ab-ad8b-cd47bf8ab1fc` 的独立拒绝审计 SHA-256 `9dd669d7dc15533aa52ec4b6c88516db78c75a2ad582351dd9c31b7102301c2a`，确有一份 intent 与两份持久审计。

## 独审 F1/F2 返修与新增回归

- F1：演练时捕获源/恢复根的物理 `.git` 元数据布局并绑定到冻结对象；授权和执行每次在任何 Git 调用前重验，要求真实目录、根内规范解析、普通且非硬链接文件；拒绝外部/内部符号链接替换、gitfile、commondir、objects alternates 与固定元数据（HEAD、config、packed-refs、objects/info、目录结构）变化。普通 refs/reflogs 和本次合法提交产生的根内 loose objects 可变。授权后在执行前做确定性的替换/改配置等变异均零删除；实际回归见 `tests/archive-restore.test.ts`，聚焦原件 `raw/rework-focused-test.log`（12 项全过），其中一项覆盖 11 种元数据变异（含夹具内部合法 `pack-refs --all` 与外部路径/替换/配置文件变异）× 授权前/后 22 个时点；内部打包也是结构有效但冻结元数据已变，仍拒绝。
- F2：满足所有删除门槛后先落盘 `archive-cleanup-intent.v1`：独占临时文件、文件 fsync、回读、独占链接发布、根目录 fsync、最终回读，失败则不调用删除。删除成功后最终审计落盘失败不改报普通 DENIED：返回 `RECOVERY_REQUIRED` 并如实报告 deletions；只读恢复查询仅根据已验签的 intent 和当前确切目标报告 `PREPARED_TARGET_PRESENT/ABSENT/CHANGED`、`FINAL_PRESENT` 或 `INTENT_INVALID/TARGET_UNOBSERVABLE`，不自动重放、修复或归因操作者。聚焦原件覆盖根 0500 时 intent 无法落盘零删除，以及包装器注入的删除前/删除后最终审计失败两种恢复状态。
- 未验证边界：物理检查与 Git 之间不是原子事务。对同一 UID 在最终检查后、Git 启动前后并发把真实目录换成别处挂载/绑定的 TOCTOU，以及断电时文件系统自身不履行 fsync/目录持久性承诺，本实现无法绝对排除；没有宣称这些属性或真实资源删除权限。

## 负例与保留的初版证据

授权前拒绝不签发 token 且无删除：草稿；到期时刻；错误 manifest/ref；未知夹具对象；新 active session 锁；分支新增未合入提交。有效夹具执行先消耗 token 再重验：其他对象/伪造/复制/错形授权、未知夹具、跨夹具 token 不消耗真 token；授权后过期、已跟踪回执变脏、活动 session 锁、分支移动到新未合入提交、归档回执或恢复证据字节改变均拒绝并耗 token。每个漂移用例后重放拒绝 `authorization-consumed`，目标 ref 保持原/变异 OID，不误伤 primary ref；所有负例零删除。原件见 `raw/rework-matrix.json` 与测试。初版正向根 `/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp/pf-archive-restore-fixture-fRL05N` 及 `raw/cleanup-matrix.json`、`raw/cleanup-focused-test.log`、`raw/cleanup-full-check.log` 保留为返修前历史，不用来声称当前代码的保证。

## 当前回归与验证原件

- `TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp ./node_modules/.bin/tsc --noEmit`：退出 0，无诊断（`raw/rework-typecheck.log` 0 字节）。
- `TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node --test tests/archive-restore.test.ts`：退出 0，tests 12 / pass 12 / fail 0 / cancelled 0 / skipped 0（`raw/rework-focused-test.log`）。原 3 个恢复/预演测试保留，初版 6 个清理测试保留并加断言，另增物理元数据、根不可写、预写恢复三个回归。
- `TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp npm run check`：退出 1，typecheck 通过后 tests 1303 / pass 1301 / fail 2 / cancelled 0；12 项 archive 测试全过，仅 `tests/project-status.test.ts` 的 O3/O4 既有夹具时间投影差异（`raw/rework-full-check.log`）。干净基线 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3` 的同两项以前定向复现，原件 `raw/cleanup-baseline-project-status.log`：tests 33 / pass 31 / fail 2；本轮未修改范围外测试。
- `node scripts/archive-cleanup.mjs unexpected`：退出 2，`{"schema":"archive-cleanup-evidence.v1","ok":false,"error":"archive-cleanup accepts no arguments"}`，原件 `raw/cleanup-args-rejected.log`。

结论限于上述新建一次性夹具和本地自检；不声称独立复核、正式验收、真实资源清理权限或完整全绿。
