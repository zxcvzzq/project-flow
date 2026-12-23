# C2 同一四题×两臂、新 R2 prompts/runtime 与隔离 clone

## 一句话结论

R2 完全沿用 R1 的四道题（task/book/MANIFEST 原字节未改、隐藏 grader 同 SHA-256 `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`、source baseline `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`），仍为 4 题×2 臂 = 8 臂；在 `/private/tmp/pf-token-02-eval-01-r2/clones/` 预建 8 个独立 clean、非 linked-worktree、各自 node_modules 为真实复制目录的 clone。8 份 prompt/runtime 均在 R2 frozen 路径下新生成并记录 bytes/SHA；两臂仅提示格式不同（FULL_DISPATCH 原始 dispatch stdout；ROLE_VIEW 由同 task/book 与新 frozen runtime 经 `exec-contract compile` 再 `role-view compile --role=builder` 的原始 UTF-8 view，含 `roleGuidance`）。固定执行顺序 `T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F`，每臂 R2 只调用一次；不补 R1 失败臂、不 cherry-pick、不缩题。

## 四题冻结（与 R1 原字节同一）

| 题 | task 路径 | task bytes | task SHA-256 | 实测 | 与 R1 原件 | book SHA-256 | 实测 | 与 R1 原件 |
|---|---|---:|---|---|---|---|---|---|
| T1 | `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/PF-TOKEN-02-EVAL-01-T1.task.json` | 6015 | `747200850cc0ce327304349495afa5d96619d5a09788871c81c6563b59b1ebfd` | match | same as R1 | `243cd02a4572175ef1b1f4cffca2132bc382e1e1ab84e2b43b90f092d92762d5` | match | same as R1 |
| T2 | `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/PF-TOKEN-02-EVAL-01-T2.task.json` | 6491 | `b5df6025129f47619abc210a7907fa15fa0b7a4f6675eeb70c96ed71e8bf71ad` | match | same as R1 | `23fd17bac4cfd8f968fa944529d9ce489e76a787bee3e8d4e070d7921513de66` | match | same as R1 |
| T3 | `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/PF-TOKEN-02-EVAL-01-T3.task.json` | 6090 | `d7cf3e8e4732909747229ffa59af013f0f031c8c364cacb5a988f33a972a3344` | match | same as R1 | `8c8f2d305838e48b54fa1511996783ad1e247aa55099d2c4a4d0ee1c38f6fa7e` | match | same as R1 |
| T4 | `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/PF-TOKEN-02-EVAL-01-T4.task.json` | 6468 | `d24fa6ffa959ed015413c4be1ee055baaafbc470bf49934154212eb24c1d16cf` | match | same as R1 | `fe33cb689f890508fe072e7c8f9f97325ee1667ad539d06480ba7d4c25cd4057` | match | same as R1 |

- MANIFEST：`/Applications/My_everything/dsh/project-flow/docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/MANIFEST.json`，2841 B，SHA-256 `cc3a51cf0a40d941579f74466e746527b828ea6e41771d86c5529be31b5b31ad`。
- 冻结隐藏 grader：`/Applications/My_everything/dsh/project-flow/docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs`，7210 B，SHA-256 `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`；只在 host 控制目录，不进 clone/prompt/env。
- 四题内容：T1 CSV 单行解析器、T2 JSONL 汇总 core+CLI、T3 统一 diff 统计、T4 flow task ids；任务包 `delivery.requireCommit=true`、`checkReturn=true`、base=HEAD（各 clone HEAD 即 baseline `b2a25d…`）。

## 8 臂新 prompt/runtime（R2 frozen，全部新哈希）

