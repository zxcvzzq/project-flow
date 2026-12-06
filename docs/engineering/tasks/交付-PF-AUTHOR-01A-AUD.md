---
title: 交付记录 · PF-AUTHOR-01A-AUD 独立审计
doc_type: delivery_receipt
status: AUDITED
owner: grok-47-audit-exec
last_verified: 2026-12-07
verified_against: c5bf15897989602c8ae9e890906010ae7659a66d
---

# PF-AUTHOR-01A-AUD 独立审计回执

## Review conclusion

ACCEPTED

C1 至 C6 都有本次审计自己跑出的命令与退出码。F1 是专用 hint 未出现，不改变判据。

## 一句话结果

ACCEPTED

authoring 的形状与语义、三入口副作用、旧包逐字节、质量门与范围均由独立复跑成立。缺原件核验与摘要重算属于 PF-AUTHOR-01B，记在未验证，不改变本批结论。

## 变更文件

- `docs/engineering/tasks/PF-AUTHOR-01A-AUD.task.json`
- `docs/engineering/tasks/任务书-PF-AUTHOR-01A-AUD.md`
- `docs/engineering/tasks/交付-PF-AUTHOR-01A-AUD.md`
- `docs/engineering/evidence/PF-AUTHOR-01A-AUD/**`

上面四条覆盖 c5bf158...HEAD 里已提交的任务包与任务书、本回执，以及证据目录下的未跟踪文件。check-return 统计 actual 时排除回执自身，因此回执这一条只产生警告。

## 逐条判据结论

Criterion coverage。判定对象是交付 `c5bf15897989602c8ae9e890906010ae7659a66d`，基线是 `86355cf6047f263029885c90751f7a0d10668735`。复跑目录是 `/tmp/pf-author-01a-aud.JhAa8sBx`，`FLOW_HOME` 与 `TMPDIR` 都在该目录下。本回执不把 builder 回执或 builder 自测日志当作证据。

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 达成 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/negative-matrix.md`；`docs/engineering/evidence/PF-AUTHOR-01A-AUD/shared-assertion.md` |
| C2 | 达成 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/side-effects.md`；`docs/engineering/evidence/PF-AUTHOR-01A-AUD/isolation.md` |
| C3 | 达成 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/legacy-bytes.md` |
| C4 | 达成 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/quality.md`；`docs/engineering/evidence/PF-AUTHOR-01A-AUD/raw/quality/` |
| C5 | 达成 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/scope.md` |
| C6 | 达成 | 本回执十节与 `docs/engineering/evidence/PF-AUTHOR-01A-AUD/check-return.log` |

C1。交付副本上独立跑了 27 个坏例与 3 个干净例。坏例 CLI 退出码均为 2，stdout 为 0 字节，stderr 无应用堆栈，点名字段与 `parseTaskPackageJson` 一致。覆盖非对象、seat 非 Astra 且无 waiver、substitute 不等于 seat、waiver 缺字段或类型错、output_ref 段数不为三、含 `..` 或绝对路径或 NUL、第二段不等于包 id、第三段不等于 v 加 plan_version、缺 plan_version 或该值非正整数、content_sha256 非 64 位小写十六进制、authoring 先于 experience 与 allowed_paths 报错、以及 `requireDeclaration=true` 时缺 authoring。干净例为 Astra 无 waiver、非 Astra 且 waiver.substitute 逐字等于 seat、Astra 附带 substitute 为其他值的 waiver。G01 的文件 SHA-256 为 `5cf67ac7b0cd754c6107294c3e7e6c3a5ab7c35efd9a7ed032b642c0256e5aef`，与包内摘要不同，命令仍通过，说明只核形状。`assertAuthoringDeclaration` 与 `validateAuthoring` 只定义在 `src/core/authoring.ts:153` 与 `src/core/authoring.ts:195`。解析器在 `src/core/task-package.ts:523` 调用 `validateAuthoring`。brief、dispatch、run 分别在 `src/commands/brief.ts:267`、`src/commands/dispatch.ts:372`、`src/commands/run.ts:454` 调用同一个函数。`src/core/brief.ts:305` 只抄字段。`src/commands/run.ts:447` 在没有封本快照时再解析一次，仍走同一解析器。

C2。坏 seat 包下，brief 与 dispatch 的直接调用抛 `BriefInputError` / `DispatchInputError`，字段为 `authoring.seat`；新建 `--out` 不出现，已有哨兵 SHA-256 仍为 `c916f0d1d3e50b3a17b8050566ec6c80c752bbcc3eccf8ea63dc1fe218626b18`。run 的直接调用、CLI 与 `--dry-run` 都抛或打印 `RunInputError` 路径上的同一字段，CLI 退出码 2，假执行器标记文件不存在，隔离目录与 `FLOW_HOME` 都没有台账。主仓 `agent-runs.jsonl` 与 `quota.jsonl` 的 SHA-256 在探针前后相同。消息点名任务 `AUD-MATRIX` 与字段，无堆栈。

C3。flat、legacy 与 `docs/engineering/tasks/DOGFOOD-01.task.json` 都不含 authoring。基线与交付的 brief、dispatch 各六对 stdout、六对 stderr 与六对退出码逐字节相同。允许差异：无。观察到的产品差异：无。

C4。干净交付副本里，`npm run typecheck` 退出码 0；`tests/authoring.test.ts` 为 14/14；其余四个定向文件为 127/127；`npm run check` 为 71 个测试文件、1214/1214，失败 0，跳过 0；`npm run docs:check` 退出码 0；两道 `git diff --check` 退出码 0。副本前后 `git status` 为空。`node_modules` 经符号链接接到 `/Applications/My_everything/dsh/project-flow/node_modules`。

C5。`86355cf..c5bf158` 的 name-status 为 22 个路径，全部落在 PF-AUTHOR-01A 允许集内。forbidden 路径差异为空。`tests/` 只有新增行，检索 `.skip`、`.only`、`test.todo`、`it.skip`、`describe.skip` 无命中。`src/cli.ts` 无差异。`docs/DESIGN.md:965` 与 builder 回执写的是不读原件、不重算摘要，没有「01A 已核验原件」或「已重算内容摘要」。

C6。本回执含任务书规定的十节，front matter 六字段齐全。结论写在 `## 一句话结果` 首行。先失败后通过的两对记录在验证证据。check-return 的实测输出写在同节后绿与 `docs/engineering/evidence/PF-AUTHOR-01A-AUD/check-return.log`。

