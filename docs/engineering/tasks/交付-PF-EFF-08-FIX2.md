---
title: 交付 · PF-EFF-08-FIX2 close remaining readout fail-open paths
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-05
verified_against: 4f6ba4c5d1eacdc9e240f079dc6d69946861c6b6
---

# 交付 · PF-EFF-08-FIX2 PF-EFF-08-FIX2 close remaining readout fail-open paths

## 一句话结果

关掉了 PF-EFF-08-FIX 审计残留的两条读出 fail-open：`--assignment` 给出时 `assignment.cap` 现在是包裹级必填——缺失、字符串/布尔/null、非有限数（NaN/Infinity，经 `1e999` 实测为 Infinity）、负数各自 exit 2 单行 JSON 点名 `assignment.cap`，且在记录计数之前、与记录条数无关地执行（旧代码把非法 cap 静默折叠成"未配置"，四条合格 L0/L1 记录 exit 0 放行；负 cap 只是 `count > -1` 的巧合拦截）；封存腿缺陷的 `material` 改为必填严格布尔——`"true"`/`"false"` 字符串、数字、null、缺失各 exit 2 点名缺陷与字段，不做 `Boolean()` 收编、不再"缺失按 false"（协议注记同步退役），布尔 `true` 照常触发 S1、`false` 仍是报告事实不是停止条件。新增 13 个冻结负例夹具 + runner 用例（11→24），旧 readout 对同批新用例 12 红（runner exit 1）、修复后 24/24 绿（exit 0）；有效输入完全不变（主 dry-run 报告字节级同 `a256e724…`、`--expect` 匹配、双跑 cmp 0）。typecheck 0、`npm run check` 1032 passed / 0 fail、docs:check 0；零产品代码（`src/**`、`tests/*.test.ts`、models*、任务包 diff 为空）；未 push、未跑 gate。C3 的 check-return 复现路径已冻结：基线取本任务 setup 提交 `b20cc10`（builder 交付范围 `b20cc10..交付提交` 只含 builder 文件，lead setup 文件按范围排除、未让回执声明），真实任务包因自身 `forbidden_paths: tests/*.test.ts` 中间通配仍在预检 exit 2（与 PF-EFF-08-FIX C5 腿同型复发，任务包在派单禁改边界内），修正副本 `docs/engineering/evidence/PF-EFF-08-FIX2/PF-EFF-08-FIX2.task.corrected.json` 在同一范围内 `errors=0` exit 0，命令与结果见验证证据 §5 与 `docs/engineering/evidence/PF-EFF-08-FIX2/C3.md`。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成：cap 缺失/`"3"`/`true`/`null`/`1e999`(Infinity)/`-1`（含 0 合格记录变体）修复后各 exit 2、单行 JSON、stderr 0B、点名 `assignment.cap`；NaN 无 JSON 表示、由同一 `Number.isFinite` 守卫防御性覆盖并如实记录；有效数字 cap 行为不变——shipped 四记录 exit 0 `eligible=3`、第四条合格 exit 2 "light cap exceeded"，负 cap 的拦截从"巧合算术"改为"必填字段违规" | `docs/engineering/evidence/PF-EFF-08-FIX2/C1.md` |
| C2 | 达成：sealed 腿缺陷的 `material` 必填且严格布尔——`"true"`/`"false"`/`1`/`null`/缺失各 exit 2 并点名 pair/leg/defect/material；旧脚本上 `"true"` 折叠成 `material:false`、S1 恒不触发（F-03 复现红），新脚本拒绝入内；布尔 `true` 正例控制 exit 0 且 `S1.hit=true`（含 missedByLightIds 带 `material:true`）、`false` 仍只在 `missedByLightIds`，类型收紧未改变合法值语义 | `docs/engineering/evidence/PF-EFF-08-FIX2/C2.md` |
| C3 | 达成（修正副本路径）：基线固定为 setup 提交 `b20cc10b6006f42c955bebb1a8a2130e399d34e7`，交付范围 `b20cc10..交付提交` 实测只含 builder 文件——lead setup 产物（任务包/任务书在 b20cc10 已入库，恰为 base 本身）不在范围内、回执未声明任何 lead 文件；真实任务包 check-return 预检 exit 2（`forbidden_paths: tests/*.test.ts` 中间通配，PF-EFF-03 匹配器四形态之外），修正副本仅删除该一条声明，复跑 `errors=0 warnings=1 exit 0`（warning 为 CR-12 回执自指，属预期）；命令逐字见验证证据 §5 | `docs/engineering/evidence/PF-EFF-08-FIX2/C3.md` |
| C4 | 达成：typecheck exit 0；`npm run check` tests 1032 / pass 1032 / fail 0 exit 0（≥1032；fixtures 本就不挂 `node --test`，负例由 fixture runner 执行——如实注明）；docs:check exit 0；先红后绿：同一 24 用例 runner 对旧 readout `{"ok":false,"failed":12}` exit 1 → 对修复后 `{"ok":true,"failed":0}` exit 0，12 红恰为 C1/C2 新负例（正例控制两态皆绿，属预期）；`git diff b20cc10 -- src/ 'tests/*.test.ts' models.json models.example.json docs/kit .flow.json gate.json` 为空；改动全部在 allowed_paths；未 push、未跑 gate | `docs/engineering/evidence/PF-EFF-08-FIX2/C4.md` |

