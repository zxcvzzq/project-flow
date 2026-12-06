---
title: 交付记录 · PF-GATE-01B-FIX-AUD 独立复审正式 gate 报告路径预检与归档哈希链勘误
doc_type: delivery_receipt
status: AUDITED
owner: independent-auditor (DSH session session-fa2edeef-141e-4926-b3a1-83eb290ac36b)
last_verified: 2026-12-06
verified_against: 6d7cc6d448ce73882f8959c9187216d5dc38332d
---

# 交付记录 · PF-GATE-01B-FIX-AUD

## Review conclusion

ACCEPTED — F-01 在 D 上复现两项内层 exit 2 后的环境哨兵与两步轨迹，在 D_FIX 上两项类型诊断均由 `prepareFormalRun` 在 `buildGateEnvironment` 前抛出、前后快照一致且合法路径照常签发；F-02 的 DESIGN 单行勘误与两行索引独立重算、原审计记录交叉一致；Q1 在干净 D_FIX 检出上全部通过；P1 的对象、席别、C4 与基线已分列。C4 独立保管人见证仍是 lead/ops 未闭合事项。

## 一句话结果

同一独立驱动在 D 上复现 `--report` 指向已存在目录/普通文件父路径时 exit 2 但环境检查和两个步骤已执行；在 D_FIX 上两例由 `prepareFormalRun` 抛出、零副作用，配对合法路径 exit 0 并签发。DESIGN §6.7.1 已按 §5.9.1 和两行索引改正；干净 D_FIX 检出上 2/2、25/25、35/35、1154/1154、build、docs:check、两条 diff --check 和 7/7 旧入口对照全部通过。结论 ACCEPTED；C4 双端见证与 FIX 最终 check-return 归 lead/ops。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| F-01 | **Met** | `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/preflight.md`；`raw/f01-d.json`、`raw/f01-dfix.json`、`raw/direct-d.json`、`raw/direct-dfix.json`。D 两例 exit 2 但哨兵 `1→2→3`、轨迹 `13→26→39`；D_FIX 两例由 `prepareFormalRun`（`src/commands/gate.ts:1063/1071`）在 `buildGateEnvironment`（`:1418`）前抛出，整快照前后相等，`LEGAL1/LEGAL2` exit 0 且索引 `1→2` 行。 |
| F-02 | **Met** | `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/chain.md`；`raw/chain-dfix.json`、`raw/chain-d.json`、`raw/legacy-records.json`。D blobs `784dba8`→D_FIX `76386ab`，只改 §6.7.1:1083 一句；两行 index 按固定字段序重算 entryHash 均匹配，row2.prevHash=row1.entryHash=`f8435310…`，row1.prevHash=null；V 的 `C3-CHAIN-TWO-RUNS` 重算 `2c7ee3ca…` 且 note `entryHash1=6bda133f…`=row2.prevHash。 |
| Q1 | **Met** | `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/quality.md`；`raw/q1/*`。干净 `6d7cc6d` 克隆上：具名 2/2、专项 25/25、定向 35/35（首败为夹具 TMPDIR 未建，原件保留后复跑）、typecheck/build/docs:check/diff 全 0、`npm test` 1154/1154、`npm run check` 1154/1154、legacy 7/7。`A_FIX..D_FIX` 27 路径全在 allowed、0 forbidden；`D_FIX..R_FIX` 仅回执。 |
| P1 | **Met** | `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/provenance.md`。D=`4ddff18`、A_FIX=`6c863dd`、D_FIX=`6d7cc6d`、R_FIX=`277fc61`、V=`3cd20f2`、本审计 U=`343d7ce`；builder 真实执行席为 ledger `f36189e2…`（profile `builder-dsh`，model `dsh-deepseek`，delivered=true），原审计 `0ee1f8eb…` 为 `delivered=false/missing_commit`，本审计无 ledger 行；三个 checkId 逐项意见与 C4 未闭合记录见该文件。 |

## 变更文件

- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/chain.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/fixtures/chain.mjs`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/fixtures/direct.mjs`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/fixtures/f01.mjs`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/fixtures/legacy.mjs`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/preflight.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/provenance.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/quality.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/chain-d.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/chain-dfix.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/direct-d.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/direct-dfix.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/f01-d.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/f01-dfix.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/legacy-records.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/build.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/build.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/diff-cached-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/diff-cached-check.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/diff-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/diff-check.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/diff-range-AFIX-DFIX.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/diff-range-AFIX-DFIX.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/docs-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/docs-check.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/formal-suite.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/formal-suite.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/legacy-comparator.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/legacy-comparator.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/named-tests.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/named-tests.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/npm-run-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/npm-run-check.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/npm-test.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/npm-test.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/path-scope.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/red-D-with-fix-tests.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/red-D-with-fix-tests.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/summary.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/targeted-suite.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/targeted-suite.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/targeted-suite.rerun.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/targeted-suite.rerun.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/typecheck.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/typecheck.log`
- `docs/engineering/experience/GEN-PF-GATE-01B-FIX-AUD.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/q1/self-check-return.json`
- `docs/engineering/tasks/交付-PF-GATE-01B-FIX-AUD.md`

## 验证证据

### 先红—后绿（同一具名选择器，真实内层 CLI）

```text
先红: D 源码 + D_FIX 的 tests/gate-formal.test.ts
$ node --test --test-reporter=tap --test-name-pattern='^FORMAL FIX C1-REPORT-(IS-DIR|PARENT-FILE)$' tests/gate-formal.test.ts
exit 1
# tests 2  # pass 0  # fail 2
两个内层 CLI 均 exit 2，但环境哨兵与 trace.txt 已存在
original: raw/q1/red-D-with-fix-tests.log / .exit

后绿: D_FIX 源码 + 同一测试文件
$ same command
exit 0
2 tests, 2 pass, 0 fail
original: raw/q1/named-tests.log / .exit
```

### F-01（独立驱动，非 builder 测试）

| 版本 | `NEG-IS-DIR` | `NEG-PARENT-FILE` | 哨兵/轨迹 | 旧产物 |
|---|---|---|---|---|
| D `4ddff18` | exit 2 `Report path is a directory, not a file.` | exit 2 `Failed to create the report directory.` | 哨兵 `1→2`、`2→3`；轨迹 `13→26`、`26→39` | 旧报告/日志/归档/索引/凭据逐字节不变 |
| D_FIX `6d7cc6d` | exit 2 `--report path is not a regular file: <repo>/docs` | exit 2 `--report parent path is not a directory: <repo>/fixture.txt` | 整快照 `unchanged=true`（哨兵 `1→1`、轨迹 `13→13`） | 同上，全部不变 |

直接调用栈（`runGateFormal` 直调，夹具洁净）：

```text
D:     writeReportText (src/commands/gate.ts:476:13) <- runGateFormal :1417
D_FIX: prepareFormalRun (src/commands/gate.ts:1063:11) <- runGateFormal :1415
       然后 buildGateEnvironment 在 :1418（未被到达）
```

合法对照：D_FIX `LEGAL1/LEGAL2` 均 exit 0，环境检查与两步实际执行，报告/运行日志/索引 `1→2`/凭据 `1→2` 实际产生。

### F-02（两行真实索引 + DESIGN）

```text
row1 {"schemaVersion":1,"runId":"11110001",...,"prevHash":null,"entryHash":"f8435310…"}
row2 {"schemaVersion":1,"runId":"22220002",...,"prevHash":"f8435310…","entryHash":"78dde17a…"}
recompute row1 = f8435310…  match
recompute row2 = 78dde17a…  match
V 原件重算 row2 = 2c7ee3ca…  match；note entryHash1=6bda133f…=row2.prevHash
```

D DESIGN blob `784dba86…` → D_FIX `76386ab3…`，`git diff` 仅 §6.7.1:1083 一句；§5.9.1:429 前后未变。

### Q1（干净 D_FIX 检出）

| 命令 | Exit | 分母 |
|---|---:|---|
| 具名选择器 | 0 | 2/2 |
| `tests/gate-formal.test.ts` | 0 | 25/25 |
| 四个定向测试文件（首败：TMPDIR 未建；复跑） | 1 → 0 | 34（4/30）→ 35/35 |
| `npm run typecheck` / `build` / `docs:check` | 0/0/0 | — |
| `npm test` / `npm run check` | 0/0 | 1154/1154、1154/1154 |
| 两条 `git diff --check` + `A_FIX..D_FIX` diff-check | 0/0/0 | — |
| V 的 legacy 七组（A=D，D=D_FIX，夹具在检出外） | 0 | 7/7，`formal:null` detected |

### 自检 check-return（本审计回执）

```text
$ node src/cli.ts check-return --task docs/engineering/tasks/PF-GATE-01B-FIX-AUD.task.json \
    --receipt docs/engineering/tasks/交付-PF-GATE-01B-FIX-AUD.md --base=343d7ce0872a5875a33d41e0dd507c7cbb2d4560 --json
