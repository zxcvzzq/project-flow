---
title: 交付记录 · PF-STAGE-AUD-04 E1-A 四入口统一准入与别名覆盖独立交付审计回执
doc_type: delivery_receipt
status: AUDITED
owner: auditor-stage-04
last_verified: 2026-12-23
verified_against: 55c0b5d5aee9c5cbfb294d48c558de83645a271b
---

# 交付记录 · PF-STAGE-AUD-04 E1-A 四入口统一准入与别名覆盖独立交付审计

## Review conclusion

ACCEPTED —— 本审计仅审 PF-E1-FOUR-ENTRY-01 单包：其 final 上 C1–C6 经本席只读抽验均为 met；本席实跑被审 check-return exit 0（0 errors / 0 warnings），实跑新增测试 26/26 与定向四文件 135/135 均 exit 0；未发现 P0/P1/P2 验收缺陷，未验证项不推翻本结论。**E1-A 的 ACCEPTED 不等于完整 E1 收口：E1 仍 BLOCKED**；真实模型/宿主/信任根/owner 签发/E1-B 不在本包，未验证。

- PF-E1-FOUR-ENTRY-01：ACCEPTED

## 一句话结果

PF-E1-FOUR-ENTRY-01 final 链/树/字节/canonical 摘要与固定锚点一致，18 路径全在 allowed、无 forbidden；被审 check-return 本席实跑 exit 0；本席实跑新增 26/26、定向 135/135、typecheck、docs:check 均 exit 0；全量仅只读核对 lead 独占代跑日志 exit 0、2222/2222，本席未独立重跑全量。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 链与字节绑定 | met | S3=90bc811c… commit/tree 相符；final D=5fe580ea… tree 相符；I=91073294f0454e08817bce2e90bae15cc0fe4755 → D 链父连续，S3/I/D 均可达 commit 且 worktree clean；回执 verified_against=I 实值；H=2f4b30a…/400e17f… 非 S3；task/book 在 S3=D=WT 的 SHA-256 相同；canonical 复算 10817ed5… 与 task、书唯一声明同值（seat=Astra，output_ref=astra-01/PF-E1-FOUR-ENTRY-01/v1，无 waiver）；10 文件 blob/SHA-256 全同。见 `docs/engineering/evidence/PF-STAGE-AUD-04/chain-integrity.md`。 |
| C2 范围与只读边界 | met | 实际 diff 18 路径（3 新增源码、5 修改源码、1 新增测试、3 修改测试、6 证据、1 回执）全在 allowed_paths、forbidden 命中 0；无二进制/重命名/新依赖/配置变更；`git diff --check S3` exit 0；`task validate` exit 0 errors=[] warnings=[]；doc_impact note 与 diff/回执一致；审计写集仅回执与证据目录。见 `docs/engineering/evidence/PF-STAGE-AUD-04/scope-and-boundaries.md`。 |
| C3 被审回执形式与 check-return | met | 被审 check-return 本席实跑 exit 0、errors 0/warnings 0/findings=[]；回执 frontmatter 六项齐全（status=READY_FOR_REVIEW、owner=builder、verified_against=I），`## 变更文件` 17 条=实际 diff 减回执自身，必备节齐全无矛盾；未把 READY_FOR_REVIEW 写成已审计通过。本席自身 check-return 对独立 base 55c0b5d 完成真实先红→后绿。见 `docs/engineering/evidence/PF-STAGE-AUD-04/check-return.md`。 |
| C4 被审 C1–C6 抽验与定向测试 | met | 被审包 C1–C6 逐条读回并抽验：四入口调用点 brief/dispatch/run/managed 均走 `captureE1Admission` 与纯判定 `decideE1Admission`；四命令模块无直接 canonical/exec-contract 调用；seal 两向独立；三别名 auto.ts/cli.ts/mcp-server.mjs 可证；三份旧测试仅补合法夹具。本席实跑 `node --test tests/e1-four-entry.test.ts` exit 0（26/26）与四文件 exit 0（135/135）；typecheck、docs:check exit 0。见 `docs/engineering/evidence/PF-STAGE-AUD-04/criterion-evidence.md`。 |
| C5 全量复核、未验证与裁决 | met | builder 回执第 58 行全量（2222/2222，duration 275272.485042）仅记 builder 自报（无日志路径）；lead 独占代跑日志/exit 本席实读：exit 0、2222/2222、duration_ms 271736.960417，log SHA-256 27feb09b…、exit SHA-256 9a271f2a…、无 /bin/ps；I→D 仅 7 个 docs 文件，无 src/tests。本席未重跑全量。单包三选一 ACCEPTED，E1 仍 BLOCKED。见 `docs/engineering/evidence/PF-STAGE-AUD-04/full-check-and-verdict.md`。 |

