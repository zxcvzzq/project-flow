# PF-STAGE-AUD-02 · C2 范围与只读边界证据

- 审计日期：2026-12-22；审计席：auditor-stage-02。
- 主仓 HEAD（审计 setup）：`facd7da23dbe5e076533406a4f22b8e03de65a07`；冻结 S：`f5b875e048c6954b852a9ed6ef9114367790dccd`。
- 三支最终 HEAD：AUTHOR `ec9e6a1dc55809c0dcd767359de2620227a0cd6b`、EXEC `db8466a02b59d7fe80b857d6cbc60bda63cb289a`、RECEIPT `064bdf6c3df76702789da1cf72e8ef7cc283513f`。

## 1. 本席实际执行的 diff（各 worktree cwd）

命令（逐支、退出码直接读取）：
`git -c core.quotePath=false diff --name-status --no-renames '${S}..HEAD'`；`git diff --stat '${S}..HEAD'`；`git diff --check '${S}..HEAD'`；`git status --porcelain -uall`；`git diff --summary '${S}..HEAD'`。

| 包 | diff --name-status | --stat | diff --check | worktree status -uall |
|---|---|---|---|---|
| PF-AUTHOR-ROLE-02 | 12 路径（见下）exit 0 | 12 files changed, 833 insertions(+) | exit 0，无输出 | 空 |
| PF-EXEC-BRIEF-01 | 10 路径（见下）exit 0 | 10 files changed, 2525 insertions(+) | exit 0，无输出 | 空 |
| PF-RECEIPT-HELPER-01 | 12 路径（见下）exit 0 | 12 files changed, 2343 insertions(+) | exit 0，无输出 | 空 |

### PF-AUTHOR-ROLE-02：12 路径

```text
M	AGENTS.md
A	docs/engineering/evidence/PF-AUTHOR-ROLE-02/C1.md
A	docs/engineering/evidence/PF-AUTHOR-ROLE-02/C2.md
A	docs/engineering/evidence/PF-AUTHOR-ROLE-02/C3.md
A	docs/engineering/evidence/PF-AUTHOR-ROLE-02/C4.md
A	docs/engineering/evidence/PF-AUTHOR-ROLE-02/C5.md
A	docs/engineering/evidence/PF-AUTHOR-ROLE-02/C6.md
A	docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md
A	skills/project-flow-author/SKILL.md
A	skills/project-flow-author/references/author-checklist.md
M	skills/project-flow/SKILL.md
A	tests/project-flow-author-skill.test.ts
```

### PF-EXEC-BRIEF-01：10 路径

```text
A	docs/engineering/evidence/PF-EXEC-BRIEF-01/C1.md
A	docs/engineering/evidence/PF-EXEC-BRIEF-01/C2.md
A	docs/engineering/evidence/PF-EXEC-BRIEF-01/C3.md
A	docs/engineering/evidence/PF-EXEC-BRIEF-01/C4.md
A	docs/engineering/evidence/PF-EXEC-BRIEF-01/C5.md
A	docs/engineering/evidence/PF-EXEC-BRIEF-01/C6.md
A	docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md
A	src/core/exec-contract.ts
A	src/tools/exec-contract.ts
A	tests/exec-contract.test.ts
```

### PF-RECEIPT-HELPER-01：12 路径

```text
A	docs/engineering/evidence/PF-RECEIPT-HELPER-01/C1.md
A	docs/engineering/evidence/PF-RECEIPT-HELPER-01/C2.md
A	docs/engineering/evidence/PF-RECEIPT-HELPER-01/C3.md
A	docs/engineering/evidence/PF-RECEIPT-HELPER-01/C4.md
A	docs/engineering/evidence/PF-RECEIPT-HELPER-01/C5.md
A	docs/engineering/evidence/PF-RECEIPT-HELPER-01/C6.md
A	docs/engineering/evidence/PF-RECEIPT-HELPER-01/fixtures/invalid-receipt.md
A	docs/engineering/evidence/PF-RECEIPT-HELPER-01/fixtures/valid-receipt.md
A	docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md
A	src/core/receipt-helper.ts
A	src/tools/receipt-helper.ts
A	tests/receipt-helper.test.ts
```

形态：`git diff --summary S..HEAD` 对所有新增项均报 `create mode 100644`；AUTHOR 的两个 M 项为已跟踪文本文件修改且保留原 mode；无删除、重命名、符号链接、子模块、类型/权限变化。`git diff --numstat S..HEAD` 每行均为数字插入/删除（全为新增 100644），无二进制 `-\t-\t` 行。`git diff --check` 三支均 exit 0 且无输出。

## 2. allowed_paths / forbidden_paths / 回执变更清单逐路径核对

用 Node 读取三包 task JSON、三支 final diff（`git -C <worktree> -c core.quotePath=false diff --name-only --no-renames S..HEAD`）和最终回执 `## 变更文件` 的 bullet 中 backtick 路径，按 allowed 的精确项或 `/**` 前缀匹配、forbidden 的精确/前缀匹配，同时做 CR-12 的 receipt 排除边界核对。实测输出：

