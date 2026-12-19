# PF-LAYOUT-03 C5 独立恢复与读取来源证据

本文件记录 builder 在合成隔离目录从独立 B1 副本恢复、独立重算与负例自检。恢复成功不等于版本可用；C6 的撤销在所有恢复后仍优先。

## 独立副本与空根恢复

- 核心入口 verifyRestore 位于 src/core/fixed-layout-custody.ts:1645–1752。核心本身零 I/O，只验证显式传入的字节/摘要/项目事实与 authority；备份材料、重读摘要、隔离恢复目录等事实由调用者提供。测试的私有磁盘适配器不导出：createB03Workdir、buildVaultCopy、restoreFromBackupRoot、createRestoreReader。文件访问只在 B03 内 mkdtemp 的 X；写使用 O_EXCL|O_NOFOLLOW、单链接/普通文件/尺寸检查、fsync 与逐项回读，拒绝路径逃逸和符号链接。
- 正例（tests/fixed-layout-custody.test.ts:1708–1829）：用已签发 h 的第一备份 B1 与 B0 独立副本，从空 recovery 恢复。先读 main manifest，再把 main 改名隔离并保留哨兵 keep.txt。恢复读取器仅允许 vault-b1，拒绝 main-isolated、main 和越界路径；实际审计中读取仅 manifest.json 与 objects 下声明的对象，无 denied/outside 读取。
- 恢复输出不是信任测试自身：由私有 ownDigest 重新计算 manifest 与每个对象的摘要求和，逐字节回读与源 SHA/声明长度一致；恢复的链以独立算法重算每个节点 digest，固定为三节点、headDigest=h.chain[2].digest，verifyChainSnapshot 返回 fixtureOnly=true、count=3，headDigest 相同。记录 restoredBytes 与 restoredManifestDigest（具体实测值来自 PF03-EVIDENCE C5 日志；不把日志编成 repo 文件）。
- inspectHistoricalCustody 对恢复出的历史只给 historicalIntact=true、usable=false、grantsAuthority=false 的历史观察，不产生授权。wouldAllow 对 mainIsolated=true 报 recovery/MAIN_ISOLATED_HISTORY_ONLY，绝不以历史/恢复副本放行使用。
- 新恢复回执在 authority 的克隆（R1 仍为 null）上验证成功：proof.result=success、snapshotHead 指向当前恢复的已签发头、manifestDigest 指向当前 B1；调用不改 h、不变 sentinel、不背填 R1。测试只在之后模拟登记该回执以继续协议，核心 verifyRestore 自身不写 authority（tests/fixed-layout-custody.test.ts:1708–1829）。

## 不可信来源、过期/错误材料与结构拒绝

- tests/fixed-layout-custody.test.ts:1830–1992 对未登记 R1 的 h 执行 23 个 verifyRestore 拒绝和 3 个 wouldAllow 假回执/错槽/错位拒绝，共 26 行 recordCase，每个断言 stage、code 且整个 h 快照未变、R1 仍为 null：
  - 来源/隔离：source=original-main-read→recovery/RESTORE_SOURCE_UNTRUSTED；mainIsolated=false→RESTORE_SOURCE_NOT_ISOLATED；freshRestoreRoot=false→RESTORE_ROOT_NOT_FRESH；restoreInstanceId 已被 authority.restoreInstanceIds 登记→RESTORE_INSTANCE_REUSED；R1 已登记而换新实例→policy/REHEARSAL_ALREADY_REGISTERED；proofId 不属于该槽→binding/PROOF_ID_MISMATCH；非法 restoreInstanceId→format/RESTORE_INSTANCE_ID。
  - 时窗：startedAt 早于 rehearsal.from、endedAt 等于 rehearsal.until、start>end、endedAt>now 均 time/RESTORE_WINDOW；半开窗含 from、不含 until。
  - 当前保管登记：authority.custody.B1 置空→stale/CUSTODY_NOT_REGISTERED；rereadManifestDigest 改为全零→recovery/REREAD_MANIFEST_MISMATCH；被验 manifest 改 location→binding/MANIFEST_LOCATION_MISMATCH、改 custodian→role/MANIFEST_CUSTODIAN、改 digest→integrity/MANIFEST_DIGEST_MISMATCH；拿 B0 manifest 顶 R1→recovery/RESTORE_STAGE_MISMATCH；把 manifest.chainHead 改为 seq2 并重算自身 digest 同时模拟更新 authority 登记→stale/RESTORE_HEAD_MISMATCH，独立当前链头仍揭露分歧。
  - 逐项恢复断言：actualItems 缺项→recovery/RESTORE_ITEM_MISSING；重复→RESTORE_ITEM_MISMATCH；额外项→RESTORE_ITEM_EXTRA；摘要或长度不符→RESTORE_ITEM_MISMATCH。
  - wouldAllow 的假 proof.result=failure→recovery/PROOF_RESULT；把 R0 的真 proof 放入 R1 槽→recovery/USE_R1_MISMATCH；把 B1 evidence manifest.location 改为错值→binding/MANIFEST_LOCATION_MISMATCH；缺 R1→recovery/USE_R1_MISSING。

## B03 X 内文件故障与失败残留

- tests/fixed-layout-custody.test.ts:1830–1992 的 c5-negative-disk 全在 B03-created X：vault 缺少一个对象时，即使 main 仍保有该对象也不能从 main 读，恢复在任何写入前失败（recovery 为空，audit 只有 manifest.json）；恢复读取器主动 read(../main/...) 被私有边界拒绝为 OUTSIDE_READER_ROOT，审计无越界读取。
- 额外未知对象或非预期文件使独立枚举与 manifest 集合不等，拒绝且 recovery 仍空。symlink 被测 readStrict 报 READ_NOT_REGULAR_FILE，恢复报 LINK_IN_BACKUP；硬链接 nlink=2 报 READ_LINK_COUNT，恢复报 SPECIAL_OR_LINK_IN_BACKUP；短读报 READ_SHORT；拒绝后无半成品发布。
- 注入最后一个对象写中断：restoreFromBackupRoot 抛 RESTORE_WRITE_INTERRUPTED:<name>，recovery 中只有部分对象且无 manifest.json，部分项字节短于声明；不清理伪造成功、不发布 head。再次从非空 recovery 恢复被 RECOVERY_ROOT_NOT_EMPTY 拒绝；随后测试清理。vault/main/h 的字节与指纹不变。

## 结论与限制

C5 两例覆盖独立副本恢复、独立算法重算、来源审计、当前锚点与 26 个拒绝行及文件故障。测试磁盘适配器只为合成演练，未使用真实用户备份/介质/恢复服务，也不承诺抗物理损坏、抗回滚或真实签名。
