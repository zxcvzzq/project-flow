# C4 证据持久化抽查 — PF-STAGE-AUD-01

取码方式同 chain.md：`git cat-file -t "<commit>:<path>"`（命令替换后取 `echo "exit=$?"`，无管道）。12+ 条全部命中 exit 0，结论只写可达/不可达。

## 1. 抽查表

| # | path | 声明 commit | cat_file exit | 基线 c423749 | 结论 |
|---|---|---|---|---|---|
| 1 | docs/engineering/evidence/PF-GATE-01B/observations.json | 4ddff18 | 0（blob=声明 8034182c） | 同 blob | 可达 |
| 2 | …/PF-GATE-01B/boundary.md | 4ddff18 | 0（add4e26f） | 同 blob | 可达 |
| 3 | …/PF-GATE-01B/regression.md | 4ddff18 | 0（1876ba45） | 同 blob | 可达 |
| 4 | …/PF-GATE-01B/mapping.md | 4ddff18 | 0（55eda140） | 同 blob | 可达 |
| 5 | …/PF-GATE-01B/red-before-green.txt | 4ddff18 | 0（0c8fb28b） | 同 blob | 可达 |
| 6 | …/PF-GATE-01B/regression-baseline-compare.txt | 4ddff18 | 0（984e7ab9） | 同 blob | 可达 |
| 7 | …/PF-GATE-01B/boundary-probe.txt | 4ddff18 | 0（11dc9e70） | 同 blob | 可达 |
| 8 | docs/DESIGN.md（回执声明 784dba86@D） | 4ddff18 | 0 | 可达但 blob=68ebb17f（后续改写） | 可达 |
| 9 | docs/engineering/evidence/PF-CHECK-01-FIX/observations.json | 2e3cac8 | 0（=声明 bdbb4000） | 同 blob | 可达 |
| 10 | …/PF-CHECK-01-FIX/stage-count.md | 2e3cac8 | 0（=声明 8e7e46fb） | 同 blob | 可达 |
| 11 | …/PF-CHECK-01-FIX/regression.md | 2e3cac8 | 0（=声明 54249d66） | 同 blob | 可达 |
| 12 | docs/engineering/evidence/PF-CONTRACT-01-AUD/managed-bypass.mjs | f06d468 | 0（blob） | exit 0 同路径可达 | 可达 |

## 2. 必答问题

- **是否有证据只存在于 /tmp 或临时 clone？** GATE-01B 回执 commands 引用的执行现场 `.scratch/gate01b/regression/base-A`（临时 clone）中的运行结果已落盘为 #1–#7 提交（本席验证可达）；CONTRACT-01 的 dispatch 提示词产物写向 /tmp（`--out=/tmp/pf-contract-01.prompt.md`），其 SHA-256 f43cf3bb…/bb8f3c37… 仅存于 AUD 回执文字——/tmp 原件不持久、且因任务包判据后续再基线（见 version-hash §5a），**本环境无法原位复现该提示词**。该两项属文字引用级证据，登记为限制（P2），非谎报。
- **是否有证据被后续提交删除或改写？** 基线 `ls-tree` 对照：12 条中仅 #8 `docs/DESIGN.md` 在 D 之后被主线改写（784dba86→68ebb17f），其余声明 blob 与基线逐条一致；未发现被删除的证据路径。
- **是否有 manifest 指向仓外路径而仓内无对应对象？** 两个 FIX manifest 指向的 blind-packet/inventory 等仓外文件**均实际存在**（independence.md §3 ls 记录）；反向问题存在：**CHECK-01 原始与 GATE-01B 原始的 manifest 在本机完全缺失**，其“仓外受控位置”声明无对象可核 → 记 unverified（P1：影响原始链的正式收口凭据完备性，但原始裁决本就是 CHANGES_REQUESTED、由 FIX 承接，不改变已收口结论）。
- **PF-GATE-01B-RECOVERY.md 独立复核（不采信索引）**：`git cat-file -t ca68843/151193a/3cd20f2` 均 commit exit 0；`git merge-base --is-ancestor <三者> c423749` exit 0（经合并 bf98d67/acbfd82 接入）；U=151193a 仅审计 setup（其 tree 下 PF-GATE-01B-AUD 证据 0 文件，符合“证据在 V”的记录）；`diff` V=3cd20f2 与 c423749 的 `git ls-tree -r docs/engineering/evidence/PF-GATE-01B-AUD/`（58 文件）→ **逐 blob 相同**，恢复档案字节未变；`交付-PF-GATE-01B-AUD.md` blob 549a2f2b 在 V 与基线一致，在 ca68843 不存在（exit 128，符合时序：AUD 回执晚于 builder 回执）。恢复索引所述全部独立复现成立。

## 3. 分级

- 不可达：除 `1874e23`（已知悬空，属裁决记载对象而非被引用证据，无 P0/P1 影响）外，**抽查 12 条全部可达**。
- P1：原始链（907f9ec/4ddff18）provenance manifest 缺失、GATE 线台账 0 行——持久化“来源”腿不全（对象腿完整）。
- P2：DESIGN.md 声明后改写（正常演进）、/tmp 提示词原件不可复现。