| 臂 | kind | prompt 文件 | prompt bytes | prompt SHA-256 | runtime 文件 | runtime bytes | runtime SHA-256 | roleGuidancePresent | workdir |
|---|---|---|---:|---|---|---:|---|---|---|
| T1-F | FULL_DISPATCH | `T1-F.txt` | 14562 | `17096f973babec3d01bf67e32d78bab5df1feacbeeb155f3c03c0c3922809739` | `T1-F.json` | 537 | `8a1dbaec7c6143ecc4eada465ccd5bbf60702b11788cd20cec4ae8fe6a0f5d72` | null | `/private/tmp/pf-token-02-eval-01-r2/clones/T1-F` |
| T1-V | ROLE_VIEW | `T1-V.txt` | 12746 | `52806f02076ac840347c7de57f5240bcce50c7ef332c40667aaecb707ebf0d66` | `T1-V.json` | 533 | `383747fbc1b61fbdbfb2103b3abe2f90e34596ef3d1b12baad058cd5c29bb9e2` | true | `/private/tmp/pf-token-02-eval-01-r2/clones/T1-V` |
| T2-F | FULL_DISPATCH | `T2-F.txt` | 15508 | `c6228e52e36a6f5dcbe4d5ae50e8cd1927438a926be7aca785c4f4820ce1e21c` | `T2-F.json` | 537 | `c517df66409780cb0ee920b533a5c444475ecfba402148c600e097565e156dc4` | null | `/private/tmp/pf-token-02-eval-01-r2/clones/T2-F` |
| T2-V | ROLE_VIEW | `T2-V.txt` | 13224 | `09282f53f981437a7ff6420c58b0fd4489e75983e2eba4801eae7def877a2107` | `T2-V.json` | 533 | `0f47504c2feab17e3df21ec32a1624231f50cec59ad4252d5dd5097c3b875bbb` | true | `/private/tmp/pf-token-02-eval-01-r2/clones/T2-V` |
| T3-V | ROLE_VIEW | `T3-V.txt` | 12821 | `56be4c8e5ba77520e913864e204a12de16c646dae2dcf2cc01b1f4a303f167f5` | `T3-V.json` | 533 | `ecf877420c64b52c917ce475279a7173aa6c2724046d5d191ab9d7dea23182d6` | true | `/private/tmp/pf-token-02-eval-01-r2/clones/T3-V` |
| T3-F | FULL_DISPATCH | `T3-F.txt` | 14724 | `826666030c561020663424cf4591e5c7120c4f7dfbf37c020fe83ae1e123bd9a` | `T3-F.json` | 537 | `622050cdd6df963f982f97e93533bfebbb254e027a2b44f959a34a505b556074` | null | `/private/tmp/pf-token-02-eval-01-r2/clones/T3-F` |
| T4-V | ROLE_VIEW | `T4-V.txt` | 13201 | `60702433eaba0301a5a574271a2a74e9528736b6c59ad08569065f01cd8bdfde` | `T4-V.json` | 533 | `2e07f8148eecab083e508469598e29ae35453b46c9bda988008a02c5e8466e95` | true | `/private/tmp/pf-token-02-eval-01-r2/clones/T4-V` |
| T4-F | FULL_DISPATCH | `T4-F.txt` | 15438 | `ccd4738fc1f43abd37d518b76543e900ab1673e5c3524ce965ea20a4e6d05ce0` | `T4-F.json` | 537 | `6d7f8c05b44abb4f6ebeb2905f721496a94e686c0436d0069bd99f1104bcc4b9` | null | `/private/tmp/pf-token-02-eval-01-r2/clones/T4-F` |

### FULL_DISPATCH vs ROLE_VIEW 字节差（仅提示格式差，不解读为费用/速度）

| 题 | FULL prompt bytes | ROLE_VIEW prompt bytes | V−F bytes | contract bytes | view bytes | contract SHA-256 | view SHA-256 | roleGuidancePresent |
|---|---:|---:|---:|---:|---:|---|---|---|
| T1 | 14562 | 12746 | -1816 | 11531 | 12746 | `be2acd0ae1a557f61c8243bbbf211ede243703601ab4387d3273e6ca85c04799` | `52806f02076ac840347c7de57f5240bcce50c7ef332c40667aaecb707ebf0d66` | true |
| T2 | 15508 | 13224 | -2284 | 12007 | 13224 | `452139ed40ca482a482851004f4abed47d682ed67686fccc203f465c2f796c02` | `09282f53f981437a7ff6420c58b0fd4489e75983e2eba4801eae7def877a2107` | true |
| T3 | 14724 | 12821 | -1903 | 11606 | 12821 | `0b83e1ec842d5a7fcbd692f47055a75a1968ec8ec79793126f04316057433cbd` | `56be4c8e5ba77520e913864e204a12de16c646dae2dcf2cc01b1f4a303f167f5` | true |
| T4 | 15438 | 13201 | -2237 | 11984 | 13201 | `1b697ace7339d220b4c833456b79d9c2716ffd08ce5450de535c013c54f85a9e` | `60702433eaba0301a5a574271a2a74e9528736b6c59ad08569065f01cd8bdfde` | true |

