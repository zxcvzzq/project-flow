---
title: 交付 · PF-EFF-08 paired pilot readout and shadow-audit protocol
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-05
verified_against: 39b0875b765a09e957201c807222802eabca97cf
---

# 交付 · PF-EFF-08 paired pilot readout and shadow-audit protocol

## 一句话结果

冻结了受控效率试点的配对读出层：最多三例 L0/L1 轻通道的资格与派道记录（含独立 pre-build 检查字段、lead 派道 / auditor 只可升道）、同 SHA+receipt blob 的 light-vs-blinded-shadow 配对协议（分会话、两侧先封再比、分歧扣住配对、有 light 无 shadow 无效）并映射 S1–S6，以及只读确定性 readout 脚本（跑在合成 dry-run 记录上：3 eligible / 3 attempted / 3 completed、first-pass light 2/3、shadow 确认缺陷 P1:1+P2:1、false positive 0、disagreement 1、mechanical-failure 1/7、queue/delivery wait 有分母）；坏输入 fail closed、缺值不填补、双跑字节一致。**零真实试点配对已观测；合成 dry-run 不是试点有效性证据。** 无产品代码、未 push、未跑 gate。typecheck 0、`npm run check` 1032 passed、docs:check 0；对真实任务包的 check-return 预检 exit 2（`forbidden_paths` 的 `tests/*.test.ts` 中间通配，PF-EFF-03 匹配器拒绝）——与 PF-EFF-07 同型任务包缺陷，临时副本上回执侧 errors=0，本包无权改任务包，停工上报（见需要决定）。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成：最多三例 L0/L1 轻通道名额（`cap: 3`）、排除 L2/L3 与 exclusion topics/protected paths、独立 pre-build 检查 17 字段、lead 派道 / auditor 只可升道；机器可读 assignment 夹具 `tests/fixtures/pf-eff-pilot/assignment.json`（含 confirm×3 + veto×1 合成记录） | `docs/engineering/evidence/PF-EFF-08/C1.md` |
| C2 | 达成：同冻结 `deliverySha`+`receiptBlobSha`、分会话（light 只见 falsifier+affected tests，shadow 见全链+字段级脱敏）、两侧先封再比、分歧扣住配对、有 light 无 shadow 无效；S1–S6 全映射进 `pair-protocol.json` 与协议 §2.6 | `docs/engineering/evidence/PF-EFF-08/C2.md` |
| C3 | 达成：确定性 readout 脚本覆盖 eligible/attempted/completed、first-pass light acceptance、shadow-confirmed defects by severity、false positives、disagreements、mechanical-failure share、delivery/queue wait；坏输入 fail closed（exit 2）、缺值 null 不填补、双跑 sha256 一致；合成 dry-run 精确命令与输出已打印 | `docs/engineering/evidence/PF-EFF-08/C3.md` |
| C4 | **部分达成（check-return 腿被任务包缺陷阻塞）**：typecheck 0、`npm run check` 1032 passed / 0 fail、docs:check 0 三腿达成；对真实任务包的 check-return 在预检即 exit 2（`forbidden_paths: tests/*.test.ts` 中间通配，PF-EFF-03 匹配器拒绝，根本不进入规则引擎）。临时改写该声明的副本上回执侧 errors=0。已明示：**零真实试点配对已观测，合成 dry-run 不是试点有效性证据**。无产品代码、未 push、未跑 gate | `docs/engineering/evidence/PF-EFF-08/C4.md` |

## 事前自检（任务书 Pre-work self-check 回答）

