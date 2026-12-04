---
title: 交付 · PF-EFF-08-FIX2-AUD 独立审计：读出 fail-closed 输入
doc_type: delivery_receipt
status: AUDITED
owner: external-executor (auditor)
last_verified: 2026-12-05
verified_against: 370dcd616cbd92d78d659fb9d3edc358571734fc
---

# PF-EFF-08-FIX2-AUD 独立审计回执

## Review conclusion

ACCEPTED —— C1–C4 均由本审计会话独立重跑达成：两条 fail-open 在旧 `b20cc10` 脚本上先红（24 例 runner exit 1、12 红），修复后同一 runner exit 0（24/24）；C3 在隔离的 builder 交付树 `26de9e5`（base `b20cc10`）上以修正副本复现 errors=0，且 lead 修复真实任务包后真实包同样 errors=0；C4 typecheck 0 / 1032 passed / docs:check 0，零产品改动、无 push/gate。仅 P3 残余（非 sealed 腿未校验、lead 后置修订使 builder 回执散文失真），不影响本批结论。

## 一句话结果 / One-line result

独立复现两条 fail-open 的先红后绿与 C5 复现路径，结论 ACCEPTED；两条 P3 残余（非 sealed 腿的 material 未收紧、builder 回执在 lead 后置修订后散文与 `## 变更文件` 不再自洽）交主会话裁决，不作为阻塞项。

## 判据对照 / Criterion coverage

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 assignment.cap fail-closed | 达成：缺失/`"3"`/`true`/`null`/`1e999`(Infinity)/`-1`（含 0 合格记录变体）各 exit 2、单 stdout 行、stderr 0B、点名 `assignment.cap`；另测 `-1e999`(-Infinity) 同；有效 cap=3 时 shipped 四记录 exit 0 `eligible=3`、第四条合格 exit 2 "light cap exceeded"；旧脚本同夹具 string cap exit 0 且 `eligible=4` 已独立复现 | `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C1.md` |
| C2 material strictness | 达成（sealed 腿合同）：`"true"`/`"false"`/`1`/`null`/缺失各 exit 2、单行、stderr 0B、点名 pair/leg/defect/material；布尔 `true` exit 0 且 `S1.hit=true`（evidence `material:true`），布尔 `false` exit 0、仅 `missedByLightIds`；可执行代码无 `Boolean()`；旧脚本 `"true"`/缺失 exit 0 且 S1 恒 false 已独立复现 | `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C2.md` |
| C3 C5 reproducibility | 达成：base `b20cc10`、交付提交 `26de9e5`，范围内 25 路径全为 builder 产物、无 lead setup 文件；真实任务包在交付树预检 exit 2（`tests/*.test.ts` 中段通配）、修正副本 `errors=0 warnings=1` exit 0；lead 已在 `7043a59` 修真实包，交付树上真实包 + 当前回执同样 `errors=0 warnings=1` exit 0；主 dry-run 与 24 例 runner 仍匹配 | `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C3.md` |
| C4 quality gate | 达成：`npm run typecheck` exit 0；`npm run check` tests 1032 / pass 1032 / fail 0 exit 0；`npm run docs:check` exit 0；先红后绿 runner exit 1→0；`git diff b20cc10...26de9e5 -- src/ 'tests/*.test.ts' models* docs/kit .flow.json gate.json` 为空；无 push、无 gate；审计未改产品/夹具/任务包 | `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C4.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-EFF-08-FIX2-AUD.md`
- `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C1.md`
- `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C2.md`
- `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C3.md`
- `docs/engineering/evidence/PF-EFF-08-FIX2-AUD/C4.md`

说明：以上五个路径均为本审计任务 allowed_paths 内产物；未声明任何 lead setup 文件（审计任务包与任务书只读未改），未声明任何产品、测试、夹具、任务包路径。

## 验证证据 / Verification evidence

### 1 先红后绿：24 例负例 runner（独立重跑，非引用 builder 输出）

