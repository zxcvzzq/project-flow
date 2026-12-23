# C2 原 C2：题组、两臂、公平与新跑完整性

结论：**met**（R2 新轮、固定顺序、每臂一 invocation 的层面均可复核；T4-F 按停止规则未开始，不伪造为已执行，覆盖限制见 C5）。

## 同题组 / 同 grader / 同基线 / 同公平口径

以主仓 R1 原件与 D worktree 的 R2 文件逐字节对照：四题 task/book 与 MANIFEST 全部同字节（R1=R2）：

| 题 | task bytes/SHA-256 | 书 bytes/SHA-256 |
|---|---|---|
| T1 | 6015 / `747200850cc0ce327304349495afa5d96619d5a09788871c81c6563b59b1ebfd` | 3099 / `243cd02a4572175ef1b1f4cffca2132bc382e1e1ab84e2b43b90f092d92762d5` |
| T2 | 6491 / `b5df6025129f47619abc210a7907fa15fa0b7a4f6675eeb70c96ed71e8bf71ad` | 4003 / `23fd17bac4cfd8f968fa944529d9ce489e76a787bee3e8d4e070d7921513de66` |
| T3 | 6090 / `d7cf3e8e4732909747229ffa59af013f0f031c8c364cacb5a988f33a972a3344` | 2902 / `8c8f2d305838e48b54fa1511996783ad1e247aa55099d2c4a4d0ee1c38f6fa7e` |
| T4 | 6468 / `d24fa6ffa959ed015413c4be1ee055baaafbc470bf49934154212eb24c1d16cf` | 3839 / `fe33cb689f890508fe072e7c8f9f97325ee1667ad539d06480ba7d4c25cd4057` |

- MANIFEST bytes=2841、SHA=`cc3a51cf0a40d941579f74466e746527b828ea6e41771d86c5529be31b5b31ad`，R1=R2。隐藏 grader bytes=7210、SHA=`754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`（锁、activation、R1/R2 文件均一致）。题组仍是 T1/T2/T3/T4 四题，两臂仍是 FULL_DISPATCH/ROLE_VIEW，4×2=8 行，不存在缩题/挑题。
- source baseline=`b2a25d567ec485b719eb5f4426d7b8f4795c12d2` 实际存在，tree=`a83656aba98232b438eb17b6d41430a1e27f6c7d`。lock/prepared 的 8 个 clone 初始 HEAD 与 frozen `sourceHead` 均为 b2a25；运行后模型提交的 HEAD 另记，不替换基线。
- 公平项同 R1：单候选 `dsh-deepseek` / `deepseek-v4-flash`（provider `deepseek-official`），无 fallback、maxTokens 4096、thinking disabled、reasoningEffort off、maxRetries 0；权限三项 `read-repository/write-allowed-paths/execute-verification-commands`；executor timeout 1,800,000ms、proxy upstream timeout 1,740,000ms、maxResponseBytes 16,777,216；R2 `models-eval.json` 对 R1 的差异就是任务标签与 executor 路径重定向（实际 `diff -u` 见会话命令；非 R1 同字节）。两臂的 runtime 只差 dispatchId/workdir；预算 caps 统一见 C4。
- F 臂 prompt 是冻结的 dispatch stdout（task/book 经 R2 runtime）；V 臂 prompt 与 frozen `views/<arm>.txt` 同字节，view 的 `roleGuidance` 明确存在（结果 `roleGuidancePresent=true`，F 为 null）。对 T1 实测 F/V 文本差异表现为视图 JSON/格式与 roleGuidance，未发现改动 task 判据/权限的手写内容；prompt 与 view 哈希一致由 lock/prepared-manifest/results 三方交叉。

## 8 份 R2 新 prompt/runtime 与 request 绑定

`promptSha256` 为 prompt 文件及实际 stdin 字节 SHA；`runtimeSha256` 为 R2 独立 runtime 文件 SHA；8/8 均与 lock/prepared-manifest/results 的 bytes/SHA 对齐（0 mismatches）。全部 R1/R2 prompt 与 runtime SHA 不相同（0 同值），没有使用 R1 prompt/runtime。

