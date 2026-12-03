---
title: 交付-PF-OBS-01B1-M
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, qwen3.8-flash)
last_verified: 2026-12-04
verified_against: 18e60b5
---

# 交付-PF-OBS-01B1-M · 模型分角色投影

## 一句话结果

新增纯模块 `src/core/scorecard-model.ts`：从冻结事实集（`tests/fixtures/scorecard/events.json`）按 `role|agent|requestedModel|effort` 投影 `modelCards`，对 FIX 后 `expected.projects[0].modelCards` 做到 deep-equal 且 `JSON.stringify` 逐字节一致（含键序、diagnostics、snapshotId=`e07ac72b6dfc16cd`）；提供 `buildModelCards` / `buildModelCardsFromEvents` 双入口并断言同输入一致，`dedupeAdjudications` 导出供 01B1-L 复用，未知类不变式（`unknownSampleRefs.length===nUnknown`、未知类禁入 `excludedByReason`）写成模块内置断言；定向 20/20、`npm run check` 711/711、`docs:check` 0、check-return exit 0，未写 leadBatches/聚合外壳/路由分数/真实台账，未 push、未跑 gate。**注意：派单描述的「D1 已存在（18a115e）、本批仅封 D2」与本树不符——该提交在本 worktree 不可达且无任何本包文件，本批按树内冻结契约重做 D1+D2**（详见自决记录与 M1/M4）。

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | events.json@fa9b9bb、expected.json@d5227c38（FIX 后）、D1@18e60b5 | 模块输出与 expected 的 modelCards 全字段一致，覆盖四角色；MC-B1 交付率 9/10 逐项到分母 | deep-equal + 键序逐字节一致；4 角色 7 卡 58 指标；MC-B1 9/10=0.9、分母 10 项任务逐一归类 | `node --test tests/scorecard-model.test.ts` / exit 0 | `docs/engineering/evidence/PF-OBS-01B1-M/M1.md` |
| M2 | 同上 | 按四分量分卡；跨树同一 attempt 去重；身份相同别名不增样本；双入口一致 | 7 卡键与金本一致；blob-77aa 两行 kept=ADJ-B07-1@wt-w1、DUP 进 excluded+诊断；alias 改名输出不变；双入口逐字节相等 | 同上 / exit 0 | `.../M2.md` |
| M3 | 同上 | 覆盖交付/一次通过/返工/发现级别/超时配额/成本 token/越界；逐指标 N、unknownSampleRefs 与排除原因 | 每卡 8 指标（auditor/reviewer +missed_findings）、15 固定字段；全量扫描满足 §十二-1 不变式；越界走 out_of_window/unattributed_identity/reassigned_quota | 同上 / exit 0 | `.../M3.md` |
| M4 | 同上 | 固定 asOf 窗口、卡键排序、部分计价、小样本不排名；独立删除证据后显示未知及原因 | `[from,to)` 边界正确（T-B14 入、r-b16/r-b00 出窗入诊断）；卡键字典序 auto 先 synth-a；USD partial 1.2 未知不并入；仅 MC-B1 rankingEligible；4 组删除反例断言通过 | 同上 / exit 0 | `.../M4.md` |
| M5 | 本树 D1@18e60b5、D2（本提交） | 定向与全量绿；docs:check 绿；留完整 setup SHA、原始命令/退出码、红绿日志、契约 blob、白名单差异 | setup `94e9c19e9b42cab840d2bb51e9157f746f2ffdc1`；红→绿日志入库 `logs/`；契约 blob 已记；差异全在 allowed | `npm run check`/exit 0；`node scripts/check-docs.mjs`/exit 0；`flow check-return --base=94e9c19…`/exit 0 | `.../M5.md` |

## 验证证据

（完整原始日志在 `docs/engineering/evidence/PF-OBS-01B1-M/logs/`）

先红（本树无模块时定向跑，exit 1）：

```text
$ node --test tests/scorecard-model.test.ts        # exit 1
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../src/core/scorecard-model.ts' ...（logs/targeted-red.log）
```

后绿（实现 D1 后，exit 0）：

```text
$ node --test tests/scorecard-model.test.ts        # exit 0
ℹ tests 20  ℹ pass 20  ℹ fail 0（logs/targeted-green.log）
```

其余质量门：

```text
$ npm run check        # exit 0（typecheck 0 + node --test tests/*.test.ts：711/711 pass，logs/npm-check.log）
$ node scripts/check-docs.mjs   # exit 0「文档校验通过（启动包 v4.6，工具 0.1.0）」（logs/docs-check.log）
$ node docs/engineering/evidence/PF-OBS-02S/recompute.mjs | cmp - tests/fixtures/scorecard/expected.json   # exit 0，金本可执行形式逐字节成立（双跑 sha 839b295b… 一致）
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01B1-M.task.json --receipt=docs/engineering/tasks/交付-PF-OBS-01B1-M.md --base=94e9c19e9b42cab840d2bb51e9157f746f2ffdc1
先红：回执未写时 exit 2「check-return: receipt not found.」（logs/checkreturn-red.log，无栈）
后绿：回执/D2 落盘后 exit 0，errors=0，warnings 见 logs/checkreturn-green.log 单列（logs/checkreturn-green.log）
$ git diff --name-only 94e9c19..HEAD 及 D2 文件清单 ⊆ allowed_paths（M5 §4 白名单差异表）
```

