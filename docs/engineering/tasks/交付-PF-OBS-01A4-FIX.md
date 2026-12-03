---
title: 交付-PF-OBS-01A4-FIX
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (DSH subagent, claude / qwen3.8-flash, profile cc-qwen38-flash)
last_verified: 2026-12-04
verified_against: 772ad032bd3a1d044fe709a221fdfdd26790e5d9
---

# 交付-PF-OBS-01A4-FIX · 关闭详情适配器策略旁路 · 窄修

## 一句话结果

`plugin/observatory-detail.mjs` 的 out-of-index 回退/历史定位分支现在在返回任何正文前复跑与主路径
同一套 `policyGate`（类别/类型/敏感名），evidence 当前/历史正文与敏感名历史正文均 exit 1 同码拒绝、
正文不泄漏，准入文档历史读取不受影响；审计三探针收编为 FX1—FX4 回归（先红后绿），全量 726/726、
docs:check、check-return 全绿，并更正 F-02/F-03/F-04 引用瑕疵。M4 维持 BLOCKED，无任何验收宣称。

## 变更文件

- `plugin/observatory-detail.mjs`
- `tests/observatory-detail.test.ts`
- `docs/engineering/tasks/交付-PF-OBS-01A4-FIX.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/F1.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/F2.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/F3.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/F4.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/F5.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/probe-f01.mjs`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/red-tests.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/green-tests.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/green-mcp-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/green-check-full.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/green-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/red-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/docs-check.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/lesson-suggest.json`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/probe-f01-before.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/probe-f01-after.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX/raw/design-history-control.txt`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| F1 | 修复后插件（772ad03 工作树）vs `032f100` 原文件；/tmp 双提交夹具 + 本仓库 DESIGN.md | 回退分支返回正文前复跑主路径 policyGate；evidence 当前/历史与敏感名历史均被拒；普通文档正常读取 | 达成：三旁路 exit 1 同码（`evidence_metadata_only`×2、`sensitive_path`）、无泄漏；索引命中行为不变；DESIGN.md 历史版 exit 0 source=git | `probe-f01.mjs --plugin=<before>` exit 1 / 无参 exit 0；DESIGN 控制 exit 0 | `docs/engineering/evidence/PF-OBS-01A4-FIX/F1.md` |
| F2 | tests/observatory-detail.test.ts FX1—FX4（三探针+控制） | 先红后绿，红/绿日志均留 | 达成：红跑 exit 1（3 fail，`probe exit=0 ok=true leaked=true`），绿跑 exit 0 14/14 | `node --test tests/observatory-detail.test.ts` 修复前 exit 1 / 修复后 exit 0 | F2.md + raw/red-tests.txt + raw/green-tests.txt |
| F3 | AUD 审查决定节；`wc -c docs/DESIGN.md` 实测 | 更正 F-02（155,036→151,671）、F-03（DETAIL.md 措辞）、F-04（D1 列全四白名单文件）；不改冻结判据/审计结论 | 达成：更正集中于本 FIX 证据（原文属 A4 冻结提交、在本包 allowed_paths 外，未改写）；151671 实测并引 sha | 记录于证据 | F3.md |
| F4 | setup `06895f9` 基线；D1 772ad03 | 定向+`npm run check`（≥722，目标 726）+docs:check 通过；D1 仅插件+测试、D2 仅证据/回执/GEN；check-return 对 setup 0 errors | 达成：14/14、6/6、**726/726**、docs:check 0；`git diff --name-only 06895f9..772ad03` 仅 2 文件；check-return errors=0，warnings 单列 | 各命令 exit 0 | F4.md + raw/green-check-full.txt + raw/green-check-return.txt |
| F5 | 全 diff 对照任务包 | 无宿主改动、无 M4 验收宣称、无其他文件变更；修复前/后行为对照 + 残余未验证 | 达成：变更集 ⊆ allowed_paths；M4 维持 BLOCKED；对照表与回滚步骤写明 | git diff/status 见证据 | F5.md |

## 验证证据

先红后绿（同一命令，插件修复前后）：

红（未改插件、仅加回归）：`node --test tests/observatory-detail.test.ts` → **exit 1**

```
✖ FX1 (audit P-EV-CURRENT) … AssertionError: probe exit=0 ok=true leaked=true   0 !== 1
✖ FX2 (audit P-EV-OLD)     … 同上
✖ FX3 (audit P-TOK-OLD)    … 同上
（D1—D9、FX4 全过；raw/red-tests.txt 全文）
```

绿（plugin else 分支重建 doc 后 `policyGate(doc)`、先于任何 git 探针）：同一命令 → **exit 0，14/14**
（raw/green-tests.txt）。独立探针驱动对照：修复前（`git show 032f100:` 原文件）
`probe-f01.mjs` → exit 1、三条 `exit=0 leaked=true`；修复后 → exit 0、全部拒绝且控制仍出正文
（raw/probe-f01-before.txt / raw/probe-f01-after.txt）。真实仓库历史控制：DESIGN.md 旧版三元组
（`fd09f700…cc2a5`，与审计不变量逐字一致）→ exit 0 source=git（raw/design-history-control.txt）。

其余：`node --test --test-name-pattern='flow_document_body' tests/mcp-server.test.ts` exit 0（6/6）；
`npm run check` exit 0（726/726；首次因测试辅助函数类型缺 `stderr` TS2339×3 → exit 1，补类型后绿）；
`npm run docs:check` exit 0；check-return（见下）exit 0。

## 未验证

