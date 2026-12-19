# C7 — 完整快照、调用轨迹与隔离边界

本文件是 builder 自检证据。C7 定向例为 `tests/fixed-layout-init.test.ts:2290`；其余各例在自己的操作前后复用同一快照/差异工具和私有适配器轨迹。初版 F 的 attempt 25 定向 29/29、attempt 29 全量 1252/1252 退出 0（历史；首轮红与修正见 1–6）。F1 后最终 attempt 33 定向 33/33、attempt 36 全量 1256/1256 均 exit 0（F1 轨迹见 30–36）。

## 比较什么、如何比较

- `snapshotTree(X)` 递归列 X 全树，按相对路径记录文件/目录/符号链接/特殊文件类型、`mode & 0777`、大小、普通文件 SHA-256（字节）、链接目标；目录大小统一记 0，避免文件系统分配噪声。它包含真实 W/L 的 `.git` 全部普通文件（HEAD、index、config、登记信息字节均在摘要内）、被忽略的 `W/.scratch/old-note.txt`、隔离 HOME、FLOW_HOME、XDG cache/config/data、npm cache、TMPDIR、仓外 externalRoot 的标记，以及界外 sentinel。两树正常 Git status 另用 `git status --porcelain=v1 --untracked-files=all` 独立记录和比较。
- `snapshotDifferences` 按路径排序输出新增/删除/内容/模式/类型变化，测试要求空数组或精确声明三项。快照不比较 atime/mtime、uid/gid 或 inode，也不把原子写入造成的 inode 变化当作字节恢复失败：因此恢复 exclude 的断言是可观察字节、模式与存在性恢复，不保证 inode 相同。只读旧引用例另核对六个旧文件的 mtime 完全未变；核心没有写它们。测试不声称拦截了所有内核级读或能观察 OS 审计轨迹。
- 私有 `DiskLayoutIo` 每次方法调用入 `calls`，实际原语写/撤回调用计数入 `writeCalls`；测试同时对写盘后、每阶段故障后的快照取样。拒绝/预览/幂等的零写由实现前能力/边界检查、`writeCalls` 未变、无阶段或仅 observe、快照零差异与调用序列共同证明，不靠「最后为空」推断没有先写后删。源码里没有测试外的真实磁盘写适配器或默认入口。

## 实测结果

| 场景 | 快照/轨迹观察 | 定位与最终运行 |
|---|---|---|
| 纯预览、能力/绑定/边界/旧引用拒绝 | `writeCalls===0`，拒绝时 `calls===0`（C4 在 observe 后预检拒绝为只读观察，仍零写）；X 完整差异 `[]`，两树与哨兵不变 | C1/C3/C4/C6 各拒绝矩阵；attempt 25/29 |
| 正常应用（已有或新建规则；主树或 linked 起） | 唯一差异恰 `主 树/.git/info/exclude`、`主 树/.pf`、`主 树/.pf/layout.json`；所有原有主树非 `.pf` 路径保留，linked 无 `.pf`；无 `.exclude.tmp-`/`.exclude.restore-`/`.layout.json.tmp-`/锁文件；两树 status 与 before 相等；界外 sentinel 内容仍 `outside authority sentinel payload\n` | C4/C5/C7，`tests/fixed-layout-init.test.ts:1097,1503,1628,2290` |
| 再次初始化 | `unchanged`，change=null、只 observe；`writeCalls` 保持应用后值，`snapshotDifferences(afterApply, again)===[]`；两树无额外临时件 | 同上 |
| 正常撤回 | 四阶段 ok 后 `snapshotDifferences(before, afterRollback)===[]`；exclude 原字节/模式/缺失状态恢复、`.pf` 消失；两个 status 回到原字符串 | C4/C5/C7 |
| 每阶段故障且补偿成功 | 11 个阶段逐点注入，`rolled_back`、补偿逆序，最终全树差异 `[]` | C5 `:1659`，attempt 25/29 |
| 补偿失败或漂移 | `recovery_required`，仅保留证据所述偏差现场；不继续删改或重试；测试以 keep 保留 X。无测试把污染误报绿 | C3 `:1002`、C5 `:1705,:1844,:1888,:1949` |

隔离装置：`PF_LAYOUT_FIXTURE_PARENT` 显式指向 B，`mkdtemp(B/pf-layout-02-XXXXXX)` 新 X；W=`主 树` 由真实 `git init -q -b main` 建立，L=`链 接` 由真实 `git worktree add -q --detach` 建立，四个含中文空格子目录起点只读定位。隔离子进程环境清除其它 HOME/XDG/GIT 变量后指向 X 私有 home/flow-home/xdg/npm-cache/tmp，`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=/dev/null`、无 remote。测试进程只对显式 B 下自己新建的 X 操作，V/交付仓/P/生产/真实项目/共享配置/凭据/网络不是夹具目标。

初版 F 结束时 B 的合成目录以当时的 15 个 intentional recovery/drift 现场为准（成功/正常拒绝夹具已自动清理；有意 recovery_required/替换拒绝的保留），名称记录在 `verification.md` 初版节；它们不进入交付仓、V 或清单，不含真实数据。F1 的四次实际建夹具运行又留下 65 个未清理的拒绝/恢复现场（attempt 30：19，含 4 个首红失败；attempt 32：16，含 1 个静态顺序红失败；attempt 33/36 各 15 个有意 recovery/drift），不删除、留给 lead 查；F1 新增的 `:2389/:2425/:2448` 例也以快照/零写或只读端口核对 X、两树、隔离环境与哨兵不变。B 最终 184 个目录，详见 verification F1 节与回执。对系统崩溃、断电后持久化、多个恶意进程并发、跨 fs 原子性与真实入口的隔离不作已验证声明。
