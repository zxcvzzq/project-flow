# PF-STAGE-AUD-03 / C1 链、摘要与字节绑定（独立复算）

- 日期：2026-12-22；主仓 HEAD `c27a62df481effa17549bf81d347949de4d64d16`（setup 提交，父提交即 S2）。
- 原始日志：`docs/engineering/evidence/PF-STAGE-AUD-03/chain-integrity.log`（本席脚本对本仓对象逐项只读调用 `git cat-file -t`、`git rev-parse`、`git log --reverse --format="%H %P %s"`、`git merge-base --is-ancestor`、`git show <rev>:<path>` 与当前主仓 `src/core/authoring-source-evidence.ts` 导出的 `canonicalAuthoringTaskBookDigest`；Node v24.14.1）。

## S2 与审计交付 base

- S2 `1e8f2db8b210d851b3f1fec68984d0da6196a7fe`：`cat-file -t` = commit；`rev-parse S2^{tree}` = `508b8160544aac151275327bc4dffee1d756671b`（与判据一致）。
- 主仓 HEAD `c27a62df481effa17549bf81d347949de4d64d16`：`chore(pf): freeze PF-STAGE-AUD-03 independent audit task and book`，父提交为 S2；`merge-base --is-ancestor S2 HEAD` exit 0。审计回执的 `verified_against` 记该实际交付 base，而非被审链的 S2。

## 四支 final、树与提交链

| 包 | final（commit） | tree | 与固定表 | `S2..FINAL` 链（父→子，逐项） | 连续性 |
|---|---|---|---|---|---|
| PF-TOKEN-02 | `cd794ce31f694797e17503005efc161a2f0d41d7` | `fb768581935748325355c5c6ef832400e55beb8e` | 一致；branch=head | 52d23630… → 9402dd47… → cd794ce3… | 3 commits，父连续，S2 为祖先 exit 0 |
| PF-BUDGET-GATE-01 | `14ca0accd93a21eca9cefc546242c05f848b6c47` | `07c03410171c5fbbe92bc9b853d076ab5cb13f06` | 一致；branch=head | 63f4c0e1… → 9c750264… → 14ca0acc… | 3 commits，父连续，S2 为祖先 exit 0 |
| PF-RUN-EVIDENCE-01 | `dd43935a557af1cf999707c924c5b84a5210b810` | `bbee44a295e56a28ddb3a3628d2549105676ac03` | 一致；branch=head | 52f87961… → 97e6677f… → db4453f9… → dd43935a… | 4 commits，父连续，S2 为祖先 exit 0 |
| PF-RUN-CONTINUE-01 | `1920a1e0e8fd801fe8cf6348e3addae1828014f3` | `5541a689f86b4e9cd447a6f0a4128da9f8532483` | 一致；branch=head | cf89ba85… → f4790ba0… → 1920a1e0… | 3 commits，父连续，S2 为祖先 exit 0 |

四支分支名分别为 `pf-token-02`、`pf-budget-gate-01`、`pf-run-evidence-01`、`pf-run-continue-01`，`git rev-parse HEAD` 均等于固定 final。完整 40 位 OID 与每条 `%H %P %s` 原文见 `chain-integrity.log`。四支 final worktree `git status --porcelain -uall` 均为空（`pre-status.txt`/`scope-*.log`）。

### 完整链（来自 `chain-integrity.log`）

- TOKEN：`52d236303036db1e1ac64f283c62c77794fa526f`（父 S2）→ `9402dd476fd30b8977f7514b47fd29753665fbc4` → `cd794ce31f694797e17503005efc161a2f0d41d7`。
- BUDGET：`63f4c0e1452446d4e9514ea874b1b5ffa540753f`（父 S2）→ `9c7502646297edcda5d54b681ef64328aa102274` → `14ca0accd93a21eca9cefc546242c05f848b6c47`。
- EVIDENCE：`52f87961b216516f52760cd87acf5768c1811475`（父 S2）→ `97e6677f89a48d68fae1644381bed016b963aae7` → `db4453f91906570c1c95d18d1cd94dafb3ea1814` → `dd43935a557af1cf999707c924c5b84a5210b810`。
- CONTINUE：`cf89ba85ccb04005f604f6a0d47148e1ff32ec2f`（父 S2）→ `f4790ba05615cdc33b4dfc55cfa4f12af8f913fe` → `1920a1e0e8fd801fe8cf6348e3addae1828014f3`。

## verified_against 实值（均不是 final）

