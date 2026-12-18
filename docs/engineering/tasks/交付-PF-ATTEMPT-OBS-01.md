---
title: 交付记录 · PF-ATTEMPT-OBS-01 中断留证与等待状态
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: replacement-builder-c1
last_verified: 2026-12-18
verified_against: 0dc1aff34a15f824b923ae7d01874780a068481b
---

# 交付记录 · PF-ATTEMPT-OBS-01

## 一句话结果

managed journal 回放分列等待、实测活动、checkpoint、终态与本地提醒；普通运行事实未更改，不把静默、中间回执或合成结果当成真实失败或最终交付。

## 变更文件

- `src/core/attempt-observation.ts`
- `src/core/job-journal.ts`
- `src/core/managed-job.ts`
- `src/commands/managed-job.ts`
- `tests/attempt-observation.test.ts`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/positive.md`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/negative.md`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/raw/c1-tests.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/raw/c1-journal.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/raw/c1-red.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/raw/c1-types.log`
- `docs/engineering/evidence/PF-ATTEMPT-OBS-01/manifest.json`

## 逐条判据结论

| 判据 | 自验范围 |
| --- | --- |
| C1 | 事件过程跨重新打开可重复回放；实际 CLI JSON 和受控时钟对照通过。30/60 分钟边界及本地一次标记通过；事实与来源分列。 |
| C2 | 静默、不实用的日志和中间回执不推导失败或交付；证据绑定的策略观察在恢复入口转人工处理，原事件不变。 |
| C3 | 仅本包允许路径；证据清单按原始日志和提交内容封存。精确版本交 Lead 独审。 |

## 验证证据

先红：精确父提交对本轮测试没有观察入口，退出 1。后绿：定向 3/3，既有 M2 和部分 M3 回归 12/12，类型检查退出 0。定向包含操作入口 JSON status。见 raw 文件与清单。

## 未验证

仅用普通合成事件和临时目录，不拉起实际执行器。提醒为管理端可记录的本地标记，未配置定时调用、发送或 ACK，未验真实 runtime 提供者、真实停止取证及全量套件。checkpoint 保存引用摘要，不代表验证外部原件。旧流程的绝对 deadline 与本轮观察阈值是不同输入；本轮观察没有终止进程或启动替代执行器。

## 自决记录

使用本地确定性键对应 attempt，并在登记锁内复核写入。观察不提高 CAS 版本，状态查询不写事件。只消费受控摘要，不覆盖已保存原始日志。

## 需要人工复核

复验固定子提交和回执，检查独立项目与策略停止边界。

## 需要决定

无

## 经验系统交付检查

- 采纳 LESSON-GEN-012：按实际命令、原始输出和退出码绑定证据。
- 新增：无新增。

## 本次发现

无新增
