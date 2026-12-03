---
title: 交付-PF-OBS-01A4-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (claude-ro / qwen4-max, profile auditor-strong)
last_verified: 2026-12-04
verified_against: 6381bec651b61c3e7e3f6de4663ef313650e566e
---

# 交付-PF-OBS-01A4-FIX-AUD · 独立复验详情适配器策略门修复

## Review conclusion

CHANGES_REQUESTED — F-01 修复本体经自建探针与 FX 红绿复跑确认成立（三旁路旧插件 exit 0 泄漏→修复后 exit 1 同码拒绝、无过度拦截，726/726、14/14、6/6、D2 克隆 check-return 0 errors、边界 20 文件声明集=实际集），但 B3「无错误数字」在 F3.md:28 一处计数笔误上不成立（AF-01，P3：「其余 4 文件」应为 3），且 A4 审计链三处分叉致本批引用悬空、F-01 通用教训在本分支无载体（AF-02，P2，lead 封包动作）。退回面窄：一词之改 + 封包前合并/出处登记，无需任何代码改动。裁决权在 lead。

## 一句话结果

独立重开输入（自写 aud-fix-probe.mjs，新夹具/新标记/敏感名走 credential 正则分支，另加 :3 后缀洗名变体与幽灵/篡改负对照）复验 PF-OBS-01A4-FIX：B1 三旁路红→绿全复现、B2 FX1–FX4 真实先红后绿且 726/726 全量复跑、B3 F-02 数字/sha/历史三元组逐字复算一致（另发现 F3 自身一处计数笔误）、B4 边界与质量门全绿、B5 M4 维持 BLOCKED；建议窄口径 CHANGES_REQUESTED（AF-01 P3 + AF-02 P2），两项处置后转 ACCEPTED。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01A4-FIX-AUD.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B1.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B2.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B3.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B4.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B5.md`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/aud-fix-probe.mjs`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/probe-red-old-plugin.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/probe-green-head.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/red-tests-rerun.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/green-tests-rerun.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/green-check-full.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/green-mcp-focused-rerun.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/docs-check-rerun.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/d2clone-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/design-history-control-rerun-summary.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/lesson-suggest-aud.json`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/boundary-and-topology.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/red-check-return-aud.txt`
- `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/raw/green-check-return-aud.txt`
- `docs/engineering/experience/GEN-PF-OBS-01A4-FIX-AUD.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| B1 | 旧插件=git show 032f100（blob 4b5c2b8d…）vs HEAD 6381bec 插件；CLI 同为 src/cli.ts（src 零 diff）；/tmp 自建双提交夹具 | 三旁路 exit 1（evidence_metadata_only×2、sensitive_path）、无正文；准入 tasks 历史版 exit 0 source=git | 达成：旧插件 X1/X2/X3（及 :3 后缀变体 X3b）exit 0 leaked=true；修复后全部 exit 1 同码、单行 JSON、无堆栈；X4 控制 exit 0 body 逐字；N1–N4 前后不变 | `aud-fix-probe.mjs --plugin=<old>` exit 1 / `--plugin=<HEAD>` exit 0 | B1.md、raw/probe-red-old-plugin.txt、raw/probe-green-head.txt |
| B2 | red-clone（HEAD 克隆+旧插件替换，仅克隆内）vs 本工作树；同一测试文件 | FX1–FX3 红（exit 1、leaked=true）、FX4/D1–D9 过；绿 14/14；全量 ≥726 | 达成：红 exit 1（14 tests/11 pass/3 fail，断言 `probe exit=0 ok=true leaked=true`×3）；绿 exit 0 14/14；MCP 定向 6/6；npm run check 726/726；docs:check 0 | 红 `node --test tests/observatory-detail.test.ts`（克隆）exit 1 / 绿（工作树）exit 0；npm run check exit 0 | B2.md、raw/red-tests-rerun.txt、raw/green-tests-rerun.txt、raw/green-check-full.txt |
| B3 | 本工作树 DESIGN.md 实测 + git 历史独立重算；F3 引文经 git show eed4337 读取；1ca70a8 diff-tree | 151,671 bytes 与 sha 复算一致；F-03 措辞与宿主清单一致；F-04 九文件枚举澄清；FIX 回执/F3 无错误数字/越界宣称 | 实质达成、一处不成立：151671/sha 57fd1930…逐字一致；历史三元组（6c27189b/fd09f700…/doc-015221fec2/146451 bytes）独立重算并实跑 exit 0；F-03 与 aud-host-inventory.txt 一致；D1 9 文件全 ⊆ A4 白名单；**F3.md:28「其余 4 文件」应为 3（AF-01 P3）**；其余数字/行号引用抽查全部一致，无越界宣称 | wc -c/shasum/git diff-tree/适配器实跑 exit 0；详见 B3 | B3.md、raw/design-history-control-rerun-summary.txt、raw/boundary-and-topology.txt |
| B4 | git diff 06895f9..772ad03..8059376；D2 干净克隆 @8059376；本工作树质量门 | D1 仅 plugin+tests、D2 仅证据/回执；726、docs:check、check-return 对 setup 0 errors；无宿主/M4 验收宣称 | 达成：D1=2 文件、D2=18 文件（无 GEN，builder 自决）；全批 20 文件声明集=实际集、forbidden 0 命中、src 零改动；726/726、docs:check 0、克隆 check-return errors=0/warnings=1（回执自声明提示，与 builder 同形）；M4 均写维持 BLOCKED，无验收宣称 | 各命令 exit 0（克隆 check-return exit 0） | B4.md、raw/boundary-and-topology.txt、raw/d2clone-check-return.txt、raw/green-check-full.txt、raw/docs-check-rerun.txt |
| B5 | 全部审计输出 + 分支拓扑实测 | M4 维持 BLOCKED；更正承载机制评估；P0–P3 分级与裁决建议 | 达成：M4 BLOCKED 维持；「F3 更正记录承载」机制可接受但需 lead 追认边界冲突自决 + 批次记录携带勘误指针；分级 AF-01 P3 / AF-02 P2 / AF-03 P3 观察项，无 P0/P1；建议窄口径 CHANGES_REQUESTED，处置后转 ACCEPTED | 见 B5 | B5.md |

## 验证证据

先红后绿（三对，全部实跑、可复跑）：

1. 自建探针（同一命令，仅换插件）：
   红 `node aud-fix-probe.mjs --plugin=/tmp/aud-a4fix-work/old-plugin.mjs --cli=<repo>/src/cli.ts` → **exit 1**：
   ```
   FAIL X1 evidence-current fallback      :: got exit=0 ok=true code=- leaked=true
   FAIL X2 evidence-historical fallback   :: got exit=0 ok=true code=- leaked=true
   FAIL X3 sensitive-historical fallback  :: got exit=0 ok=true code=- leaked=true
   FAIL X3b sensitive-historical :3 suffix:: got exit=0 ok=true code=- leaked=true
   ```
   绿 `--plugin=<repo>/plugin/observatory-detail.mjs` → **exit 0**：X1/X2 `exit=1 code=evidence_metadata_only leaked=false`、X3/X3b `exit=1 code=sensitive_path leaked=false`、X4 `exit=0 source=git bodyExact=true`（raw/probe-red-old-plugin.txt / raw/probe-green-head.txt 全文）。
2. FX 回归（同一命令）：红=HEAD 克隆内以 `git show 032f100:` 原文件替换插件后 `node --test tests/observatory-detail.test.ts` → **exit 1**（3 fail：FX1/FX2/FX3 `probe exit=0 ok=true leaked=true`）；绿=本工作树同一命令 → **exit 0，14/14**（raw/red-tests-rerun.txt / raw/green-tests-rerun.txt）。
3. 本回执 check-return（同一命令）：红=草稿占位时 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01A4-FIX-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-OBS-01A4-FIX-AUD.md --base=6381bec --json` → **exit 1**（CR-02×5 等，raw/red-check-return-aud.txt）；绿=本完整回执落盘后同一命令 → **exit 0，errors=0**（raw/green-check-return-aud.txt，含落盘后与封包提交后两段）。