先红：把 `b20cc10` 的旧 readout 只读导出到 `/tmp`，runner/夹具用当前冻结版本：

```
$ git show b20cc10:tests/fixtures/pf-eff-pilot/readout.mjs > /tmp/pf-eff-08-fix2-aud/old-pilot/readout.mjs
$ node /tmp/pf-eff-08-fix2-aud/old-pilot/negative/run.mjs
{"schemaVersion":1,"ok":false,"cases":24,"failed":12,"syntheticDryRun":true,"realPilotPairsObserved":0}
→ exit 1
```

12 红恰为 7 个 cap + 5 个 material 新用例（5 个 cap 与 5 个 material 为 `exit 0 != expected 2`；2 个负 cap 为 exit 2 但错误文案未点名 `assignment.cap`）。

后绿：同一 runner、同一夹具，对当前修复版：

```
$ node tests/fixtures/pf-eff-pilot/negative/run.mjs
{"schemaVersion":1,"ok":true,"cases":24,"failed":0,"syntheticDryRun":true,"realPilotPairsObserved":0}
→ exit 0
```

两跑 stderr 均为 0 字节。旧脚本对新夹具的 5 个 cap 放行与 5 个 material 放行还做了逐用例直跑复核（C1.md §3、C2.md §3）。

### 2 C1 逐形拦截（当前 readout）

```
$ P=tests/fixtures/pf-eff-pilot
$ node $P/readout.mjs --pairs=$P/dry-run/pairs.json --assignment=$P/negative/assignment-cap-missing.json
{"schemaVersion":1,"ok":false,"error":"assignment.cap missing: when --assignment is given, cap must be a finite non-negative number"}
→ exit 2（stdout 1 行、stderr 0B）
$ ... assignment-cap-string.json  → exit 2  ... got string "3"
$ ... assignment-cap-boolean.json → exit 2  ... got boolean true
$ ... assignment-cap-null.json    → exit 2  ... got null
$ ... assignment-cap-infinity.json→ exit 2  ... got number Infinity
$ ... assignment-cap-negative.json→ exit 2  ... got number -1
$ ... assignment-cap-negative-zero.json → exit 2 ... got number -1（0 合格记录，证明先于计数）
$ node $P/readout.mjs --pairs=$P/dry-run/pairs.json --assignment=$P/assignment.json
→ exit 0；counts.eligible=3；S6.evidence="eligibleL0L1Records=3 cap=3 (counted from records; lightCapHit flags ignored)"
$ node $P/readout.mjs --pairs=$P/dry-run/pairs.json --assignment=$P/negative/assignment-fourth-eligible.json
→ exit 2；"light cap exceeded: 4 eligible L0/L1 records > cap 3 ..."
```

NaN 无 JSON token，文件输入不可达；`Number.isFinite` 守卫为防御性路径，未声称实测（见 `## 未验证`）。`-1e999`(-Infinity) 由审计另建 `/tmp` 夹具实测 exit 2。

### 3 C2 逐形拦截（当前 readout）

```
$ node $P/readout.mjs --pairs=$P/negative/pairs-material-string-true.json → exit 2  ... got string "true" (material is never coerced)
$ ... pairs-material-string-false.json → exit 2  ... got string "false"
$ ... pairs-material-number.json       → exit 2  ... got number 1
$ ... pairs-material-null.json         → exit 2  ... got null
$ ... pairs-material-missing.json      → exit 2  ... missing material (required boolean: true or false)
$ ... pairs-material-bool-true.json    → exit 0  S1={"hit":true,"evidence":[{... "material":true}]}
$ ... pairs-s1-nonmaterial-p3.json     → exit 0  S1={"hit":false,"evidence":"none"}，missedByLightIds 中 material:false
```

可执行代码 `grep -n "Boolean(" tests/fixtures/pf-eff-pilot/readout.mjs` 仅命中 3 处注释；校验用 `typeof defect.material !== 'boolean'`（`tests/fixtures/pf-eff-pilot/readout.mjs:244`）。旧脚本 `pairs-material-string-true` exit 0、S1.hit=false 已独立复现。