1. 真实宿主 GUI/独立详情页链路（M4 BLOCKED 面原样维持，本包未触碰宿主）。
2. F-01 修复在宿主 MCP 客户端内的可达性：与 AUD 同口径，验证为 CLI/stdio 等价面（同一适配器代码路径）。
3. Windows/Linux 与其他 git 版本下回退分支 `git log/show` 行为（本机 macOS + git 2.34 系，沿 A3/A4 口径）。
4. 10× 规模仓库与 120s 超时边界（沿 A4/AUD 已列面）。
5. check-return 绿跑在 D2 提交后复跑确认；若主会话另行封包提交，需以最终 HEAD 复核（方法学沿 AUD 自决记录）。

## 自决记录

- 探针辅助函数抽为 `runOutIndexProbe`/`formulaDocId`：三条探针命令形状与审计 `aud-negative.mjs` 逐字同构，
  便于差异归因；不影响其他用例。
- 回归夹具独立为 `makePolicyFixture()`（双提交、四文档），不复用 `makeFixture()` 单提交形态：P-EV-CURRENT
  必须走「公式 docId 恒 out-of-index」形状，单提交夹具会落入命中分支测不到旁路。
- F-02/F-03 原文更正不落在 A4 冻结文件而集中于本 FIX 证据：原文路径在本包 allowed_paths 外，越权改写
  会污染 A4 的 D2 快照与回滚点；lead 裁决 F-04 本就要求「在 FIX 回执澄清」。
- 不写 GEN 文件：F-01 的通用教训已由 `GEN-PF-OBS-01A4-AUD.md` 提案收录，本修复是其应用，不重复提案。
- D1/D2 分两次提交（772ad03 + 本提交），与红线「D1 实现+测试、D2 证据/回执/GEN」一致。

## 需要人工复核

- 修复后「evidence 恒仅元数据/敏感仅元数据」可恢复为全分支绝对面——该结论确认权在 lead/独审（增量复核
  F-01 与 FX1—FX4 即可），本回执不自证验收。
- 首次 `npm run check` 因本会话测试类型注解失败一次（已修，TS2339×3），按失败尝试如实留档于 F4。

## 需要决定

- needs: lead
- blocking: false
- question: F-01 修复与三条回归的增量复核由独审（auditor-strong，不得与 builder 同模型）何时排期？
- options: ①本批 D2 封包后直接增量独审 F-01/FX；②与 F-05/F-06 工具批合并复核。
- recommendation: ①，修复面窄、判据集中。
- consequence: 复核前 A4 的 M3 绝对面陈述维持 CHANGES_REQUESTED 口径，不得宣称已验收。

## 经验系统交付检查

- 任务书 `## Experience` 无候选注入（三源检索记录：见任务包 experience.note）。本会话复跑
  `lesson suggest --include-kit --role=builder --path=plugin/observatory-detail.mjs --path=tests/observatory-detail.test.ts`
  → 合并命中 0（操作者台账 7 条、通用库 17 条载入正常；raw/lesson-suggest.json）：操作者台账无匹配、
  项目台账无匹配、通用库无匹配（本判据面）。
- 采纳：无注入候选；但按审计 GEN 候选 `GEN-PF-OBS-01A4-AUD.md`（F-01 教训）实现——回退分支复用主路径
  策略 choke point，即该条建议的落地。未采纳项：无。
- 新增：无新增（通用教训已由 AUD GEN 提案收录，不重复提案，故不写 GEN-PF-OBS-01A4-FIX.md）。

## 本次发现

无新增经验（F-01 通用教训已由审计以六字段收录于 `docs/engineering/experience/GEN-PF-OBS-01A4-AUD.md`）。

## 独立反例

- 反例 1（证明非过度拦截）：同夹具同分支，准入 tasks 文档旧三元组仍 exit 0 出正文（FX4/C1）；真实
  DESIGN.md 历史三元组仍 exit 0（design-history-control）。若把门错加在共享路径或改坏 git 定位，这两条会红。
- 反例 2（证明修复点在回退分支而非命中分支）：修复前后 N3/N4（索引命中拒绝）逐字不变，仅三条 fallback
  探针由 exit 0 泄漏翻转为 exit 1 拒绝——差异隔离在 else 分支。
- 反例 3（拒绝形状）：被拒输出均为单行 JSON 信封、无堆栈（FX 断言 + 探针 stdout 全量检查）。

## 发现分级与建议

| ID | 级别 | 状态 | 定位 | 事实/处置 |
|---|---|---|---|---|
| F-01 | P1 | 本包已修复，待独审增量复核 | plugin/observatory-detail.mjs else 分支 | policyGate 前移到任何 git 探针之前；回归 FX1—FX4 |
| F-02 | P3 | 已更正（引用集中于本 FIX 证据） | docs/DESIGN.md 实测 151,671 bytes | 原文冻结不改写 |
| F-03 | P3 | 已更正措辞 | meta.detail 文件否则回落 README；DETAIL.md 0 命中 | 实质结论不变，M4 维持 BLOCKED |
| F-04 | P3 | 已在回执澄清 | D1 四白名单文件列全 | 无越界 |
| F-05/F-06 | P3 | 不在本包（lead 裁决留工具/契约批） | 工具计数、越界游标语义 | 维持原状 |

## 派单预算

- 实际用量（本会话）：约 20 分钟量级（预算 25 + 10 扩展内），单次调用，未用扩展。
- 偏差：一次 typecheck 失败重跑（自修，不计扩展）。
