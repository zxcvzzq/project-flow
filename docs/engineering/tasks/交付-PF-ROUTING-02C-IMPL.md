---
title: 交付 · PF-ROUTING-02C-IMPL 冻结公式的纯评分器
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: aded4d27da3448a4af2bfdbce28e17a4ad680883
---

# 交付 · PF-ROUTING-02C-IMPL 冻结公式的纯评分器

## 一句话结果

在真实 Bash 下完成先红后绿：同一测试在启动 setup 基线（`30414570…`，目标模块不存在）以 exit 1 失败、在 D1（`aded4d27…`）以 exit 0 通过；`src/core/routing-policy-v1.ts` 纯评分器对 02C0 冻结夹具 29 查询 / 39 候选行 / 全部字段（含 dComponents/rComponents 注记共 655 项比对）与 expected.json 逐位一致 0 失配，+7、+2、分差 4→64.17%（43/120+77/120）有独立手算，`npm run check` 695/695 与 docs 检查全绿；过程中修复上一轮未验证代码里 2 个真实缺陷（`baseScore` 负零、概率浮点结合律 1-ulp 偏移），check-return 对 setup 基线自检通过；正式 gate、独立审计与验收裁定归主会话。

## 变更文件

`src/core/routing-policy-v1.ts`
`tests/routing-policy-v1.test.ts`
`docs/engineering/tasks/交付-PF-ROUTING-02C-IMPL.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL/M1.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL/M2.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL/M3.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL/M4.md`
`docs/engineering/evidence/PF-ROUTING-02C-IMPL/M5.md`
`docs/engineering/experience/GEN-PF-ROUTING-02C-IMPL.md`

## 逐条判据

输入与版本统一为 `docs/engineering/plans/PF-ROUTING-02C0/cases.json`（冻结输入，运行时唯一加载对象）、`policy.md`（PF-ROUTING-02C0/v1）、`expected.json`（金本，仅构建期比对，运行时不读取）。

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | 同一测试文件（blob 7b920ce1）；基线 30414570 vs D1 aded4d27 | 旧基线因缺目标模块红、D1 绿；测试只加载 cases.json 计算，不读 expected/replay | 红 exit 1（ERR_MODULE_NOT_FOUND），绿 exit 0（4/4）；运行时仅 readFileSync cases.json | `node --test tests/routing-policy-v1.test.ts`：基线 1 / 工作树 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL/M1.md` |
| M2 | 29 查询 / 39 行 / 每候选 8 字段 + 金本注记 | 逐字段与金本一致；+7、+2、分差 4→64.17% 独立手算并舍入注记 | 626 项字段比对 0 失配（逐位）；另 29 项注记比对 0 失配；手算 43/120+77/120=1 | 一次性比对脚本 exit 0；定向测试 exit 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL/M2.md` |
| M3 | M3 场景 5 查询 + M1/M4 相关查询 | 最近五任务、30 天闭区间 ±1ms、原任务时点、别名同三元组合并、四重隔离、quota/auth 中立、截断与同根去重 | 逐任务裁定表与实现输出、金本三方一致（samples 键集/数值实测） | 定向测试 exit 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL/M3.md` |
| M4 | M4 场景 6 查询（knownAt 演进）+ M2/fixed | pending/自评/更正/撤销/重放/后来需求不静默生效；固定保序；字节稳定；解释可回溯 | dComponents/rComponents 与金本实测一致；primary/fallbackOrder 断言通过；双跑 sha 前 16 位同 `7b1dc4f0fb0f50c8`；contributions 逐事件含 eventId | 定向测试 exit 0；explain 样例运行 exit 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL/M4.md` |
| M5 | 既有 npm 命令 + 启动 setup SHA | 定向与全量回归通过；docs:check 通过；提交固定 SHA、命令/退出码、红绿日志、契约 blob、白名单差异齐备 | 见各行实测；`npm run check` 695/695 exit 0（首轮 perf 计时抖动单测复核排除）；diff 路径 ⊆ allowed | `npm run check` 0；`npm run docs:check` 0；`node src/cli.ts doc check --json` 0 | `docs/engineering/evidence/PF-ROUTING-02C-IMPL/M5.md` |

