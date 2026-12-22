---
title: "PF-STAGE-AUD-03 · 第二波四包独立交付审计（TOKEN-02 / BUDGET-GATE-01 / RUN-EVIDENCE-01 / RUN-CONTINUE-01）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: auditor
owner: independent-auditor
reviewer: lead
risk: L3
review_level: L3
read_only: true
plan_version: 1
last_verified: 2026-12-22
verified_against: 1e8f2db8b210d851b3f1fec68984d0da6196a7fe
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-03/v1
  content_sha256: c2efd6fe1eee36759347d8eb563956f34bd84314028e29afda4129ffe0671394
---

# PF-STAGE-AUD-03 · 第二波四包独立交付审计

**待 lead 审签；未签发、未派工。** 本任务书是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本审计的执行、复核或 gate。本包只做实交付审计，不重做或修改 PF-TOKEN-02、PF-BUDGET-GATE-01、PF-RUN-EVIDENCE-01、PF-RUN-CONTINUE-01。

> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review_level=L3。
> 审计对象是四条本地 branch 上已冻结的最终交付链，不是起草席的观察或 lead 的口头结论。

## 1. 冻结水位与审计对象

| 项目 | 固定值 |
|---|---|
| 仓库（repo.path） | `/Applications/My_everything/dsh/project-flow` |
| 公共基线 S2（repo.head） | `1e8f2db8b210d851b3f1fec68984d0da6196a7fe` |
| S2 的 tree（repo.tree） | `508b8160544aac151275327bc4dffee1d756671b` |
| 基线 branch | `main`（起草时 HEAD=S2；lead 落位本审计包后 main 可前移，S2 仍是唯一固定比较锚点） |
| 本审计包 delivery | `requireCommit=false`、`checkReturn=true`、`base=HEAD` |
| 本审计回执 | `docs/engineering/tasks/交付-PF-STAGE-AUD-03.md` |
| 本审计写集 | `docs/engineering/tasks/交付-PF-STAGE-AUD-03.md`、`docs/engineering/evidence/PF-STAGE-AUD-03/**` |

### 1.1 四包最终 head、tree 与提交链

| 包 | branch / worktree（相对 repo） | final HEAD | final tree |
|---|---|---|---|
| `PF-TOKEN-02` | `pf-token-02` / `.worktrees/pf-token-02` | `cd794ce31f694797e17503005efc161a2f0d41d7` | `fb768581935748325355c5c6ef832400e55beb8e` |
| `PF-BUDGET-GATE-01` | `pf-budget-gate-01` / `.worktrees/pf-budget-gate-01` | `14ca0accd93a21eca9cefc546242c05f848b6c47` | `07c03410171c5fbbe92bc9b853d076ab5cb13f06` |
| `PF-RUN-EVIDENCE-01` | `pf-run-evidence-01` / `.worktrees/pf-run-evidence-01` | `dd43935a557af1cf999707c924c5b84a5210b810` | `bbee44a295e56a28ddb3a3628d2549105676ac03` |
| `PF-RUN-CONTINUE-01` | `pf-run-continue-01` / `.worktrees/pf-run-continue-01` | `1920a1e0e8fd801fe8cf6348e3addae1828014f3` | `5541a689f86b4e9cd447a6f0a4128da9f8532483` |

完整提交链（旧→新，均从 S2 可达；审核席必须以 `git log --reverse --format="%H %P %s" S2..FINAL` 自行验证）：

- `PF-TOKEN-02`：`52d236303036db1e1ac64f283c62c77794fa526f`（实现+tests+证据）→ `9402dd476fd30b8977f7514b47fd29753665fbc4`（回执）→ `cd794ce31f694797e17503005efc161a2f0d41d7`（lead 全量结果最小更新）。
- `PF-BUDGET-GATE-01`：`63f4c0e1452446d4e9514ea874b1b5ffa540753f`（实现+tests+证据）→ `9c7502646297edcda5d54b681ef64328aa102274`（证据/回执）→ `14ca0accd93a21eca9cefc546242c05f848b6c47`（lead 结果更新）。
- `PF-RUN-EVIDENCE-01`：`52f87961b216516f52760cd87acf5768c1811475`（实现+tests+C1–C5）→ `97e6677f89a48d68fae1644381bed016b963aae7`（C6+回执）→ `db4453f91906570c1c95d18d1cd94dafb3ea1814`（check-return 记录）→ `dd43935a557af1cf999707c924c5b84a5210b810`（lead 结果更新）。
- `PF-RUN-CONTINUE-01`：`cf89ba85ccb04005f604f6a0d47148e1ff32ec2f`（实现+tests+证据）→ `f4790ba05615cdc33b4dfc55cfa4f12af8f913fe`（证据/回执）→ `1920a1e0e8fd801fe8cf6348e3addae1828014f3`（lead 结果更新+去 CR-12 warning）。

