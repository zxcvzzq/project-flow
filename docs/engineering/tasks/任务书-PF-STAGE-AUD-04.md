---
title: "PF-STAGE-AUD-04 · PF-E1-FOUR-ENTRY-01 E1-A 独立交付审计"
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
last_verified: 2026-12-23
verified_against: 90bc811cef164a1ec2b49f194d9e4b87fae34c64
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-04/v1
  content_sha256: 2edcc9341fbe9c80076b51deac620c65cc67d03fa4725048da111d9caaf76318
---

# PF-STAGE-AUD-04 · PF-E1-FOUR-ENTRY-01（E1-A）独立交付审计

**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本次审计执行、复核或 gate。本包只审计 E1-A 的 `PF-E1-FOUR-ENTRY-01` 一个包，不重做或修改它，也不代表完整 E1 已收口。

> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review_level=L3。
> 审计对象是本地 branch `pf-e1-four-entry-01` 上已冻结的 E1-A 交付链（I→D），不是作者观察、builder 自报或 lead 的口头结论。

## 1. 冻结水位与审计对象

| 项目 | 固定值 |
|---|---|
| 仓库（repo.path） | `/Applications/My_everything/dsh/project-flow` |
| 公共基线 S3（repo.head） | `90bc811cef164a1ec2b49f194d9e4b87fae34c64` |
| S3 tree（repo.tree） | `57be611f5a123b63412788102b21eb8c640be92e` |
| 基线 branch | `main`（起草时 HEAD=S3；lead 落位本审计包后 main 可前移，S3 仍是唯一固定比较锚点） |
| 被审 branch / worktree | `pf-e1-four-entry-01` / `.worktrees/pf-e1-four-entry-01` |
| 实现提交 I | `91073294f0454e08817bce2e90bae15cc0fe4755` |
| final D | `5fe580ea3c87d4b4cd52a19873b0c0747d91fa04` |
| final tree | `b60f2dfa0399516fa71125cc627ac5db5b981689` |
| 本审计包 delivery | `requireCommit=false`、`checkReturn=true`、`base=HEAD` |
| 本审计回执 | `docs/engineering/tasks/交付-PF-STAGE-AUD-04.md` |
| 本审计写集 | `docs/engineering/tasks/交付-PF-STAGE-AUD-04.md`、`docs/engineering/evidence/PF-STAGE-AUD-04/**` |

### 1.1 唯一提交链与待核声明

- 唯一链（旧→新，必须由 `git log --reverse --format='%H %P %s' S3..FINAL` 独立确认）：`90bc811cef164a1ec2b49f194d9e4b87fae34c64`（S3，task/book setup）→ `91073294f0454e08817bce2e90bae15cc0fe4755`（I，实现/测试/证据）→ `5fe580ea3c87d4b4cd52a19873b0c0747d91fa04`（D，回执）。S3 是祖先，I/D 对象存在且为 commit，worktree clean。
- final 回执 frontmatter `verified_against` 的实值为 `91073294f0454e08817bce2e90bae15cc0fe4755`（I），不是 final D。审核席必须核可达性及含义，不得用 final 覆盖该字段。
- 该包 task JSON 内的 `repo.head`/`repo.tree` 是作者观察 H：`2f4b30a05359e3a2e5bcbe9f9e15f894bfb8315c` / `400e17f984824fac729f6833cf9fca66205f75d7`。**H 不是 S3**；作者的 H 不能用于 `git diff`/`check-return --base`，也不能把 H 当 setup。
- `PF-E1-FOUR-ENTRY-01.task.json` 与 `任务书-PF-E1-FOUR-ENTRY-01.md` 在 S3 与 D 的字节必须相同；当前 `canonicalAuthoringTaskBookDigest(taskRaw,bookRaw)` 复算必须与 task `authoring.content_sha256` 及任务书 frontmatter 唯一声明相等（起草时读得 `10817ed508410309d002878ae3f73bd5a59a8003d2ae03be7324013fd173d492`，以独立复算为准）；seat=Astra、output_ref=`astra-01/PF-E1-FOUR-ENTRY-01/v1`、无 waiver。
- final D 声称 `status=READY_FOR_REVIEW`、owner=builder，只代表 builder 交付待审，不是已通过。实际 `git diff S3..D` 应 18 路径（2 个新增 src、5 个修改 src、1 个新增 test、3 个修改 test、6 个 C1–C6 evidence、1 份回执），以审核席实际 diff 为准。
- 以上都是**待核输入**，不是审计结论。当前任何观察不符写 Findings；不得静默改定值。

