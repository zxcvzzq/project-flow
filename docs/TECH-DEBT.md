---
title: 技术债台账
doc_type: record
maintenance_mode: manual
status: active
owner: 维护者
audience: 开发者 + reviewer
source_of_truth: 本文件（技术债台账）；到期复核日逐条确认
last_verified: 2026-11-01
verified_against: not-version-bound
---

# 技术债台账

> 只登记“知道、暂时不修、有理由、有复核日”的项；来源优先写审计条目或任务 ID。

| ID | 事项 | 来源 | 暂不修理由 | 复核日 |
|---|---|---|---|---|
| TD-001 | `src/cli.ts` 约 1700 行，未按命令拆文件 | D12 | 标准允许 <2 万行项目 D12 记 2；拆文件只增维护成本 | 2027-01-31 |
| TD-002 | 无自动重试；gate 也无 per-step `retries` | E2 | 确定性文件操作重试会拖长错误；仅未来给明确幂等的网络步骤加 | 2027-01-31 |
| TD-003 | 无容量阈值/增长计划（evidence/lesson/runs 规模） | F8 | 当前数据量小；已有 `log prune` 与列表上限，缺 doctor 阈值 | 2027-03-31 |
| TD-004 | 无手工验收清单模板（M10） | M10 | 交付记录里已内联命令与退出码；等手工验收场景变多再做 | 2027-01-31 |
| TD-005 | `gate` 无 `--dry-run` | G8 | 先看 `gate.json`；执行面已有台账与失败即停 | 2027-01-31 |
| TD-006 | Windows/Linux 未验证 | 审计限制 | 本机 macOS；跨平台锁/tar/CI 行为未实测 | 2027-03-31 |
| TD-007 | N/A 复核日期只记录不强制 | P2 | `audit mark --review-by` 已写；`audit score` 尚未对过期 N/A 告警 | 2027-01-31 |
