---
title: 交付记录 · PF-ARCHIVE-RESTORE-01 · 一次性恢复演练、无执行预演与夹具内精确单项清理（F1/F2 返修）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-builder-d4
last_verified: 2026-12-19
verified_against: 06f0b849ef1dbdf8140183e4624706f1bf3086a0
---

> 返修验证对象：`06f0b849ef1dbdf8140183e4624706f1bf3086a0`（父 `35d04830a60ee0fe5a6af3c9badbd5741f7602ce`）固定当前源码与测试。回执、证据索引与 manifest 的最终字节由后续纯文档本地提交绑定，其 OID 由外部交接给出，不在文件内自引用。历史提交 `f726c007… → 329d0b17… → 35d04830…` 保留；本轮按独立独审 F1/F2 返修，不宣告独立验收。

## 一句话结果

按独审 F1/F2 返修夹具清理：删除前在任何 Git 调用之前重验源与恢复根的物理 `.git` 元数据边界，并把一次性的清理意图先持久落盘，最终审计失败时如实返回 `RECOVERY_REQUIRED` 并提供只读恢复观测；合成夹具正向仍恰好删除一个绑定 ref，11 类元数据变异、根不可写及删除前后最终审计失败的回归均不放行或误报复，真实仓库/共享/生产资源删除为 0，未执行真实 gate、签署、联网、模型或发布。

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

## 逐条判据结论