### 1.2 其他冻结点

四包 task JSON / 任务书位于 S2 的 `docs/engineering/tasks/`，是 `authoring.content_sha256` 的绑定对象；最终分支的 task/book 字节必须与 S2 相同。
四包 task JSON 的 `repo.head=128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4`（tree `96cdc056b565c9fa64d6a49949adb0f1d5eb4432`）是作者观察 H（上一波结束时的 main），**不是 S2**；`diff`、`check-return --base`、祖先判定一律用 S2。
四份最终回执 `verified_against` 的起草时读值分别为 `52d236303036db1e1ac64f283c62c77794fa526f`、`63f4c0e1452446d4e9514ea874b1b5ffa540753f`、`52f87961b216516f52760cd87acf5768c1811475`、`cf89ba85ccb04005f604f6a0d47148e1ff32ec2f`；它们不是 final HEAD。审核席记录实际值并检验其可达性/含义，不得拿 final 覆盖该字段。
各包 task JSON 的 `authoring.content_sha256` 与任务书 frontmatter 的该值必须相同，并等于当前 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 的复算结果；四包均无 waiver。完整声明值以 S2 的两份原文为准，本任务书不另抄，避免把哈希当事实来源。

## 2. 必读与读取方式

`PF-STAGE-AUD-03.task.json` 的 `required_reading` 列全。最少读：
- `skills/project-flow-auditor/SKILL.md`（只读、三选一结论、必需节和独立性）、`AGENTS.md`（角色/交付/经验/硬规则）。
- S2 上四包各自的 `docs/engineering/tasks/<ID>.task.json` 与 `docs/engineering/tasks/任务书-<ID>.md`；判据原文以 task JSON 为唯一判据。
- 四支 final 的逐包回执、C1–C6 证据目录（`docs/engineering/tasks/交付-<ID>.md`、`docs/engineering/evidence/<ID>/**`）和新增测试文件。四支回执/证据只在相应 worktree final；在 main S2 上不存在时不得伪造路径。
- `src/core/authoring-source-evidence.ts`（canonical 联合摘要）、`src/core/task-package.ts`（角色/路径契约）、`src/commands/check-return.ts`（check-return 语义）。
- 四包实际实现 `src/core/{role-view,budget-gate,run-evidence,run-continue}.ts` 与 `tests/{role-view,budget-gate,run-evidence,run-continue}.test.ts`（在相应 worktree final）。
- `/tmp/pf-lead-recheck-<worktree>.log` 及同前缀 `.exit`（见 §6）。

只读优先：可用 `git show FINAL:<path>`、`git -C .worktrees/<name> show ...`、`grep -n` 只读查看；命令的退出码必须原样取得，不得被管道吞掉。
本审计是第二波四包，参考 `PF-STAGE-AUD-02` 的 task/book/回执/evidence 结构；不能把旧审计结论当本审计证据。

## 3. 写入边界、交付与只读约束

**唯一允许的写入**：`docs/engineering/tasks/交付-PF-STAGE-AUD-03.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-03/**`。至少写 C1–C5 对应五份证据文件（`chain-integrity.md`、`scope-and-boundaries.md`、`check-return.md`、`criterion-evidence.md`、`full-check-and-verdict.md`），可在同一 evidence 目录下补机器可读附录。
当前 `validateTaskPackageRoleContract` 对 auditor 只允许本任务自己的回执和本任务 evidence 目录；**本任务包/任务书是只读输入，不在 allowed_paths**。把 `docs/engineering/tasks/PF-STAGE-AUD-03.task.json`、`任务书-PF-STAGE-AUD-03.md` 或其它任务文件写进 allowed_paths 会得到 `CROSS_ROLE_WRITE_PATH`/`ROLE_READ_ONLY_PATH`，不要这样做。`forbidden_paths` 已列四包任务/书/回执、上一审计、源码、测试、skills、docs/kit、配置、账本、其它证据等只读对象。
只能写上述审计回执与证据；**不得**改 main、任何 worktree、被审四包、源码、测试、任务包/书、旧证据/回执、配置文件、docs/kit 或账本；不得 `git checkout/reset/stash/commit/push`、`flow gate`、`flow run`、`flow auto run`。不调用真实模型/网络，不新增依赖。
`doc_impact` 仅 note：本审计只新增回执和证据，不改产品/设计文档；不得写 `docs/engineering/experience/GEN-*.md`。审核席自己的回执遵循 `delivery`（`requireCommit=false`、`checkReturn=true`、`base=HEAD`）：写完后在交付用的仓库状态以当时的 `HEAD` 为 base 运行 `check-return --task=... --receipt=... --json` 并保留 exit；绝不能把被审链的 S2 当成本审计交付 base。若该命令失败，停在报告里，不修改被审或越权放宽。