## 2. 必读与读取方式

`PF-STAGE-AUD-04.task.json` 的 `required_reading` 列全；至少读：
- `skills/project-flow-auditor/SKILL.md`、`AGENTS.md`、`.scratch/next-phase-20261222/lead/LEAD-DECISION-E1-A.md`、`.scratch/next-phase-20261222/astra/e1-inventory.md`。
- S3 中被审 task JSON/任务书（唯一判据）、final D 的交付回执与 C1–C6 证据目录；final 的源码/测试（`git show D:<path>` 或 worktree 只读）。
- `src/core/e1-admission.ts`、`src/commands/e1-admission.ts` 与四个入口改动（`brief.ts`、`dispatch.ts`、`run.ts`、`managed-job.ts`、`cli.ts`）、新增 `tests/e1-four-entry.test.ts`、三份既有测试修改，以及 `src/core/authoring*.ts`、`task-package.ts`、`contract-seal.ts`、`exec-contract.ts`、`auto.ts`、`plugin/mcp-server.mjs` 的只读对照。
- lead 的 `/tmp/pf-lead-recheck-pf-e1-four-entry-01.log` 与 `.exit`（见 C5）；作者判据里给出的数字/hash 都是待核，不直接照抄。
- 可只读读 `.worktrees/pf-e1-four-entry-01` 的 final；不要修改它、不要 checkout/reset/stash、不要让测试改动它的 tracked 文件。命令退出码须原样取得。

## 3. 写入边界、交付与只读约束

**唯一允许的写入**：`docs/engineering/tasks/交付-PF-STAGE-AUD-04.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-04/**`。至少写 C1–C5 的五份证据：`chain-integrity.md`、`scope-and-boundaries.md`、`check-return.md`、`criterion-evidence.md`、`full-check-and-verdict.md`（同目录可附机器可读附录）。
当前 `validateTaskPackageRoleContract` 对 auditor 只允许自己 receipt 与 evidence 目录；**本审计 task JSON/任务书不在 allowed_paths**，放入 allowed 会得到 `CROSS_ROLE_WRITE_PATH`/`ROLE_READ_ONLY_PATH`。task/book 是只读输入。
**不得**改 main、任何 worktree、被审 E1-A 的 task/book/源码/测试/回执/证据、旧任务/账本/配置；不得 `git checkout/reset/stash/commit/push`、`flow gate`、`flow run`、`flow auto run`；不调用真实模型/网络、不新增依赖。
`doc_impact` 仅 note：本审计只新增回执和证据，不改产品/设计文档；不得写 `docs/engineering/experience/GEN-*.md` 或账本。
审核席自己的回执按 `delivery={requireCommit:false,checkReturn:true,base:HEAD}`：写完后在当前交付状态的 `HEAD` 为 base 运行 check-return，并保留 exit；**不要用被审链 S3 代替本审计的交付 base**。若失败如实报告，不移除被审材料、不放宽判据。

### 3.1 审核回执必需结构

frontmatter 至少含 `title`、`doc_type: delivery_receipt`、`status: AUDITED`、`owner`（实际审核席标识）、`last_verified`、`verified_against`（实际核对完整对象 OID）。正文必须含下列 14 个二级标题（task JSON `output_schema.sections` 同序，一个不少；无内容写 `无`/`无新增`）：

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

