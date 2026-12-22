# PF-STAGE-AUD-04 / C4 — 被审 C1–C6 逐条抽验与四文件定向测试

- 日期：2026-12-23；被审 final worktree：`.worktrees/pf-e1-four-entry-01` HEAD 5fe580ea…（clean）。
- 读回对象：task JSON 的 C1–C6 原文、回执逐条判据结论（回执:38–43）、final 的 C1.md–C6.md、实际 diff、新增测试源码。
- 本席命令原始日志：`source-spotcheck.log`、`test-e1-four-entry.log`、`test-four-files.log`、`typecheck.log`、`docs-check.log` 及对应 `.exit`。

## 一、1×6 核对表

| Criterion | 被审声明与定位 | 本席只读命令/读回 | 退出码/关键输出 | 判定 |
|---|---|---|---|---|
| C1 入口册与真实调用点 | C1.md:5–25：四入口分别走 `captureE1Admission`：brief.ts:255、dispatch.ts:319、run.ts:450、managed-job.ts:547；别名 auto.ts:406、cli.ts:1258/1278、mcp-server.mjs:484–488 | `grep -n` 源码读回（source-spotcheck.log）；读 tests/e1-four-entry.test.ts:513–530；本席实跑 26 项与 135 项 | grep 全部命中；26/26、135/135，exit 0 | met |
| C2 同一快照、canonical、legacy、seal 独立 | C2.md:5–25：单 loader `commands/e1-admission.ts:87/79/125/161`；纯判定 `core/e1-admission.ts:114`；双子摘要比对 :188–198；seal dispatch.ts:402、managed-job.ts:587；exec-contract 未接入 | 逐行读回两个准入模块全文；`git diff` 读回四命令模块；读测试 297–368、453–511；方向两向测试实跑 | NO_MATCHES（四命令无 canonical/exec-contract）；两向用例列于 453–511 且通过 | met |
| C3 拒绝先于副作用 | C3.md:3–11：拒绝点 brief.ts:255、dispatch.ts:319、run.ts:450、managed-job.ts:547 均先于 writeOutput/out、runId/ledger/stateDir/process | 读回四入口源码调用顺序（brief 255 先于 316 writeOutput；dispatch 319 先于 442 writeOutput；run 450 先于 698 runId；managed 547 先于 635 runId/664 commitState/670 launchAttempt）；实跑 C3 测试 | 全部 26/26 通过；测试断言 exit 2、stdout 空、哨兵不变、无 ledger/runId/marker | met |
| C4 四入口正例与三类别名 | C4.md:5–20：四入口合法夹具正例；MCP 同 brief argv；auto next 缺书真实拒 + generateBrief 函数级正例；model explain dryRun→runTask | 读回 C4 测试 595–720；读回 auto.ts:406、cli.ts:1258/1278、mcp-server.mjs:484–488；实跑 26 项 | 26/26 pass；alias 测试 4 条通过（MCP/auto/model explain/four entries 正例） | met |
| C5 共享纯准入与无缓存 | C5.md:5–16：`decideE1Admission` 唯一纯函数 core/e1-admission.ts:114；无 fs/env/clock/random/process；复用 validateAuthoring/assertAuthoringDeclaration/canonical；无缓存 | 读回 core 模块全文（imports 仅 authoring 与 authoring-source-evidence:8–10）；读回四命令 grep；读测试 297–368 并实跑 | grep 无 IO/clock 命中；no-cache 测试 336–352、source check 354–368 通过；四入口同码测试 513–530 通过 | met |
| C6 测试、范围与交付 | C6.md:7–21：26 项新增、四文件 135/135、typecheck/docs:check/全量 exit 0、红绿对、范围 allowed、已本地提交 | 本席实跑 `node --test tests/e1-four-entry.test.ts` 与四文件；`npm run typecheck`、`npm run docs:check`；范围/链见 C1/C2 证据；C5 证据读 lead 全量日志 | 26/26 exit 0；135/135 exit 0；typecheck exit 0；docs:check exit 0；范围 18 路径全 allowed；未独立重跑全量 | met |