### 3.1 审核回执必需结构

回执 frontmatter 至少含 `title`、`doc_type: delivery_receipt`、`status: AUDITED`、`owner`（实际审核席标识）、`last_verified`、`verified_against`（实际核对的完整对象 OID）。正文必须含以下 14 个二级标题（与 task JSON `output_schema.sections` 一致，单个不漏；无内容写 `无`/`无新增`）：

```text
## Review conclusion
## 一句话结果
## 逐条判据结论
## 变更文件
## 验证证据
## Findings
## 派单预算
## 未验证
## 自决记录
## 需要人工复核
## 经验系统交付检查
## 本次发现
## 需要决定
## 独立性记录
```

- `## Review conclusion` 的首行正文必须用 `ACCEPTED ——`、`CHANGES_REQUESTED ——` 或 `BLOCKED ——` 中的一个作为**整体结论**（三选一，不写别的词），并简述理由；紧接着必须分别列出 `PF-TOKEN-02`、`PF-BUDGET-GATE-01`、`PF-RUN-EVIDENCE-01`、`PF-RUN-CONTINUE-01` 四个包的逐包结论（每个也只能是这三个词之一）。整体聚合：有 BLOCKED→BLOCKED；否则任一 CHANGES_REQUESTED→CHANGES_REQUESTED；全 ACCEPTED→ACCEPTED。不得用整体词掩盖逐包差异，也不得写 `ACCEPTED_WITH_UNVERIFIED` 等合同外结论。
- `## 逐条判据结论`：C1–C5 每行给 met/not met/unverified、事实摘要和 evidence 路径；必须与 Findings/未验证一致。
- `## 变更文件`：只列本审计实际写的 receipt + evidence 文件；`## 验证证据`：给自跑命令、cwd、退出码、关键输出。
- `## Findings`：P0/P1/P2 逐条给 ID、location(`file:line` 或命令)、fact、impact、recommendation；无则 `无`。
- `## 未验证`：逐项写未实际核复的事实、原因、谁应补做；`## 自决记录` / `## 需要人工复核` / `## 需要决定` 无则写明 `无`；`## 派单预算` 如实记本席实际使用的预算/时间，不造 token 或费用数。
- `## 经验系统交付检查`：写对本包注入的 OP-006、OP-008、OP-009 的 adopted/not adopted（理由）和 new；`## 本次发现` 无新增写 `无新增`，有新增按六字段 `- field: value` 行式或明确说明无新增；不能只写一句模糊结论。
- `## 独立性记录`：写审核席实际与 builder/lead 的会话/角色分离（能证者列证，不能证者列 `未验证` 交 `## 需要人工复核`）、未参与四包实现/回执的声明、以及审计开始/结束时 `git status --porcelain -uall` 和写入只在 allowed_paths 的实际输出。不得宣称未经证实的同席独立/同模型独立。

## 4. 判据 C1–C5（原文）

判据原文与 task JSON 完全一致；`evidence` 是要求落盘的本审计证据路径。

### C1 — docs/engineering/evidence/PF-STAGE-AUD-03/chain-integrity.md

