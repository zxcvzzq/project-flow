---
title: 交付记录 · PF-SLICE-01（B2 定向修复轮 · next-round）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: DSH Builder repair (root lead, next-round child candidate)
last_verified: 2026-12-18
verified_against: 58a0b919ed2647f3e3796314dc3a105876359c1f
---

# 交付记录：PF-SLICE-01 单写者切片与逐 finding 复验合同（B2 定向修复轮）

## 一句话结果

本轮是**在新的 child commit 上定向修复独立摘要列出的五处 verified holes 的 Builder 自检轮**：基候选为 `58a0b919ed2647f3e3796314dc3a105876359c1f`（保留冻结 lineage `1a682b60a2e49841a7cb8d91f397b1dea0b154f6` 与输入），只修 F01 当前条款 new-format 命名、F02 同状态键跨临界区 ID 排序、F03 唯一且真实受控 runner 观测、F05 影响面证据精确快照绑定、F06 legacy `historical-r2` 仅限冻结重放；F04 保持已绿。新证据只在 `docs/engineering/evidence/PF-SLICE-01/next-round/`，未改历史 `r2/` 冻结重放输入与 `recovery/` 旧证据。`node --test tests/slice-template.test.ts` 22/22、冻结 R2 矩阵 17/17、`npm run typecheck`、`npm run docs:check`、完整普通 `npm test` fresh rerun 1236/1236 均 exit 0（首次普通 `npm test` 出现 1 例基线 `managed-job-cli` M4 时序失败，原日志保留并隔离重跑 1/1 通过）。以上全部为 Builder 自检，**未执行独立复验/正式签审，不声称旧 SHA 已恢复或旧独立审计适用于本候选**。

## 变更文件

- `tests/slice-template.test.ts`
- `docs/engineering/evidence/PF-SLICE-01/next-round/findings.md`
- `docs/engineering/evidence/PF-SLICE-01/next-round/positive.md`
- `docs/engineering/evidence/PF-SLICE-01/next-round/negative.md`
- `docs/engineering/evidence/PF-SLICE-01/next-round/manifest.json`
- `docs/engineering/evidence/PF-SLICE-01/next-round/logs/targeted.log`
- `docs/engineering/evidence/PF-SLICE-01/next-round/logs/r2-matrix.log`
- `docs/engineering/evidence/PF-SLICE-01/next-round/logs/typecheck.log`
- `docs/engineering/evidence/PF-SLICE-01/next-round/logs/docs-check.log`
- `docs/engineering/evidence/PF-SLICE-01/next-round/logs/npm-test.log`
- `docs/engineering/evidence/PF-SLICE-01/next-round/logs/npm-test-attempt1-timing-fail.log`
- `docs/engineering/evidence/PF-SLICE-01/next-round/logs/m4-isolated-rerun.log`

## 逐条判据结论

| 判据 | 结论（Builder 自检，非独立/非接受） | 证据 |
|---|---|---|
| C1 | 切片模板三例（两耦合状态转移串行同一写者 + 独立只读并行查询）仍通过；退修逐 finding 的前后对照正例已迁移到 `new-format` 受控观测并通过，但“由 Sol 从前后提交重跑”的独立复验**未执行**，不声称 C1 独立完成。 | `next-round/positive.md`、`next-round/logs/targeted.log` |
| C2 | 五处 hole 的针对性反例均被拒绝：operative clause 改 `historical-r2`（F01）、同状态键不同临界区 ID 无依赖（F02）、重复/调用方副本观测（F03）、不同提交同字节影响面（F05）、非冻结 `historical-r2` 新报告（F06）；未执行影响面保持 `未执行：待验`；F04 缺失/重复/未声明小节保持拒绝。 | `next-round/negative.md`、`next-round/logs/targeted.log` |
| C3 | 实际 diff 属于本包冻结写集；回执列 C1/C2 命令、退出码、实际输出、原件与未验证；`next-round/manifest.json` 记录 path/size/SHA-256/source actor/time/base candidate/frozen lineage 与保留输入；不声称历史 SHA 恢复或旧审计适用。 | 本回执、`next-round/manifest.json`、`next-round/findings.md`、`next-round/positive.md`、`next-round/negative.md` |

## 验证证据

### 时间顺序：先红（既有独立失败记录，非本轮复验）→ 后绿（本轮 Builder 自检，独立复验尚未重跑）

