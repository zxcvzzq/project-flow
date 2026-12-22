---
title: "PF-STAGE-AUD-02 · 首批三包独立交付审计（AUTHOR-ROLE-02 / EXEC-BRIEF-01 / RECEIPT-HELPER-01）"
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
verified_against: f5b875e048c6954b852a9ed6ef9114367790dccd
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-02/v1
  content_sha256: cbcf1c1d953e87faef91f7af115d65e8893b98e64b4d49ae7d5738f3bea93ecb
---

# PF-STAGE-AUD-02 · 首批三包独立交付审计

**待 lead 审签；未签发、未派工。** 本任务书是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本审计的执行、复核或 gate。本包只做实交付审计，不重做或修改 PF-AUTHOR-ROLE-02、PF-EXEC-BRIEF-01、PF-RECEIPT-HELPER-01。

> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review_level=L3。
> 审计对象是三条本地 branch 上已冻结的最终交付链，不是起草席的观察或 lead 的口头结论。

## 1. 冻结水位与审计对象

| 项目 | 固定值 |
|---|---|
| 仓库（repo.path） | `/Applications/My_everything/dsh/project-flow` |
| 公共基线 S（repo.head） | `f5b875e048c6954b852a9ed6ef9114367790dccd` |
| S 的 tree（repo.tree） | `54f87e6d9e88d213324029007061a04472e82f41` |
| 基线 branch | `main`（起草时 HEAD=S；lead 落位本审计包后 main 可前移，S 仍是唯一固定比较锚点） |
| 本审计包 delivery | `requireCommit=false`、`checkReturn=true`、`base=HEAD` |
| 本审计回执 | `docs/engineering/tasks/交付-PF-STAGE-AUD-02.md` |
| 本审计写集 | `docs/engineering/tasks/交付-PF-STAGE-AUD-02.md`、`docs/engineering/evidence/PF-STAGE-AUD-02/**` |

### 1.1 三包最终 head、tree 与提交链

| 包 | branch / worktree（相对 repo） | final HEAD | final tree |
|---|---|---|---|
| `PF-AUTHOR-ROLE-02` | `pf-author-role-02` / `.worktrees/pf-author-role-02` | `ec9e6a1dc55809c0dcd767359de2620227a0cd6b` | `055a3135c017ec8af25f78f529ea9a95f7111d25` |
| `PF-EXEC-BRIEF-01` | `pf-exec-brief-01` / `.worktrees/pf-exec-brief-01` | `db8466a02b59d7fe80b857d6cbc60bda63cb289a` | `444b26c345723fd7f04aab35d417446dbe65956a` |
| `PF-RECEIPT-HELPER-01` | `pf-receipt-helper-01` / `.worktrees/pf-receipt-helper-01` | `064bdf6c3df76702789da1cf72e8ef7cc283513f` | `821fb99ddf6f32fb7516caaa2535ed0e6b961c02` |

完整提交链（旧→新，均从 S 可达；审核席必须以 `git log --reverse --format='%H %P %s' S..FINAL` 自行验证）：

- `PF-AUTHOR-ROLE-02`：`e6c2f19818ea8702c69fc6eafbaecef264368b89`（实现）→ `f87943df84c2271a1510a49e28ac5f7025b61f57`（回执+证据）→ `ec9e6a1dc55809c0dcd767359de2620227a0cd6b`（lead 全量裁决后仅改 C5/回执）。
- `PF-EXEC-BRIEF-01`：`568b2824357fab000caa68cd1fd53a74f5890494`（实现）→ `1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb`（回执）→ `db8466a02b59d7fe80b857d6cbc60bda63cb289a`（lead 全量裁决后仅改 C5/回执）。
- `PF-RECEIPT-HELPER-01`：`f85df6a96075a0b14463e02c9c55bcf5be6c3382`（实现）→ `6f58062bf32f2073f7a0cbbf8acea71d483114af`（回执/C6）→ `b4044ea326be4ac019893d55369b6b6046ddbed1`（最终全量证据）→ `064bdf6c3df76702789da1cf72e8ef7cc283513f`（lead 全量裁决后仅改 C5/C6/回执）。