## 变更文件

- `docs/engineering/evidence/PF-STAGE-AUD-04/c1-raw.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/c2-raw.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/c3-check-return-e1.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-04/c3-check-return-e1.json`
- `docs/engineering/evidence/PF-STAGE-AUD-04/c3-check-return-e1.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-04/c3-check-return-e1.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-04/chain-integrity.md`
- `docs/engineering/evidence/PF-STAGE-AUD-04/check-return.md`
- `docs/engineering/evidence/PF-STAGE-AUD-04/criterion-evidence.md`
- `docs/engineering/evidence/PF-STAGE-AUD-04/docs-check.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-04/docs-check.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/e1-check-return.json`
- `docs/engineering/evidence/PF-STAGE-AUD-04/e1-check-return.stderr`
- `docs/engineering/evidence/PF-STAGE-AUD-04/full-check-and-verdict.md`
- `docs/engineering/evidence/PF-STAGE-AUD-04/full-check-raw.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/own-check-return-draft.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-04/own-check-return-draft.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/own-check-return-final.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-04/own-check-return-final.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/post-status.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-04/pre-status.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-04/run-ledger.txt`
- `docs/engineering/evidence/PF-STAGE-AUD-04/scope-and-boundaries.md`
- `docs/engineering/evidence/PF-STAGE-AUD-04/source-spotcheck.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/test-e1-four-entry.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-04/test-e1-four-entry.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/test-four-files.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-04/test-four-files.log`
- `docs/engineering/evidence/PF-STAGE-AUD-04/typecheck.exit`
- `docs/engineering/evidence/PF-STAGE-AUD-04/typecheck.log`

本审计回执自身（仓库相对路径 docs/engineering/tasks/交付-PF-STAGE-AUD-04.md）是实际写入的允许路径；按 CR-12 与既有审计回执口径，不作为本节 bullet 声明（check-return 的 actualChanges 排除回执自身）。除回执外，本节列出本席新增的全部证据文件（原始日志、退出码、脚本输出与五份审计证据）。

## 验证证据

- 被审 check-return（cwd final worktree，`--base=90bc811cef164a1ec2b49f194d9e4b87fae34c64 --json`）：**exit 0**，stdout `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`，stderr 空；原始文件 `c3-check-return-e1.*`、`e1-check-return.*`。
- 被审定向测试实跑（final worktree cwd）：`node --test tests/e1-four-entry.test.ts` **exit 0**，tests 26 / pass 26 / fail 0 / skipped 0 / todo 0；`node --test tests/e1-four-entry.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts` **exit 0**，tests 135 / pass 135 / fail 0 / skipped 0 / todo 0。原始日志 `test-e1-four-entry.log`、`test-four-files.log`，退出码对应 `.exit`。
- 额外实跑：`npm run typecheck` exit 0；`npm run docs:check` exit 0（「文档校验通过（启动包 v4.6，工具 0.1.0）。」）；日志 `typecheck.*`、`docs-check.*`。
- 链/哈希/范围：`c1-raw.log`（对象/树/父链/祖先/worktree clean、verified_against、H、S3=D=WT SHA-256、canonical 复算、10 文件 blob/SHA-256 对照）；`c2-raw.log`（18 路径 name-status/stat/numstat/summary/raw、diff --check、membership、task validate exit 0 errors=[] warnings=[]）；证据见 `chain-integrity.md`、`scope-and-boundaries.md`。
- 全量复核（区分来源）：builder 自报（回执第 58 行：exit 0、2222/2222、fail 0、duration_ms 275272.485042，无日志路径，本席未核原始日志）；lead danger-full-access 独占代跑日志 `/tmp/pf-lead-recheck-pf-e1-four-entry-01.log`（278704 B，SHA-256 27feb09b5959a9f58756783db553469ca267d4da5ecf0e04c9741d45f246d12a，末段 tests 2222 / pass 2222 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 271736.960417）与 `.exit`（2 B，内容 `0\n`，SHA-256 9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa）本席实读；I→D 仅 7 个 docs 文件。**本席未独立重跑全量**，也未把 lead 代跑说成 builder 自跑。详见 `full-check-and-verdict.md`、`full-check-raw.log`。
- 被审证据抽验：`source-spotcheck.log`（capture 调用点、纯函数定义/调用、四命令 NO_MATCHES、verifyContractSeal 两处、auto/model explain/MCP 别名、新增测试计数 26）；`criterion-evidence.md`（1×6 核对表与反例保留）。
- **本席自己交付门的真实先红→后绿（同一命令，独立 base=55c0b5d5aee9c5cbfb294d48c558de83645a271b，非被审 S3）**：先红 = 初稿回执实跑 **exit 1**，summary errors=28 / warnings=0（CR-04 无 backtick 路径、CR-06 无红→绿记录、CR-12 证据文件未声明）；原始 JSON `own-check-return-draft.log`，退出码 `own-check-return-draft.exit`。随后补齐 `## 变更文件` 全部证据路径与验证记录（含本段）；后绿 = 同一命令 **exit 0**，`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`；原始 JSON `own-check-return-final.log`，退出码 `own-check-return-final.exit`。

