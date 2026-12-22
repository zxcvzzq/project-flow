# PF-STAGE-AUD-02 · C1 链完整性证据

- 审计日期：2026-12-22；审计席：auditor-stage-02（lead 派工的 DSH 子会话）。
- 工作目录：主仓 `/Applications/My_everything/dsh/project-flow`；三支只读命令分别在对应 `.worktrees/<branch>` cwd 执行。
- 审计 setup HEAD：`facd7da23dbe5e076533406a4f22b8e03de65a07`；冻结公共基线 S=`f5b875e048c6954b852a9ed6ef9114367790dccd`。
- 所有结论来自本席实际运行 git / Node 读回；不采信回执自报的 OID 或哈希。退出码直接读 `$?`（未用吞码管道）。

## 1. 固定锚点与对象类型

```text
$ git cat-file -t f5b875e048c6954b852a9ed6ef9114367790dccd  → commit
$ git cat-file -t ec9e6a1dc55809c0dcd767359de2620227a0cd6b  → commit
$ git cat-file -t db8466a02b59d7fe80b857d6cbc60bda63cb289a  → commit
$ git cat-file -t 064bdf6c3df76702789da1cf72e8ef7cc283513f  → commit
$ git cat-file -t 54f87e6d9e88d213324029007061a04472e82f41  → tree（S.tree）
$ git cat-file -t 055a3135c017ec8af25f78f529ea9a95f7111d25  → tree（AUTHOR.final.tree）
$ git cat-file -t 444b26c345723fd7f04aab35d417446dbe65956a  → tree（EXEC.final.tree）
$ git cat-file -t 821fb99ddf6f32fb7516caaa2535ed0e6b961c02  → tree（RECEIPT.final.tree）
```

| 锚点 | commit | tree | 与任务书固定值 |
|---|---|---|---|
| S | `f5b875e048c6954b852a9ed6ef9114367790dccd` | `54f87e6d9e88d213324029007061a04472e82f41` | 一致 |
| PF-AUTHOR-ROLE-02 final | `ec9e6a1dc55809c0dcd767359de2620227a0cd6b` | `055a3135c017ec8af25f78f529ea9a95f7111d25` | 一致 |
| PF-EXEC-BRIEF-01 final | `db8466a02b59d7fe80b857d6cbc60bda63cb289a` | `444b26c345723fd7f04aab35d417446dbe65956a` | 一致 |
| PF-RECEIPT-HELPER-01 final | `064bdf6c3df76702789da1cf72e8ef7cc283513f` | `821fb99ddf6f32fb7516caaa2535ed0e6b961c02` | 一致 |

逐支 `git merge-base --is-ancestor <S> HEAD` 实测 exit 0（三支 S 均为 final 祖先）。每支 `git status --porcelain -uall` 输出为空。读取后再次检查仍为空（见 scope-and-boundaries.md）。

## 2. S..FINAL 完整提交链（本席执行 `git log --reverse --format='%H %P %s' S..FINAL`）

### PF-AUTHOR-ROLE-02（HEAD=ec9e6a1dc55809c0dcd767359de2620227a0cd6b）

```text
e6c2f19818ea8702c69fc6eafbaecef264368b89 f5b875e048c6954b852a9ed6ef9114367790dccd docs(author): add author role book and checklist for PF-AUTHOR-ROLE-02
f87943df84c2271a1510a49e28ac5f7025b61f57 e6c2f19818ea8702c69fc6eafbaecef264368b89 docs(author): deliver PF-AUTHOR-ROLE-02 evidence and receipt
ec9e6a1dc55809c0dcd767359de2620227a0cd6b f87943df84c2271a1510a49e28ac5f7025b61f57 docs(author): record lead full-access check pass for PF-AUTHOR-ROLE-02
```

### PF-EXEC-BRIEF-01（HEAD=db8466a02b59d7fe80b857d6cbc60bda63cb289a）

```text
568b2824357fab000caa68cd1fd53a74f5890494 f5b875e048c6954b852a9ed6ef9114367790dccd feat(pf): add execution contract compiler and drift preflight
1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb 568b2824357fab000caa68cd1fd53a74f5890494 docs(pf): seal PF-EXEC-BRIEF-01 delivery receipt and final audit
db8466a02b59d7fe80b857d6cbc60bda63cb289a 1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb docs(pf): record lead full-check pass for PF-EXEC-BRIEF-01
```

### PF-RECEIPT-HELPER-01（HEAD=064bdf6c3df76702789da1cf72e8ef7cc283513f）