- 本审计只审一个包 `PF-E1-FOUR-ENTRY-01`：`## Review conclusion` 首行只能是 `ACCEPTED ——`、`CHANGES_REQUESTED ——`、`BLOCKED ——` 之一，并说明该单包理由；不写 `ACCEPTED_WITH_UNVERIFIED` 等合同外词。**E1-A 通过不等于完整 E1 收口**；完整 E1 仍 BLOCKED（真实模型/宿主/信任根/owner 签发/E1-B 不在本包）。
- `## 逐条判据结论`：C1–C5 每行给 met/not met/unverified、事实摘要和 evidence 路径，必须与 Findings/未验证一致。
- `## Findings`：P0/P1/P2 逐条给 ID、location（file:line 或命令）、fact、impact、recommendation；无则 `无`。`## 未验证`：逐项写未独立核复的事实、原因、谁补做；`## 自决记录`/`## 需要人工复核`/`## 需要决定` 无则写 `无`。
- `## 派单预算` 如实写实际用时/预算口径，不造 token/费用。`## 经验系统交付检查` 报表内 OP-006、OP-008、L-001 的 adopted/not adopted 及 new，无新增写 `无新增`。
- `## 独立性记录`：写审核席与 builder/lead 的会话/角色分离（可证者写证据、不能证者列未验证交人工复核）、未参与被审实现/回执的声明、开始/结束 `git status --porcelain -uall` 和实际写入只在 allowed_paths 的输出。

## 4. 判据 C1–C5（原文，与 task JSON 一致）

- **C1** 单链固定锚点、提交图与字节绑定。只用只读 git/Node 命令独立复核：S3=90bc811cef164a1ec2b49f194d9e4b87fae34c64 对象存在且 tree=57be611f5a123b63412788102b21eb8c640be92e；branch pf-e1-four-entry-01 的 final D=5fe580ea3c87d4b4cd52a19873b0c0747d91fa04，tree=b60f2dfa0399516fa71125cc627ac5db5b981689；链为 I=91073294f0454e08817bce2e90bae15cc0fe4755 → D=5fe580ea…，`git log --reverse --format='%H %P %s' S3..FINAL` 与固定表逐项一致，S3 是祖先，I/D 对象存在且为 commit，worktree `git status --porcelain -uall` 为空。写出 final 回执 `verified_against` 的实值：91073294f0454e08817bce2e90bae15cc0fe4755（I），核可达且不得把 D 或 final 当该字段。明确区分作者观察 H：该包 task JSON 的 repo.head=2f4b30a05359e3a2e5bcbe9f9e15f894bfb8315c、repo.tree=400e17f984824fac729f6833cf9fca66205f75d7，均不是 S3，不得拿 H 代替 S3 做 diff/check-return。对 PF-E1-FOUR-ENTRY-01.task.json 和任务书在 S3 与 final 的字节分别求 SHA-256 并确认相同；用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 10817ed508410309d002878ae3f73bd5a59a8003d2ae03be7324013fd173d492，须自行复算），确认 seat=Astra、output_ref=astra-01/PF-E1-FOUR-ENTRY-01/v1、无 waiver。对每个 final 用 `git show FINAL:<path>` 与 worktree 读回（至少 task/book、回执、C1–C6 证据、新增测试）记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-04/chain-integrity.md。

- **C2** 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 `git -c core.quotePath=false diff --name-status --no-renames S3..HEAD`、`--stat` 与 `git diff --check S3`：实际应 18 路径，恰为新增 `src/core/e1-admission.ts`、`src/commands/e1-admission.ts`、`tests/e1-four-entry.test.ts`、六个 `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C<?>.md` 和回执，修改 `src/cli.ts`、`src/commands/brief.ts`、`src/commands/dispatch.ts`、`src/commands/managed-job.ts`、`src/commands/run.ts` 以及 `tests/brief.test.ts`、`tests/dispatch.test.ts`、`tests/run.test.ts`（数量/清单以实际 diff 为准），逐路径对照该包 task JSON 的 allowed_paths/forbidden_paths 与 doc_impact，不得有未声明/少报/多报或禁止改动，无异常模式/二进制/重命名且无新依赖。特别核 18 路径都在该包 allowed_paths 内、没有改 task/book（S3 字节）、旧 E1/二波 core、其它任务/证据/回执/账本、skills、docs/kit、配置；核对 doc_impact 的 note 与实际 diff/回执是否一致。执行 `git diff --check S3` 与 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json --json`，记录退出码、errors/warnings；读回 worktree clean。审核席自己的写集仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-04.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-04/**`；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-04/scope-and-boundaries.md。