其余实跑：`npm run check` exit 0（726/726，80.8s）；`npm run docs:check` exit 0；MCP 定向 6/6 exit 0；
D2 干净克隆 check-return（base=06895f9）exit 0 errors=0/warnings=1；真实 DESIGN.md 历史控制 exit 0
（三元组独立重算，source=git、146451 bytes）。环境：macOS Darwin 27.2.0、Node v24.14.1、git 2.34.0。
复跑方法全部写在 B1/B2/B4；/tmp 克隆与夹具用后销毁（red-clone/d2-clone 留存至 lead 复核可选）。

## 未验证

1. 宿主 GUI 全链路（M4 BLOCKED 面）：本包未触宿主，维持 BLOCKED，需 lead 授权窗口（沿 A4-AUD 三条解除条件）。
2. F-01 修复在真实宿主 MCP 客户端内的可达性：验证为 CLI/stdio 等价面（同一适配器代码路径），沿 AUD 口径。
3. Windows/Linux 与其他 git 版本下回退分支行为、10× 规模与 120s 超时边界：未复跑，沿 A4/AUD/FIX 已列面。
4. builder「未读未写 ~/.dsh/宿主」自述：无法回溯验证，按留档采信（F5）；其首次 typecheck 失败（TS2339×3）同样按留档采信。
5. AF-01 一词之改与 AF-02 合并/出处登记：均在审计 allowed_paths 之外或属 lead 动作，本会话未执行，需 builder/lead 完成。
6. 本回执 green-check-return 封包提交后的复跑已含于 raw/green-check-return-aud.txt；若 lead 另行封包改变 HEAD，需以最终 HEAD 复核。