```text
f85df6a96075a0b14463e02c9c55bcf5be6c3382 f5b875e048c6954b852a9ed6ef9114367790dccd feat(pf): add deterministic receipt skeleton and mechanical preflight (PF-RECEIPT-HELPER-01)
6f58062bf32f2073f7a0cbbf8acea71d483114af f85df6a96075a0b14463e02c9c55bcf5be6c3382 docs(pf): deliver PF-RECEIPT-HELPER-01 receipt and scope evidence
b4044ea326be4ac019893d55369b6b6046ddbed1 6f58062bf32f2073f7a0cbbf8acea71d483114af docs(pf): record final full-suite result for PF-RECEIPT-HELPER-01
064bdf6c3df76702789da1cf72e8ef7cc283513f b4044ea326be4ac019893d55369b6b6046ddbed1 docs(pf): record lead full-suite pass and decision for PF-RECEIPT-HELPER-01
```

三条链均从 S 出发、每个父指针相接、无悬空；`git rev-parse` 的 HEAD 与任务书固定 final 一致。

## 3. 最终回执 verified_against 的实值、可达性与所指提交

| 包 | 最终回执 frontmatter 值 | 对象类型 | 实值所指提交（subject） | 祖先检查 | 是否 final |
|---|---|---|---|---|---|
| PF-AUTHOR-ROLE-02 | `e6c2f19818ea8702c69fc6eafbaecef264368b89` | commit | docs(author): add author role book and checklist for PF-AUTHOR-ROLE-02 | `git merge-base --is-ancestor <VA> HEAD` exit 0 | 否，D1 实现提交；final 为 ec9e6a1d… |
| PF-EXEC-BRIEF-01 | `568b2824357fab000caa68cd1fd53a74f5890494` | commit | feat(pf): add execution contract compiler and drift preflight | exit 0 | 否，I 实现+证据提交；final 为 db8466a0… |
| PF-RECEIPT-HELPER-01 | `f85df6a96075a0b14463e02c9c55bcf5be6c3382` | commit | feat(pf): add deterministic receipt skeleton and mechanical preflight (PF-RECEIPT-HELPER-01) | exit 0 | 否，D 实现提交；final 为 064bdf6c… |

说明：上述是三条最终回执 frontmatter 的字面值，均为可解析且位于本包 S..FINAL 链上的 commit；都不是 final。本席不把它们充当 final，也不用 final OID 覆盖声明。三支 builder 均采用“verified_against=受测实现提交，final HEAD=其后的回执/收尾提交”的口径。

## 4. task JSON / book 在 S 与 FINAL 的原字节一致性与 canonical 联合摘要

本席用 Node `execFileSync('git',['show', S|HEAD + ':' + path], {encoding:'buffer'})` 取原字节后逐字节比较，并用当前 `src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(rawTask, rawBook)` 复算。

| 包 | task.json SHA-256（S=FINAL） | 书 SHA-256（S=FINAL） | authoring.content_sha256（任务 JSON = 书） | canonical 复算值 | 相等 | waiver |
|---|---|---|---|---|---|---|
| PF-AUTHOR-ROLE-02 | `baf628f617796d69f5e2169636035f07ae9e032b87b54d44553c09d798c1ea2f` | `bfc837c672da512478025bdd52fd0dc04f67ce3051206c448d42ab9433116942` | `3cae4ec6f09aa342949b3c7c3efe0afbc87df39eab778a82d9564aee8121d2ba` | 同值 | true | null |
| PF-EXEC-BRIEF-01 | `3caf2b15ba3d599ada7cf921e5426ec137b2e7addd6893dc01f4cf9eda00d237` | `057c745e4bab28969fbb1ec86aca9c57300c87f2a6922889f82d6be1f517d2ff` | `1f590a20588ae8a3de5383c25a75821eabcba2a2dc1af627a4807f9294799195` | 同值 | true | null |
| PF-RECEIPT-HELPER-01 | `d619cbd6f098a8d27a9b5e856a36d5d26f596e6c7a3db5d5ec16ab7ff9cd071d` | `113f722eafd0ae787bfd6d217e4a46b3faf512deb9997f4fbc844c689e81bcbf` | `ecae628b10f090814142dd49cac604b614f720cd8d5b41e99accd173589b79ff` | 同值 | true | null |

三包 `taskSame=true`、`bookSame=true`、`taskEq=true`、`bookEq=true`，`seat=Astra`、`plan_version=1`、`output_ref=astra-01/<ID>/v1`；三处起草给定摘要 A/B/C 均独立复算得到相同值。S 与 FINAL 的 task/book 字节未变，故三包 task/book 是只读输入而非 builder 改动。