- **先红 · 既有独立恢复审计失败（针对基候选 `58a0b919ed2647f3e3796314dc3a105876359c1f`，不是本轮运行）**：独立探针 `exit 1`，`24/30` 条期望匹配、6 条偏离；候选 slice 测试 21/21、独立矩阵 17/17 仍通过，但独立探针指出五处 verified holes（F01/F02/F03/F05/F06；F04 pass）。该失败是修复前的既有独立证据，不是本轮审计，也不由本轮 Builder 重算。
- **后绿 · 本轮 fresh Builder 自检（明确限定为 Builder 自检，不是独立复验，不构成关闭）**：以下运行均在当前候选工作树实际执行；独立 Sol/Dot 复验尚未重跑，故不得据此声称已 closure 或整体包已接受。普通 `npm test` 本轮首次出现的基线 M4 时序失败亦如实保留，随后隔离与 fresh rerun 通过。

### Fresh 运行（Builder 自检；均在候选工作树实际执行）

```bash
TMPDIR=/tmp/pf-next-slice-test node --test tests/slice-template.test.ts
# exit 0；tests 22 / pass 22 / fail 0 / skipped 0
# 原件：docs/engineering/evidence/PF-SLICE-01/next-round/logs/targeted.log

TMPDIR=/tmp/pf-next-slice-test node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs
# exit 0；cases 17 / accepted_as_expected 17 / all_accepted_as_expected true
# 原件：docs/engineering/evidence/PF-SLICE-01/next-round/logs/r2-matrix.log

TMPDIR=/tmp/pf-next-slice-test npm run typecheck
# exit 0
# 原件：docs/engineering/evidence/PF-SLICE-01/next-round/logs/typecheck.log

TMPDIR=/tmp/pf-next-slice-test npm run docs:check
# exit 0；文档校验通过（启动包 v4.6，工具 0.1.0）
# 原件：docs/engineering/evidence/PF-SLICE-01/next-round/logs/docs-check.log

TMPDIR=/tmp/pf-next-npm-test npm test
# 首次 exit 1；tests 1236 / pass 1235 / fail 1；唯一失败为基线 tests/managed-job-cli.test.ts M4 restart recovery 全量并发下的时序失败（非本切片改动）
# 原件：docs/engineering/evidence/PF-SLICE-01/next-round/logs/npm-test-attempt1-timing-fail.log

TMPDIR=/tmp/pf-next-npm-test node --test --test-name-pattern="M4 restart recovery" tests/managed-job-cli.test.ts
# exit 0；tests 1 / pass 1 / fail 0（隔离确认基线用例通过）
# 原件：docs/engineering/evidence/PF-SLICE-01/next-round/logs/m4-isolated-rerun.log

TMPDIR=/tmp/pf-next-npm-test npm test
# fresh rerun exit 0；tests 1236 / pass 1236 / fail 0 / skipped 0
# 原件：docs/engineering/evidence/PF-SLICE-01/next-round/logs/npm-test.log
```

- F01：`checkRepairTemplateText` 当前编号规则 2 原始文本必须逐字命名 `new-format`；新增 mutation 将新声明格式改为 `historical-r2` 被拒（报 `historical-separation`），健康模板带退休引文示例仍通过。
- F02：`buildSlicePlan` 按 `stateKey` 分组检查先后依赖；同状态键不同临界区 ID 无依赖被拒，声明依赖后通过。
- F03：观测 `observation_id` 必须唯一，重复 ID 被拒；观测对象必须由受控 `runControlledFixture` 实际产生（模块内 `WeakSet` 来源标记 + 冻结），调用方报告副本/自述不能作为比较器；runner 只执行固定 benign fixture，不执行报告自由命令。
- F04：保持已绿；清单/小节一一对应正反例通过（两 finding 正例迁移为 new-format）。
- F05：new-format 影响面观测必须绑定 `afterCommit` 精确快照；before 提交同字节同输出的 localization 成功观测被拒。
- F06：`historical-r2` legacy 处理仅在冻结 R2 矩阵入口生效；非冻结新报告显式选 `historical-r2` 被拒；冻结矩阵输入未改且 17/17 原样重放。
- 冻结输入保持：`r2/workflow-cases.json` 与 `r2/workflow-matrix.mjs` 哈希未变；`recovery/` 旧证据未改。

