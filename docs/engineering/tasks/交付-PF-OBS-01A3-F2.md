---
title: 交付-PF-OBS-01A3-F2
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, qwen3.8-flash)
last_verified: 2026-12-04
verified_against: fdb657e
---

# 交付-PF-OBS-01A3-F2 · PF 观测台 A3-F2 · freshness unknown 形状与冻结消费者对齐

## 一句话结果

闭合 FOLLOWUP 悬置的 F2：无法判定的文档 freshness Fact 改为 **state=unknown / value=null**
（共享 `factUnknown`，reason 保留），可判定的 current/expired 保持 state=known + 实际三态字符串
零降级；冻结消费者同批对齐——observatory detail 视图按 `state` 映射（known 透值，其余一律字符串
`unknown`，null 永不外泄），D6 同时断言 core 形状与视图字符串；golden 重生成仅反映 8 处形状翻转。
定向先红（12 点名）后绿（77/77），全量 `npm run check` 899/899 fail 0、typecheck/docs:check exit 0，
真实树重跑 412 条 id 全唯一、旧形残留 0。未 push、未跑 gate、历史证据零触碰。

## 变更文件

D1（已提交 fdb657e，仅产品/测试/设计）：

- `src/core/project-status.ts`
- `plugin/observatory-detail.mjs`
- `tests/project-status-core.test.ts`
- `tests/project-status.test.ts`
- `tests/observatory-detail.test.ts`
- `tests/fixtures/project-status/golden.json`
- `docs/DESIGN.md`

D2（本回执同提交，仅证据/回执/簿记）：

- `docs/engineering/evidence/PF-OBS-01A3-F2/F1.md`
- `docs/engineering/evidence/PF-OBS-01A3-F2/F2.md`
- `docs/engineering/evidence/PF-OBS-01A3-F2/F3.md`
- `docs/engineering/evidence/PF-OBS-01A3-F2/F4.md`
- `docs/engineering/evidence/PF-OBS-01A3-F2/F5.md`
- `docs/engineering/evidence/PF-OBS-01A3-F2/F6.md`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/baseline-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/red-shape.txt`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/red-adapter.txt`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/green-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/full-check.txt`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/typecheck.txt`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/docs-check.txt`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/golden-regen.diff`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/scan-self.json`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/consumer-sweep.txt`
- `docs/engineering/evidence/PF-OBS-01A3-F2/raw/check-return.txt`
- `docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md`
- `docs/engineering/tasks/交付-PF-OBS-01A3-F2.md`

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| F1 | **达成**。undecidable → `factUnknown`（state=unknown/value=null/reason 保留）；current/expired 分支逐字保留 state=known + 三态字符串，另新增 4 处 known 锁断言防降级；其他 Fact 构造零触碰（golden diff 佐证）。 | `docs/engineering/evidence/PF-OBS-01A3-F2/F1.md` |
| F2 | **达成**。`plugin/observatory-detail.mjs:469` 只在 state=known 透出 value、否则返回字符串 `unknown`（对全输入封闭，无 null 路径）；D6 同测 core `state=unknown/value=null` 与视图 `'unknown'`；历史合成 Fact 字面量同步 adopt unknown 形状（视图输出字节不变）。 | `docs/engineering/evidence/PF-OBS-01A3-F2/F2.md` |
| F3 | **达成**。latest 选主/FIX F1/F2 quotepath/F4 双 cap 诊断测试全绿；真实树重跑 412 条 id 全唯一（evidence 触 200 共享预算为可见 scan-doc-cap，非静默）、旧形残留 0；golden 重生成 diff 仅 8 处 freshness 翻转 + 派生 snapshotId。 | `docs/engineering/evidence/PF-OBS-01A3-F2/F3.md` |
| F4 | **达成**。typecheck exit 0；check 899/899 fail 0（≥899）；docs:check exit 0；定向先红（fail 12 + D6 null 中间红）后绿（77/77 exit 0）；check-return --base=6ac1ea0 exit 0/errors=0。 | `docs/engineering/evidence/PF-OBS-01A3-F2/F4.md` |
| F5 | **达成**。D1=`fdb657e` 恰 7 产品/测试/设计文件；D2 仅证据/回执/FOLLOWUP 状态更正；全部 ⊆ allowed，forbidden 清单零命中；未 push、未 gate。 | `docs/engineering/evidence/PF-OBS-01A3-F2/F5.md` |
| F6 | **达成**。FOLLOWUP 回执 status→DONE_WITH_UNVERIFIED、verified_against→4fc4060、需要决定段加结案注记（方案 A，由本包闭合）；本回执 status=DONE_WITH_UNVERIFIED、verified_against=fdb657e（D1）。 | `docs/engineering/evidence/PF-OBS-01A3-F2/F6.md` |

## 验证证据

先红 1（新形状断言 vs 旧实现，命令 `node --test tests/project-status-core.test.ts
tests/project-status.test.ts tests/observatory-detail.test.ts`）：

```text
ℹ tests 77  ℹ pass 65  ℹ fail 12  exit 1
✖ D6 / golden unknown-vs-zero / five-categories / broken-front-matter / O5 M2 ×2 /
  FIX F1 / FIX F2 / O5 M1 / F3 递归 / F4 probe-cap / F4 status-cap   （逐条点名 F2 形状断言）
```

先红 2（core 已改、plugin 未改 → 证明适配器必需）：`node --test tests/observatory-detail.test.ts`
→ D6 `AssertionError: null !== 'unknown'`（旧 `?? null` 把 null 泄漏进视图），fail 1。