exit 0
summary: errors=0, warnings=1（CR-12：回执在 ## 变更文件 中声明了自己，而工具从实际 diff 中排除回执自身；非阻断）
original: raw/q1/self-check-return.json
```

## 本次发现

- 触发信号: 复审“输入路径类型错误必须在执行前拒绝”的修复时，负例夹具同时携带历史归档，而预检先检查工作树干净度。
- 一句话结论: 先在夹具中完成一次合法签发并把报告/运行日志提交成干净工作树，再跑类型错误负例；否则脏工作树检查会先拒绝，负例看似 exit 2 却没有命中目标类型检查。
- 证据: 产物未提交时两个负例均以 `worktree is dirty` 退出；提交后 D_FIX 才由 `prepareFormalRun` 抛出报告路径诊断，D 则在诊断前执行了环境检查与两个步骤，历史产物逐字节不变。
- 适用范围: 带“输入错误零副作用”承诺的签发/归档 CLI；负例需携带历史归档、且预检包含工作树干净度检查的回归与独立复审。
- 失效条件: 预检不检查工作树干净度，或历史产物位于脏工作树检查的排除路径内，此时无需提交夹具产物。
- 复核日期: 2027-03-06

## Findings

无 P0 / P1 / P2 缺陷。未发现需要退回的实现或证据问题；以下三项属未验证或人工裁决，不构成本批缺陷：

1. C4 独立保管人双端见证仍缺（lead/ops）。
2. 真实正式保管/发布环境、跨平台未演练。
3. 本审计无 dispatch ledger 行，且 root name 与模型族与既有席位相同，L3 独立性由 lead/人工裁决。

## 派单预算

- 执行器：DSH headless session `session-fa2edeef-141e-4926-b3a1-83eb290ac36b`（root name `lead`，model `deepseek-flash`，workspace-write，只读产品文件）
- 预算：120 分钟；可延长 60 分钟；实际约 30 分钟（不含派单前阅读），未换席、未延期
- 调用/令牌：未统计（unknown）
- 备注：主要工时用于两版各建一次带历史产物的合成夹具、直接调用栈取证、两行索引重算与两条全量测试入口。

## 未验证

1. **C4 独立保管人腿**：未由本审计重新探测真实仓外 approvals/archive 目录，也未制造独立见证（红线禁止接触真实保管目录）。责任：lead/独立 ops；见 `provenance.md` §4。
2. **真实正式环境**：真实 custodian 权限、真实归档重放、远端保护/发布授权、Windows/Linux 路径与符号链接行为均未验证。责任：lead/ops 在正式发布前执行。
3. **相邻报告路径类**：除任务指定的 `C1-REPORT-IS-DIR`、`C1-REPORT-PARENT-FILE` 外，悬空符号链接、FIFO/设备文件、预检与写入之间的竞态未演练；本审计不声称这些类别已被覆盖。
4. **本审计提交 V 未创建**、最终 `check-return --base=343d7ce` 的提交后结果未验证。责任：lead 提交本回执与证据后执行；本审计只读，未 commit。
5. **FIX 最终 check-return 仍 exit 1**：`R_FIX` 上复现 CR-15 ×3 + CR-17 ×2（三行仍 `pending_review`、provenance manifest 缺失）。责任：lead 写入独立复审结果/`reviewRef` 并建 manifest 后重跑；本审计不编辑 FIX 回执。
6. **独立性人工裁决**：本审计与原审计、builder 为不同 DSH session，但 root name 均为 `lead`、模型族相同、非盲，且本任务无 `agent-runs.jsonl` 行。是否满足 L3 独立性由 lead/人工决定（`provenance.md` §2、§6）。

## 自决记录

- 决定：自写独立驱动并复用 V 的 legacy 比较器（仅替换四个路径常量），不使用 builder 的 `observations.json` 作为通过依据。理由：任务要求独立重建 F-01 且保留真实执行原件；影响：`preflight.md`/`quality.md` 的每条通过均可由 `raw/` 重放。
- 决定：负例夹具先做一次合法签发并提交产物，再跑两个类型错误负例。理由：若把报告/运行日志留在未提交工作树，`worktree is dirty` 会先于报告类型检查拒绝，负例无法命中被测检查点；影响：两个负例在 D_FIX 上由 `prepareFormalRun` 抛出，D 上则实际执行环境检查和两步，历史报告/日志/归档/索引/凭据的“不变”也被真实见证。
- 决定：定向套件首败（`TMPDIR` 目录未建）保留原件并原样复跑。理由：不得隐藏首次失败；影响：`raw/q1/targeted-suite.log` 与 `raw/q1/targeted-suite.rerun.log` 并存，分母分别为 34（4/30）与 35/35。
- 决定：`## 变更文件` 同时列出证据文件与回执本身。理由：本任务判据把证据路径固定到 `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/*`，且 `check-return --base` 的 CR-12 会把未提交证据计为实际变更；只列回执会使交付与判据证据脱节。影响：比“只列回执”的通用提示多列证据；若 lead 要求纯回执口径，应把证据与回执分两次提交并在批次记录中说明。
- 决定：不运行 `gate`、不 push、不 commit、不改任何产品代码/测试/任务包/旧证据。理由：任务 read_only 与红线；影响：本审计的 V 由其后的 lead 提交生成。