- C1 通过（只限夹具自检）：原独立空根恢复、原回执/未跟踪证据/内容寻址对象摘要和惰性 `PREVIEW_ONLY` 预演仍通过原回归。当前返修后 `raw/rework-matrix.json` 正向仍仅删除一份精确 `git-ref`（`refs/heads/fixture-history`，原 OID `032cd14d0969d9ecbeef4b4a19e4040cf95c5829`），删除前有独占创建的 `archive-cleanup-intent.v1`（`phase=PREPARED`、`execution.result=PENDING`），最终持久审计绑定该 intent 的 SHA-256；执行真实删除计数 1，primary/HEAD、恢复根原 ref、恢复出的旧回执/未跟踪证据、store 保持，后检 `ok=true`、目标 ref 不存在。一次 token 重放被拒且删除 0。仅为隔离自检，不替代独立审计或正式验收。
- C2 通过（受限自检）：原有未合入/未知或不可恢复、活动 session 锁、草稿/到期、归档/恢复原件或 store 漂移、脏回执/未跟踪证据等负例仍全部零删除并保留既有 fail-closed 语义（仍要求 `merged===true`、`archiveRecoverable===true`、完整哈希/锁/时间匹配）。返修新增的 11 种 Git 元数据变异 × 授权前/后共 22 个独立夹具：拒绝原因分为结构边界无效或冻结元数据漂移；授权前不签发、无审计无 intent，授权后 `DENIED`、deletions 0、无 intent/无 writeAhead/无 postcheck、仅持久拒绝审计，目标/primary ref 与夹具外原件不变。根被设为不可写时无法持久落盘 intent，在任何 Git 删除之前返回 `DENIED`、deletions 0、无审计/无 intent 文件。仅测试包装器令最终审计写入失败时，不伪报普通拒绝或回滚：删除后失败如实 `RECOVERY_REQUIRED`、deletions 1、intent 留存且无最终审计，恢复观测 `PREPARED_TARGET_ABSENT`；删除前失败 deletions 0、目标仍在，恢复观测 `PREPARED_TARGET_PRESENT`；两者重放均 `authorization-consumed` 零删除。验收矩阵中的目标删除只有新建正向夹具的一件合成 ref；真实仓库、用户/共享/生产资源删除为 0。同一 UID 物理边界并发竞态等限制见未验证，未声称绝对安全。
- C3 通过（可复核材料）：`manifest.json` 对冻结基线 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3` 起实际交付树中除自身外的 23 个文件（源码、脚本、测试、回执、索引与日志）逐一记录相对路径、字节数、SHA-256、actor `replacement-builder-d4`、role `builder`、实际观察时间及目标；不把最终提交 OID 或自身哈希循环写入。变更清单列 15 个非回执文件；回执本身是第 16 个实际差异路径，由 `check-return` 按约定排除出自列校验。旧总账/版本直接证据仍保留：D3 `ddf8f3e47ab4ff46e711a12e88d0ff02092381b6`、D2 `fdfd2f65b06375a6a8839b601ef94f5a180f252f` 为前已核对共同祖先，本轮不改原件、不伪称重新验证其提交。实际完整套件 2 项既有 O3/O4 失败如实保留，未越界修改范围外测试。

## 验证证据

- 先红（历史原件）：`docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/red-sanitized.log` 保留父版最早无恢复实现时 `node --test tests/archive-restore.test.ts` 退出 1、`ERR_MODULE_NOT_FOUND`；初版回执漏记时 `check-return` 实际报 CR-06，原件未改写。后绿（返修后）：A 中源码/测试上最终聚焦 12/12、矩阵 16/16、tsc 退出 0，完整套件的 12 项 archive 回归全过；整体仍非全绿，详见下方实际退出与未验证。前版独审请求返修的原始事实和旧的 `raw/cleanup-*` 均保留，不把旧运行当成当前实现的结果。
- 最终类型检查：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp ./node_modules/.bin/tsc --noEmit`，退出 0，无诊断；`raw/rework-typecheck.log` 为 0 字节，SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。
- 最终聚焦回归（A 源码/测试）：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node --test tests/archive-restore.test.ts`，退出 0，tests 12 / pass 12 / fail 0 / cancelled 0 / skipped 0，原件 `raw/rework-focused-test.log`（1706 字节，SHA-256 `a692bdcf148cd4974e8c0d4810a9a9d96a4eeb079e82f2d17998c5ab4080fcb1`）。保留原 3 个恢复/预演和初版 6 个清理测试并补断言（含成功路径的 intent、writeAhead、`FINAL_PRESENT` 恢复观测），新增 3 个：物理元数据替换/变异 22 时点、根不可写、预写 intent 与最终审计失败的删除前后两种恢复。
- 最终矩阵：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node scripts/archive-cleanup.mjs > docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/rework-matrix.json`，退出 0；原始 JSON `schema=archive-cleanup-evidence.v1`、`fixtureOnly=true`、`acceptsPathArguments=false`、`ok=true`、summary total 16 / passed 16 / failed 0（12757 字节，SHA-256 `1d9b56f23a273f5847e1c9db9e462d3f3560f3713760046ffd9feb2c46ef0203`）。脚本仍无任何真实路径参数，任意额外参数退出 2，保留 `raw/cleanup-args-rejected.log`。
- 当前正向实物：保留在 `/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp/pf-archive-restore-fixture-gAheQd`。授权 id `8f91fb95-07c6-4890-a7d7-a83ea3070c35`；执行 attempt `e49600ec-e2c1-45cc-8264-680bcfcaf998`，结果 `EXECUTED`、deletions 1、deleted 是唯一对象，最终审计 `cleanup-audit-e49600ec-e2c1-45cc-8264-680bcfcaf998.json` SHA-256 `4c25c4ec2f0f898940d97e42f6421e0f2eb1422e5ad17a3881e3e8c58ed2634a`；同一目录的 `cleanup-intent-e49600ec-e2c1-45cc-8264-680bcfcaf998.json` 独占 0600、22406 字节、SHA-256 `d5be669ba762ab9bb5a7e11bd50868799c9e6322d45e051ac59b680e7b7d3b8d`（矩阵汇总未内联全部 intent 字段，摘要由实际文件另以只读计算；聚焦测试直接断言结构及摘要）。重放 attempt `57736e40-e2f4-40ab-ad8b-cd47bf8ab1fc` 结果 `DENIED`、reasons `authorization-consumed`、deletions 0，其拒绝审计 `cleanup-audit-57736e40-e2f4-40ab-ad8b-cd47bf8ab1fc.json` SHA-256 `9dd669d7dc15533aa52ec4b6c88516db78c75a2ad582351dd9c31b7102301c2a`；实际 `HEAD` 与 `refs/heads/fixture-primary` 同指删除前 `032cd14d0969d9ecbeef4b4a19e4040cf95c5829`，目标 ref 缺失，`postcheckOk=true`，恰好一份 intent 两份持久审计。
- 独审 F1 返修验证（`tests/archive-restore.test.ts:519` 等）：在预演时捕获源/恢复根 `.git` 的真实目录布局，拒绝 `commondir`、`.git` 文件/符号链接、`objects/info/alternates` 及任何根内/通向外部的符号链接、硬链接/非普通文件；HEAD、config、packed-refs、objects/info、objects/pack、refs 等固定结构和字节摘要被绑定，只允许普通合法 refs/reflogs 及本次提交造成的根内 loose object 增长。实际 11 种变异包括三类 refs 路径符号链接、objects 符号链接、夹具内部 `pack-refs --all` 布局漂移、packed-refs 外部符号链接、外部 commondir、objects alternates、config include、.git 外部软链与外部 gitfile；结构无效原因或 `git-metadata-drift` 均被拒绝。旧版矩阵里分支移动带来的合法 loose objects 仍可做前置检查，故既有 16 项矩阵回归不因其误阻断；固定元数据漂移仍阻断。
- 独审 F2 返修验证（`tests/archive-restore.test.ts:676`、`:705` 等）：根 0500 时返回 DENIED、deletions 0、intentPersisted/auditPersisted 均 false、原因含 `audit-intent-persistence-failed` 与 `audit-persistence-failed`，无任何 intent/审计文件，恢复查询 attempts 为空，原 ref 不变。用测试自有 `fixture-test-bin/git` 包装器仅在 `update-ref -d` 注入：after-delete 真实删后令根 0500 退出失败，RECOVERY_REQUIRED、deletions 1、intentPersisted true、auditPersisted false，恢复 `PREPARED_TARGET_ABSENT`、目标 ref OID null；before-delete 令根 0500 退出 1，RECOVERY_REQUIRED、deletions 0，原因含 `target-ref-delete-rejected`，恢复 `PREPARED_TARGET_PRESENT`、目标 ref OID 仍为绑定提交。两者只留一份 PREPARED/PENDING intent、无最终审计，恢复有 `final-audit-absent`、`human-reconciliation-required`，后重放 DENIED 零删除且不增 intent，恢复观测不自动重放。包装器 PATH/权限在 finally 恢复，全部夹具为测试自建。
- 完整检查（整体未全绿）：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp npm run check > …/rework-full-check.log 2>&1` 的受管后台作业 `bash-26b6f5ddcd984547` 完成并观察退出 1（包装器输出 `FULL_CHECK_EXIT=1`）。`raw/rework-full-check.log` 192549 字节、SHA-256 `7ea179754f6a0e9cb80714ce592ea2a258b07f7f82d3d153de51c3c164e6582b`：typecheck 通过，tests 1303 / pass 1301 / fail 2 / cancelled 0，12 个 archive 测试均通过；只有 `tests/project-status.test.ts` O3/O4 既有时间投影断言失败（`drift in runs`，推断时间与黄金样本不符）。该日志通过重定向留存，退出标记来自作业观察而非写进日志。
- 既有失败对照：分配区干净 `build-d4/baseline-check` 基线 `cd8a0b8…` 的定向 `node --test tests/project-status.test.ts` 退出 1，tests 33 / pass 31 / fail 2，同样 O3/O4（`raw/cleanup-baseline-project-status.log`）。只跑基线定向，未声称基线全量通过；本轮未改范围外测试。
- 形式/交付自检：冻结只读任务包 `/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D4/input/PF-ARCHIVE-RESTORE-01.task.json`、回执、此隔离 clone、基线 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3` 的 `check-return` 最终退出 0，`ok=true`、errors 0、warnings 0、findings []；回执自列不包含本文件，15 个其余实际路径与最终 diff 校对，manifest 逐项重算。独立复核/正式 gate/验收由 lead 决定，本回执不自封。

