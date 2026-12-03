---
title: 交付-PF-ROUTING-02A-FIX3
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-03
verified_against: e64f42a5b0580a93f41524d7ffafd817e645b391
---

# PF-ROUTING-02A-FIX3 交付回执

一句话结果：`tests/model-routing.test.ts` 的共享假执行器（FAKE_EXECUTOR）现在只在退出码为 0 时把带非空旧式 front-matter 围栏的回执写入 `{receipt}` 占位符所指路径（executor command 追加 `'{receipt}'` 参数），失败 attempt 一律不写；未改任何断言，改前该文件 6 例红（exit 1，11 例中 5 过 6 败）、改后 11/11 全绿（exit 0），全量 `npm run check` 649/649、fail 0、skipped 0（exit 0）；D3=e64f42a 仅含该测试文件，D4 仅含本回执；check-return 以 FIX3 setup（8261b76）为 base 实测 exit 0、errors=0；未越界、未 push、未跑 gate、未调用真实 provider。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| G1 | PASS。FAKE_EXECUTOR 增加 `process.argv[2]` 回执路径，成功分支（`!process.exitCode`，覆盖 undefined 与 0）mkdir+写入 `---\ntitle…doc_type: delivery_receipt…status: DONE…---` 非空旧式 front-matter 块；失败分支不写。六例（adaptive CLI reorders / model feedback refuses / concurrent contradictory / adaptive execution quota fallback / weighted CLI preview / weighted dispatch quota-only）在断言零改动下由红转绿，diff 仅 8 行（7+/1-），全部位于 fixture 常量与 executor command 两处 | 本回执「验证证据」红绿对；`git show e64f42a -- tests/model-routing.test.ts` |
| G2 | PASS。`npm run check` exit 0：typecheck 通过，649 tests / 649 pass / 0 fail / 0 skipped（任务书允许「2 例可能 skipped」，实测 0 skipped）；`git diff --check` exit 0；D3 提交范围仅 `tests/model-routing.test.ts`（`git show --stat` 1 file changed） | 「验证证据」全量条目 + `git show --stat e64f42a` |
| G3 | PASS。D3=e64f42a（仅测试文件）、D4=本回执单独提交，均为本地提交；check-return `--base=8261b76`（FIX3 setup）实测见「验证证据」；未触碰 forbidden_paths（`git status --short` 于提交前后核对）；未 push（无远端操作，HEAD 领先关系不变） | 「验证证据」check-return 条目 + `git log --oneline -3` |
| G4 | PASS。本回执六字段齐全、逐条覆盖 G1–G4、含先红后绿证据、未验证、自决记录、经验系统交付检查、需要决定（无）、需要人工复核；`verified_against` 指向 D3 全 SHA | 本文件 |

## 验证证据

- 先红（改 fixture 前，LESSON-GEN-013 要求先复现）：`node --test tests/model-routing.test.ts` → **exit 1**，`tests 11 / pass 5 / fail 6`；6 例失败输出同构：`"delivered":false,"deliveryFailure":"missing_receipt"`、attempts 内 `"exitCode":0,"failure":"other","signal":"Receipt is missing or empty."`，断言 `1 !== 0`（output() 处）。失败用例清单与任务书/FIX2 F4 完全一致。原始输出临时存于 `/tmp/fix3-before.log`（/tmp 非持久，结论以本条为准）。
- 后绿（仅改 FAKE_EXECUTOR 常量 + executor command 追加 `'{receipt}'`，未动任何断言）：`node --test tests/model-routing.test.ts` → **exit 0**，`tests 11 / pass 11 / fail 0`。原始输出临时存于 `/tmp/fix3-after.log`。
- 全量：`npm run check` → **exit 0**；`tsc --noEmit` 通过；`node --test tests/*.test.ts`：`tests 649 / pass 649 / fail 0 / skipped 0`。原始输出临时存于 `/tmp/fix3-check.log`。
- 范围：提交前 `git status --short` 仅 `M tests/model-routing.test.ts`；`git diff --check` → exit 0；`git diff --stat` → 1 file changed, 7 insertions(+), 1 deletion(-)。
- D3：`git show --stat e64f42a` → 仅 `tests/model-routing.test.ts`（工作树内其余文件未入库）。
- check-return 先红：首次实跑 `node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02A-FIX3.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md --base 8261b76 --json` → **exit 1，errors=6**（全部 CR-13：`## 需要决定` 写成列表项 `- 无`，解析器只接受整节 trim 后为裸 `无`/`无新增`，`- ` 前缀导致六字段全缺报错）；输出临时存于 `/tmp/fix3-checkreturn-pre.json`。
- check-return 后绿（仅修回执该节格式，未动规则/任务包）：同一命令重跑（D4 提交前）→ **exit 0、errors=0、warnings=1**；D4 提交后再跑一次 → **exit 0、errors=0、warnings=1**。唯一告警为 CR-12「declared … not actually changed: 本回执」——`readActualChangedPaths` 设计上排除回执自身，与 02A/FIX1/FIX2 相同，不构成通过承诺。
- 失败分支无回执哨兵（红绿对之间由既有用例断言，未新增用例）：QUOTA-TASK/QUOTA-WEIGHTED 第一 attempt（429）与 AUTH-WEIGHTED/FAIL-WEIGHTED（exit 1）均无 `delivered=true`，对应 `attempts[].failure` 为 quota/auth/other 且回执文件未生成（成功 attempt 才写）。
- 未跑 gate、未 `git push`、未调用真实模型/真实执行器：全部为 node 假执行器 + 临时目录。