- Scope and permissions：改动仅落在 5 类 allowed_paths（`docs/engineering/plans/PF-EFF-PILOT-READOUT.md`、`tests/fixtures/pf-eff-pilot/**`、`docs/engineering/evidence/PF-EFF-08/**`、本回执、`docs/engineering/experience/GEN-PF-EFF-08.md`）；forbidden_paths 零触碰（src/**、tests/*.test.ts、models.json、任务包 JSON、docs/kit/** 均不在 diff）；无远端操作。
- Transactions and side effects：全部为新增文件（无覆盖既有文件）；readout 脚本只读、不写盘、无网络/时钟/随机数；git 侧仅本地提交，不 push、不跑 gate。
- Idempotency and concurrency：夹具与文档内容确定；readout 对同一输入双跑输出 sha256 一致（`2a49aa1a…`）；本 worktree 单一写者，无并发窗口。
- Rejection paths：readout 对缺 pairId、非法 light-without-shadow 形态、runId 不在 agent-runs、非法 verdict/severity、重复 pairId 一律单行 JSON 错误 exit 2（多条红路实测）；缺 timing/缺 failure 字段报 null 不填补；`--expect` 不匹配 exit 1 仍出完整报告。
- Red lines：三条逐条对照（见自决记录末条）——合成 dry-run 不计入真实配对（报告恒 `realPilotPairsObserved: 0`）、light 不见 shadow 结论（协议+封存顺序+mustNotSee 列表）、不填补缺值（null/unknown）。

## 变更文件

`docs/engineering/plans/PF-EFF-PILOT-READOUT.md`
`tests/fixtures/pf-eff-pilot/assignment.json`
`tests/fixtures/pf-eff-pilot/pair-protocol.json`
`tests/fixtures/pf-eff-pilot/readout.mjs`
`tests/fixtures/pf-eff-pilot/dry-run/pairs.json`
`tests/fixtures/pf-eff-pilot/dry-run/agent-runs.jsonl`
`tests/fixtures/pf-eff-pilot/dry-run/quota.jsonl`
`tests/fixtures/pf-eff-pilot/dry-run/expected-summary.json`
`docs/engineering/evidence/PF-EFF-08/C1.md`
`docs/engineering/evidence/PF-EFF-08/C2.md`
`docs/engineering/evidence/PF-EFF-08/C3.md`
`docs/engineering/evidence/PF-EFF-08/C4.md`
`docs/engineering/experience/GEN-PF-EFF-08.md`
`docs/engineering/tasks/交付-PF-EFF-08.md`

## 验证证据

### 0 先红后绿：readout 同命令、修正 `--expect` golden

先红（错误期望，把 disagreements 写成 0）：

```
$ node tests/fixtures/pf-eff-pilot/readout.mjs \
    --pairs=tests/fixtures/pf-eff-pilot/dry-run/pairs.json \
    --agent-runs=tests/fixtures/pf-eff-pilot/dry-run/agent-runs.jsonl \
    --quota=tests/fixtures/pf-eff-pilot/dry-run/quota.jsonl \
    --assignment=tests/fixtures/pf-eff-pilot/assignment.json \
    --expect=/tmp/pf-eff08-readout/wrong-expected.json
… "expect": { "matched": false, "mismatches": [{ "key": "disagreements",
  "expected": { "count": 0, "pairIds": [] },
  "actual": { "count": 1, "pairIds": ["PAIR-02"] } }] } …
→ exit 1
```

后绿（同一命令，换用冻结 golden `dry-run/expected-summary.json`）：

```
$ node tests/fixtures/pf-eff-pilot/readout.mjs \
    --pairs=tests/fixtures/pf-eff-pilot/dry-run/pairs.json \
    --agent-runs=tests/fixtures/pf-eff-pilot/dry-run/agent-runs.jsonl \
    --quota=tests/fixtures/pf-eff-pilot/dry-run/quota.jsonl \
    --assignment=tests/fixtures/pf-eff-pilot/assignment.json \
    --expect=tests/fixtures/pf-eff-pilot/dry-run/expected-summary.json
… "expect": { "matched": true, "mismatches": [] } …
→ exit 0
```

这是本包唯一一条同命令先 exit 1、后 exit 0 的退出码证据，证明 readout 对指标漂移真的会变红，而非只报不判。

### 1 合成 dry-run 精确命令与输出（C3）

```
$ node tests/fixtures/pf-eff-pilot/readout.mjs \
    --pairs=tests/fixtures/pf-eff-pilot/dry-run/pairs.json \
    --agent-runs=tests/fixtures/pf-eff-pilot/dry-run/agent-runs.jsonl \
    --quota=tests/fixtures/pf-eff-pilot/dry-run/quota.jsonl \
    --assignment=tests/fixtures/pf-eff-pilot/assignment.json \
    --pretty
→ exit 0
```

关键输出（完整 JSON 见 `docs/engineering/evidence/PF-EFF-08/C3.md` §1）：

```json
"syntheticDryRun": true, "realPilotPairsObserved": 0,
"counts": { "eligible": 3, "attempted": 3, "completed": 3, "lightOnlyInvalid": 0 },
"firstPassLightAcceptance": { "numerator": 2, "denominator": 3, "rate": 0.6667 },
"shadowConfirmedDefectsBySeverity": { "P0": 0, "P1": 1, "P2": 1, "P3": 0, "unknown": 0 },
"falsePositives": { "count": 0, "pairIds": [] },
"disagreements": { "count": 1, "pairIds": ["PAIR-02"] },
"mechanicalFailure": { "source": "agent-runs", "numerator": 1, "denominator": 7, "share": 0.1429 },
"timing": { "queueWaitMs": { "samples": 3, "min": 300000, "median": 600000, "max": 900000 },
            "deliveryMs": { "samples": 3, "min": 90000, "median": 120000, "max": 150000 } }
```

### 2 fail closed / 不填补 / 有 light 无 shadow 无效

- 坏输入（缺 pairId / shadow verdict 无 seal / runId 不在 agent-runs）→ 单行 JSON error，exit 2（三条红路，见 C3 §2）。
- 缺 timing、缺 failure 字段 → `null`，不填补 0（C3 §4）。
- 有 light 无 shadow 的配对 → `attempted=1, completed=0, lightOnlyInvalid=1`，exit 0（C3 §3）。

### 3 双跑确定性

```
run1 sha256 2a49aa1acd275cf3d3c84864b9feb03257bad866999b07929102303a8235082d
run2 sha256 2a49aa1acd275cf3d3c84864b9feb03257bad866999b07929102303a8235082d
byte-identical True
```

### 4 质量门禁（C4）

```
$ npm run typecheck
→ exit 0

$ npm run check
ℹ tests 1032
ℹ pass 1032
ℹ fail 0
→ exit 0

$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
→ exit 0
```

### 5 check-return

真实任务包（交付检查）——预检拒绝、根本不进入规则引擎：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-08.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-08.md \
    --base=e31b144d0e201a00f90d27e8ebf0850fa9ef034d
check-return: Unsupported path declaration(s) — forbidden_paths: `tests/*.test.ts`. Supported forms are an exact path, `<dir>/**`, `<dir>/*` or a trailing `*` (a middle wildcard such as `tool*.ts` is never matched silently); the command stopped before any git or executor call.
Path: docs/engineering/tasks/PF-EFF-08.task.json
Fix: Fix the task package to declare exact paths, `<dir>/**`, `<dir>/*` or a trailing `*` only; check-return refused to run before touching git.
→ exit 2
```

回执侧演示（仅证明回执形态不是阻塞点；**不是**交付检查，真实任务包未改）——把唯一不支持声明改成 `tests/*` 的临时副本：

```
$ node src/cli.ts check-return --task=/tmp/pf-eff08-task-sanitized.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-08.md \
    --base=e31b144d0e201a00f90d27e8ebf0850fa9ef034d
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-08.md` (…)
errors=0 warnings=1
→ exit 0
```

解读：真实包 exit 2 是任务包 `forbidden_paths` 的 `tests/*.test.ts`（中间通配）被 PF-EFF-03 预检拒绝，命令明确"stopped before any git or executor call"；不是没跑到，是跑到了且被任务包自身缺陷挡在门外。临时副本下回执侧 errors=0，残余 warning 仅回执自声明。C4 的 `check-return errors=0` 在真实包上未达成，修复归 lead（见需要决定）。

## 未验证

- **C4 的 check-return 腿未达成（失败态保留）**：与 PF-EFF-07 同型家族——任务包 `forbidden_paths` 的 `tests/*.test.ts` 是 PF-EFF-03 匹配器不支持的中间通配形态，真实 check-return 预检 exit 2 并拒绝进入规则引擎。不是"没跑到"而是"跑到了且被任务包自身缺陷挡在门外"；临时副本证明回执侧 errors=0。本包无权修改任务包（该文件在 forbidden_paths 内，判据禁改），故停工上报，不删声明、不改判据。修复后本回执无需改动即可复绿。
- **零真实试点配对**：本包全部记录为合成 dry-run；真实 L0/L1 交付、真实 light/shadow 会话、真实封存与比对均未执行。`realPilotPairsObserved=0` 不是修辞，是事实。
- **合成 dry-run 不是试点有效性证据**：不得引用本包 readout 输出声称试点提升效率。指标数值由夹具作者塑形，只证明协议与脚本可执行。
- **S3（known-bad 校准）未从配对记录评估**：属 PF-EFF-07 校准臂；readout 对 S3 明确 `not evaluated`，不猜测。
- **独立 pre-build 检查会话未实跑**：assignment 夹具的 checkerSession/checkerModel 为合成标识；真实独立只读会话、真实模型分离未演练。
- **shadow 脱敏模板未端到端生成**：`pair-protocol.json` 的 redaction 列表是契约；未用真实 dispatch 模板生成 shadow prompt 并做泄题扫描。
- **环境**：只在 macOS arm64 + Node v24 验证；Windows/Linux、其他 Node 24.x 未测。
- 以上为"未验证/未达成"而非"已排除"；status=DONE_WITH_UNVERIFIED 与本节一致。

## 自决记录

- 决定：把"completed"严格定义为 light 与 shadow **双侧 sealed**，有 light 无 shadow 只计 attempted 且单独计 `lightOnlyInvalid`。原因：C2 明文"light result without a shadow result is invalid"；若把单侧结果算 completed，会虚增完成数并误关 light-cap 名额。影响：readout 对 light-only 配对报 `completed=0`，cap 不被单侧结果关闭。
- 决定：disagreement 与 false positive 分列两个指标。原因：disagreement 是 light/shadow 结论不一致（或 shadow 找到 light 漏掉的实质缺陷）；false positive 是 light 报了缺陷而 shadow 一个都没确认。二者交集非空但不可互相替代。影响：dry-run 里 PAIR-02 是 disagreement（shadow P1 漏检）而非 false positive；false positive 计数为 0 时分母仍可见。
- 决定：缺值一律 `null`（timing 无样本、failure 字段缺失、无 `--assignment` 时 eligible 为 null），不把缺值写成 0。原因：红线"do not impute missing metrics"；0 是一个会被误读为实测的数。影响：无 timing 的配对报告 `samples: 0, median: null`。
- 决定：mechanical-failure share 优先从 `--agent-runs` 行（按 pair 的 taskId 过滤）计算，否则退回 leg 的 `failure` 字段；两者都缺则 `share: null`。原因：任务书要求"over existing agent-runs/quota/receipt records"；真实台账可有重试行（如 PAIR-03 shadow attempt 1 quota 失败）。影响：dry-run 含 7 行 agent-runs、其中 1 行 `failure: quota`，share=1/7。
- 决定：增加 `--expect` golden 回归锁（exit 1/0），而不是把 disagreement 做成脚本失败。原因：分歧是试点事实、应进报告与 S4/S1 计分板；脚本层 exit 1 留给"指标与 golden 漂移"这种回归，才能提供硬检查要求的先红后绿退出码对。影响：同命令换 golden 即可红/绿，见验证证据 §0。
- 决定：S1–S6 计分板只从记录推导，S3 校准臂标 `not evaluated`，缺证据的停止条件不写 hit。原因：不猜测、不把"未评估"写成"未命中"以外的语义；S3 属 PF-EFF-07。影响：readout 的 S3.evidence 固定为 not evaluated 文案。
- 决定：**不动任务包，停工上报 check-return 预检拒绝**。原因：真实 check-return 对 `tests/*.test.ts` 在预检 exit 2；任务包在本包 forbidden_paths 内、判据明文禁改，且不得删声明消音。另用 `/tmp` 里改写该声明的副本跑回执侧演示（errors=0），明确标注"不是交付检查"，避免把演示当成真检查通过。影响：C4 的 check-return 腿未达成，status 维持 DONE_WITH_UNVERIFIED，需要决定里开 lead 项。
- 红线自查：合成 dry-run 不计入真实配对（报告恒 `syntheticDryRun: true, realPilotPairsObserved: 0`，协议与夹具均标注）；light 不见 shadow 结论（协议 mustNotSee + 封存顺序 light 早于 shadow + 无交叉字段）；不填补缺值（null 路径实测）。

## 需要人工复核

- **任务包 `forbidden_paths` 需要 lead 修一条声明**：`tests/*.test.ts` 是 PF-EFF-03 匹配器不支持的中间通配（同型还见于 PF-EFF-01、PF-EFF-01-FIX、PF-EFF-01-FIX-AUD、PF-EFF-07、PF-OBS-02S、PF-OBS-02S-FIX 等）。改成受支持形态后复跑 check-return，预期可进入规则引擎且 errors=0（临时副本已证回执侧 errors=0）。
- lead 在最终 HEAD 复跑本回执验证证据里的命令一次，确认残余 error 仅剩任务包侧那一行。
- 真实试点开跑前：确认 light/shadow 会话模板的 field-level 脱敏可执行（lane、light verdict、timing/cost 三类字段对 shadow 不可见），并做一次泄题扫描。
- 红线"零真实配对 / dry-run 非有效性证据"需在后续任何试点汇报材料里原样保留，不得被摘要掉。
- 本次发现 1 条六字段经验与 GEN-PF-EFF-08.md（已脱敏，仅提案）是否 `lesson add` / `promote`，由主会话裁定。
- gate、批次 review pack 与正式验收归主会话执行；本执行器未跑 gate、未 push。

## 需要决定

- needs: lead
- blocking: true
- question: 任务包 `docs/engineering/tasks/PF-EFF-08.task.json` 的 `forbidden_paths` 含 `tests/*.test.ts`，这是 PF-EFF-03 匹配器不支持的中间通配形态，导致 check-return 恒定报一条 CR-04 error，C4 的 "check-return errors=0" 无法达成。是否授权修改该任务包声明以清除这条 error？
- options: 一，授权把 `tests/*.test.ts` 改成受支持形态（如逐个列出测试文件精确路径，或改用 `tests/*` 并核对不误伤 `tests/fixtures/**`），随后复跑 check-return 收绿；二，保留该声明，接受 C4 未达成并把该形态作为已知任务包缺陷记入台账，与 PF-EFF-07 等同型包统一清理；三，把 CR-04 对 forbidden_paths 的 preflight 降级为 warning（改产品代码，影响面更大）。
- recommendation: 选一（就地改成受支持形态），理由是该声明本意是"禁改测试文件"，语义可用精确路径或 `tests/*` 表达；本包回执侧已全绿，修完即可复绿。若 lead 倾向统一治理，选二并点名同型任务包清理批次。
- consequence: 选一后 C4 达成、可进入验收；选二则 C4 记为未达成（阻塞项挂账），但协议/夹具/readout 已冻结，不影响后续真实试点取用；选三会改变 PF-EFF-03 冻结的匹配语义，需单独变更与回归，不建议为单条声明这么做。

## 派单预算

- Effective minutes: 75；Extension minutes: 30；Source: package；Confidence: medium；Basis: Docs, fixtures and one readout script; MiMo Pro is the owner-selected builder trial. No product code.
- Primary: mimo-pro；Fallback identities: mimo-flash；Agent / model / effort: unknown / unknown / null；Calls / tokens: unknown / unknown。
- requireCommit: true（已满足：D1 `39b0875b765a09e957201c807222802eabca97cf` 含协议/夹具/证据/GEN，D2 提交含本回执，verified_against 绑 D1）；checkReturn: true（对基线 e31b144d0e201a00f90d27e8ebf0850fa9ef034d：真实包预检 exit 2、临时副本回执侧 errors=0，见验证证据；errors=0 未达成）；delivery.base: HEAD = e31b144d0e201a00f90d27e8ebf0850fa9ef034d（本任务 setup 提交）。
- 本执行器为外部派发 builder 会话；未改派单配置、未自跑 gate、未 push。

## 经验系统交付检查

- 三源检索结论：任务书渲染为 "No hits"（主会话派单前 `lesson suggest --include-kit` 无命中）；本执行器按任务书口径记"operator/project/kit 三源无命中"，无可采纳/未采纳条目。
- 命中：无。
- 采纳：无；未采纳：无。
- 新增：1 条六字段发现（见"本次发现"），脱敏通用版已写入 `docs/engineering/experience/GEN-PF-EFF-08.md`——仅提案，未改 docs/kit、未写任何台账（`lesson add` 归主会话）。

## 本次发现

- 触发信号：要做 light vs shadow 配对读出，且要求"有 light 无 shadow 无效"、缺值不填补
- 一句话结论：配对测量里 completed 必须等于双侧 sealed，单侧结果只能进 attempted 并单独计数；指标缺失用 null/unknown 表示而不是 0，否则单侧完成和填 0 都会虚增成功率并误导 cap 与效率结论
- 证据：readout 对 light-only 配对报 attempted=1/completed=0/lightOnlyInvalid=1；对无 timing 报 samples=0/median=null；对无 failure 字段报 share=null；对 shadow verdict 无 seal 的畸形输入 fail closed exit 2；合成 dry-run 报告恒含 realPilotPairsObserved=0
- 适用范围：任何双审计/双模型/盲态对照的完成度与指标读出（审计-影子、评审-复核、线上-回放），尤其存在名额上限或"必须成对"约束时
- 失效条件：若测量本身允许单侧结论生效（不需要成对），则 attempted/completed 分列失去意义；或指标允许用默认值填充且下游能区分默认与实测
- 复核日期：2027-06-05
