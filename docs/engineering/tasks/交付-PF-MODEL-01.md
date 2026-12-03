---
title: 交付记录 · PF-MODEL-01
doc_type: task
status: READY_FOR_REVIEW
owner: codex-model-routing-builder
last_verified: 2026-12-03
verified_against: e63493c41be8da7c291207cca63c80da6ffdcbf7 + isolated working tree
risk: L1
---

# 交付记录 · PF-MODEL-01

## 一句话结果

PF 的实施和运维配置可用近期执行结果和评审结论调整模型顺序。预览显示权重明细，真实派发将模型身份写入既有台账，人工评审通过 `flow model-feedback` 记录到对应运行。

## 变更文件

- `src/cli.ts`
- `src/commands/run.ts`
- `src/commands/agent-runs.ts`
- `src/commands/model-feedback.ts`
- `src/core/models.ts`
- `src/core/model-routing.ts`
- `src/core/agent-runs.ts`
- `tests/models.test.ts`
- `tests/model-routing.test.ts`
- `models.example.json`
- `README.md`
- `docs/DESIGN.md`

## 逐条判据结论

| 判据 | 自查结论 | 证据 |
| --- | --- | --- |
| MR1 | 满足 | 示例配置仅开启 `builder` 和 `ops` 的 `adaptive`。候选、顺序、用途映射和尝试上限沿用原值。CLI 在执行前拒绝给评审角色分配动态配置。单元测试校验布尔值，CLI 测试覆盖固定配置和拒绝分支。 |
| MR2 | 满足 | 冷启动分为 0、−2、−4。每个模型用 30 天内最多五个不同的历史任务计分，按项目、角色、用途、别名、执行器、模型和推理档位匹配。当前任务、旧记录和额度或登录失败不参与。CLI 断言不同用途、项目与身份互不串分，并覆盖重试去重、时间窗、额度回退和登录即停。 |
| MR3 | 满足 | 评审者用运行 ID 录入一条结论。仅唯一成功尝试可绑定，重复相同反馈幂等，冲突保留已发布记录。双进程竞争用例得到一次退出 0、一次退出 2，目录内只有一份完整反馈。 |
| MR4 | 满足 | 人读输出显示基线、执行分、评审分和样本数。JSON 格式还带样本任务和运行 ID。预览覆盖完整排序和限制后的执行命令，并核对调用记录及台账未写。旧 `runs` 方法继续返回原投影。 |
| MR5 | 满足 | 新增七条真实 CLI 测试和一条配置测试，执行器使用本地 Node 子进程。全量 615 条通过。源码和编译产物的示例预览均显示实际样本配置与初始分。 |

## 验证证据

- 先红：`node --test tests/model-routing.test.ts` 在基线代码上 exit 1，新增 7 个功能用例均失败，涉及缺少评分、反馈入口和角色防护。
- 后绿：`node --test tests/model-routing.test.ts tests/models.test.ts tests/run.test.ts tests/agent-runs.test.ts` exit 0，43 个用例通过。
- `npm run check` 退出 0，类型检查成功，615 个测试全部通过。
- `npm run test:coverage` 退出 0，行覆盖 90.97%，分支覆盖 72.82%，函数覆盖 97.65%。
- `node src/cli.ts doc check --json` 退出 0，检查 6 份文档，0 个错误。
- `npm run docs:check` 退出 0，启动包 v4.6 和工具 0.1.0 的文档校验通过。
- `npm run build` 退出 0。源码与 `dist/cli.js` 的示例预览均退出 0，显示 MiMo Flash、Copilot Sol、Astra high，分值为 0、−2、−4，列出前两个预定执行命令。
- `git diff --check` 退出 0。实际改动在任务允许范围内。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-MODEL-01.task.json --receipt=docs/engineering/tasks/交付-PF-MODEL-01.md --base=e63493c41be8da7c291207cca63c80da6ffdcbf7 --json` 退出 0，0 个错误，0 个警告。

## 未验证

- 验证环境为本机 macOS 和 Node 24，真实模型登录、调用、计费与长期选模表现未测试。
- Windows、Linux 和不支持硬链接的文件系统尚未实机验证反馈发布。
- 正式门禁由主会话执行。

## 自决记录

- 将额度和认证失败排除在样本之外。供应方暂时不可用时，过去可归因的执行与评审证据仍能参与选择。
- 对真实派发使用 UUID。反馈将 ID 用作持久键，扩充标识空间可降低重复概率，旧记录仍可按原 ID 查询。
- 直接复用项目内既有派发台账作为执行证据。评审记录按运行单独发布，读取时对照原尝试和模型身份，从而避免错绑和并发覆盖。
- 台账追加失败时保留执行退出结果，并在动态配置下报告评分记录缺失，便于操作者发现证据缺口。

## 需要人工复核

- 核对本机 `builder` 与 `ops` 候选名单，再应用示例中的两个启用字段。
- 实际任务积累样本后，核对 30 天、五个样本及基线差是否符合成本和交付倾向。

## 本次发现

无新增。

## 建议

无。

## 经验系统交付检查

- 采用 LESSON-GEN-001。新增 CLI 级正向调用控制，再验证角色、历史污染、非法反馈和并发拒绝路径，基线测试先红。
- 采用 LESSON-GEN-011。测试向真实 CLI 传入明确的 `--models` 夹具、项目目录和角色配置，固定与动态的对照都观察真实选择及评分。
- 未采用 OP-001、OP-004、OP-005。项目内存储、忽略块与文档检查器变动边界见任务书。
- 新增：无新增。
