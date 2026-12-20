---
title: "交付记录 · PF-C5-MCP-READ-01 · 只读 MCP 列表到详情的快照与历史版本核验"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder（c5-mcp-read-builder）
last_verified: 2026-12-20
verified_against: "122fa217584d5fc98f56ba363b251794456758e4 + 未提交工作区"
---

# 交付记录：PF-C5-MCP-READ-01 · C5 首片只读 MCP 读链

## 一句话结果

在隔离施工副本新增离线真实 stdio MCP 数据链回归 `tests/c5-mcp-read.test.ts`（3 条通过、0 失败、0 跳过），用同一合成根下两个同路径项目与真实 A→B 提交验证 `flow_project_status` 列表、`flow_document_body` 旧三元组历史 stale、显式重取 B、各层拒绝与惰性内容，并校正两份观测 skill 的 `retained` 键与显式刷新规则；证据与清单见 `docs/engineering/evidence/PF-C5-MCP-READ-01/`。只交 `READY_FOR_REVIEW`，未提交/未 gate/未推送，未自称独立验收通过。

## 变更文件

- `skills/project-flow/observatory/SKILL.md`
- `skills/project-flow/observatory/card-format.md`
- `tests/c5-mcp-read.test.ts`
- `docs/engineering/evidence/PF-C5-MCP-READ-01/positive.md`
- `docs/engineering/evidence/PF-C5-MCP-READ-01/negative.md`
- `docs/engineering/evidence/PF-C5-MCP-READ-01/mapping.md`
- `docs/engineering/evidence/PF-C5-MCP-READ-01/selfcheck.md`
- `docs/engineering/evidence/PF-C5-MCP-READ-01/manifest.json`

本回执自身不计入上列实际改动（check-return 排除回执）。没有新增 GEN 经验文件（无新增经验，按条件性要求不写）。doc_impact 声明的两条路径均在最后到上列变更文件与证据 mapping 中逐项对账；未改其他文件。

## 逐条判据结论

| 判据 | 结论（本地自检，待独立复核） | 证据 |
|---|---|---|
| C1 | 通过：同一 temp root 下 alpha/beta 两个合成项目，同相对路径不同 docId；真实 stdio MCP 先列表后详情，列表含 schema/asOf/snapshotId/projectId/batch/索引与 evidence 对齐、无正文标记；详情正文逐字节一致且 retained 键正确；CLI 仅排除顶层 asOf 与 worktrees[].observedAt 后与 MCP 列表深等；详情 adapter 与 MCP 详情全信封深等；HEAD/status/文件摘要观察前后一致（只读） | `positive.md` C1；`tests/c5-mcp-read.test.ts:470–581`；日志 `c5-test-final.log` |
| C2 | 通过：真实提交 B 后 snapshotId、被改文档 docId 与 revision 均变化；旧 A 三元组返回 top-level snapshotId=B、retained.snapshotIdRequested=A、snapshotStale=true、source.kind=git、source.commit=commitA、body=A 原文；显式重取列表后按 B 读得非过期 B 正文；请求顺序记录为 list→detail→list→old detail→list→B detail | `positive.md` C2；`tests/c5-mcp-read.test.ts:587–670`；`c5-r2-targeted.log` |
| C3 | 通过：当前与历史 evidence 均返回 `evidence_metadata_only`、敏感名当前与历史均 `sensitive_path`；未索引合法格式 `not_indexed`；错 locator `locator_mismatch`；非法 path 参数/额外 path 参数为 JSON-RPC -32602；无根列表与详情分别 tool isError（CLI exit 2 usage / adapter input）；拒绝断言的覆盖范围按分支见 negative.md（expectDetailRefusal 仅覆盖行1–4/11–12 并统一断言单 text 块、无栈与全 marker；RPC 行5–8 与无根行9–10 无统一无栈断言），会话后续仍可读；主动内容逐字返回且 `activeContent.renderHint=inert`，无文件/git 变化、adapter 无网络模块/fetch、白名单 env 无代理 | `negative.md` 12 行拒绝表；`tests/c5-mcp-read.test.ts:676–822`；`c5-r2-targeted.log` |
| C4 | 通过：两份 skill 同步实际四键 `retained={projectId,batch,snapshotIdRequested,locator}`（没有 `retained.snapshotId`）、顶层 `snapshotId`/stale 语义、历史 vs 拒绝、只显式刷新规则与未知/partial/冲突/交付-独验分列；`mapping.md` 列修前原句与行号、修后行号、C1–C3 对应与 OP-006 的 doc_impact→mapping→实际 diff→回执四向对账 | `mapping.md`；`skills/project-flow/observatory/SKILL.md:21–77`；`skills/project-flow/observatory/card-format.md:31–47` |
| C5 | 通过（本地自检；R2 证据返修后）：`npm run typecheck` exit 0；R2 定向回归 3/3 通过（3 pass / 0 fail / 0 skip）；R2 既有四个套件 109/109 通过（0 失败 0 跳过 0 取消）；R2 `git diff --check` exit 0；R2 独立审计两处 P2 文字/实际读数已在 positive/negative/selfcheck/mapping/manifest 与本回执更正并披露；首轮冻结候选 F 的 typecheck exit 1（TS6133 unused beta）已按实披露并由本地断言修复补证；写集/未跟踪清单只含上述路径；失败原件（3 次自测红）与最终通过日志保留；manifest 逐件 SHA-256；check-return 用实际 S 为 base（结果见下） | `selfcheck.md`；`manifest.json`（32717 B，sha256 `bdd3d29f3f253973ee41052abfd35483c75d806b1d8125400cde229dda52fc64`）；日志见 `验证证据` |