## 自决记录

- 预工作自检：范围/权限=只读审计，产品/测试/文档/任务包零写入，仅写本包 allowed_paths（回执/证据/GEN）；事务/副作用=不 push、不跑正式 gate，夹具与克隆全在 /tmp；幂等/并发=探针与测试可重跑，npm check 与探针并行无文件冲突（证据先落 /tmp、全部跑完再入仓，避免仓库扫描面漂移）；拒绝路径=负例全部实测 exit 码+错误码+单行 JSON+无栈；红线=未触 8787/8812/云端/凭据/宿主，未改台账与冻结契约。
- required_reading 4 项中 2 项（交付-PF-OBS-01A4-AUD.md、审查-PF-OBS-01A4-2026-12-04.md）在 HEAD 不存在：经 `git show eed4337/c52c317` 从对象库读取全文完成必读，未因此判 BLOCKED（内容可验证、非缺失），并把悬空引用本身立为 AF-02（P2）交 lead。
- 红跑方法：不在本仓库换插件——HEAD 干净克隆内以 `git show 032f100:` 原文件替换后跑同一测试；绿跑在本工作树。CLI 两侧同一（src 零 diff），唯一变量是插件，差异可归因。
- 自建探针独立重开输入（LESSON-GEN-003 同法）：新文件名/新标记、敏感名改走 credential 正则分支、加 :3 后缀洗名变体与幽灵/篡改负对照；builder probe-f01.mjs 只作对照，未作唯一证据（红线 2）。
- 变更文件声明全部实际写入（21 路径 ∈ allowed_paths）：派单硬检查 #9「只列回执」与 CR-12（未声明实际变更=error）及判据证据文件要求冲突，沿 A4-AUD/A4V-AUD 先例声明全部，偏差留 lead 复核（产品文件零改动，#9 实质意图满足）。
- requireCommit=true 与审计员「不 commit」通则冲突：本包派单 Delivery 明示「stage and commit … never push」且红线未禁 commit，按派单执行——仅 stage 本包 allowed_paths 并提交（npm run check 已先绿），不 push；如 lead 要求原样封包可 revert 该提交，证据不受影响。
- F3 计数笔误按「B3 无错误数字」严格口径判一处不成立（AF-01 P3），不因实质结论正确而豁免；同时明确 F-01 代码本体无需改动，避免误导 lead 开代码 FIX 包。

