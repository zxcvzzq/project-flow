---
title: "PF-COST-ESTIMATE-01 · DeepSeek 离线合成成本估算夹具交付回执（R2 返修）"
doc_type: delivery
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: 2606c18dc6dcde8b1131a23fc1c22e4260a14748
---

# PF-COST-ESTIMATE-01 交付回执（R2 离线返修）

## 一句话结果

R1 候选已被独立终审（报告 SHA-256 `9c27c83571d9db3a18327e64e746cb5111c496d1b869dd6e63bb3b8d673ea802`）判为 `CHANGES_REQUESTED` 且未采纳/未合入/未推送；本轮 R2（attempt02，builder `agy Hydrogen-high`）在隔离工作副本 `/private/tmp/pf-cost-estimate.DP6phA/rework-r2/repo`（基线 `S=2606c18dc6dcde8b1131a23fc1c22e4260a14748`）按 P1-1、P1-2 及 P2 要求完成可逆返修并更新合同五件新增文件：回归先红 17 测试（14 pass / 3 fail，exit 1）后修复实现并两遍全绿复跑通过（均 17/17，exit 0），补充 `npm run typecheck` 与 `npm run docs:check` 均 exit 0；结果仅证明离线合成算术与拒绝语义，不代表正式验收、真实扣费、硬闸或发送授权，已保持未暂存/未提交状态交付复核（`READY_FOR_REVIEW`）。

## 变更文件

- `docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.mjs`
- `docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs`
- `docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt`
- `docs/engineering/evidence/PF-COST-ESTIMATE-01/manifest.json`
- `docs/engineering/tasks/交付-PF-COST-ESTIMATE-01.md`

## 逐条判据结论

- **C1**：已满足（合成范围）。冻结版本 `DS-TEXT-20261221`（官方文本快照 SHA-256 `c6d16c2e547d00dd07afa29ec566e606829c0b89e0667f587529324d36bb9b7b`），百分之一元整数分表价与 BigInt 乘加输出 `10^-8` 元（u）无符号十进制字符串；独立期望 `804000`、`402000`、`3180000`、`1590000` u、单 token 桶隔离及 `MAX_SAFE_INTEGER` 个 O 精确乘积均通过，筛选命令 `^C1 ` 3/3 通过（exit 0）。证据索引：`docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt`（`SECTION: C1`）。缺口：仅验证冻结快照算术，不验证真实生效期或账单结算。
- **C2**：已满足（合成范围）。纯整数民用历按 `UTC+08:00` 解析严格秒级 `Z`/`+08:00` 时间，仅收录 `2026-01-01` 元旦、`2026-12-18` 普通日与 `2026-12-19`/`20` 周末；覆盖四切点前后 1 秒、UTC 换日、跨日、跨午间、误差碰界 `upper` 上估（`CROSS_BAND`）与 `exact` 拒绝（`BAND_AMBIGUOUS_EXACT`）及非法时间/超日历/标记冲突拒绝，筛选命令 `^C2 ` 4/4 通过（exit 0）。证据索引：`docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt`（`SECTION: C2`）。缺口：不替代完整实时中国法定节假日或调休日历。
- **C3**：已满足（R2 关闭 P1-1 与 P2 合成语义）。R2 修复 `deepseek-cost-fixture.mjs` 中 `validateRecordUsage`：要求 `bucketSources.reasoning` 与 `bucketSources.total` 均为自有键且严格等于 `'reported'`，缺一键、继承替代或非 `'reported'` 值一律返回 `status=UNKNOWN`、`reason='USAGE_SOURCE_INVALID'`（或非普通对象/原型污染返回 `SHAPE_*`），不泄露 `amountU`/`attempts`/`singleU`/`totalU` 且保留 `syntheticOnly=true`/`sendAuthorized=false`；同步补齐所有正例/helper/`r1Reordered`/`allZero` 的 `reasoning:'reported', total:'reported'`，并新增缺 `reasoning`、缺 `total`、双缺、原型继承及非 `'reported'`（`unknown`/`notApplicable`/空串/`projected`/`null`）逐项负例断言。另按 P2 建议在 `isNonNegSafeInt` 增加 `!Object.is(v, -0)` 保守拒绝 `-0`（统一返回 `RANGE_INVALID_INTEGER`），新增 `estimate` 全部数值字段、全零 `-0` 及 `+0`/`-0` 同键重放负例（不再先估 `0` 再报 `CONFLICT_DUPLICATE_KEY`）。筛选命令 `^C3 ` 6/6 通过（exit 0）。证据索引：`docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt`（`SECTION: C3`）。
- **C4**：已满足（R2 含 P2 `-0` 校验扩展）。`reserve(group)` 与 `compare(budget, group)` 沿用严格 BigInt 预算与时间核验（固定向量 `6000400` 对 `L=6000401/6000400/6000399` 得 `BELOW`/`STOP/EQUAL`/`STOP/OVER`，`deadlineSec=12/11` 得 `STOP/EXPIRED`），R2 通过 `isNonNegSafeInt` 的 `!Object.is(v, -0)` 同步拒绝 `reserve`（`P`/`Q`/`contextCap`/`outputCap`/`maxRetries`/`attemptBounds`）与 `compare`（`L`/`C`/`R`/`T`/`S`/`nowSec`/`marginSec`/`deadlineSec`）的 `-0` 输入并返回 `UNKNOWN / RANGE_INVALID_INTEGER`；筛选命令 `^C4 ` 4/4 通过（exit 0）。证据索引：`docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt`（`SECTION: C4`）。
- **C5**：已满足（R2 关闭 P1-2 与交付自检）。R1 裁减原始输出的问题已作历史披露且不再把 R1 截断摘录冒充完整证据；R2 先只修改 `deepseek-cost-fixture.test.mjs`（保持 R1 `deepseek-cost-fixture.mjs` 未改），运行完整测试并直接通过 shell 重定向捕获 R2 回归首红完整 stdout 到 `rework-r2/logs/r2-first-red.raw.txt`（exit 1，17 测试 14 pass / 3 fail，5431 B），再修复实现并直接重定向捕获两遍完整后绿 stdout 到 `rework-r2/logs/r2-green-1.raw.txt`（exit 0，17/17，1819 B）与 `r2-green-2.raw.txt`（exit 0，17/17，1815 B），以及 `npm run typecheck`、`npm run docs:check` 完整输出，全部逐字节原样封存入 `checks.txt` 并经 SHA-256 校验一致。`manifest.json`（含 schemaVersion 1、五件路径与上游三件字节/SHA-256）已更新；最终 `check-return` 与工作树检查在本回执定稿后执行并通过外层最终答复交接。