## 验证证据

### 产品探针，先红后绿

先红。同一探针要求 brief 退出码 2、点名 `authoring.seat`、stdout 为空且无堆栈。基线 `86355cf6047f263029885c90751f7a0d10668735` 上该探针进程 exit 1。当时 brief 自身退出码为 0，stdout 3841 字节，是任务书。原件：`docs/engineering/evidence/PF-AUTHOR-01A-AUD/raw/probe/probe-base.exit`、`docs/engineering/evidence/PF-AUTHOR-01A-AUD/raw/probe/base.stdout`、`docs/engineering/evidence/PF-AUTHOR-01A-AUD/raw/probe/base.stderr`。

后绿。同一探针在 `c5bf15897989602c8ae9e890906010ae7659a66d` 上进程 exit 0。brief 退出码为 2，stdout 0 字节，产品行是 `brief: Invalid task package: Task package "AUD-MATRIX" field authoring.seat must be "Astra" or be covered by authoring.waiver.substitute (got "nobody").`，无应用堆栈。原件：`docs/engineering/evidence/PF-AUTHOR-01A-AUD/raw/probe/probe-delivery.exit`、`docs/engineering/evidence/PF-AUTHOR-01A-AUD/raw/probe/delivery.stderr`。

### check-return，先红后绿

先红。不完整回执（缺 C1 至 C6，也没有先红后绿记录）执行：

```text
node src/cli.ts check-return --task=docs/engineering/tasks/PF-AUTHOR-01A-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-AUTHOR-01A-AUD.md --base=c5bf15897989602c8ae9e890906010ae7659a66d
```

进程 exit 1。stdout 全文在 `docs/engineering/evidence/PF-AUTHOR-01A-AUD/raw/quality/check-return-red.log`。关键行：CR-02 对 C1、C2、C3、C4、C5、C6 各一条，CR-06 一条，合计 errors=7 warnings=1。stderr 另有执行器环境的 Node `NO_COLOR`/`FORCE_COLOR` 警告，不是 check-return 正文。

后绿。同一命令对着本回执重跑，环境去掉 `NO_COLOR` 与 `FORCE_COLOR`。进程 exit 0。stdout 如下，stderr 为空。全文在 `docs/engineering/evidence/PF-AUTHOR-01A-AUD/check-return.log`。

