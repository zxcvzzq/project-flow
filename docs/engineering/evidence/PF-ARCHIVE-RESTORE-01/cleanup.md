# PF-ARCHIVE-RESTORE-01 — disposable fixture cleanup follow-up

此页是隔离复核追加证据索引；原始输出在同目录 `raw/`。所有演示仅操作模块新建的一次性 Git 夹具，不含真实仓库路径、网络、真实模型、真实 gate 或生产资源清理入口。

## 正向清点：确实删除且只删除一件合成 ref

命令（在隔离 clone，`TMPDIR` 为分配目录下的 `tmp`）：

```text
TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node scripts/archive-cleanup.mjs > docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-matrix.json
```

- 退出码：0。原件 `raw/cleanup-matrix.json` 的 `ok=true`，`summary={total:16,passed:16,failed:0}`。
- 脚本没有参数可提供路径；带任意参数退出 2，原始输出在 `raw/cleanup-args-rejected.log`。
- 正向夹具根：`/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp/pf-archive-restore-fixture-fRL05N`（原件保留供只读核对）。
- 授权 id `b70de486-8427-46c0-8880-165c971c97b7`；实际执行 attempt `15aecd55-0e06-4463-8641-a5fdc0ff60aa`，结果 `EXECUTED`、删除计数 1、原始原因集为空。
- 唯一删除对象：`{kind:"git-ref", ref:"refs/heads/fixture-history", commit:"e3232ea326ae2c61a247c2cd8ef85ca799697f7d"}`。
- 同一夹具事后：目标 ref 不存在；`HEAD` 与 `refs/heads/fixture-primary` 仍指同一提交 `e3232ea326ae2c61a247c2cd8ef85ca799697f7d`；源/恢复根 clean；原回执及未跟踪证据字节摘要未变；恢复根保留原 `fixture-history` ref；内容寻址 store 文件集合与字节未变。
- 执行审计 `cleanup-audit-15aecd55-0e06-4463-8641-a5fdc0ff60aa.json` 位于该夹具根，SHA-256 `69bfa7527eb2a68ba4a125bfd868dafa82e7de8046f915c912f42950400489b4`；`postcheck.ok=true`、`postcheck.targetRefAbsent=true`、`postcheck.reasons=[]`。
- 第二次使用同一 token：`DENIED`、删除 0、原因 `authorization-consumed`；重放 attempt `bba3ef43-6604-40a4-88c2-aefe368845e5` 的独立拒绝审计 SHA-256 `05a97be8d92f95f04b4f1e75c7566a964497f3aea8f202f099115dcd186073cf`，确有两份持久审计。
- 审计内容包含授权范围/绑定对象、授权时 snapshot 与摘要、PREVIEW_ONLY 人工复核前检、实际单项删除记录、事后状态/摘要；正文不写夹具根路径。只读复核原始 JSON 可重新计算两文件 SHA-256。

## 关键负例（均实际运行）

授权前拒绝，不签发 token 且无删除：草稿；到期时刻；错误 manifest/ref；未知夹具对象；新出现的 active session 锁；夹具分支新增未合入提交。授权后夹具发生状态漂移，执行会消耗 token 并拒绝，删除 0：其他对象/伪造授权；未知夹具；跨夹具 token；授权后过期；已跟踪回执变脏；活动 session 锁；分支移动到新未合入提交；已归档回执字节被改；已恢复未跟踪证据被改。每个漂移用例后重放也拒绝 `authorization-consumed`，合成 ref 保持在预期原或变异 OID，不误伤 primary ref。所有原件、每个 case 的原因与夹具路径在 `raw/cleanup-matrix.json`；关键负例在 `tests/archive-restore.test.ts` 也有断言。

## 回归与验证原件

| 命令 | 退出码 | 实际输出摘要 | 原件 |
| --- | --- | --- | --- |
| `TMPDIR=<assigned>/tmp ./node_modules/.bin/tsc --noEmit` | 0 | 无诊断（日志 0 字节） | `raw/cleanup-typecheck.log` |
| `TMPDIR=<assigned>/tmp node --test tests/archive-restore.test.ts` | 0 | tests 9, pass 9, fail 0；原 3 测试保留，新增 6 测试覆盖授权/正例/伪造与跨夹具/5 种漂移/授权后到期 | `raw/cleanup-focused-test.log` |
| `TMPDIR=<assigned>/tmp npm run check` | 1 | typecheck 后 tests 1300, pass 1298, fail 2；9 项 archive 测试均通过；仅 `tests/project-status.test.ts` 的 O3/O4 既有夹具时间投影差异 | `raw/cleanup-full-check.log` |
| 在干净基线 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3` 副本 `TMPDIR=<assigned>/tmp node --test tests/project-status.test.ts` | 1 | tests 33, pass 31, fail 2；相同 O3/O4，证明全量失败非本包改动引入 | `raw/cleanup-baseline-project-status.log` |
| `node scripts/archive-cleanup.mjs unexpected` | 2 | `{"schema":"archive-cleanup-evidence.v1","ok":false,"error":"archive-cleanup accepts no arguments"}` | `raw/cleanup-args-rejected.log` |

结论限于上述夹具和本地自检；不声称独立复核、正式验收、真实资源清理权限或完整全绿。全量 O3/O4 为基线同一环境可复现的既有失败，保持未修改且列为未验证/风险。