## 未验证

- **独立复验未执行**：所有测试、反例与证据均为 Builder 自检；独立复核/签审/状态设置由 Sol/Dot 完成，本回执不声称整体包已接受，也不套用旧独立审计结论。
- **历史证据与旧提交**：旧历史 R1/R2/R3/R4a/R4b 日志、旧提交对象与旧审计材料不可用且未重建；不声称任何历史 SHA 恢复或本候选等同旧候选。
- **真实业务影响面未执行**：真实 Planner 调度、多进程并发、真实业务模块与目录本地化回归未执行，保持 `未执行：待验`。
- **基线时序失败**：首次普通 `npm test` 的 `managed-job-cli` M4 restart recovery 时序失败已保留原始日志；隔离重跑与完整 fresh rerun 均通过，但未改基线源码/测试以消除该既有 flake。
- **条款解析边界**：F01 覆盖约定 Markdown 小节/连续编号/引号/围栏/blockquote/退休标记/重复编号；非标准 Markdown 方言或异常排版绕过未验证。
- 仅本地普通合成 fixture；无网络、外部服务、凭据读取、报告命令任意执行、安全复现、gate/approval/merge/push/sign/release 或权限变更。

## 自决记录

- 以 `58a0b919ed2647f3e3796314dc3a105876359c1f` 为直接父候选修复五处 hole，保留 `1a682b60...` lineage；不重建/不修改 `r2/` 冻结重放与 `recovery/` 历史证据，新证据只落 `next-round/`。
- F06 受限为冻结重放入口：为兼容不可改的冻结矩阵，新增基于调用来源的 `isFrozenHistoricalReplay`；普通测试正例迁移到 `new-format` 受控观测，避免新报告借 `historical-r2` 绕过。
- F03 采用模块内 `WeakSet` 观测来源标记（仅信任受控 runner 产出的冻结对象）并导出 `runControlledFixture`/`CONTROLLED_KIND_IMPACT` 以便合法的独立受控运行取证；拒绝调用方副本但保留纯文本校验边界。
- 首次普通 `npm test` 基线时序失败未掩盖：保留原日志，隔离确认并通过 fresh rerun；不改基线源码。
- manifest 不含自身与回执哈希链（避免自引用），回执只引用 manifest 路径。

## 需要人工复核

- 请 Sol/Dot 独立复验五处修复（F01 格式命名、F02 状态键排序、F03 唯一/真实 runner 观测、F05 快照绑定、F06 冻结重放隔离）并确认 F04 保持已绿；本回执不设正式状态。
- 请确认 F06 以“调用入口仅冻结 R2 矩阵”限制 `historical-r2` 的处理口径，以及普通测试正例迁移到 `new-format` 受控观测是否可接受。
- 请确认首次完整 `npm test` 基线 M4 restart recovery 时序失败按“保留原日志 + 隔离通过 + fresh rerun 1236/1236”记录的口径可接受。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受本轮基于 `58a0b919...` 的 B2 定向修复 child 候选（五处 verified holes 修复 + F04 保持 + 新证据仅在 `next-round/`）并交独立复验？
- options: A. 接受为新的 Local 修复候选并交独立 Sol/Dot 复验；B. 指出仍缺失的独立证据或范围问题后退修（需明确新增范围/写集）。
- recommendation: A，按五处 hole 修复范围只提交一个直接子候选，保留未验证项，由独立复核裁决。
- consequence: 接受后进入独立复验；不接受则保留当前修复进度并按明确要求补证，不扩大写集。

## 派单预算

- 任务包预算：软限 25 分钟、最多一次延长 5 分钟（硬限 30 分钟）；无包级依赖。
- 本次定向修复按用户指定范围与时间盒执行；仅本地候选 commit，不执行 gate/approval/merge/push/sign/release 或权限/配置变更；历史失败启动预算不重置。

## 经验系统交付检查

- 采纳：`LESSON-GEN-001`（测试目标与独立判据）——以每处 hole 正反例与冻结矩阵独立判定修复结果。
- 未采纳：`OP-003`（按冻结任务包经验选择保留）。
- 新增：无新增经验、知识或规则候选（未创建 `GEN-PF-SLICE-01.md`）。

## 本次发现

无新增
