---
title: 交付记录 · PF-CI-REPAIR-02-AUD 独立只读审计
doc_type: delivery_receipt
status: AUDITED
owner: auditor-ci-repair-02
last_verified: 2026-12-25
verified_against: 287c96e36469e09ea7728f60385ced54155257b1
---

# 交付记录 · PF-CI-REPAIR-02-AUD（独立只读审计）

## Review conclusion

ACCEPTED_WITH_LIMITATION

独立审计确认 C1–C6 均有可复现证据，离线验收通过；仅真实 GitHub Actions `macos-latest` 与在线 `npm run deps:check` 未验证，须由 lead 合并推送后收口。

## 一句话结果

接受 PF-CI-REPAIR-02 v2 交付（带未验证限制）：三段写集纯净、静态哈希迁移未弱化断言、双阶段先红后绿及独立覆盖率/全量 check 均真实复现。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过 | 六项绑定一致；`S_CI→a21708f7→S_CI_R1→D_CI` 三跳祖先均 exit 0，`D_CI` 未入 main；D 工作树 clean；受保护路径 diff 0 字节。见 `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C1-binding-and-boundary.md`。 |
| C2 | 通过 | 逐行 diff 确认仅单行 Git 文案分类、节点路径归一化及静态 SHA-256 同步；7 项篡改/省略负例仍在；独立 Phase 1/2 红均 exit 1，D_CI 四份测试 exit 0（84/84）。见 `.../PF-CI-REPAIR-02-AUD/C2-diff-and-red-green-audit.md`。 |
| C3 | 通过 | `ci.yml` 的 macOS/30min/fetch-depth 0/workflow_dispatch/只读权限无 secrets/gate；阈值 88/68/94 未降；独立 OP-008 `test:coverage` exit 0，2848/2848，91.58/77.03/96.14，报告仅 `src/**`。见 `.../C3-coverage-and-workflow-audit.md`。 |
| C4 | 通过 | D_CI 上 `typecheck`、`docs:check` 均 exit 0；系统 tmpdir 的 `git archive D_CI` 副本 `npm run build` exit 0，`dist/build-info.json` 合法，D_CI 跑前跑后 clean。见 `.../C4-directed-and-build-check.md`。 |
| C5 | 通过 | D_CI 上 OP-008 独占 `npm run check` exit 0，2848/2848，0 fail/cancel/skip；pre/post 无外部测试进程，mid 30 次采样均在本进程树，跑后 clean。见 `.../C5-exclusive-full-check.md`。 |
| C6 | 通过 | 三段 diff 为 7/5/89 项；builder 并集 96 项全落 10 类 allowed_paths；`git diff --check` 与 builder 四项机械自检均 exit 0（0 error），无依赖/二进制/符号链接/dist；本席机械自检见下。见 `.../C6-scope-receipts-verdict.md`。 |

## 变更文件

- `docs/engineering/tasks/交付-PF-CI-REPAIR-02-AUD.md`
- `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/**`

本席只读：未改源码、测试、workflow、package 配置、任务包或 builder 证据/回执；证据目录为 C1–C6 必交审计产物，仅位于 allowed_paths。

## 验证证据