| 包 | 回执 verified_against | 对象类型/主题 | 可达性 |
|---|---|---|---|
| PF-TOKEN-02 | `52d236303036db1e1ac64f283c62c77794fa526f` | commit；`feat(pf): add deterministic lossless role view` | `merge-base --is-ancestor <I> <final>` exit 0，链内第 1 个提交，非 final |
| PF-BUDGET-GATE-01 | `63f4c0e1452446d4e9514ea874b1b5ffa540753f` | commit；`feat(pf): add local budget gate core and standalone CLI (PF-BUDGET-GATE-01)` | exit 0，链内第 1 个，非 final |
| PF-RUN-EVIDENCE-01 | `52f87961b216516f52760cd87acf5768c1811475` | commit；`feat(pf): add one-shot run evidence pack and scope verification` | exit 0，链内第 1 个，非 final |
| PF-RUN-CONTINUE-01 | `cf89ba85ccb04005f604f6a0d47148e1ff32ec2f` | commit；`feat(pf): add offline run continuation decision core (PF-RUN-CONTINUE-01)` | exit 0，链内第 1 个，非 final |

四份回执 `doc_type` 均为 `delivery_receipt`，`status` 均为 `DONE_WITH_UNVERIFIED`。

## task/book 字节与 canonical 联合摘要

每包对 `docs/engineering/tasks/<ID>.task.json` 与 `docs/engineering/tasks/任务书-<ID>.md` 分别用 `git show S2:<path>`、`git show FINAL:<path>` 与 worktree 读回的字节求 SHA-256；三元相同：

| 包 | task SHA-256（S2=FINAL=WT） | 任务书 SHA-256（S2=FINAL=WT） |
|---|---|---|
| PF-TOKEN-02 | `6bac3ff1a1b5eaaa4e9f9f9aa107f19b3d23440b294dd4bfb56c43323dfa51a7`（17272 B） | `c76d79565145343773553f90c0ed318a2a80696d272e632458c50bd8018ed216`（14815 B） |
| PF-BUDGET-GATE-01 | `c41fbd7c30b58e1213db0ae3c94031c344cdaaa0e70db0c7fe264deca375942a`（17168 B） | `8dbeeb31a3115879d5ae01ebb58aaf4cb9b2b69b87a82ddd28b5b0605f84f110`（13765 B） |
| PF-RUN-EVIDENCE-01 | `cd370787b8be177fd098127b01a677825aa393ee263c08907fad7513d72285fe`（17135 B） | `5d0e30012536b53368498e9146ebc95b560494d29cc0076d78731ac1a722c9fb`（14083 B） |
| PF-RUN-CONTINUE-01 | `fb94aaa733ea59df8d1777e26b86d7703d0efad9dbed684d475de7a689cf521b`（17066 B） | `c1f5828b5512d97977d77114c37c84b8909bc5bcb576f3e677d6cf8d5dad6d05`（14168 B） |

以当前（主仓 HEAD c27a62d）`src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 独立复算，与 task `authoring.content_sha256` 及任务书 frontmatter `authoring.content_sha256` 同值：

| 包 | canonical 复算 = task 声明 = 任务书声明 |
|---|---|
| PF-TOKEN-02 | `b54ea601a9e188316cc3219a3b5bf341ed1c5b1d78143821d6fec5b0818934ec` |
| PF-BUDGET-GATE-01 | `f4651ee18b88d60d42857818a286c3363f4b107b97d36d55edd808e2456bc01c` |
| PF-RUN-EVIDENCE-01 | `797354fbbcfd91c081a4a25e64549a703e625b11ccbf6ecf922f1eef25836bfa` |
| PF-RUN-CONTINUE-01 | `45ec8fb01e44a17a0b0a53674951a1e8bad855aaf6bc0dc32ce02fdd6fec2418` |

`authoring` 仅含 `seat`/`output_ref`/`content_sha256`，task JSON 中无 `waiver`/`waive` 字段（正则 `/waiv/i` 无命中）；四包无 waiver。

## final blob 与 worktree 读回

对每支 `git diff --name-only --no-renames S2..FINAL` 的全部路径（TOKEN 10、BUDGET 17、EVIDENCE 10、CONTINUE 10，共 47 个），执行 `git ls-tree FINAL -- <path>` 取 blob，比较 `git show FINAL:<path>` 与 worktree 文件字节的 SHA-256：**47/47 相符，mismatches=0**。覆盖 task/book、回执、C1–C6 证据、新增测试、新增源码/工具及 BUDGET 的日志证据；逐文件 blob/SHA-256 见 `chain-integrity.log`。

另：task JSON 记录的 `repo.head=128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4`，其 tree 复算为 `96cdc056b565c9fa64d6a49949adb0f1d5eb4432`，与作者观察 H 一致；它是作者观察时点，不是任何被审 final。

结论：C1 全部可复算事实一致，未发现悬空、不可达、缺对象或不匹配。
