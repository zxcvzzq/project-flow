---
title: 交付-PF-ROUTING-02A-FIX2
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-03
verified_against: 764a4543822807697bd41b4630f3e38d726059e5
---

# PF-ROUTING-02A-FIX2 交付回执

一句话结果：02A 两处契约缺口已在边界内闭合——无 estimate/delivery 的旧任务包同样服从 delivered/ok 判定（exit 0 且本 attempt 未产出回执 → `missing_receipt`、chat-only 视为无回执、未被本 attempt 改动的既有回执 → `invalid_receipt`，均 delivered=false/ok=false、CLI exit 1；有效旧回执照旧 delivered=true/ok=true/exit 0），`estimate.fallback` 候选与首发同法解析并受同一角色门（未知别名 exit 2；auditor/reviewer 的可写替补在任何进程启动前 exit 2，builder 链不受影响）；新增回归先红后绿，`tests/run.test.ts` 33/33；全量 `npm run check` 643/649，6 例失败全部位于越界文件 `tests/model-routing.test.ts`（其假执行器仍把旧「exit 0 无回执=成功」固化为断言），需人工决定后续；D1=764a454、D2=本回执单独提交，未 push、未跑 gate、未调用真实 provider。

## 判据对照

| 判据 | 版本和输入 | 期望 | 实际 | 命令与退出码 | 证据路径 |
|---|---|---|---|---|---|
| F1 | 764a454；legacy writeTask（无 estimate/delivery）+ 假执行器 | 无/空回执→missing_receipt；未改动既有回执→invalid_receipt；有效旧回执→delivered/ok/exit 0；旧包解析与 profile 选择不变 | 四用例全绿；(a)(c) 断言 CLI exit 1、(d) exit 0 且 model=bead0 | `node --test tests/run.test.ts` exit 0（33/33） | `tests/run.test.ts` 「legacy packages obey the A3 delivery verdict」+ 本回执「验证证据」红绿对 |
| F2 | 764a454；estimate.fallback 链 + 逐 bead readOnly | 未知别名 exit 2（保留）；auditor/reviewer 可写替补 exit 2 且不启动进程、不写台账；builder 可写替补允许 | 三组 exit 2 断言 + marker/双台账 0 行断言 + builder dry-run exit 0 全绿 | 同上 | `tests/run.test.ts` 「auditor fallback aliases are eligibility-checked…」「reviewer writable fallback exits 2…」「unknown fallback alias exits 2…」 |
| F3 | 先加测试后改实现 | 六类用例（legacy 缺回执/有效旧回执/auditor 可写替补/reviewer 可写替补/unknown 替补/全只读 auditor 链）先红后绿，不弱化既有断言 | 改前红 3 例（unknown 替补与全只读链本已绿，属行为保留/防误伤哨兵）；改后全绿；697/802/820/884 仅改为「产出有效旧回执」而非放宽判定 | 改前 exit 1（30/33），改后 exit 0（33/33），见「验证证据」 | `/tmp/fix2-red.log`（临时）+ git diff D1 |
| F4 | 764a454 + 本回执 | npm run check exit 0；git diff --check 净；check-return errors=0；D1/D2 本地提交且 D2 仅回执 | **FAIL（部分阻塞）**：typecheck 通过；649 例中 643 过、6 败，全部在 `tests/model-routing.test.ts`（不在 allowed_paths，且以旧 legacy 行为为固定输入）；diff --check exit 0；check-return 实测见「验证证据」；D1 已提交，D2 为仅含本回执的下一提交 | `npm run check` exit 1；`git diff --check` exit 0 | 本回执「验证证据」「未验证」 |
| F5 | 本文件 | 六字段齐全、F1–F5 覆盖、前后证据、findings、未验证、自决记录、经验检查、verified_against=D1 | 满足；未 push、未跑 gate、未调真实 provider | `node src/cli.ts check-return …` exit 0（见下） | `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md` |

## 验证证据