- **C3** 被审回执形式与 check-return。在 final worktree cwd 独立执行 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md --base=90bc811cef164a1ec2b49f194d9e4b87fae34c64 --json`，保留原始退出码与完整 JSON 摘要。如实记录 exit（lead 起草时重跑为 exit 0、errors 0、warnings 0，须实际重跑，不能照抄），任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 六项（status=READY_FOR_REVIEW、owner、last_verified 2026-12-23、verified_against=91073294… 等），`## 变更文件`（按 CR-12 排除回执自身的边界核对 17 条与走查）、doc_impact、逐条 C1–C6 结论、`## 未验证`、`## 自决记录`、`## 需要人工复核`、`## 需要决定`、`## 本次发现` 是否齐全且无自相矛盾；核对 verified_against 与 C1 一致；不得把 builder 的 READY_FOR_REVIEW 写成已被审计通过。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链的 S3 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-04/check-return.md。

- **C4** 被审包 6 条 C1–C6 逐条抽验与四文件定向测试。对 PF-E1-FOUR-ENTRY-01.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须实际在 final worktree cwd 运行 `node --test tests/e1-four-entry.test.ts`（起草时申报 26/26）与 `node --test tests/e1-four-entry.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts`（申报 135/135），逐一记 exit、tests/pass/fail/skipped/todo；不能只跑一个或只抄回执。抽验至少覆盖：四入口真实调用点、三个别名（auto next→generateBrief、model explain dryRun→runTask、MCP flow_brief→CLI brief；MCP 只测同 argv，不要求真实 DSH host；auto next 合法正例的 branch 限制和缺书拒绝的事实说明）；共享 `decideE1Admission`/`captureE1Admission` 无 entry 分支、无 I/O/缓存且四入口一错同码；单次 task/book 快照、双摘要同时相等、缺/坏书/CRLF/waiver/legacy 政策；旧 `dispatch_contract` seal 与 canonical 两向独立、`exec-contract` 未接入；拒绝先于 --out/stdout/runId/ledger/stateDir/worktree/process；三份既有 authoring 测试只补合法夹具且未弱化旧断言。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-04/criterion-evidence.md。

- **C5** 全量检查复核、未验证与单包三选一裁决。只读核对全量声明：builder 回执 `交付-PF-E1-FOUR-ENTRY-01.md:58` 自报 `npm run check` exit 0、tests 2222/pass 2222/fail 0/cancelled 0/skipped 0/todo 0、duration_ms 275272.485042，且无 /bin/ps watchdog 失败；回执未给 builder 全量的日志/exit 文件路径，这些只能写为 builder 自报，不能写成审计已核原始日志或亲自复跑。lead 在 final worktree 独占、DSH danger-full-access 下复跑（lead 消息），读 `/tmp/pf-lead-recheck-pf-e1-four-entry-01.log` 与同前缀 `.exit`（实际 ls/读回，记录 SHA-256 与 tail summary）：起草时实读 exit 0、tests 2222/pass 2222/fail 0/cancelled 0/skipped 0/todo 0、duration_ms 271736.960417；日志 278704 B sha256 27feb09b5959a9f58756783db553469ca267d4da5ecf0e04c9741d45f246d12a，exit 2 B sha256 9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa（均须自行重算）。核对 I→D 的 diff 仅为 6 份 C1–C6 证据与回执共 7 路径、无 src/test 变更，以说明全量结果覆盖 final 范围。区分 builder 自报、lead 独占代跑与审核席自己的读回/测试；不把 lead 代跑写成 builder 自跑，也不把日志核对写成审核席已独立重跑 npm run check；不要求审计重跑全量，若自愿只可独占并原样记。日志缺失、不可读、数值或范围不符记未验证/Findings，不得通过。本审计只审 PF-E1-FOUR-ENTRY-01 单包：`## Review conclusion` 首行只能三选一 ACCEPTED / CHANGES_REQUESTED / BLOCKED，给出该包理由，并写清 E1-A 通过不等于完整 E1 收口（E1 仍 BLOCKED，真实模型/宿主/信任根/owner 签发/E1-B 不在本包）；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致；不得 ACCEPTED_WITH_UNVERIFIED。`## 独立性记录` 记实际只读写入范围、前后 git status 与可证/不能证的席位独立性；output_schema 14 节完整。证据 docs/engineering/evidence/PF-STAGE-AUD-04/full-check-and-verdict.md。