### 4 C3 check-return（隔离克隆，交付树 `26de9e5`，base `b20cc10`）

```
$ git clone --no-hardlinks . /tmp/pf-audit-clone && git -C /tmp/pf-audit-clone checkout 26de9e5
$ git -C /tmp/pf-audit-clone diff --name-only b20cc10...26de9e5 | wc -l
25
$ git -C /tmp/pf-audit-clone diff --name-only b20cc10...26de9e5 | grep -E "PF-EFF-08-FIX2.task.json|任务书-PF-EFF-08-FIX2"
（无输出：范围内无 lead setup 文件）

$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-08-FIX2.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-08-FIX2.md --base=b20cc10
check-return: Unsupported path declaration(s) — forbidden_paths: `tests/*.test.ts`. ...
→ exit 2（真实包预检；任务包缺陷，非 builder 交付失败）

$ node src/cli.ts check-return \
    --task=docs/engineering/evidence/PF-EFF-08-FIX2/PF-EFF-08-FIX2.task.corrected.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-08-FIX2.md --base=b20cc10
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-08-FIX2.md` (...)
errors=0 warnings=1
→ exit 0
```

唯一 warning 为回执自指（check-return 把回执从实际 diff 排除），与 builder 陈述及 PF-EFF-08-FIX 先例一致。lead 已在 `7043a59` 修真实包；在同一交付树把真实包与当前回执只读复制进克隆后，真实包同样 `errors=0 warnings=1` exit 0。当前 HEAD 直接以 base `b20cc10` 跑会因 `7043a59..370dcd6` 的 lead/审计 setup 文件报 2 个 CR-12，那是范围选择问题，不是 builder 交付缺陷（C3.md §5）。

### 5 C4 质量门

```
$ npm run typecheck → exit 0
$ npm run check     → exit 0；ℹ tests 1032 / pass 1032 / fail 0
$ npm run docs:check→ exit 0；文档校验通过（启动包 v4.6，工具 0.1.0）。
$ git diff --stat b20cc10...26de9e5 -- src/ 'tests/*.test.ts' models.json \
    models.example.json docs/kit .flow.json gate.json
（空）
$ git branch -r --contains 26de9e5
（空：交付提交未在任何远端分支）
$ ls docs/engineering/evidence/gate-latest.json .flow/gate-latest.json
（无该文件）
```

主 dry-run 用完整命令（pairs + agent-runs + quota + assignment）双跑：sha256 均为 `a256e7245f0b514fbf5519cebf3ae2d18b361178f71c1f869c2bba92ccb100c8`，`cmp` 0；`--expect` exit 0、`expect.matched=true`；旧 readout 同完整命令同哈希，证明有效输入零行为变化。

### 6 审计回执自检（base `370dcd6` = 本审计 setup 提交）

```
$ node src/cli.ts check-return \
    --task=docs/engineering/tasks/PF-EFF-08-FIX2-AUD.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-08-FIX2-AUD.md --base=370dcd6
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-08-FIX2-AUD.md` (...)
errors=0 warnings=1
→ exit 0
```

唯一 warning 为审计回执自指（check-return 把回执从实际 diff 排除），与 builder 回执及 PF-EFF-08-FIX 先例相同；4 个证据文件与回执均在 `allowed_paths` 内，无 lead setup/产品/测试/夹具路径。

## 未验证

- **NaN cap 无文件级实测**：JSON 无 NaN token（`JSON.parse` 拒绝），文件输入不可达；`Number.isFinite` 守卫只做了代码级核对，未声称跑过 NaN 夹具。实测面为 Infinity（`1e999`）与审计另建的 -Infinity（`-1e999`）。责任人：无（输入模型不可达）；若 lead 认为需覆盖，可在进程内注入或改输入格式。
- **非 sealed 腿的 defects/material 未校验**：审计用 `/tmp` 构造 `shadow.sealed=false` 且 defect 缺 `material`，当前 readout exit 0（C2.md §5）。这超出协议 "every defect of a sealed leg" 的范围、无 S1/记分板影响；是否收紧归 lead（F1）。
- **环境**：仅 macOS arm64 + Node v24.14.1；其他平台/Node 版本未测。
- **push/gate 仅为本地视角**：本 clone 中 `git branch -r --contains 26de9e5` 为空且无 gate 报告，无法证明其他机器/远端状态；未运行 push/gate。
- **真实试点配对为零**：全部夹具仍为 synthetic，`realPilotPairsObserved=0`、`syntheticDryRun=true`；本审计不新增试点有效性主张（沿袭协议边界）。
- **builder 回执的 lead 后置修订**：当前回执在 `f7e5050`/`5919ab0`/`7fafeec` 后新增了对 lead 任务包修正的声明，但一句话结果与 `## 未验证` 仍写"真实任务包预检 exit 2"、红线段仍写"未声明任何 lead setup 文件"；交付时点（`26de9e5`）这些陈述为真，当前 HEAD 已失真。归 lead 决定是否改散文（F2），不影响 C1–C4 技术结论。

## 自决记录

- 决定：`## 变更文件` 声明 4 个审计证据文件 + 审计回执，而非只列回执。原因：check-return 的 CR-12 把 `git status --porcelain` 的未跟踪证据文件算作实际变更；只列回执会让 4 个证据报 "actual change not declared" 而无法 errors=0。全部路径在审计任务 `allowed_paths` 内，未声明任何 lead setup/产品/测试/夹具路径；派单硬检查第 9 条与可执行的 CR-12 冲突时取能通过校验且不越界者。影响：回执声明 5 个路径。
- 决定：C3 在 `/tmp` 隔离克隆的交付提交 `26de9e5` 上复现，而非当前 HEAD。原因：当前 HEAD `370dcd6` 含 `7043a59..370dcd6` 的 lead/审计 setup 提交，`--base=b20cc10` 会把它们算进 diff，已如实记录为 2 个 CR-12；C3 判据明确是 builder 交付范围。影响：不改主仓、可复跑。
- 决定：NaN 不造假夹具，只记录"JSON 不可达 + isFinite 防御覆盖"；另测 -Infinity 作为额外非有限形状。原因：不能向 JSON 写入非法 token 而声称实测。影响：C1 的 NaN 形状以代码级守卫 + 不可达说明交付。
- 决定：material 严格性按协议 "sealed leg" 范围判定 C2 达成；非 sealed 腿的缺失/非布尔 material 实测 exit 0，作为 P3 残余记录，不据此判 C2 失败。原因：协议与计划均把 material 定义为 sealed 腿 defect 的字段，S1 只在 bothSealed 时消费。影响：见 F1 与 `## 需要人工复核`。
- 决定：未 commit/push/gate；只写审计任务 allowed_paths 内的回执与证据。原因：auditor 只读边界；主会话负责提交、gate、批次 review pack。影响：回执为工作树未提交文件，check-return 通过 `git status` 识别。
- 决定：不修改 builder 回执、任务包、criteria、readout 夹具或任何测试；所有旧版本对照均从 `git show` 导出到 `/tmp` 运行。影响：被审对象零改动。

## 需要人工复核

- **F1 非 sealed 腿 material 范围**：是否把 required-boolean material 扩展到未封存腿的 defects（当前 exit 0，见 C2.md §5）。这是协议语义收紧，建议与 builder 已列的 F-04..F-07 P3 一并下轮定；本轮判据按 sealed 腿合同判定。
- **F2 builder 回执散文与 `## 变更文件` 的 lead 后置失真**：`7043a59` 修真实包后，当前回执的一句话结果/`## 未验证`仍称真实包预检 exit 2，红线段仍称未声明 lead setup 文件，而 `## 变更文件` 已由 lead 增加 `PF-EFF-08-FIX2.task.json`。交付时点陈述为真，建议 lead 更新散文或明确"以交付提交为准"；不影响 C1–C4。
- **NaN 守卫的验收口径**：是否接受"JSON 不可达 + `Number.isFinite` 代码守卫"作为 C1 的 NaN 覆盖，而非要求进程内注入测试；本轮按不可达记录，未声称实测。
- **push/gate/批次 review pack/正式验收**：归主会话；本执行器未跑，也未写 gate 结论或审计分数。

## 经验系统交付检查

- 采纳：无（任务书 `## Experience` 为 "No hits"；三源检索结论按任务书记录为 operator ledger: no match；project ledger: no match；generic library: no match，本审计未另行检索）。
- 未采纳：无候选，无可拒项。
- 新增：无新增。本审计未提炼新的通用经验；builder 的 `GEN-PF-EFF-08-FIX2.md` 提案是否 `lesson add`/promote 归主会话裁决，本审计不改 `docs/kit`、不写台账。

## 本次发现

无新增

## Findings

### F1 · P3 · 非 sealed 腿的 defects/material 未 fail closed

- 位置：`tests/fixtures/pf-eff-pilot/readout.mjs:217`（`if (leg.sealed)` 才进入 defect 循环）与 `tests/fixtures/pf-eff-pilot/readout.mjs:454`（只有 `bothSealed` 才消费 defects）。
- 事实：审计用 `/tmp` 夹具把 shadow 设为 `sealed=false` 且 defect 缺 `material`，当前 readout exit 0、ok=true、S1.hit=false；同一缺陷在 sealed 腿为 exit 2。
- 影响：无 S1/记分板影响；输入超出协议 "every defect of a sealed leg" 的范围。builder 已在回执 `## 自决记录` 第 5 条与 `## 需要人工复核` 披露。
- 建议：下轮决定是否把 required-boolean material 扩展到未封存腿；若扩展需同步协议、计划、负例 runner 与正例控制。

### F2 · P3 · builder 回执在 lead 后置修订后散文失真

- 位置：`docs/engineering/tasks/交付-PF-EFF-08-FIX2.md:14`（一句话结果仍称真实任务包预检 exit 2）、`:31`（红线段仍称"未声明任何 lead setup 文件"）、`:133`（`## 未验证` 仍称真实任务包 errors=0 未达成）；对照同文件 `## 变更文件` 已由 lead 在 `f7e5050` 增加 `PF-EFF-08-FIX2.task.json`。
- 事实：`7043a59` 已移除真实包的 `tests/*.test.ts` 中段通配；在交付树 `26de9e5` 上真实包 + 当前回执 `errors=0 warnings=1` exit 0。当前回执的上述三处散文与 `## 变更文件` 不再自洽。
- 影响：交付时点（`26de9e5`）陈述为真，非 builder 交付缺陷；当前 HEAD 的读者可能误以为真实包仍被阻塞。不影响 C1–C4 技术结论。
- 建议：lead 更新回执散文（真实包已在 `7043a59` 修复；C3 以交付树 + 真实包复绿）或明确以交付提交为准；不要改回执结论/判据。

## 需要决定 / Decisions required

- needs: lead
- blocking: false
- question: 是否接受本审计 ACCEPTED 结论，并把 F1（非 sealed 腿 material 是否收紧）与 F2（builder 回执散文在 lead 后置修订后的失真）留作下轮/文档修订，而非本轮阻塞？
- options: 一，接受 ACCEPTED，F1/F2 记入批次 review 的下轮清单；二，要求 builder 本轮把 material 扩展到未封存腿并更新负例；三，只要求 lead 先修正 builder 回执散文，再入批次验收。
- recommendation: 选一；F1 是协议语义收紧、F2 是 lead 自己后置修订造成的散文漂移，两者都不影响两条 fail-open 已关闭与 C3 已复现的事实。
- consequence: 选一后本批技术结论与验收证据保持现状，F1/F2 作为 P3 遗留跟踪；选二会扩大协议改动面并需要新负例与正例控制；选三只改文档、不改代码与判据。