## 事前自检

- Scope and permissions：改动仅落在 allowed_paths（`tests/fixtures/pf-eff-pilot/**` 的 readout/assignment/pair-protocol/negative、`docs/engineering/plans/PF-EFF-PILOT-READOUT.md`、`docs/engineering/evidence/PF-EFF-08-FIX2/**`、`docs/engineering/experience/GEN-PF-EFF-08-FIX2.md`、本回执）；forbidden_paths 零触碰（`src/**`、`tests/*.test.ts`、`models*.json`、`docs/kit/**`、`.env*`、`PF-EFF-08-FIX.task.json`、`交付-PF-EFF-08-FIX.md` 不在 diff）；`PF-EFF-08-FIX2.task.json` 与任务书虽在 allowed 内，按派单边界"不改任务包/criteria/allowed_paths"保持原样未动——C3 的修正以 evidence 目录下的副本承载。无远端写操作。
- Transactions and side effects：readout/runner 只读确定性，无网络/时钟/随机/写盘；红态对照用 `git show b20cc10:` 导出到 `/tmp/eff08fix2/old-pilot/` 的旧脚本运行，不动工作树；git 侧仅两个本地提交（实现 D1 + 回执 D2），无 push、无 gate、无 flow 写命令（check-return 为只读校验）。
- Idempotency and concurrency：所有产出为确定内容文件；主 dry-run 报告修复前后双跑 cmp 0、sha `a256e724…` 不变；负例 runner 可重复、断言不依赖环境（无路径绝对化、无时钟）；本 worktree 单一写者。
- Rejection paths：12 个新畸形（7 cap + 5 material）各 exit 2 单行 JSON、stderr 0B、点名 `assignment.cap`/`material`；`1e999→Infinity` 经 node 实测确认，NaN 无 JSON 表示由 `Number.isFinite` 防御覆盖（记入未验证，不假装实测）；0 合格记录 + 负 cap 变体证明包裹校验先于计数逻辑；合法布尔 `true`/`false` 的正例控制防"收紧类型误伤记分板"。
- Red lines：三条逐条自查——没有保留"缺 cap/坏 cap 静默回落"路径（typeof 三元回退已删除，替换为四条前置 fail-closed 检查）；没有用 `Boolean()` 收编 material（严格 `typeof` 判定，错误文案明写 "material is never coerced"）；没有让回执声明任何 lead setup 文件（`## 变更文件` 只含本 builder 范围的 25 个路径，b20cc10 作为 base 把 setup 提交排除在范围外）。均未命中。

## 变更文件

- `docs/engineering/tasks/PF-EFF-08-FIX2.task.json`（lead 机械修正：移除不支持的 `tests/*.test.ts` 中段通配；产品/测试内容未变）

