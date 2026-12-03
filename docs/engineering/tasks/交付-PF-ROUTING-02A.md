---
title: 交付-PF-ROUTING-02A
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: copilot-luna
last_verified: 2026-12-03
verified_against: 223bb78
---

# PF-ROUTING-02A 交付回执

一句话结果：已实现任务包估时/交付契约、派单冻结、receipt/commit/check-return 判定及兼容台账，并完成聚焦测试和文档同步；独立审计结论留待审计会话。

## 判据复核

| criterion | result | evidence |
|---|---|---|
| A1 | DONE | 共享任务包解析器增加 `estimate`/`delivery` 默认值与精确字段校验；brief 渲染派单预算、需要决定模板，并以交付标志替代旧 Delivery 文案。 |
| A2 | DONE | `run --dry-run --json` 暴露预算、交付标志、冻结首发/替补和 resolved base；本次补测 `checkReturn=true, requireCommit=false` 时 preview/result 均带 resolved `baseSha`。 |
| A3 | DONE | `RunResult/JSON/agent-runs` 分离 `delivered` 与 `ok`；stdout 原子临时文件重命名，file 通道启动前快照并拒绝未变化回执；无效产物映射到 receipt failure。 |
| A4 | DONE | 新增提交校验核心：delivery.base 解析、后代提交、allowed/forbidden 路径、回执 blob 和 base 不倒写检查；本次增加缺少新提交、非后代、额外路径及尾随空白/换行不一致的行为断言。 |
| A5 | DONE | 交付后调用现有 check-return 并持久化命令/exitCode/错误/警告/报告引用；显式空 delivery block 现在与 legacy 缺失 block 区分，run 与 check-return 均要求六字段模板。 |
| A6 | PARTIAL | 新增聚焦用例覆盖 checkReturn-only 的 base 解析与 verification_failed、显式空 delivery contract、缺少提交/非后代/额外路径/receipt 字节不一致；A6 其余场景见「未验证」，不据此声称完整覆盖。 |

## 验证证据

- `npm run check`：exit 0；含 `npm run typecheck` 和 `node --test tests/*.test.ts`，全量测试绿。
- 初始红：`npm run check`：exit 1，`tsc --noEmit` 首次暴露未完成重构中的 5 类类型/作用域错误（任务包解析器嵌套、可选字段、未使用导入）。
- 修复绿：相同 `npm run check`：exit 0。
- `node --test tests/run.test.ts tests/brief-core.test.ts`：exit 0，31/31 通过（受检查中的任务包修复前后证据已写入判据）。
- `npm run docs:check`：exit 0，输出“文档校验通过（启动包 v4.6，工具 0.1.0）”。
- `node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02A.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02A.md --base 223bb78`：本次最终自检 exit 0，errors=0、warnings=1；唯一 finding 是 CR-12 将回执自身列为变更但实际变更集排除了回执（见下文）。
- Reviewer follow-up 红：把三个缺口临时还原为原逻辑后运行 `node --test tests/run.test.ts tests/delivery.test.ts tests/check-return.test.ts`：exit 1，3 个新增回归分别证实 checkReturn-only 未暴露 base SHA、显式 `{}` 未触发 CR-13、尾随空白 receipt blob 被接受。
- Reviewer follow-up 绿：恢复修复后运行同一命令：exit 0，57/57；覆盖 checkReturn-only preview/result base SHA、verification_failed 内容错误、旧包缺省 delivery 与显式 `{}` 的 CR-13 差异、missing/non-descendant/extra-path/receipt-blob mismatch commit 分类。
- `npm run typecheck`：本次修改后 exit 0。
- Follow-up full checks：`npm run check`：exit 0（typecheck + 全量测试）；`npm run docs:check`：exit 0，文档校验通过（启动包 v4.6，工具 0.1.0）。
- Follow-up self-check：`node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02A.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02A.md --base 223bb78 --json`：exit 0，JSON `errors=0,warnings=1`，唯一 finding 为 CR-12 `declared in ## 变更文件 but not actually changed: docs/engineering/tasks/交付-PF-ROUTING-02A.md`。不带 `--json` 的指定命令同样 exit 0、输出 `errors=0 warnings=1`。这是预期警告：`readActualChangedPaths` 在 `src/commands/check-return.ts` 明确排除 receipt；不能声称 warning-free。未修改 task package 来隐藏该结果。

