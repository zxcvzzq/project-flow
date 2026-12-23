# C1 · 基线、旧定义与当前对象的只读绑定

审阅日期：2026-12-23（Asia/Shanghai）。工作目录：`/Applications/My_everything/dsh/project-flow`。角色：auditor（只读），只写本任务回执与本 evidence 目录。

## 1. 当前对象与派工基线

- `git rev-parse HEAD` = `8fdfbba921622952f8c1a3c7964fc72c0bff4d66`（setup commit S），`HEAD^{tree}` = `99d5775d155af320db151d8d6c02c24ff65fbda1`，`git status --porcelain=v1 --untracked-files=all` 在写入前为空（clean）。
- 任务书 `repo.head/verified_against` 与验收 C1 的固定 main 是 `1f75d7df46eeb205ebf9f723fde35129a6109195`。本席读回：`git rev-parse 1f75d7d^{tree}` = `4f0faa06ad6d5433dc60badf82d4f68e5d7064cd`，与任务书一致；`git rev-parse S^` = `1f75d7d…`。
- `git diff --name-status 1f75d7d S` 只新增 8 个冻结派工文件：`PF-CLI-LOOP-01`、`PF-PLANNER-INTAKE-01`、`PF-READY-01-CLOSEOUT-01`、`PF-ROUTE-HEALTH-01-CLOSEOUT-01` 四个 `.task.json` 及四个同名任务书；没有修改或删除任何实现、测试、旧证据文件。`git diff --stat S...HEAD` 为空（HEAD=S）。
- lead 派工补充指定：setup commit S 为交付 base（delivery.base=HEAD 解析为 S），不受理以旧基线 `1f75d7d` 作为 check-return base。因此内容基线按任务书 `1f75d7d`（tree `4f0f…`）核对，实际 check-return base 用 S `8fdfbba…`；两者只差上述 setup 文件。

## 2. 旧定义原件（唯一原文来源）

- 外部旧原件：`/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/C4/input/PF-READY-01.task.json`。本席用 Node 读字节并重算：**6496 B，SHA-256 `9ca6ff2f1039ebae07b5cdeb5e4328e85ad15cfb4449632055d168e6f480307d`**，与任务书/验收 C1 声明一致。
- JSON 键：`id,plan_version,title,role,owner,reviewer,risk,read_only,preparation_status,repo,objective,dependencies,release_criteria,required_reading,allowed_paths,forbidden_paths,criteria,non_goals,red_lines,doc_impact,estimate,delivery,experience,output_schema,planning_source,authoring`；`id=PF-READY-01`，`title=可解释的只读就绪查询`。
- 本席从该 JSON 的 `objective` 与 `criteria[0..2]`（C1–C3）原样取值，见 `criteria-review.md` 的原文引用。该 JSON 是旧 C4 objective/C1–C3 的原文；`release_criteria`（Dot 核对直接前件并集成编译）与 `dependencies`（PF-EVID-01、PF-ENV-ISO-01、PF-ADJUDICATE-01）是旧流程/前件元数据，不另增为 C1–C3 功能门槛。
- 出处旁证（只读）：`docs/engineering/plans/next-phase-20261222/e3e4-old-definition-search-2026-12-23.md:7-8,18,30-35` 将同路径、同 6496 B、同 SHA-256 的旧 JSON 认定为 C4 旧定义，并说明其不是后来的同名验收。

## 3. 被审 replacement 回执与历史 manifest