## 验证证据

- 基线：setup S=`122fa217584d5fc98f56ba363b251794456758e4`，tree `5d7ea041b0593802610e8b3ddb78514a5c1b2c02`，parent `d9ea245c5cad604114c5b77deab113b27fcc78a4`，branch `layout/pf-c5-mcp-read-01`；任务包/任务书 sha256 与派发一致（`ad8e9030…` / `2be20e77…`）；wrapper sha256 `7928643a…`；Node v24.14.1、git 2.50.1。全部 node/git 命令经 `impl/env/pf-env`。
- 先红（自测失败，均为测试自身问题，产品未改）：run1 **exit 1**，tests 1 / pass 0 / fail 1 / skip 0（TS strip-only 不支持 parameter property）；run2 **exit 1**，tests 3 / pass 2 / fail 1 / skip 0（断言写“不接受”，实际消息为“不被 flow_document_body 接受”）；run3 **exit 1**，tests 3 / pass 2 / fail 1 / skip 0（在用快照 A 请求 B 后主动文档时仍断言 stale=false）。日志 `impl/logs/c5-test-first.log`、`c5-test-run2.log`、`c5-test-run3.log` 均保留。
- 后绿：`pf-env node --test tests/c5-mcp-read.test.ts` → **exit 0**，tests 3 / pass 3 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration 45684.1475 ms（`impl/logs/c5-test-final.log`；run4 也 exit 0，见 `c5-test-run4.log`）。
- 既有四个回归：`pf-env node --test tests/mcp-server.test.ts tests/observatory-detail.test.ts tests/project-status.test.ts tests/project-status-core.test.ts` → **exit 0**，tests 109 / pass 109 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration 133077.506 ms（`impl/logs/c5-regressions.log`）。早先一次前台运行被工具 120s 预算截断（非断言失败），以后台重跑完整结果为准。
- `pf-env git diff --check` → **exit 0**，无输出（`c5-diff-check.log`）。`git status --porcelain` 仅两处 M 文档与新增 test/evidence/receipt；`git diff --stat` 为 2 files changed, 49 insertions(+), 18 deletions(-)（未跟踪新增不计入 diff）。
- 清单（R2 后重算）：`docs/engineering/evidence/PF-C5-MCP-READ-01/manifest.json`，32717 B，sha256 `bdd3d29f3f253973ee41052abfd35483c75d806b1d8125400cde229dda52fc64`；逐件列路径/字节/SHA-256/actor/时间/输入版本/用例/命令，含失败、负例、清场与未验；新增 r2 对象（捕获方法、实际读数、更正项、c5-r2-* 命令记录），保留 rework 记录；旧日志不覆盖。清单不自哈希，回执指向它及其摘要。
- check-return 首次失败（已只修回执格式）：以同一 S 运行 **exit 1**，errors=4 warnings=4——CR-04 ×3（变更文件段落的解释文字用了反引号，被当成路径 doc_impact.update / 变更文件 / mapping.md）、CR-06（先红须在后绿 / exit 1 在 exit 0 之前）、CR-12 ×4（由上述误解析与未新增的 GEN 路径字面量触发）；已删段落内反引号、把“先红”条目移到“后绿”之前，未改判据或产品。失败摘要转录保存 impl/logs/c5-check-return-first-failure.txt。
- 首轮 check-return（rework 前，以实际 S 为 base，环境变量非空并等于 S）：`PF_C5_BASE=122fa217584d5fc98f56ba363b251794456758e4 pf-env node src/cli.ts check-return --task=docs/engineering/tasks/PF-C5-MCP-READ-01.task.json --receipt=docs/engineering/tasks/交付-PF-C5-MCP-READ-01.md --base=122fa217584d5fc98f56ba363b251794456758e4 --json` → **exit 0**，ok=true，summary.errors=0，summary.warnings=0，findings=[]，stderr 为空（日志 `impl/logs/c5-check-return.log`）。
- **Rework 01（同一 attempt，lead 复核发现）**：lead 对冻结候选 F 独立运行 `npm run typecheck` → exit 1，`tests/c5-mcp-read.test.ts(684,11): error TS6133: 'beta' is declared but its value is never read.`；首轮自检漏跑 typecheck，F 未通过该脚本。本工作树修前复现同一错误（`impl/logs/c5-rework-typecheck-before.log`）。修复仅在 `tests/c5-mcp-read.test.ts:684` 同一行使用 beta 做隔离断言 `assert.notEqual(beta.projectId, alpha.projectId, 'C3: same-path projects stay isolated')`，822 行不变；未改产品、未弱化断言。
- Rework 后终检（新日志，旧日志保留）：`pf-env npm run typecheck` → exit 0（`impl/logs/c5-rework-typecheck.log`）；`pf-env node --test tests/c5-mcp-read.test.ts` → exit 0，tests 3 / pass 3 / fail 0 / skipped 0（`impl/logs/c5-rework-test.log`）；四回归 → exit 0，tests 109 / pass 109 / fail 0 / skipped 0（`impl/logs/c5-rework-regressions.log`）；`pf-env git diff --check` → exit 0（`impl/logs/c5-rework-diff-check.log`）；status 仅白名单路径（`impl/logs/c5-rework-status.txt`）。
- Rework 后 check-return（以实际 S 为 base）：与首轮相同命令 → **exit 0**，ok=true，summary.errors=0，summary.warnings=0，findings=[]（日志 `impl/logs/c5-rework-check-return.log`）。
- **R2 纯证据返修（同一 attempt，lead R1 独立审计 CHANGES_REQUESTED 仅 P2 文字/实际读数）**：依 R2 补充授权（sha256 `8f75e73732981d302caf76a80a26fdd20430e603c2b51dee5ad62130315f6ee8`，硬截止 13:45:00Z）只改 evidence/manifest/receipt；两 skill 与 test 字节不变（test 822 行 / 37512 B / sha256 `1a375ed90d663128c1f84feda5a5709fcd1ae258f18048fe44ecb2c26ce11489`）。已修 positive:42 为 `tests/c5-mcp-read.test.ts:169`，C1/C2/C3 块为 470–581 / 587–670 / 676–822；negative:4 改 676–822、makeCleanEnv 改 :67；negative:7/:24 等改按分支限定断言（expectDetailRefusal 仅行 1–4/11–12，统一单 text 块、assertNoStack :456、全 10 marker；RPC 行 5–8 :718–738、无根行 9–10 :740–756 无统一无栈断言，逐行按实际）。
- **R2 只读捕获方法**：从候选 test 生成私有诊断副本 `impl/logs/c5-r2-diagnostic-copy.ts`（832 行，sha256 `cda3f80316c6c65eaa20b658b5178dc1dd65a4064d02e27338acaec56ddeede2`），相对候选仅改 ROOT 为绝对路径、在 C1/C2/C3 末尾被动写捕获 JSON、在 C2 末尾加只读 `observe(fx)`；未改断言、请求、env 或产品，候选 test 字节未动。副本经 wrapper 运行 exit 0，tests 3 / pass 3 / fail 0 / skip 0，38285.305917 ms（`c5-r2-diagnostic-run.log`），写 `c5-r2-capture.json`（sha256 `5d2c742c1c406bd6e4ce51785172f6a4d98d9fa17a8702a6e1bed5974f88d430`）；候选 test 单独重跑 exit 0，tests 3 / pass 3 / fail 0 / skip 0，37912.858042 ms（`c5-r2-targeted.log`）。
- **R2 本次实测读数**（诊断重跑生成，非硬编码）：C1 snapshotA=`32e508b4c020e0b8`，alpha/beta projectId=`prj-48c212bc54`/`prj-25ac950592`，alpha P1 docId/revision=`doc-5fb4cec3a9`/`dfd9572…`；树摘要 before=after=`8316277814004e0255417b30598c87e5403fdf73b57ea423374e4cbc5ac6fa8b`（14 文件）；readA stale=false、requested=A、working-copy/null。C2 snapshotA=`f2e45744597e0e4e`，snapshotB=`7c23a997cce05334`，commitA=`31896ccae75813d3f5fc84fe447626f47b9dc0ad`，commitBHead=`f03e026279b43ad4ea918715c89e0d53b011f338`，treeB=`c698c06d3f95c81c1cad9399664897dbcdad2ddc3b4d31193966d86d256eac83`（14 文件）；docIdA/revA=`doc-5fb4cec3a9`/`dfd9572…`，docIdB/revB=`doc-57e08f2138`/`3a4fb417ed6e7593a4021039405fa231678f3b9eee2de88bcc88cbf18ae4728b`；旧 A 请求（id5）doc_id=`doc-5fb4cec3a9`、revision=`dfd9572…`、snapshot_id=`f2e45744597e0e4e`、locator=`docs/engineering/plans/P1.md`、batch=`C5-SYNTH-B1`；旧响应顶层 snapshotId=`7c23a997cce05334`，retained.snapshotIdRequested=`f2e45744597e0e4e`，snapshotStale=true，document.revision=`dfd9572…`，indexedRevision=null，source.kind=git、source.commit=`31896ccae75813d3f5fc84fe447626f47b9dc0ad`，bodySha256=`dfd9572…`（V1 存在、V2 不存在）；readB（id7）snapshotId=B、stale=false、requested=B、revision/indexedRevision=`3a4fb417…`、bodySha256=`3a4fb417…`；C2 工具调用 id 2–7 依次 list/readA/listB/oldA/listB/readB。C3 snapshotA=`aec0fe1a1c749cc5`、snapshotB=`15d216ce373f8008`，active 前/后树=`c698c06d…`（14），active detail snapshotStale=false、renderHint=inert、bodySha256=`50b4da97c1de40942bc4fd2eef21f09e884b44c80663047650e936ac03100d16`、工具调用 id 2–19 连续。完整读数 `impl/logs/c5-r2-capture.json`。
- **R2 终检**（新日志，旧日志保留）：`pf-env npm run typecheck` → **exit 0**（`impl/logs/c5-r2-typecheck.log`）；R2 定向 `pf-env node --test tests/c5-mcp-read.test.ts` → **exit 0**，tests 3 / pass 3 / fail 0 / skipped 0，37912.858042 ms（`c5-r2-targeted.log`）；R2 四回归 → **exit 0**，tests 109 / pass 109 / fail 0 / skipped 0，85816.361625 ms（`c5-r2-regressions.log`）；`pf-env git diff --check` → **exit 0**（`c5-r2-diff-check.log`）；R2 check-return（base=S）→ **exit 0**，ok=true，summary.errors=0，summary.warnings=0，findings=[]（`impl/logs/c5-r2-check-return.log`）；manifest 7/7 hash verified（`impl/logs/c5-r2-final-verification.log`）。
- 清场与撤销：最终 TMPDIR 中 `flow-c5-mcp-*` 残留 0，run root 0 项（R2 诊断副本清理后保留到 `impl/logs/c5-r2-diagnostic-copy.ts`）；撤销文件始终不存在（首检 12:47:47Z、每次写/运行前、终检 12:57:08Z 等；rework 与 R2 每次写/运行前及终检亦均无）；原 13:25:00Z 仅按 R2 授权为本次限域返修延后至 13:45:00Z，R2 完成早于 13:45:00Z。

