# PF-STAGE-AUD-03 / C5 全量日志复核、未验证与逐包裁决

- 日期：2026-12-22；原始提取：`full-check-extract.txt`（由本席脚本 `extract-fullcheck.mjs` 生成）；范围核对摘要 `scope-summary.txt` 由本席只读脚本生成；本席未独立运行 `npm run check`。

## pre-final → final 的 diff（实际读回）

对四支 final worktree 执行 `git diff --name-status <pre-final>..HEAD`，exit=0，均仅两个路径：

| 包 | pre-final（lead 全量运行水位） | final | pre-final..final 实际改动 |
|---|---|---|---|
| PF-TOKEN-02 | `9402dd476fd30b8977f7514b47fd29753665fbc4` | `cd794ce31f694797e17503005efc161a2f0d41d7` | `M docs/engineering/evidence/PF-TOKEN-02/C5.md`；`M docs/engineering/tasks/交付-PF-TOKEN-02.md` |
| PF-BUDGET-GATE-01 | `9c7502646297edcda5d54b681ef64328aa102274` | `14ca0accd93a21eca9cefc546242c05f848b6c47` | `M docs/engineering/evidence/PF-BUDGET-GATE-01/C5.md`；`M docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md` |
| PF-RUN-EVIDENCE-01 | `db4453f91906570c1c95d18d1cd94dafb3ea1814` | `dd43935a557af1cf999707c924c5b84a5210b810` | `M docs/engineering/evidence/PF-RUN-EVIDENCE-01/C5.md`；`M docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md` |
| PF-RUN-CONTINUE-01 | `f4790ba05615cdc33b4dfc55cfa4f12af8f913fe` | `1920a1e0e8fd801fe8cf6348e3addae1828014f3` | `M docs/engineering/evidence/PF-RUN-CONTINUE-01/C5.md`；`M docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md` |

四支均无源码/测试/任务包/其它证据改动；pre-final 与 final 的 source/test/task/book 字节相同（C1 证据独立确认 task/book；其余路径 final 与 worktree 字节 47/47 一致，且 diff 未列源码/测试）。

## lead 全量日志实读

读取 `/tmp/pf-lead-recheck-<pkg>.log` 与 `.exit`（`ls -l` 时间戳：本地约 23:08—23:21，2026-12-22；文件 mtime 与 `.exit` 相邻，`.exit` 在两个日志示例中晚数毫秒到数十毫秒）：

| 包 | 日志字节 / SHA-256 | .exit 字节 / SHA-256 / 内容 | tests / pass / fail / cancelled / skipped / todo | duration_ms |
|---|---|---|---|---|
| pf-token-02 | 265000 / `7609da5aaf3249bff1a465c6f6d3f4e8a641d63ea2bfc6149abe0ee81d59c284` | 2 / `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` / `0\n` | 2084 / 2084 / 0 / 0 / 0 / 0 | 293693.984 |
| pf-budget-gate-01 | 265852 / `86f79d82ad682ccf0eaba3a2780aeacbbd0ec7e2d0d1c7b75d32eb8275ec6c89` | 2 / `9a271f2a…` / `0\n` | 2091 / 2091 / 0 / 0 / 0 / 0 | 270091.398583 |
| pf-run-evidence-01 | 265660 / `1079e1a9ba2f88eefe8f34204c98d705d63952bf9dcc4877cdcee1668b4fb078` | 2 / `9a271f2a…` / `0\n` | 2087 / 2087 / 0 / 0 / 0 / 0 | 264181.963292 |
| pf-run-continue-01 | 266192 / `dd1408e9f72af62fedcb213a1170eccefafed63d6d6021ab1a75c01f56976262` | 2 / `9a271f2a…` / `0\n` | 2096 / 2096 / 0 / 0 / 0 / 0 | 263501.110583 |