- `docs/engineering/tasks/交付-PF-READY-01.md:1-8` front matter：`doc_type: delivery_receipt`，`status: DONE_WITH_UNVERIFIED`，`owner: replacement-c4-builder`，`last_verified: 2026-12-18`，`verified_against: 10e10c8036c0dd9e3ed8672d9cee0af3f1159a69`。该 OID 是历史 OID，不是当前 HEAD；旧回执自报状态不等于本轮审席通过。
- `git cat-file -t 10e10c…` = commit，其说明为 `Isolated C4 prerequisite integration`。旧 replacement 实际提交是 `ef5384e8c7e8ba0e3956defbd9f1eccaa14367de`（`feat(pf): explain readiness from a passive local snapshot`，其父提交为 `10e10c…`），是当前 HEAD 的祖先（`git merge-base --is-ancestor` exit 0）。
- `docs/engineering/evidence/PF-READY-01/manifest.json`：`baseCommit=10e10c8036c0dd9e3ed8672d9cee0af3f1159a69`，`selfReferencePolicy=Manifest and exact target Git object are bound externally after commit.`，`entries` 14 项；每项含相对路径、size、sha256、actor、role、time。
- 本席逐项对当前工作树文件重算 SHA-256 与 size：**13 项 SAME，1 项 DIFF，0 MISSING**。
  - SAME：`docs/engineering/evidence/PF-READY-01/{contract.md,negative.md,positive.md}`、6 个 `raw/{base,check-return,help,regression,targeted,typecheck}.log`、`docs/engineering/tasks/交付-PF-READY-01.md`、`src/commands/ready.ts`（`cd82cf2b85bb…`/4050 B）、`src/core/ready.ts`（`988c81ad9e95…`/6921 B）、`tests/ready.test.ts`（`68838535e3d1…`/7582 B）。
  - DIFF：`src/cli.ts` manifest=`acbc9680d4ca…`/159487 B，当前=`e5392a9fc601466a9c9d7ae9d3c6483f6d5119362d0932b1aab14536f9c32fd0`/181521 B。后来工作改过 CLI；旧 manifest 不能作为当前 CLI 字节的证明。
- 结论：旧 manifest 只能作为历史证据（记录旧 replacement 的原件、散列、actor、时间与目标提交）；当前 C1–C3 的判断仍以当前 main 的源码/测试与本席实跑为准。

## 4. 当前对象读回（HEAD=S）

- `src/core/ready.ts`：145 行 / 6921 B / SHA-256 `988c81ad9e9502901e5b3a8387219454b52a523881041a4872d12091827b0d2f`。纯函数 `projectReadiness`（:76-145），返回 `authority: 'advisory-only'`（:144）；无文件/进程/网络/通知模块导入。详见 `spot-checks.md`。
- `src/commands/ready.ts`：71 行 / 4050 B / SHA-256 `cd82cf2b85bb32dcbe15e92bd8c5d861bb89f6341061b450f19a18a201d1c76e`。`parseReadiness`（:35-56）与 `readReady`（:58-71）只做 schema 校验和一次显式本地文件读取；导入仅 `readFileSync, statSync`（:1）。
- `tests/ready.test.ts`：162 行 / 7582 B / SHA-256 `68838535e3d194e78edbaa76a0a8febe1a0389a30974ecd7c172689f418a35c4`。11 个 `test(...)`，纯合成数据与临时目录 CLI 调用。
- `src/cli.ts`（当前）：3796 行 / 181521 B / SHA-256 `e5392a9fc601466a9c9d7ae9d3c6483f6d5119362d0932b1aab14536f9c32fd0`。ready 接线：import `ReadyInputError, readReady`（:2）；`READY_USAGE`（:1451）；`runReady`（:1453-1485）严格 `parseArgs`，要求 `--why` 与非空显式 `--snapshot`，只调用 `readReady` 并输出 JSON/人类可读建议，无效输入退出 2；`case 'ready': return runReady(rest);`（:3643-3644）。
- 其它 required reading 已读回：`AGENTS.md`、`skills/project-flow-auditor/SKILL.md`、`PLAN.md`、`LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md`、`e3e4-readiness-2026-12-23.md`、`src/core/authoring-source-evidence.ts`、`src/commands/check-return.ts`、`docs/engineering/review/审查-PF-E1-CLOSEOUT-01-2026-12-23.md`、旧 evidence `contract.md/positive.md/negative.md/raw/*`、旧夜决定/索引、`PF-STAGE-AUD-11` 包与书。它们只用于范围/格式/出处上下文，不替代旧 task JSON 与当前实跑。

## 5. 限制

- 旧回执原工作树 `/tmp/pf-20261215-worktrees/PF-READY-01` 不是当前工作目录；不能声称复演了当时的运行环境。历史 diff 可通过同仓库 git 对象 `10e10c…`→`ef5384e…` 只读重建（见 `criteria-review.md`）。
- 当前实现文件 `src/core/ready.ts`、`src/commands/ready.ts`、`tests/ready.test.ts` 与旧 manifest 字节一致；当前 `src/cli.ts` 与旧 manifest 不同，已独立读回并用当前 CLI 测试/临时夹具核验。