- FULL_DISPATCH prompt 是 `node src/cli.ts dispatch --task=<task>` 的完整原始 stdout；ROLE_VIEW prompt 是同一 task/book 与新 frozen runtime 经 `exec-contract compile` 再 `role-view compile --role=builder` 的原始 UTF-8 view（contract/view 均落 frozen，`viewSha256 == promptSha256`），未手改。
- 8 份 prompt 与 runtime 路径/哈希都随 R2 `EVAL_ROOT`、`approvalRef`、`dispatchId` 重新生成，未沿用 R1 prompt hash。
- 同模型候选：`dsh-deepseek / deepseek-v4-flash`（single candidate，无 fallback）；同工具/权限/超时/预算口径与 task/book；executor 仍为 R2 frozen `run-dsh.mjs`，pinned DSH 复制在 R2 私有目录（`/private/tmp/pf-token-02-eval-01-r2/dsh-0.2.2-rc.5-home`），不依赖 R1 root。

## 8 个独立 clone（预检记录）

| 臂 | clone realpath | HEAD | gitCommonDir | cloneClean | detached | shallow | node_modules isDirectory | node_modules isSymlink | copiedFromPrivate |
|---|---|---|---|---|---|---|---|---|---|
| T1-F | `/private/tmp/pf-token-02-eval-01-r2/clones/T1-F` | `b2a25d567ec485b719eb5f4426d7b8f4795c12d2` | `/private/tmp/pf-token-02-eval-01-r2/clones/T1-F/.git` | true | true | true | true | false | `/private/tmp/pf-token-02-eval-01-r2/node_modules` |
| T1-V | `/private/tmp/pf-token-02-eval-01-r2/clones/T1-V` | `b2a25d567ec485b719eb5f4426d7b8f4795c12d2` | `/private/tmp/pf-token-02-eval-01-r2/clones/T1-V/.git` | true | true | true | true | false | `/private/tmp/pf-token-02-eval-01-r2/node_modules` |
| T2-F | `/private/tmp/pf-token-02-eval-01-r2/clones/T2-F` | `b2a25d567ec485b719eb5f4426d7b8f4795c12d2` | `/private/tmp/pf-token-02-eval-01-r2/clones/T2-F/.git` | true | true | true | true | false | `/private/tmp/pf-token-02-eval-01-r2/node_modules` |
| T2-V | `/private/tmp/pf-token-02-eval-01-r2/clones/T2-V` | `b2a25d567ec485b719eb5f4426d7b8f4795c12d2` | `/private/tmp/pf-token-02-eval-01-r2/clones/T2-V/.git` | true | true | true | true | false | `/private/tmp/pf-token-02-eval-01-r2/node_modules` |
| T3-V | `/private/tmp/pf-token-02-eval-01-r2/clones/T3-V` | `b2a25d567ec485b719eb5f4426d7b8f4795c12d2` | `/private/tmp/pf-token-02-eval-01-r2/clones/T3-V/.git` | true | true | true | true | false | `/private/tmp/pf-token-02-eval-01-r2/node_modules` |
| T3-F | `/private/tmp/pf-token-02-eval-01-r2/clones/T3-F` | `b2a25d567ec485b719eb5f4426d7b8f4795c12d2` | `/private/tmp/pf-token-02-eval-01-r2/clones/T3-F/.git` | true | true | true | true | false | `/private/tmp/pf-token-02-eval-01-r2/node_modules` |
| T4-V | `/private/tmp/pf-token-02-eval-01-r2/clones/T4-V` | `b2a25d567ec485b719eb5f4426d7b8f4795c12d2` | `/private/tmp/pf-token-02-eval-01-r2/clones/T4-V/.git` | true | true | true | true | false | `/private/tmp/pf-token-02-eval-01-r2/node_modules` |
| T4-F | `/private/tmp/pf-token-02-eval-01-r2/clones/T4-F` | `b2a25d567ec485b719eb5f4426d7b8f4795c12d2` | `/private/tmp/pf-token-02-eval-01-r2/clones/T4-F/.git` | true | true | true | true | false | `/private/tmp/pf-token-02-eval-01-r2/node_modules` |

- clone 均在 `/private/tmp/pf-token-02-eval-01-r2/clones/`，非 linked-worktree（每个 `.git` 为自身 gitCommonDir）；preflight `clones all clean/independent/node_modules real=true`（8 项全部 check 通过）。
- 每个 clone 的 `node_modules` 是 R2 私有 `/private/tmp/pf-token-02-eval-01-r2/node_modules` 复制的真实 gitignored 目录（非 symlink、非共享、非 R1）；clone HEAD 均为 `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`。
- `cloneMustNotContain`（R1 计划/grader/frozen、R2 计划/lock/任务书、R1 证据等）在 clone 中缺席；各臂独立 HOME/DSH_HOME/session 路径由 isolationRoot 提供。

## Deviations

无。题量/题面/baseline/臂定义在所有真实调用期间未变；新 R2 prompts/runtime/clone 均为预登记与 setup 冻结产物。
