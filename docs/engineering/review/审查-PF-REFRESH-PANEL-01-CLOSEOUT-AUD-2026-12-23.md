---
title: 审查-PF-REFRESH-PANEL-01-CLOSEOUT-AUD-2026-12-23 · C5 旧隔离真实刷新追溯 closeout
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-23
verified_against: 861d24f209aec1aa026049bad1924e63ddd86f3f
---

# 审查 · C5 旧隔离真实刷新追溯 closeout（2026-12-23）

## 结论

- **采纳 `PF-REFRESH-PANEL-01-CLOSEOUT-AUD`：ACCEPTED_WITH_LIMITATION。**
- 采纳范围：仅把 2026-12-21 那次**单模型、合成根、隔离 DSH 宿主**的真实刷新证据作为 C5 的受限历史技术 closeout：真实用户点击 `refresh-pf-status` 后，同会话真实模型重调 `flow_project_status` 恰一次（原授权根、无 cursor），旧面板整面替换为新快照，重开后仍是新状态。
- **不是**无预登记的正式预登记轮次，也不追称曾经有 pre-registration；不证明官方账单/served-model/真实生产/多模型/长期稳定，不是 B4、C6、C3、E4 或阶段总收口。

## 审计事实

- 独立审计 `auditor-c5-closeout` 复核：旧证据 manifest **95/95** 个文件 bytes+SHA-256 全匹配；归档副本 95/95 匹配；此 95 件为选择性封存，非原 root 全封存。
- 原始会话 before 29 行 → after 42 行，前缀全等；seq32 用户点击、seq34 唯一 `flow_project_status` 调用、seq40 turn2 completed；无 `render_ui`/其它工具/重试。
- 旧 snapshot `063986361bdc7fb1` → 新 `d356cf6b010f0494`；新 asOf、新 HEAD B、可控 delta；原图与 DOM/文本一致；重开后的 bytes 与 after 相等，无新账本行。
- 刷新增量本地估计 **23,680,000u**（一次刷新动作的两步模型请求），总 **54,540,800u / 200,000,000u** 上限；是本地保守估算，不是官方账单。

## 采纳时更正的限制（F1）

- 旧回执把 `logs/refresh-live.exit=2` 说成“先前预检残留”不准确。审计据原始 live stdout 与脚本源码确认：**live 探针在真实刷新成功后因 `Target page closed` 非零 exit2，`not_started` 是初值未改；预检另有自己的 exit2**。旧证据不改；本采纳不称旧探针 exit0，也不影响真实刷新链。
- 其余限制：无外部签名/可信时间/运行时独立观察；单模型 `deepseek-v4-flash`、合成根、一版 DSH；截图视口有限、B 行由 DOM 读回；相关旧实现与当前相关 blobs 相同，但未在 12-23 当前环境重跑真实模型。

## 证据

- 归档证据：`docs/engineering/evidence/PF-C5-LIVE-20261221/`（原根 `/private/tmp/pf-c5-live.fuYXhG` 只读，原 manifest/回执）；
- 审计回执：`docs/engineering/tasks/交付-PF-REFRESH-PANEL-01-CLOSEOUT-AUD.md`；审计证据：`docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/`。

## 后续

- C5 按受限历史技术记录留档；**不再启用 wave-17 的 `PF-REFRESH-PANEL-01` 重新跑真实模型**，除非以后另行批准更强范围。
- 这条采纳不触发 B4/C6/C3/E4 通过或任何真实调用；C6/C3 仍按负责人决定暂缓。