## 验证证据

白名单与冻结契约（实测）：9 个声明路径全部在任务包 allowed_paths 内（CR-04 复跑 0 条越界，见 M5）；forbidden 零改动——冻结夹具 blob 实测未变：cases.json ddf74253aeec68a18f8722e79cd1a045b32e56eb、expected.json 52764345477839614e0369bb2a48481b7bf5cd3a（setup 与当前 HEAD 相同）。D1 提交仅含前两行（src blob 30d5cf072f3148e0e7cd70c3ad3c82d6e8c20521、tests blob 7b920ce1bf303bfa6998834fd09a841f1c6d377f）。

先红后绿（同一测试文件、字节不变，仅目标模块缺失与否）：

```
$ node --test tests/routing-policy-v1.test.ts        # /tmp/pf-02c-red @ 30414570（基线树 + 同一测试）
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../src/core/routing-policy-v1.ts'
ℹ pass 0 / fail 1  → exit 1（红）

$ node --test tests/routing-policy-v1.test.ts        # 工作树 @ D1 aded4d27
✔ PF-ROUTING-02C-IMPL: 29 queries / 39 candidate rows / all fields match frozen policy v1
✔ independent anchors: +7, +2 and score gap 4 -> 64.17% (exact 43/120 + 77/120)
✔ negative inputs raise named errors instead of silently mis-scoring
✔ byte-stable for identical input and the two entry points agree (L-001)
ℹ tests 4 / pass 4 / fail 0  → exit 0（绿）
```

- 金本逐位比对（构建期一次性脚本，未提交、未被测试引用）：`{"queries":29,"rows":39,"fieldComparisons":626,"mismatches":0}`，exit 0；查询级注记（dComponents/rComponents/excluded/eligibleTaskOrder）另 29 项比对 `mismatches: []`，exit 0。
- `npm run check`（typecheck + 全套）exit 0，695/695 pass（基线 691 + 本单 4）。如实记录：首次全量运行时 `tests/perf.test.ts` 计时用例超 2s 粗限失败一次（`list took 2810ms`，exit 1）；单独复跑 173ms 通过（exit 0），属机器负载抖动且与本模块无关，全量复跑 695/695 exit 0。
- 迭代期的真实失败→修正对（记入 M2 §5）：首轮绿运行时 `M1/on-time-bonus[0].baseScore actual −0 expected 0` exit 1 → 修 `0−i·2` 后 exit 0；严格比对 `M4/auditor-corrected[1].probability` 1-ulp 失配 → 概率改 `(0.85·w)/Σw` 结合序后 0 失配。
- `npm run docs:check` exit 0（「文档校验通过」）；`node src/cli.ts doc check --json` exit 0（`ok:true`）。
- 字节稳定：两次 `evaluateAllQueries`（第二次输入为深拷贝）序列化全等，sha256 前 16 位均 `7b1dc4f0fb0f50c8`。
- 契约 blob / 白名单差异 / check-return 自检输出：完整贴在 M5.md（`git diff --name-only 30414570…HEAD` 实测全部路径 ⊆ allowed_paths）。
- 未运行 gate（归主会话），未 push、未改任务包/判据/allowed_paths。

## 未验证

- 「同 eventId 且内容不一致」的重复投递在 02C0 夹具中无对应用例；实现按「保留首条、后到同 ID 忽略」处理，该细化语义未经夹具实测（属夹具空白，非已排除）。
- 真实事件映射、生产接入、现行抽样种子与实抽结果：本包 non-goals（policy 明确留待后续批次），未验证。
- 跨平台与 CI 环境：本机 darwin/node v24.14.1 实测；其他运行时未验证。
- 正式 gate、独立审计（auditor-strong）、验收结论：归主会话，本执行器未运行、不代跑。
- 以上为「未验证」而非「已排除」；`status=DONE_WITH_UNVERIFIED` 与本节一致。

## 自决记录

