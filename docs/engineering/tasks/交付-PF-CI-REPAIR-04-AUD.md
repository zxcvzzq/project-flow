---
title: 交付记录 · PF-CI-REPAIR-04-AUD 独立只读复审
doc_type: delivery_receipt
status: AUDITED
owner: auditor-ci-repair-04
last_verified: 2026-12-25
verified_against: ec9d60d0ac3272de11c0246961aced25e6124bb0
---

# 交付记录 · PF-CI-REPAIR-04-AUD（独立只读复审）

## Review conclusion

ACCEPTED_WITH_LIMITATION

C1–C6 全部 met，无 P0/P1/P2 阻断；仅保留任务书明确要求的离线 limitation。

## 一句话结果

独立只读审计通过：最终 D=`ec9d60d0ac3272de11c0246961aced25e6124bb0`（tree `99c751bf3dd3ae574181ec6fd541457f4bef4cfb`）仅改 4 份允许测试与 66 个允许证据/回执路径，全部 70 路径在允许写集内，受保护路径 0 改动；4 次独立先红均为 exit 1、D 上 progress 连续 5 轮与 siblings 一次全绿，独立 `test:coverage` 与完整 `npm run check` 各 2879/2879 pass、全 exit 0（两次独立运行，覆盖率 91.90/76.90/96.33），typecheck/docs:check/tmpdir build 全 exit 0，双侧机械自检通过；真实 macOS CI 绿与在线 deps:check 留待 lead 推送后复核。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 五项绑定、血缘、clean 与受保护路径 | met | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C1-binding-and-boundary.md`：HEAD/tree/main/ancestor 精确吻合，初始 status 空，70 路径 all allowed，protected diff 0 |
| C2 四测试 diff、零弱化与先红后绿 | met | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C2-diff-and-red-green-audit.md`：4 条独立首红 exit1；D 上 5×progress 47/47 exit0、siblings 80/80 exit0；四函数逐字节一致，`.lock` 断言未改 |
| C3 阈值零下降与 OP-008 coverage | met | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C3-coverage-audit.md`：package/workflow 未改；2879/2879 pass、0 fail，all files 91.90/76.90/96.33，exit0；pre/post 0，16 mid/192 行见分类说明 |
| C4 typecheck、docs:check、tmpdir build | met | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C4-directed-and-build-check.md`：两定向 exit0；隔离 npm run build exit0，dist/build-info.json 合法；D 无 dist、跟踪 diff 空 |
| C5 OP-008 完整 npm run check | met | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C5-exclusive-full-check.md`：2879/2879 pass，0 fail/cancel/skip，real 464.13s，exit0；15 mid 样本 269/269 行均属本进程树，pre/post 0 |
| C6 写集、双侧机械自检与三选一 | met | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C6-scope-receipts-verdict.md`：70 路径全 allowed、diff --check exit0；builder 五项/本席三项自检 exit0，结论与 limitation 如表 |

## 变更文件

本审计只读，未修改 D 的跟踪内容；按任务书 read-only 硬检查只列本审计回执。本席辅助证据仅保存在审计工作树的审计证据目录，不在变更文件声明；主仓 main HEAD 仍为 S_AUD，未写入主仓。

- `docs/engineering/tasks/交付-PF-CI-REPAIR-04-AUD.md`

## 验证证据