## 需要人工复核

- AF-02（P2）封包动作：obs-a4-aud（eed4337，审计回执+证据+GEN）与 main（c52c317，裁决记录）均非本交付分支祖先（merge-base 032f100，文件集不相交）。lead 封包前合并两者，或在批次验收记录逐条登记跨分支出处 SHA；合并前本批证据链不自洽，F-01 通用教训在本分支无载体（builder「不写 GEN」自决依赖缺席的 GEN-PF-OBS-01A4-AUD.md）。
- AF-01（P3）：F3.md:28「其余 4 文件」→「其余 3 文件」，一词之改由 builder/lead 执行（F3 在本审计 allowed_paths 外）；或 lead 书面例外登记后直接收口。
- 「F3 更正记录承载」对 lead 裁决原文「改为/更正」的边界冲突自决：请 lead 追认，并在批次验收记录携带勘误指针（155,036→151,671；DETAIL.md→meta.detail/README），冻结原文不改写（B5 评估）。
- 硬检查 #9 与 CR-12 冲突处理、requireCommit 与审计员不 commit 通则冲突处理（见自决记录）：请 lead 确认口径。
- 利益冲突声明：本审计会话未参与 PF-OBS-01A4/FIX 实现；执行槽 auditor-strong（claude-ro / qwen4-max），与 builder（cc-qwen38-flash / qwen3.8-flash）模型与会话均不同。subagent 执行，无 agent-runs.jsonl 台账行（按 AGENTS.md 记于回执，不伪造台账）。
- M4 BLOCKED 解除与 M3 绝对面恢复的裁定权在 lead；本回执只给建议（B5）。

## 需要决定

- needs: lead
- blocking: true
- question: AF-01（F3 计数笔误）与 AF-02（审计链跨分支悬空引用）如何处置后接收 PF-OBS-01A4-FIX？
- options: ①builder 一词之改 F3 + lead 合并 obs-a4-aud/main 裁决记录后转 ACCEPTED；②lead 书面例外登记 AF-01、批次验收记录逐条登记跨分支出处后直接转 ACCEPTED（不改文件）；③维持 CHANGES_REQUESTED 待合并完成。
- recommendation: ①（成本一词+一次干净合并，证据链自洽后收口）；②可作次选但勘误指针必须落批次记录。
- consequence: 处置前 A4 的 M3 绝对面维持不得宣称已验收；M4 无论何种选项均维持 BLOCKED。F-01 代码修复本体已确认成立，任何选项都不需要代码改动。

## 经验系统交付检查

- 任务书无候选注入；本会话复跑 `lesson suggest --include-kit --role=auditor --path=plugin/observatory-detail.mjs --path=docs/engineering/evidence --limit=5 --json` → 合并命中 0（operator state=ok、kit state=ok；raw/lesson-suggest-aud.json）：操作者台账无匹配、项目台账无匹配、通用库无匹配（本判据面）。
- 采纳：无注入候选；方法上沿用 LESSON-GEN-003「独立重开输入」（A4-AUD 已采纳记录在案）：自建探针/独立重算三元组/克隆重放 check-return，直接产生 AF-01/AF-02 两项摘要式复核会漏掉的发现。未采纳项：无。
- 新增：1 条（见本次发现，六字段行式）；通用候选已脱敏写入 `docs/engineering/experience/GEN-PF-OBS-01A4-FIX-AUD.md`（SRC-003，提案，未动 docs/kit，promote 由启动包 owner 决定）。

## 本次发现