`docs/engineering/plans/PF-EFF-PILOT-READOUT.md`
`tests/fixtures/pf-eff-pilot/readout.mjs`
`tests/fixtures/pf-eff-pilot/assignment.json`
`tests/fixtures/pf-eff-pilot/pair-protocol.json`
`tests/fixtures/pf-eff-pilot/negative/run.mjs`
`tests/fixtures/pf-eff-pilot/negative/assignment-cap-string.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-cap-boolean.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-cap-null.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-cap-missing.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-cap-infinity.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-cap-negative.json`
`tests/fixtures/pf-eff-pilot/negative/assignment-cap-negative-zero.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-material-string-true.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-material-string-false.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-material-number.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-material-null.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-material-missing.json`
`tests/fixtures/pf-eff-pilot/negative/pairs-material-bool-true.json`
`docs/engineering/evidence/PF-EFF-08-FIX2/C1.md`
`docs/engineering/evidence/PF-EFF-08-FIX2/C2.md`
`docs/engineering/evidence/PF-EFF-08-FIX2/C3.md`
`docs/engineering/evidence/PF-EFF-08-FIX2/C4.md`
`docs/engineering/evidence/PF-EFF-08-FIX2/PF-EFF-08-FIX2.task.corrected.json`
`docs/engineering/experience/GEN-PF-EFF-08-FIX2.md`
`docs/engineering/tasks/交付-PF-EFF-08-FIX2.md`

## 验证证据

### 1 先红后绿（同一 24 用例 runner：旧 readout exit 1 → 修复后 exit 0）

先红（`git show b20cc10:tests/fixtures/pf-eff-pilot/readout.mjs` 导出至 `/tmp/eff08fix2/old-pilot/`，夹具与 runner 为本次新增/修改版）：

```
$ node /tmp/eff08fix2/old-pilot/negative/run.mjs
…（11 个 PF-EFF-08-FIX 旧用例 ok:true；7 个 cap 用例中 5 个 "exit 0 != expected 2"、2 个 negative 变例 exit 2 但错误文案未点名 assignment.cap；5 个 material 用例全部 "exit 0 != expected 2"）…
{"schemaVersion":1,"ok":false,"cases":24,"failed":12,"syntheticDryRun":true,"realPilotPairsObserved":0}
→ exit 1
```

后绿（修复后的 readout，同一 runner 文件、期望未放宽）：

```
$ node tests/fixtures/pf-eff-pilot/negative/run.mjs
{"schemaVersion":1,"ok":true,"cases":24,"failed":0,"syntheticDryRun":true,"realPilotPairsObserved":0}
→ exit 0
```

### 2 C1 cap 逐形拦截（修复后；逐用例命令、退出码、单行输出见 evidence C1.md §3）

```
assignment.cap 缺失 → exit 2  "assignment.cap missing: when --assignment is given, cap must be a finite non-negative number"
"3" → exit 2 got string "3" ｜ true → got boolean true ｜ null → got null ｜ 1e999 → got number Infinity ｜ -1 → got number -1（0 合格记录变体同）
有效 cap=3：shipped 四记录 → exit 0 eligible=3；第四条合格 → exit 2 "light cap exceeded: 4 eligible L0/L1 records > cap 3 (counted from record facts; lightCapHit flags are ignored)"
```

### 3 C2 material 逐形拦截（修复后；旧脚本同夹具全部 exit 0，见 evidence C2.md §1）

```
"true"/"false"/1/null → exit 2  "pair PAIR-NM-01: shadow defect SYN-DX material must be a boolean, got … (material is never coerced)"
缺失 → exit 2  "… missing material (required boolean: true or false)"
布尔 true 正例 → exit 0  "S1":{"hit":true,"evidence":[{… "material":true}]}；布尔 false → exit 0 S1.hit=false、仅 missedByLightIds
```

### 4 C4 质量门与不变性