- **C1**：核验 D=`287c96e3…`、tree=`9a550ea4…`、S=`a561b5fc…`、S_R1=`33bb404c…`、私有工作树及审计 setup=`6edf3166…`/`851897a1…`；三次 `merge-base --is-ancestor` 均 exit 0，`D_CI` 到 main exit 1；受保护路径 diff exit 0 且 0 字节。
- **C2 静态**：`src/core/fixed-layout.ts:3210` 仅 OR 增加 `gitfile does not point to a valid repository`，仍抛 `LayoutLocatorError('NOT_A_REPOSITORY', ...)`；`MIGRATED_TEST_SHA256` 等于磁盘真值：fixed-layout `d6534bf6…`、test `55c8de45…`；历史值 `53540ad7…`/`8e271525…` 保留，无运行时刷新，7 项篡改与 omission 负例保留于 `tests/fixed-layout-custody.test.ts:1142–1201`。
- **先红后绿**：Phase 1（archive `S_CI` + D_CI 三测试，临时 git init）**exit 1**，`tests 57 / pass 56 / fail 1`（`GIT_PROBE_FAILED` vs `NOT_A_REPOSITORY`）；Phase 2（archive `S_CI_R1` 直接跑 custody）**exit 1**，`tests 27 / pass 25 / fail 2`（`actual d6534bf6…` vs `expected 53540ad7…`）；干净 `D_CI` 四份测试 **exit 0**，`tests 84 / pass 84 / fail 0 / skipped 0`。
- **C3**：独立 `/usr/bin/time -p npm run test:coverage`（OP-008）**exit 0**，`tests 2848 / pass 2848 / fail 0 / cancelled 0 / skipped 0`；`ℹ all files | 91.58 | 77.03 | 96.14`，无 threshold 报错；覆盖率报告顶层仅 `src`，`c2-native-harness.mjs` 与 `/tmp/flow-run-` 提及 0；pre/post ps 空，mid 33 次采样仅本进程树。builder 报告 91.91/77.04/96.35，本席数值略差但均达标。
- **C4**：`npm run typecheck` **exit 0**（real 1.01）；`npm run docs:check` **exit 0**（real 0.17）；tmpdir `npm run build` **exit 0**（real 0.53），`build-info.json` 解析通过（`commit:null`、`dirty:false`，archive 无 `.git`）；D_CI pre/post status 均 0 字节。
- **C5**：独立 OP-008 `/usr/bin/time -p npm run check` **exit 0**（real 445.44，duration_s=453），`tests 2848 / pass 2848 / fail 0 / cancelled 0 / skipped 0 / todo 0`；pre/post ps 空，mid 30 次采样仅 PID 树 45990→45993→46020→46057→46087，跑后 status 0 字节。
- **C6**：三段 `--name-status` 为 7/5/89 项；builder 改动并集 96 项 `outside_allowed=0`；`git diff --check S_CI_R1 D_CI` exit 0；`package-lock.json`/`package.json` 依赖零 diff，无 binary/symlink、`dist/` tree 为 0。builder `task validate`、`task preflight`、`receipt check`、`delivery check --base=33bb404c…` 全 exit 0（delivery 0 error，8 条 CR-12 warning）；本席 `task validate`、`receipt check`、`check-return --base=6edf3166…` 与 `delivery check` 均 **exit 0**（check-return：errors=0，warnings=1，唯一 warning 为回执路径自身被 CR-12 排除出实际 diff 的既有行为）；见 `C6-scope-receipts-verdict.md`。

## Findings

无 P0/P1/P2 阻断缺陷。非阻断观察：独立覆盖率数值与 builder 记录略有差异但全部达标，不能据此认定 builder 数字虚报；构建隔离首次因 tmpdir 缺 `node_modules` 的 127 为环境配置尝试，更正依赖链接后 build 0，未改 D_CI。

## 派单预算

生效 60 分钟、扩展 30 分钟；未申请扩展。独立覆盖率 483.08s、完整 check 445.44s，均独占运行。

## 未验证

- 真实 GitHub Actions `macos-latest` workflow 跑通与在线 `npm run deps:check` 须由 lead 合并推送后使用 `gh run view` 确认真实 `conclusion: success`，若仍红不得收口而应继续返修。本席未联网、未 push、未跑 gate，不得宣称远端 CI 已绿。
- 本 CI 仍只覆盖根仓 `tests/*.test.ts`，未覆盖 `dsh-pf-route-config/test/*.test.mjs`、Windows 或 Linux 兼容性。

## 自决记录

- Phase 1 裸 archive 缺 `.git` 导致测试导入期失败，改用 archive + 临时 `git init` 后取得预期断言红；失败原件保留，未污染 D_CI。
- 审计输出只在 main 的 allowed 路径。C1–C6 强制证据目录属实际新增，按 CR-12 以 `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/**` 声明，未改写任何实现文件。
- C4 隔离构建首次因临时副本没有 `node_modules`（tsc 127）失败；仅将临时副本依赖链接到主树同 lockfile 依赖后重跑，保留失败日志，未修改 D_CI。
- 审计中途外部 models 配置更新在 main 留下非本席的 untracked 备份（不在 allowed_paths）；lead 已确认并仅将其窄模式加入本地 `.git/info/exclude`，本席未删文件、未改 `.git/**`；最终 main 自检 exit 0。

## 需要人工复核

无。

## 经验系统交付检查

- 采纳 OP-008：C3 `test:coverage`、C5 完整 `check` 均以独占窗口 + pre/mid/post `ps` 采样执行并确认零外部并发。
- 不采纳 OP-006：它是 builder 的文档影响核验项，已由 builder delivery check（DOC-01 0 error）复核；本席无文档更新声明。L-001/OP-003/OP-009/OP-012 与本次只读审计无关。
- 新增经验：`无新增`。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

本席为独立 auditor-ci-repair-02，未参与 PF-CI-REPAIR-02 实现；未编辑 D_CI，未改任务包/既有回执/源码/测试/配置，未 commit、merge、gate 或 push。仅只读执行命令并在 main 允许的审计回执/证据路径留痕。
