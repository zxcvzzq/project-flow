---
title: 交付记录 · PF-ARCHIVE-RESTORE-01 · 一次性恢复演练、无执行预演与夹具内精确单项清理
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-builder-d4
last_verified: 2026-12-19
verified_against: f726c007a7e652ff18dabb04a4f1f49fae4ed019
---

> 元数据纠错说明：此后续 commit 仅更正回执元数据，验证对象仍为 `f726c007a7e652ff18dabb04a4f1f49fae4ed019`（实际包含被测源码、测试与证据的提交）；父提交 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3` 仅作比较基线。本次不修改正文事实、源码、测试、证据或 manifest。

## 一句话结果

在已核验的临时夹具恢复/预演对象上补齐了一次性精确单项合成 ref 清理：新授权绑定原恢复对象与当前状态，执行前重验并消耗 token，仅在新建一次性夹具内真正删除 `refs/heads/fixture-history` 一次，留下可核对的前/后置审计；真实资源删除为 0，未执行真实 gate、签名、联网、模型或发布。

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

## 逐条判据结论

- C1 本轮补齐：在新建一次性源仓完成包、独立空根恢复及原件/内容寻址对象摘要验真（前版已有且回归保留）；本轮在恢复原件和 `PREVIEW_ONLY` 人工复核前检仍满足时，以夹具合成审查签发一次性单项授权，实际删除一份 `git-ref` 对象一次。`raw/cleanup-matrix.json` 正向原件显示删除 `refs/heads/fixture-history`（期望 commit `e3232ea326ae2c61a247c2cd8ef85ca799697f7d`），primary/HEAD、源和恢复原证据、store 保持；夹具根内两份实际审计分别记录执行前检/实际删除/后置状态及重放拒绝，摘要可复算。仅为隔离自检，不等于独立复核或正式验收。
- C2 合成本地通过：未合入/未妥存（未知或 false）、使用中锁、不可恢复/未知、草稿、过期、错误对象、伪造/未知/跨夹具授权，以及授权后变脏、锁变化、分支移动到新未合入提交、已归档回执字节改变、已恢复未跟踪证据改变，均不放行；授权签发前拒绝不耗 token，合法夹具的首次执行尝试先消耗 token 再重验，错误后重放也拒绝。所有负例删除为 0；唯一实际删除是上述新建一次性夹具的合成 ref，真实仓库/用户文件/共享/生产资源删除为 0。沿用既有冻结预演语义，不放松为未合入可删：仍须 `merged===true`、`archiveRecoverable===true` 和确切归档/恢复哈希。
- C3：本轮回执与 manifest 对冻结基线 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3` 的实际写集列明源码、命令脚本、测试、回执和证据；manifest 给出相对路径、字节数、SHA-256、actor、时间，未把新提交 OID 或自身哈希循环写入；D3 `ddf8f3e47ab4ff46e711a12e88d0ff02092381b6`、D2 `fdfd2f65b06375a6a8839b601ef94f5a180f252f` 为前版已核对的共同祖先证据，本轮不改其原件。实际全量检查 2 项既有失败且干净基线同现，保留未验证，未改范围外测试。

## 验证证据