## 需要人工复核

- C4 独立保管人双端见证，以及真实保管目录/发布授权/跨平台是否作为本批收口条件（lead/ops）。
- 本审计的独立性：root name `lead`、模型族与既有席位相同、无 ledger 行；是否接受或改派真正独立席位。
- FIX 最终 `check-return --base=A_FIX`：需 lead 把三行 `pending_review / unverified` 改为独立复审结论、补 `reviewRef`/provenance manifest 后重跑；本审计只提交意见，未编辑 FIX 回执。
- “先合法签发并提交夹具产物”的复审方法是否接受为独立证据（合成夹具，未改产品）。
- 交付口径冲突：派单前置检查 9 要求只读审计的 `## 变更文件` 只列回执自身，但本任务判据把证据固定到 `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/*`，CR-12 又要求列出实际新增文件；本回执按判据列证据。若 lead 坚持纯回执口径，应把证据与回执分开提交并在批次记录注明。

## 经验系统交付检查

- **采纳**：`GEN-PF-GATE-01B-AUD`（用合法签发校准环境哨兵与步骤轨迹）——本审计正是以 `LEGAL1/LEGAL2` 证明哨兵/轨迹/报告/凭据会写，再以负例证明 D_FIX 不写、D 写。
- **采纳**：`GEN-PF-GATE-01B-FIX`（跨版本比较的夹具和 TMPDIR 放在两个检出之外）——两版驱动夹具、legacy 比较器与 TMPDIR 均在 `/tmp` 独立根。
- **新增**：`docs/engineering/experience/GEN-PF-GATE-01B-FIX-AUD.md`（复审“输入错误零副作用”修复时，先提交夹具中的合法签发产物，避免脏工作树检查掩盖目标类型检查）；泛化后仅保留技术条件，未含项目名/路径/数据；未改 `docs/kit`，提案待 lead 复核。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受本审计对 FIX 三个 checkId 的独立意见（F-01/F-02/Q1/P1 均 Met、结论 ACCEPTED），并在 C4 双端见证与独立性裁决后收口？
- options: (A) 接受意见，进入 lead 的 C4/独立性/最终 check-return 收口；(B) 要求补证或改派真正独立席位后重审；(C) 退回 FIX 补正。
- recommendation: (A) 接受本审计意见；C4 与最终 check-return 仍按审查裁决的收口顺序由 lead/ops 完成。
- consequence: 选 A 不改变 FIX 回执的三行 pending_review，lead 仍需写入独立复审结果并建 provenance manifest；选 B/C 会延后本批收口。
