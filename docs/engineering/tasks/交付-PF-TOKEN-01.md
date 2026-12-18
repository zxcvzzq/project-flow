---
title: 交付记录 · PF-TOKEN-01 用量和来源
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-a2-builder
last_verified: 2026-12-18
verified_against: 8f7df0fdc7c1bbdd200756ae920441bde1fd005f
---

# PF-TOKEN-01 · A2

## 一句话结果

普通 runner 可以在已配置 JSON 的 native Codex 调用上登记消费观察。账本和 runs CLI 保留别名、requested 与 adapter-reported resolved 的区别、源定位、缓存口径及 null。用户未供真实脱敏原件，C1 真实对账保留未验证，不作完成或验收声明。

## 变更文件

- `src/core/agent-runs.ts`
- `src/commands/run.ts`
- `src/commands/agent-runs.ts`
- `src/core/run-usage.ts`
- `tests/agent-runs.test.ts`
- `tests/run-usage.test.ts`
- `docs/engineering/evidence/PF-TOKEN-01/positive.md`
- `docs/engineering/evidence/PF-TOKEN-01/negative.md`
- `docs/engineering/evidence/PF-TOKEN-01/raw/final-docs-check.log`
- `docs/engineering/evidence/PF-TOKEN-01/raw/final-targeted.log`
- `docs/engineering/evidence/PF-TOKEN-01/raw/final-typecheck.log`
- `docs/engineering/evidence/PF-TOKEN-01/raw/red-cli.log`
- `docs/engineering/evidence/PF-TOKEN-01/manifest.json`

## 逐条判据结论

| 判据 | Builder 自检 | 证据 |
|---|---|---|
| C1 | **部分，真实对账未验证。** 本地合成 real CLI 入口的已知用量及缓存口径可逐项核对；每字段已知数分母、未知数、时长和轮次独立；已验收任务集合由外层明确提供。 | docs/engineering/evidence/PF-TOKEN-01/positive.md、docs/engineering/evidence/PF-TOKEN-01/raw/final-targeted.log |
| C2 | 同 alias 分别核对独立合成 resolved、字段缺失为 null、普通模型文字不产生身份、同事件不重复记费、冲突与跨任务归属不明均保守。A2 不授予独立审阅学分。 | docs/engineering/evidence/PF-TOKEN-01/negative.md、docs/engineering/evidence/PF-TOKEN-01/raw/final-targeted.log |
| C3 | 使用已验证 A3 提交为直接父对象，A1 在其祖先链上；六处代码/测试、任务专属回执及证据受冻结写界。 | docs/engineering/evidence/PF-TOKEN-01/manifest.json |

## 验证证据

- 先红：在实际基线投影仅增加新的普通 CLI 测试，exit 1，尝试输出无 usage，见 docs/engineering/evidence/PF-TOKEN-01/raw/red-cli.log。
- 后绿：A2 合成测试、公开 runs 回归和 A1/A3 定向共 24/24，exit 0；npm run typecheck、npm run docs:check 均 exit 0。见 docs/engineering/evidence/PF-TOKEN-01/raw/final-targeted.log、docs/engineering/evidence/PF-TOKEN-01/raw/final-typecheck.log、docs/engineering/evidence/PF-TOKEN-01/raw/final-docs-check.log。
- 明确保留三种层次：普通 CLI 的原外层不变（runs 仅增行内数据）；run 的尝试总结不代表验收；由调用者传入已验收任务集合的只读聚合 helper 不更改冻结 CLI 外层。源摘要、行号和事件/session 引用可对应原件，但不复制原始 prompt 或 stdout。

## 未验证

真实渠道、真实用量/实际服务模型、授权供应商冒烟、完整测试套件、真实签审与资金成本都未验证。支持范围为显式 native Codex JSONL 的无歧义单轮；其它适配器或格式、管理任务、没有稳定事件 ID 的恢复保持未知。标准 Codex 未报告 resolved 时留 null，未假定配置等于实际。未改 cli.ts，不提供 runs 全局聚合外层，不修改收据或路由评分语义。

## 自决记录

缺失总量不从分项补算，cache read 不与含缓存的 input 重复合计；事件与尝试分别去重计数，冲突不选较好版本。用户未授权或提供实际渠道原件，保持未验证。

## 需要人工复核

检查精确新提交的来源、CLI 保持及定向回归。C1 真实渠道逐项对账需要有权共享的脱敏结果才能关闭。

## 需要决定

无新增

## 经验系统交付检查

采纳 LESSON-GEN-003：保留原始先红后绿与真实命令退出；不将合成结果当真实证明。

## 本次发现

无新增