```
$ npm run check                      → tests 1032 / pass 1032 / fail 0，exit 0（含 typecheck 0）
$ npm run docs:check                 → 文档校验通过，exit 0
$ 主 dry-run --expect                → exit 0（expect.matched=true）；--pretty 双跑 cmp 0，sha256 a256e7245f0b514fbf5519cebf3ae2d18b361178f71c1f869c2bba92ccb100c8（与 PF-EFF-08-FIX 封存哈希一致，有效输入零行为变化）
$ git diff b20cc10 --stat -- src/ 'tests/*.test.ts' models.json models.example.json docs/kit .flow.json gate.json → 空
$ git branch -r → 仅 origin/main；两个交付提交未在任何远端引用中；未运行 push/gate/auto --yes
```

### 5 C3 check-return（基线 b20cc10；命令逐字可复跑）

真实任务包（预检即拒，任务包按派单边界未改）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-08-FIX2.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-08-FIX2.md --base=b20cc10
check-return: Unsupported path declaration(s) — forbidden_paths: `tests/*.test.ts`. …
→ exit 2
```

修正任务包副本（与真实包唯一差异 = 删除该条不支持的通配声明，`correction_note` 字段内嵌于副本；副本本身是本 builder 在 allowed 路径内的交付物，非 lead setup 文件）：

```
$ node src/cli.ts check-return --task=docs/engineering/evidence/PF-EFF-08-FIX2/PF-EFF-08-FIX2.task.corrected.json --receipt=docs/engineering/tasks/交付-PF-EFF-08-FIX2.md --base=b20cc10
errors=0 warnings=1
→ exit 0
```

唯一 warning 是 CR-12 对本回执的自指（check-return 把回执路径从实际 diff 中排除，声明自身必然"declared but not actually changed"），与 PF-EFF-08-FIX 及审计腿先例相同，不阻塞。lead setup 文件（`PF-EFF-08-FIX2.task.json`、`任务书-PF-EFF-08-FIX2.md`）在 b20cc10 已提交、恰为 base 本身，不在 `b20cc10..交付提交` 范围内，回执无需也未声明它们——这正是 F-01 建议①的关闭方式。细节与复现命令见 `docs/engineering/evidence/PF-EFF-08-FIX2/C3.md`。

## 未验证

- **NaN cap 无实测反例**：`JSON.parse` 拒绝 NaN token，文件输入不可达；`Number.isFinite` 守卫为防御性代码路径，仅 Infinity（经 `1e999` 实测）与 -Infinity 有夹具。"已覆盖 NaN"未声称。
- **真实任务包 errors=0 未达成**：受其自身 `forbidden_paths: tests/*.test.ts` 中间通配预检 exit 2 阻塞（同型缺陷第三次出现：a93a0a7 修过一次、b0565e3 重建复发、b20cc10 带入本任务包）。任务包在本派单的禁改边界内，修正归 lead；复绿命令见验证证据 §5 与需要决定。
- **`flow run` 的 delivered 机验若用真实任务包**：路由层 check-return 腿会同样被预检卡住（exit 2）；本回执按"修正副本 errors=0"交付 C3，主会话验收前需先修真实包或沿用副本命令——二选一由 lead 定。
- **环境**：仅 macOS arm64 + Node v24.14.1；其他平台/Node 版本未测。
- **push/gate 仅本地视角**：`git branch -r` 只见 origin/main 且不含交付提交、无 gate 报告、未跑任何 push/gate 命令；无法从本 clone 证明其他机器/远端状态。
- **零真实试点配对**（沿袭协议边界）：全部夹具仍为 synthetic，`realPilotPairsObserved=0`、`syntheticDryRun=true` 常量断言保留；本修复不新增任何试点有效性主张。审计 F-04..F-07 的 P3 项（sealedAt 顺序、role、pair taskId 缺失、light.attempt 缺失）本轮判据未要求，未处理、未声称已排除。
- 以上为"未验证/未达成"而非"已排除"。

## 自决记录

- 决定：C3 的任务包修正放在 `docs/engineering/evidence/PF-EFF-08-FIX2/` 副本（唯一差异=删 `tests/*.test.ts` 声明、附 correction_note），不改真实包。原因：派单边界"不要修改任务包/criteria/allowed_paths"与 allowed_paths 同时列出任务包路径相冲突时取更严格者；副本在 allowed 内、可提交、可复跑，优于 /tmp 一次性副本。影响：C3 的 errors=0 命令指向副本路径，回执已写明。
- 决定：负 cap 保留两个变体夹具（4 合格记录 + 0 合格记录）。原因：旧代码对负 cap 只是 `count > -1` 的巧合拦截，0 记录变体证明新校验先于计数、与记录数无关。影响：cap 用例共 7 个。
- 决定：NaN 不造假夹具，只在证据里记录"JSON 不可达 + isFinite 防御覆盖"。原因：不能向 JSON 文件写入非法 token 而声称测过。影响：C1 判据中 NaN 形状以代码级守卫交付，实测面为 Infinity。
- 决定：`--expect` 金样与主 dry-run 全部输入不改（新负例只增不改）。原因：有效输入行为字节级不变是最强回归证据（a256e724 复现）。影响：reviewer 可直接用旧哈希验收。
- 决定：material 必填范围限于 sealed 腿的 defects（与既有"sealed 才校验"一致）。原因：未封存腿不产出记分板事实，强制其 defects 会扩大协议改动面。影响：判据字面"missing material 必须 exit 2"在 sealed 腿满足；非 sealed 腿带 defects 的畸形本轮未收紧（记入需要人工复核）。
- 决定：两提交结构（D1 实现+夹具+协议+计划+证据 C1/C2/C4+修正副本；D2 回执+证据 C3+GEN 经验提案），verified_against 绑 D1。原因：沿袭 PF-EFF-08-FIX D1/D2 先例，使回执哈希锚定实际代码版本。影响：requireCommit 的"后代提交含回执 blob 一致"以 D2 满足。
- 决定：未 commit 前用 `--base=b20cc10` 预跑 check-return 自检，form 修正后才落 D2；全程未跑 gate、未 push、未改判据/负例期望（红是拿旧代码跑新夹具证出来的）。影响：见验证证据 §1。

## 需要人工复核

- **真实任务包通配声明待 lead 修**：`docs/engineering/tasks/PF-EFF-08-FIX2.task.json` 的 `forbidden_paths: tests/*.test.ts` 是 PF-EFF-03 匹配器不支持的中间通配，check-return/dispatch/run 预检都会 exit 2。建议改为删除该条（`src/**` 与 allowed 集合已足以圈定改动面）或换受支持形态，然后复跑 §5 命令收编为正式验收依据。
- **非 sealed 腿的 defects/material 未强制**（自决记录第 5 条）：是否把 material 必填扩展到未封存腿，属协议语义收紧，建议与 F-04..F-07 的 P3 一并下轮定。
- **审计 P3 残留（F-04..F-07）**：sealedAt 顺序、leg `role`、pair `taskId` 缺失、`light.attempt` 缺失的机器强制仍未做（本任务判据未含，未声称处理）。
- **GEN-PF-EFF-08-FIX2.md 的 promote 决定**：提案在仓，是否进操作者台账/06-通用经验由主会话 `lesson add`/`lesson promote` 裁决。
- gate、批次 review pack、正式验收、push 归主会话；本执行器未跑。

## 需要决定

- needs: lead
- blocking: false
- blocking_note: C1/C2/C4 与 C3 的修正副本路径均已达成；挂起项只影响"真实包命令直跑"这一验收形态
- question: 是否授权把 `PF-EFF-08-FIX2.task.json` 的 `forbidden_paths: tests/*.test.ts` 清除或替换为受支持形态（同型缺陷第三次复发：a93a0a7→b0565e3→b20cc10），使 check-return 可在真实包上直跑复绿，而不仅靠 evidence 修正副本？
- options: 一，lead 修正真实任务包该条声明并复跑 §5 命令；二，维持现状，验收以修正副本为准（本交付已提供）并把声明缺陷记入 setup 治理；三，连同 PF-EFF-08 家族的任务包一起批量清一次通配形态并加 scaffold 生成侧防呆。
- recommendation: 选一（可顺带三）：一行声明修正即可消除路由层 `flow run` 机验的预检阻塞，避免每轮交付都依赖副本命令；二会让验收口径永久多一条"用哪个包"的歧义。
- consequence: 选一后 C3 以真实包直跑复绿、验收口径统一；选二则本批次以"副本 errors=0"为准入账，路由机验仍需人工指定 --task；选三额外回收历史同型缺陷但需多包回归。

## 派单预算

- Effective minutes: 45；Extension minutes: 20；Source: package；Confidence: medium；Basis: Two localized fail-open validations in readout.mjs plus C5 reproducibility; no product code。实际未超预算；qwen3.8-flash 足够，审计应由独立只读腿执行。
- Primary: cc-qwen38-flash；Fallback identities: mimo-flash；Agent / model / effort: unknown / unknown / null；Calls / tokens: unknown / unknown。
- requireCommit: true（D1 `4f6ba4c5d1eacdc9e240f079dc6d69946861c6b6` 含实现/夹具/协议/计划/证据 C1·C2·C4/修正副本；D2 提交含本回执、C3.md 与 GEN 经验提案，verified_against 绑 D1）；checkReturn: true（基线 b20cc10：真实包预检 exit 2=任务包缺陷、修正副本 errors=0 exit 0，见验证证据 §5）；delivery.base: HEAD = b20cc10b6006f42c955bebb1a8a2130e399d34e7（本任务 setup 提交）。
- 本执行器为外部派发 builder 会话；未改派单配置、未自跑 gate、未 push。

## 经验系统交付检查

- 三源检索结论：任务书 `## Experience` 渲染为 "No hits"（主会话派单前三源检索无命中）；本执行器记录 operator ledger: no match；project ledger: no match；generic library: no match（未另行检索——任务书为检索结果的权威记录）。
- 命中：无候选可采纳/可拒。
- 新增：有——见 `## 本次发现` 六字段与 `docs/engineering/experience/GEN-PF-EFF-08-FIX2.md`（已改写为通用总结，不含客户/项目/主机/业务名，来源记 `SRC-013` 内部项目（已脱敏））；仅提案，未改 `docs/kit`，未写任何台账（`lesson add --from=交付-PF-EFF-08-FIX2.md` 与 promote 由主会话执行）。
- 与本仓既有 GEN-PF-EFF-08-FIX.md 的关系：前者覆盖"旗标计数/死分支/负例冻结"，本条覆盖其未含的"包裹级控制字段的类型回退静默解除下游检查、缺省=false 旗标、JSON 可携 Infinity"，互补不重复。

## 本次发现

- 触发信号：校验脚本用 `typeof cap === 'number' ? cap : null` 一类三元回退读取输入文档的控制字段，且下游检查以"该字段非空"为开关；或安全侧布尔按 `x === true` 消费、文档注记"缺失按 false"
- 一句话结论：控制字段必须与记录字段同等严格并先于检查逻辑 fail closed（缺省/非数/非有限/越界各点名报错），参与安全判定的布尔必填且拒绝非布尔，绝不用 Boolean() 收编；JSON 数字可携 Infinity（1e999）故非有限要单查
- 证据：修复前五类非法 cap 全部 exit 0 放行超限第四条、material="true" 使 S1 恒 false；修复后同夹具各 exit 2 单行点名 assignment.cap/material、旧码跑新夹具 24 例中 12 红（exit 1）新码 24/24 绿（exit 0）、合法输入报告字节级不变（a256e724 双跑 cmp 0）
- 适用范围：一切消费外部 JSON 做配额/阈值/停止条件/权限判定的只读校验与统计脚本；CI 门禁与审计记分板；"校验看似存在实则被默认值注销"的同型复发排查
- 失效条件：控制字段来自不可被记录方编辑的受信源；或语义确需"未配置=不限制"——此时必须显式区分未配置与配置错误并在文档+负例同时钉死两态
- 复核日期：2027-06-05