## 5. 必须读取的来源（`required_reading`）

- `skills/project-flow-auditor/SKILL.md` — auditor 只读职责、三选一结论与回执必需节
- `AGENTS.md` — 仓库角色、路径、交付、经验、硬规则
- `docs/engineering/plans/PF-FIXED-LAYOUT.md` — E1 仍 BLOCKED 的背景与四入口旧预检上下文
- `.scratch/next-phase-20261222/lead/LEAD-DECISION-E1-A.md` — lead 冻结 E1-A 四入口名单、legacy 政策与边界
- `.scratch/next-phase-20261222/astra/e1-inventory.md` — E1 四入口只读清点（仅设计输入，不是审计结论）
- `docs/engineering/tasks/PF-STAGE-AUD-03.task.json` — 此前独立审计任务格式
- `docs/engineering/tasks/任务书-PF-STAGE-AUD-03.md` — 此前独立审计任务书格式
- `docs/engineering/tasks/交付-PF-STAGE-AUD-03.md` — 此前独立审计回执格式
- `docs/engineering/evidence/PF-STAGE-AUD-03/**` — 此前独立审计证据结构
- `docs/engineering/tasks/PF-STAGE-AUD-02.task.json` — 首批独立审计格式参照
- `docs/engineering/tasks/任务书-PF-STAGE-AUD-02.md` — 首批独立审计任务书格式参照
- `docs/engineering/tasks/交付-PF-STAGE-AUD-02.md` — 首批独立审计回执格式参照
- `docs/engineering/evidence/PF-STAGE-AUD-02/**` — 首批独立审计证据参照
- `docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json` — 被审任务包（唯一机器判据，S3 原文）
- `docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md` — 被审任务书（S3 原文）
- `docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md` — 被审 final 回执
- `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**` — 被审六条 C1–C6 证据与附件
- `src/core/e1-admission.ts` — 新增共享纯准入（最终 worktree/D）
- `src/commands/e1-admission.ts` — 新增单次 task/book 快照 loader（最终 worktree/D）
- `src/commands/brief.ts` — 被改：brief 入口与共享快照接入
- `src/commands/dispatch.ts` — 被改：dispatch 入口与旧 seal 保持独立
- `src/commands/run.ts` — 被改：run 前台接入与快照传递
- `src/commands/managed-job.ts` — 被改：managed 入口接入
- `src/cli.ts` — 被改：四入口与 --book 传递
- `tests/e1-four-entry.test.ts` — 被审新增测试（26 项）
- `tests/brief.test.ts` — 被审修改的既有 authoring 正例夹具
- `tests/dispatch.test.ts` — 被审修改的既有 authoring 正例夹具
- `tests/run.test.ts` — 被审修改的既有 authoring 正例夹具
- `src/core/authoring.ts` — 既有 authoring shape/语义，接受准入必须复用
- `src/core/authoring-source-evidence.ts` — canonicalAuthoringTaskBookDigest 与 planning-only 区别
- `src/core/task-package.ts` — task 解析与 allowed/forbidden 语义
- `src/commands/check-return.ts` — check-return 合同（审计席和 builder 用）
- `src/core/contract-seal.ts` — 旧 dispatch_contract seal 校验语义
- `src/core/exec-contract.ts` — 新 exec-contract；只读对照，本 E1-A 不得接入/混同
- `src/commands/auto.ts` — auto next→generateBrief 别名调用点
- `plugin/mcp-server.mjs` — MCP flow_brief→CLI brief 的 argv 映射
- `src/core/brief.ts` — renderBrief/render 前解析与别名共享的纯函数
- `/tmp/pf-lead-recheck-pf-e1-four-entry-01.log` — lead 对 E1-A final 的独占全量日志（独立读回）
- `/tmp/pf-lead-recheck-pf-e1-four-entry-01.exit` — lead 全量 exit 文件（实际内容 0）