## 未验证

- 未做也不拥有真实归档/恢复/资源删除、真实授权或签名权限、真实 gate、联网、依赖安装、真实模型/Provider、发布/合并/生产验证。上述实现与删除仅在模块新建的一次性合成夹具；真实仓库、用户/共享/生产资源删除 0，不把合成对象当作真实权限实现。
- `npm run check` 整体退出 1：虽 1301/1303 通过、12/12 archive 通过，只对 2 项既有 O3/O4 在干净基线做了定向对照，未跑基线完整套件；不声称整体全绿或验证范围外所有测试。
- F1 的物理重检与 Git 子进程不是原子操作。同一 UID 的恶意并发仍可能在最终检查之后、Git 启动前后/后检之前替换真实目录或经挂载/绑定别名改变目标；这属于未被确定性测试排除的 TOCTOU 残留，未做并发对抗或内核级隔离证明。普通 refs/reflogs/loose objects 允许增长是冻结元数据边界的一部分，不把整个 `.git` 每字节都冻结。
- F2 的 intent 用独占临时文件、fsync、回读、独占发布与目录 fsync 提高持久性，但不是带自动恢复/回滚的事务；若文件系统/断电不履行同步承诺或删除后最终审计无法落盘，只能保留 PREPARED intent 并通过只读恢复观测，API 返回 `RECOVERY_REQUIRED` 而非证明操作者、完整恢复或回滚。删除前/删除后最终审计失败是测试包装器模拟，不宣称实测真实断电；`FINAL_PRESENT` 由正向持久审计回归覆盖，其他恢复/异常分支未逐一实测。
- 授权仍是当前模块进程中 WeakMap 绑定的合成一次性对象，不可序列化为真实凭据/跨进程/长期签署权限；脚本只生成合成夹具矩阵。无真实独立审计或正式验收结论。