四链固定锚点、提交图与字节绑定。只用只读 git/Node 命令独立复核：S2=1e8f2db8b210d851b3f1fec68984d0da6196a7fe 对象存在且 tree=508b8160544aac151275327bc4dffee1d756671b；四支 branch 的 final 与 tree 分别为 TOKEN cd794ce31f694797e17503005efc161a2f0d41d7 / fb768581935748325355c5c6ef832400e55beb8e；BUDGET 14ca0accd93a21eca9cefc546242c05f848b6c47 / 07c03410171c5fbbe92bc9b853d076ab5cb13f06；EVIDENCE dd43935a557af1cf999707c924c5b84a5210b810 / bbee44a295e56a28ddb3a3628d2549105676ac03；CONTINUE 1920a1e0e8fd801fe8cf6348e3addae1828014f3 / 5541a689f86b4e9cd447a6f0a4128da9f8532483。各 final worktree 的 `git status --porcelain -uall` 为空；`git log --reverse --format="%H %P %s" S2..FINAL` 的链与固定表逐项一致（TOKEN 52d236303036db1e1ac64f283c62c77794fa526f→9402dd476fd30b8977f7514b47fd29753665fbc4→cd794ce3…；BUDGET 63f4c0e1452446d4e9514ea874b1b5ffa540753f→9c7502646297edcda5d54b681ef64328aa102274→14ca0acc…；EVIDENCE 52f87961b216516f52760cd87acf5768c1811475→97e6677f89a48d68fae1644381bed016b963aae7→db4453f91906570c1c95d18d1cd94dafb3ea1814→dd43935a…；CONTINUE cf89ba85ccb04005f604f6a0d47148e1ff32ec2f→f4790ba05615cdc33b4dfc55cfa4f12af8f913fe→1920a1e0…），S2 是每链祖先、各对象存在且为 commit；写清四份最终回执 verified_against 的实值（TOKEN 52d23630…、BUDGET 63f4c0e1…、EVIDENCE 52f87961…、CONTINUE cf89ba85…）是否可达及所指提交；这些不是 final HEAD，不得用 final 覆盖声明。对四包 task JSON/book 在 S2 与 final 的字节分别求 SHA-256 并确认未变；按当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立重算，与 task.authoring.content_sha256 及书 frontmatter 同值比对（起草时 TOKEN=b54ea601a9e188316cc3219a3b5bf341ed1c5b1d78143821d6fec5b0818934ec、BUDGET=f4651ee18b88d60d42857818a286c3363f4b107b97d36d55edd808e2456bc01c、EVIDENCE=797354fbbcfd91c081a4a25e64549a703e625b11ccbf6ecf922f1eef25836bfa、CONTINUE=45ec8fb01e44a17a0b0a53674951a1e8bad855aaf6bc0dc32ce02fdd6fec2418，须自行复算），确认无 waiver。对每个 final 用 `git show FINAL:<path>` 与 worktree 读回（至少 task/book、回执、C1–C6 证据与新增测试）记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。注意四包 task JSON 的 repo.head=128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4（tree 96cdc056b565c9fa64d6a49949adb0f1d5eb4432）是作者观察 H，不是本审计的 S2；不得用 H 挡 S2 diff。证据 `docs/engineering/evidence/PF-STAGE-AUD-03/chain-integrity.md`。

### C2 — docs/engineering/evidence/PF-STAGE-AUD-03/scope-and-boundaries.md