## 验证证据

- **开工与隔离环境核验（2026-12-20T19:08Z–19:10Z UTC / 2026-12-21 CST）**：工作根 `/private/tmp/pf-cost-estimate.DP6phA/rework-r2/repo`，`HEAD=SETUP_OID=2606c18dc6dcde8b1131a23fc1c22e4260a14748`，tree `6e9197b029b718975240e24b7f6ef204ef9629e2`，Node `v24.14.1`，撤销标记 `REVOCATION-PF-COST-ESTIMATE-01-attempt02.md` 不存在，初始 `git status --porcelain=v1 -uall` 仅含 R1 五件 untracked。
- **R2 回归首红（Phase 1，未改 R1 实现）**：先更新 `deepseek-cost-fixture.test.mjs`（补齐正例 `reasoning`/`total` 来源并新增 P1-1 与 P2 `-0` 负例），运行 `node --test docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs > .../rework-r2/logs/r2-first-red.raw.txt 2> .../r2-first-red.stderr.txt`，结果 `exit 1`，stdout `5431` B（SHA-256 `cf9f109983051bc605102a8c99ba09120308b751c6810462957588d4396733c3`），stderr `0` B；`tests=17, pass=14, fail=3`（3 个新增回归用例全部按业务断言真实失败：P1-1 缺来源返回 `'ESTIMATED'` 而非 `'UNKNOWN'`，P2 `estimate` `-0` 返回 `'TOTAL_MISMATCH'` 而非 `'RANGE_INVALID_INTEGER'`，P2 `reserve` `-0` 返回 `'BOUND_NON_POSITIVE'` 而非 `'RANGE_INVALID_INTEGER'`）。已明确标注为对 R1 实现的回归首红，非从零实现首红；完整原字节已嵌入 `checks.txt`。
- **R2 修复后两遍完整后绿（Phase 2）**：修复 `deepseek-cost-fixture.mjs` 后运行同命令 `node --test docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs` 两遍：
  - Run 1（`r2-green-1.raw.txt`）：`exit 0`，stdout `1819` B（SHA-256 `fe9169f23990beb26d9136aabd8b5060a18181521f396a6e2e580a3c9fad4237`），stderr `0` B，`tests=17, pass=17, fail=0, skipped=0, todo=0`。
  - Run 2（`r2-green-2.raw.txt`）：`exit 0`，stdout `1815` B（SHA-256 `43f6bae98ee796cdf10e008da057a74cd4d381fa2ba08d6565f168c9b3e161c6`），stderr `0` B，`tests=17, pass=17, fail=0, skipped=0, todo=0`。
