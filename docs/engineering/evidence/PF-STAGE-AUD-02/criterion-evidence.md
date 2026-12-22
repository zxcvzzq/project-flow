# PF-STAGE-AUD-02 · C4 18 条判据逐条抽验与三支新增测试证据

- 审计日期：2026-12-22；审计席：auditor-stage-02。
- 输入：三包 task JSON 的 C1–C6 原文、三份最终回执、三包 criterion.evidence 指向的全部证据文件、三支 final diff、新增源码/测试。以下“声明与定位”指被审包自身的文件和行；“本席复验”是本席在对应 final worktree cwd 实际运行的命令或读回。未修改任何被审文件。
- 本轮实际 exit / tests / pass / fail（均在各自 worktree cwd 运行 `node --test <file>; echo __EXIT__$?`）：
  - AUTHOR `node --test tests/project-flow-author-skill.test.ts` → exit **0**；tests **4** / pass **4** / fail **0** / cancelled 0 / skipped 0 / todo 0；duration_ms 91.045125。
  - EXEC `node --test tests/exec-contract.test.ts` → exit **0**；tests **26** / pass **26** / fail **0** / cancelled 0 / skipped 0 / todo 0；duration_ms 9958.20675。
  - RECEIPT `node --test tests/receipt-helper.test.ts` → exit **0**；tests **24** / pass **24** / fail **0** / cancelled 0 / skipped 0 / todo 0；duration_ms 4018.834875。
- 另在三个 worktree 分别实跑 `npm run typecheck`、`npm run docs:check`，全部 exit 0（docs: “文档校验通过（启动包 v4.6，工具 0.1.0）。”）；AUTHOR 的 `node --test tests/authoring-source-evidence.test.ts` exit 0，15/15。另在 RECEIPT worktree 对存储夹具用真实 CLI check：valid exit 0（ok:true, findings:[]），invalid exit 1（唯一 finding DECISION_FIELD_INVALID, field blocking, line 47）。

## 1. PF-AUTHOR-ROLE-02（task JSON: docs/engineering/tasks/PF-AUTHOR-ROLE-02.task.json:96–128；回执:34–39）