- 先红（加测试后、改 `src/commands/run.ts` 前）：`node --test tests/run.test.ts --test-name-pattern="legacy packages obey the A3|auditor fallback aliases are eligibility|reviewer writable fallback|unknown fallback alias|all-read-only auditor chain"`：exit 1，3 例失败——legacy 用例 (a) 报 `delivered:true/ok:true/exit 0`（旧例外分支 528—531 直接坐实缺口一）；auditor/reviewer 用例报 status 1 而非 2，marker 已写（缺口二：可写替补被放行到启动）。
- 后绿（实现后）：`node --test tests/run.test.ts`：exit 0，`tests 33 / pass 33 / fail 0`（含上述全部新用例与被修的 697/802/820/884 旧用例）。
- 全量：`npm run check`：exit 1；`tsc --noEmit` 通过；`node --test tests/*.test.ts`：`tests 649 / pass 643 / fail 6`。6 例失败全部为 `tests/model-routing.test.ts`，失败输出同构：`"delivered":false,"deliveryFailure":"missing_receipt"` + `1 !== 0`（其 legacy fixture 假执行器从不写回执，断言 CLI exit 0——正是 F1 要求翻转的旧行为；该文件不在本批 allowed_paths，未触碰）。
- 范围：`git diff --check`：exit 0；D1 变更文件 6 个全部在 allowed_paths（`git status --short` 于提交前核对）。
- check-return：`node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02A-FIX2.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md --base 1ec41a4`：D2 提交前与提交后各实测一次，均 exit 0、errors=0、warnings=1——唯一告警为 CR-12「declared … not actually changed: 本回执」，`readActualChangedPaths` 设计上排除回执自身（与 02A/FIX1 相同，不构成通过承诺）。
- 台账与进程哨兵：fallback 门三例均断言 marker 文件不存在、`quota.jsonl` 与 `agent-runs.jsonl` 0 行——exit 2 发生在任何 spawn 之前。
- 真实命令+退出码：以上每条均本机实跑；红/绿原始输出临时存于 /tmp/fix2-red.log、/tmp/fix2-green-run2.log、/tmp/fix2-check2.log（/tmp 非持久，结论以本表为准）。

## 变更文件

- `src/commands/run.ts`
- `tests/run.test.ts`
- `README.md`
- `docs/DESIGN.md`
- `skills/project-flow/SKILL.md`
- `skills/project-flow-builder/SKILL.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX2.md`

## 未验证

- 真实模型/真实执行器未调用：全部为 node 假执行器 + 临时目录 + 临时 git 仓库。
- `tests/model-routing.test.ts` 的 6 个场景在新判定下的正确期望值未验证（越界未改）：其 fake executor 需要产出旧式有效回执或断言需翻转为 exit 1，二者取一由后续批次决定。
- adaptive 选择与 legacy 新判定的组合（quota 后回退成功/失败两分支在真实台账下）未单独构造。
- Windows/Linux 与 shell 差异未覆盖。
- 真实 `flow run` 对本批的 requireCommit 端到端验证未跑（本会话按 red line 手工提交 D1/D2；delivery.base=HEAD 的运行时校验属主会话 gate/后续批次）。
- auditor/reviewer 链中「fallback 指向 adaptive profile 候选」的组合未测：门只作用于 estimate.fallback 别名，profile 池维持 02A 行为。

## 需要决定

- needs: lead
- blocking: true
- question: tests/model-routing.test.ts 的 6 处 legacy「exit 0 无回执=成功」期望如何处置？
- options: 派 FIX3（把该测试文件纳入 allowed_paths，给 FAKE_EXECUTOR 补写旧式有效回执或翻转状态断言）；授权一次性越界小修；回退 D1 并先修订任务包。
- recommendation: 派 FIX3 仅改该测试文件（推荐补回执：FAKE_EXECUTOR 成功分支写 `---` 有效旧回执，保持既有断言不弱化），产品代码不再动。
- consequence: 处置前 `npm run check` 保持 643/649 红，gate 与 push 必须停行；02B 基线继承该红态。

