---
title: 交付-PF-ROUTING-02A-FIX1
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-03
verified_against: 5cf7d7d6e024484dac3eb5da8fe69d103d0d9a92
---

# PF-ROUTING-02A-FIX1 交付回执

一句话结果：在保留 9394cb9/dd79429 与未提交尾改的基础上，补全交付契约行 5（失败尝试按已封存产物记实 delivered、ok 恒假）与逐 attempt 判定，修复 verifyDeliveryCommit 对非 ASCII 回执名的 git 八进制转义误判，端到端补齐 requireCommit/crash 状态矩阵与文档同步；全量检查绿并以 --base=ec2b21a 通过 check-return（errors=0）。

## 判据复核

| criterion | result | evidence |
|---|---|---|
| F1 | DONE | `git log --oneline 223bb78..ec2b21a` 核对两轮提交与 3 个 setup 提交；未 amend/reset（9394cb9、dd79429 均为 HEAD 祖先）；FIX1 工作范围（ec2b21a 起含尾改）8 个路径全部在 allowed_paths 内（脚本核对，越界为 none）；合并后 `npm run check` exit 0（642/642）。 |
| F2 | DONE | delivered=本 attempt 产出有效回执（+要求的提交）；ok=delivered 且配置的 commit/check-return 校验全过。缺失/无效回执→false/false（empty/stale/wrong-task/symlink 用例）；缺失/无效提交→false/false（run 级 requireCommit 用例：committed 正例 ok=true；未提交 missing_commit；提交后改文件 invalid_commit；额外路径 invalid_commit）；check-return 内容错→true/false（verification_failed），校验器不可用→true/false 且报告 exitCode 2（infrastructure_failed）；quota 投影行保持真实进程 exitCode 与 failure=other/配额分类。v1 台账 delivered/ok/deliveryFailure 逐行写入（正负用例均断言）。 |
| F3 | DONE | 尾改覆盖 empty/stale/wrong-task/symlink 分类、stdout 与 file 双通道、check-return warning-only（errors=0 且 warnings>0 仍 ok）vs 内容错误 vs 基础设施失败、nonzero+部分产物（保留 exit 7 与 CLI 状态分离）、dry-run 哨兵证明未启动进程且两本台账均未写、旧包/旧回执/旧台账行兼容。本 FIX1 新增缺口：requireCommit 端到端（见 F2）与行 5 完整回执封存（delivered=true/ok=false）用例；未能构造的分支列入「未验证」。 |
| F4 | DONE | `npm run typecheck`/`npm run check` exit 0（642/642）；`npm run docs:check` exit 0；交付提交 5cf7d7d 含源码/测试/文档且后代自 setup 链（ac8d772→ec2b21a）；本回执随后以独立提交入库（blob 属下一提交，见自决记录）；`node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02A-FIX1.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md --base ec2b21a` exit 0、errors=0、warnings=1（唯一 finding 为 CR-12 回执自身被实际变更集排除，同 02A，未改任务包掩盖）。红→绿对见「验证证据」。未 push。 |
| F5 | DONE | 本回执：六字段齐全，F1–F5 逐条判定，变更文件全部在 allowed_paths（越界判定见 F1 脚本），未验证如实列出，## 需要决定 六字段，## 经验系统交付检查 存在；verified_against=5cf7d7d…（最终代码交付提交全文 SHA；回执自身不可能包含本提交哈希，见自决记录）。 |

## 验证证据