| 判据 | 声明与定位（本席已读回） | 本席执行的只读复验 | 退出码/关键输出 | 判定 |
|---|---|---|---|---|
| C1 角色书可发现、边界诚实、两处引用、测试/docs:check | task:96；回执:34；evidence `PF-AUTHOR-ROLE-02/C1.md:11–16`；`skills/project-flow-author/SKILL.md:1–7,13–19,25–37`；`AGENTS.md:103`；`skills/project-flow/SKILL.md:50`；`tests/project-flow-author-skill.test.ts:12–43` | 读 frontmatter 四个字段；读边界/Astra/01A 仅形状绑定/01B 未实现/planning-only 非联合；读两处新增 pointer 与 diff 仅 +1/+4 行；读测试用 readFileSync 实际文件；运行新测试、docs:check、authoring-source-evidence 测试 | exit 0；tests 4/4；docs:check exit 0；source test 15/15 | **met** |
| C2 六步流程、执行路线、工具表、冻结长输入、运行命令读回 | task:101；回执:35；evidence `PF-AUTHOR-ROLE-02/C2.md:11–16`；`SKILL.md:45–62,64–95,97–119,121–131,181`；test:45–70 | 逐节读六步、九项路线字段、M1–M7 与 O1–O3 分区、七列、冻结五项 sha256/路径/调用/范围、shasum 对账、禁止口头声明；测试读取真实 roleBook；运行新测试 | exit 0；tests 4/4；M 行实数为 7（测试:60） | **met** |
| C3 至少六个真实教训正反例（包内明列七类） | task:106；回执:36；evidence `PF-AUTHOR-ROLE-02/C3.md`（对照表）；`SKILL.md:133–177` 七个连续 `### 例 N`（137/143/149/155/161/167/173）；test:72–99 | 读七例各含错在哪/怎么改/机检门，覆盖旧任务证据 id、output_ref v1 vs plan_version v3、3 vs 4 文件、只读 reviewer/auditor 被派写源码测试、lead 压缩提示漏 C1、planning-only 冒充权威、长脚本摘要冒充全文；运行测试校验块数=7、连续编号、关键词 | exit 0；tests 4/4；7/7 blocks | **met** |
| C4 checklist 可勾选、≥12 项 ≥4 主题、真命令与真实读回 | task:111；回执:37；evidence `PF-AUTHOR-ROLE-02/C4.md`（逐项定位表）；`skills/project-flow-author/references/author-checklist.md:1–43`；test:101–124 | grep 实际文件：4 个 `##` 主题，27 个 `^- \[ \] ` 项（分主题 5/8/6/8）；读 task validate / brief --force / canonical / output_ref-plan_version / 角色写集 / cwd / sha256 / 占位旧任务 / 先红后绿条文；测试读真实 checklist 并断言 | exit 0；tests 4/4；boxes=27；themes=4 | **met** |
| C5 新测试先红后绿、不弱化断言、typecheck/docs/check/全量声明 | task:116；回执:38；evidence `PF-AUTHOR-ROLE-02/C5.md:1–10,32–…`；`tests/project-flow-author-skill.test.ts` 124 行；test:1–124 | 读该测试只用 node:test/assert/node:fs 且读取实际 docs；实跑三 new test、typecheck、docs:check；读 C5 红（ENOENT exit 1，tests 1/0 pass/1 fail）与后绿（4/4）记录；读取 lead 全量日志（2004/2004/0；duration 261277.670166）；本席未独立重跑全量（见未验证） | exit 0；4/4；typecheck/docs 0；C5.md 记红/绿；日志值一致 | **met**（历史首红为证据读回，非本席重演） |
| C6 只读范围、task validate、本地受测提交与回执 | task:121；回执:39；evidence `PF-AUTHOR-ROLE-02/C6.md:15–60`；scope diff 12 路径 | 本席跑 diff --name-status/--check/--summary、allowed/forbidden、回执清单与 task validate；读 C1 链证 final/D1/verified_against；读回执 10 节 | diff check exit 0；validate exit 0 ok true errors[] warnings[]；路径 12=allowed | **met**（见观察 O-2：C6 证据未刷新到 final 的 D 值） |

## 2. PF-EXEC-BRIEF-01（task JSON: docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json:113–145；回执:30–35）

> 证据指针说明（task JSON 原始声明，不是本席修改）：`criteria[].evidence` 实值为 C1→C1.md、C2→C1.md、C3→C2.md、C4→C3.md、C5→C4.md、C6→C5.md；另有未被 criteria.evidence 指向的 C6.md 索引。逐文件读回的实际内容如下，按内容判定，不按文件名机械判。