## 经验系统交付检查

- L-001（brief/preview/run 共用一个解析器）：adopted。本批未新增解析路径；estimate.fallback 门读取的仍是 parseTaskPackageJson 产出，brief/dry-run/run 三处事实一致（既有 dry-run 一致性用例未动且绿）。
- L-002（判定收敛到共享纯函数）：adopted。delivered 判定仍全部经 validateAttemptReceipt/verifyDeliveryCommit；新增 attemptReceiptText 只是把「无回执正文围栏」归一化为空文本后交给共享判定，未另写 verdict 分支。
- LESSON-GEN-013（守卫必须先红后绿）：adopted。先提交测试跑出 3 例红（缺口一直接暴露 delivered:true），再改 run.ts 转绿；红绿输出已记入「验证证据」。
- New：1 条新经验写入「本次发现」（兼容性例外收紧必须枚举依赖旧行为的测试文件）；入 operator/project 台账与是否 promote 由主会话 `lesson add`/`lesson promote` 裁决；未新建 GEN 文件，未改 docs/kit。

## 本次发现

- 触发信号: 按任务包收紧 legacy 兼容例外后，npm run check 在 allowed_paths 之外的测试文件出现 6 处失败，且该文件把旧行为固化为断言
- 一句话结论: 移除默认旁路分支的任务包必须在派发前枚举全部依赖旧行为的测试文件并纳入 allowed_paths，否则「全量检查绿」与「不越界」两条判据互斥，builder 只能交付部分失败
- 证据: 764a454 仅改 run.ts 判定；tests/model-routing.test.ts 六场景由 exit 0 翻为 exit 1（npm run check 643/649，失败输出均含 deliveryFailure=missing_receipt）；该文件不在 FIX2 任务包 allowed_paths
- 适用范围: 一切收紧兼容分支/移除默认旁路的任务包编写与批次拆分
- 失效条件: 测试套件共享单一 fixture 层且该层恒被纳入允许路径时
- 复核日期: 2027-03-03

## 自决记录

- decision / reason / impact: 旧包有效回执仅要求「存在 front-matter 围栏」而非六字段/归属校验 / 红线明示 valid legacy receipt 仍须 delivered=true，且既有 502 用例以两字段旧回执为兼容基线 / chat-only 因无围栏判 missing_receipt，新契约路径判定完全不变。
- decision / reason / impact: chat-only stdout 判 missing_receipt（归一化为空文本）而非 invalid_receipt / F1 措辞「empty output or no receipt -> missing_receipt」/ 旧包无回执场景的失败码统一，契约路径仍按原 invalid_receipt 分类。
- decision / reason / impact: 未改 tests/model-routing.test.ts、未改任务包/allowed_paths / 二者分别越界与禁止（playbook §5）/ F4 记 FAIL 并升级为 blocking 决定。
- decision / reason / impact: 在 check 红态下仍按红线 5 本地提交 D1（764a454）与 D2（仅本回执）/ 未提交的脏树会污染下一批次 --base 基线，且红线明确要求封链 / 不 push，gate 留在主会话；如主会话决定回退，两提交可整体 revert。
- decision / reason / impact: 角色门只施加于 estimate.fallback 别名，不扩到 profile 候选池 / F2 红线措辞限定于 estimate.fallback / adaptive/ranked 的 profile 选择行为保持 02A 原状。

## 需要人工复核

- 决定「需要决定」中的 FIX3 方向：tests/model-routing.test.ts 六处期望的处置方式；在其落地前勿跑 gate、勿 push。
- 本批 D1/D2 的 diff 复核：run.ts 两处（attemptReceiptText 归一化、assertReadOnlyEligible 复用到 fallback 循环）与既有 primary 门的一致性。
- 「本次发现」六字段是否 `lesson add` 入台账、是否 promote 为通用经验，由主会话裁决。
- primary 门 hint 文案微调为「…for every auditor/reviewer assignment in the chain.」（消息主体格式未变，既有 856 行断言不依赖 hint）。
