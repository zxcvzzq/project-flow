---
title: 交付-PF-ROUTING-02A-FIX3-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-03
verified_against: de2edb87d7a90cdcb808bf70ce89181b8998b939
---

# PF-ROUTING-02A-FIX3-AUD 审计回执

一句话结果：独立复跑确认 FIX3 交付语义成立——H1 交付链恰为 8261b76（setup）→ e64f42a（D3，仅 `tests/model-routing.test.ts`，+7/−1）→ 2d81bb9（D4，仅 FIX3 回执），审计 setup de2edb8 仅增审计任务包与任务书，全部未 push（`origin/main` 落后 22 提交）、零越界；H2 在审计 HEAD 实跑 `npm run check` exit 0（typecheck 通过，649/649，fail 0，skipped 0），并在 /tmp 隔离克隆的 2d81bb9 上复跑全套 649/649 exit 0；H3 在 8261b76 复现 6 例红（exit 1，11 例 5 过 6 败，全部 `deliveryFailure:"missing_receipt"` + attempt `exitCode:0`/"Receipt is missing or empty."，用例名与 FIX2 F4/FIX3 G1 记录逐一对应），e64f42a 复跑 11/11 绿（exit 0）；H4 全程 diff 确认 `src/` 零改动、断言零删改零弱化（唯一删除行是 executor command 加 `'{receipt}'`，全部改动位于第 13—42 行 fixture 区，早于第 109 行首个 test）；H5 本回执六字段齐全，`check-return --base=de2edb8` 首跑 exit 1（CR-05 引用写法）→ 修回执重跑 **exit 0、errors=0、warnings=1**（唯一 CR-12 自指告警，任务书已声明非阻断）。结论 ACCEPTED，无 P0/P1/P2 findings。

## Review conclusion

ACCEPTED — 五条判据全部由本审计独立取证通过：红→绿对可在隔离 /tmp 克隆中按原 SHA 复现，全套 649 测试与 typecheck 在交付链头尾均绿，D3 仅动共享假执行器且未触碰任何断言或产品代码，回执契约与 check-return 实测一致。

## 判据对照（Criterion coverage）

| 判据 | 结论 | 证据 |
|---|---|---|
| H1 | met。`git log --oneline -8`：链恰为 8261b76→e64f42a→2d81bb9（→de2edb8 审计 setup）。`git show --stat`：8261b76 仅 FIX3 任务包+任务书（2 文件 +324）；e64f42a 仅 `tests/model-routing.test.ts`（+7/−1）；2d81bb9 仅 `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md`（+79）；de2edb8 仅 AUD 任务包+任务书（2 文件 +355）。四提交文件清单不含任何 forbidden path、models.json、.flow.json、agent-runs.jsonl、quota.jsonl、经验台账、.env。`git log origin/main..HEAD --oneline` 列出全部 22 个提交（含链上 4 个）→ 未 push；审计全程 `git status --porcelain` 为空（开工/收工各一次）。 | 「验证证据」H1 组 + 本文件 |
| H2 | met。在审计 HEAD de2edb8（工作树干净，2d81bb9 之后仅 setup docs 提交，src/tests 与 2d81bb9 逐字节一致）实跑 `npm run check` → exit 0：`tsc --noEmit` 先行通过，`node --test tests/*.test.ts` tests 649 / pass 649 / fail 0 / skipped 0；另在 /tmp 隔离克隆 checkout 2d81bb9 本体复跑 `node --test tests/*.test.ts` → exit 0，649/649/0/0（typecheck 依赖 node_modules 仅在原仓库跑；de2edb8 与 2d81bb9 代码一致，结论迁移）。 | `/tmp/pf-fix3-audit-check.log` + `/tmp/pf-fix3-audit-full-2d81bb9.log` |
| H3 | met。隔离 /tmp 克隆（非被审工作树）：8261b76 上 `node --test tests/model-routing.test.ts` → exit 1，tests 11 / pass 5 / fail 6 / skipped 0；6 个失败用例名逐字为 adaptive CLI reorders…（109 行）/ model feedback refuses unknown…（227）/ concurrent contradictory…（263）/ adaptive execution preserves quota fallback…（285）/ weighted CLI keeps preview pure…（304）/ weighted dispatch keeps quota-only fallback…（427），与 FIX3 G1 括注短名及 FIX2 F4「全部位于 model-routing.test.ts、失败输出同构 missing_receipt」记录完全一致；六条 AssertionError 均含 `"delivered":false,"deliveryFailure":"missing_receipt"` 与 attempt `"exitCode":0,"failure":"other","signal":"Receipt is missing or empty."`。同克隆 checkout e64f42a → exit 0，11/11 全绿。 | `/tmp/pf-fix3-audit-red.log` + `/tmp/pf-fix3-audit-green.log` |
| H4 | met。`git diff 8261b76..2d81bb9 -- src/` 为空（exit 0）→ 产品代码零改动；全量范围 diff 仅 2 文件（FIX3 回执 +79、测试文件 +7/−1）。测试文件两个 hunk（@@ -13,12 +13,18 @@ / @@ -29,7 +35,7 @@）均在 13—42 行 fixture 区（首个 `test(` 在 109 行）：新增注释 2 行、`path` require、`process.argv[2]` 读回执路径、`if (receipt && !process.exitCode)` 成功分支写 3 字段旧式 `---` 围栏回执、executor command 追加 `'{receipt}'`；唯一删除行即该 command 行本身。无任何断言行被删/跳过（无 `.skip`/todo）/弱化；失败 attempt 不写回执由 `!process.exitCode` 条件保证，红日志中 QUOTA 首 attempt（429，exitCode:1）无回执断言与绿态 11/11（含 AUTH/FAIL 用例断言）互为佐证。 | `git diff 8261b76..2d81bb9` + 本表 |
| H5 | met。本回执六字段齐全、逐条覆盖 H1–H5、含先红后绿对、未验证、自决记录、经验系统交付检查；`check-return --base=de2edb8` 实跑输出见「验证证据」末条。 | check-return 输出 + 本文件 |