- 触发信号：审计开场按必读清单读文件报「不存在」，但 git log --all 能在兄弟分支找到同名产物；或回执自决引用一份本分支不存在的经验/证据文件作为「不重复劳动」的理由。
- 一句话结论：多分支并行批次中，引用必须在交付 HEAD 可解析；开场做存在性核对，缺席引用要么封包前合并来源分支，要么在验收记录逐条写明分支+提交 SHA，且依赖缺席产物的自决（不写 GEN、不重复提案等）一律重新评估。
- 证据：内部审计（已脱敏）：修复批回执引用的审计证据与通用经验提案仅存在于兄弟分支提交，交付/审计分支 HEAD 上 4 项必读中 2 项缺席；经对象库读取后内容全部可验证，但按交付分支单独封包将产生悬空引用，且「教训已收录」的自决在该分支上不成立（raw/boundary-and-topology.txt）。
- 适用范围：任何多分支/多工作树并行的交付-审计-裁决流水线；单分支线性提交、引用与产物同批落盘的场景不适用。
- 失效条件：批次工具内置跨分支引用解析（引用自动带分支/SHA 且封包时强制合并），或流程改为单一封包分支后降级为评审提示。
- 复核日期：2027-03-04

## 独立反例

1. 洗名变体（证明门在剥离后的 relPath 上生效）：敏感名历史版 locator 加 `:3` 行号后缀（X3b），旧插件同样 exit 0 泄漏、修复后仍 exit 1 sensitive_path——后缀剥离不构成旁路。
2. 非过度拦截（证明门未误伤）：同夹具准入 tasks 历史版 X4 前后均 exit 0、body 逐字、source=git；真实 DESIGN.md 历史三元组（独立重算）exit 0、146451 bytes。若门错加在共享路径或改坏 git 定位，这两条会红。
3. 差异隔离（证明修复点在回退分支）：N1/N2 索引命中拒绝与 N3 幽灵 revision/N4 篡改 docId 拒绝在修复前后逐字不变；仅回退分支探针由泄漏翻转为拒绝。
4. 引用反例（AF-01）：F3 声称「D1 九文件」正确，但其自身分解「核心 6 + 其余 4」= 10 ≠ 9，且「其余」只列 3 名——更正记录本身需要独立复算，不能只核对被更正的原文。
5. 拓扑反例（AF-02）：required_reading 在本分支 HEAD 缺席但对象库可解析——「文件读不到」不等于「证据不存在」，也不等于「证据链自洽」；两种误判都要避免。

## 发现分级与建议

| ID | 级别 | 状态 | 定位 | 事实/处置 |
|---|---|---|---|---|
| F-01（原审计 P1） | — | 修复确认成立 | plugin/observatory-detail.mjs else 分支 :403–416 | 自建探针三旁路+洗名变体红→绿；FX1–FX4 真实先红后绿；无需代码改动 |
| AF-01 | P3 | CONFIRMED，待一词之改/例外登记 | docs/engineering/evidence/PF-OBS-01A4-FIX/F3.md:28 | 「其余 4 文件」应为 3；B3「无错误数字」一处不成立 |
| AF-02 | P2 | CONFIRMED，待 lead 封包动作 | 分支拓扑；F3.md:20、FIX 回执经验节 | 审计链三处分叉、引用悬空、GEN 教训本分支无载体；合并或登记出处后收口 |
| AF-03 | P3 | 观察项 | plugin/observatory-detail.mjs:352、:416 | policyGate 双调用点非单一 choke point；后续 refactor 批考虑收敛，本批不阻断 |
| F-02/F-03/F-04（原 P3） | — | 更正实质成立 | F3.md | 数字/sha/措辞/枚举独立复核一致（除 AF-01 笔误）；承载机制需 lead 追认+勘误指针 |
| F-05/F-06（原 P3） | — | 不在本包 | 沿 lead 裁决留工具/契约批 | 维持原状，未复核 |

无 P0/P1 新发现。M4 维持 BLOCKED。**建议裁决：CHANGES_REQUESTED（窄：AF-01 一词之改 + AF-02 封包合并/登记；F-01 代码本体已确认，处置后建议转 ACCEPTED）**。裁决权 lead。

## 派单预算

- 实际用量（本会话）：约 30 分钟量级（预算 25 + 10 扩展内），单次调用。
- 偏差：required_reading 跨分支读取与三处红绿复跑略超预估，未超扩展上限。
