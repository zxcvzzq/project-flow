---
title: 交付记录 · PUSH-01
doc_type: task
status: READY_FOR_REVIEW
owner: builder（PUSH-01 子会话）
last_verified: 2026-10-28
verified_against: 2ee32ad + 未提交工作区
risk: L2
---

# 交付记录：PUSH-01 默认推送护栏（guard + flow push）

## 一句话结果

新增 `flow guard install/status`（内置 POSIX sh pre-push、0755、幂等、`--force` 先备份、worktree 装到 git 实际读取的 common hooks）与 `flow push`（干净工作区 + gate 对当前 HEAD/工作区有效 + `--review` as_of 匹配或 `--now --reason` 留痕；写 TTL 300s 的 0600 令牌后调用 git push，成败都清令牌并追加 `command=push` 运行台账；`--dry-run` 只校验）；定位为默认护栏而非硬保证，未实现 phase/autonomy/doc check。

## 变更文件

- `src/cli.ts`
- `src/commands/guard.ts`
- `src/commands/push.ts`
- `src/core/hook.ts`
- `src/core/push.ts`
- `tests/guard.test.ts`
- `tests/push.test.ts`
- `tests/cli.test.ts`
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `AGENTS.md`
- `skills/project-flow/SKILL.md`
- `CHANGELOG.md`
- `docs/engineering/experience/GEN-PUSH-01.md`
- `docs/engineering/tasks/PUSH-01.task.json`（主会话提供，builder 未改内容）
- `docs/engineering/tasks/任务书-PUSH-01.md`（主会话提供，builder 未改内容）

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| G1 | 通过 | `src/commands/guard.ts` install/status；hook 写到 `git rev-parse --path-format=absolute --git-path hooks`（普通仓库即 `<absolute-git-dir>/hooks/pre-push`；worktree 为 common hooks），0755、内容幂等、不同 hook 无 `--force` → 1、`--force` 先写 `pre-push.bak`、非 git → 2；status 报 installed/outdated/missing/not-git（JSON schemaVersion=1）。`tests/guard.test.ts` G1a—G1d、G2e |
| G2 | 通过 | `src/core/hook.ts` 的 `PRE_PUSH_HOOK_SH` 为 `#!/bin/sh`，无 Node/无 bash 专属语法；读 `<git-dir>/flow-push-token`，HEAD 一致且 `now < epoch` 放行；缺失/不可读/格式非法/HEAD 不匹配/过期 → exit 1 并打印“默认护栏…`--no-verify` 显式绕过”。`tests/guard.test.ts` G2a—G2e；临时仓库直接 `git push` 被拦 |
| P1 | 通过 | `src/commands/push.ts` 顺序：非 git/读不到 HEAD/状态 → 2；工作区脏 → 1；gate 缺失/不可读/不可解析/`ok!==true`/`applicability!=='current'` → 1；`--review`+`--now` → 2；两者都无 → 1；`--now` 空理由 → 2。测试 P1a—P1e 含“脏/坏 gate 先于参数冲突”的顺序证明 |
| P2 | 通过 | `src/core/push.ts` 解析 `- as_of：`（中英文冒号）；完整 SHA、前缀匹配，`unknown`/非法/不匹配 → 1；文件不存在/不可读/非普通文件 → 2。复核包建议 `.scratch/`（gitignored）并在 DESIGN/RUNBOOK/AGENTS/SKILL 写明“提交复核包会让 as_of 立即过期”。测试 P2a—P2b |
| P3 | 通过 | 写 `<git-dir>/flow-push-token`（0600，`<HEAD> <epoch>`，TTL 300s）、`git push` + `--` 原样透传、git 退出码原样返回、finally 删令牌；`--dry-run` 不写令牌/不推送/不记台账。本地 bare 仓库集成测试 P3a—P3d 验证 ref 更新、失败路径、`--tags` 透传 |
| P4 | 通过 | 每次真实 push 追加 `command=push`（runId/ts/argv/head/worktreeHash/ok/durationMs，不写输出正文），`--now --reason` 理由进 argv；`flow log --command=push` 可读。`--dry-run` 不记（测试 P3a/P4）。台账写失败只 stderr 警告，不改 git 退出码 |
| P5 | 通过 | README 命令表/状态、DESIGN §5.12—§5.14/§6.9/§16、RUNBOOK §6.8、AGENTS「推送护栏」、SKILL 0.8.0、CHANGELOG 未发布已同步；明确“默认护栏不是硬保证”，未声称 phase/阶段已实现 |
| P6 | 通过 | 覆盖 install/status/幂等/force 备份/非 git；hook 放行与四类拒绝；push 全部拒绝路径、dry-run、成功推送 + 令牌清理、参数透传、台账含 reason。`npm run check` exit 0（490 条） |
| P7 | 通过 | 未新增运行时依赖（`package.json` 未改）；未改 `docs/kit`、`.flow.json`；未安装真实 hook、未向真实远端 push；测试只用临时目录与本地 bare 仓库、不依赖网络 |

