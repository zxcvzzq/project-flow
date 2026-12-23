---
title: 交付记录 · PF-CLI-PROGRESS-01-REWORK-01 最小稳定 eval-matrix 120ms 超时夹具
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-cli-progress-01
last_verified: 2026-12-24
verified_against: 8b4426569b1336e881be293895ef83eef510ff87
---

# PF-CLI-PROGRESS-01-REWORK-01 交付回执

## 一句话结果

READY_FOR_REVIEW：仅改 `tests/eval-matrix.test.ts` 的超时夹具——`FAKE_EXECUTOR_SOURCE` 增加 `FAKE_EAGER_MARKER=1` 门控的启动即 `tmp+rename` 原子 marker（stdin end 仍用同一原子写完整字段更新），timeout 测试 `timeoutMs` 120→5000、`FAKE_SLEEP_MS` 5000→60000；零断言弱化，10× 定向 timeout、3× 完整 eval-matrix、六文件定向回归、typecheck/docs:check 与 OP-008 独占 `npm run check`（2695/2695，514.58s）全部 exit 0。

## 变更文件

- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C1-baseline-and-root-cause.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C2-minimal-fixture-fix.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C3-stability-and-regression.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C4-exclusive-full-check.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C1-baseline-state.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C1-prefix-timeout-fixture-run1.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C2-fixture-fix-stats.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C2-fixture-fix.diff`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C2-postfix-timeout-fixture-run1.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-docs-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-eval-matrix-full-run-01.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-eval-matrix-full-run-02.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-eval-matrix-full-run-03.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-eval-matrix-full-summary.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-pre-repeat-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-regression-summary.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-regression.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-01.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-02.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-03.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-04.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-05.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-06.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-07.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-08.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-09.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-run-10.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-targeted-timeout-summary.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C3-typecheck.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-01-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-02-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-03-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-04-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-05-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-06-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-07-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-08-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-09-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-10-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-11-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-12-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-13-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-14-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-15-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-16-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-mid-17-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-post-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-pre-ps.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-OP008-summary.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C4-full-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C5-check-return.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C5-delivery-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C5-receipt-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C5-scope-check.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C5-task-preflight.log`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/logs/C5-task-validate.log`
- `tests/eval-matrix.test.ts`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met | 基线 S_REWORK=8b44…（旧 D 为祖先、worktree clean、改前 sha a984ec09…）；改前隔离单跑 exit 0（**未复现，如实记录**）；上轮审计全量真红 `7 !== 8` + 代码走查锁定 120ms 冷启动竞态（见 C1）。 |
| C2 | met | 仅 `tests/eval-matrix.test.ts`（25+/7−）：env 门控启动即原子 marker + stdin end 完整更新；timeout 120→5000、sleep 5000→60000；assert 行 203=203、diff 中 ±assert 行 0（见 C2）。 |
| C3 | met | 10/10 定向 exit 0（1/1/0）；3/3 完整 eval-matrix exit 0（12/12/0）；六文件定向回归 123/123/0；typecheck、docs:check exit 0（见 C3；原始日志在 logs/）。 |
| C4 | met | OP-008：pre 0 匹配 / mid 17 采样仅唯一进程链（191 行、63 pid、outside_chain=[]）/ post 0；`npm run check` exit 0，2695/2695，0 fail，duration_ms 513300.450833，real 514.58s（见 C4）。 |
| C5 | met | 仅 3 类 allowed 路径（58 个文件 + 本回执）；`src/**` 与 `tests/progress.test.ts` 零改动；`git diff --check S` exit 0；task validate/preflight、receipt check、delivery check、check-return 全 exit 0（见 C5）。 |

## 验证证据

- **先红 → 后绿**（先红=上轮审计真实失败，后绿=本返修修复后同命令）：上轮独立审计原件（main 检出 `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/logs/C5-full-check.log`，见 C1 §3）在干净 D 的独占全量 `npm run check` 真实 **exit 1**：2695 tests / 2694 pass / 1 fail，duration_ms 501820.395916，唯一失败 `tests/eval-matrix.test.ts:704` `7 !== 8`。本返修后同命令独占全量 **exit 0**：2695/2695 pass，0 fail/cancelled/skipped/todo，duration_ms 513300.450833，real 514.58s（`logs/C4-full-check.log`）；目标测试 82322.1995ms 通过。
- C1 改前隔离单跑（未改测试）exit 0：tests 1/pass 1，duration_ms 46979.498458，real 47.03s（如实记“隔离下未复现”）；`logs/C1-prefix-timeout-fixture-run1.log`。C2 改后单跑 exit 0：target 77440.848292ms、duration_ms 83580.498375，real 83.63s；`logs/C2-postfix-timeout-fixture-run1.log`。
- C3：10× 定向全部 exit 0（每次 tests 1/pass 1/fail 0，summary 82–87s，duration_ms 82362–86932）；3× 完整 eval-matrix 全部 exit 0（各 12/12/0，172648/173120/172401ms，real 173/173/172s）；六文件定向回归 exit 0（123/123/0，duration_ms 181343.691834，182s）；`npm run typecheck` exit 0；`npm run docs:check` exit 0。
- C4 采样：pre 0 匹配；mid 17/17 仅唯一链 14484→14486→14508→14541→14574 及其后代；post 0 匹配（`logs/C4-OP008-summary.log`）。
- C5 自检：task validate / task preflight / receipt check / delivery check --base=S_REWORK / check-return --base=S_REWORK 全部 exit 0；`git diff --check S_REWORK` exit 0；scope 仅 allowed 路径、0 symlink、0 binary、0 forbidden。
- 断言零弱化：assert 行 before 203 = after 203；diff 中带 assert 的 +/- 行 0；未改 `src/**`、`tests/progress.test.ts` 或其他测试（`logs/C2-fixture-fix-stats.log`）。

## 未验证

- 独立只读审计、gate、合入 main、push 未由 builder 执行；结论仅 READY_FOR_REVIEW。
- 全量 `npm run check` 跑在提交前最终内容快照（S_REWORK + 全部改动已 `git add -A`、无未跟踪杂物；内容与 D 相同），未在 D_REWORK 提交后再重跑全量。
- 仅在 macOS Node v24.14.1 / npm 11.11.0 实测；Windows/Linux、其它 Node 版本未测（renameSync 覆盖已有文件依赖 POSIX 语义）。
- 改前隔离运行未复现 `7 !== 8`（没有 builder 红日志）；红件是上轮审计独占全量的真实失败原件。
- 未运行真实模型/网络（范围外），未做全仓计时重构。

## 自决记录

- 决定：用 `FAKE_EAGER_MARKER=1` 门控的启动即原子 marker（tmp+rename）+ stdin end 同路径原子完整更新，并同处把 timeout 120→5000ms、sleep 5000→60000ms ｜原因：提供启动同步点并给冷启动合理余量，且不动断言与产品代码 ｜影响：仅 timeout 测试多约 8×4.88s；其他测试未设置 env，行为不变。
- 决定：初始 marker 用占位 stdin 字段（stdinBytes 0、空输入 SHA、stdinDump null），stdin end 后覆盖为完整值；5000ms 余量下 10× 全部 8 marker ｜影响：只有该 timeout 测试启用。
- 决定：5000ms（约原 timeout 41 倍）/ 60000ms（=12×timeout）｜原因：兼顾满载冷启动余量与全量时长（实测 514.58s）。
- 决定：不新增额外断言（如 timeout marker 的 stdin 字节数校验），保持最小 diff（25+/7−），只靠既有断言 ｜影响：prove 仍由 8 marker 计数与 timeout 断言完成。
- 决定：全量在提交前 final-content 快照（已 `git add -A`、无未跟踪杂物）执行，未提交后重跑；证据与回执随后一并进唯一 D_REWORK。
- 决定：审计原件只在 main 检出（commit ed7662a），S_REWORK 树不含审计目录；只读查阅 main 检出，未复制进本分支。
- 决定：`PF_REWORK_S_OID` 未注入 shell，按派工绑定用字面量 S_REWORK=8b44… 作 `--base`。

## 需要人工复核

- 请 lead 复核 `FAKE_EAGER_MARKER=1` 门控 + 5000ms/60000ms 取值是否满足“最小确定性稳定”的尺度（是否接受初始 marker 若被 kill 于 stdin end 前带占位字段）。
- 是否需要在 D_REWORK 提交后追加 post-commit 全量复跑；builder 未 gate/push/合并。

## 需要决定

无

## 经验系统交付检查

- 采纳：OP-008（全量前/运行中 17 次/后 ps 采样确认唯一进程链）；OP-002（未向 stdout/stderr 新增杂讯，不改退出码，marker 契约保留，新增仅 env 门控）。
- 未采纳：L-001（不新增/改产品入口）、OP-003（不操作 hooks）、OP-009（无封存锁）、OP-012（无预算闸）。
- 检索记录：operator.state=ok（entries=12），project 命中 L-001（未采纳），kit.state=unavailable（目录不存在，不称无匹配）。
- 新增：见 `## 本次发现` 六字段候选（未写 GEN 文件：本任务 allowed_paths 不含 `docs/engineering/experience/**`）。

## 本次发现

- 采纳 OP-008、OP-002；未采纳 L-001、OP-003、OP-009、OP-012。
- 触发信号: 满载全量测试下，带短 timeout 的子进程夹具在写 marker 前被 SIGKILL，marker 计数少 1，而隔离复跑通过
- 一句话结论: 给超时夹具的假执行器加显式 env 门控的启动即 tmp+rename 原子 marker，并把 timeout 放宽到远高于冷启动上界且 sleep 远大于 timeout，可在零断言弱化下消除竞态
- 证据: PF-CLI-PROGRESS-01-REWORK-01 C1–C4（10× 定向 + 3× 完整文件 + 2695/2695 独占全量 exit 0）
- 适用范围: Node 子进程超时夹具 + 文件 marker 判定 + 并发全量测试环境
- 失效条件: 若执行环境不能保证子进程在 timeout 内启动，或 marker 不再用文件计数、该断言不再是计时敏感项
- 复核日期: 2026-12-31
