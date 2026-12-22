# C1 证据 — 固定水位、提交图与字节绑定（PF-STAGE-AUD-06）

审计对象：PF-RUN-EVIDENCE-02 final。全部命令只读，运行于被审 worktree
/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-02；
机器可读原始输出在同目录 chain-raw.txt，采集脚本 collect-chain.mjs。

## 1. 对象、树与提交链

命令（exit 均为 0；原始输出见 chain-raw.txt:5-19 与 chain-git.txt）：

- git cat-file -t OID；git rev-parse OID^{tree}
- git show-ref --verify refs/heads/pf-run-evidence-02
- git merge-base --is-ancestor S5 I、I D、S5 D（均 exit 0）
- git log --reverse --format='%H %P %s' S5..D
- git status --porcelain -uall（空，exit 0）

| 名称 | OID | 类型 | tree |
|---|---|---|---|
| S5 | d4c47c09549aaedc3bf3c3c353fc703d82b90b0d | commit | 55c2adb1fb8523fc26cacd7d344593215888e334 |
| I | e00901b20ffca12a405a503f8099af4d4fe53719 | commit | 498bddf18a1bf7e0d41a26f33710d82bc4822a3e |
| D | 3b92d9ad2d5077a183834806b152b2da7243950b | commit | bd6bc4877b37a17f88f95c5935cae04ae630959a |
| H（作者观察，不是 S5） | 875de72d2497ae75a272ab32fc353bab921a4dad | commit | 8c65db3e343aad4bfbc175200abd50e61bd805cd |

git log --reverse --format='%H %P %s' S5..D 输出恰为两提交：

1. e00901b20ffca12a405a503f8099af4d4fe53719 d4c47c09549aaedc3bf3c3c353fc703d82b90b0d feat(run-evidence): wire explicit evidence packs into foreground run
2. 3b92d9ad2d5077a183834806b152b2da7243950b e00901b20ffca12a405a503f8099af4d4fe53719 docs(pf): deliver PF-RUN-EVIDENCE-02 evidence and receipt

refs/heads/pf-run-evidence-02 指向 D；worktree HEAD=D 且 git status --porcelain -uall 为空。
被审 task JSON 的 repo.head=875de72…、repo.tree=8c65db… 是作者观察 H；H 是 S5 祖先（exit 0），但 H≠S5，
本审计未用 H 代替 S5 做 diff/check-return。

## 2. 回执 verified_against 实值

status: DONE
owner: builder-run-evidence-02
last_verified: 2026-12-23
verified_against: e00901b20ffca12a405a503f8099af4d4fe53719

该值是 I（git cat-file -t = commit；merge-base --is-ancestor I D exit 0），不是 D/final。
这是被审 builder 的声明；审计结论另见 full-check-and-verdict.md。

## 3. task/book 字节与 canonical 联合摘要

对 PF-RUN-EVIDENCE-02.task.json 与 任务书-PF-RUN-EVIDENCE-02.md 分别执行
git show S5:<path>、git show D:<path> 与 worktree 读回，git rev-parse S5:<path> / D:<path>
取 blob；SHA-256 与 blob 完全一致，且 S5=D=worktree（chain-raw.txt:29-48）：

| 文件 | blob（S5=D） | SHA-256（S5=D=WT） |
|---|---|---|
| task JSON | 935254a9c178464356ab20e018d949ee49377cad | f3ba511da029ad83e851737fe48b58a1e786bf18a0ac54cee8897ec4e043859d |
| 任务书 | 638d159a809c325586afb9fc6b1c13869a80bd99 | 6bde72c3a53b7a9d94675b5af81d59383a22308e65a20ed501a1ca276f01c35d |

用被审 final 的 src/core/authoring-source-evidence.ts 中
canonicalAuthoringTaskBookDigest(taskRaw, bookRaw) 独立复算（原始输出 chain-raw.txt:49-56）：

55d9138446a421a6ef789a701d3518738cf407e88ca3b1585cf7d3a97d1e1518

等于 task.authoring.content_sha256（task JSON:430）与任务书 frontmatter 同值。
seat=Astra，output_ref=astra-01/PF-RUN-EVIDENCE-02/v1；task JSON 无 waiver 字段（task_waiver:null）。

## 4. D 与 worktree 逐路径读回

BIND 行（chain-raw.txt:57-71）对每路径比较 git show D:<path> 的字节 SHA-256 与
worktree 实读 SHA-256；同时 git rev-parse D:<path> 为 git blob。15/15 路径 equal=true：

| 路径 | blob | SHA-256（D=WT） |
|---|---|---|
| docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json | 935254a9… | f3ba511d… |
| docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md | 638d159a… | 6bde72c3… |
| docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md | e1754906… | 49364e38… |
| docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md | 01a3fbac… | 9fba8e54… |
| docs/engineering/evidence/PF-RUN-EVIDENCE-02/C2.md | 594faddc… | 64f1de81… |
| docs/engineering/evidence/PF-RUN-EVIDENCE-02/C3.md | 1db1301f… | 4b218fbb… |
| docs/engineering/evidence/PF-RUN-EVIDENCE-02/C4.md | fdde9381… | 7debb75c… |
| docs/engineering/evidence/PF-RUN-EVIDENCE-02/C5.md | c02e3011… | 16753019… |
| docs/engineering/evidence/PF-RUN-EVIDENCE-02/C6.md | c5c34486… | 4f6236e9… |
| src/commands/run-evidence.ts | 58fd3736… | a0a61e15… |
| tests/run-evidence-runner.test.ts | 28b67ded… | 4df6793a… |
| src/commands/run.ts | e526b27d… | 15de563a… |
| src/cli.ts | 68ba1051… | f12efc10… |
| src/tools/run-evidence.ts | 121ba65a… | 7f9f255b… |
| tests/run-evidence.test.ts | b5fd8279… | d175e359… |

完整 64 位 SHA-256 与 blob 在 chain-raw.txt:57-71；无任何 mismatch、缺对象或不可达。
结论：C1 met。
