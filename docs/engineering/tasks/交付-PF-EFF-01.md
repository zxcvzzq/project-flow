---
title: 交付 · PF-EFF-01 lane protocol and independent pre-build check
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 2350eb00c946dd230afb639dfca616451a0439ae
---

# 交付 · PF-EFF-01 lane protocol and independent pre-build check

## 一句话结果

冻结了效率试点的分道协议：`docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md` 定义 L0–L3 入场/允许改动/证据/禁用捷径/升级（L2/L3 保留完整独立审计、L1 排除 UI state、evidence denominators、permissions、migrations、contracts、sandbox、recovery 七类），定义 100% 非抽样的建前独立分道检查（lead 指派、独立只读会话复核、escalate-only 否决、16 字段追加式记录、scope-guard 对照在执行前捕获误分类）与盲态全链 shadow 审计（同冻结 deliverySha+回执 blob、allowlist 模板结构性遮蔽、双侧封存后比对、分歧即 hold、S1–S6 精确停止条件、三次 light 上限），并交付机器可读夹具（lane-rules 决策表 + 6 个手判用例 + 只读评估器，红绿与无效输入退出码实测），供 PF-EFF-02/06/07/08 直接消费；未改任何产品代码。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成：§1 每道含 entry/allowed changes/required evidence/forbidden shortcuts/escalation 五块与正负例；fixture lanes.L2/L3.audit=full-independent、L1.excludedSignals 与判据七项逐字一致 | `docs/engineering/evidence/PF-EFF-01/C1.md` |
| C2 | 达成：§2.1–2.5 定义 100% 覆盖、指派者/检查者、输入、veto、记录字段（fixture 枚举 16 项）、冲突路径与执行前误分类检测（SCOPE-SIGNAL-MISMATCH）；非抽样 | `docs/engineering/evidence/PF-EFF-01/C2.md` |
| C3 | 达成：§3.1–3.6 定义同冻结交付、独立干净会话、allowlist 构造式盲态、封存后比对、分歧 hold、S1–S6 与三次上限 | `docs/engineering/evidence/PF-EFF-01/C3.md` |
| C4 | 达成：决策表夹具 + 3 正例/3 负例手判用例 + 只读评估器；全量重算 exit 0、翻转负例期望 exit 1、注入未知枚举 exit 2（无堆栈）、双跑字节一致 | `docs/engineering/evidence/PF-EFF-01/C4.md` |

## 事前自检（任务书 Pre-work self-check 回答）

- Scope and permissions：改动仅落在 5 类 allowed_paths；未触碰 forbidden_paths、任务包、判据、agent-runs/quota 台账；无远端操作。
- Transactions and side effects：全部为新增文件（无覆盖既有文件）；git 侧仅两次本地提交（D1 工件、D2 本回执），不 push、不跑 gate；环境修复见自决记录第一条。
- Idempotency and concurrency：文档与夹具内容确定；评估器只读、双跑输出 sha256 前缀一致；本 worktree 单一写者，无并发窗口。
- Rejection paths：评估器对未知 lane/signal、坏 JSON、schemaVersion 不一致一律 exit 2 单行错误；协议 §2.5 规定 hold 而非静默放行；红步失败通过补全回执修复，未删任何声明来消音。
- Red lines：三条逐条核对（回执自决记录第 6 条），均未越线：auditor 不选自己的道（§2.2/§4.1）、light 道不得压制 in-scope 矛盾（§4.1 第 2 条 + S1）、建前检查不抽样（§2.1 第 3 条 + S2）。

## 变更文件

`docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md`
`tests/fixtures/pf-eff-lane/lane-rules.json`
`tests/fixtures/pf-eff-lane/cases.json`
`tests/fixtures/pf-eff-lane/self-check.mjs`
`docs/engineering/evidence/PF-EFF-01/C1.md`
`docs/engineering/evidence/PF-EFF-01/C2.md`
`docs/engineering/evidence/PF-EFF-01/C3.md`
`docs/engineering/evidence/PF-EFF-01/C4.md`
`docs/engineering/experience/GEN-PF-EFF-01.md`
`docs/engineering/tasks/交付-PF-EFF-01.md`

## 验证证据

同一命令对批次基线 fa2cc10（本波 setup 提交）先红后绿。

