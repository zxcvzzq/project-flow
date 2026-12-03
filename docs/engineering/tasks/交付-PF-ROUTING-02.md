---
title: 交付记录 · PF-ROUTING-02
doc_type: task
status: READY_FOR_REVIEW
owner: codex-weighted-builder
last_verified: 2026-12-03
verified_against: 9090bf5d7623ce126e0dab37845e28442ebee184 + isolated working tree
risk: L1
---

# 交付记录 · PF-ROUTING-02

## 一句话结果

PF 可按 Agent、模型和推理设置分开计分，为实施任务按评分分配首发份额。示例实施池加入 Grok Build Fast，未来的多模型决议留在设计文档中。

## 变更文件

- `src/cli.ts`
- `src/commands/run.ts`
- `src/commands/model-feedback.ts`
- `src/core/agent-runs.ts`
- `src/core/model-routing.ts`
- `src/core/models.ts`
- `tests/model-routing.test.ts`
- `tests/models.test.ts`
- `models.example.json`
- `README.md`
- `docs/DESIGN.md`
- `docs/已装Agent与模型清单-2026-12-03.md`
- `skills/project-flow-model-routing/SKILL.md`

## 逐条判据结论

| 判据 | 自查结论 | 证据 |
| --- | --- | --- |
| W1 | 满足 | 配置允许多个适配器共享显式 Agent ID，旧记录按当时记录的执行器 ID 回退。模型别名迁移延续同组三元组的评分，跨 Agent、推理设置分开取样。预览、派发台账和评审反馈携带所需身份，旧 `runs` 投影和旧反馈保留。 |
| W2 | 满足 | 加权配置先去除重复身份，再赋基线，使用 85% 评分权重和 15% 均匀份额。稳定哈希确定首发，其他候选按分数排序。两组各 5,000 个任务 ID 的合成采样验证份额及反馈方向。CLI 验证预览没有副作用，并与真实本地假执行器首发一致。评级、固定审计、额度失败回退以及登录和其他错误立即停止分别有测试。 |
| W3 | 满足 | 样例的实施池为 Sol high、Grok Build Fast、Copilot Sol、MiMo Flash。原生 Grok 命令使用 workspace 沙箱与 acceptEdits 参数。MiMo Flash 移至运维列表末尾并保留低成本冒烟位。规划和审计保持固定。 |
| W4 | 满足 | README、设计、清单和路由 skill 同步新契约与实际份额。未来决议流程保留独立提案、质询、证据、共识与分歧，按人类批准进入执行。当前 planner 继续使用单模型。 |
| W5 | 满足 | 合成台账、评审记录、CLI 假执行器和稳定哈希分布均有回归测试。使用示例配置额外完成源码及编译 CLI 的只读预览。 |

## 验证证据

- 先红：在基线 `9090bf5` 的临时导出目录运行两条新增的加权 CLI 测试，退出 1。基线未识别 `weighted` 策略，且未识别无效 Agent 身份。
- 后绿：同样的用例在实现后的隔离副本通过。
- `node --test tests/model-routing.test.ts tests/models.test.ts tests/run.test.ts tests/agent-runs.test.ts` 退出 0，48 项测试通过。
- `npm run check` 退出 0，类型检查成功，620 项测试通过。
- `node src/cli.ts doc check --json` 退出 0，检查 7 份文档，0 个错误。
- `npm run docs:check` 退出 0，启动包 v4.6 和工具 0.1.0 的文档校验通过。
- `npm run build` 退出 0。源码及 `dist/cli.js` 对示例的 `run --dry-run --json` 退出 0，显示 4 个身份和 2 个预定命令。无匹配历史时，实施候选份额分别为 36.94%、27.22%、20.35% 和 15.49%。
- `git diff --check` 退出 0。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTING-02.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTING-02.md --base=9090bf5d7623ce126e0dab37845e28442ebee184 --json` 退出 0，0 个错误，0 个警告。

## 未验证

- 实际项目的长期派发频率、不同 Agent 的耗时及交付能力未由本子会话实测。Grok 账号目录和一条无工具探测由主会话验证，不能替代真实项目交付证据。
- 原仓库正式门禁、忽略的本机配置、各 Agent 已安装技能的副本由主会话核对。
- 未在 macOS 以外操作系统调用真实执行器。

## 自决记录

- 用 `null` 表示预览中的默认推理设置，便于区分显式档位和入口默认。台账沿用可选的 `effort` 字段。
- 配置未声明 Agent 时按执行器 ID 记录历史。旧台账仍按当时的执行器 ID 归属，避免后来改配置时重新认领旧记录。
- 使用哈希的前 48 位生成可准确表示的抽样值。加权预览可重放，项目无需为派发概率维护额外状态。
- 静态预览在已有 `attempts` 中补充身份字段，静态尝试顺序和 `runs` 投影保持原契约。

## 需要人工复核

- 核对生效的本机实施配置以及各 Agent 的选模 skill 副本。
- 随实际项目积累历史，核对出场频率与交付质量是否符合本机预算和速度偏好。

## 本次发现

无新增。

## 建议

无。

## 经验系统交付检查

- 采用 LESSON-GEN-001。先核对实际加权配置及第一候选，随后通过 CLI 假执行器验证同一任务确实选中该候选，并覆盖非法配置和角色边界。
- 采用 LESSON-GEN-011。CLI 测试显式传入各自的 `--models`、任务和项目目录，分别断言找到了所设身份、旧反馈、历史隔离及评分变化。
- 未采用 OP-001、OP-004、OP-005。评分无共享外置台账，任务不修改托管忽略块或文档检查器。
- 新增：无新增。