- **绑定与范围**：D HEAD=`ec9d60d0ac3272de11c0246961aced25e6124bb0`、tree=`99c751bf3dd3ae574181ec6fd541457f4bef4cfb`，唯一父提交 S=`ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`；main 仍为 `ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e` 且不包含 D；初始 `git status --porcelain=v1 --untracked-files=all` 为空。`git merge-base --is-ancestor S D` exit0。受保护 diff 0 行；`logs/C1-scope-audit.json`：70 paths=A66/M4，outsideAllowed=0、forbiddenChanged=0、非普通模式/二进制/dist=0；`git diff --check S D` exit0。
- **真实先红（独立 tmpdir）**：从 `git archive S` 导出 `/tmp/pf-ci4-aud-red.rxUHFq`，仅追加 D 新增回归断言并保留旧夹具（progress 将新 helper 调用还原为原内联 `git init -q`，仅加 existsSync import）；注入前后 S/D 哈希见 `logs/C2-red-injection-provenance.txt`，临时目录已删。`node --test tests/progress.test.ts` → exit **1**，47 tests/46 pass/1 fail；delivery → exit **1**，29/28/1；exec-contract-cli → exit **1**，15/14/1；task-preflight → exit **1**，36/35/1。失败都落在新增配置断言；这是确定性配置回归首红，不冒充远端非确定性锁竞态复现。
- **转绿（干净 D）**：`for i in 1 2 3 4 5; do node --test tests/progress.test.ts; done` 5 轮均 exit0，各 47/47/0；`node --test tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts` exit0，80/80/0；logs/C2-green-*。builder 原件四条红/绿日志、5 repeat、退出标量均存在且数字与回执一致。
- **零弱化**：`snapshotTree` progress 650B/d6b6aa07…；delivery 784B/417c6456…；`snapshotDir` exec 656B/92500e7c…；task 872B/e411dc1a…，S/D 函数体逐字节相同（仅行号顺移）；delivery 的 `!path.endsWith('.lock')` S:911/D:917 原文相同。diff 未添加过滤/排除，详见 `logs/C2-zero-weakening.txt` 与 `logs/C2-four-tests.diff`。
- **c3 coverage**：package.json/package-lock.json/.github/workflows/ci.yml 无 diff；阈值保持 88/68/94、零生产依赖。OP-008 独占 `/usr/bin/time -p npm run test:coverage` → exit **0**，2879 tests/2879 pass/0 fail/0 cancel/0 skip，all files **91.90 / 76.90 / 96.33**，real 497.11s；pre/post 0 行，16 个 mid 样本、192 行（`logs/C3-coverage-*`）；189 行直接回溯本根，3 条未命中的采样边实为测试自启的 project-status 子调用，非外部测试。builder 原日志 coverage 为 2879/2879、91.93/76.96/96.33 exit0。
- **c4 定向与隔离构建**：D 上 `npm run typecheck` exit0（0.84s）、`npm run docs:check` exit0（0.17s，启动包 v4.6/工具 0.1.0）；`git archive D` 到 `/tmp/pf-ci4-aud-build.*`（已清理）软链主仓只读 `node_modules` 后 `npm run build` exit0（0.53s），`dist/build-info.json` JSON 合法（name project-flow、0.1.0、commit:null、dirty:false、builtAt ISO、node v24.14.1）；D 无 dist，`git diff D` 空。
- **c5 full check**：OP-008 独占 `/usr/bin/time -p npm run check` → exit **0**，2879 tests/2879 pass/0 fail/0 cancelled/0 skipped/0 todo，real 464.13s；pre/post 0，15 mid 样本、269 行，269/269 可沿 ppid 回溯根 PID47614，outside=0；D 跟踪 diff 空、无 dist。
- **c6 双侧机械自检**：在临时隔离本席证据、恢复干净 D 的窗口，builder `task validate`/`task preflight`/`receipt check`/`delivery check --base=S`/附加 `check-return --base=S` 全 **exit0**（errors0；delivery/check-return 各 1 条仅回执自指 warning CR-12）。本席：`task validate` exit0（errors=[]）、`receipt check` exit0（findings=[]）、`check-return --base=S_AUD` exit0（errors=0，warnings=1：仅本审计回执被 check-return 自身排除实际 diff 的 CR-12 warning，无 error）；命令从 main 根以绝对路径只读执行，cwd/main HEAD 证据见 `logs/C6-audit-selfcheck-context.txt`。

