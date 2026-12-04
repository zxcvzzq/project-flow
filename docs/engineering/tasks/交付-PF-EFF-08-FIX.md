---
title: 交付 · PF-EFF-08 FIX close assignment fail-open and readout gaps
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 8fe6c07cb0af6de9d14f502a8a380d03e94721af
---

# 交付 · PF-EFF-08 FIX close assignment fail-open and readout gaps

## 一句话结果

关掉了 PF-EFF-08 审计的 P1 fail-open 并补齐读出缺口：assignment 记录现在逐条强校验（16 个 pre-build 字段齐全且类型正确、`assignedBy=lead`、`verdict∈{confirm,veto}`、lane 枚举合法、`eligible=true` 只允许 L0/L1、fixture 声明字段表与脚本冻结表漂移即报错），light 名额改按记录事实（`eligible ∧ effectiveLane∈{L0,L1}`）计数、`lightCapHit` 旗标彻底忽略；封存事实改为每条已封存腿自带 `{deliverySha, receiptBlobSha}` 并与 pair 级绑定强一致——原来那个拿永不存在的腿字段做比较、恒不触发的死分支现在真的能抓 S5（缺=exit 2，差=S5 计分板事实）；S1 只数 `material=true` 的漏检（PAIR-01 新增非实质 P3 回归，旧脚本误触 S1、新脚本不再触）；影子已封而 light 未封从静默丢弃改为 fail closed；builder/checker 模型经 `assignmentId` 交叉校验并与 light/shadow 两两相异，碰撞触发 S5；事实面修正为 pre-build 16 字段（非 17）、assignment 夹具 = 三条 light-cap + 一条 veto（非"三条记录"），light 可见面按 lead 决定明确为 falsifier、affected tests、回执文本、diff 路径四项。新增 `negative/` 目录：8 个 fail-closed 夹具（exit 2、单行 JSON）+ 3 个记分板事实夹具（exit 0），`negative/run.mjs` 11/11 全绿。typecheck 0、`npm run check` 1032 passed / 0 fail、docs:check 0、readout 双跑字节一致（`a256e724…`）、`realPilotPairsObserved` 恒 0、零产品代码、未 push、未跑 gate。**check-return 对真实任务包仍被其自身 `forbidden_paths: tests/*.test.ts`（PF-EFF-03 匹配器不支持的中间通配）预检 exit 2——与 PF-EFF-08 同型缺陷在 setup 提交 b0565e3 重建任务包时复发；任务包在本包禁改清单内，失败态如实保留并上报 lead（见需要决定），临时副本演示 errors=0。** 任务书 required_reading 中的 `交付-PF-EFF-08-AUD.md` 与 `evidence/PF-EFF-08-AUD/C1.md` 在仓库不存在（审计腿未入库），本执行按判据文本与既有 builder 证据执行。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成：assignment 记录逐条 fail-closed 校验（assignedBy/verdict/16 字段/lane 枚举/eligible 语义）；cap 按记录事实计数，`lightCapHit` 旗标被忽略——四合格记录+旗标 false 的绕过夹具由旧代码 exit 0 放行（`eligible=4` 而 cap 检查仍通过）、新代码 exit 2 "light cap exceeded: 4 …"；6 个 assignment 负例各 exit 2 单行 JSON | `docs/engineering/evidence/PF-EFF-08-FIX/C1.md` |
| C2 | 达成（选腿级方案）：每条已封存腿强制携带 `{deliverySha, receiptBlobSha}` 并与 pair 级绑定比较——不一致→S5 计分板事实（`negative/pairs-seal-mismatch.json` exit 0、S5 hit、`shaMismatchPairIds=["PAIR-SM-01"]`），缺失→fail closed exit 2（`negative/pairs-missing-leg-seal-facts.json`；旧代码同夹具 exit 0 静默放行）；原死分支（腿字段恒 undefined）不再存在 | `docs/engineering/evidence/PF-EFF-08-FIX/C2.md` |
| C3 | 达成：S1 只计 `material=true`（旧脚本对非实质 P3 命中 S1=红，新脚本不再命中且 miss 保留在 `missedByLightIds` 带 `material:false`；独立回归 `negative/pairs-s1-nonmaterial-p3.json`）；shadow 已封 light 未封由静默丢弃改为 exit 2；builder/checker 模型经 `assignmentId` 解析、与 light/shadow 四者两两相异，碰撞→S5（`negative/pairs-model-collision.json` 旧脚本 S5=none 红、新脚本 S5 hit 绿） | `docs/engineering/evidence/PF-EFF-08-FIX/C3.md` |
| C4 | 达成：三处机器清单（assignment.json / lane-rules.json / readout 常量）实测同为 **16** 字段并写入协议 §1.3；§1.4/夹具注记改为"三条 light-cap + 一条 veto"；light 可见面按 lead 决定落为四项（falsifier、affected tests、receipt 文本、diff 路径），§2.2 新增决定段、§2.3 撤掉"only"低估措辞、`pair-protocol.json` 加 `seesNote` 为权威清单；旧回执文件在禁改清单内，修正落在协议与本回执 | `docs/engineering/evidence/PF-EFF-08-FIX/C4.md` |
| C5 | **部分达成（check-return 腿被任务包自身缺陷阻塞）**：typecheck 0、`npm run check` 1032 passed/0 fail、docs:check 0、双跑字节一致、`realPilotPairsObserved=0`、负例 runner 11/11、零产品代码、未 push、未跑 gate 全部达成；真实任务包 check-return 因 `forbidden_paths: tests/*.test.ts` 中间通配在预检 exit 2（拒绝进入规则引擎），临时副本演示 errors=0。修复归 lead（见需要决定） | `docs/engineering/evidence/PF-EFF-08-FIX/C5.md` |