## 6. 停止点与硬红线

- 发现基线/S3/对象/任务书/哈希不符、缺包、权限不足或无法复算 → 停下记 BLOCKED、Findings 或未验证并报 lead，不自行补证据、不改判据。
- 不得修改被审 task/book/源码/测试/证据、main 或 worktree；不得 checkout/reset/stash/commit/push/gate；只能写本审计回执和 evidence。
- 不得把 builder 的 `npm run check` 自报（无日志路径）写成已核原始日志；不得把 lead 独占全权限代跑写成 builder 自跑或审核席独立重跑；若自行尝试全量只可独占运行并原样记录结果/权限错误。
- 不把 E1-A 单包结论扩大成完整 E1 收口；E1-A 之外的真实模型、网络、宿主、E1 信任根、owner 签发/E1-B 全不在本包，不得声称已验。
- 不得伪造、涂改、漏掉失败；不把未找到/不可读写成已排除；不在代码里修缺陷。

## 7. 经验、文档影响与交付

2026-12-23 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=auditor --tag=<审计|独立|证据|哈希|交付|复核|门禁|测试|回执|校验|准入|合同|快照> --limit=5 --json`。命中：独立→L-001；证据/交付→OP-006；门禁→OP-008；测试→OP-003、OP-008、OP-009、L-001；回执→OP-006、L-002；校验→OP-002、OP-006、OP-009；快照→OP-009；审计/哈希/复核/准入/合同无命中。operator.state=ok（9 条），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。注入 OP-006、OP-008、L-001；其余 rejected；added=[]，未改账本/kit/GEN。

- 采纳 OP-006（operator; tag 证据）：C2/C3 要把被审 task 的 doc_impact、实际 diff 与回执 `## 变更文件` 逐路径核对，不能只看声明存在。
- 采纳 OP-008（operator; tag 门禁）：C5 要区分 builder 自报、lead 独占全权限复跑与审计读回，并核 2222/2222 与 135/135 的数值边界。
- 采纳 L-001（project; tag 独立）：本审计要核同一失败 task/book 经四入口是否得到同码，以及四个入口是否共享纯函数而非复制条件分支。

- OP-002：新增非阻断 warning 的 stderr 消费者属于实现侧；本审计只读。
- OP-003：不安装 git hook；linked worktree hook 路径不属本审计动作。
- OP-009：临时锁/封存顺序属 PF-RUN-EVIDENCE-01 实现；本审计只读 E1-A，不修改封存流程。
- L-002：共享纯函数接受 unknown 是候选实现做法；本审计只读复核，不写实现。

- `added: []`；不改 operator/project 账本、docs/kit 或历史证据。
- doc_impact：只新增本审计任务的回执与证据文件，不改产品/设计文档、既有任务包、任务书、回执、证据或经验账本。
- 回执：`docs/engineering/tasks/交付-PF-STAGE-AUD-04.md`，十四个必需二级标题全，顺序见 §3.1；逐条 C1–C5 给命令、退出码、关键输出、证据路径；未验证写清。
- delivery：requireCommit=false，checkReturn=true，base=HEAD（审核席回执 check-return 用当前交付 base，不是 S3）；不 push、不 gate。
- estimate：60 分钟 primary + 20 分钟 extension，confidence=medium；calls=null、tokens=null。只是起草估算，不是新增调用/预算/花费授权。

## 8. 自检命令（只用于作者草案校验，不是审计执行）

- `node src/cli.ts task validate --task=.scratch/next-phase-20261222/astra/audit-04/PF-STAGE-AUD-04.task.json --json`
- `node src/cli.ts brief --task=.scratch/next-phase-20261222/astra/audit-04/PF-STAGE-AUD-04.task.json --out=/tmp/audit04-brief-check.md --force`
- 审核席实际验收仍按 task JSON；以上作者只读自检不是审计取证。
