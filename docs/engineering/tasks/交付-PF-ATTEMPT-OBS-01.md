---
title: 交付记录 · PF-ATTEMPT-OBS-01 策略停止后的终态报告
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: replacement-builder-c1
last_verified: 2026-12-18
verified_against: 01bc4985aaa0f77cc2153b553bbf881e2f3dc33f
---

# 交付记录 · PF-ATTEMPT-OBS-01

## 一句话结果

当较早的策略停止证据和随后已提交的管理终态并存，恢复入口仅报告既有终态，不冒充需要再次分派。未结束时仍返回人工处理。

## 变更文件

- `src/commands/managed-job.ts`
- `tests/attempt-observation.test.ts`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0850/raw/red.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0850/raw/green.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0850/raw/journal.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0850/raw/typecheck.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/repair-0850/manifest.json`

## 逐条判据结论

| 判据 | 证据 |
| --- | --- |
| C1 | 原观察、回放及 WAL 待提交数据对照保留，定向 6/6。 |
| C2 | 先红：已提交 cancelled 被恢复报告误显示为 needs_assignment，原夹具退出 1。后绿：报告与状态查询同为 cancelled、证据原件字节不变、无新决策；非终态策略停止仍请求人工处理。 |
| C3 | 写集仅状态报告、针对性测试及本包新原件；父提交中旧回执和既有历史证据保留。 |

## 验证证据

先红、后绿及实际退出码对照见 raw/red.log 与 raw/green.log。纯日志模块回归 13/13（含 v1 投影对照）；typecheck 通过。测试模拟恢复写者和传输驱动，不运行实际恢复/进程驱动，不发通知，且核对临时日志字节不变。WAL 用例仅处理其合成临时登记。

## 未验证

全项目套件、正式门禁、真实执行器、真实恢复、生产任务及外部投递未验证。本轮不改变既有恢复基础设施或超时行为；只在已存在策略证据的短路分支决定返回状态，独审另计。

## 自决记录

沿用与状态查询一致的终态判定。使用已提交的投影结果，不根据观察事件制造新终态、状态版本或通知。

## 需要人工复核

绑定位点后独立复验终态与非终态策略停止边界、WAL 不生成虚假提醒。

## 需要决定

无

## 经验系统交付检查

- 采纳 LESSON-GEN-012：按精确修订父提交保留真实先红后绿和退出码。
- 新增：无新增。

## 本次发现

无新增