- **C1–C4 命名筛选与本地类型/文档检查（均 exit 0，stderr 0 B）**：
  - `node --test --test-name-pattern='^C1 ' docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs` -> `exit 0`（`3/3 pass`，`411` B，SHA-256 `a10ef9f10dfb9003c3460861ff52c5fa2f604308efcfc99353e519b79c9a71ad`）
  - `node --test --test-name-pattern='^C2 ' docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs` -> `exit 0`（`4/4 pass`，`515` B，SHA-256 `d30653bbebda3e3e2808cebe3630526741925c07f63884dfc2e0ccfeded53a42`）
  - `node --test --test-name-pattern='^C3 ' docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs` -> `exit 0`（`6/6 pass`，`688` B，SHA-256 `3d5e065614d7a2fc6b1e3132547b3f04ca60243cd4dcb32ee397c4ae8f7f6a03`）
  - `node --test --test-name-pattern='^C4 ' docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs` -> `exit 0`（`4/4 pass`，`539` B，SHA-256 `39db551a4985653b61b84496456be7a43753946a2e1a3fe314db2fcc1609a9e9`）
  - `npm run typecheck` -> `exit 0`（`48` B，SHA-256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`，无 TS 诊断）
  - `npm run docs:check` -> `exit 0`（`121` B，SHA-256 `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880`，`文档校验通过（启动包 v4.6，工具 0.1.0）`）
- **上游文件与清单字节 / SHA-256（按最终磁盘重算）**：
  - `docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.mjs`：`31561` B，SHA-256 `11c75e6f402d88739b5930584b094248197d543b8df87a93574de84eaffe821d`
  - `docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs`：`42162` B，SHA-256 `314526042245d524975723568bc6318fff469b4db983812de5f1b4be0e82f844`
  - `docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt`：`30943` B，SHA-256 `1edca4b352eca02ff6c595f9aa951fa498707da2756445162a36dc41821b5d6d`
  - `docs/engineering/evidence/PF-COST-ESTIMATE-01/manifest.json`：`7621` B，SHA-256 `57abaa79a085a8aa0d608cf70bca3f1af385fa6ac11b3b6e0783a42b60c0eaf0`
- **原始空白卫生与基线 `check-return` 预期披露**：
  - 原始输出未修剪：`checks.txt` 逐字节嵌入的 `r2-first-red.raw.txt` 中包含 Node.js `AssertionError` diff 块自有的 2 行两尾随空格空行（`+  `，位于 `checks.txt` 第 279、282 行；`git diff --no-index --check /dev/null checks.txt` 报告该 2 处且 exit 3），`deepseek-cost-fixture.mjs` 与 `deepseek-cost-fixture.test.mjs` 均无空白错误；当前工作树 `git diff --check` exit 0（五件为 untracked）。
  - 本回执定稿前 `git diff --name-status 2606c18dc6dcde8b1131a23fc1c22e4260a14748 --` 为空；定稿后将执行五件最终字节/SHA 核对、`git status --porcelain=v1 -uall` 及 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-COST-ESTIMATE-01.task.json --receipt=docs/engineering/tasks/交付-PF-COST-ESTIMATE-01.md --base=2606c18dc6dcde8b1131a23fc1c22e4260a14748 --json` 并于最终交接答复实报结果而不回写本回执。因 `check-return` 的 `readActualChangedPaths` 会剔除回执自身，预期仅产生 1 条已知 `CR-12` warning（回执自列提醒），`errors: 0`。