```text
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-AUTHOR-01A-AUD.md` (docs/engineering/tasks/交付-PF-AUTHOR-01A-AUD.md:28) (fix: Remove that path from ## 变更文件, or confirm whether --base points at the intended starting point)
errors=0 warnings=1
CR-03 (evidence grading) and CR-10 (separate advice from conclusion) are not in v0.1; a human samples for them.
```

这条 CR-12 警告是回执路径被声明、又被 check-return 从 actual 中排除。errors=0。

### 其余命令

工作目录除质量门与旧包比对写明为副本外，check-return 在主仓执行。质量门环境去掉了 `NO_COLOR` 与 `FORCE_COLOR`。

| 判据 | 命令 | 退出码 | 原件 |
|---|---|---|---|
| C1 | 交付副本 `node src/cli.ts brief --task=<矩阵 JSON>`，外加 `parseTaskPackageJson` / `assertAuthoringDeclaration` | 坏例 2；干净例 0；B25 为函数抛错 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/negative-matrix.md` |
| C2 | 交付副本 brief、dispatch、run 的直接调用与 CLI；run 另加 `--dry-run` | 2 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/side-effects.md` |
| C3 | 两个副本上对三个无 authoring 包跑 brief 与 dispatch，再 `cmp` | 六对都是 0 对 0，字节相同 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/legacy-bytes.md` |
| C4 | 交付副本 `npm run typecheck`；`node --test tests/authoring.test.ts`；四个定向文件；`npm run check`；`npm run docs:check`；`git diff --check` | 全部 0；1214 通过 / 0 失败 / 0 跳过 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/quality.md` |
| C5 | `git diff --name-status 86355cf c5bf158` 与 forbidden 路径、`tests/` numstat | 范围命令退出码 0，forbidden 差异为空 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/scope.md` |
| C6 | 见本节先红与后绿 | 先 1，后见后绿日志 | `docs/engineering/evidence/PF-AUTHOR-01A-AUD/check-return.log` |

主仓台账在写入证据前的 SHA-256：`agent-runs.jsonl` 为 `a155313b75223489ec66023f4426e7eb30694b74d4b62d150ed864d278f5239d`（437 字节），`quota.jsonl` 为 `f0cb90c2b5be6a69345c43124e82adb4adb7f422f40c5ac6940c24e2d8626b27`（353 字节）。隔离记录见 `docs/engineering/evidence/PF-AUTHOR-01A-AUD/isolation.md`。

## Findings

F1。严重度 P2。位置：`src/commands/brief.ts:276`、`src/commands/dispatch.ts:381`、`src/commands/run.ts:474`。事实：坏 authoring 先被 `src/core/task-package.ts:523` 收成 `TaskPackageError`，brief 在 `src/commands/brief.ts:253` 以通用 hint 抛 `BriefInputError`。dispatch 在到达 `src/commands/dispatch.ts:372` 之前就沿用该错误。run 在 `src/commands/run.ts:468` 先接住 `DispatchInputError`。三处 authoring 专用 hint 这次没有出现在 stderr。影响：操作者看到的是通用任务包 hint，同时仍能看到任务 id 与 `authoring.seat`，stdout 为空，文件与台账未写。建议：后续若要让专用 hint 出现，需在解析失败路径改用该句；本项不构成 C1 或 C2 未达成。

无 P0。无 P1。

## 未验证

- 起草原件导出、重算 `content_sha256`、命令级强制拒绝缺 authoring：本次没有执行。它们属于 PF-AUTHOR-01B，不是本批已排除项。完成人：PF-AUTHOR-01B。
- `requireDeclaration=true` 只在纯函数 B25 上执行。三个命令传入的是 false。CLI 强制拒绝缺声明本次未接入，也未当作已接入来验收。完成人：PF-AUTHOR-01B。
- B14 的 `C:` 与 B15 的 NUL 是在 Darwin arm64 上对字符串的拒绝。没有在 Windows 上跑 CLI。不改变本批结论。若要补，由后续跨系统复跑完成。
- 未运行 flow gate。本包禁止 gate。完成人：不在本审计内。
- 本审计不是 `flow run`，没有向 `agent-runs.jsonl` 追加本席记录。禁止写主仓台账。完成人：若 lead 需要运行记录，由主会话另记，不回写本仓库台账。

以上各项不影响 C1 至 C6 的结论。

## 自决记录

- `## 变更文件` 列入两个已在 `c5bf158...HEAD` 中的任务文件、证据目录通配，以及本回执。CR-12 的 actual 含已提交差异与未跟踪证据，且排除回执自身。
- brief 与 dispatch 没有 `--dry-run`。对它们核的是直接函数与 CLI。run 核了直接调用、CLI 与 `--dry-run`。`--dry-run` 在 brief/dispatch 上是 Unknown option，退出码 2，这是用法错误，不记为 authoring 缺陷。
- G01 的文件哈希由审计席计算，用来观察实现接受了与文件哈希不同的 `content_sha256`。这不是产品重算摘要。
- 第一次 `npm run check` 因同时设置 `NO_COLOR` 与 `FORCE_COLOR` 退出码 1。该日志已被干净重跑覆盖，不作为产品失败。正式结果是退出码 0 的那一次。
- 矩阵脚本对 `authoring.waiver.*` 的字段正则少截了一层。B06、B07、B08 以 stderr 原文为准，产品退出码 2 且点名完整字段。
- 任务包 `requireCommit` 为 true。本席按只读审计边界不 commit、不 push、不 gate。
- 经验检索无候选，不新建 `docs/engineering/experience/GEN-PF-AUTHOR-01A-AUD.md`。

## 需要人工复核

本席是 Grok 4.7，回执 owner 写 `grok-47-audit-exec`。审计任务包的起草席是 MiniMax M4 via CodeBuddy。本席没有实现 PF-AUTHOR-01A。本次不是 `flow run`，主仓台账没有本审计的一行。lead 可核对执行模型不是起草席。这不构成实现利益冲突。

## 经验系统交付检查

未采用（无候选）。任务包经验记录写明 `lesson suggest` 的 entries 为空，operator、项目台账与通用库都无匹配，未注入候选。无新增。

## 本次发现

无新增

## 需要决定

无