## 变更文件

- `src/core/scorecard-model.ts`
- `tests/scorecard-model.test.ts`
- `docs/engineering/evidence/PF-OBS-01B1-M/M1.md`
- `docs/engineering/evidence/PF-OBS-01B1-M/M2.md`
- `docs/engineering/evidence/PF-OBS-01B1-M/M3.md`
- `docs/engineering/evidence/PF-OBS-01B1-M/M4.md`
- `docs/engineering/evidence/PF-OBS-01B1-M/M5.md`
- `docs/engineering/evidence/PF-OBS-01B1-M/logs/targeted-red.log`
- `docs/engineering/evidence/PF-OBS-01B1-M/logs/targeted-green.log`
- `docs/engineering/evidence/PF-OBS-01B1-M/logs/npm-check.log`
- `docs/engineering/evidence/PF-OBS-01B1-M/logs/docs-check.log`
- `docs/engineering/evidence/PF-OBS-01B1-M/logs/checkreturn-red.log`
- `docs/engineering/evidence/PF-OBS-01B1-M/logs/checkreturn-green.log`
- `docs/engineering/experience/GEN-PF-OBS-01B1-M.md`
- `docs/engineering/tasks/交付-PF-OBS-01B1-M.md`

## 派单预算

- 计划 30 + 延期 15 分钟（source=package，primary cc-qwen38-flash，requireCommit=true、checkReturn=true、base 解析为启动 setup `94e9c19e9b42cab840d2bb51e9157f746f2ffdc1`）。实际因本树缺失派单所述 D1，本批重做实现+测试+证据+回执（D1+D2 两提交），范围仍在 allowed_paths 内、未扩大；无 `flow run` 台账行（本包为外部执行器子会话，红线禁止写真实台账）。

## 需要决定

- needs: lead
- blocking: false
- question: 派单叙事引用的前次 attempt 产物（提交 18a115e6d5662216e5888e2cd2167331b918f3b0、attempt=2 台账行、red/green 日志）在本 worktree 与 `docs/engineering/evidence/agent-runs.jsonl` 均不可达/不存在，本批已按树内金本从零重实现；台账与批次记录应写 attempt=1（本批重做）还是保留原 attempt=2 叙事另注缺失原因？
- options: A 台账按本批实际（外部执行器不写 run 台账，批次记录注明「前 attempt 产物不可达，本批重做」）；B 找回前次会话产物封存后再决定接收基线
- recommendation: A——本批 D1/D2 自洽且全绿，前次叙事差异已在 M1/M4 与本回执逐条披露
- consequence: 选 A 后 lead 以 `18e60b5`+D2 为接收基线走独立审计；选 B 需先补发前次 D1 引用，否则无法核对「实际模型/会话必须与所有施工 attempt 不同」的审计红线

## 未验证

- **CLI/MCP 入口接线**：`src/cli.ts`、`plugin/mcp-server.mjs` 不在本包白名单，模块尚未被任何真实入口消费；「供 CLI/MCP 汇合包复用」目前只有纯模块 API + 单测证据（属 01B1 汇合批范围）。
- **真实台账消费**：红线禁止读 `docs/engineering/evidence/agent-runs.jsonl`/`quota.jsonl`；`runsFromLedgerText` 对真实文件的行为仅以合成 ledger 文本单测覆盖，未在真实数据上实测。
- **review/auto 投影一致性**：派单提及的 `src/core/review.ts`/`cmdAutoStatus` 对照在本树未接线（越界不可改），未验证；F2「02C/01B2 消费同一投影」需汇合批落地后才能声明。
- **卡级 token 列**：本树 FIX 后 expected 的 modelCards 无 token 字段（全文件无 `tokens` 键），模块与金本一致亦不输出；契约 §七的 tokensIn/Out/Total 是否由汇合批新增，未决（见需要人工复核）。
- **check-return 的 D2 复验**：本回执内 green 日志产生于 D2 提交前的工作树（untracked 按 CR-12 声明口径通过）；lead 仍须在 D2 落定后以同命令复验一次（F1 由 lead 执行）。
- **平台**：仅 macOS arm64 + Node v24.14.1 实测；模块只用 node:crypto + 字符串比较，理论无关，未跨平台跑。
- **gate/审计**：未跑（主会话职责）；本回执不含任何 gate 结论或审计分数。

