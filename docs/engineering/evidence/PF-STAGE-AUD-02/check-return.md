# PF-STAGE-AUD-02 · C3 被审回执形式与 check-return 证据

- 审计日期：2026-12-22；审计席：auditor-stage-02。
- 基线 S：`f5b875e048c6954b852a9ed6ef9114367790dccd`。全部 check-return 命令均在各自 worktree cwd 独立执行，退出码直接捕获。

## 1. 本席独立执行的 check-return（三支 final worktree）

| 包 / cwd | 命令 | exit | 完整 JSON |
|---|---|---|---|
| PF-AUTHOR-ROLE-02 / `.worktrees/pf-author-role-02` | `node src/cli.ts check-return --task=docs/engineering/tasks/PF-AUTHOR-ROLE-02.task.json --receipt=docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md --base=f5b875e048c6954b852a9ed6ef9114367790dccd --json` | **0** | `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}` |
| PF-EXEC-BRIEF-01 / `.worktrees/pf-exec-brief-01` | `node src/cli.ts check-return --task=docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json --receipt=docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md --base=f5b875e048c6954b852a9ed6ef9114367790dccd --json` | **0** | `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}` |
| PF-RECEIPT-HELPER-01 / `.worktrees/pf-receipt-helper-01` | `node src/cli.ts check-return --task=docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json --receipt=docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md --base=f5b875e048c6954b852a9ed6ef9114367790dccd --json` | **0** | `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}` |

结论：三支 actual exit 0、ok true、errors 0、warnings 0、findings []；没有需要逐条评估的 warning/error。这不是照抄起草值，而是本席在本轮 final worktree 实际重跑的结果（cwd 见上表各行）。

## 2. final 回执形式读回

用 Node 读 actual receipt bytes，校验 frontmatter 六字段与全部 H2（忽略正文代码围栏内的 H2 由 check-return 负责），逐支与 task.output_schema.sections 比对：

| 包 | frontmatter 六字段 | owner | status | last_verified | verified_against | H2 与 output_schema |
|---|---|---|---|---|---|---|
| AUTHOR | 6/6 非空 | builder-author-02 | DONE_WITH_UNVERIFIED | 2026-12-22 | e6c2f19818ea8702c69fc6eafbaecef264368b89 | 10/10，顺序完全一致 |
| EXEC | 6/6 非空 | builder-exec-01 | DONE_WITH_UNVERIFIED | 2026-12-22 | 568b2824357fab000caa68cd1fd53a74f5890494 | 10/10，顺序完全一致 |
| RECEIPT | 6/6 非空 | builder-receipt-01 | DONE_WITH_UNVERIFIED | 2026-12-22 | f85df6a96075a0b14463e02c9c55bcf5be6c3382 | 10/10，顺序完全一致 |

三包一致的 10 节顺序（与各 task JSON `output_schema.sections` 完全相同）：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。

逐支必要节内容读回：

- AUTHOR 回执第 1–8 行六字段、第 10–123 行 10 节；EXEC 第 1–7 行六字段、第 12–100 行 10 节；RECEIPT 第 1–7 行六字段、第 10–91 行 10 节。逐条判据 C1–C6 在 `## 逐条判据结论` 中显式给出结论与证据位置（AUTHOR:34–39；EXEC:30–35；RECEIPT:30–35），与 18 条判据核对见 criterion-evidence.md。
- 未验证非空且不是伪装通过：AUTHOR 两 bullet（跨平台/Node 版本、更新提交后的 check-return）；EXEC 五 bullet（gate/push/merge 未做、平台、并发/断电注入、四入口接线、旧失败已由 lead 裁决补报）；RECEIPT 四 bullet（平台、机械预检能力边界、并发压力、未接 CLI/MCP）。AUTHOR:88–89、EXEC:51–57、RECEIPT:51–56。
- `## 自决记录` 非空；`## 需要人工复核` 非空（EXEC:67–69 为“无。”，无未决；RECEIPT:67–69 记已裁决口径与 lead 复核；AUTHOR:100–103 列复核点）；`## 需要决定` 均以六字段逐行给裁决/状态（AUTHOR:105–112、EXEC:71–87、RECEIPT:71–78），check-return 接受其格式。
- `## 本次发现` 三支均为“无新增”（AUTHOR:121–123、EXEC:98–100、RECEIPT:89–91）；无需要 lesson 的新发现。
- `## 变更文件`：三支均逐路径列出实际改动、仅省略回执自身（CR-12 边界）：AUTHOR 11 行、EXEC 9 行、RECEIPT 11 行；程序化比较无 missing/extra。详见 scope-and-boundaries.md §2。
- `doc_impact`：AUTHOR update 四项全部落地；EXEC/RECEIPT note 与无既有文档改动一致（见 scope-and-boundaries.md §4）。