## 验证证据

先红（实现前，仅新增测试与任务文件）：`node --test tests/guard.test.ts tests/push.test.ts` → **exit 1**：guard 因 `src/core/hook.ts` 不存在报 `ERR_MODULE_NOT_FOUND`；push 因 `guard` 未接线、`flow push` 是未知命令，`installGuard` 处 `2 !== 0`。
后绿：
- `node --test tests/guard.test.ts tests/push.test.ts` → **exit 0**，24 条通过（guard 10、push 14）。
- `npm run check` → **exit 0**，typecheck 通过，`tests 490 / pass 490 / fail 0`（原 465 条 + guard 10 + push 14 + help 1）。
- `npm run docs:check` → **exit 0**，“文档校验通过（启动包 v4.6，工具 0.1.0）”。
行为证据（测试内真子进程）：
- `tests/guard.test.ts` G2d/G2e：临时仓库与 linked worktree 里直接 `git push` 均被 hook 拦（stderr 含“默认护栏”），`flow push --now --reason=… -- origin main` 后 bare 远端 ref 更新、令牌文件消失；G2e 同时验证 worktree 令牌在各自 git-dir。
- `tests/push.test.ts` P3b/P3c/P3f：成功推送台账 `ok=true`、`head/worktreeHash` 对应当前；无远端时 git 失败退出码原样返回、令牌仍清理、台账 `ok=false`。P3a：dry-run 后远端 ref 不变、无令牌、`runs.jsonl` 不存在。
- `tests/push.test.ts` P1b/P1c/P1e：脏工作区、坏/旧/未通过 gate 都在参数冲突之前拒绝（证明顺序）。
- `tests/cli.test.ts` C12：help 列出 guard/push、`--now --reason`、默认护栏不是硬保证、`--no-verify`，且不出现 `phases.json`/阶段关闭字样。

## 未验证

- 未在 Windows/Linux 实机跑 hook 与 push（本机 macOS + Node 24；hook 依赖 `/bin/sh`、`sed`、`date`、`tr` 的 POSIX 行为，Linux dash 未实测）。
- 未验证 `core.hooksPath` 指向其它目录的场景（文档标为绕过方式；`guard install` 不处理）。
- 未做并发压力：两个 `flow push` 同时运行、或令牌有效期内手推的竞态；未测超大仓库 `git status` 性能。
- 未连真实远端：远端鉴权、GitHub 分支保护、网络失败重试均未验证。
- 未跑 `gate`（任务边界禁止）；gate 报告只用测试夹具。未 commit/push，留给 reviewer。
- `--review` 的“提交复核包导致 as_of 过期”只在文档说明，未用真实提交演练（测试用不匹配 HEAD 的 as_of 覆盖拒绝路径）。
- `--dir` 指向仓库子目录时，porcelain 路径与排除项的相对根不一致（与 gate 同一已知限制）；只在仓库根验证。

## 自决记录