## Findings

无 P0/P1/P2 交付缺陷。审计过程中一次本席后台绿色重叠、一次隔离构建依赖路径错误均已作废/保留反例并重跑；builder 侧 dirty 检查失败仅因本席证据未列入 builder 回执，隔离本席输出后干净 D 全过。详见 C6 证据与自决记录。

## 派单预算

package effective 50min、extension 25min（source=package）；本席在 effective 50min 内完成，未另申请 extension。模型/provider 为 DeepSeek Harness subagent deepseek-flash（role=auditor）。

## 未验证

- 真实 GitHub Actions `macos-latest` workflow 全步绿灯（含在线 `npm run deps:check`）未在离线审计阶段执行，须由 lead 合入并 `flow push` 后使用 `gh run view` 实证 `conclusion: success`，未绿前不得收口；另 `tests/fixed-layout-init.test.ts` 与 `src/core/archive-restore.ts` 因 custody 锁哈希与 `src/**` 禁改边界本轮未触及。
- 未联网执行 `npm run deps:check`；未验证 Linux/Windows runner 与独立子包测试；本地先红是未修复夹具的确定性本地 config 断言失败，不是 macOS 非确定性 `.git/objects/maintenance.lock` 竞态的原样重现。

## 自决记录

- 独立只读审计：仅在审计工作树允许路径写回执与证据；未改 D/任务包/main，未 commit/merge/gate/push。
- 第一次 C2 后台绿色运行期间误与自己的首红短时重叠；整组废弃并从无重叠的 10:48:27 一轮重取日志，最终证据只引用干净一轮。保留说明于 C2 证据。
- C4 隔离 build 首次误链到缺少 node_modules 的审计工作树，tsc 缺失 exit127；保留 attempt1 原始日志，第二次软链主仓既有只读 node_modules 后真实 exit0。
- C3 的候选式 ps 采样有 3 条自己的 project-status 子调用因父 worker 未命中文本过滤无法沿采样边回溯，依命令/测试临时目录识别为本进程；C5 改用整棵后代采样，269/269 行直接证明归属。
- C6 自检位置：builder 四项/附加在 D 工作树复跑，运行前临时把本席证据移出工作树、跑后按 SHA-256 manifest 原样恢复；本席 `task validate`/`receipt check`/`check-return --base=S_AUD` 从主仓 main 根只读执行（任务书 C6 指定），用绝对路径读取审计工作树中的任务包和回执，main HEAD=S_AUD 且未写 main。按只读交付硬检查 #9，`## 变更文件` 只列本审计回执；辅助证据不当作产品交付变更。

## 需要人工复核

- 请 lead 决定是否采纳本审计结论并按同批任务收口；合入并 `flow push` 后须以真实 `gh run view` 证明 macOS CI 全步 success 才算闭环（未绿前不得收口）。
- `tests/fixed-layout-init.test.ts`（custody 哈希锁定）与 `src/core/archive-restore.ts`（`src/**` 禁改）仍有同类潜在维护竞态，按批准边界未改，是否另项处理请 lead 决定。

## 经验系统交付检查

- 采纳 OP-008：C3 coverage 与 C5 full check 在独占窗口串行运行并留存 pre/mid/post ps 采样；C5 全后代采样 outside=0。
- 未采纳 L-001、OP-003、OP-006、OP-009、OP-012（与本任务测试夹具维护修复/只读审计无关，理由见任务书）。
- 无新增经验：无新增。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

本席 `auditor-ci-repair-04`，DeepSeek Harness 独立 subagent（deepseek-flash 模型），由 lead 单独派审；未参与 PF-CI-REPAIR-04 的实现、提交或此前 builder 自检。审计对象与标准来自 lead 绑定和冻结任务书；只读取 S/D 及材料，独立写审计回执/证据，不引用 builder 自报数字替代独立复跑。结论为三选一建议，最终采纳归 lead。