- 先红：保留的父版本历史原件 `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/red-sanitized.log` 显示当时尚无恢复模块，`node --test tests/archive-restore.test.ts` 退出 1、ERR_MODULE_NOT_FOUND；本轮初稿漏记此先红，`flow check-return` 实际退出 1 并报 CR-06 `No red-before-green record: need "先红" before "后绿", or exit 1 before exit 0`，未把该失败写成通过。后绿：补齐真实历史先红及本轮验证后重跑，见下方聚焦 9/9、类型检查和 `flow check-return` 最终结果；先红原件未改写。
- 基线与写集：隔离 clone 父 `cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3`；新接线为模块返回的冻结夹具对象的自有注册身份，外部路径、展开副本或伪造授权不可用；脚本拒绝任何 CLI 参数（`node scripts/archive-cleanup.mjs unexpected` 退出 2，原件 `raw/cleanup-args-rejected.log`）。
- 正向和关键负例：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node scripts/archive-cleanup.mjs > docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/cleanup-matrix.json`，退出 0，`summary` 为 total 16 / passed 16 / failed 0。原始矩阵含所有 case 的原始理由、夹具根和输出；正向执行授权 id `b70de486-8427-46c0-8880-165c971c97b7`，attempt `15aecd55-0e06-4463-8641-a5fdc0ff60aa`，`EXECUTED`、deletions 1、deleted 为唯一 target ref，审计 SHA-256 `69bfa7527eb2a68ba4a125bfd868dafa82e7de8046f915c912f42950400489b4`；`postcheck.ok=true`、`targetRefAbsent=true`、primary ref OID 保持。重放 `DENIED`、deletions 0、原因 `authorization-consumed`，重放审计 SHA-256 `05a97be8d92f95f04b4f1e75c7566a964497f3aea8f202f099115dcd186073cf`。原件在 `/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp/pf-archive-restore-fixture-fRL05N`，两份 `cleanup-audit-<attempt>.json` 和授权/执行/后检事实可直接核对；说明索引 `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/cleanup.md`。
- 聚焦白盒：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node --test tests/archive-restore.test.ts`，退出 0，tests 9 / pass 9 / fail 0 / skipped 0（原件保留 `raw/cleanup-focused-test.log`）：原 3 个恢复/预演测试原断言通过，新 6 个覆盖签发拒绝、唯一精确执行及持久审计、复制/伪造授权不消耗真 token、未知及跨夹具不消耗、五种授权后漂移及重放、授权后到期及重放。
- 类型检查：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp ./node_modules/.bin/tsc --noEmit`，退出 0，无诊断，原件 `raw/cleanup-typecheck.log`（0 字节实际输出）。
- 完整检查（未全绿，如实保留）：`TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp npm run check`，退出 1。typecheck 通过，随后 tests 1300 / pass 1298 / fail 2 / cancelled 0；9 个 archive 测试全部通过，仅 `tests/project-status.test.ts:421` O3 与 `:980` O4 既有时间投影/黄金包失败。`raw/cleanup-full-check.log` 是完整命令原件。
- 基线对照：在分配区内由同一 clone 新建的干净 `build-d4/baseline-check` 位于未改 `cd8a0b8...`，运行 `TMPDIR=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tmp node --test tests/project-status.test.ts` 退出 1，tests 33 / pass 31 / fail 2，同样为 O3/O4（原件 `raw/cleanup-baseline-project-status.log`）。未跑基线完整套件；定向结果与改动树完整套件中同名失败一致，未修改范围外测试。
- 形式自检：`node src/cli.ts check-return --task=/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D4/input/PF-ARCHIVE-RESTORE-01.task.json --receipt=docs/engineering/tasks/交付-PF-ARCHIVE-RESTORE-01.md --repo=/private/tmp/pf-lead-20261219.g0bfFM/build-d4/tree --base=cd8a0b8a0561a6e76adcecd45cf93fd2826d93f3 --json`，最终退出 0，`ok=true`、errors 0、warnings 0、findings []。此前初稿实际退出 1 的 CR-06 先红已保留；CR-12 的“回执自列”误报按 check-return 的 receipt 排除语义纠正，未虚报未变文件。独审/正式验收由 lead 另定，本回执不自封。

## 未验证

- 未做真实归档、真实资源清理/删除、真实授权/签署、真实 gate、联网、安装、真实模型/Provider、发布、合并或生产验证；这些均不在本隔离 builder 权限内，真实删除保持 0。实际服务模型与独立审计结论未知。
- `npm run check` 整体未通过（2 项受限范围外既有 O3/O4），只确认聚焦、类型检查和其余 1298 项通过；基线仅定向复现失败，未声称基线全量通过。
- 授权是当前模块进程内的一次性合成对象，不是可序列化/跨进程/可审计签名的长期权限；没有真实权限实现。未验证异常退出中的持久性：审计写入在合成删除之后，如果写审计失败，API 返回失败并报告实际 deletions 1，不声称回滚；未模拟崩溃或恶意并发文件系统 TOCTOU。所有清理能力仅面向模块自建的新建一次性临时夹具，不应外推到真实资源。

## 自决记录

- 授权与身份仅用模块自有 WeakMap 注册的对象：决策为不接受调用者路径或复制对象，影响为伪造/未知/跨夹具必须在删除前零副作用拒绝，不能作为任意路径 API。
- 授权签发与执行各做一次真实现场检查（Git 对象、原文件/归档/store 摘要、恢复根、清单只读/在用锁/时间门槛）；签发时保存快照摘要，执行先消耗合法夹具 token 再重验，跨状态漂移给 `drift-since-authorization` 等理由；错误/重放零删除，只有 `uniqueReasons` 为空才执行。影响为 fail-closed，且合法夹具首次失败也需重新演练授权。
- 唯一操作使用 `git update-ref -d <exact targetRef> <exact oldOID>` 的旧 OID 比较交换，并后验 primary/HEAD/对象/恢复原件/store；审计写入同一夹具根且独占创建 0600，不写真实仓或全局台账。影响为恰好合成 ref 1 件，原件/其他 ref 不动。
- 保留原恢复、原 `previewDisposableArchive` 与 3 个基线测试；对既有 `merged===true` 语义不弱化，未合入/未知均拒绝。未更改 package.json、配置、kit 或范围外源码/测试。
- 完整检查的 2 个失败经干净基线定向复现，不越界修 unrelated 项目状态测试；脚本保留生成的一次性夹具供核对，不额外删除证据，所述真实删除计数仅指唯一授权动作。
- `check-return` 将回执自身排除在 actualChangedPaths 之外；因此变更清单只列其余 11 个交付文件，回执本文件仍是实际 diff 的第 12 项。首次添加说明段时其中反引号文本被误解析为路径，实际报 CR-04/CR-12 退出 1；将该说明移入本节后重新验证，未删减真实写集。

## 需要人工复核

- 由 lead/独审只读复验新本地提交、实际 diff 与正负矩阵，尤其检查正例夹具中两份审计的绑定对象、原证据/store 摘要、删除计数 1 和后置 primary/恢复状态；不得把自检当正式验收。
- 复核进程内一次性 token、授权前后双检和审计写入顺序的风险边界，决定是否需要单独的持久权限/崩溃恢复设计；当前未声称这些外推属性。
- 复核 `npm run check` 的 2 项既有 O3/O4 失败与基线定向对照，确认不影响本包范围，并由主会话决定正式验收与合并；本包不授权任何真实资源清理。

## 需要决定

- needs: lead
- blocking: false
- question: 是否对隔离 clone 与本地提交的精确 diff、夹具单项删除及持久审计做独立只读复核？
- options: (A) 独立复核并重跑；(B) 保留为未验证候选并要求补充说明。
- recommendation: A，仅限一次性夹具和明确未验证边界。
- consequence: 在独立复核与正式验收前，本交付仅为隔离自检证据，不构成真实清理授权或许可。

## 经验系统交付检查

- adopted：L LESSON-GEN-008（备份必须演练恢复）——继续以独立空根恢复并逐项核对确切 Git 对象、旧回执及未跟踪证据；新增删除只在另一临时的一次性夹具完成，原恢复对象保留供对照。派单三源查找记录为 operator/project 无候选、外部 kit unavailable，未把 unavailable 写成 no match。
- not adopted：无新增可拒绝候选；原任务包所列唯一适用候选已采纳。
- new：无新增经验/知识/规则；未创建泛化经验提案。

## 本次发现

无新增经验/知识/规则