## 事前自检

- Scope and permissions：改动仅落在 allowed_paths（`tests/fixtures/pf-eff-pilot/**`、`docs/engineering/plans/PF-EFF-PILOT-READOUT.md`、`docs/engineering/evidence/PF-EFF-08-FIX/**`、本回执、GEN 文件）；forbidden_paths 零触碰（src/**、tests/*.test.ts、models*.json、任务包 JSON、交付-PF-EFF-08.md、docs/kit/** 不在 diff）；无远端写操作。
- Transactions and side effects：readout/runner 只读，无网络、时钟、随机数、写盘；旧行为对照用 `git show b0565e3:` 导出副本运行，不动工作树；git 侧仅两个本地提交（实现+回执），无 push、无 gate。
- Idempotency and concurrency：全部产出为确定内容文件；同输入双跑 readout sha256 一致；negative runner 可重复执行且断言不依赖环境；本 worktree 单一写者。
- Rejection paths：8 个畸形输入夹具各 exit 2（单行 JSON、stderr 空、点名规则），3 个协议违例夹具 exit 0 且必须展示 S5/S1 事实否则 runner 红；`--expect` golden 漂移 exit 1 仍出完整报告；判据枚举未覆盖的畸形（duplicate assignmentId、taskId↔assignmentId 不一致、eligible 非布尔、字段表漂移、scopeGuardMatches 非数组）一并 fail closed。
- Red lines：三条逐条自查——没有为通过而削弱任何负例（期望冻结在 run.mjs，先红用旧代码演示）；合成配对一律不计真实（`realPilotPairsObserved:0`、`syntheticDryRun:true` 为常量且 runner 断言）；畸形 assignment 记录不再存在放行路径（C1 全量校验，旧代码 6 例 exit 0 红对照）。

## 变更文件

`docs/engineering/plans/PF-EFF-PILOT-READOUT.md`
`tests/fixtures/pf-eff-pilot/readout.mjs`
`tests/fixtures/pf-eff-pilot/assignment.json`
`tests/fixtures/pf-eff-pilot/pair-protocol.json`
`tests/fixtures/pf-eff-pilot/dry-run/pairs.json`
`tests/fixtures/pf-eff-pilot/dry-run/expected-summary.json`
`tests/fixtures/pf-eff-pilot/negative/run.mjs`
`tests/fixtures/pf-eff-pilot/negative/assignment-auditor-assigned.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-invalid-verdict.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-missing-fields.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-fourth-eligible.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-eligible-outside-light-lane.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-invalid-effective-lane.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-model-collision.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-shadow-sealed-light-unsealed.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-missing-leg-seal-facts.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-seal-mismatch.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-s1-nonmaterial-p3.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-model-collision.json`
`docs/engineering/evidence/PF-EFF-08-FIX/C1.md`
`docs/engineering/evidence/PF-EFF-08-FIX/C2.md`
`docs/engineering/evidence/PF-EFF-08-FIX/C3.md`
`docs/engineering/evidence/PF-EFF-08-FIX/C4.md`
`docs/engineering/evidence/PF-EFF-08-FIX/C5.md`
`docs/engineering/experience/GEN-PF-EFF-08-FIX.md`
`docs/engineering/tasks/交付-PF-EFF-08-FIX.md`

## 验证证据

### 0 先红后绿：golden 回归锁抓到真实指标漂移（同命令 exit 1 → exit 0）

先红（改完 `pairs.json` 后、golden 未更新时，同一命令）：

```
$ node tests/fixtures/pf-eff-pilot/readout.mjs --pairs=…/dry-run/pairs.json --agent-runs=… --quota=… --assignment=… --expect=…/dry-run/expected-summary.json
{"schemaVersion":1,"ok":true,…,"expect":{"matched":false,"mismatches":[{"key":"shadowConfirmedDefectsBySeverity","expected":{"P0":0,"P1":1,"P2":1,"P3":0,"unknown":0},"actual":{"P0":0,"P1":1,"P2":1,"P3":1,"unknown":0}}]}}
→ exit 1
```

后绿（把 golden `expected-summary.json` 的 P3 同步为 1——C3 非实质回归夹具带来的真实漂移，不是改判据）：

```
$ 同一命令
"expect": { "matched": true, "mismatches": [] }
→ exit 0
```

### 1 C1：assignment fail-open 先红后绿

先红（旧脚本 = `git show b0565e3:tests/fixtures/pf-eff-pilot/readout.mjs`，对新负例全部放行）：

```
$ node /tmp/pf-eff-08-fix/old-readout.mjs --pairs=…/dry-run/pairs.json --assignment=negative/assignment-<case>.json   # 6 个 case
→ 全部 exit 0, ok=true（auditor-assigned 计入 eligible=1；fourth-eligible 报 eligible=4 而旗标计数=3≤cap，绕过成功）
```

后绿（新脚本经冻结 runner，逐例 exit 2、单行 JSON、stderr 空）：

```
$ node tests/fixtures/pf-eff-pilot/negative/run.mjs
{"…","case":"assignment-auditor-assigned","expectExit":2,"exit":2,"ok":true,"detail":"assignment ASG-01: assignedBy must be lead, got auditor"}
{"…","case":"assignment-invalid-verdict","exit":2,"detail":"assignment ASG-01: verdict must be confirm or veto, got approve"}
{"…","case":"assignment-missing-fields","exit":2,"detail":"assignment ASG-01: missing pre-build field: checkerModel"}
{"…","case":"assignment-fourth-eligible","exit":2,"detail":"light cap exceeded: 4 eligible L0/L1 records > cap 3 (counted from record facts; lightCapHit flags are ignored)"}
{"…","case":"assignment-eligible-outside-light-lane","exit":2,"detail":"assignment ASG-01: eligible=true requires effectiveLane in {L0,L1}, got L2"}
{"…","case":"assignment-invalid-effective-lane","exit":2,"detail":"assignment ASG-01: effectiveLane invalid: L9"}
→ exit 0（全部符合期望）
```

### 2 C2：封存死分支 → 可机器检查

先红（旧脚本 + 旧 dry-run：腿从未携带封存字段，S5 恒 "none"；旧脚本 + 缺字段夹具同样 exit 0）：

```
$ node /tmp/pf-eff-08-fix/old-readout.mjs --pairs=<旧 dry-run/pairs.json>          → exit 0, S5={hit:false,evidence:"none"}（死分支）
$ node /tmp/pf-eff-08-fix/old-readout.mjs --pairs=negative/pairs-missing-leg-seal-facts.json → exit 0（静默放行）
```

后绿（新脚本：缺→exit 2；差→S5 事实）：

```
$ node tests/fixtures/pf-eff-pilot/readout.mjs --pairs=<旧 dry-run/pairs.json>
{"schemaVersion":1,"ok":false,"error":"pair PAIR-01: light seal missing deliverySha (required seal fact)"} → exit 2
$ node tests/fixtures/pf-eff-pilot/readout.mjs --pairs=negative/pairs-seal-mismatch.json
"stopConditions":{"S5":{"hit":true,"evidence":{"shaMismatchPairIds":["PAIR-SM-01"],…}}} → exit 0（协议事实，非输入畸形）
```

### 3 C3：S1 材质过滤 / 影子独封 fail closed / 四模型相异

```
$ node /tmp/pf-eff-08-fix/old-readout.mjs --pairs=negative/pairs-s1-nonmaterial-p3.json
→ exit 0, S1={hit:true, evidence:[{…,"defectId":"SYN-DX","severity":"P3"}]}（红：非实质 P3 误触停止条件）
$ node /tmp/pf-eff-08-fix/old-readout.mjs --pairs=negative/pairs-shadow-sealed-light-unsealed.json
→ exit 0, counts={…attempted:0,completed:0}（红：静默丢弃）
$ node /tmp/pf-eff-08-fix/old-readout.mjs --pairs=negative/pairs-model-collision.json --assignment=negative/assignment-model-collision.json
→ exit 0, S5={hit:false,evidence:"none"}（红：builder==light 模型无检查）
$ node tests/fixtures/pf-eff-pilot/negative/run.mjs（绿，11/11）
pairs-shadow-sealed-light-unsealed → exit 2 "shadow sealed without a sealed light leg"
pairs-missing-leg-seal-facts → exit 2 "light seal missing deliverySha (required seal fact)"
pairs-s1-nonmaterial-p3 → exit 0 S1.hit=false 且 evidence="none" 且 SYN-DX 仍在 missedByLightIds(material=false)
pairs-model-collision → exit 0 S5.hit=true 且 modelIndependenceFailIds=["PAIR-MC-01"]
```

### 4 质量门禁与不变量

```
$ npm run typecheck        → exit 0
$ npm run check            → ℹ tests 1032 / pass 1032 / fail 0 → exit 0
$ npm run docs:check       → 文档校验通过（启动包 v4.6，工具 0.1.0）→ exit 0
$ node tests/fixtures/pf-eff-pilot/negative/run.mjs → exit 0（11 cases, 0 failed）
双跑 --pretty sha256 a256e7245f0b514fbf5519cebf3ae2d18b361178f71c1f869c2bba92ccb100c8 两行一致（byte-identical=True）
报告恒含 "syntheticDryRun": true, "realPilotPairsObserved": 0
$ git diff b0565e3 --stat -- 'src/' 'tests/*.test.ts' 'models.json' → 空（零产品代码）
```

### 5 check-return

真实任务包——预检拒绝、根本不进入规则引擎（同 PF-EFF-08 先例；缺陷由 setup 提交 b0565e3 重建任务包时复发）；消息走 stderr（人类可读形态），stdout 空，无堆栈：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-08-FIX.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-08-FIX.md --base=b0565e3
check-return: Unsupported path declaration(s) — forbidden_paths: `tests/*.test.ts`. Supported forms are an exact path, `<dir>/**`, `<dir>/*` and a trailing `*` (a middle wildcard such as `tool*.ts` is never matched silently); the command stopped before any git or executor call.
Path: docs/engineering/tasks/PF-EFF-08-FIX.task.json
Fix: Fix the task package to declare exact paths, `<dir>/**`, `<dir>/*` or a trailing `*` only; check-return refused to run before touching git.
→ exit 2
```

回执侧演示（仅证明回执形态不是阻塞点；**不是**交付检查；临时副本只把 `tests/*.test.ts` 改成受支持的 `tests/*`，其余逐字节同真实包，跑于 D1 实现提交之后）：

```
$ node src/cli.ts check-return --task=/tmp/pf-eff-08-fix/task-sanitized.json --receipt=docs/engineering/tasks/交付-PF-EFF-08-FIX.md --base=b0565e3
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-08-FIX.md` (docs/engineering/tasks/交付-PF-EFF-08-FIX.md:61) (fix: Remove that path from ## 变更文件, or confirm whether --base points at the intended starting point)
errors=0 warnings=1
CR-03 (evidence grading) and CR-10 (separate advice from conclusion) are not in v0.1; a human samples for them.
→ exit 0
（stderr 另有一条与本回执无关的提示：任务包 experience 记录为空——warning 级，不影响退出码；修复归 lead 的任务包侧）
```

解读：真实包 exit 2 是任务包自身缺陷（`src/core/glob.ts` 冻结语义），本包无权修改任务包（在其 forbidden_paths 内），不删声明、不改判据；修复动作与授权见需要决定。临时副本 errors=0 说明回执/证据侧形态无缺口。

## 未验证

- **C5 的 check-return 腿未达成（失败态保留）**：真实任务包 `forbidden_paths` 含 `tests/*.test.ts`，PF-EFF-03 匹配器不支持的中间通配使 check-return 在预检 exit 2 并拒绝进入规则引擎——"跑到了且被任务包自身缺陷挡在门外"。临时副本 errors=0 只证明回执侧无缺口，不替代真实检查。本执行器无权改任务包（forbidden + 判据禁改），停工上报 lead，修复后本回执无需改动即可复绿。
- **任务书 required_reading 两项在仓库不存在**：`docs/engineering/tasks/交付-PF-EFF-08-AUD.md` 与 `docs/engineering/evidence/PF-EFF-08-AUD/C1.md`（PF-EFF-08 审计腿未入库，全仓检索无命中）。判据 P1 内容以任务包/任务书文本与 builder 证据 `docs/engineering/evidence/PF-EFF-08/**` 为准执行；若审计原文另有断言，需 lead 对照补查。
- **零真实试点配对**：全部记录为合成 dry-run；`realPilotPairsObserved=0` 是事实而非修辞，本包 readout 不得引用为试点有效性证据。
- **S3（known-bad 校准）未从配对记录评估**：属 PF-EFF-07 校准臂，计分板维持 `not evaluated`。
- **独立 pre-build 检查会话未实跑**：checkerSession/checkerModel 为合成标识；真实只读独立会话与真实模型分离未演练。
- **shadow 脱敏模板未端到端生成**：redaction 列表是契约，未用真实 dispatch 模板生成 shadow prompt 并泄题扫描。
- **环境**：仅 macOS arm64 + Node v24 验证；Linux/Windows、其他 Node 版本未测。
- 以上为"未验证/未达成"而非"已排除"；status=DONE_WITH_UNVERIFIED 与本节一致。

## 自决记录

- 决定：C2 选"腿级封存事实"方案（每条已封存腿带 `{deliverySha, receiptBlobSha}` 并与 pair 级绑定强一致），不选"pair 级单绑定 + 删死分支"。原因：判据要求"mismatched 必须触发 S5"，pair 级单绑定下记录内不可能表达腿间差异，"mismatch"只能是修辞；腿级字段 + 缺失 fail closed 才让两种违例各有机器可检路径。影响：dry-run 六条腿补齐封存字段，新增两个负例。
- 决定：`lightCapHit` 字段保留在夹具里但读出**完全忽略**。原因：判据点名"not by a lightCapHit flag"；直接删字段会让四合格绕过夹具失去演示载体，保留并声明"人读展示、不参与计数"同时把旧代码旗标计数证红。影响：fourth-eligible 夹具用旗标 false 复现绕过 → 新代码 exit 2。
- 决定：非实质 P3 的 S1 回归放进主 dry-run（PAIR-01 影子加 SYN-D3 material=false）并同步 golden P3=1，而不是只留独立夹具。原因：主读出必须持续演示"metric 计入、S1 不触"，且 golden 同步顺带产出 §0 的真实先红后绿退出码对。影响：golden 变化点单一（P3 0→1），disagreement/counts 等其余指标不变。
- 决定：负例分两档——输入畸形 8 例 exit 2，协议事实 3 例 exit 0 + 计分板断言（runner 冻结期望）。原因：读出契约是"畸形 fail closed、分歧/违例是报告事实"；把 S5 封存不一致做成 exit 2 会把"测量结论"偷换成"脚本错误"。影响：pairs-seal-mismatch / pairs-s1-nonmaterial-p3 / pairs-model-collision 走后者。
- 决定：`scopeGuardMatches` 校验为"对象数组"（条目含 pattern/path/signal/floor），`declaredSignals/reasonCodes` 为"字符串数组"；fixture 声明的 `preBuildCheckRecordFields` 与脚本内 16 字段冻结表不一致直接报错。原因：既满足"missing pre-build fields fail closed"，又不因过严误杀合法夹具（首版误杀 ASG-03 后修正并保留负例）。影响：C1 校验比判据枚举略强，全部方向一致。
- 决定：small-n 警告从 cap 派生（`at most ${cap} light pairs`），无 --assignment 时回落"protocol cap; assignment fixture not supplied"。原因：硬编码"three"本身会随 cap 漂移——正是 C4 要修的那类事实面问题。影响：warnings 文案变化，golden 不含 warnings。
- 决定：不改 `交付-PF-EFF-08.md`（在 forbidden_paths 且是上一任务的封存记录），C4 修正落在协议 §1.3/§1.4/§2.2/§2.3、机器夹具与本回执。原因：append-only 证据规则 + 权限边界。影响：旧回执"17 字段/light 只见 falsifier+affected tests"作为历史原文保留，C4.md §4 记录该边界。
- 决定：required_reading 缺失不猜测审计原文，按判据文本 + builder 证据执行并列入未验证。原因：不把"没找到"写成"已排除"。影响：若审计原文有额外断言，由 lead 对照。

## 需要人工复核

- **lead 需修任务包 `docs/engineering/tasks/PF-EFF-08-FIX.task.json` 的 `forbidden_paths: tests/*.test.ts`**（删掉或改 `tests/*`，与 a93a0a7 对 PF-EFF-08.task.json 的同型修复一致），然后对最终 HEAD 复跑 check-return，预期进入规则引擎且 errors=0（临时副本已证回执侧 errors=0；残余的一条 CR-12 warning 是回执在 `## 变更文件` 自报自身路径时 check-return 把回执文件排除出实际 diff 导致的固定现象——post-D2 复跑实测同样存在，属非阻塞 warning，与 PF-EFF-08 先例一致）。
- 请 lead 确认 PF-EFF-08 审计腿（`交付-PF-EFF-08-AUD.md` / `evidence/PF-EFF-08-AUD/**`）是否需要补录或改名——本任务书引用了不存在的文件，可能是审计派发未执行或产物落在别处。
- 本次发现 1 条六字段经验与 `GEN-PF-EFF-08-FIX.md`（已脱敏，仅提案）是否 `lesson add` / `promote`，由主会话裁定；执行器未写任何台账。
- gate、批次 review pack、正式验收归主会话；本执行器未跑 gate、未 push（D1/D2 为本地提交）。
- 后续任何试点汇报材料需原样保留"零真实配对 / dry-run 非有效性证据"表述，不得被摘要掉。

## 需要决定

- needs: lead
- blocking: true
- question: 真实任务包 check-return 被其自身 `forbidden_paths` 的 `tests/*.test.ts` 中间通配在预检 exit 2（b0565e3 重建任务包时复发的同型缺陷），C5 的 "check-return errors=0" 无法在真实包上达成。是否授权修改 `PF-EFF-08-FIX.task.json` 清除该声明并复跑？
- options: 一，把 `tests/*.test.ts` 改为受支持形态（`tests/*` 或删去——本包 allowed 只到 `tests/fixtures/pf-eff-pilot/**`，`tests/*` 已足够禁改顶层测试文件），随后复跑收绿；二，保留声明，接受 C5 该腿未达成并把同型缺陷记入台账与 PF-EFF-08 家族一并治理；三，改产品匹配器语义（影响 PF-EFF-03 冻结契约，不建议）。
- recommendation: 选一。语义不变（禁改顶层 `*.test.ts` 可用 `tests/*` 表达），一行声明修正即可复绿，且与 a93a0a7 已有先例一致。
- consequence: 选一后 C5 全绿、可进入验收；选二则本任务记一条挂账未达成，读出层与负例不受影响；选三改动冻结匹配语义，需单独变更与回归。

## 派单预算

- Effective minutes: 75；Extension minutes: 30；Source: package；Confidence: medium；Basis: Docs/fixture/readout script fix with negative cases; no product code. qwen3.8-flash is sufficient; audit will be independent.
- Primary: cc-qwen38-flash；Fallback identities: mimo-flash；Agent / model / effort: unknown / unknown / null；Calls / tokens: unknown / unknown。
- requireCommit: true（D1 `8fe6c07cb0af6de9d14f502a8a380d03e94721af` 含协议/夹具/负例/证据/GEN；D2 提交含本回执，verified_against 绑 D1）；checkReturn: true（对基线 b0565e3：真实包预检 exit 2=任务包缺陷、临时副本 errors=0，见验证证据 §5；errors=0 在真实包未达成）；delivery.base: HEAD = b0565e309d3b3794b320aba5287908bcb9ba62ff（本任务 setup 提交）。
- 本执行器为外部派发 builder 会话；未改派单配置、未自跑 gate、未 push。

## 经验系统交付检查

- 三源检索结论：任务书 `## Experience` 渲染为 "No hits"（主会话派单前三源检索无命中）；本执行器记录 operator ledger: no match；project ledger: no match；generic library: no match（未另行检索——任务书为检索结果的权威记录）。
- 命中：无。
- 采纳：无；未采纳：无。
- 新增：1 条六字段发现（见"本次发现"），脱敏通用版已写入 `docs/engineering/experience/GEN-PF-EFF-08-FIX.md`——仅提案，未改 docs/kit、未写任何台账（`lesson add` 归主会话）。

## 本次发现

- 触发信号：审计复审发现读出脚本三处 fail-open——名额按记录自带旗标计数、跨侧一致性比较拿 schema 从未强制的字段做且带 undefined 守卫、半成型配对被静默跳过
- 一句话结论：限额必须按记录事实重算、自带旗标一律不可信；要让两侧可比对，先让被比对字段在两侧都必填（缺失=fail closed，不一致=计分板事实），否则"检查"是恒真死分支；负例冻结成可执行 runner 并用改造前代码跑新夹具先行证红，才能证明负例真的抓得住
- 证据：旧脚本对 8 个畸形夹具全部 exit 0（含第 4 条合格记录以 lightCapHit=false 绕过 cap=3、影子腿无封存字段使 S5 恒 none、非实质 P3 误触 S1、builder==light 模型无检查）；修复后同一批夹具 8× exit 2 单行 JSON、3 个协议事实夹具 exit 0 且 S5/S1 点名 pairId，runner 11/11 绿；golden 锁对真实 P3 漂移先 exit 1 后 exit 0
- 适用范围：任何以外部 JSON 记录为输入的名额/配额计数、成对或跨记录一致性校验、审计计分板；"校验代码看起来存在"与"校验分支真的可达"的差距场景
- 失效条件：旗标来源不可被被约束记录编辑（服务端签发等）；一致性语义本身允许单侧缺省生效；或违例必须继续出报告而不能 fail closed 时
- 复核日期：2027-06-04