## Findings

无（P0/P1/P2 均未命中；红线逐条自检：未改被审工作树任何跟踪文件、未跑 commit/reset/clean/checkout/stash/push/gate/model-feedback/真实 provider，复现全部在 /tmp 隔离克隆完成；本回执按红线 7 经 stdout 提交，工作树内不落盘）。

## 验证证据

先红后绿对（本审计独立复跑，非引用 builder 日志）：

- 红：`git clone` 本仓库 → `/tmp/pf-fix3-audit-repro`；`git checkout 8261b76`；`node --test tests/model-routing.test.ts` → **exit 1**，`ℹ tests 11 / pass 5 / fail 6 / skipped 0`；6 条失败名与 `missing_receipt` 结构见 H1 表 H3 行（node v24.14.1）。
- 绿：同克隆 `git checkout e64f42a`；`node --test tests/model-routing.test.ts` → **exit 0**，`ℹ tests 11 / pass 11 / fail 0 / skipped 0`。
- 全量（被审工作树，de2edb8，工作树干净）：`npm run check` → **exit 0**；`tsc --noEmit` 通过；`tests 649 / pass 649 / fail 0 / skipped 0 / todo 0`（日志 `/tmp/pf-fix3-audit-check.log`，含 `CHECK_EXIT=0` 尾标）。
- 全量（隔离克隆，2d81bb9 本体）：`node --test tests/*.test.ts` → **exit 0**，649/649/0/0。
- 范围：`git diff 8261b76..2d81bb9 --stat` → 2 files changed, 86 insertions(+), 1 deletion(-)；`git diff 8261b76..2d81bb9 -- src/` → 空；测试文件 diff 全文逐行核对（H4 表）。
- 链与未 push：`git log --oneline -8`、`git show --stat` 四提交、`git log origin/main..HEAD --oneline`（22 条全在本地）、`git status --porcelain`（开工前后均空）。
- 契约一致性抽查：`src/core/delivery.ts:66-83`（空/缺→missing_receipt；legacy 分支仅要求非空且 symlink 不越界，与 FIX3 自决记录的 3 字段假回执判定路径吻合）；`src/commands/run.ts:342` `newContract = estimate.source === 'package' || deliveryContractPresent`（model-routing 夹具估时 source=default → 走 legacy 分支，与红绿机制自洽）；`src/commands/run.ts:70` attemptReceiptText、`src/commands/run.ts:80` assertReadOnlyEligible 存在且被 FIX2 链引用；计划 §三 02A 契约表「exit 0 回执缺失 → delivered:false/ok:false、CLI 非零」与复现行为一致。
- check-return 先红后绿自检：首跑 `node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02A-FIX3-AUD.task.json --receipt /tmp/pf-fix3-audit-receipt.md --base de2edb8 --json` → **exit 1，errors=1**（CR-05：把 run.ts 的 70 与 80 两行合并成单一 file:line 引用，行号段不可解析为存在的行）；仅修回执该处引用写法（未动判据/任务包）后重跑 → **exit 0、errors=0、warnings=1**，唯一告警为 CR-12「declared … not actually changed: 本回执」（红线 7 要求回执不落盘工作树，声明路径须由主会话提交后方成立；与 02A/FIX1/FIX2/FIX3 同款自指告警，H5 已声明为已知非阻断情形，不构成通过承诺）。

## 变更文件

- `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3-AUD.md`

## 未验证