## 变更文件

- `tests/model-routing.test.ts`
- `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX3.md`

## 未验证

- 真实模型/真实执行器未调用：回执写入行为仅由 node 假执行器在临时目录验证，真实 CLI（claude/codex）的 `{receipt}` 渲染等价性依赖 02A 既有验证。
- G2 预期「2 例可能 skipped」未核实是哪 2 例：本机实测 skipped 0，未在别的平台/环境下复跑，无法确认该允许项的来源用例。
- `flow run` 对本批 `delivery.requireCommit`/`checkReturn` 的端到端运行时校验未跑（delivery.base=HEAD；本会话按红线手工提交 D3/D4，运行时校验属主会话 gate/后续批次）。
- Windows/Linux 与 shell 差异未覆盖（spawnSync 直传 argv，不经 shell，风险低但未实测）。
- 六例之外的 5 例 model-routing 用例改前后均绿，但未逐例复核其是否隐式依赖「成功 attempt 不写回执」的旧假设（全套 649 例绿提供反证，属间接验证）。

## 需要决定

无

## 经验系统交付检查

- LESSON-GEN-013（守卫必须先红后绿）：adopted。改 fixture 前先跑 `node --test tests/model-routing.test.ts` 复现 6 例红并记录输出，再改后转绿；红绿两条命令与退出码均记入「验证证据」。
- FIX2「本次发现」（收紧兼容分支须枚举依赖旧行为的测试文件）：adopted（作为背景约束）。本批正是该发现的直接后续：越界面收敛为仅该 fixture 文件，产品代码零改动。
- operator ledger / project ledger / 通用库三源检索结论以任务包 experience.note/candidates 为准（派单方已记录）；本会话未另行检索。
- 新增：1 条新经验写入「本次发现」（`## 需要决定` 空节必须裸写 `无`，`- 无` 列表项会触发 CR-13 六连错）；入 operator/project 台账与是否 promote 由主会话 `lesson add`/`lesson promote` 裁决；未新建 GEN 文件，未改 docs/kit。

## 本次发现

- 触发信号: 回执 `## 需要决定` 空节按习惯写成列表项 `- 无`，check-return 首跑 exit 1、CR-13 报六字段全缺
- 一句话结论: check-return 对声明了 estimate/delivery 的任务包，`## 需要决定` 空节只接受整节 trim 后恰为 `无` 或 `无新增`，带 `- ` 前缀会被当作决策条目并要求六字段
- 证据: 首次 `node src/cli.ts check-return … --base 8261b76 --json` exit 1 errors=6（CR-13 needs/blocking/question/options/recommendation/consequence 各一）；改为裸 `无` 后同一命令 exit 0 errors=0；解析正则在 src/core/rules.ts:509 `/^无(?:新增)?\s*$/`
- 适用范围: 一切带 estimate/delivery 契约的任务包回执编写与既有旧格式回执的迁移
- 失效条件: CR-13 空节判定放宽为容忍列表前缀，或 `需要决定` 条目 schema 改版时
- 复核日期: 2027-03-03

## 自决记录

- decision / reason / impact: 假回执内容仅写 title/doc_type/status 三字段而非六字段 / legacy 分支只校验「存在非空 `---` 围栏」且红线仅要求「non-empty front-matter 块」/ 与 FIX2 保留的旧包 lenient 基线一致；新契约路径判定不受影响。
- decision / reason / impact: 成功条件用 `!process.exitCode`（覆盖 undefined 与 0）而非 `!entry` / 使「写不写回执」严格对齐真实退出码而非 responses 配置存在性 / 若未来新增 exitCode:0 的 response 条目仍会正确产出回执。
- decision / reason / impact: 未新增测试用例、未翻转任何断言 / G1 红线「the six failures must pass because the fixture now behaves like a real successful executor」/ diff 收敛到 7+/1-，review 面最小。
- decision / reason / impact: 红绿原始日志写 /tmp 而非仓库 evidence / 本任务 allowed_paths 不含 docs/engineering/evidence，且红线禁止改 agent-runs.jsonl / 结论以本回执记录的命令+退出码为准，主会话如需长期留存可用 evidence add 归档。

## 需要人工复核

- 主会话：跑 gate（本会话按 playbook §3 未自行跑）、验收本批并写批次验收记录；D4 提交后 HEAD 前移，重新生成 review pack 时 `as_of` 必须取新 HEAD。
- 主会话：裁决「本次发现」六字段是否 `lesson add` 入台账、是否 promote（本批不自行入账）。
- 复核 D3 diff 是否保持「失败 attempt 不写回执」语义（AUTH/FAIL-WEIGHTED 与 quota 首 attempt 无回执文件）。