## Findings

无 P0/P1/P2 验收缺陷：本审计 C1–C5 与 PF-E1-FOUR-ENTRY-01 的 C1–C6 均 met。未发现需返工或降级的证据矛盾。

## 派单预算

- 有效分钟 60、可延长 20（source=package）；本席在预算内完成，未申请扩展；calls/tokens=unknown；估算不是新的权限/花费授权。

## 未验证

- builder 回执第 58 行的全量 `npm run check`（exit 0、2222/2222、duration_ms 275272.485042）无日志/exit 路径，本席无法核原始日志，只记 builder 自报；由 builder/lead 如需可补原始日志。
- 本席未独立重跑全量 `npm run check`（任务 C5 明确不要求）；仅读回 lead 独占代跑日志并实跑定向测试/typecheck/docs:check。
- builder C6 的历史先红（三文件旧夹具 exit 1，109/106/3）为 builder 自报，本席未重演；本席实跑其 final 绿态 135/135。
- 真实模型/网络、真实 DSH MCP host handshake、真实 managed detached executor/宿主、E1 信任根/owner 记录/seal/签发、E1-B 与完整 E1 收口均不在本包，未验证；E1 仍 BLOCKED。
- 席位血缘/模型不能由本地台账核对（`run-ledger.txt` total=0），交 lead 与人工复核。

## 自决记录

- 只读审计：仅写本审计回执与 `docs/engineering/evidence/PF-STAGE-AUD-04/**`，未改被审内容、未 commit/push/gate。
- 按任务 C5 不重跑全量，只读核对 lead 独占代跑日志；不把 builder 自报与 lead 代跑混同。
- 只在单包范围内给三选一结论；不把 E1-A 的 ACCEPTED 外推为完整 E1 收口。

## 需要人工复核

- 最终验收由 lead 裁定；本回执的 ACCEPTED 仅为审计建议。
- 独立性仅以「lead 派工的 DSH 子会话 + 写入边界 + owner 字段」为弱证据，模型/会话血缘不能由本地台账核对（`run-ledger.txt` total=0）。
- lead 全量日志未嵌入 commit OID，对 final 的绑定基于 I→D 仅 7 个 docs 文件、worktree clean、时点，属间接绑定；如需强证明请留存带 OID 的运行记录或按要求重跑。

## 经验系统交付检查

- adopted OP-006：对被审包做 doc_impact（note）↔ 回执 `## 变更文件`（17 条）↔ 实际 diff（18 路径减去回执）交叉核对，无 update 遗漏。
- adopted OP-008：全量仅只读核对 lead 独占代跑日志与 builder 自报，区分两次运行的 duration，未把并发/代跑写成 builder 自跑或本席重跑。
- adopted L-001：核对四入口同一失败 snapshot 的同码测试（tests/e1-four-entry.test.ts:513–530）与共享纯判定，确认同码原因来自共享函数。
- not adopted OP-009/OP-006(实现侧)/OP-002/OP-003/L-002：属实现或与本只读审计无关，未改代码/测试/配置/账本。
- new：无新增（未写 GEN/账本/kit）。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

- 席位：本回执由 lead 派工的 DSH 子会话 `auditor-stage-04` 完成，仅做独立只读审计，不是外部执行器；被审回执 owner=builder，与本席不同。
- 写入范围：主仓开工 HEAD 55c0b5d5aee9c5cbfb294d48c558de83645a271b（审计 setup，父 90bc811）；被审 worktree HEAD 5fe580ea…、status 空（`pre-status.txt`）。本席全程仅在主仓写 `docs/engineering/tasks/交付-PF-STAGE-AUD-04.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-04/**`；未 checkout/reset/stash/commit/push/gate；未改被审 task/book/源码/测试/证据/配置/账本。收尾见 `post-status.txt`。
- 可证的独立性：本席是 lead 派工的子会话，被审实现与交付在派工时已完成；所有结论来自本席执行的 git/Node/测试命令与只读读回。不能证者：`node src/cli.ts runs --task=PF-STAGE-AUD-04 --role=auditor --json` total=0（`run-ledger.txt`），无本地台账可核模型/会话血缘；owner 为自述，交人工复核。
