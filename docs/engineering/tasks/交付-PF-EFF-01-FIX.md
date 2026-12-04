---
title: 交付 · PF-EFF-01-FIX lane 契约散文与夹具同步（审计 F1–F6 修复）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 7af490f3ffa084a2ed8803aaf70d3a591648febe
---

# 交付 · PF-EFF-01-FIX

## 一句话结果

按独立审计 F1/F2（P1）与 F3/F4/F5/F6（P2/P3）把 lane 协议与机器夹具收敛到单一语义源：SCOPE-SIGNAL-MISMATCH 触发条件在 §2.3 散文与 fixture reasonCodes 中同步改为"守卫 floor 高于声明道才触发"（at-floor 由 PF-EX-ATFLOOR 钉死，P03 不改仍绿）；裁决词表统一为 `confirm|veto`（fixture verdicts、§2.4 字段、评估器输出、用例四处一致，capCounts 改为按 effectiveLane∈{L0,L1} 计数，升级记录既非 veto 也不占 light 配额）；§3.3 补齐字段级脱敏清单（任务包裁 lane/signals/cost、证据排除 lane-check 记录与 light 审计回执、回执文本裁预算/评审身份/时间）并声明违反即 S5；修复 `/**` 目录边界与 `/*` 直接子项匹配器，新增契约面守卫（pf-eff-lane 目录、plans 直接子项、协议文档），L3 正负例与各命名注入用例（ATFLOOR/BOUNDARY/STAR/STAR-SUB/UNGUARDED）入表，15 用例全量重算先红（旧匹配器 7 条不一致 exit 1）后绿（exit 0，9 confirm / 6 veto，双跑字节一致）；F4 守卫穷举缺口如实保留为残余风险；未触碰产品代码、任务包与台账，typecheck/docs:check 均 0，全量测试 933/933。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成：§2.3 第 2 步与 fixture `reasonCodes.SCOPE-SIGNAL-MISMATCH` 同为条件式（未声明 + 守卫 floor 高于声明道才触发；at-floor 不触发）；P03 未改仍 confirm；新增 PF-EX-ATFLOOR 命名边界用例，散文/夹具/评估器三方一致 | `docs/engineering/evidence/PF-EFF-01-FIX/C1.md` |
| C2 | 达成：词表统一 confirm\|veto（协议 §2.3/§2.4/§3.6、fixture verdicts+verdictSemantics、评估器输出、15 条用例期望四处一致，`"escalate"` 在夹具中 0 命中）；capCounts 按 effectiveLane∈{L0,L1} 计数，veto 记录与追溯升级记录均不占 light 配额 | `docs/engineering/evidence/PF-EFF-01-FIX/C2.md` |
| C3 | 达成：§3.3 按字段脱敏三清单 + 违反即 S5 条款；fixture 新增 `shadowAudit.redaction`（taskPackageCopy/evidenceFiles/receiptText/violation）机器清单，blinding 文本改为逐字段。接线红线（自动 redactor）归 PF-EFF-06，见未验证 | `docs/engineering/evidence/PF-EFF-01-FIX/C3.md` |
| C4 | 达成：匹配器修复（`/**` 保留目录边界、`/*` 仅直接子项）；scopeGuards 新增契约面三条（协议文档、plans/*、pf-eff-lane/**），docs-only/L0 声明改夹具即触发 checker-consumed 守卫（N04/STAR）；L3 正例 P04/负例 N05 入表；F4 残余风险以 UNGUARDED 用例 + _note + §2.3 明文保留，未隐藏 | `docs/engineering/evidence/PF-EFF-01-FIX/C4.md` |
| C5 | 达成：typecheck exit 0；全量 `npm test` 933/933 pass、exit 0（不低于判据下限）；docs:check exit 0；本回执 check-return 对基线 3d5bfbc errors=0（下方验证证据）；src/**、tests/*.test.ts、任务包 JSON、models.json、.flow.json、两份台账零改动 | `docs/engineering/evidence/PF-EFF-01-FIX/C5.md` |

## 事前自检（任务书 Pre-work self-check 回答）

- Scope and permissions：改动仅落在 5 类 allowed_paths；forbidden_paths（产品代码、测试、任务包、模型配置、台账、kit）经 `git diff --name-only` 复核零命中；未 push、未跑 gate。
- Transactions and side effects：本包为纯文档/夹具修订，无外部副作用；git 侧两次本地提交（D1 7af490f3 十文件、D2 本回执）；环境修复：worktree 的 node_modules 为指向空目录的跨树 symlink 导致 typecheck exit 127，按 PF-EFF-01 先例改为本树 `npm ci` 实体目录（gitignored，tracked diff 为零）。
- Idempotency and concurrency：评估器只读、连续双跑输出 sha256 一致；夹具 JSON 重解析通过；本 worktree 单一写者，无并发窗口。
- Rejection paths：评估器无效输入仍为 exit 2 单行 JSON 无堆栈（空用例/缺文件实测）；词表残留以 grep 退出码验证（旧 blob 上检查失败、修复后通过，先红后绿）；未删任何判据或声明来消音。
- Red lines：逐条自查——散文与夹具已同步（红绿重算证明一致）；confirm/escalate 与 confirm/veto 不再混用（夹具 grep 0 命中）；scopeGuards 缺口未隐藏（_note、§2.3 残余风险句、UNGUARDED 用例、本回执未验证四处同写）。三条红线均未命中。

## 变更文件

`docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md`
`tests/fixtures/pf-eff-lane/lane-rules.json`
`tests/fixtures/pf-eff-lane/cases.json`
`tests/fixtures/pf-eff-lane/self-check.mjs`
`docs/engineering/evidence/PF-EFF-01-FIX/C1.md`
`docs/engineering/evidence/PF-EFF-01-FIX/C2.md`
`docs/engineering/evidence/PF-EFF-01-FIX/C3.md`
`docs/engineering/evidence/PF-EFF-01-FIX/C4.md`
`docs/engineering/evidence/PF-EFF-01-FIX/C5.md`
`docs/engineering/experience/GEN-PF-EFF-01-FIX.md`
`docs/engineering/tasks/交付-PF-EFF-01-FIX.md`

## 验证证据

先红（新用例 + 新守卫入表、匹配器未修时，全量重算 15 用例）：

```
$ node tests/fixtures/pf-eff-lane/self-check.mjs
{ "ok": false, "cases": 15, "confirmed": 5, "vetoed": 3, "mismatches": 7, … }
不一致：PF-EX-P01/P02/N01/N02/UNGUARDED（旧 /* 把短路径截出空尾巴误命中）、
PF-EX-BOUNDARY（旧 /** 丢了目录边界，命中 pf-eff-lane-archive 兄弟目录）、
PF-EX-STAR（旧 /* 对真实直接子项恒不命中，期望 veto 实得 confirm）
→ exit 1
```

后绿（修复 matches() 的 `/**` 边界与 `/*` 直接子项语义后，同一命令）：

```
$ node tests/fixtures/pf-eff-lane/self-check.mjs
{ "ok": true, "schemaVersion": 1, "cases": 15, "confirmed": 9, "vetoed": 6, "mismatches": 0, … }
→ exit 0
```

其余实测（全文命令/退出码/输出见 C1–C5 证据文件）：

- 词表统一先红后绿：`git show 3d5bfbc:…lane-rules.json | grep -q '"verdicts": ["confirm", "veto"]'` → exit 1（旧 blob 是 confirm|escalate）；对修复文件同检查 → exit 0；`grep -rn '"escalate"' tests/fixtures/pf-eff-lane/` → 无输出 exit 1（夹具内 escalate 词值清零）。
- 检测器真实会红：/tmp 副本翻转 PF-EX-BOUNDARY 期望 → exit 1、mismatches 1（冻结夹具未动）。
- 无效输入：空用例 / 缺文件 → exit 2，单行 JSON 错误、无堆栈。
- 字节稳定：全量重算双跑输出 sha256 前缀一致（63fac57bc74df33e）。
- 原六用例零改动：cases.json diff 为 81 行纯新增、0 行删除；原 6 条期望值逐字未动（P03/N03 在新条件下仍各自 confirm/veto 通过）。
- 质量门：`npm run typecheck` exit 0；`npm test` pass 933 / fail 0 exit 0；`npm run docs:check` exit 0；`git diff --name-only 3d5bfbc` 仅 4 个修改文件 + 6 个新增文档（全部在 allowed_paths 内），forbidden 路径零命中。
- 本回执 check-return（批次基线 = freeze 提交 3d5bfbc，D1 已提交、回执未提交时运行）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-01-FIX.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-01-FIX.md --base=3d5bfbc
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-01-FIX.md` (docs/engineering/tasks/交付-PF-EFF-01-FIX.md:46) (fix: Remove that path from ## 变更文件, or confirm whether --base points at the intended starting point)
errors=0 warnings=1
CR-03 (evidence grading) and CR-10 (separate advice from conclusion) are not in v0.1; a human samples for them.
→ exit 0（唯一 warning 为回执自声明路径——CR-12 将回执本身排除在实际差异外，属预期，与 PF-EFF-01 同型；补录本段输出后复跑同命令，结果不变）
```

## 未验证

- 审计原文不全：required_reading 指向的 `docs/engineering/tasks/交付-PF-EFF-01-AUD.md` 在本 worktree 不存在（findings 仅以任务判据摘要形式可用）。F7 未被任何判据覆盖、F8 全文不可得，本包无法逐字对照修复——按任务书只修 F1–F6，F7/F8 内容留 lead 补档后核对，不得视为已排除。
- F4 残余风险按设计保留：scopeGuards 仍是示例子集，未守卫路径不产生自动 floor（PF-EX-UNGUARDED 钉死）；对全仓穷举"还有哪些路径应入守卫"未做，归 PF-EFF-06/07。
- C3 的字段级脱敏是契约文本 + 夹具数据，无接线的自动 redactor；真实遮蔽行为要到 PF-EFF-06 接线后才可实测。
- 新守卫的广度（尤其 `docs/engineering/plans/*` 覆盖全部 plans 直接子项）未经历史批次回测——PF-EFF-02 retro coding 若发现误判，按校准证据走 schemaVersion 修订，不改本批期望值。
- 评估器为参考实现，产品入口（dispatch/check-return 接线）未验证；gate、独立审计与验收归主会话。
- 以上均为"未验证"而非"已排除"；status=DONE_WITH_UNVERIFIED 与本节一致。

## 自决记录

- 决定：契约面守卫复用既有 `contracts`（floor L2）而非新增信号 id。原因：F6 只要求 docs-only/L0 声明改夹具/协议即触发，L2 floor 已足够且不动 13 信号词表（PF-EFF-02 按词表编码历史批次，动词表代价更高）；影响：PF-EX-P05/N04 以 contracts 声明与否区分 confirm/veto，本任务自身即 P05 形态（L2 + contracts 声明 → at-floor confirm，F1 语义在真实回执上自洽）。
- 决定：协议文档的守卫写成"精确路径 + `docs/engineering/plans/*`"两条并存。原因：判据逐字要求守卫协议文档（精确路径），而 `/*` 词法只有引入 `/*` 形态守卫才能被 STAR 用例先红后绿地验证；plans/* 同时覆盖 source_of_truth 文档；影响：plans/ 顶层文件全部进入 contracts 守卫面，广度未经历史回测（见未验证），lead 可裁决收窄。
- 决定：ATFLOOR/BOUNDARY/STAR/STAR-SUB/UNGUARDED 做成 cases.json 永久命名用例而非 /tmp 临时注入。原因：任务书 self_check 要求"重算全部用例 + 注入"，入表后每次重算都回归保护，临时注入会随会话蒸发；影响：用例数 6→15，评估器输出计数变化已在证据记录。
- 决定：schemaVersion 保持 1。原因：本轮为语义修复与新增用例/字段，结构形态未破坏既有消费方（lanes/signals/recordFields 等键不变，redaction/verdictSemantics 为附加键）；影响：若 lead 认为词表统一属破坏性变更，可在 PF-EFF-02 派单前统一 bump，本包不自决改版本。
- 决定：回执路径列入 ## 变更文件 并保留 check-return 的自声明 warning。原因：与 PF-EFF-01 同型（CR-12 本身把回执排除在实际差异外，warning 非 error）；影响：errors=0 满足 C5，warning=1 已在本节说明。
- 决定：红绿主对使用"同一命令 self-check 修复前 exit 1 → 修复后 exit 0"，而非翻转冻结用例。原因：夹具是下游冻结契约，先红靠"新增期望对齐修复后语义"自然产生，不改任何既有期望；影响：冻结文件全程未被临时改动，翻转检测用 /tmp 副本另行演示。

## 需要人工复核

- lead 需补档或指认 `交付-PF-EFF-01-AUD.md` 的实际存放位置，核对 F7 内容与 F8 决议是否已被本批覆盖；F7/F8 未逐字对照前，不得按"全部 findings 关闭"验收。
- 新守卫广度（plans/* 是否过宽、是否应改为仅协议文档 + fixture 目录两条）需要 lead 确认后 PF-EFF-02 再按此表对历史批次编码。
- 本任务自身的 lane-check 记录（L2 + contracts 声明，恰好 at-floor confirm）应在最终 HEAD 上按新 §2.3 重记一次，供 PF-EFF-06 接线时作为黄金样例；本执行器不代记。
- GEN-PF-EFF-01-FIX.md 为脱敏提案，`lesson add` 捕获与是否 promote 由主会话裁定。
- gate、批次 review pack 与正式验收归主会话执行；本执行器未运行 gate、未 push。

## 需要决定

- needs: lead
- blocking: false
- question: 契约面守卫的广度是否按现表冻结（contracts += PF-EFF-LANE-PROTOCOL.md 精确路径 + docs/engineering/plans/* + tests/fixtures/pf-eff-lane/**），还是收窄为仅协议文档 + 夹具目录两条？
- options: 按现表冻结 v1 并让 PF-EFF-02 用历史批次实测 plans/* 误伤率；收窄为两条精确/递归守卫、plans/* 留待接线批；维持现表但把 plans/* 拆为独立信号以便 floor 单独调整。
- recommendation: 先按现表冻结，PF-EFF-02 回测出现 floor 误判时以 schemaVersion v2 修订并留校准记录，不在本包口头预裁剪。
- consequence: 广度决定 plans 顶层文档日常编辑的最低审查深度——过宽则 L2 负担上升、light 样本被挤占，过窄则改契约文件可被 L0 声明绕过，直接影响 S2 触发概率。

## 派单预算

- Effective minutes: 45；Extension minutes: 20；Source: package；Confidence: medium；Basis: docs/fixture synchronization after the independent audit。
- Primary: cc-qwen38-flash；Fallback identities: mimo-flash；本执行器为 DSH 外部派发 builder 会话；未改派单配置。
- requireCommit: true（已满足：D1 7af490f3 含全部工件，D2 提交含本回执）；checkReturn: true（对基线 3d5bfbc 自检 errors=0，见验证证据）；delivery.base: HEAD = 3d5bfbc（freeze 提交，已入库）。

## 经验系统交付检查

- 命中：任务书 ## Experience 为"无候选注入、仅 note"（"F1/F2 show why prose and machine fixture need a single semantic source"）；本执行器未重复 lesson suggest（三源检索由主会话派单前完成），按任务书 note 记录。
- 采纳：note 的"单一语义源"直接决定修复顺序——先把条件语义写进机器表（reasonCodes/verdicts/capCounts），散文只做同条款引用，最后用命名用例钉边界；结果 15/15 全量重算绿。
- 未采纳：无（未注入候选）。
- 新增：1 条六字段发现（见下），脱敏版已写入 `docs/engineering/experience/GEN-PF-EFF-01-FIX.md`——仅提案，未改 docs/kit、未写任何台账（lesson add 归主会话）。

## 本次发现

- 触发信号: 审计同时命中"散文无条件、实现有条件"与"通配匹配器丢目录边界"两类缺陷，且缺陷在无真实调用方时因守卫表只有精确路径而休眠
- 一句话结论: 条件语义只写进机器表、散文引用同一条款；任何 glob 形态首次允许入表前，先为 at-floor/兄弟前缀/直接子项各钉一条命名用例让旧实现跑出红，否则修复只能靠人脑对照
- 证据: 本批先加用例与守卫不改匹配器 → 全量重算 exit 1（7 条不一致，覆盖误命中与漏命中双向）；修后同命令 exit 0（15 用例 9/6，双跑 sha256 一致）；翻转任一负例期望即 exit 1；词表检查对旧 blob exit 1、新文件 exit 0；详见 `docs/engineering/evidence/PF-EFF-01-FIX/C1.md` 至 C5.md
- 适用范围: 一切"文档定义枚举/触发条件、下游按表消费"的协议批次的修复包；含前缀/通配匹配的参考实现；按文件而非按字段投喂的盲评 allowlist
- 失效条件: 散文改为由机器表自动生成、或真实接线入口取代参考评估器后，"同批人工对照"义务消失，回归责任移交给入口测试
- 复核日期: 2027-06-04

## 建议

- 建议主会话在最终 HEAD 上补一份本任务的 lane-check 记录样例（at-floor confirm 形态），与 P05 用例互为文字/机器对照，供 PF-EFF-06 接线测试直接使用。
