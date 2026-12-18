---
title: 交付记录 · PF-ENV-ISO-01 登记格式切换说明
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: replacement-builder-b3
last_verified: 2026-12-18
verified_against: f658f7b475eaeb4e48a962a60a3fb2bdf3ca51d9
---

# 交付记录 · PF-ENV-ISO-01 登记格式切换说明

## 一句话结果

B3-R1 无法从旧版登记可靠还原目录，保留保守拒绝。交付有序清空和单版本切换步骤，已用精确旧版、新版与私有无网络夹具验证；不是混合版本支持。

## 变更文件

- `docs/engineering/evidence/PF-ENV-ISO-01/repair-02/cutover.md`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-02/manifest.json`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-02/raw/cutover.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-02/raw/suite.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-02/raw/types.log`

## 逐条判据结论

| 判据 | 结论 |
| --- | --- |
| B3-R1 | 不能兼容未经核实的活动旧记录。明确文档支持有序切换，不支持混合版本。临时夹具验证原所有者释放后接收恢复，仍拒绝重叠且不影响其他所有者。 |
| C1 | 本轮隔离测试 19/19，端口为替身。此前独审跨进程登记结果的代码无变化；本轮未重跑跨进程或原生 TCP。 |
| C2 | 原有日历与目录校验实现不变；回归保持。 |
| C3 | 仅追加证据和更新本包回执，旧回执可由基线取回，原证据均未改动。 |

## 验证证据

先红：旧所有者活动时不重叠的新请求仍受阻，混合可用性的原独审结果仍成立，本轮不冒充修复。后绿：按顺序由夹具的旧所有者正常释放后，分别验证不重叠的登记及释放隔离；该切换验证退出 0。环境套件内存替身 19/19 和类型检查均退出 0。详见原始输出及清单。

## 未验证

未操作真实环境、旧用户资源或生产切换。原生 TCP、全量项目回归、崩溃后登记恢复未验证。混合版本放行不在可交付证明中，需独立审核认可切换条件，未签审计或正式门禁。

## 自决记录

旧键仅提供路径的不可逆摘要，owner.json 不储存路径。不能凭猜测重建关系，也不能让旧写入者绕过新登记锁。维持原实现，不在本任务内代所有者释放或改写记录。

## 需要人工复核

核对实际部署能否停发旧版任务、由各自所有者有序释放并确认写入者停止；未满足不得切换。

## 需要决定

无

## 经验系统交付检查

- 采纳 LESSON-GEN-005：使用一次性资源和所有者分离的正常操作。
- 新增：无新增。

## 本次发现

无新增
