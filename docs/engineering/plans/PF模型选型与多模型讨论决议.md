---
title: PF 模型选型与多模型讨论决议
doc_type: plan
status: active
owner: project-flow 维护者
last_verified: 2026-12-03
verified_against: not-version-bound
---

# PF 模型选型与多模型讨论决议

## 实施模型

模型候选的评分单位是 `Agent × 模型 ID × 推理档位`。同一个模型经不同 Agent 调用时分别取证，同一个 Agent 的不同推理设置也分别取证。多个别名指向同一组配置时共享评分和首发份额。执行器没有显式传入推理档位时记录为该入口的默认档位。

实施池允许已接入的中档和平价模型参与。首发份额由起始偏好和实际交付反馈共同决定，保留每个合格候选的出场机会。冷启动优先考虑工作速度，MiMo Flash 可消耗已有订阅额度。耗时比较以同类任务的真实数据为依据。

本机实施候选包括 Codex 的 GPT-6.2 Sol high、Grok CLI 的 Grok 4.7 Build Fast、Copilot 的 Sol 以及 MiMo Code 的 MiMo 2.6 Flash。候选能否正式接入取决于本机真实的 Agent、模型、推理参数和执行权限组合。

## 高级模型讨论决议

保留各厂高级模型提出建议的资格。候选可以包括 Codex 的 GPT-6.2 Astra、Grok CLI 的 Grok 4.7、Claude Code 经 Qwen 网关使用的 Qwen4-Max、DSH 的 DeepSeek V4 Pro、MiMo Code 的 MiMo 2.6 Pro，以及通过可用入口使用的 Gemini Carbon、Kimi K3.1 Pro 和 GLM-5.4。建议席面向已经验证了账号和调用方式的具体三元组。

1. 各家收到同一版问题、约束和证据，按预算独立提交首轮提案。首轮提案全部封存前，各家互相看不到答案。
2. 开放首轮提案后进行交叉质询。记录反例、证据缺口和各方的补充说明。
3. 综合人输出共同建议，列出依据、验收条件、备选方案、仍有分歧的部分和推翻建议的条件。
4. 独立评审者核对推论与证据。由有授权的人批准执行；重大分歧或证据不足时可以补证或暂缓裁决。

这是供后续版本采用的设计。当前版本继续执行现有的单模型规划和独立审计。讨论建议的质量和实施交付的表现分别取证。
