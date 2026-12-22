# PF-STAGE-AUD-04 / C5 — 全量检查复核、未验证与单包三选一裁决

- 日期：2026-12-23。原始读回日志：`full-check-raw.log`。

## 一、三类全量事实严格区分

| 来源 | 事实 | 原始证据 | 本席如何对待 |
|---|---|---|---|
| builder 自报 | 回执:58 写 `npm run check`（独占完整运行）exit 0；tests 2222 / pass 2222 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 275272.485042；未出现 `/bin/ps` watchdog 失败 | 仅回执自述，无日志/exit 路径 | 只记 **builder 自报**；本席不能核原始日志，也不视为自己重跑 |
| lead 独占代跑 | lead 在 final worktree、DSH danger-full-access 下独占复跑（lead 派工消息） | `/tmp/pf-lead-recheck-pf-e1-four-entry-01.log`、同前缀 `.exit` | 本席 **只读读回**并重算哈希/汇总；非 builder 自跑、非本席重跑 |
| 本席（auditor-stage-04） | 本席实跑定向测试 26/26、135/135、typecheck、docs:check、check-return；**未重跑全量 npm run check** | 本目录各 log/exit | 仅这些是审核席自己的实跑 |

## 二、lead 全量日志/exit 实读（本席读回）

- `ls -l`：log 278704 bytes；exit 2 bytes（mtime Dec 23 00:34）。
- 退出码文件 `od -c`：内容 `0\n`；**exit 0**。
- SHA-256（本席 `shasum -a 256` 重算）：
  - log = `27feb09b5959a9f58756783db553469ca267d4da5ecf0e04c9741d45f246d12a`
  - exit = `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa`
  - 与任务书起草时给定值逐字一致。
- tail 汇总（log 末尾）：`ℹ tests 2222`、`suites 0`、`pass 2222`、`fail 0`、`cancelled 0`、`skipped 0`、`todo 0`、`duration_ms 271736.960417`。
- `grep -c '/bin/ps'` log = 0（无 watchdog 失败行）；log 开头为 `> project-flow@0.1.0 check` / `npm run typecheck && npm test`。
- 与 builder 自报 duration（275272.485042）不同，属两次不同运行；本席按事实分列，不混同。

## 三、全量结果对 final 范围的覆盖

- I→D `git diff --name-status 91073294… 5fe580ea…` 仅 7 个新增 docs 文件：`docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C1.md`…`C6.md` 与 `docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md`；`--stat` 7 files changed, 254 insertions(+)。
- `git diff --name-only I D -- src tests plugin skills scripts` 为空：无 src/test 变更。
- 因此 lead 全量运行（若在 final 或仅含 I 时的代码树）覆盖的代码/测试范围与 final D 相同；docs-only 的 I→D 增量不改变 2222 全量结果。本席实跑的定向 135 项含 final 工作树。
- 说明：lead 日志未嵌入 commit OID，对 D 的绑定依据为 I→D 仅文档 + worktree clean + 测试时点，属间接绑定，已列入「需要人工复核」。

## 四、未验证与不影响结论的理由

- builder 全量原始日志/exit 不可得 → 仅 builder 自报；不影响本包结论，因为 lead 独占代跑日志已实读且覆盖 final 范围，本席又实跑定向测试与 typecheck/docs:check。
- 本席未独立重跑全量（C5 明确不要求）；不是缺陷。
- builder C6 的历史先红（`node --test tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts` exit 1，tests 109/pass 106/fail 3）为 builder 自报，本席未重演；本席实跑其 final 绿态 135/135。
- 不在本包范围/未验证：真实模型调用/网络、真实 DSH MCP host handshake、真实 managed detached executor/宿主、E1 信任根/owner 记录/seal/签发、E1-B 与完整 E1 收口；完整 E1 仍 BLOCKED。

## 五、单包三选一裁决

**ACCEPTED（仅 PF-E1-FOUR-ENTRY-01 单包）**。

- 该包 C1–C6 均 met；本席实跑 check-return exit 0（0 errors/0 warnings）、26/26、135/135、typecheck/docs:check exit 0；范围/链/字节/canonical 全部一致；未发现 P0/P1/P2 验收缺陷。
- 未验证项不推翻本结论（见第四节，属自报日志缺失与本包非目标）。
- **E1-A 的 ACCEPTED 不等于完整 E1 收口：E1 仍 BLOCKED**；真实模型/宿主/信任根/owner 签发/E1-B 不在本包。
- 审计自身判据 C1–C5 逐条：C1 met、C2 met、C3 met、C4 met、C5 met。

## 六、独立性记录

- 席位：本回执由 lead 派工的 DSH 子会话 `auditor-stage-04` 完成，独立只读审计，未参与 PF-E1-FOUR-ENTRY-01 实现；被审回执 owner=builder，与本席不同。
- 写入范围：仅主仓 `docs/engineering/tasks/交付-PF-STAGE-AUD-04.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-04/**`；未改被审 task/book/src/tests/证据/回执/配置/账本；未 checkout/reset/stash/commit/push/gate。
- 主仓开工 HEAD 55c0b5d5aee9c5cbfb294d48c558de83645a271b（审计 setup，父 90bc811）；被审 worktree 全程 HEAD 5fe580ea… 且 `git status --porcelain -uall` 0 行；主仓开工/收尾状态见 `pre-status.txt`/`post-status.txt`。
- 可证的独立性：本席为 lead 派工的子会话，被审包工作已完成，全部结论来自本席执行的 git/Node/测试命令与只读读回。
- 不能证者：`node src/cli.ts runs --task=PF-STAGE-AUD-04 --role=auditor --json` total=0（`run-ledger.txt`），本地台账无记录可核模型/会话血缘；owner 为回执自述。此项交「需要人工复核」。