## 变更文件

- `src/core/task-package.ts`
- `src/core/brief.ts`
- `src/core/agent-runs.ts`
- `src/core/delivery.ts`
- `src/core/rules.ts`
- `src/commands/run.ts`
- `tests/check-return.test.ts`
- `tests/run.test.ts`
- `tests/delivery.test.ts`
- `tests/brief-core.test.ts`
- `README.md`
- `docs/DESIGN.md`
- `skills/project-flow-builder/SKILL.md`
- `skills/project-flow/SKILL.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02A.md`

## 未验证

- 真实模型/provider、生产数据或真实外部调度未调用；只使用本地假执行器/短子进程和临时仓库概念验证。
- Windows/Linux 与其他 Node 版本未在本批实机验证，仅在当前 macOS 环境运行。
- 独立 auditor 的完整审计、正式 gate 和远程 push 未执行；它们不属于本任务构建边界。
- A6 仍未覆盖 empty/stale/wrong-task/symlink-escape receipt 的分类、合同回执通过时 stdout 与 file 两通道、check-return warning-only 与 infrastructure failure、nonzero process 携带部分产物、dry-run 通过进程哨兵证明未启动子进程、以及旧 receipt/ledger 的完整兼容矩阵；现有旧包兼容用例不等同于完整旧 receipt/ledger 验证。
- 本次测试通过直接调用提交验证核心覆盖 missing commit、non-descendant、extra path 与 receipt blob 尾随字节差异；未以 run 端到端用例重跑这些提交失败分类。A6 的短子进程退出码与 PF 终态码分离也未新增专门断言。

## 需要决定

- needs: lead
- blocking: false
- question: 本批提交后是否立即指派独立 auditor 对 A1-A6 做第二轮只读审计？
- options: 立即派发审计；先由负责人抽样复核；保持现状并留待后续批次。
- recommendation: 提交后由主会话指派独立只读 auditor，使用固定基线 223bb78 和本回执。
- consequence: 不影响本批实现提交；影响审计结论、正式接收和后续 gate 决定。

待你决定（1 项）

## 经验系统交付检查

- L-001：adopted。brief、预览和 run 共用任务包解析结果，避免估时/交付契约漂移。
- L-002：adopted。receipt、commit 和 escalation 判定收敛到共享纯函数，并由正反用例锁定。
- LESSON-GEN-013：adopted。以缺回执和提交/校验失败用例证明门禁先红后绿，不缓存或夸大退出码。
- OP-003：not adopted（reason: 本批不涉及 git hook 或 linked-worktree 变更）。
- OP-002：not adopted（reason: check-return 已是既有结构化 JSON 接口，没有新增现有 passthrough 警告契约）。
- OP-006：not adopted（reason: 本批不得调用 provider 或接触生产数据，只验证本地假执行器与终态分类，因此未形成可验证适用证据）。
- New experience: 无新增经验/知识/规则；不新增 generic proposal 或任何其他新经验条目。

## 本次发现

无新增

## 自决记录

- decision / reason / impact: 未运行正式 gate 或 push / 任务明确禁止 / 保留未批准副作用。
- decision / reason / impact: 未修改任务包、.flow.json、models.json、docs/kit 或生产配置 / forbidden/非目标路径 / 实现边界保持不变。
- decision / reason / impact: 将任务书生成产物从工作树移除 / task book 为任务前编排产物且不在 allowed_paths / 不污染本批实际交付差异。

## 需要人工复核

- 待审计 A1-A6；本回执不声明独立审计通过。
- 提交后的实际提交 SHA 与提交路径需由主会话核对和送审。
