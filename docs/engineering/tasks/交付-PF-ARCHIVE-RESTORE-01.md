---
title: 交付记录 · PF-ARCHIVE-RESTORE-01 · 一次性恢复演练与无执行预演
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-builder-d4
last_verified: 2026-12-18
verified_against: 559cd9ae084789aff1b2b587ac3d0e8aa773db03
---

## 一句话结果

交付完全临时夹具的内容寻址备份、另根恢复验原件和精确单项预演。没有真实删除、授权、清理 CLI 或执行回调；仅输出人工复核草案。

## 变更文件

- `src/core/archive-restore.ts`
- `tests/archive-restore.test.ts`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/fixture-observe.mjs`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/negative.md`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/positive.md`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/observe.json`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/red-sanitized.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/targeted.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/typecheck.log`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/regression.md`
- `docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/manifest.json`

## 逐条判据结论

- C1 部分完成：实际在新建临时源仓生成包，并从独立新建空根恢复确切 Git commit/tree、旧回执 blob 和未跟踪证据；同一对象的报告、回执、包与证据摘要逐项验证。纯预演合成审查仅构造单项无权草案；不执行实际清理或任何外部门禁。
- C2 合成本地通过：未合入且未妥存、在用、不可恢复/未知、时间过期、对象变脏、HEAD/摘要变化、草稿均不产出计划且删除为零。没有真实资源删除。范围只限官方冻结的合成演练。
- C3：唯一直接集成父 `559cd9ae084789aff1b2b587ac3d0e8aa773db03`。核对 D3 `ddf8f3e47ab4ff46e711a12e88d0ff02092381b6`（离线只读清单）与 D2 `fdfd2f65b06375a6a8839b601ef94f5a180f252f`（离线不可授权记账）均为实际祖先，两个前件裁决只作相应本地证据。新清单列明字节、SHA-256 和角色/时间，不把自身提交 OID 循环嵌入。

## 验证证据

- 先红：冻结父版本没有恢复模块，`node --test tests/archive-restore.test.ts` 退出 1、ERR_MODULE_NOT_FOUND；`docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/red-sanitized.log` 只遮绝对路径，原证在隔离候选的 scratch。
- 后绿：`node --test tests/archive-restore.test.ts tests/archive-inventory.test.ts` 退出 0、14/14（3 新 + 11 前件）。
- 实例：`node docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/fixture-observe.mjs` 退出 0，`docs/engineering/evidence/PF-ARCHIVE-RESTORE-01/raw/observe.json` 展示实际合成 Git 对象和内容哈希及草案/拒绝的无权输出。此程序不接任何仓库或操作命令参数。
- `npm run typecheck` 退出 0；`flow check-return` 对照准确父版本和冻结写集。

## 未验证

未验证任何真实归档、清理或删除、实际授权/签署、真实项目并发或完整回归。实际单项删除有意不实现，并非用假记录声称执行成功。实际服务模型未知。

## 自决记录

使用完全由程序新建的临时仓和基础数据，源、内容寻址备份、恢复根分离；精确对象验证完才允许产生单一合成审查草案，草案不能产生真实执行。保留真实门禁之外的只读边界。

## 需要人工复核

对确切新候选独立只读合成复验，逐项检查未跟踪证据、清单与 Git 对象摘要，及无授权无删除轨迹。真实执行须另经真实权限流程，不由本包提案决定。

## 需要决定

- needs: lead
- blocking: false
- question: 是否独立复验该隔离恢复演练和无执行单项预演？
- options: (A) 独立在一次性夹具重跑；(B) 保留待补证。
- recommendation: A，不扩大到真实仓或授权执行。
- consequence: 在独审和正式授权完成前，不作为任何实际清理许可。

## 经验系统交付检查

- 采纳 LESSON-GEN-008：用另一临时根恢复，再逐项核对确切对象后才认可备份演练。

## 本次发现

无新增