## 未验证

- 真实 DSH 宿主 GUI/浏览器/插件/profile/安装/真实点击：本片预算为 0，未验；不宣称宿主验收或 M3/M4 关闭。
- 独立复核/裁决/gate/commit/push/merge：按派发禁止且未做；本回执只 READY_FOR_REVIEW，需 lead 另行固定候选并请独立只读席复核。
- 仅在本机 macOS Node v24.14.1 + git 2.50.1 跑过；其他 OS/架构未验。
- 惰性/主动内容只验证了 `renderHint=inert` 标志、adapter 无网络模块/fetch、URL 用保留 `.invalid`、夹具状态不变；不证明浏览器沙箱安全或真实宿主渲染。
- PF-PANEL-01 的既有三项前件（PF-ATTEMPT-OBS-01 / PF-READY-01 / PF-DSH-ACK-01）是否另核版本裁决未验、不减免；旧任务不由此片关闭。

- 首轮自检未运行 `npm run typecheck`，冻结候选 F 因 `tests/c5-mcp-read.test.ts:684` 的 unused beta 触发 TS6133 而未通过该脚本（lead 独立发现；本工作树修前复现）；rework 后本工作树 typecheck exit 0，但未重新独立复核。
- R2 为补充授权下的一次纯证据返修（只改 evidence/manifest/receipt），未重新动代码，也未重新独立复核；R1 审计的 P2 是否关闭由 lead/复审另定。