## 二、本席实跑定向测试（final worktree cwd）

| 命令 | exit | tests | pass | fail | skipped | todo | duration_ms |
|---|---|---|---|---|---|---|---|
| `node --test tests/e1-four-entry.test.ts` | 0 | 26 | 26 | 0 | 0 | 0 | 9482.962292 |
| `node --test tests/e1-four-entry.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts` | 0 | 135 | 135 | 0 | 0 | 0 | 21668.323625 |

- 原始输出：`test-e1-four-entry.log`、`test-four-files.log`；退出码：`test-e1-four-entry.exit`、`test-four-files.exit`（均 `0`）。
- 额外只读复核：`npm run typecheck` exit 0（`typecheck.log`/`.exit`）；`npm run docs:check` exit 0，输出「文档校验通过（启动包 v4.6，工具 0.1.0）。」（`docs-check.log`/`.exit`）。
- 新增测试文件 `tests/e1-four-entry.test.ts`（799 行）以 `^test(` 计 26 个不同用例；标题清单见 `source-spotcheck.log`。

## 三、抽验要点与反例保留

- **四入口同码**：tests/e1-four-entry.test.ts:513–530 用同一 `OTHER_SHA`（错的 task 声明）夹具分别以 CLI 调 `brief`、`dispatch`、`run --dry-run`、`run --managed`，断言 status=2、stderr/stdout 同时含 `E1 admission refused (task-authoring-digest-mismatch)`、无 `at ` stack 行；本席实跑通过。
- **共享纯函数**：core/e1-admission.ts:114–199 只 import 既有 authoring 校验与 canonical；无 fs/child_process/http/net、无 Date/Math.random/process.env（:8–10；source-spotcheck.log）。命令模块四文件 grep `canonicalAuthoringTaskBookDigest|canonicalPlanningPackageDigest|exec-contract` 无命中（NO_MATCHES），均 `from './e1-admission.ts'`。
- **seal 两向**：tests 453–472（canonical 对+旧 seal 错 → dispatch exit2 且 stderr 为 seal 错、不出现 admission refused；旧 seal 对+canonical 错 → `task-authoring-digest-mismatch` 先拒）；481–511 覆盖 run 前台与 managed 的同样两向；474–479 sealed dispatch 正例通过。均实跑绿。
- **`--book`/legacy**：C2:370–419 的 brief 用例与 421–451 dispatch 用例覆盖默认书、显式 `--book`、`legacy+--book` 仍 exit0；C2/C4 显式 `--book` 四入口用例（777–798）通过。
- **三份既有测试只改夹具**：读回 `/tmp/aud04-diff-*.patch`：`tests/brief.test.ts`、`tests/dispatch.test.ts` 只新增 `canonicalAuthoringTaskBookDigest` import 并把旧 authoring 正例夹具改为按 digest 写 task+book；`tests/run.test.ts` 的 `authoringRunTask` 同样仅补合法夹具（无效 shape 仍回落写 task 以保留旧拒路径），旧断言（如 `doesNotMatch(/authoring/i)`）未删除、未弱化。
- **auto next 如实说明**：auto.ts:402–411 的 brief 分支仅在 `任务书-<id>.md` 不存在时进入，而合法 authoring 书正是该路径；因此无法从真实 auto next 进入合法 brief 分支。C4 测试采用「真实 auto next 缺书 → exit/action brief performed false 且树不变」+ 同选项 shape 的 `generateBrief` 函数级正例，未伪造 auto 正例。
- **6 份被审证据自述与本席读回一致**（行号以 final 为准；C1.md 中 `cli.ts:1246/1266` 与 `auto.ts:406` 系基线 2f4b30a 行号，1 处 `cli.ts:1266/1278` 为基线/最终并列表述）。
- 未发现 not met 或 unverified 的 C1–C6 子项；C5 全量/历史红绿仅记 builder 自报，见 `full-check-and-verdict.md`。

## 结论

**C4 met**：被审包 6 条判据 C1–C6 均经本席只读读回与实际测试抽验为 met；新增 26/26、四文件 135/135、typecheck、docs:check 均 exit 0。
