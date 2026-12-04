---
title: 交付-PF-OBS-01A3-FOLLOWUP
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, qwen3.8-flash)
last_verified: 2026-12-04
verified_against: 4fc4060
---

# 交付-PF-OBS-01A3-FOLLOWUP · PF 观测台 A3 后续

## 一句话结果

落实 A3 后续四项 lead 口径中的三项：latest 改为**只按可证日期**选主（front matter
`last_verified` YYYY-MM-DD，文件名日期记号回退；哈希序退役；并列/缺失出名诊断且条目不绑定任何
版本），evidence 类别**递归一层**（`evidence/<TASK>/*.md` 进 documents[]，metadata-only、共享
200 预算、路径派生 id 真实树 406 条全唯一），两个容量上限改为**聚合诊断 + 保守 unknown**
（`git-probe-cap`/`git-status-cap` + `statusTruncated`，不再静默把未知当干净）；F2 的
freshness `state=unknown`/`value=null` 形状已实现并实证可行，但被 allowed 外的 A4 冻结消费者
（observatory D6 测试 + 禁改 plugin 读取点）挡住，按边界回滚并以补丁+决定项移交 lead。
先红后绿齐备，全量 `npm run check` 899/899/0 失败、typecheck 与 docs:check exit 0，
未 push、未跑 gate、历史证据零触碰。

## 变更文件

（commit 拆分见「逐条判据」F6 与证据 F6.md；本节只列路径。）

D1（已提交，短哈希 4fc4060）：

- `src/core/project-status.ts`
- `src/commands/project-status.ts`
- `tests/project-status-core.test.ts`
- `tests/project-status.test.ts`
- `tests/fixtures/project-status/golden.json`
- `tests/fixtures/project-status/cross-order/README.md`
- `tests/fixtures/project-status/cross-order/OLD.md`
- `tests/fixtures/project-status/cross-order/NEW.md`
- `tests/fixtures/project-status/workspace/docs/engineering/evidence/child-note.md`
- `tests/fixtures/project-status/workspace/docs/engineering/evidence/d-evidence/child-note.md`
- `tests/fixtures/project-status/workspace/docs/engineering/evidence/d-evidence/second.md`
- `docs/DESIGN.md`

D2（本回执第二提交）：

- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F1.md`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F2.md`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F3.md`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F4.md`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F5.md`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F6.md`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/red-core.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/red2-cli.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/full-green.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/typecheck-final.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/f2exp-core.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/f2exp-cli.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/f2exp-obs.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/f2-freshness-shape.patch`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/counts-c662687-old.json`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/counts-c662687-new.json`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/counts-head-old.json`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/counts-clone-new.json`
- `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/scan-self-postd2.json`
- `docs/engineering/experience/GEN-PF-OBS-01A3-FOLLOWUP.md`
- `docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md`

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| F1 | **达成**。日期选主（含 ISO 时间戳归一与文件名唯一记号回退）；并列→conflict+`latest-version-tie`、缺失→unknown+`latest-version-undated`，均不绑定版本、不静默择一；哈希序退役；交叉夹具哈希序与日期序严格相反；先红（哈希序选旧版 AssertionError）后绿 | `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F1.md` |
| F2 | **未达成（边界阻塞，待 lead 裁决）**。形状本身已在最终树上落地验证：allowed 侧仅 12 处机械断言 + golden 重生成即绿；但 forbidden 的 `plugin/observatory-detail.mjs:465` 与非 allowed 的 `tests/observatory-detail.test.ts` D6 硬编码旧形状，套上即红（实测 13/14 fail=D6）。为守住「全量 0 failed + 必须提交 + 禁改 plugin」交付回滚，补丁与决定随证据移交 | `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F2.md` |
| F3 | **达成**。`evidence/<TASK>/*.md` 进 documents[]（类别 evidence、metadata-only）；一层封顶、`.md` only、隐藏/符号链接跳过；整类共享 200 预算；路径派生 id 稳定、不重复、与顶层同名不冲突。132 文档真实基线重跑 132→144（+12，diagnostics 逐项不变）；当前树重跑 213→406（evidence 197，406 id 全唯一，24 处跨目录同名实测无冲突） | `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F3.md` |
| F4 | **达成**。>600 探针 cap：`scan.truncated=true` + 聚合 `git-probe-cap`（含被截数量），未探路径保持 no-git-facts unknown；>5000 status 行：`git-status-cap` + `statusTruncated`，该 worktree 相关 freshness 保守 unknown（实测原实现超 cap 会静默读 current——红用例钉死）；大输出夹具经内部 cap 缝验证，CLI 不传、生产默认不变 | `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F4.md` |
| F5 | **部分达成**。typecheck exit 0；`node --test tests/*.test.ts` 899/899、fail 0（≥887 ✓）；docs:check exit 0；定向测试覆盖 F1/F3/F4 全部判据点并先红后绿（F2 无绿色交付项，见上）；check-return --base=1fced07 结果见证据（errors=0；含回执自声明结构性 warning） | `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F5.md` |
| F6 | **达成**。D1=4fc4060 仅产品/测试/设计 12 文件；D2 仅证据/回执/GEN；全部 ⊆ allowed、forbidden 扫描零命中（含 plugin、任务包、历史 A3/A3-FIX 证据、agent-runs/quota 台账）；未 push（origin/main 仍 bca8e90）；未跑 gate（gate-latest.json 不存在，属主会话）；真实仓库口径全走 /tmp archive/clone，本仓零写入 | `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F6.md` |

## 验证证据

先红（原源码 = setup 1fced07 的 `git archive` 独立副本 + 本批新测试，命令
`node --test tests/project-status.test.ts`）：

```text
✖ F1: cross-worktree receipts pick the newest provable date, never the hash order
  AssertionError: the 2026-12-01 version is latest regardless of hash order
✖ F3: evidence/<TASK>/*.md enters documents[] one level deep; ids are stable and clash-free
  AssertionError: a level-one evidence markdown enters documents[]
✖ F4: the git probe path cap reports an aggregate diagnostic and truncation
  AssertionError: a cap hit always surfaces on scan.truncated
✖ F4: a git status line-cap hit degrades the worktree to unknown, never silently current
  AssertionError: unobservable dirty/untracked must never read as current  (actual 'current')
ℹ tests 31  ℹ pass 27  ℹ fail 0→4  exit 1
```

（core 侧新导出缺失致整文件红：`raw/red-core.txt`；全量红/绿原文在 `raw/red2-cli.txt`、
`raw/full-green.txt`。）

后绿（实现后同一命令 + 全量 + 门禁）：

```text
$ node --test tests/project-status-core.test.ts tests/project-status.test.ts
ℹ tests 63  ℹ pass 63  ℹ fail 0  exit 0
$ node --test tests/*.test.ts
ℹ tests 899  ℹ pass 899  ℹ fail 0  exit 0
$ npm run typecheck → exit 0   $ npm run docs:check → exit 0
```

F2 实验红（保留失败状态）：allowed 侧 `raw/f2exp-core.txt`/`raw/f2exp-cli.txt`（仅
`freshness.value==='unknown'` 机械断言红），allowed 外
`raw/f2exp-obs.txt`：14 用例 **fail 1 = D6**（`dirty non-ASCII file must be unknown,
never current`）。形状补丁与消费者改点全文见 `raw/f2-freshness-shape.patch`。

check-return（base=1fced07）：exit 0，errors=0；warning 为 CR-12 回执自身「声明未变更」
结构性提示（与 A3-FIX 同口径）。原文摘要记录于 `docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F5.md`。

## 未验证

1. **>600 探针 / >5000 status 行的真实规模触发**：本仓库 406 探针项、状态记录远低于阈值，
   cap 行为仅由 CLI 内部 cap 缝（生产默认不变）+ 小夹具验证；真实大仓端到端未跑。
2. **F2 形状交付后的 D6 终态绿**：补丁列出 observatory 测试与 plugin 的精确改点，但在边界内
   未实际落地验证（越界禁改）。
3. Windows/Linux 与不同 git 版本的 `-z`/status 形态（沿用 A3-FIX 未验证口径，本机
   macOS + git 2.34 系）。
4. MCP 宿主与 UI 消费方对新增 evidence 一层条目、`latestReceipts[].sha256=null`、新诊断码的
   呈现（本仓 plugin 不读这些字段；宿主渲染未重验）。
5. 浅克隆/ref 展开等历史未验证面维持 A3 口径，本批未扩。

## 自决记录

- F2 回滚而非越界或提交红树：形状实验完整执行并保留全部失败输出后回滚，把「形状 + 边界外
  消费者」作为原子变更移交 lead（判据与红线互斥时，选择守边界并如实报未达成）。
- F4 用 `gitProbePathCap`/`gitStatusLineCap` 内部缝验证 cap：避免为测试造 601+ 文件与数千
  git 子进程；CLI 从不传参，生产默认与 JSON 契约不变。
- `statusTruncated` 在 `decideDocumentFreshness` 中排在 `!available` 之后、`dirty||untracked`
  之前：被截的脏/未跟踪集合不可信，必须先短路，防止空集被当"干净"。
- 任一版本缺可证日期即整组判 undated（即便其余版本有日期）：不把"无日期"降格为"最旧"，
  杜绝新的静默择一。
- 顺带修正 status 记录计数的尾部 NUL 伪空字段 off-by-one（恰好 5000 行旧实现会误判超限跳过）；
  属 F4 同一处的保守处理，non-goals 允许。

## 需要人工复核

- **F2 决定项**（见「需要决定」）：补丁已备，等 lead 扩边界或撤口径。
- `latestReceipts/latestDecisions.sha256` 由 `string` 放宽为 `string|null`（仅不可判定时为
  null）：本仓 plugin/tests 无读取方，但任何批外消费方需知悉。
- check-return 的回执自声明 warning 属结构性、非阻断。
- D2 提交后按 F5.md 复跑确认 exit 0 一致；gate、审计评分、最终合并裁决均属主会话。
- 真实树重跑显示大量 `expired`（clone：current 2 / expired 90 / unknown 314）是历史材料
  verified_against 滞后的事实，不是本批引入的行为变化；如要收敛另批处理。

## 需要决定

- needs: lead
- blocking: true
- question: F2 形状（undecidable → state=unknown/value=null）与本包边界互斥——allowed 外消费者
  （`tests/observatory-detail.test.ts` D6）与 forbidden 的 `plugin/observatory-detail.mjs:465`
  硬编码旧形状；是否新开小包把这两个文件纳入 allowed，并按 `raw/f2-freshness-shape.patch`
  与形状改动一并原子落地？
- options: A) 扩边界后续批落地（core 1 hunk + allowed 12 断言 + golden + D6 2 处 + plugin 1 行
  + DESIGN 定稿）；B) 撤回 F2 口径，DESIGN 正式维持 A3 形状并关闭该 P2
- recommendation: A——口径本身正确（与计划 §二「unknown 的 value 为 null」一致），冲突只是
  派单边界遗漏；补丁与红绿证据已备齐，后续批成本一次门禁
- consequence: 不裁决则 freshness Fact 形状与计划 §二持续张力，本判据悬置；选 B 需同步改
  DESIGN §5.20.1 与任务口径登记
- 结案注记（F6 簿记，2026-12-04）：lead 选方案 A，本决定项已由后续小包 **PF-OBS-01A3-F2** 闭合
  （core Fact 形状 + observatory detail 适配器 + D6 + golden 同批原子落地，回执
  `docs/engineering/tasks/交付-PF-OBS-01A3-F2.md`）。本回执 status 相应更正为
  DONE_WITH_UNVERIFIED、verified_against 更正为 D1=4fc4060；「未验证」第 2 条（F2 形状交付后的
  D6 终态绿）已在该包验证闭环。

## 发现分级

- P2 修复已落地：latest 哈希序择主（audit F2）——日期选主 + 双诊断码 + 空绑定。
- P3 修复已落地：探针/status cap 静默降级（audit F5/F6）——聚合诊断 + 保守 unknown。
- P3 修复已落地：evidence 平铺不递归（audit F7）——一层递归 + 共享预算。
- P2 悬置：freshness unknown 形状（audit F3/本批 F2）——阻塞于边界外冻结消费者，待裁决。
- 新发现（P3）：任务包把 F2 定为「只改形状与 golden」属派单侧消费者盘点遗漏，已入经验提案。

## 经验系统交付检查

- 采用 L-001（跨入口一致性）：F1 日期选主与 F4 statusTruncated 判定全部收敛在
  `src/core/project-status.ts` 单一投影/纯函数，命令层只观测与注入（cap 缝不改判定）；
  golden/CLI 断言与 JSON 同源，adopted 后无分叉。
- 采用 L-002（判据收敛到接受 unknown 的共享纯函数）：`decideDocumentFreshness` 新增
  statusTruncated 分支即全入口生效，命令层零解释。
- 新增通用候选 1 条：契约形状变更前先穷举全部消费者（含边界外入口），已按脱敏六字段写入
  `docs/engineering/experience/GEN-PF-OBS-01A3-FOLLOWUP.md`（仅提案，未动台账与 docs/kit）。

## 本次发现

- 触发信号: 任务判据要求把共享投影某字段从「有值」改为「空值+状态位」，且历史批次的展示适配或冻结测试直接读取旧值
- 一句话结论: 契约形状变更与其全部消费者必须同批原子落地，动手前先对边界外入口做 grep 盘点；装不下就拆批或扩 allowed，而不是套上形状让红测试悬置
- 证据: 本批 F2 实验——allowed 侧 12 处机械断言+golden 即绿（raw/f2exp-core/cli.txt），allowed 外 D6 必红（raw/f2exp-obs.txt fail 1）；回滚后 899/899 全绿
- 适用范围: 多入口共享一份投影/信封的工具（CLI、适配层、宿主卡片、金样测试）的任何输出形状收紧或放宽
- 失效条件: 存在集中式消费者注册表或类型级全仓引用检索能保证「改形即知全量读取方」时
- 复核日期: 2027-03-04

## 建议

- lead 按「需要决定」二选一后，若选 A 由后续小包一次落地 F2 全套改点（补丁已逐行给出）。
- 后续观测批可用本批同缝在真实大仓演练 cap 诊断（>600/>5000 实触发），再议 cap 缝是否转公开选项。
- `expired` 90 条提示历史回执 verified_against 普遍滞后，若要收敛建议单独材料批。