### 1.2 其他冻结点

- 三包 task JSON / 任务书位于 S 的 `docs/engineering/tasks/`，是 `authoring.content_sha256` 的绑定对象；最终分支的 task/book 字节必须与 S 相同。
- 三份最终回执 `verified_against` 的起草时读值分别为 `e6c2f19818ea8702c69fc6eafbaecef264368b89`、`568b2824357fab000caa68cd1fd53a74f5890494`、`f85df6a96075a0b14463e02c9c55bcf5be6c3382`；它们不是 final HEAD。审核席记录实际值并检验其可达性/含义，不得拿 final 覆盖该字段。
- 各包 task JSON 的 `authoring.content_sha256` 与任务书 frontmatter 的该值必须相同，并等于当前 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 的复算结果；三包均无 waiver。完整声明值以 S 的两份原文为准，本任务书不另抄，避免把哈希当事实来源。

> 以上是冻结输入/待核陈述。裁判前必须由审核席自己用 git / Node 读回；任何与表中值不符的当前观察写 Findings，不静默改表。

## 2. 必读与读取方式

`PF-STAGE-AUD-02.task.json` 的 `required_reading` 列全。最少读：
- `skills/project-flow-auditor/SKILL.md`（只读、三选一结论、必需节和独立性）、`AGENTS.md`（角色/交付/经验/硬规则）。
- S 上三包各自的 `docs/engineering/tasks/<ID>.task.json` 与 `docs/engineering/tasks/任务书-<ID>.md`；判据原文以 task JSON 为唯一判据。
- 三支 final 的逐包回执、C1–C6 证据目录（`docs/engineering/tasks/交付-<ID>.md`、`docs/engineering/evidence/<ID>/**`）和新增测试文件。三支回执/证据只在相应 worktree 的 final；在 main S 上不存在时不得伪造路径。
- `src/core/authoring-source-evidence.ts`（canonical 联合摘要）、`src/core/task-package.ts`（角色/路径契约）、`src/commands/check-return.ts`（check-return 语义）。
- `/tmp/pf-lead-recheck-<worktree>.log` 及同前缀 `.exit`（见 §6）。

只读优先：可用 `git show FINAL:<path>`、`git -C .worktrees/<name> show ...`、`sed -n`/`grep -n` 只读查看；命令的退出码必须原样取得，不得被管道吞掉。

## 3. 写入边界、交付与只读约束

**唯一允许的写入**：`docs/engineering/tasks/交付-PF-STAGE-AUD-02.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-02/**`。至少写 C1–C5 对应五份证据文件（`chain-integrity.md`、`scope-and-boundaries.md`、`check-return.md`、`criterion-evidence.md`、`full-check-and-verdict.md`），可在同一 evidence 目录下补机器可读附录。

当前 `validateTaskPackageRoleContract` 对 auditor 只允许本任务自己的回执和本任务 evidence 目录；**本任务包/任务书是只读输入，不在 allowed_paths**。把 `docs/engineering/tasks/PF-STAGE-AUD-02.task.json`、`任务书-PF-STAGE-AUD-02.md` 或其它任务文件写进 allowed_paths 会得到 `CROSS_ROLE_WRITE_PATH`/`ROLE_READ_ONLY_PATH`，不要这样做。`forbidden_paths` 已列三包任务/书/回执、旧审计、源码、测试、skills、docs/kit、配置、账本、其它证据等只读对象。

只能写上述审计回执与证据；**不得**改 main、任何 worktree、被审三包、源码、测试、任务包/书、旧证据/回执、配置文件、docs/kit 或账本；不得 `git checkout/reset/stash/commit/push`、`flow gate`、`flow run`、`flow auto run`。不调用真实模型/网络，不新增依赖。

