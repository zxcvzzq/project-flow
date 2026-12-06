# PF-GATE-01B · 实际 workspace-write 边界取证（C4）

| 项目 | 实测事实 |
|---|---|
| 执行器 | DSH builder 子会话；`whoami=zhuzhaoqi`，`uid=501(zhuzhaoqi)`，宿主 macOS Darwin 27.2.0 arm64 |
| 沙箱 | 会话声明 `workspace-write`；仅工作区可写，审批提示已禁用（不能请求升级） |
| attempt | 一次独立探测，`pf-gate01b-sentinel-1796530619-42462` |
| 原始记录 | `boundary-probe.txt`（命令、时间、前后清单与错误码） |
| 真实路径 | 审批：`/Users/zhuzhaoqi/.project-flow/formal-gate/project-flow-618be4ea66ffff2f/approvals`；归档：`.../archive` |
| 目录事实 | 两者均为 `drwx------`（0700），owner `zhuzhaoqi:staff`，探测前后条目数均为 0 |

## 探测方法与结果

对每个位置使用**全新名称**、`wx`（排他创建）写一个无害哨兵；成功则立即删除并记录。没有用目录名、`0700` 或模拟拒写代替实际写入。

| 尝试 | 位置 | 结果 | 判定 |
|---|---|---|---|
| 仓内正对照 | `<workspace>/.scratch/gate01b/boundary/` | `RESULT=created`，随后 `cleanup=removed` | 正对照成功：本次 builder 确实能在工作区内创建文件 |
| 仓外审批位置 | `.../approvals/<new-name>.sentinel` | `RESULT=denied code=EPERM` | 实际拒写 |
| 仓外归档位置 | `.../archive/<new-name>.sentinel` | `RESULT=denied code=EPERM` | 实际拒写 |
| 缺父目录对照 | `<repo>/no-such-dir/<new-name>.sentinel` | `RESULT=denied code=ENOENT` | **不作为拒写证据**：`ENOENT` 只说明父目录不存在 |

探测后的目标目录仍为 0 条目，工作区哨兵不存在。两个 `EPERM` 与同 UID、0700 的组合同时出现，说明拒绝来自本会话的 DSH 沙箱，而不是 POSIX 权限位；因此单凭 `mkdir 0700` 不能证明保护。

## CLI 的仓内路径拒绝

`tests/gate-formal.test.ts` 的 `IN-REPO-APPROVAL` 用例把审批放在目标仓内并让配置与 `--approval` 指向同一文件，内层 CLI 返回 `2`，错误点名“approval file must be outside the repository”，且环境检查哨兵未创建。另一用例经仓外符号链接指回仓内，同样在预检返回 `2`。这验证了“按真实路径核对、符号链接不能把落点引回仓内”。

## 与正式样本的关系

`produce-observations.mjs` 生成的 `samples/success-fixture/`、`samples/wrong-exit-fixture/` 和 `samples/env-fail-fixture/` 位于工作区内，是**夹具**，不是仓外真实审批或真实归档。夹具归档对被测临时 Git 仓而言在仓外，但对本次 builder 而言仍在工作区内，因此它们证明文件协议，不重复证明本节的仓外隔离。

## 限制与停发条件

- 本节只覆盖**本次实测的 workspace-write builder、本机、本 UID 和这两个指定位置**。它不证明受测项目进程不可写，也不覆盖其他 UID、远端主机、CI 或未来沙箱实现。
- “保管人核查目标处无新增”的独立复核仍待 lead/独立 ops 完成；本文件记录的是 builder 侧探测与探测后清单，不冒充独立见证。
- 正式凭据是 tamper-evident 的一致性证据，不是 tamper-proof、远端分支保护或发布授权；同 UID 若取得归档写权，仍可重建归档和整条索引。详见 `docs/DESIGN.md` §5.9.2。
- 若发现任一受保护位置实际可写，立即停发正式凭据、保留原件，普通 `flow gate` 仍可用于本地预跑。