## 5. FINAL 提交对象 vs worktree 读回（本席用 git show 与 readFileSync 对照）

三组命令均在各自 worktree cwd 执行：对每个路径取 `git rev-parse HEAD:<path>` 的 blob、`git show HEAD:<path>` 的字节与磁盘 `readFileSync` 的字节，分别算 SHA-256，并比较二者。30/30 行 `match`。

### PF-AUTHOR-ROLE-02

| 文件（相对 docs/engineering） | blob OID | SHA-256（git show 与 worktree 相同） |
|---|---|---|
| `tasks/PF-AUTHOR-ROLE-02.task.json` | `2713f73f3fd914afd6380501ff9f0609736d1c7c` | `baf628f617796d69f5e2169636035f07ae9e032b87b54d44553c09d798c1ea2f` |
| `tasks/任务书-PF-AUTHOR-ROLE-02.md` | `4e9b82e1a5a995ad31e0692529a060f4a03b0c9c` | `bfc837c672da512478025bdd52fd0dc04f67ce3051206c448d42ab9433116942` |
| `tasks/交付-PF-AUTHOR-ROLE-02.md` | `73b10ecd83913d0ff88b25ee94894f7a73e3bf87` | `8fbcdfe2e468bfc7f3f8ff66653bcec75d8d279494430e43b7a3fd4c02042a04` |
| `evidence/PF-AUTHOR-ROLE-02/C1.md` | `79949502a9c3933b82f9faebcb2e445bbea0d9e2` | `1a7c31abb44b03fa070229fe23cb99455f43e760fe928957e3d2f13c06f08da2` |
| `evidence/PF-AUTHOR-ROLE-02/C2.md` | `1142633dc13b9e6528e80e42103f5fc7b3bcb442` | `d35d19a6147b7282a7130e9bed01ecb59977e51ef1b732db32464edd5251eaae` |
| `evidence/PF-AUTHOR-ROLE-02/C3.md` | `e2d2a4c9aa7f8dee8072c082d2f29e58966a4509` | `7c01fccd2e02e49f143401931d1d8cf7890dc5dd0cc6967fc301643bcd4b1948` |
| `evidence/PF-AUTHOR-ROLE-02/C4.md` | `f29129b8f2222acd3652562a7fb5bb3c3b5778f2` | `3abb1baa4efe5e398bbc1333e5226a77886c34cf7785c683efca192fc56d008d` |
| `evidence/PF-AUTHOR-ROLE-02/C5.md` | `77878917fadc414bb37aaf71164a39c6cb478d3e` | `db78cbeb8f8d1e471927840fadfc18a84ea168626530a089d10d40dca898e54b` |
| `evidence/PF-AUTHOR-ROLE-02/C6.md` | `34be263416486a7c2c2cf2714ab838a71fb64bfa` | `605f2de1fb53b1a4c3178e8df978b16e58ae07cbf492aee4828fd9d2d4d013a2` |
| `tests/project-flow-author-skill.test.ts` | `ad8e5cc415f86684654aee020ba7c9b0c9b1c50e` | `38b7211244f8d98405a4f9588f659aa91120a0083c2f50a2ba4cacc17ca15f09` |

### PF-EXEC-BRIEF-01