- 合并初红：在尾改基线上仅新增 4 个测试后 `node --test tests/run.test.ts --test-name-pattern="requireCommit end-to-end|nonzero exit with a sealed|requireCommit and an uncommitted|does not leak delivered"`：exit 1，3 例失败（sealed/leak/requireCommit），首败暴露 `Commit contains extra path outside allowed_paths: "…\344\272\244…"（git 八进制转义非 ASCII 回执名）。
- 先红（可复现，delivery.ts）：`git stash push -- src/core/delivery.ts` 后 `node --test tests/delivery.test.ts --test-name-pattern="non-ASCII"`：exit 1（1 失败）；`git stash pop` 后同命令：exit 0。
- 先红（可复现，run.ts）：`git stash push -- src/commands/run.ts` 后 `node --test tests/run.test.ts --test-name-pattern="nonzero exit with a sealed|does not leak delivered|requireCommit end-to-end"`：exit 1（6 失败，含尾改自身的 4 例，证实行 5 与逐 attempt 重置不可缺）；`git stash pop` 恢复。
- 后绿：`npm run check`：exit 0（tsc + 642/642，含上述全部用例）；`npm run docs:check`：exit 0（启动包 v4.6）。
- 范围核对：`{ git diff --name-only -z ec2b21a; git status --porcelain -uall; }` 与任务包 allowed_paths 逐项匹配：越界 none（02A 回执与 FIX1 任务包不在本批 diff 内，未触碰）。
- check-return 自检：`node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02A-FIX1.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md --base ec2b21a`：exit 0，errors=0，warnings=1（CR-12「declared … not actually changed: 本回执」，`readActualChangedPaths` 设计上排除回执；与 02A 相同，不视为通过承诺）。

## 变更文件

- `src/commands/run.ts`
- `src/core/delivery.ts`
- `tests/run.test.ts`
- `tests/delivery.test.ts`
- `README.md`
- `docs/DESIGN.md`
- `skills/project-flow-builder/SKILL.md`
- `skills/project-flow/SKILL.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md`

## 未验证

- 真实模型/provider、生产数据与真实外部调度未调用；仅本地假执行器脚本与临时 git 仓库。
- Windows/Linux 与其他 Node 版本未在本批实机验证，仅当前 macOS。
- 行 5 的「被撤销」分支（超时/SIGKILL，spawn 无 status）未单独构造端到端用例；已证的是非零退出码路径。
- non-descendant 提交场景未在 run 级重跑（临时仓库难以自然构造无关 base；核心函数在 `tests/delivery.test.ts` 有单元覆盖）。
- 独立 auditor 二轮审计、正式 gate、远程 push 未执行；不属于构建边界。
- 旧台账兼容仅覆盖不含 delivered/ok 的 v1 行读取与 `flow runs` 输出形状；更早的字段矩阵未逐一穷举。

## 需要决定

- needs: lead
- blocking: false
- question: 本批交付提交后是否立即指派独立 auditor 对 FIX1 的行 5/requireCommit/-z 修复做只读二轮审计？
- options: 立即派发审计；负责人抽样复核；留待下一批次合并审计。
- recommendation: 以固定基线 ec2b21a、交付提交 5cf7d7d 和本回执派发只读审计，重点复核行 5 记实范围与逐 attempt 重置。
- consequence: 不影响本批实现提交；影响正式接收、审计结论与后续 gate/push 决定。

待你决定（1 项）

## 经验系统交付检查

- L-001：adopted。dry-run 一致性用例断言 brief 与 preview 渲染同一任务包解析（预算/身份/base）；无漂移。
- L-002：adopted。delivered/ok 判定收敛到 validateAttemptReceipt/verifyDeliveryCommit 共享纯函数；行 5 复用同一函数而非另写分支。
- LESSON-GEN-013：adopted。两组可复现 stash 红→绿对先证守卫失效，再证修复生效。
- New：1 条新经验写入「本次发现」（git 路径列表 -z 解析），是否入 operator/project 台账及是否 promotable 由主会话 `lesson add`/`lesson promote` 裁决；未新建 GEN 文件。

## 本次发现

- 触发信号: requireCommit 端到端用例把非 ASCII 回执路径误报为 extra path outside allowed_paths，真实 交付-*.md 永远无法通过
- 一句话结论: 解析 git 路径列表命令（--name-only 等）输出做集合比较/通配匹配时必须用 -z 以 NUL 分隔；默认 core.quotePath 会把非 ASCII 路径八进制转义导致匹配失败
- 证据: 5cf7d7d 将 verifyDeliveryCommit 的 diff 改为 -z 分隔；tests/delivery.test.ts 非 ASCII 回归用例与 run 级 requireCommit 用例先红后绿（npm run check 642/642，exit 0）
- 适用范围: 一切把 git 输出路径与 globs/allowlist 做集合比较的代码（check-return CR-12、guard、CI 脚本等）
- 失效条件: 所有调用点均显式 -z 或 -c core.quotePath=false，或 git 默认行为改变后失效
- 复核日期: 2027-03-03

## 自决记录

- decision / reason / impact: verified_against 取代码交付提交 5cf7d7d、本回执单独成提交 / 提交不可能内嵌自身 SHA，且 5cf7d7d 树即全部验证所对照的版本 / check-return 与审计仍以最终 HEAD 链为准。
- decision / reason / impact: check-return 采用 --base=ec2b21a 而非 ac8d772 / setup 链（ac8d772→e644a3b→ec2b21a）为主会话派发前提交的编排产物，取更早点会把任务包改写计入本批实际变更（CR-12 误报）/ 基线与真实交付范围一致。
- decision / reason / impact: 行 5 只封存文件通道既有产物，stdout 失败仍不落盘 / DESIGN 既有承诺“A failed attempt writes no receipt” / stdout 行为与既有用例不变。
- decision / reason / impact: delivered/runOk/deliveryFailure 逐 attempt 重置 / 台账按 attempt 记实，崩溃封存不得泄漏到后备候选行 / 成功即 break 的既有流程不变。
- decision / reason / impact: 未运行 gate/push、未改任务包与 02A 产物/models.json/.flow.json / 任务边界 / 人工决策点保留。

## 需要人工复核

- 主会话（或独立 auditor）复核行 5 记实范围（含 exit 0 但被分类为失败时的封存语义）、逐 attempt 重置与 -z 修复。
- 「本次发现」六字段是否 `lesson add` 入 operator/project 台账、可否 promote，由主会话决定。
- 批次接收后是否安排 `flow push`（需先 gate 与 review pack）——本批未 push。
- check-return stderr 提示 FIX1 任务包自身仍有 legacy 嵌套字段（access.read_only / review.reviewer / review.level）迁移告警；任务包是 forbidden 路径，本会话未改，请主会话下次改写时收敛为 flat 字段。