- 真实模型/真实执行器未调用：全部为 node 假执行器 + 临时目录，与 FIX3 回执同口径；真实 CLI 的 `{receipt}` 渲染等价性依赖 02A 既有验证，本审计未重复覆盖。由主会话后续批次或真实派单自然覆盖。
- builder 原始 /tmp 红绿日志已不可持久取得：本审计以 8261b76/e64f42a 重跑替代逐字节比对，比对口径为用例名、计数与失败结构（均一致）。
- `flow run` 对 delivery.requireCommit/checkReturn 的端到端运行时校验未跑（属主会话 gate 职责）。
- Windows/Linux 与 shell 差异未覆盖。
- 02A 契约中 stdout 通道（`-o` 捕获）在 model-routing 夹具路径下的行为未单独测（该夹具走文件通道）。

## 需要决定

无

## 经验系统交付检查

- LESSON-GEN-001（独立复跑，builder 日志仅作交叉核对）：adopted。H1–H5 全部命令本机重跑，红绿对为审计自产日志（/tmp/pf-fix3-audit-red.log、/tmp/pf-fix3-audit-green.log），未以 FIX3 回执计数替代实跑。
- LESSON-GEN-013（守卫必须先红后绿）：adopted。先复现 6 例红再验 11/11 绿，且红复现走 /tmp 隔离克隆以满足红线 2。
- FIX3「本次发现」（`## 需要决定` 空节须裸写 `无`）：adopted。本回执该节裸写 `无`，check-return 未触发 CR-13。
- 新增：1 条新经验写入「本次发现」（红线 7 与 §3 落盘自检冲突时，check-return 可对仓库外副本执行）；是否 `lesson add` 入 operator/project 台账及 promote 由主会话裁决；未新建 GEN 文件（结论绑定本仓库 check-return/receiptRelativePath 实现细节，通用性不足），未改 docs/kit。

## 本次发现

- 触发信号: 审计任务包红线 7 要求「Submit the receipt via stdout only…Do not write the receipt into the worktree」且会话禁写工具，而派单 §3.1/§3.7 要求把回执写入 docs/engineering/tasks/ 并就地跑 check-return 自检
- 一句话结论: 两者唯一可同时满足的口径是「回执全文经终条消息提交，自检用 /tmp 仓库外副本跑 check-return——receiptRelativePath 对仓外路径返回 undefined 不报错，声明的仓内回执路径因未落盘只触发非阻断的 CR-12 declared-not-changed 告警，errors 仍为 0」
- 证据: src/commands/check-return.ts:271-289（仓外回执 → undefined，仅失去自指排除）；本回执 check-return --base=de2edb8 实跑 exit 0、errors=0、唯一告警为 CR-12（见验证证据末条）
- 适用范围: 一切红线禁止落盘、delivery.checkReturn=true 的 auditor/reviewer 派单自检
- 失效条件: 任务包红线与派单 §3 措辞统一为同一落盘口径，或 check-return 内置仓外回执支持告警时
- 复核日期: 2027-03-03

## 自决记录

- decision / reason / impact: 回执不落盘被审工作树、全文经终条消息提交，自检改跑 /tmp 副本 / 会话 Write 工具被禁用且红线 7 明示 stdout-only、由 lead 审核后提交，与派单 §3 的落盘要求按「取可执行且约束最全的解释」调和 / 主会话需将本回执内容原样写入 docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3-AUD.md 后再跑批次流程；若需逐字节底稿可取 /tmp/pf-fix3-audit-receipt.md。
- decision / reason / impact: H2 在审计 HEAD de2edb8 跑 `npm run check`（任务书括号明示允许），另在隔离克隆 2d81bb9 本体补跑 649 例纯测试 / de2edb8 相对 2d81bb9 仅增两个非代码 md/json 文件，typecheck 输入一致，结论迁移成立 / 交付 commit 本体也获得直接全套证据。
- decision / reason / impact: 复现用 `git clone` 而非 `git worktree add` / worktree 会向被审仓库 .git/ 写入元数据，clone 仅读对象，更严格满足「不改被审工作树」 / 克隆置于 /tmp/pf-fix3-audit-repro，审计后可整体删除。
- decision / reason / impact: check-return base 取 de2edb8（审计 setup 提交）/ H5 约定 `--base=<audit setup>`，与 FIX3 批「以 setup 为基线」口径一致，避免把 setup 产物计为审计变更 / CR-12 自指告警为预期内非阻断项。

## 需要人工复核

- 主会话：将本回执写入 `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3-AUD.md` 并提交（红线 7 规定由 lead 落盘）；提交后再跑一次就地 check-return 复核，然后按流程跑 gate 并做 02A 批次验收记录（FIX2+FIX3+本审计合并或分列由你定）；回执提交后 HEAD 前移，review pack 的 `as_of` 必须取新 HEAD。
- 主会话：裁决本回执「本次发现」与 FIX3「本次发现」（CR-13 裸 `无`）是否 `lesson add` 入台账、是否 promote；FIX3 回执「未验证」第 2 条（G2 预期「2 例可能 skipped」的来源用例）仍未溯源，若台账或旧审查记录可考请补记。
- 主会话：统一任务包红线 7 与派单 §3 的回执落盘措辞，消除本批发现的长期歧义。