- 四个 `.exit` 的 SHA-256 相同（内容均 `0\n`，exit 0）；四日志 `.exit` mtime 见 `full-check-extract.txt`（`2026-12-22T15:08:06.774Z`、`15:12:57.020Z`、`15:21:55.427Z`、`15:17:24.183Z`）。
- 四日志行首为 `> project-flow@0.1.0 check` / `> npm run typecheck && npm test` / `> node --test tests/*.test.ts`，尾部为统一 node:test 汇总；四组 tests/pass/fail/duration 与各包最终 `C5.md` 和回执声明逐项一致。
- **身份区分**：这是 **lead** 在 DSH danger-full-access 下逐支独占复跑的日志，不是 builder 自跑，也不是本席重跑。builder 在 workspace-write/并发环境曾出现全量失败或被终止（如 TOKEN C5.md:41-68 记 exit 1、2084 tests/2082 pass/2 fail：既有 managed-job-cli M4 与 perf P1；CONTINUE 回执记首轮 fail 4 后第二次被 SIGTERM；EVIDENCE C5.md:35 记并发 load>200 时被终止且无 exit）；本席只读回这些记录，未重演，不把并发失败归因于被审代码，也不将其写成已通过。独占复跑后四支 exit 0、fail 0。
- 不独立重跑全量的原因：派工明确非必做、本席时间/权限范围有限；只读核对日志。日志正文不含 HEAD OID，对 pre-final 的绑定依赖 lead 派工陈述、`/tmp` 路径命名、文件 mtime 顺序（pre-final 提交 → 日志 → final）与“pre-final→final 仅 C5/回执”四点一致证据；不称其为强身份签名。列入未验证。

## 逐包裁决与整体裁决

- **PF-TOKEN-02：ACCEPTED** — C1–C6 均 met；check-return exit 0（0 errors/0 warnings）；本席实跑新增测试 30/30；全量日志 2084/2084/0 一致；未验证不推翻。
- **PF-BUDGET-GATE-01：ACCEPTED** — C1–C6 均 met；check-return exit 0（0/0）；实跑 37/37；全量 2091/2091/0 一致。
- **PF-RUN-EVIDENCE-01：ACCEPTED** — C1–C6 均 met；check-return exit 0（0/0）；实跑 33/33；封存锁顺序在实现与测试中核实；全量 2087/2087/0 一致。
- **PF-RUN-CONTINUE-01：ACCEPTED** — C1–C6 均 met；check-return exit 0（0/0）；实跑 42/42；runner 现状/边界本席独立读回；全量 2096/2096/0 一致；C2–C4 证据的旧计数 40 为 O-1 非阻断文档观察，不影响判据。
- **整体：ACCEPTED**（无 BLOCKED、无 CHANGES_REQUESTED；未验证仅为不独立重跑/未重演历史/范围外环境，不推翻证据充分的 C1–C5）。

## Findings

- 无 P0/P1 实质验收缺陷。
- **O-1（P2，仅文档陈旧计数，非阻断）**：PF-RUN-CONTINUE-01 `C2.md`/`C3.md`/`C4.md` 第 4 节写 40 tests，最终 C5/回执与本席实跑为 42 tests/42 pass/0 fail；断言与覆盖在最终套件存在且实跑通过，建议后续刷新文字，不要求改代码/判据。

## 未验证（如实）

- 本席未独立重跑 `npm run check`（四支），只核对 lead 日志；日志不含 HEAD OID，pre-final 绑定为 circumstantial（见上）。
- 未重演 builder 早期并发全量失败/终止、各包历史先红（包括 TOKEN 30/30 首红、BUDGET ERR_MODULE_NOT_FOUND、EVIDENCE seal-lock unexpected-file、CONTINUE 40→42 演进）等过程；仅读回证据。
- 未运行 `git gate`、`flow gate`、push、真实模型/网络/凭据；未在 Windows/Linux 或其它 Node 版本运行；未验证真实 OS 级强制隔离（三包设计范围外，证据标 observation-only）。
- 未独立复跑四包 `typecheck`/`docs:check`/既有 exec-contract 等，仅读回回执/C5/日志；未审计范围外文件。
- 独立性：模型/会话血缘无法由本地台账证明（`run-ledger.txt`：runs 对 PF-STAGE-AUD-03 total 0）；仅能据本次运行上下文（lead 派工的 DSH 子会话 `auditor-stage-03`）与四份被审回执 owner=不同 builder 的字符串作弱佐证，交 `需要人工复核`。
- 所有“被审 self-reported 全量通过”均已区分 lead 代跑与本席读回，未写成 builder 自跑。