先红（草稿回执，仅 front matter + 一句话结果）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-01.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-01.md --base=fa2cc10
[error] CR-02 criterion C1 does not appear in the receipt body
[error] CR-04 Missing ## 变更文件 section; cannot check changed paths
[error] CR-06 No red-before-green record: need "先红" before "后绿", or exit 1 before exit 0
[error] CR-12 actual change not declared in ## 变更文件: `docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md`（另 8 条同型，D1 九文件全部列出）
[error] DOC-01 doc_impact update path does not appear in ## 变更文件
[error] CR-13 missing required section ## 需要决定
errors=20 warnings=0
→ exit 1
```

后绿（补全各节、声明全部变更文件后，同一命令）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-01.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-01.md --base=fa2cc10
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-01.md` (docs/engineering/tasks/交付-PF-EFF-01.md:44) (fix: Remove that path from ## 变更文件, or confirm whether --base points at the intended starting point)
errors=0 warnings=1
→ exit 0
```

（唯一 warning 是回执自声明路径——CR-12 将回执本身排除在实际差异外，属预期；完整输出留存 /tmp/pf-eff01-cr-green.log。）

夹具与回归（逐条命令、退出码与关键输出全文见 C1–C4 证据文件）：

- 评估器全量重算 6 用例与手判一致（3 confirm / 3 veto，mismatches 0）：exit 0；字节稳定（双跑 sha256 前缀同为 afc35d1de2b9b41a）。
- 负例检测器真实会红：/tmp 副本翻转 PF-EX-N01 期望 → exit 1（frozen 夹具未动）。
- 无效输入：注入未知 signal id → exit 2，单行 JSON 错误、无堆栈。
- fixture 探测：L1 excludedSignals 七项逐字一致；L2/L3 audit 全独立+不抽样 → true；recordFields 16 项；stopConditions= S1..S6 共 6 条；shadow cap=3、allowlist 盲态与"双封存后比对"字段在位。C2/C3 的 4 组探测命令全部 exit 0。
- `npm run check`（typecheck + 全套 933 测试）exit 0，933 pass / 0 fail；`npm run docs:check` exit 0；`node src/cli.ts doc check --json` exit 0（ok:true, checked 7, errors 0——新文档不在纳管清单内，未产生回归）。
- 越界自查：git 实际差异（基线 fa2cc10 起）= 声明的 9 个工件文件 + 本回执，全部在 allowed_paths 内；forbidden_paths 零改动（任务包 JSON、models.json、src/**、tests/*.test.ts、两份台账均未出现在 diff 中）。
- 未运行 gate（归主会话）、未 push、未改任务包/判据/allowed_paths。

## 未验证

- 协议的强制执行面（dispatch 无 lane-check 记录即拒绝、check-return 校验记录字段）本包不接线，属 PF-EFF-06；夹具评估器只是参考实现，未经产品入口验证。
- scopeGuards 为"示例且完整"未证明：16 条路径逐一存在（已实测），但相对真实仓库未做穷举审计，漏配守卫风险未排除——归 PF-EFF-06/07 补全。
- 历史批次对照（10–15 批 retro coding）未做，floors 与历史事实是否吻合属 PF-EFF-02 校准，本包不宣称已验证。
- shadow 审计、三次上限计数与 hold 流程是过程定义，尚无真实 pilot 批次走过全流程。
- L2/L3 对七个排除主题的拆分边界是本包自决（见自决记录），未经 lead/Astra 确认前不得视为定稿。
- 正式 gate、独立审计与验收裁定归主会话；本执行器未运行、不代跑。
- 以上为"未验证"而非"已排除"；status=DONE_WITH_UNVERIFIED 与本节一致。

## 自决记录

- 决定：把 node_modules 由跨树 symlink 换为本树 npm ci 实体目录。原因：symlink 不匹配 .gitignore 的 node_modules/ 尾斜杠模式，git status -uall 将其计为未跟踪变更，任何带 --base 的 check-return 都会多一条 CR-12 噪音；影响：worktree 本地、无 tracked diff、测试全绿（933/933），主树 node_modules 未动。
- 决定：七个 L1 排除主题按"仓库内可全验"（ui-state/evidence-denominator/contracts → floor L2）与"遏制/外部/不可逆"（permissions/migrations/sandbox/recovery + routing-quota/remote-or-irreversible/calibration-denominator → floor L3）拆分。原因：判据只要求 L1 排除它们，未给二分法；影响：veto 强度写入 fixture v1，需 lead 确认（见需要决定），改动须 bump schemaVersion。
- 决定：SCOPE-SIGNAL-MISMATCH 仅在未声明守卫把 floor 抬到 claim 之上时触发（声明相符的 guarded 路径不误报）。原因：否则任何 L2 声明 + guarded 文件的正例都会被误杀，正负例无法共存于一张表；影响：评估语义已写入 C4 手判表，PF-EFF-06 须照此实现。
- 决定：红绿负例演示用 /tmp 翻转副本而非改冻结算例。原因：夹具是下游冻结契约，自检不得顺手改期望值；影响：C4.md 中三条退出码输出均可复跑。
- 决定：按 56 计划惯例分两次本地提交（D1 工件 2350eb00、D2 回执），回执 verified_against 绑 D1 完整 SHA。原因：requireCommit 且回执 blob 须与提交一致；影响：审计可分别取 D1/D2 blob 核验。
- 红线自查：三条红线逐条对照协议条款，均通过——auditor 不选自己的道（§2.2/§4.1.1）、light 道不压制 in-scope 矛盾（§4.1.2）、建前检查不抽样（§4.1.3/§2.1）。

## 需要人工复核

- lead 在最终 HEAD（D2 提交后）复跑本回执末尾命令一次，确认 errors=0 且 warnings=1 即本节所述自声明项；本执行器自检输出留存 /tmp。
- L2/L3 floor 拆分与 guard 示例清单需要 lead/Astra 确认后，PF-EFF-02 才能按此对历史批次编码（否则误分类统计的分母本身有争议）。
- 六字段记录与"追加式、supersede by id"的 lane-check 记录形态将直接决定 PF-EFF-06 接线范围，若 lead 想增删字段请在 06 派单前提出。
- 本次发现 1 条六字段经验与 GEN-PF-EFF-01.md（已脱敏，仅提案）是否 `lesson add` 捕获 / 走 promote，由主会话裁定。
- gate、批次 review pack 与正式验收归主会话执行。

## 需要决定

- needs: lead
- blocking: false
- question: 批准七个 L1 排除主题到 L2（ui-state、evidence-denominator、contracts）与 L3（permissions、migrations、sandbox、recovery，另含 routing-quota-config、remote-or-irreversible、calibration-denominator）的 floor 拆分，并按 lane-rules fixture v1 冻结？
- options: 批准现拆分并冻结 v1；调整个别主题 floor 并 bump schemaVersion 后再放 PF-EFF-02；暂不裁决，试点首波仅按 L2/L3 全审运行（light 道空置）。
- recommendation: 先批准现拆分冻结 v1，PF-EFF-02 对历史批次 retro coding 若出现 floor 误判，再以 schemaVersion v2 修订并留校准记录。
- consequence: floor 决定建前 veto 的松紧——过松则 S2/S4 触发概率升高，过紧则 light 样本不足，PF-EFF-08 的配对读出将失去对照组。

## 派单预算

- Effective minutes: 60；Extension minutes: 25；Source: package；Confidence: medium；Basis: PF-EFF first wave from the approved pilot; one builder and one independent audit; estimate covers implementation, tests and evidence.
- Primary: cc-qwen38-flash；Fallback identities: mimo-flash；Agent / model: claude / qwen3.8-flash；effort: unknown；Calls: 1；Tokens: unknown。
- requireCommit: true（已满足：D1 2350eb00 含全部工件，D2 提交含本回执且 blob 与磁盘一致）；checkReturn: true（对基线 fa2cc10 自检 exit 0，见验证证据）；delivery.base: HEAD = fa2cc10（启动 setup 提交）。
- 本执行器为 DSH 外部派发 builder 会话；未改派单配置、未自跑 gate。

## 经验系统交付检查

- 命中：任务包 candidates 为空（"No candidates injected"），无可采纳/未采纳条目；三源检索结论按任务书 note 记录（New protocol; existing PF audit and receipt lessons apply），本执行器未重复 lesson suggest。
- 采纳：无（未注入候选）；未采纳：无。
- 新增：1 条六字段发现（见"本次发现"），脱敏版已写入 `docs/engineering/experience/GEN-PF-EFF-01.md`——仅提案，未改 docs/kit、未写任何台账（lesson add 归主会话）。

## 本次发现

- 触发信号：协议类批次判据全为"定义……"且禁改实现代码，证据面只剩散文，命令级先红后绿无处安放
- 一句话结论：把验收规则翻译成机器可读决策表夹具加只读评估器，正例应放行、负例必须拦各至少一条，且翻反任一负例期望评估器必须变红——无代码包因此仍有退出码证据，下游消费表而非转述
- 证据：本批 6 用例全量重算与手判一致（exit 0，3 confirm / 3 veto），/tmp 副本翻转一个负例期望后 exit 1，注入未知枚举值 exit 2 且无堆栈，连续两次运行输出 sha256 前缀一致
- 适用范围：可把规则表达为"枚举 + 映射 + 记录字段"且有下游消费者的协议/规范/门禁语义冻结批次
- 失效条件：宿主已把同一决策表接入真实 CLI/MCP 入口时改测真实入口；规则纯价值判断无法表格化时不适用
- 复核日期：2027-06-04