## 3. verified_against 与 C1 链证据一致性

C1 证据（chain-integrity.md §3）读回三包 *最终回执* 的 frontmatter：AUTHOR `e6c2f198…`、EXEC `568b2824…`、RECEIPT `f85df6a…`；`git cat-file -t` 均为 commit，`git merge-base --is-ancestor <VA> HEAD` 均 exit 0，且分别是 D1、I、D：实现或实现+证据提交，**均不是 final**。本席核对回执字面值与上述 final 值一致，不把非 final 误写为 final。各 commit 的 subject 和链见 C1 证据 §2–§3。

## 4. 状态口径与矛盾检查

- 三份被审回执原样保持 `status: DONE_WITH_UNVERIFIED`，没有被本席改写成 DONE，也没有把 builder 说成自跑全量通过。
- 三支 builder 的回执/C5 声明：全量 `npm run check` 是由 **lead 的 danger-full-access shell** 在 pre-final HEAD 代跑通过（AUTHOR f87943df… 2004/2004；EXEC 1b6b59a0… 2026/2026；RECEIPT b4044ea3… 2024/2024）；builder 子会话自己的 workspace-write 沙箱曾因 `/bin/ps` EPERM 使 4 个 watchdog 测试失败。二者在回执中区分清楚；本席未把两者混为 builder 自跑，也未把日志核对冒充成本席独立全量重跑（详见 full-check-and-verdict.md）。
- AUTHOR 的 `verified_against` 指向 D1 而不是含回执的 final；EXEC 指向 I；RECEIPT 指向 D。这是显式采用“verified_against 对齐受测实现/证据提交”的仓库口径，并且有可达性证据（§3），不构成不存在的 final 声明。
- 已注明的非阻断文档观察：AUTHOR C6.md 的提交描述停在“D2=git rev-parse HEAD after committing …（最终 OID 见最终回报）”，C5 旧失败段落后由 lead 通过结果覆盖；final OID 由本席的 git 读回（ec9e6a1d…）确认存在。详见 full-check-and-verdict.md 的 observations。

## 5. 本席自己的回执 delivery check-return

本席写回执后，按**本审计任务**的 base（主仓 setup HEAD `facd7da23dbe5e076533406a4f22b8e03de65a07`）执行：
```text
node src/cli.ts check-return --task=docs/engineering/tasks/PF-STAGE-AUD-02.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-02.md --repo=. --base=facd7da23dbe5e076533406a4f22b8e03de65a07 --json
```
本席实际收口过程（同一命令）：

- **先红**：初稿回执落盘后第一次运行，真实 exit **1**，JSON summary errors=1 / warnings=1，findings 为 CR-06（`No red-before-green record: need "先红" before "后绿", or exit 1 before exit 0`）与 CR-12 warning（回执自身被列入 `## 变更文件` 对照）。本席据实修正：在回执“验证证据”记录先红/后绿，并把回执自身从 `## 变更文件` 的 backtick bullet/路径文本中排除（CR-12 口径）。
- **后绿**：最终运行 **exit 0**，stdout 完整 JSON = `{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`，stderr 为空。警告/错误数为 0，无需逐条豁免；此前 CR-12 warning 已通过修正消除，未隐藏失败。

未使用被审链的 S 作为本审计 base；本审计 base 为 `facd7da23dbe5e076533406a4f22b8e03de65a07`（主仓 setup HEAD）。
