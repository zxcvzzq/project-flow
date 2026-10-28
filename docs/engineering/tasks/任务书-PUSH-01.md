---
title: 任务单 · PUSH-01
doc_type: task
status: READY
owner: 待分配
reviewer: 主会话
verified_against: 待填
risk: L2
---

# 任务单 · PUSH-01 默认推送护栏：guard + flow push

## 基本信息

- 角色：builder
- 审查人：主会话
- 审查等级：L2
- 仓库：待填
- HEAD：待填
- 只读：否
- 允许路径：src/cli.ts、src/commands/push.ts、src/commands/guard.ts、src/core/hook.ts、src/core/push.ts、tests/push.test.ts、tests/guard.test.ts、tests/cli.test.ts、README.md、docs/DESIGN.md、docs/RUNBOOK.md、AGENTS.md、skills/project-flow/SKILL.md、CHANGELOG.md、docs/engineering/experience/**、docs/engineering/tasks/PUSH-01.task.json、docs/engineering/tasks/任务书-PUSH-01.md、docs/engineering/tasks/交付-PUSH-01.md
- 禁止路径：docs/kit/**、package.json、.flow.json、.git/hooks/**、src/commands/gate.ts、src/commands/auto.ts、src/commands/lesson.ts、docs/engineering/plan/**、docs/design/**、docs/engineering/audit/**、docs/engineering/evidence/**
- 风险：L2

### 必读片段

- docs/design/协作模型-v1-2026-10-28.md（v0.3 决策更新）
- src/core/handoff.ts
- src/core/gate.ts
- src/commands/gate.ts
- src/commands/handoff.ts
- docs/RUNBOOK.md

## 目标与非目标

### 目标

新增 flow guard install/status 与 .git/hooks/pre-push 守卫，以及 flow push：默认要求干净工作区、gate 对当前 HEAD 有效、可选复核包的 as_of 匹配 HEAD（否则必须 --now --reason 留痕）；写短期令牌后调用 git push，失败/成功都清理令牌并把本次推送写入 runs.jsonl。定位是“默认安全护栏”，不宣称不可绕过；不实现 phase、autonomy、MCP 新工具。

### 非目标

- 不实现 phase/phases.json/阶段关闭/ready 集合
- 不实现 autonomy、检查策略引擎、doc check
- 不新增 MCP 工具
- 不配置远端保护、不改远端仓库
- 不在本仓库真实安装 hook、不向任何真实远端 push（测试只用临时本地 bare 仓库）
- 不把 hook 宣传成硬保证：--no-verify、其他工作树、未安装 hook 都能绕开

## 工作项

### G1. flow guard install [--force]：在临时 git 仓库把内置 pre-push hook 写到 git 实际读取的 hooks 目录（`git rev-parse --path-format=absolute --git-path hooks`；普通仓库等于 `<git-dir>/hooks`，linked worktree 用 common hooks），0755；重复安装幂等；已有不同 hook 且无 --force → exit 1 并提示；--force 先把旧 hook 备份为 pre-push.bak 再覆盖；非 git 目录 exit 2。flow guard status [--json] 报告 installed|outdated|missing|not-git，JSON schemaVersion=1。

- 证据：待填

### G2. hook 是 POSIX sh（不依赖 Node）：读取 `<git-dir>/flow-push-token`（格式 `<HEAD> <epoch>`），HEAD 匹配且未过期 → 放行；缺失/过期/HEAD 不匹配/格式非法 → exit 1 并打印“默认护栏，可被 --no-verify 绕过”的说明。测试直接跑 hook，并在临时仓库用 git push 验证会红。

- 证据：待填

### P1. flow push 校验顺序与退出码：非 git → 2；工作区不干净（git status --porcelain 有改动）→ 1；gate 报告缺失/无法解析/ok 不是 true/state 不是 current（对当前 HEAD 与工作区哈希）→ 1 并提示重跑 gate；--review 与 --now 同时出现 → 2；两者都未给 → 1；--now 的 --reason 为空 → 2；--reason 未配 --now → 2。

- 证据：待填

### P2. --review=<文件>：文件不存在/不可读 → 2；内容里没有 `- as_of：` 行或 as_of 不是当前 HEAD（完整或前缀）→ 1。复核包建议写在 .scratch/ 等不进 git 的路径，避免“提交复核包后 as_of 立即过期”；文档写清这一点。

- 证据：待填

### P3. 执行与令牌：真实推送前写 `<git-dir>/flow-push-token`（0600，`<HEAD> <epoch>`，默认 TTL 300s），调用 `git push` 并把 `--` 之后的参数原样透传；git 退出码原样返回；无论成功失败 finally 删除令牌；--dry-run 只做校验并打印将执行的 git 命令、不写令牌、不 push。临时本地 bare 仓库的集成测试验证 ref 更新与令牌清理。

- 证据：待填

### P4. runs.jsonl：每次 flow push（含 --dry-run? 定义清楚：只记真实推送）追加一条 command=push 的运行记录，含 runId/ts/argv/head/worktreeHash/ok/duration；--now --reason 的理由进入 argv 并可被 flow log --command=push 读到；不写命令输出正文。

- 证据：待填

### P5. 文档同步：README 命令表、DESIGN §5/§6（命令契约与 JSON）、RUNBOOK（安装/日常/例外/绕开说明）、AGENTS 与 skill（推送纪律与 --now 留痕）、CHANGELOG 未发布；明确“默认护栏不是硬保证”，不声称 phase/阶段已实现。

- 证据：待填

### P6. 测试覆盖：guard install/status/幂等/force 备份/非 git；hook 放行与四类拒绝；push 的非 git/脏工作区/坏 gate/缺 review/as_of 不匹配/now 无理由/两者同给；dry-run 不写令牌不 push；本地 bare 仓库真实推送成功且令牌被清理；参数透传；运行台账含 reason。npm run check 全绿。

- 证据：待填

### P7. 不新增运行时依赖、不改 docs/kit、不动真实 .git/hooks、不向真实远端 push；新增测试不得依赖网络。

- 证据：待填

## 验收判据

| ID | 可观察结果 | 证据 |
|---|---|---|
| G1 | flow guard install [--force]：在临时 git 仓库把内置 pre-push hook 写到 git 实际读取的 hooks 目录（`git rev-parse --path-format=absolute --git-path hooks`；普通仓库等于 `<git-dir>/hooks`，linked worktree 用 common hooks），0755；重复安装幂等；已有不同 hook 且无 --force → exit 1 并提示；--force 先把旧 hook 备份为 pre-push.bak 再覆盖；非 git 目录 exit 2。flow guard status [--json] 报告 installed\|outdated\|missing\|not-git，JSON schemaVersion=1。 | 待填 |
| G2 | hook 是 POSIX sh（不依赖 Node）：读取 `<git-dir>/flow-push-token`（格式 `<HEAD> <epoch>`），HEAD 匹配且未过期 → 放行；缺失/过期/HEAD 不匹配/格式非法 → exit 1 并打印“默认护栏，可被 --no-verify 绕过”的说明。测试直接跑 hook，并在临时仓库用 git push 验证会红。 | 待填 |
| P1 | flow push 校验顺序与退出码：非 git → 2；工作区不干净（git status --porcelain 有改动）→ 1；gate 报告缺失/无法解析/ok 不是 true/state 不是 current（对当前 HEAD 与工作区哈希）→ 1 并提示重跑 gate；--review 与 --now 同时出现 → 2；两者都未给 → 1；--now 的 --reason 为空 → 2；--reason 未配 --now → 2。 | 待填 |
| P2 | --review=<文件>：文件不存在/不可读 → 2；内容里没有 `- as_of：` 行或 as_of 不是当前 HEAD（完整或前缀）→ 1。复核包建议写在 .scratch/ 等不进 git 的路径，避免“提交复核包后 as_of 立即过期”；文档写清这一点。 | 待填 |
| P3 | 执行与令牌：真实推送前写 `<git-dir>/flow-push-token`（0600，`<HEAD> <epoch>`，默认 TTL 300s），调用 `git push` 并把 `--` 之后的参数原样透传；git 退出码原样返回；无论成功失败 finally 删除令牌；--dry-run 只做校验并打印将执行的 git 命令、不写令牌、不 push。临时本地 bare 仓库的集成测试验证 ref 更新与令牌清理。 | 待填 |
| P4 | runs.jsonl：每次 flow push（含 --dry-run? 定义清楚：只记真实推送）追加一条 command=push 的运行记录，含 runId/ts/argv/head/worktreeHash/ok/duration；--now --reason 的理由进入 argv 并可被 flow log --command=push 读到；不写命令输出正文。 | 待填 |
| P5 | 文档同步：README 命令表、DESIGN §5/§6（命令契约与 JSON）、RUNBOOK（安装/日常/例外/绕开说明）、AGENTS 与 skill（推送纪律与 --now 留痕）、CHANGELOG 未发布；明确“默认护栏不是硬保证”，不声称 phase/阶段已实现。 | 待填 |
| P6 | 测试覆盖：guard install/status/幂等/force 备份/非 git；hook 放行与四类拒绝；push 的非 git/脏工作区/坏 gate/缺 review/as_of 不匹配/now 无理由/两者同给；dry-run 不写令牌不 push；本地 bare 仓库真实推送成功且令牌被清理；参数透传；运行台账含 reason。npm run check 全绿。 | 待填 |
| P7 | 不新增运行时依赖、不改 docs/kit、不动真实 .git/hooks、不向真实远端 push；新增测试不得依赖网络。 | 待填 |

## 施工自检

开工前逐条作答，不得留空：

- 权限与范围：待填
- 事务与副作用：待填
- 幂等与并发：待填
- 拒绝路径：待填
- 红线自检：待填

## 经验

### 检索记录

操作者库 2 条但本任务无命中；项目库无命中；通用库命中 LESSON-GEN-013。

### LESSON-GEN-013（命中：kit/06-通用经验；标签 门禁/守卫）

- 规则：守卫/门禁先要能证明会红，并排除缓存/判据写法造成的假绿
- 为什么：pre-push hook 必须先用临时仓库证明直接 git push 会被拦，而不是只测 install 成功
- 证据：docs/kit/06-通用经验/LESSON-GEN-013-门禁自身可信度.md

## 角色卡（/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/builder.md）

---
title: 角色卡 · 施工员
doc_type: role_card
status: ACTIVE
owner: 启动包维护者
last_verified: 2026-10-25
verified_against: 6840c51
risk: L2
---

# 施工员（builder）

## 适用任务
- 按任务包实现改动，交付可复核的回执与证据。
- 需要在一个明确的允许路径范围内工作。

## 必读片段
- 任务包 `required_reading`；至少包含项目架构/契约与相关红线页。
- `../00-核心规范/任务状态与完成定义.md`：什么时候算完成。
- `../01-模板/交付记录.md`：回执格式。
- `../00-核心规范/回执与证据规范.md`：CR-01—CR-12 与证据 JSON。

## 允许 / 禁止
- 允许：任务包 `allowed_paths` 内的改动、运行项目测试/构建命令。
- 禁止：越过 `forbidden_paths`、改生产环境、改任务包/回执骗过检查。

## 判据
- 每条判据有可观察结果与证据；先红后绿。
- 未验证项如实写；状态不得把未验证写成 DONE。
- 改动路径 ⊆ 允许路径；有实际 diff 时用 `--base` 对照声明。

## 输出 schema
- 交付记录：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 本次发现 / 建议 / 经验系统交付检查。

## 红线
- R1—R6 任一命中：停工并上报；不把“没发现”写成“已排除”。

## 证据要求
- 命令 + 退出码 + 关键输出；失败尝试也留记录。
- 回执 `verified_against` 指向实际代码版本。

## 红线自检

逐条确认未触碰；命中任一条即停止并上报：

- [ ] 待填

## 输出 schema

- 表格列：判据 | 结论 | 证据
- 固定节：一句话结果、变更文件、逐条判据、验证证据、未验证、自决记录、需要人工复核、经验系统交付检查、本次发现
- 字数上限：1800

## 验证计划

- 静态检查：按仓库既有命令执行（待填）
- 单元/集成：逐条判据给出命令与退出码（待填）
- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）
- 未验证：列出未覆盖的环境与场景（待填）

## 交付方式

- 交付记录：docs/engineering/tasks/交付-PUSH-01.md
- 交审查人复核；不要 git add / commit / push
- 报回：改动文件、命令与退出码、未验证项、偏离