范围、allowed_paths/forbidden 与只读边界。逐支在 final 记录完整 `git -c core.quotePath=false diff --name-status --no-renames S2..HEAD`、`--stat` 与 `git diff --check S2`，逐路径对照该包 task JSON 的 allowed_paths、forbidden_paths、doc_impact 和回执 `## 变更文件`：TOKEN 10 路径、BUDGET 17 路径、EVIDENCE 10 路径、CONTINUE 10 路径（数量以实际 diff 为准）必须全在允许域，无未声明/少报/多报/被禁止改动；不得改四包 task/book（S2 字节）、src/cli.ts、既有规则/解析器/测试、其它任务/证据/回执/账本、docs/kit、配置、依赖，无异常模式/二进制/重命名。执行 `git diff --check S2` 与 `node src/cli.ts task validate --task=docs/engineering/tasks/<ID>.task.json --json`，记录退出码、errors/warnings；读回 worktree clean。核对 doc_impact：四包均为 note（说明不更新既有文档）与实际 diff 一致；没有 update 路径遗漏。审核席自己的写集仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-03.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-03/**`；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 `docs/engineering/evidence/PF-STAGE-AUD-03/scope-and-boundaries.md`。

### C3 — docs/engineering/evidence/PF-STAGE-AUD-03/check-return.md

被审回执形式与 check-return。逐支在 final worktree cwd 独立执行 `node src/cli.ts check-return --task=docs/engineering/tasks/<ID>.task.json --receipt=docs/engineering/tasks/交付-<ID>.md --base=1e8f2db8b210d851b3f1fec68984d0da6196a7fe --json`，保留原始退出码与完整 JSON 摘要。如实记录 exit（lead 刚回报四支均 exit 0、0 errors、0 warnings，审核仍须逐支实跑，不能照抄），任何 warning/error 逐条评估。读回并与 final 实际文件核对：六项 frontmatter、`## 变更文件`（含 CR-12 排除 receipt 的边界）、doc_impact、逐条 C1–C6 结论、`## 未验证`、`## 自决记录`、`## 需要人工复核`、`## 本次发现` 是否齐全且无自相矛盾；核对 verified_against 与 C1 一致；不得把 builder 的 DONE_WITH_UNVERIFIED 写成 builder 自跑全量通过。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链的 S2 当成本审计交付 base。证据 `docs/engineering/evidence/PF-STAGE-AUD-03/check-return.md`。

### C4 — docs/engineering/evidence/PF-STAGE-AUD-03/criterion-evidence.md

24 条 C1–C6 证据逐条抽验与四支新增测试。对每包 task JSON 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的文件及实际 diff 逐条读回，产出 4×6 行核对表：声明/定位（file:line）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须实际在各自 worktree cwd 运行 `node --test tests/role-view.test.ts`、`node --test tests/budget-gate.test.ts`、`node --test tests/run-evidence.test.ts`、`node --test tests/run-continue.test.ts`，逐一记 exit、tests/pass/fail（起草时申报为 30/30、37/37、33/33、42/42，审核以实跑为准）；不能只跑一个或只抄回执。抽验至少覆盖：TOKEN 的四角色同合同、无损哨兵、只 planning 摘要拒绝、逐字节 drift、CLI 0/1/2 与 overwrite；BUDGET 的显式 cap/无默认、单 active 预留、complete+usage 才实结/缺则最坏、超额标记、JSONL replay/lock/fsync/并发/损坏；RUN-EVIDENCE 的唯一 label/一次 seal、七类 raw 与 manifest 重算、真实 git diff 对 allowed/forbidden、temp/toolPermissions observation-only、success/failure/unknown 与派生分析；RUN-CONTINUE 的 runner 现状/边界实读、十类分类、仅明确截断+同 session+未触帽才 continue、累计不重置、错误立即停及只读 decide CLI。注意 RUN-EVIDENCE 的封存锁先后顺序（OP-009 的经验）要核到实现/测试，不能只看测试通过数；criteria.evidence 是否错位/覆盖充分按内容判，不按文件名机械判。不得改文件修复；发现缺陷照 Findings 记。证据 `docs/engineering/evidence/PF-STAGE-AUD-03/criterion-evidence.md`。

### C5 — docs/engineering/evidence/PF-STAGE-AUD-03/full-check-and-verdict.md

全量检查复核、未验证与逐包裁决。只读核对 npm run check 全量声明：四包 pre-final（全量运行）水位为 TOKEN 9402dd476fd30b8977f7514b47fd29753665fbc4、BUDGET 9c7502646297edcda5d54b681ef64328aa102274、EVIDENCE db4453f91906570c1c95d18d1cd94dafb3ea1814、CONTINUE f4790ba05615cdc33b4dfc55cfa4f12af8f913fe；核对各 pre-final→final 的 diff 仅为该包的 `docs/engineering/evidence/<ID>/C5.md` 与 `docs/engineering/tasks/交付-<ID>.md` 两路径（TOKEN cd794ce3…、BUDGET 14ca0acc…、EVIDENCE dd43935a…、CONTINUE 1920a1e0…），无源码/测试改动（以实际 diff 为准）。读取 `/tmp/pf-lead-recheck-pf-token-02.log`/`.exit`、`/tmp/pf-lead-recheck-pf-budget-gate-01.log`/`.exit`、`/tmp/pf-lead-recheck-pf-run-evidence-01.log`/`.exit`、`/tmp/pf-lead-recheck-pf-run-continue-01.log`/`.exit`（实际 ls/读回，记录 SHA-256、tail 关键 summary 与 exit 内容），将 tests/pass/fail/duration 与最终回执/C5 声明逐项比对（起草时读回：TOKEN 2084/2084/0、293693.984ms；BUDGET 2091/2091/0、270091.398583ms；EVIDENCE 2087/2087/0、264181.963292ms；CONTINUE 2096/2096/0、263501.110583ms；exit 均 0，均 cancelled 0/skipped 0/todo 0）。区分 builder 的 workspace-write / 并发全量失败及被终止与 lead 独立全权限逐支复跑：早期共享主机 load>200 时 managed-job-cli M2/M4、perf P1、run timeout 等时序/性能失败，lead 终止并发后逐支独占复跑 exit 0；审核席须独立看证据、不把并发失败当代码问题，不得把 lead 代跑写成 builder 自跑，也不得把日志核对写成审核席独立重跑；如未重跑，在 `## 未验证` 明记。日志缺失、不可读、数值或范围不符记未验证/Findings，不得通过；可只读尝试独立重跑，但被拒绝/失败原样记，不改权限、不绕。最终 `## Review conclusion` 首行整体结论只限 ACCEPTED / CHANGES_REQUESTED / BLOCKED，并必须逐包各列 PF-TOKEN-02、PF-BUDGET-GATE-01、PF-RUN-EVIDENCE-01、PF-RUN-CONTINUE-01 的三选一结论；整体按有 BLOCKED→BLOCKED，否则有 CHANGES_REQUESTED→CHANGES_REQUESTED，否则 ACCEPTED。逐包结论须与 Findings、未验证、逐条判据一致；ACCEPTED 只在每条判据有证据且未验证不推翻结论时用，不用 ACCEPTED_WITH_UNVERIFIED 之类词。`## 独立性记录` 记实际只读写入范围、前后 git status 以及可证的席位独立性/不能证者交 `需要人工复核`；全部 output_schema 14 节完整。证据 `docs/engineering/evidence/PF-STAGE-AUD-03/full-check-and-verdict.md`。

## 5. 计数与验收口径

- 审核席在对应 worktree cwd 实际运行四支新增测试：`node --test tests/role-view.test.ts`、`node --test tests/budget-gate.test.ts`、`node --test tests/run-evidence.test.ts`、`node --test tests/run-continue.test.ts`。起草时上一次读到的申报分别为 30、37、33、42 个测试全 pass；`node --test` 的 exit 与 tests/pass/fail 由审核席实际输出记，别仅引用本文。
- C1–C6 是**被审包**的判据，C1–C5 是**本审计**的判据；不要混号。审计 C4 必须覆盖被审四包共 24 条，不能只覆盖抽到的少数几条。
- 数字/哈希的最终值只能以审核席命令输出为准；本任务书或 task JSON 中的起草时声明不是验证。
- 不得为了通过而降低标准：任何未覆盖的必须写 `unverified`，有实质缺陷写 `CHANGES_REQUESTED`，缺基线/权限/材料不能判断写 `BLOCKED`；也不得推断他人结论。

## 6. 全量检查的上下文（lead 给出的待核事实，不是本审计结论）

lead 告知的待核事实：
- 四支 builder 的早期全量在共享主机上并发（load > 200）时出现 managed-job-cli M2/M4、perf.test P1、run.test 等时序/性能/超时失败；lead 终止并发进程组后改为逐支独占、全权限、无重复进程复跑，全部 exit 0，失败未重现。这不等于代码或测试已被证明无问题；审核席要按 C5 自己核日志与范围。
- lead 的 shell 在 DSH danger-full-access 下，在各自 worktree 的下列 pre-final HEAD 逐个代跑 `npm run check`，均 exit 0；这些不是 builder 自跑，也不是本审计席独立重跑：

| 包 | 运行 HEAD（pre-final） | tests / pass / fail | duration_ms | 日志与 exit |
|---|---|---|---|---|
| `PF-TOKEN-02` | `9402dd476fd30b8977f7514b47fd29753665fbc4` | 2084 / 2084 / 0 | 293693.984 | `/tmp/pf-lead-recheck-pf-token-02.log`；同前缀 `.exit` |
| `PF-BUDGET-GATE-01` | `9c7502646297edcda5d54b681ef64328aa102274` | 2091 / 2091 / 0 | 270091.398583 | `/tmp/pf-lead-recheck-pf-budget-gate-01.log`；同前缀 `.exit` |
| `PF-RUN-EVIDENCE-01` | `db4453f91906570c1c95d18d1cd94dafb3ea1814` | 2087 / 2087 / 0 | 264181.963292 | `/tmp/pf-lead-recheck-pf-run-evidence-01.log`；同前缀 `.exit` |
| `PF-RUN-CONTINUE-01` | `f4790ba05615cdc33b4dfc55cfa4f12af8f913fe` | 2096 / 2096 / 0 | 263501.110583 | `/tmp/pf-lead-recheck-pf-run-continue-01.log`；同前缀 `.exit` |

以上四个测试汇总的 `cancelled`、`skipped`、`todo` 均为 0；`.exit` 均为 `0`。作者起草时从 `/tmp` 读到的四个日志 SHA-256 依次为 `7609da5aaf3249bff1a465c6f6d3f4e8a641d63ea2bfc6149abe0ee81d59c284`、`86f79d82ad682ccf0eaba3a2780aeacbbd0ec7e2d0d1c7b75d32eb8275ec6c89`、`1079e1a9ba2f88eefe8f34204c98d705d63952bf9dcc4877cdcee1668b4fb078`、`dd1408e9f72af62fedcb213a1170eccefafed63d6d6021ab1a75c01f56976262`，仅为待核输入，审核席须自己 `ls`/`shasum` 读回。
- lead 说全量之后各 worktree 只提交了证据/回执的最小更新：四支均只改该包的 `docs/engineering/evidence/<ID>/C5.md` 与 `docs/engineering/tasks/交付-<ID>.md`（2 路径），无源码/测试改动。C5 要求审核席用实际 `git diff --name-status` 核这个范围，读日志与 `.exit`，并将数值、退出、运行 HEAD 与 final 的关系逐项对照。
- 四支 final 的 worktree clean、lead 刚重跑四支 `check-return --base S2` 均 exit 0、0 errors、0 warnings；仍需审核席在 final 自行重跑 check-return（C3）并记录。
- 审核席不一定能重跑全量（只读/时间/权限），**不得**因此直接在结论写通过；只需按 C5 核验已有日志并明确其可证范围，独立重跑未做就写 `未验证`。若日志缺失/不可读或与最终声明不符，记未验证/Findings，不可编造。

## 7. 非目标、红线与停止点

完整的 `non_goals` 和 `red_lines` 见 task JSON；执行时至少遵守：
- 只写 §3 的审计回执与证据；不修实现、不改被审、不补证据、不做 gate/commit/push/auto run、不接触真实模型/网络/远端。
- 所有判断自己跑/读回，保留命令、cwd、退出码和 file:line/完整 OID；退出码不能被管道吞掉。
- 无材料/权限/基线、或读不到必要文件：停，写 `BLOCKED` + 未验证并告诉 lead；不得绕过权限或修改文件来获得通过。
- 发现代码/证据/声明缺陷只记 Findings 和建议，不越权修复；不使用 `ACCEPTED_WITH_UNVERIFIED`。
- 起草席是 Astra；审核席必须与 lead、四个 builder 不是同一执行会话，独立性的事实与限制写进 `## 独立性记录`，最终裁定由 lead 负责。
- `## 本次发现` 若没有新经验写 `无新增`；不要改经验账本、通用经验、docs/kit 或其他证据。

## 8. 已完成/Astra 的经验线索（待审核席验证，不是结论）

本审计任务书注入的经验候选（来自实际 `lesson suggest`）见 task JSON `experience`；审核席记录采纳/不采纳/新增。
经验搜索记录：2026-12-22 在本仓 cwd 实际运行只读三源：`node src/cli.ts lesson suggest --include-kit --role=auditor --tag=<审计|独立|证据|哈希|交付|复核|门禁|测试|回执|校验|预算|续写> --limit=5 --json`。命中：独立→L-001；证据→OP-006；交付→OP-006；门禁→OP-008；测试→OP-003、OP-008、OP-009、L-001；回执→OP-006、L-002；校验→OP-002、OP-006、OP-009；续写→OP-007。审计/哈希/复核/预算无命中。operator.state=ok（9 条），project 来源返回 L-001/L-002，kit.state=unavailable（通用经验目录不存在，未检索，不能写“无匹配”）。注入 OP-006、OP-008、OP-009；其余 rejected；added=[]，未写账本/kit/GEN。

## 9. 完成后交给 lead 的事实

完成时，回执最后一节和最终答复应说明：四支 final 是否与 §1 冻结值一致、5 条判据的 met/unmet/unverified、逐包结论、已写文件与各自 SHA-256、自跑命令与退出码、未能独立验证的项目。审核结论只供 lead 审阅，不代替 lead 的正式验收、签发或发布。