## 未验证

- 真实 DeepSeek API 计费、实际扣费/实付金额、生效期、折扣、税费、结算粒度与模型别名资格未验证。
- 供应商跨界归属、真实 served model 身份、真实请求拒单与硬闸/Meter/A2/B2/A3 产品主链集成未验证。
- 完整实时中国法定节假日与调休工作日历未验证（仅验证四日合成冻结日历）。
- 全量仓库回归（`npm run check` 与 `tests/*.test.ts`）按隔离返修边界未执行；`npm run typecheck` 不覆盖 `docs/` 下 `.mjs`。
- R2 候选的独立只读终审（由 lead 另冻 D2/F2 后交独立审计从只读副本复算与核验）尚未执行。

## 自决记录

- 决定（P1-1）：在 `validateRecordUsage` 将 `bucketSources.reasoning` 与 `bucketSources.total` 的缺失、继承及非 `'reported'` 值统一归入稳定原因 `USAGE_SOURCE_INVALID`（`hasOwn` 缺键与严格 `!== 'reported'` 均拒绝），同时保留 `H`/`M`/`O` 缺键 `USAGE_SOURCE_MISSING` 与 `Wc` `WRITE_SOURCE_UNKNOWN` 不弱化；理由是严格满足任务书逐桶来源显式 `reported` 要求与 R2 修复说明；影响是所有正例（含 `makeRecord`、`r1Reordered`、`allZero`）必须显式声明全部 6 个桶来源。
- 决定（P2）：在 `isNonNegSafeInt` 增加 `!Object.is(v, -0)` 保守拒绝所有数字入口的 `-0` 并复用 `RANGE_INVALID_INTEGER`；理由是消除 `-0` 被当成非负整数估 `0` 后再与同键 `+0` 重放冲突的歧义；影响是 `estimate`/`reserve`/`compare` 任一数值入参为 `-0` 时在数值校验阶段即统一返回 `UNKNOWN / RANGE_INVALID_INTEGER`。
- 决定（P1-2 & P2）：在 `checks.txt` 直接用脚本原字节嵌入 `rework-r2/logs/r2-*.raw.txt` 的完整 stdout 并以 SHA-256 校验，不对 Node `AssertionError` diff 块内的 2 处尾随空格做人工修剪，同时在 `checks.txt` 与本回执如实报告 `git diff --no-index --check` 的 2 处行号；理由是优先保持工具原始输出真实完整可复核；影响是未来 lead 冻结 `S..D2` 时 `git diff --check` 仍可能报此 2 处原始 diff 尾随空白（残留 P2）。

## 需要人工复核

- 请 lead 复核最终 `check-return` 的唯一预期 `CR-12` 回执自列 warning（及其他 0 errors / 0 warnings），并决定是否按已知规则例外接受。
- 请 lead 与独立只读审计核对 R2 对 P1-1（`reasoning`/`total` 来源缺失与非 `reported` 拒绝）、P1-2（完整未删减 `r2-first-red.raw.txt` 与 `r2-green-1/2.raw.txt` 逐字节封存及 SHA-256）及 P2（`-0` 拒绝与 `checks.txt` 第 279/282 行原始 Node diff 尾随空格如实披露）的闭环结果。
- 请 lead 在独立确认后另冻 R2 候选提交 D2/F2 并交独立终审，勿将本次 builder 自检视为正式验收或发送授权。

## 需要决定

无

## 经验系统交付检查

- 已检索与采纳：`OP-006`（来源：任务包 `experience.candidates`，lead 于 2026-12-21 02:13 CST 在主仓 `lesson suggest --include-kit --tag=证据` 命中 operator 账本）。采纳结果：已按 `OP-006` 将 `doc_impact.update` 两项（`checks.txt`、`manifest.json`）逐项核对为 `S` 后实际新增文件，并同其余三件一起逐行反引号列于 `## 变更文件` 与 `manifest.json`，未混入 setup 基线文件。
- 未采用项：无（`experience.rejected` 为空）。
- 新增经验：无新增（未新建 `GEN-*` 文件，未修改 `docs/kit` 或账本）。

## 本次发现

无新增