| 文件（相对 docs/engineering） | blob OID | SHA-256（git show 与 worktree 相同） |
|---|---|---|
| `tasks/PF-EXEC-BRIEF-01.task.json` | `282f8b5f1da62b0f7d69660d7c8ed5575f93bde4` | `3caf2b15ba3d599ada7cf921e5426ec137b2e7addd6893dc01f4cf9eda00d237` |
| `tasks/任务书-PF-EXEC-BRIEF-01.md` | `df1e79232d5489cb388419bac5d52819e0242fc5` | `057c745e4bab28969fbb1ec86aca9c57300c87f2a6922889f82d6be1f517d2ff` |
| `tasks/交付-PF-EXEC-BRIEF-01.md` | `b11da2e5aabcf5602428d7c704fc74633c29d6f8` | `68180bd23d9d94ea36f8269a30093f0589887ea05799f7e82bc8c16b8418b7b8` |
| `evidence/PF-EXEC-BRIEF-01/C1.md` | `af7e7d7db88b076415bc10d4ff3acd7e6b5e7c2e` | `c39b76059ff40e6f12f51e9fa8544a6c1a0e9cdfbb1737518b11c3cc00c58e42` |
| `evidence/PF-EXEC-BRIEF-01/C2.md` | `36ce5a4f2327ef1e4f4f279d0c794f6860de9ecb` | `9c31d49eed586315fb42d7ad77131ecec8c0beb708ea3f9d37bae86ba33deed5` |
| `evidence/PF-EXEC-BRIEF-01/C3.md` | `2fa6a8cb23938836f248ba9bb13222483c72833c` | `a8a7ee8e12d9382187b7f57560627b6ad46dac9cb2c083c40db02a932ae25726` |
| `evidence/PF-EXEC-BRIEF-01/C4.md` | `da5522b67260f57f32301fd7df653ba6a38b2c2e` | `a06af33447488fef29808ccc04a3a90f6ed2e372284675428b33d3aac5a4008a` |
| `evidence/PF-EXEC-BRIEF-01/C5.md` | `ac8060c6e9e158956e2bdefbca160362dbea9e4b` | `0d5a6ff4a74dbd1a544afeb79d77381198ef383f3e8c744bdb38dec5f7119d93` |
| `evidence/PF-EXEC-BRIEF-01/C6.md` | `940b164613aaaa83aba2e6d6b5c6941ffbeb40ce` | `12ad5dd85a384009fd6fd0c708fc4f80b2a2408a1729796de10e30aae358fb5c` |
| `tests/exec-contract.test.ts` | `583158a6fedb2cc7fdad2f936a18762bf3fff0f1` | `7b9c473e107afeaacade13ada09b207b34432d6692d5c8408acba3de26dbab18` |

### PF-RECEIPT-HELPER-01

| 文件（相对 docs/engineering） | blob OID | SHA-256（git show 与 worktree 相同） |
|---|---|---|
| `tasks/PF-RECEIPT-HELPER-01.task.json` | `cded48728a6385262c94a4e26b3fdd060903498b` | `d619cbd6f098a8d27a9b5e856a36d5d26f596e6c7a3db5d5ec16ab7ff9cd071d` |
| `tasks/任务书-PF-RECEIPT-HELPER-01.md` | `51ed30f13905595b8614e4411bdf281663e8a989` | `113f722eafd0ae787bfd6d217e4a46b3faf512deb9997f4fbc844c689e81bcbf` |
| `tasks/交付-PF-RECEIPT-HELPER-01.md` | `00783d12fb208f6bd3b2b0014b5981db83976fdc` | `9e67f19d5e355034e0c0cd729b048e3ef9b0aef33be5a7f556f479a6378d262e` |
| `evidence/PF-RECEIPT-HELPER-01/C1.md` | `e59d330e69fede85ec9978c6cf0fdd63e4106a8d` | `6843705bb24920eeb149f917ebcc405512aedab9ce7a7d2264a5c696e1e92a31` |
| `evidence/PF-RECEIPT-HELPER-01/C2.md` | `5ebbe4eeb597d20db5624f119745a338b5b867d6` | `cd88734c1454a929954b0dda45a1680fa988513417a976582c0cff860892c29d` |
| `evidence/PF-RECEIPT-HELPER-01/C3.md` | `632db75559815317d5e7c0b1e0cb5df4f194109b` | `3486cec6b514f11ac360f0e47ab6dc7b4f589718c32c79dacfcdd917e3f17674` |
| `evidence/PF-RECEIPT-HELPER-01/C4.md` | `077510f7c8e2fb634f0835f975c2cb508942bc3d` | `6f8daee3c17caa63decdfa2dce325ec602a580fc8b63f34915f04d9f5688c51e` |
| `evidence/PF-RECEIPT-HELPER-01/C5.md` | `dc9cb0cc896f3f2285f8387c13110d9f4362dcf8` | `1da36bb3295f2314917df3fb5f6a791de5bd7dd9811f5051d6374ab81f832cfd` |
| `evidence/PF-RECEIPT-HELPER-01/C6.md` | `60d353ee801f1128e056753bd8ad31f9bf6ff7df` | `45b70c972314c3d200f0b24bb22c74c30a93b4b60f16dc5a1f3cd012d4c37f6b` |
| `tests/receipt-helper.test.ts` | `017f5f71cd617bcba1c80563cb899d1749a78d6c` | `109d2cdbad81f12112f0f95255cbf27f1650e0a9978fe4ba14528e5a615eec82` |


结论：任务/书/回执/C1–C6 证据/新增测试的 FINAL blob 与 worktree 字节全部一致；C1 通过（met）。未验证项：无（对象层）。注：git show 与工作树一致性是本地读回证据；远端托管未检查，且本审计未 push / 改动任何被审引用。