后绿（同一命令集，实现落地 + `FLOW_REGOLDEN=1` 重生成后）：

```text
ℹ tests 77  ℹ pass 77  ℹ fail 0  exit 0
$ npm run check   → ℹ tests 899  ℹ pass 899  ℹ fail 0  exit 0（含 typecheck）
$ npm run docs:check → 文档校验通过  exit 0
```

原文全量在 `raw/red-shape.txt`、`raw/red-adapter.txt`、`raw/green-focused.txt`、
`raw/full-check.txt`；基线（改前 77/77 exit 0）在 `raw/baseline-focused.txt`。
check-return（base=6ac1ea0，本包 setup）：exit 0、errors=0，warning 仅回执自声明结构性
提示（与 A3/A3-FIX/FOLLOWUP 同口径）；D2 提交后复跑一致。

## 未验证

1. **DSH 宿主 GUI 对 detail 视图 `unknown` 字符串的呈现**：M4 BLOCKED 口径延续（A4），本包
   仅协议层/CLI 层实证，未重启宿主实测卡片→详情页渲染。
2. **Windows/Linux 与其他 git 版本**：沿用 A3-FIX/FOLLOWUP 未验证面（本机 macOS + git 2.34 系）。
3. **旧形状快照的视图兜底**：历史 golden/证据 JSON 里 `state=known/value='unknown'` 的消费仅由
   合成夹具路径覆盖（真实旧快照重放未做）。
4. **>600 探针 / >5000 status 行真实规模触发**：沿 FOLLOWUP 口径，仅内部 cap 缝 + 小夹具。
5. MCP `flow_project_status` 信封新形状对宿主客户端的加载（工具清单会话级缓存）沿 DSH-INT 口径。

## 自决记录

- plugin 映射 known+null 理论兜底取 `'unknown'` 而非补丁的 `null`：红线3「不得返回 null」要求
  映射全输入封闭；新形状下 known 恒带字符串，该分支不可达，取更严值。
- `plugin/observatory-detail.mjs:416` 历史合成 Fact 一并改为 state=unknown/value=null：补丁判定
  其「不受影响」，但红线2不允许任何 unknown 以 known 携带字符串；视图输出逐字节不变（D5/D6 绿）。
- 测试不止机械替换：新增 4 处 `state==='known'` 锁（current/expired 不降级）钉死红线2。
- check-return base 取 6ac1ea0（本包 setup；delivery.base=HEAD 的派单时点实体）；任务书记载的
  2b30544 是 rebase 前悬挂哈希（3b75dda 旧位），已在 F6.md 点名。
- 「本次发现」无新增：消费者盘点教训已由 FOLLOWUP 的 GEN 提案承载，本包恰为其验证闭环。

## 需要人工复核

- 主会话复跑正式 `gate` 并在最终 HEAD 重生成审查包（本包未跑，gate-latest.json 维持缺失）。
- 自决前两点对 FOLLOWUP 补丁的两处收紧，请审阅者确认口径（行为证据已附）。
- `GEN-PF-OBS-01A3-FOLLOWUP` 提案的 promote 裁决仍挂起（属 kit owner，非本包范围）。
- check-return 的回执自声明 warning 属结构性、非阻断。

## 需要决定

- needs: lead
- blocking: false
- question: 无新增决定项——FOLLOWUP F2 边界冲突已由 lead 按方案 A 裁决，本包即其落地
- options: （无）
- recommendation: 维持新口径为 project-status.v1 documents[].freshness 的冻结形状
- consequence: 后续若再收紧 Fact 形状，按 GEN 经验先盘点消费者再定边界

## 派单预算

- 计划：25 分钟 + 10 延展（source=package，confidence=high，primary=cc-qwen38-flash，
  fallbacks grok-build-fast/codebuddy-hy4；requireCommit/checkReturn=true，base=HEAD）
- 实际：同会话单轮完成 D1+D2，无换候选、无超时；先红后绿与全量门禁均按计划跑齐。

## 经验系统交付检查

- **采用 L-002**（判据收敛到接受 unknown 的共享纯函数）：判定逻辑保持
  `decideDocumentFreshness` 单点、undecidable 复用共享 `factUnknown`，适配器只按 `state` 映射
  不复制判定；adopted 后 CLI/MCP/golden/视图同源，全量 899 绿无分叉。
- **不采用**：无（本包 candidates 仅此一条）。
- **新增**：无新增（消费者盘点教训已在 `docs/engineering/experience/GEN-PF-OBS-01A3-FOLLOWUP.md`
  提案中，本包为其实证闭环，未重复提案、未动 docs/kit）。

## 本次发现

无新增经验

## 发现分级

- P2 **已闭合**（本包）：freshness unknown 形状与计划 §二/共享 factUnknown 对齐，冻结消费者
  （observatory D6 + plugin 视图）同批原子落地——FOLLOWUP 悬置项清零。
- P3 新增：无。既有 GEN 提案待 promote 裁决（前批遗留，非本批新发现）。

## 建议

- 主会话把本包并入 A3 系列批次验收：gate 复跑 + 审查包按最终 HEAD 重生成即可收口 FOLLOWUP
  的 P2 悬置记录。
- 真实树 evidence 已触 200 共享预算（scan-doc-cap 可见截断）：后续观测批若需要全量钻取，
  建议单包议预算，不改本契约。