- 决定：承接上一轮 BLOCKED 的未验证代码为起点，逐条对照 policy/夹具独立重推后实跑，而非推倒重写。理由：先红后绿与金本比对能暴露其真实缺陷，比空转重写更可核。影响：实测出 2 个真实 bug（−0、1-ulp 结合律）并修复，全部推导在 M1–M4 留档。
- 决定：概率求值采用与金本逐位一致的 `(0.85·w)/Σw` 结合序并在源码注明。理由：policy 只给数学式未规定浮点结合序，冻结基准即契约。影响：后续实现若改结合序会产生 1-ulp 漂移，需按容差或沿用本序。
- 决定：新增第 4 个负向测试（unknown query/scenario/alias 必须抛具名错误）。理由：任务书验证计划负向项；不改原三测试任何断言，红/绿均以最终测试字节重采。影响：无效输入不会静默错分。
- 决定：新经验按六字段写入本节并另落 GEN 文件（脱敏），未动台账。理由：台账属主会话 `lesson add` 职权。影响：见经验系统交付检查。

## 需要人工复核

- 上一轮 BLOCKED 的待决事项（Bash 被非交互权限拒绝、是否重派获准会话）已由 lead 重派本会话落实，阻塞解除；本节按协议记「无新增」。
- lead 对启动 setup SHA `30414570ef12f272b15a3985a8ad5108862f0a33` 在最终 HEAD 复跑 `check-return`（本会话自检输出在 M5），确认 0 errors、warnings 单列（含工具结构性 warning，见 M5 §5）。
- 正式 gate 与批次 review pack 由主会话执行；本单模块未接线（回滚点：revert D1/D2 两个提交即撤回纯模块）。
- 审计需按任务包用 auditor-strong（首选 cc-qwen4-max-ro、替补 grok-47-ro），模型与会话必须与本施工 attempt 不同。
- `本次发现` 六字段候选是否 `lesson add` 捕获、GEN 候选是否进入 promote 流程，由主会话裁定。

## 需要决定

无新增

## 派单预算

- Effective minutes: 40；Extension minutes: 15；Source: package；Confidence: medium；Basis: 冻结公式的纯评分器，含定向、回归与交付。
- Primary: cc-qwen38-flash（agent claude / model qwen3.8-flash / effort high）；Fallback identities: grok-build-fast, codebuddy-hy4；Calls: 1；Tokens: unknown。
- requireCommit: true（已满足：D1 `aded4d27da3448a4af2bfdbce28e17a4ad680883`，D2 含本回执 blob）；checkReturn: true（本会话自检通过，lead 复验归 D2 复核）；delivery.base: HEAD = 启动 setup `30414570ef12f272b15a3985a8ad5108862f0a33`。
- 本 attempt 为前轮 BLOCKED 后重派的获准 Bash 会话；预算声明原样取自任务包，未改派单配置。

## 经验系统交付检查

- 命中：项目台账 L-001「对两条入口使用同一输入检验判定一致」——采纳：评分器为 `computeRoutingPolicyV1` 与 `explainRoutingPolicyV1` 两入口共用同一 `computeQuery`，测试以同一输入断言两入口逐项一致且双跑字节全等（绿，exit 0）。
- 排除：OP-003（任务包已注记「本单无 Git hook 安装」）——不适用，维持排除。
- operator ledger: no match beyond rejected OP-003；project ledger: hit L-001（采纳）；generic library: no match（任务书 Experience 未注入候选）。
- 新增：1 条六字段发现（见下节），已脱敏写入 `docs/engineering/experience/GEN-PF-ROUTING-02C-IMPL.md`（仅提案，未改 docs/kit）。

## 本次发现

- 触发信号：纯函数对冻结数值金本做逐位（严格相等）回归时，出现孤立的 1-ulp 或 -0/0 失配，而两位小数展示值全部一致
- 一句话结论：冻结金本把双精度结合序与带符号零当作语义内容；先对齐金本的求值形态（(k*w)/Σw 而非 k*(w/Σw)、0-i*s 而非 -i*s），再怀疑计算逻辑
- 证据：本批 626 项字段比对初跑仅 2 处此类失配（probability 末位差 1 ulp、baseScore -0），按上式调整后 0 失配且定向测试 exit 0
- 适用范围：JS/TS 中对冻结 fixture 的纯数值回归；金本规定容差或以十进制串存储时不适用
- 失效条件：金本改用显式容差比较或高精度定点串
- 复核日期：2027-06-04