| 判据 | 声明与定位（本席已读回） | 本席执行的只读复验 | 退出码/关键输出 | 判定 |
|---|---|---|---|---|
| C1 纯核心/独立入口/CLI 退出码/原子写/确定性 | task:113；回执:30；evidence `PF-EXEC-BRIEF-01/C1.md:7–40`（标题为 C1/C2）；实现 `src/core/exec-contract.ts:352` compile / :582 check、`src/tools/exec-contract.ts` imports/parse/atomic；tests:198–306 | 读 tool 只 import node:* 与 ../core；读 core 无 fs/child_process/env/time/random；读 compile/check 出口；读测试断言 exit 0/1/2、无 --force 拒覆盖、--force 原子替换、语义失败不落半成品、跨 cwd/env 同字节；实跑 26 个测试 | exit 0；26/26；C1 6 tests 列于 C5.md:70 | **met** |
| C2 唯一执行合同、固定字段顺序、全量不删条件 | task:118；receipt:31；evidence `PF-EXEC-BRIEF-01/C1.md:41–66`；核心 `src/core/exec-contract.ts:520–557`（criteria rawTask.criteria、allowed_forbidden、non_goals、red_lines、self_check、experience、doc_impact、output_schema、delivery） | 读源对象组装；读 tests:307–397：fixed Object.keys 顺序、deepEqual 与 sentinel 逐项包含全部 criteria/路径/条件及 obligations/stopping rules；运行测试 | exit 0；26/26；C2 2 tests | **met** |
| C3 联合摘要/旧 planning/身份/占位/角色路径拒绝 | task:123；receipt:32；evidence `PF-EXEC-BRIEF-01/C2.md:1–199`（标题 C3；实际拒绝 JSON 段 6–188；测试段 189 起）；tests:399–504 | 读各反例实测 JSON：AUTHORING_DIGEST_MISMATCH、LEGACY_PLANNING_DIGEST 保守拒绝、BOOK_ID_MISMATCH（frontmatter/H1/required_reading/output_ref）、UNRESOLVED_PLACEHOLDER、ROLE_PATH_MISMATCH；读源码调用 canonicalAuthoringTaskBookDigest、validateAuthoring、validateTaskPackageRoleContract；运行 tests | exit 0；26/26；每组负例 exit 1（证据 JSON/测试） | **met** |
| C4 运行时事实显式且真实 git 核验 | task:128；receipt:33；evidence `PF-EXEC-BRIEF-01/C3.md:1–131`（标题 C4）；tests:506–657 | 读 tool 在 runtime.workdir 用 git rev-parse / status --porcelain -uall / merge-base --is-ancestor 只读采集（C3.md:7–…）；读纯核心只消费 ExecGitFacts; 读真实临时 git 仓成功/HEAD before source/unrelated/dirty/budget 空/source 声明不符/baseline 反例；运行 tests | exit 0；26/26；C4 7 tests | **met** |
| C5 supplement 只追加附录、核心字节不变、check 从原始来源重编判漂移 | task:133；receipt:34；evidence `PF-EXEC-BRIEF-01/C4.md:1–141`（标题 C5；实际 compile JSON 段 6–44、拒绝 JSON 45–133、测试 134–141）；核心 `exec-contract.ts:334–343,563–565,582–601`；tests:659–757 | 读 SUPPLEMENT_BANNER / supplementSha256 / 只附加在 coreText 后; 读 checkExecContract 重新 compile 并整字节一致才过；读 C5 拒绝 JSON/测试（篡改判据/改字节/改路径/改 appendix/漏带多带/改 runtime）；运行 tests | exit 0；26/26；C5 4 tests | **met** |
| C6 新增测试≥18、首红后绿、typecheck/docs/task validate/范围、老失败回归 | task:138；receipt:35；evidence `PF-EXEC-BRIEF-01/C5.md:1–145`（正式内容；含首红 6、后绿 47、其他自检 72、全量 105、最终范围 120）与 `C6.md:1–42` 索引；tests:198–774 | 运行 26 个测试→26/26；运行 typecheck/docs:check→0；跑 task validate→0；跑 diff --check/status/allowed/forbidden/receipt 清单；读 C5.md 首红/后绿记录与 C6.md 夹具映射（压缩提示漏 C1 回归 test:759–…）；读 lead 全量日志 | exit 0；26 tests ≥18；全量日志 2026/2026/0；diff check 0；validate ok true errors[] warnings[] | **met**（指针偏移为输入任务包问题，内容无缺口，见 O-1） |

## 3. PF-RECEIPT-HELPER-01（task JSON: docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json:107–138；回执:30–35）