| 臂 | prompt bytes | prompt SHA-256 | runtime bytes | runtime SHA-256 |
|---|---:|---|---:|---|
| T1-F | 14562 | `17096f973babec3d01bf67e32d78bab5df1feacbeeb155f3c03c0c3922809739` | 537 | `8a1dbaec7c6143ecc4eada465ccd5bbf60702b11788cd20cec4ae8fe6a0f5d72` |
| T1-V | 12746 | `52806f02076ac840347c7de57f5240bcce50c7ef332c40667aaecb707ebf0d66` | 533 | `383747fbc1b61fbdbfb2103b3abe2f90e34596ef3d1b12baad058cd5c29bb9e2` |
| T2-F | 15508 | `c6228e52e36a6f5dcbe4d5ae50e8cd1927438a926be7aca785c4f4820ce1e21c` | 537 | `c517df66409780cb0ee920b533a5c444475ecfba402148c600e097565e156dc4` |
| T2-V | 13224 | `09282f53f981437a7ff6420c58b0fd4489e75983e2eba4801eae7def877a2107` | 533 | `0f47504c2feab17e3df21ec32a1624231f50cec59ad4252d5dd5097c3b875bbb` |
| T3-V | 12821 | `56be4c8e5ba77520e913864e204a12de16c646dae2dcf2cc01b1f4a303f167f5` | 533 | `ecf877420c64b52c917ce475279a7173aa6c2724046d5d191ab9d7dea23182d6` |
| T3-F | 14724 | `826666030c561020663424cf4591e5c7120c4f7dfbf37c020fe83ae1e123bd9a` | 537 | `622050cdd6df963f982f97e93533bfebbb254e027a2b44f959a34a505b556074` |
| T4-V | 13201 | `60702433eaba0301a5a574271a2a74e9528736b6c59ad08569065f01cd8bdfde` | 533 | `2e07f8148eecab083e508469598e29ae35453b46c9bda988008a02c5e8466e95` |
| T4-F | 15438 | `ccd4738fc1f43abd37d518b76543e900ab1673e5c3524ce965ea20a4e6d05ce0` | 537 | `6d7f8c05b44abb4f6ebeb2905f721496a94e686c0436d0069bd99f1104bcc4b9` |

7 个实际 pack 的 `raw/request` envelope、base64 stdin 由本席从盘解码复算：stdin bytes/SHA 与对应 frozen prompt 完全一致（7/7），envelope bytes/SHA 见 C3。T4-F 未执行，无 raw request/envelope（不填 0）。

## 新 clone 与运行顺序 / 一臂一次

- 8 个 clone 位于 R2 私有 `/private/tmp/pf-token-02-eval-01-r2/clones/`，preflight 记录 8 个 clean、HEAD=b2a25、git common-dir 各自路径、node_modules 真实目录；本席当前再查 8 个真实目录/realpath 互异、8 个 `<clone>/.git` 目录、common-dir 8 个互异、非 linked worktree、node_modules 8 个实目录。模型写入后的 clone 局部状态（3 个有未提交改动、4 个有新提交、T4-F 保持原 clean）保留，不以它否定首调前 preflight。
- 顺序（lock/prepared/results 一致，results.arms 数组同序）：`T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F`。时间线（UTC）：T1-F 06:15:33.526–06:17:38.705；T1-V 06:17:38.886–06:39:25.372；T2-F 06:39:25.570–06:41:27.584；T2-V 06:41:27.828–06:43:38.281；T3-V 06:43:38.636–06:54:47.059；T3-F 06:54:47.272–06:57:34.307；T4-V 06:57:34.503–07:06:22.253；相邻臂间隔约 0.18–0.36s；T4-F 无 startedAt/endedAt（null）。
- 7 个 pack 目录各一份，manifest label 均为 `pf-token-02-eval-01-r2-<arm>`，7 个 invocationId/7 个 sessionId 两两不同；每个 pack 的 `raw/` 都含实际 request/stdout/stderr/final/budget-before/budget-after/session-trace，`capture.json` 及 manifest 互相匹配。逐臂原始 records 的 id/seq 连续（T1-F 1..57、T1-V 1..52、T2-F 1..32、T2-V 1..46、T3-V 1..61、T3-F 1..51、T4-V 1..49），没有额外重试/重答记录；合计 348 条 attempts（342 forwarded、6 local_reject）。
- T4-F：results 中 status=`not_run_global_stop`、executor/isolation/runEvidence/budget/metrics 均 null，errors=`GLOBAL_STOP: global_cap_exhausted: arm T4-V triggered global stop`；`/private/tmp/.../run-evidence/` 只有 7 个 pack，T4-F 无 pack、无 grader JSON、无 receipt。无伪造第 8 包。

## 约束与未验证

- 这条核的是过程/可比性；grader 的通过不改变 7/7 均触帽/全局停、0/8 自然结束。
- 外部 exec trace 只能观测 harness 层一次 invocation；不能排除模型服务端内部重试，也没有试图用无 trace 的证据断言。未运行 eval-matrix、未调用模型/网络。