```json
{"id":"PF-AUTHOR-ROLE-02","n":12,"outOfAllowed":[],"inForbidden":[],"listed":11,"expected":11,"missing":[],"extra":[],"receiptExcluded":true}
{"id":"PF-EXEC-BRIEF-01","n":10,"outOfAllowed":[],"inForbidden":[],"listed":9,"expected":9,"missing":[],"extra":[],"receiptExcluded":true}
{"id":"PF-RECEIPT-HELPER-01","n":12,"outOfAllowed":[],"inForbidden":[],"listed":11,"expected":11,"missing":[],"extra":[],"receiptExcluded":true}
```

- AUTHOR：12 个实际 diff 路径全在 allowed；回执列 11 项（省略回执自身，CR-12 口径），与 diff 去掉回执后的 11 项完全相同；无少报、多报、禁改项。
- EXEC：10 个实际 diff 路径全在 allowed；回执列 9 项恰好等于 diff 去掉回执后的 9 项；无缺/多/禁止。
- RECEIPT：12 个实际 diff 路径全在 allowed；回执列 11 项恰好等于 diff 去掉回执后的 11 项；无缺/多/禁止。
- 三包 diff 均未包含 task JSON、任务书、旧任务/证据/回执、`src/cli.ts`、既有规则/解析器/测试、`docs/kit/**`、账本、配置、依赖；未改 lockfile、`package.json`、`.flow.json`、`gate.json`。AUTHOR 的 `AGENTS.md`、`skills/project-flow/SKILL.md` 在其 allowed_paths 内（另有 doc_impact.update 声明），不是越界改。

## 3. task validate

逐支在各自 worktree cwd 执行 `node src/cli.ts task validate --task=docs/engineering/tasks/<ID>.task.json --json; echo __EXIT__$?`：

| 包 | exit | ok | errors | warnings |
|---|---|---|---|---|
| PF-AUTHOR-ROLE-02 | 0 | true | [] | [] |
| PF-EXEC-BRIEF-01 | 0 | true | [] | [] |
| PF-RECEIPT-HELPER-01 | 0 | true | [] | [] |

（完整 JSON 的三包 `schemaVersion=1`、`role=builder`、`id` 均与任务一致；命令无 stderr 错误。）

## 4. doc_impact 与实际 diff

- PF-AUTHOR-ROLE-02：`doc_impact.update` 四项 = AGENTS.md、skills/project-flow/SKILL.md、skills/project-flow-author/SKILL.md、skills/project-flow-author/references/author-checklist.md；四项均实际改动，且均在回执 `## 变更文件`，手册/清单/测试/回执引用链齐全（详见 criterion-evidence.md）。该包 note 同时说明既有任务、回执、证据和 kit 不改：实际 diff 无任何既有任务/回执/证据/kit 改动。
- PF-EXEC-BRIEF-01：note 声明新增内部纯函数、独立工具与测试，不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，对外接线留后续任务。实际 diff 仅 3 个新增 src/test 文件 + 本包新证据 + 新回执，无既有文档/skills/AGENTS/docs/DESIGN 改动，一致。
- PF-RECEIPT-HELPER-01：同型 note；实际 diff 仅 3 个新增 src/test 文件 + 7 个新证据/夹具文件 + 新回执，无既有文档/skills/AGENTS/docs/DESIGN 改动，一致。

## 5. 审计席自己的写入范围与前后状态

- 开工时主仓 `git rev-parse HEAD`=`facd7da23dbe5e076533406a4f22b8e03de65a07`，`git status --porcelain=v1 -uall` 为空。
- 本席只在主仓工作树写入（未提交）：`docs/engineering/tasks/交付-PF-STAGE-AUD-02.md` 和 `docs/engineering/evidence/PF-STAGE-AUD-02/**`（五份证据 + 本文件/回执同目录；不含任何被审 worktree）。其余所有命令为只读。
- 没有执行 `git checkout`、`git reset`、`git stash`、`git commit`、`git push`、`gate`；未改三支 worktree（读过之后再次 `git status --porcelain -uall` 均空）。
- 未运行全量 `npm run check`（详见 full-check-and-verdict.md 的未验证项）；独立运行了三个新增测试、`npm run typecheck`、`npm run docs:check`（均 exit 0）、任务 validate 与 check-return（均 exit 0）、receipt-helper 两份夹具 CLI（exit 0/1）及全部 git 只读命令。Node 测试自身在系统临时目录写夹具，非本席的仓库交付写入。
- 预写（第一个证据文件）后 `git status --porcelain=v1 -uall` 仅见 `?? docs/engineering/evidence/PF-STAGE-AUD-02/chain-integrity.md`。全部完成并定稿后（2026-12-22）再次读回：主仓 HEAD 仍为 facd7da23dbe5e076533406a4f22b8e03de65a07；`git status --porcelain=v1 -uall` 仅 6 行：5 个 `?? docs/engineering/evidence/PF-STAGE-AUD-02/{chain-integrity,scope-and-boundaries,check-return,criterion-evidence,full-check-and-verdict}.md` 与 `?? docs/engineering/tasks/交付-PF-STAGE-AUD-02.md`（中文路径在 git 中受 quotePath 引号显示，路径实际正确）。三支被审 worktree 的 status -uall 行数均为 0。无其它路径。
