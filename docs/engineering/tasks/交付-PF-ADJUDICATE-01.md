---
title: 交付记录 · PF-ADJUDICATE-01 逐 finding 与版本的结构化记录
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-d2-builder
last_verified: 2026-12-18
verified_against: 0013ecf27c06886fe88d5b1ee2d17f205b11a616
---

## 一句话结果

新增本地 flow adjudicate record/show。明确选择临时账本，逐 finding 按完整候选 OID 记录处置、独审原件和后续对象；查询保留旧记录、覆盖范围和处置人文字。角色、签发者及出处只作为未验证元数据，任何结果都不签发或授权发布。

## 变更文件

- `src/cli.ts`
- `src/core/adjudication.ts`
- `src/commands/adjudicate.ts`
- `tests/adjudicate.test.ts`
- `docs/engineering/evidence/PF-ADJUDICATE-01/manifest.json`
- `docs/engineering/evidence/PF-ADJUDICATE-01/negative.md`
- `docs/engineering/evidence/PF-ADJUDICATE-01/positive.md`
- `docs/engineering/evidence/PF-ADJUDICATE-01/raw/green.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/raw/help-final.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/raw/red.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/raw/regression.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/raw/typecheck.log`

## 逐条判据结论

- C1：普通 CLI 在一次性 Git 仓记录 fixed、accepted、deferred 及后续提交/任务；给定 OID 可读完全覆盖情况、来源 Markdown、操作者与逐条历史。两次读取完全相同，幂等写不变更账本字节。
- C2：缺 finding、缺延期目标、例外缺来源、冲突重复键、跳序或倒时间、提交版本不符以及只有 auditor 意见均未产生新记录或授权。在后来版本查询不会继承旧版本处置。所有成功结果依然明确未签发授权。
- C3：实际改动限本包核心、CLI、同包测试、回执与证据。根基固定为 0013ecf27c06886fe88d5b1ee2d17f205b11a616，冻结 A3 8f7df0f 与 B2 a92421c 的离线依赖只用于隔离构建。

## 验证证据

- 先红：冻结父源的两项新 CLI 测试 0/2、exit 1（尚无 adjudicate）；后绿：同样两项 2/2、exit 0。
- A1 公共 runs 与 A3 版本绑定的代表回归 10/10、exit 0；类型检查和实际 help exit 0。
- 已比较原账本输入、幂等重放、拒绝前后、Git HEAD 和工作树状态。日志与夹具完整对象见包内 raw 与 manifest；未使用实际身份、真实授权、或线上工作流。

## 未验证

未进行独立复验、全量 suite、真实记录人身份或持久化任务编排接入。示例签发者只是夹具文字，未使用密钥、签名、授权签发或正式 gate。人工仍可阅读原 Markdown，未假造历史签发。

## 自决记录

完整 OID、路径、Git blob 与 SHA-256 四元组定位原件。记录区分固定的候选、报告索引、原报告、修复提交和延期任务。账本只有明确本地路径，写入同目录原子替换，冲突时不能成功；查不到候选历史时返回未记录，而非新一轮通过。

## 需要人工复核

从只读精确候选重复普通本地 CLI fixtures，核对 coverage 与 current/history，确认不接入正式签发或发布，复核回执和清单对象。

## 需要决定

无新增

## 经验系统交付检查

采纳 LESSON-GEN-003：保留真实 CLI 先红后绿、独立原件对象和未验证边界。

## 本次发现

无新增经验