`doc_impact` 仅 note：本审计只新增回执和证据，不改产品/设计文档；不得写 `docs/engineering/experience/GEN-*.md`。审核席自己的回执遵循 `delivery`（`requireCommit=false`、`checkReturn=true`、`base=HEAD`）：写完后在交付用的仓库状态以当时的 `HEAD` 为 base 运行 `check-return --task=... --receipt=... --json` 并保留 exit；绝不能把被审链的 S 当成本审计交付 base。若该命令失败，停在报告里，不修改被审或越权放宽。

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

- `## Review conclusion` 的首行正文必须用 `ACCEPTED ——`、`CHANGES_REQUESTED ——` 或 `BLOCKED ——` 中的一个作为**整体结论**（三选一，不写别的词），并简述理由；紧接着必须分别列出 `PF-AUTHOR-ROLE-02`、`PF-EXEC-BRIEF-01`、`PF-RECEIPT-HELPER-01` 三个包的逐包结论（每个也只能是这三个词之一）。整体聚合：有 BLOCKED→BLOCKED；否则任一 CHANGES_REQUESTED→CHANGES_REQUESTED；全 ACCEPTED→ACCEPTED。不得用整体词掩盖逐包差异，也不得写 `ACCEPTED_WITH_UNVERIFIED` 等合同外结论。
- `## 逐条判据结论`：C1–C5 每行给 met/not met/unverified、事实摘要和 evidence 路径；必须与 Findings/未验证一致。
- `## 变更文件`：只列本审计实际写的 receipt + evidence 文件；`## 验证证据`：给自跑命令、cwd、退出码、关键输出。
- `## Findings`：P0/P1/P2 逐条给 ID、location(`file:line` 或命令)、fact、impact、recommendation；无则 `无`。
- `## 未验证`：逐项写未实际核复的事实、原因、谁应补做；`## 自决记录` / `## 需要人工复核` / `## 需要决定` 无则写明 `无`；`## 派单预算` 如实记本席实际使用的预算/时间，不造 token 或费用数。
- `## 经验系统交付检查`：写对本包注入的 OP-006 的 adopted/not adopted（理由）和 new；`## 本次发现` 无新增写 `无新增`，有新增按六字段 `- field: value` 行式或明确说明无新增；不能只写一句模糊结论。
- `## 独立性记录`：写审核席实际与 builder/lead 的会话/角色分离（能证者列证，不能证者列 `未验证` 交 `## 需要人工复核`）、未参与三包实现/回执的声明、以及审计开始/结束时 `git status --porcelain -uall` 和写入只在 allowed_paths 的实际输出。不得宣称未经证实的同席独立/同模型独立。

## 4. 判据 C1–C5（原文）

判据原文与 task JSON 完全一致；`evidence` 是要求落盘的本审计证据路径。

### C1 — docs/engineering/evidence/PF-STAGE-AUD-02/chain-integrity.md

三链固定锚点、提交图与字节绑定。只用只读 git/Node 命令独立复核：S=f5b875e048c6954b852a9ed6ef9114367790dccd 对象存在且 tree=54f87e6d9e88d213324029007061a04472e82f41；三支 branch 的 final 与 tree 分别为 AUTHOR ec9e6a1dc55809c0dcd767359de2620227a0cd6b / 055a3135c017ec8af25f78f529ea9a95f7111d25；EXEC db8466a02b59d7fe80b857d6cbc60bda63cb289a / 444b26c345723fd7f04aab35d417446dbe65956a；RECEIPT 064bdf6c3df76702789da1cf72e8ef7cc283513f / 821fb99ddf6f32fb7516caaa2535ed0e6b961c02。各 final worktree 的 `git status --porcelain -uall` 为空；`git log --reverse --format='%H %P %s' S..FINAL` 的链与固定表逐项一致（AUTHOR e6c2f19818ea8702c69fc6eafbaecef264368b89→f87943df84c2271a1510a49e28ac5f7025b61f57→ec9e6a1d…；EXEC 568b2824357fab000caa68cd1fd53a74f5890494→1b6b59a0…→db8466a0…；RECEIPT f85df6a96075a0b14463e02c9c55bcf5be6c3382→6f58062bf32f2073f7a0cbbf8acea71d483114af→b4044ea3…→064bdf6c…），S 是每链祖先、各对象存在且为 commit；写清三份最终回执 verified_against 的实值、可达性及其所指提交（不得把非 final 的 verified_against 当 final，也不得用 final 覆盖声明）。对三包 task JSON/book 在 S 与 final 的字节分别求 SHA-256 并确认未变；按当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立重算，与 task.authoring.content_sha256 及书 frontmatter 同值比对（起草时输入 A=3cae4ec6f09aa342949b3c7c3efe0afbc87df39eab778a82d9564aee8121d2ba、B=1f590a20588ae8a3de5383c25a75821eabcba2a2dc1af627a4807f9294799195、C=ecae628b10f090814142dd49cac604b614f720cd8d5b41e99accd173589b79ff，须自行复算），确认无 waiver。对每个 final 用 `git show FINAL:<path>` 与 worktree 读回（至少 task/book、回执、C1–C6 证据与新增测试）记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-02/chain-integrity.md。