- **hook 安装路径**：任务字面为 `<git-dir>/hooks/pre-push`。实测（git 2.34）linked worktree 的 `git rev-parse --absolute-git-dir` 指向 `.git/worktrees/<name>`，但 git 只执行 common hooks；若照字面安装，worktree 里直接 push 不会被拦。实现改为 `git rev-parse --path-format=absolute --git-path hooks`（旧 git 回退 `<absolute-git-dir>/hooks` + `--git-path hooks`）：普通仓库路径与字面完全一致，worktree 才装到 git 真正读取的位置；令牌仍放 `<absolute-git-dir>/flow-push-token`，按 worktree 隔离。
- **脏工作区口径**：排除 `gate-latest.json` 与 `runs.jsonl`（与 gate 的 `worktreeSnapshot` 同一口径）。否则 gate 自己的产物会把工作区判脏，导致“跑完 gate 反而永远不能 push”；其余改动一律拒绝。
- **gate `ok=false` 也拒绝**：判据只写“state 不是 current”，但“有效”按“通过且适用当前代码”理解；失败 gate 即使 state=current 也不放行。
- **额外校验**：`--reason` 没有 `--now` 时退出 2（避免理由被静默忽略）；顺序放在“两者都无”之后，不改任务书列出的顺序。
- **JSON 错误码**：push 的拒绝统一用错误信封 `code=input`（退出 1/2 由 `exitCode` 表达）；guard install 的“已有不同 hook”用 `code=conflict`（退出 1）。未新增错误码、未升 schemaVersion。
- **guard status 退出码**：missing/outdated 是报告事实，仍退出 0；只有用法/读取错误退出 2。
- **令牌清理**：写令牌失败时先 best-effort 删除再报 2；git 被信号终止也按失败记（退出码 1），并照常写台账、清令牌。
- **非交互**：调用 git 时设 `GIT_TERMINAL_PROMPT=0`，缺凭证直接失败而不是卡在提示符。
- **JSON 模式捕获 git 输出**：`--json` 时捕获 git 输出并只回 `stdoutTail/stderrTail`（尾部 4000 字符），避免污染 stdout 单对象契约；人类模式仍 `stdio: inherit`。
- **台账写失败**：仅 stderr 警告（JSON 放在 `runLog.warning`），不改变 git 退出码——推送已发生，不能把结果改成失败。

## 需要人工复核

- hook 安装路径的判据口径：严格按任务字面（worktree 下写 `<absolute-git-dir>/hooks`，但 git 不执行）还是按“git 实际读取的 hooks”（本实现，worktree 可用）？若必须字面一致，需主会话确认接受 worktree 失效或另开任务。
- `gate.ok=false` 但仍 `current` 时是否应拒绝：本实现拒绝；判据未明写。
- `--reason` 无 `--now` 的额外 exit 2 是否过度（判据未要求）。
- push 的 JSON 错误码沿用 `input`/`conflict`、未新增码是否接受；`flow push --json` 的成功对象字段是否要冻结进 DESIGN §17.3。
- 阶段/phase 与 autonomy 仍未实现；`docs/design/协作模型-v1-2026-10-28.md`（禁止路径）仍写着“没有 push guard”，本次未改，是否需要另开任务同步。

## 经验系统交付检查

- 检索结论：操作者库 2 条但本任务无命中；项目库无命中；通用库命中 LESSON-GEN-013。
- 采用：LESSON-GEN-013（守卫/门禁先证明会红，并排除假绿）——先写 guard/push 用例跑红（模块缺失、命令未接线），实现后转绿；并专门用“临时仓库直接 `git push` 被拦”与“worktree 直推被拦”证明 hook 真的生效，而不是只断言 install 成功。
- 未采用：无（候选仅 1 条，已采用）。
- 新增：`## 本次发现` 1 条；通用经验提案 `docs/engineering/experience/GEN-PUSH-01.md`（已脱敏，来源 `SRC-006`；只提案，未改 `docs/kit`）。

## 本次发现

- 触发信号：给 git 仓库安装 pre-push 等 hook，普通仓库测试通过，但 linked worktree 里直接 `git push` 没有被拦。
- 一句话结论：git 在 linked worktree 里执行的是 common hooks（`git rev-parse --git-path hooks`），不是该 worktree 的 git-dir；安装路径必须用 git 实际读取的 hooks 路径，而令牌/授权文件才按 worktree 的 git-dir 分开放。
- 证据：`tests/guard.test.ts` G2e——先按 `<absolute-git-dir>/hooks` 安装时 worktree 直推成功（未被拦），改到 `--git-path hooks` 后同一用例被拦、`flow push` 放行；G2d 在普通仓库验证直推被拦；P3b/P3c 在本地 bare 仓库验证令牌成功后删除、失败后同样删除。
- 适用范围：任何在 git hooks 上做本地护栏/自动化的工具，且需要支持 linked worktree 或多工作树并行。
- 失效条件：git 改变 hook 查找规则（例如默认支持 per-worktree hooks），或工具明确不支持 worktree；若要求防并发/多用户伪造，令牌方案不足，应改用远端保护或系统凭据。
- 复核日期：2026-11-28。