| 判据 | 声明与定位（本席已读回） | 本席执行的只读复验 | 退出码/关键输出 | 判定 |
|---|---|---|---|---|
| C1 确定骨架/占位/六 frontmatter/顺序/覆盖原子 | task:107；receipt:30；evidence `PF-RECEIPT-HELPER-01/C1.md`（表列 470-byte 两进程相同 SHA-256、refuse/force、不可写）；核心 `src/core/receipt-helper.ts:173–196`；工具 `src/tools/receipt-helper.ts`；tests:232–321 | 读骨架代码：六字段+待填、无 READY/DONE/接受词；读 `parseReceiptTaskSpec` 从 task output_schema/criteria 驱动；读 CLI writeFileAtomic/force/exit 映射；读测试并实跑 24 个 | exit 0；24/24；C1 5 tests | **met** |
| C2 schema 驱动机械预检、行号、exit 0/1/2、finding code/message | task:112；receipt:31；evidence `PF-RECEIPT-HELPER-01/C2.md`；核心 `receipt-helper.ts:590` checkReceiptText、:556 findFirstByteDifference；tests:363–474 等 | 读 REQUIRED_FRONT_MATTER_FIELDS、codes（FRONT_MATTER_MISSING/FIELD_EMPTY/EMPTY、SECTION_MISSING/DUPLICATE/UNEXPECTED/ORDER/EMPTY、CRITERION_MISSING、PLACEHOLDER_REMAINS）；读 fenced code 忽略/finding line；运行 tests；实跑 valid/invalid fixture | exit 0；24/24；valid 0 ok:true []；invalid 1 DECISION_FIELD_INVALID line 47 | **met** |
| C3 needs/blocking/六字段、行号、枚举、合法/空对照 | task:117；receipt:32；evidence `PF-RECEIPT-HELPER-01/C3.md`；tests:476–600 | 读 DECISION_FIELDS/NEEDS/BLOCKING/DISCOVERY_FIELDS；读同线/缺字段/空/非法枚举给 line 的测试与无/无新增合法对照；实跑 tests | exit 0；24/24；C3 3 tests | **met** |
| C4 stdout 对照整文件逐字节、首个 offset+1-based line、不脑补 | task:122；receipt:33；evidence `PF-RECEIPT-HELPER-01/C4.md`；核心 `receipt-helper.ts:556–588` 与 STDOUT 段 ~731；工具 readBytes/raw stdout；tests:602–706 | 读字节比较不用文本归一化（读 receiptBytes/stdoutBytes）；读缺尾换行/多换行/多空格/CRLF 五个 variant 的首偏移与 1-based 行断言；读 no --stdout 时 stdoutCompared:false 和 scopeNote 不保证语义；运行 tests | exit 0；24/24；fixtures 0/1；no --stdout 不宣称对照 | **met** |
| C5 24 测试≥15、红绿/夹具实际读回、typecheck/docs/全量 | task:127；receipt:34；evidence `PF-RECEIPT-HELPER-01/C5.md`；tests 24 个 | 实跑 tests→24/24；typecheck/docs:check→0/0；读 C5.md 骨架红 32 findings（exit 1）与 valid fixture 后绿 exit 0；读 lead 全量日志 2024/2024、duration；读存储夹具真实 CLI 我们实跑 valid 0/invalid 1 | exit 0；24/24；全量日志值一致 | **met** |
| C6 范围、validate、提交与回执 | task:132；receipt:35；evidence `PF-RECEIPT-HELPER-01/C6.md:1–38`；scope diff 12 路径 | 跑 diff --name-status/--check/--summary、allowed/forbidden、回执列表、task validate；读 C6 证据 D=f85… 与链；运行 24 tests | diff check 0；validate 0 ok true errors[] warnings[]；12=12 allowed | **met** |

## 4. 指针/覆盖结论（EXEC 重点）

- task JSON C2→C1.md，而 C1.md 的标题是 “C1/C2 证据”，:41 起有 C2 独立节，内容完整（fixed order、sentinel、raw arrays、obligations、stopping_rules），**不是缺口**。
- C3→C2.md（文件标题即 C3；实际拒绝 JSON+测试）；C4→C3.md（标题 C4，真实 git runtime）；C5→C4.md（标题 C5，supplement/drift）；C6→C5.md（标题 C6，26 tests 与 scope）。这些是输入 task JSON 的 evidence 命名错位，不是本席要修的文件，也不是 builder 越界；按内容覆盖判定 met。
- C6.md 是未被 criteria[].evidence 指向的同一组 C6 解释性索引（含回归夹具映射、命令结果）；它是冗余补充，非缺证；没有 criterion 指向不存在的文件，也没有真实内容缺口。
- 本席没有修改任何被审 evidence、task/book、源码、测试或 worktree。

## 5. 审计 C4 的判定汇总

18/18 行均 met（AUTHOR 6、EXEC 6、RECEIPT 6）；未发现 not met。限制：首红历史是证据读回，未重演（见 未验证）；全量 check 是 lead 日志核对，不是本席独立重跑（见 full-check-and-verdict.md）。