### C2 — docs/engineering/evidence/PF-STAGE-AUD-02/scope-and-boundaries.md

范围、allowed_paths/forbidden 与只读边界。逐支在 final 记录完整 `git -c core.quotePath=false diff --name-status --no-renames S..HEAD`、`--stat` 与 `git diff --check S`，逐路径对照该包 task JSON 的 allowed_paths、forbidden_paths、doc_impact 和回执 `## 变更文件`：AUTHOR 的 12 路径、EXEC 的 10 路径、RECEIPT 的 12 路径（数量以实际 diff 为准）必须全在允许域，无未声明/少报/多报/被禁止改动；不得改三包 task/book（S 字节）、src/cli.ts、既有规则/解析器/测试、其它任务/证据/回执/账本、docs/kit、配置、依赖，无异常模式/二进制/重命名。执行 `git diff --check S` 与 `node src/cli.ts task validate --task=docs/engineering/tasks/<ID>.task.json --json`，记录退出码、errors/warnings；读回 worktree clean。核对 doc_impact.update 是否落实（AUTHOR），B/C 的 note 与 diff 是否一致。审核席自己的写集仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-02.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-02/**`；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-02/scope-and-boundaries.md。

### C3 — docs/engineering/evidence/PF-STAGE-AUD-02/check-return.md

被审回执形式与 check-return。逐支在 final worktree cwd 独立执行 `node src/cli.ts check-return --task=docs/engineering/tasks/<ID>.task.json --receipt=docs/engineering/tasks/交付-<ID>.md --base=f5b875e048c6954b852a9ed6ef9114367790dccd --json`，保留原始退出码与完整 JSON 摘要。如实记录 exit（起草时三支均为 exit 0、ok true、errors 0、warnings 0，须实际重跑，不能照抄），任何 warning/error 逐条评估。读回并与 final 实际文件核对：六项 frontmatter、`## 变更文件`（含 CR-12 排除 receipt 的边界）、doc_impact、逐条 C1–C6 结论、`## 未验证`、`## 自决记录`、`## 需要人工复核`、`## 本次发现` 是否齐全且无自相矛盾；核对 verified_against 与 C1 一致；不得把 builder 的 DONE_WITH_UNVERIFIED 写成 builder 自跑全量通过。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链的 S 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-02/check-return.md。

### C4 — docs/engineering/evidence/PF-STAGE-AUD-02/criterion-evidence.md

18 条 C1–C6 证据逐条抽验与三支新增测试。对每包 task JSON 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的文件及实际 diff 逐条读回，产出 3×6 行核对表：声明/定位（file:line）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须实际在各自 worktree cwd 运行 `node --test tests/project-flow-author-skill.test.ts`、`node --test tests/exec-contract.test.ts`、`node --test tests/receipt-helper.test.ts`，逐一记 exit、tests/pass/fail（起草时申报为 4/4、26/26、24/24，审核以实跑为准）；不能只跑一个或只抄回执。抽验至少覆盖：AUTHOR 的角色书 frontmatter/authority 边界、两处入口引用、六步流程/工具表、7 个反例、27 个 checklist 项、C5 首红/全量声明；EXEC 的 6 条 criteria 原文与条件保留、联合摘要/旧摘要/身份/占位/角色拒绝、真实 git runtime、supplement 追加与 drift、26 个测试；RECEIPT 的骨架确定性与占位、section/frontmatter/行号、needs/blocking/六字段、stdout 逐字节偏移、24 个测试。注意 PF-EXEC-BRIEF-01 当前 criteria[].evidence 有偏移（C2→C1.md、C3→C2.md、C4→C3.md、C5→C4.md、C6→C5.md，另有 C6.md 索引），按实际内容判覆盖并记录引用错位/冗余/真实缺口，不按文件名机械判满足。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-02/criterion-evidence.md。

### C5 — docs/engineering/evidence/PF-STAGE-AUD-02/full-check-and-verdict.md

全量检查复核、未验证与逐包裁决。只读核对 npm run check 全量声明：各包 pre-final（全量运行）水位为 AUTHOR f87943df84c2271a1510a49e28ac5f7025b61f57、EXEC 1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb、RECEIPT b4044ea326be4ac019893d55369b6b6046ddbed1；核对各 pre-final→final 的 diff 仅为 AUTHOR C5/回执、EXEC C5/回执、RECEIPT C5/C6/回执，无源码/测试变更。读取 `/tmp/pf-lead-recheck-<worktree>.log` 与同前缀 `.exit`（实际 ls/读回，记录 SHA-256、tail 关键 summary 与 exit 内容），将 tests/pass/fail/duration 与最终回执/C5 声明逐项比对（起草所给：AUTHOR 2004/2004、261277.670166ms；EXEC 2026/2026、279799.085ms；RECEIPT 2024/2024、261820.913583ms；exit 0）。区分 builder 的 workspace-write 下 /bin/ps EPERM 导致 4 个 watchdog 测试失败，与 lead 的 danger-full-access 运行；不得把 lead 代跑写成 builder 自跑，不得把日志核对写成审核席独立重跑（如未重跑，在 `## 未验证` 明记）；日志缺失、不可读、数值或范围不符记未验证/Findings，不得通过；可只读尝试独立重跑，但被拒绝/失败原样记，不改权限、不绕过。最终 `## Review conclusion` 首行整体结论只限 ACCEPTED / CHANGES_REQUESTED / BLOCKED，并必须逐包各列 PF-AUTHOR-ROLE-02、PF-EXEC-BRIEF-01、PF-RECEIPT-HELPER-01 的三选一结论；整体按有 BLOCKED→BLOCKED，否则有 CHANGES_REQUESTED→CHANGES_REQUESTED，否则 ACCEPTED。逐包结论须与 Findings、未验证、逐条判据一致；ACCEPTED 只在每条判据有证据且未验证不推翻结论时用，BLOCKED 仅在缺包/基线/权限不能判断时用，不用 ACCEPTED_WITH_UNVERIFIED 之类词。`## 独立性记录` 记实际只读写入范围、前后 git status 以及可证的席位独立性/不能证者交 `需要人工复核`；全部 output_schema 14 节完整。证据 docs/engineering/evidence/PF-STAGE-AUD-02/full-check-and-verdict.md。

## 5. 计数与验收口径

- 审核席在对应 worktree cwd 实际运行三支新增测试：`node --test tests/project-flow-author-skill.test.ts`、`node --test tests/exec-contract.test.ts`、`node --test tests/receipt-helper.test.ts`。起草时上一次读到的申报分别为 4、26、24 个测试全 pass；`node --test` 的 exit 与 tests/pass/fail 由审核席实际输出记，别仅引用本文。
- C1–C6 是**被审包**的判据，C1–C5 是**本审计**的判据；不要混号。审计 C4 必须覆盖被审三包共 18 条，不能只覆盖抽到的少数几条。
- 数字/哈希的最终值只能以审核席命令输出为准；本任务书或 task JSON 中的起草时声明不是验证。
- 不得为了通过而降低标准：任何未覆盖的必须写 `unverified`，有实质缺陷写 `CHANGES_REQUESTED`，缺基线/权限/材料不能判断写 `BLOCKED`；也不得推断他人结论。

## 6. 全量检查的上下文（lead 给出的待核事实，不是本审计结论）

lead 告知的待核事实：
- 三个 builder 子会话一直是 workspace-write，`/bin/ps` EPERM 会使 4 个 `tests/c2-native-observer.test.ts` watchdog 测试失败；这是 sandbox 权限解释，需在最终回执/C5 证据中核对，不能当成源码失败或用它掩盖别的问题。
- lead 的 shell 在 DSH danger-full-access 下，在各自 worktree 的下列 pre-final HEAD 逐个代跑 `npm run check`，均 exit 0：

| 包 | 运行 HEAD（pre-final） | tests / pass / fail | duration_ms | 日志与 exit |
|---|---|---|---|---|
| `PF-AUTHOR-ROLE-02` | `f87943df84c2271a1510a49e28ac5f7025b61f57` | 2004 / 2004 / 0 | 261277.670166 | `/tmp/pf-lead-recheck-pf-author-role-02.log`；同前缀 `.exit` |
| `PF-EXEC-BRIEF-01` | `1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb` | 2026 / 2026 / 0 | 279799.085 | `/tmp/pf-lead-recheck-pf-exec-brief-01.log`；同前缀 `.exit` |
| `PF-RECEIPT-HELPER-01` | `b4044ea326be4ac019893d55369b6b6046ddbed1` | 2024 / 2024 / 0 | 261820.913583 | `/tmp/pf-lead-recheck-pf-receipt-helper-01.log`；同前缀 `.exit` |

- lead 说全量之后各 worktree 只提交了证据/回执：A 仅 C5/回执，B 仅 C5/回执，C 仅 C5/C6/回执。C5 要求审核席用实际 `git diff --name-status` 核这个范围，读日志与 `.exit`，并将数值、退出、运行 HEAD 与 final 的关系逐项对照。
- 三支 final 的 worktree clean、lead 代跑 check-return 为 exit0 且 0 errors 0 warnings；仍需审核席在 final 自行重跑 check-return（C3）并记录。
- 审核席不一定能重跑全量（只读/时间/权限），**不得**因此直接在结论写通过；只需按 C5 核验已有日志并明确其可证范围，独立重跑未做就写 `未验证`。若日志缺失/不可读或与最终声明不符，记未验证/Findings，不可编造。

## 7. 非目标、红线与停止点

完整的 `non_goals` 和 `red_lines` 见 task JSON；执行时至少遵守：
- 只写 §3 的审计回执与证据；不修实现、不改被审、不补证据、不做 gate/commit/push/auto run、不接触真实模型/网络/远端。
- 所有判断自己跑/读回，保留命令、cwd、退出码和 file:line/完整 OID；退出码不能被管道吞掉。
- 无材料/权限/基线、或读不到必要文件：停，写 `BLOCKED` + 未验证并告诉 lead；不得绕过权限或修改文件来获得通过。
- 发现代码/证据/声明缺陷只记 Findings 和建议，不越权修复；不使用 `ACCEPTED_WITH_UNVERIFIED`。
- 起草席是 Astra；审核席必须与 lead、三个 builder 不是同一执行会话，独立性的事实与限制写进 `## 独立性记录`，最终裁定由 lead 负责。
- `## 本次发现` 若没有新经验写 `无新增`；不要改经验账本、通用经验、docs/kit 或其他证据。

## 8. 完成后交给 lead 的事实

完成时，回执最后一节和最终答复应说明：三支 final 是否与 §1 冻结值一致、5 条判据的 met/unmet/unverified、逐包结论、已写文件与各自的 SHA-256、自跑命令与退出码、未能独立验证的项目。审核结论只供 lead 审阅，不代替 lead 的正式验收、签发或发布。