## 自决记录

- 发现派单所述 D1（18a115e）在本树 `git cat-file -t` 不可达、`src/core/scorecard-model.ts`/测试/回执/证据全部缺失、agent-runs.jsonl 无本包 attempt 记录后，决定按任务包判据在本树重做 D1（实现+测试）与 D2（证据+回执）并分两提交（D1=18e60b5，1627 行新增），不照抄派单叙事中的历史日志（照抄即伪造证据）。
- 以本树 `recompute.mjs`↔`expected.json` 为唯一金本：先证明二者逐字节一致（cmp exit 0、双跑同 sha）再逐字段移植卡投影，派单文案的指标命名（`delivery_ok/cost_tokens/out_of_scope` 等）、`MC-B1 nUnknown=1`、「删 r-b11a2→9/9=1」与本树 expected 不符处一律按 expected 执行，差异写入 M1/M4。
- 双入口定为 `buildModelCards(facts, config, opts)`（核心）与 `buildModelCardsFromEvents(events, opts)`（events.json 适配层），同输入逐字节一致并单测锁死；而非把投影逻辑内联进 review/聚合外壳（F2 口径）。
- 相对 recompute 的增量仅两处且不影响金本（fixture 中零出现）：①对无法归属到声明身份的入窗 run 增加派生诊断 `unattributed_identity`（recompute 为静默丢弃）；②输入校验（字段名级错误信息、无栈输出）。均经全量金本对照断言。
- 删除证据反例改按本树语义设计（T-B11 双 attempt、blob-77aa 双行、OBS-TO1 三组），其中「删 OBS-TO1 后 timeout_rate=0」演示「完整枚举后计数类可写 0」与「未知不当 0」的边界。
- evidence 注册表（9 类）与信封字段（projects/nextCursor）不复制进本模块，留给汇合批（任务包 non-goal）；模块输出 `window/asOf/metricPolicyVersion/snapshotId/modelCards/diagnostics` 即可被外壳直接嵌入。

## 需要人工复核

- 台账与批次记录的写法（见「需要决定」）：前次 attempt 不可达的定性与本批 attempt 编号。
- 卡级 token 列是否属汇合批新增可选字段（契约 §一允许新增），本批未加；若汇合批判据要求卡级 tokens，需先改契约再实现。
- 本模块 `state` 值域含 `conflict` 但 v1 投影不产生（与金本一致）；「冲突且无取代记录→conflict」路径待真实数据接入后验证。
- 派单要求复验的「94e9c19 check-return 0 errors、warnings 单列」属 lead D2 动作，本批已留完整命令与基线 SHA 于 M5。

## 经验系统交付检查

- 采用：L-001（对两条入口使用同一输入检验判定一致）——据此实现双入口 `buildModelCards`/`buildModelCardsFromEvents` 并断言 deepEqual+逐字节相等（M2 §4，测试绿）；操作者台账：未查（本批候选由任务包注入）；项目台账：命中 L-001；generic 库：无命中。
- 未采用：OP-003——本单无 Git hook 安装（沿用任务包排除理由，红线亦禁止改操作者配置）。
- 新增：1 条通用提案，已脱敏写入 `docs/engineering/experience/GEN-PF-OBS-01B1-M.md`（未改 `docs/kit`，是否 promote 由 lead 裁决）。

## 本次发现

- 触发信号：派单声称「上一提交已存在、本批仅封 D2」，但目标树 `git cat-file -t <所述SHA>` 不可达、实现与测试文件均不存在、调度台账无该 attempt 记录。
- 一句话结论：续派文案与执行树不符时必须以树内可执行金本（冻结夹具+复算器逐字节一致）重锚定契约并重建缺失产物，把每处叙事偏差写进回执，禁止照抄未亲眼产生的历史日志。
- 证据：本批 `M1.md §1`（recompute 双跑与 expected cmp 逐字节一致）与 `logs/targeted-red.log`→`logs/targeted-green.log`（本树真实红→绿，exit 1→0）。
- 适用范围：多工作树并行施工中的补包/续派/回滚重做；审计核对「谁执行、何时执行」的任何声明。
- 失效条件：派单来源实时读取执行树状态、引用对象全部可达且与夹具一致时。
- 复核日期：2027-03-04。

## 建议

- lead 以本树 `18e60b5`+D2 为施工基线派 auditor-strong 独审：要求独立重放 M5 的全部命令（含 recompute cmp、金本 deep-equal 的键序断言、删除证据反例），并核对「需要决定」的前次 attempt 定性。
- 01B1 汇合批接线 CLI/MCP 时直接消费本模块与 `dedupeAdjudications`，勿复制卡投影；A3-FIX 合入后再做 review 入口对照（本批红线）。
- 批次验收按「一批一记录」：本包 D1/D2 + 前序 02S/02S-FIX 可并入观测台批次记录，gate 由主会话决定。