## 自决记录

- F1：把物理元数据边界加入预演快照与授权/执行绑定，并在独立检查函数中先于任何 Git 调用做 fail-closed 验证（决定）；原因是授权后仅把 refs 换为外部软链仍可被原先 Git 调用跟随（影响：确定性变异零删除）；取舍是允许合法 refs/reflogs/loose object 变化而冻结 config/packed-refs/object信息/目录结构，避免误伤既有矩阵的合法提交（原因：先一律阻断使 16 项矩阵中分支移动合法路径失败，最终仅放行经允许的普通 loose object 增长，不弱化固定边界）。
- F2：创建独占 intent（包含授权/前检绑定、PREPARED/PENDING）且持久化成功后才允许删除；删除后最终审计失败必须如实保留实际删除计数并返回 RECOVERY_REQUIRED，不能退回 DENIED 或尝试自动回滚/重放（决定）。原因是独审根 0500 后删除成功却返回 DENIED/删除 1 且无记录，以及成功删除后若最终审计失败会遗失动作事实（影响：增加只读恢复观测和诚实状态）。恢复查询仅读并绑定当前确切目标，不做 repair/重放；不声称崩溃一致性事务或操作者认证。
- 保持范围最小：只修改 `src/core/archive-restore.ts`、测试及原有允许的文档/证据，`scripts/archive-cleanup.mjs` 内容未改仍纳入对本轮实际差异；不修改任务包、范围外测试、package.json、kit、经验台账，不创建新授权面。先提交 A 冻结实际源码和测试再生成最终证据/回执/manifest，避免 verification 对象混有文档提交；后续 B 仅绑定文档。未改写既有历史或旧红色/原始失败证据。
- 约束自检：初版回执漏记先红被 CR-06 拒绝、说明文字反引号被误解析为 CR-04/CR-12 的旧失败保留在历史，不伪删；本轮 `## 变更文件` 只列实际路径。manifest 不计自身，最终提交 OID 由外部交接；旧 raw/cleanup-* 保留，新结果使用 rework-* 明确区分。

## 需要人工复核

- 请 lead/独立只读审计复验 A `06f0b849ef1dbdf8140183e4624706f1bf3086a0` 相对父 `35d04830…` 的源码/测试差异，以及最终文档提交的精确树；重点核验 F1 元数据重检是否覆盖授权前、授权后执行前、后检及恢复观测，F2 intent 发布/恢复语义是否保持 fail-closed，不把自制测试当独立验收。
- 复验 `raw/rework-*` 和当前正向夹具 gAheQd：两份审计、一份独占 intent 的摘要/模式，`writeAhead` 绑定、删除恰一件、primary/恢复原件/store 保留及重放 consumed。旧 cleanup-* 是历史，不用于当前保证。
- 复核残余边界：同 UID TOCTOU/挂载别名、fsync/断电承诺和非事务恢复是否需要更强设计；复核完整 check 2 项既有失败及仅基线定向对照；决定是否接受返修和正式验收。无自封 ACCEPTED。

## 需要决定

- needs: lead
- blocking: false
- question: 是否对隔离 clone 的 F1/F2 返修精确差异、独立矩阵及预写恢复边界做独立只读复验后决定接受？
- options: (A) 独立复验并重跑后决定；(B) 保留为未验证候选并要求进一步设计/证据。
- recommendation: A，仅限一次性合成夹具和明确列出的限制，不复用为真实清理权限。
- consequence: 在独立复验与正式验收前，本交付只属隔离 builder 自检证据，不构成真实清理授权、签署、合并或正式通过。

## 经验系统交付检查

- adopted：`LESSON-GEN-008`（备份必须演练恢复）——继续在独立空根验证真实恢复、对象与旧证据摘要，清除/变更权限范围仅在另一新建一次性夹具且绑定原对象与状态。派单三源查找记录 operator/project 无候选、外部 kit `unavailable`，不将不可用写成 no match。返修沿用已采纳候选，不新增无关经验。
- not adopted：无新增可拒绝候选；任务包唯一适用候选已采纳。
- new：无新增经验/知识/规则；不创建泛化经验提案。

## 本次发现

无新增经验/知识/规则
