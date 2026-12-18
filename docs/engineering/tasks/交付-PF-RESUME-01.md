---
title: 交付记录 · PF-RESUME-01 离线预检
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: c2-isolated-builder
last_verified: 2026-12-18
verified_against: 845bcc57a7289c46ccde088b56bc9d866b6459ab
---

# PF-RESUME-01 离线预检部分交付

## 一句话结果
完成纯元数据绑定预检，不实现或触发现实会话续跑；本包尚不能整体验收。

## 变更文件
<!-- scope -->
- `src/core/role-session.ts`
- `tests/role-session.test.ts`
- `docs/engineering/evidence/PF-RESUME-01/manifest.json`
- `docs/engineering/evidence/PF-RESUME-01/negative.md`
- `docs/engineering/evidence/PF-RESUME-01/positive.md`
- `docs/engineering/evidence/PF-RESUME-01/raw/acting-path-control.exit`
- `docs/engineering/evidence/PF-RESUME-01/raw/acting-path-control.stdout`
- `docs/engineering/evidence/PF-RESUME-01/raw/base-red.exit`
- `docs/engineering/evidence/PF-RESUME-01/raw/base-red.stdout`
- `docs/engineering/evidence/PF-RESUME-01/raw/candidate-tests.exit`
- `docs/engineering/evidence/PF-RESUME-01/raw/candidate-tests.stdout`
- `docs/engineering/evidence/PF-RESUME-01/raw/focused.exit`
- `docs/engineering/evidence/PF-RESUME-01/raw/focused.stdout`
- `docs/engineering/evidence/PF-RESUME-01/raw/frozen-parent.oid`
- `docs/engineering/evidence/PF-RESUME-01/raw/regression-control-scope.exit`
- `docs/engineering/evidence/PF-RESUME-01/raw/regression-control-scope.stdout`
- `docs/engineering/evidence/PF-RESUME-01/raw/regression-control.exit`
- `docs/engineering/evidence/PF-RESUME-01/raw/regression-control.stdout`
- `docs/engineering/evidence/PF-RESUME-01/raw/typecheck.exit`
- `docs/engineering/evidence/PF-RESUME-01/raw/typecheck.stdout`

## 逐条判据结论
- C1 未完成：没有已点名的真实低风险任务、原会话和安全中断点。本次只有同一快照的正例，不验证真实中断、续跑或交付次数。
- C2 离线部分完成：对输入哈希、任务、角色、cwd、会话、模型、执行器、任务包 blob 精确比较，并独立拒绝缺失、错绑、在用、失效或格式错误的观测；无自动搜索、恢复或重开行为。没有接入执行中的恢复路径。
- C3 本轮交付证据：冻结父提交见 manifest 和原件，交付绑定由 Git 实际提交核对。正式整包 C1 尚缺，不以机械检查替代。

## 验证证据
- 先红 / 后绿：`node --test tests/role-session.test.ts`，父版本无模块退出 1，候选 4/4、退出 0；见证据目录 raw/base-red 与 raw/focused 两组原件。
- 候选影响面：`node --test tests/role-session.test.ts tests/attempt-observation.test.ts tests/agent-runs.test.ts`，36/45、退出 1。既有运行账本用例在相同临时目录、同样未改动的回归入口及相关源码下另跑，见 raw/regression-control 和 raw/regression-control-scope，32/41、退出 1；比较两个输出确认失败的是同名 9 项，不把既有失败记成绿。
- `npm run typecheck` 实际退出 0；`git diff --exit-code HEAD -- src/cli.ts src/commands/run.ts src/core/models.ts tests/run-resume.test.ts` 在候选编辑完成、提交之前以冻结父提交比对，实际退出 0，无输出。
- 按冻结输入和父提交运行 `check-return`；原样输出与退出码放在交付工作区独立 scratch 避免自引用。回执和证据地址以交付提交的 Git 对象为准。

## 未验证
外部条件仍未满足：具名真实任务、真实角色验证、真实模型及会话状态、中断与安全检查点、原会话恢复、恢复次数、单一交付、并发租约及任何正式权限或放行。本轮无 provider 流量、真实进程续跑、会话历史探查或凭据读取；未跑完整测试套件。调用方提供快照的真实性和时效性不由纯函数保证。

## 自决记录
使用上游已供固定资料做局部离线准备，只比对显式字段；不做自动归一化修复、不改变原有执行器、CLI、权限和流程。

## 需要人工复核
仅请独立复核离线预检与确切交付边界；不得从结构化 `ready` 推断恢复授权或将其用于发起操作。

## 需要决定
无新增

## 经验系统交付检查
采用 LESSON-GEN-007 的先红后绿及分离边界检查；不把正例当作外部行为验证。

## 本次发现
无新增经验
