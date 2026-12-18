---
title: 交付记录 · PF-ATTEMPT-OBS-01 两项审计返工
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: replacement-builder-c1-followup
last_verified: 2026-12-18
verified_against: f30f7197ce166b4380683214de0086ad7341227d
---

# 交付记录 · PF-ATTEMPT-OBS-01

## 一句话结果

有效的持久策略停止在公开状态查询中显示 `needs_assignment` 和稳定原因 `policy_observation:human_review`；未结 WAL 事务暂缓本地闲置标记，回滚后不遗留标记。原始日志、正常状态及已有终态继续保留。

## 变更文件

- `src/commands/managed-job.ts`
- `src/core/job-journal.ts`
- `tests/attempt-observation.test.ts`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/negative.md`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/positive.md`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/raw/green.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/raw/journal.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/raw/red.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/raw/target.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/raw/types.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/regression.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0844/manifest.json`

## 逐条判据结论

| 判据 | 自验范围 |
| --- | --- |
| C1 | 实际本地 `job status --json` 与 API 对齐；普通时间边界不变，已提交启动仍只写一次本地标记。 |
| C2 | 有效策略停止的原事件/证据、版本、outbox 均不变；在同一登记锁内遇未结事务先不追加，合成回滚不留事件；无真实执行、通知或补派。 |
| C3 | 只改本包状态展示、登记保护测试和专属证据；精确父版本、已提交内容及哈希由本次交付绑定，既有原件仍保留。 |

## 验证证据

先红：固定基线 f30f7197ce166b4380683214de0086ad7341227d 上两个新增断言 0/2，退出 1。一个仍报告 running，另一个对 WAL 写入阶段的未提交启动误写闲置标记。后绿：定向 2/2，观察套件 5/5，六项 journal 存储回归 6/6，类型检查均退出 0。见 repair-0844/raw 和清单；未运行任何实际驱动操作。

## 未验证

只用隔离的普通合成 journal、指定时钟、状态查询与本地存储函数。未跑全量套件、生产/真实执行器、真实策略停止或外部发送。WAL 有未结标记时仅暂缓本地观察写入，不替代正常恢复。父提交 12/14 独审结果仍按原状保留；最终独立复验待做。

## 自决记录

使用已有公开状态与原因字段，不另造转换、版本、终态或通知；未结事务保护仅用于本地闲置标记写入，保持普通生命周期规则和历史格式。

## 需要人工复核

需独立用同样的合法临时资料复核两个新增负例，以及实际 CLI 输出和原日志字节。

## 需要决定

无

## 经验系统交付检查

- LESSON-GEN-012：保存固定基线和修复后的原始命令、退出码与输出。
- 无新增。

## 本次发现

无新增经验候选。
