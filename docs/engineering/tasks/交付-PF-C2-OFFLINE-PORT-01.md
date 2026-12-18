---
title: 交付记录 · PF-C2-OFFLINE-PORT-01 合成端口
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: c2-isolated-builder
last_verified: 2026-12-18
verified_against: 2ffa9ca80761bb2eed37990f335f62ce43948b2a
---

# PF-C2-OFFLINE-PORT-01（未签）

## 一句话结果
把显式注入的合成首发、同一会话续回、独立合成证据和已审本地账本串成一次候选交付；真实 PF、DSH 启动、路由与真实验收仍关闭。

## 变更文件
<!-- scope -->
- `src/core/role-session-resume-port.ts`
- `tests/role-session-resume-port.test.ts`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/SHA256SUMS`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/boundary.md`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/parent-red.log`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/parent-red.exit`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/green.log`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/green.exit`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/strict.log`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/strict.exit`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/typecheck.log`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/typecheck.exit`

- `src/core/role-session-ledger.ts`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/owner-gate-followup/SHA256SUMS`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/owner-gate-followup/owner-green.exit`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/owner-gate-followup/owner-green.log`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/owner-gate-followup/owner-red.exit`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/owner-gate-followup/owner-red.log`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/owner-gate-followup/owner-types.exit`
- `docs/engineering/evidence/PF-C2-OFFLINE-PORT-01/owner-gate-followup/owner-types.log`

## 逐条判据结论
- 关态不读账本、不调用首发或恢复端口；显式开态只接受本任务的固定合成模型、提供者与执行器。注入函数仅收合成任务角色或精确会话引用，不提供 shell、进程、文件修改、配置、真实模型或网络能力。
- 先独占写入首发预约，再允许合成回调；可信承诺在本包仅靠独立注入的合成见证、精确 ID 与证据对象验证。安全检查点后确认合成租约并持久记录唯一续跑预约，再触发一次正确 ID；重复、冲突、错绑、busy 或 unknown 不触发续跑。
- 合成原始 attach 的确切事件、检查回读绑定的 OID/blob、成功结果、后继和写集标志同时满足才登记唯一合成交付。有副作用不明、证据失败或模拟执行错误时停为人工对账，不自动重试。合成回调已走但缺实际 attach 证据不计续跑；已有 attach 但无完整交付则不得发布。

## 验证证据
- 独审追加项：父版中的无权 token 仍触发一次合成外部证据回读，红测退出 1；此修订在回调前只读核对账本 owner，合法者继续，错误/空/未知 key 拒绝不暴露 token。真实事务 append 所有者校验保持不变，负例不改数据库字节。修订定向 29/29、类型退出 0；见 `owner-gate-followup/SHA256SUMS`。无 schema/正常入口改动。
- 精确父版抽出的原模块加新测试：缺新模块，退出 1（`parent-red`）。
- 显式本地合成入口覆盖 8 组（含许多负例），合入父版账本及纯构件 20 组共 28/28，退出 0；子进程局部 umask 077 同样 28/28；类型检查退出 0。新账本目录仅由每个测试自建；不改既有数据库。
- 此处是 Lead 授权的新离线 ID 和精确写集，没有给出新的实际任务包。只做静态白名单和局部运行；不以旧 C2 的 `check-return` 报本段真实验收。

## 未验证
真实 PF 入口、wrapper、真实 DSH 原生租约、模型配置版本和实际身份、Git 真实后继/写集/回执读取与模型联网行为未验证。注入见证只证明合成契约；本模块不可作为生产授权。持久化只复用已有 Darwin APFS 限定的本地原型，未验证其他平台或主电源失效。

## 自决记录
普通 CLI 和配置默认路线没有连接本模块；没有环境变量解锁。保存精确 Astra 合同引用与父版/新证据摘要，不改原回执。初期合成测试出现语法诊断并修复，正式红例是父版缺模块，不把前者当功能性红测。

## 需要人工复核
复核精确对象、默认关闭、注入边界、合成拒绝先于调用及成功检查先于终态。

## 需要决定
- needs: astra
- blocking: true
- question: 何时具备可核验的实际模型字面值与原生选模来源，并明确真实接入和宿主测试范围？
- options: 先补足精确身份并另派窄接入，否则只保留这份离线证据。
- recommendation: 继续关态，先固化实际 provider/model/profile 来源及受支持的精确原生入口。
- consequence: 不执行真实续跑、不打开默认路由、不发布或正式签发。

## 经验系统交付检查
采用 LESSON-GEN-007；新增候选记录在 boundary.md，尚未入库。

## 本次发现
同一 session ID 在合成正例中为必要而非充分条件；原生首段实际创建原会话及服务实际选模，仍无本构件证据。