## 自决记录

- 采用单个 `tests/c5-mcp-read.test.ts` 自建持久子进程 MCP 会话（逐行 JSON-RPC）而非 spawnSync 批投递：为记录 list→detail 的显式请求顺序、在拒绝后继续同一会话读、并在 finally 关闭 stdio；业务工具调用在 `McpSession.call` 内白名单校验只有 `flow_project_status`/`flow_document_body`。
- 测试断言与产品消息不一致时只修测试断言并保留日志（run2/run3），不改产品、不弱化判据；所有失败尝试原日志留在 `impl/logs`。
- 主动内容详情在 B 提交后通过当前 B 快照请求（原用 A 快照导致 stale=true 属测试错误，非产品问题）；历史拒绝通过旧 (relPath,revision) 公式 docId 走 out-of-index 分支覆盖 evidence 与敏感名两类。
- 没有新增可泛化经验，故按任务包条件不写 `GEN-PF-C5-MCP-READ-01.md`，也不改台账或 kit。
- 自建 scratch 检查文件 `impl/runs/inspect-*` 在终检前删除（仅自建，路径已核对）；既有四个套件留在 wrapper TMPDIR 的 `flow-a4d-* / flow-mcp-* / flow-obs-*` 属既有套件自己的产物，未代删。

- Rework 01：仅改测试第 684 行同一行以使用 beta 做双项目隔离断言（不弱化其他断言、不动产品）；刷新 evidence/manifest/receipt 哈希并保留首轮与 rework 日志。
- R2：只改证据文字/实际读数/manifest/回执，不改 skill 与 test；生成私有诊断副本只读捕获一次后清理临时 runs 副本（保留 `impl/logs/c5-r2-diagnostic-copy.ts` 与 `c5-r2-capture.json`），并将 P2-1 行号/断言覆盖和 P2-2 实读 OID/digest 如实写回。

## 需要人工复核

无（独立复核与候选固定由 lead 另行安排）。

## 需要决定

无

## 经验系统交付检查

- Adopted: OP-006（把文档影响做成可校验声明；本片在 `mapping.md` 与 §C4 逐项对账 `doc_impact.update` 两条路径、实际 diff、回执变更文件，缺一不可）。
- Not adopted: OP-005（本片不改文档检查器、链接规则或章节检查；只校正两份现有观测说明并新增回归）。
- New: 无新增；无 GEN 文件、未改台账/kit。
- 检索记录来自任务包：operator 命中 OP-005/OP-006，project 无命中，kit unavailable（目录不存在，未误判为无匹配）；任务包 experience 记录非空。

## 本次发现

- 采纳 OP-006：按 doc_impact.update 对两份观测 skill、mapping.md、实际 diff 与回执 ## 变更文件 四项逐项对账，确认 declared=mapping=actual=receipt。
- 未采纳 OP-005：本片不改文档检查器、链接规则或章节检查。
- 无新增经验/知识/规则。
