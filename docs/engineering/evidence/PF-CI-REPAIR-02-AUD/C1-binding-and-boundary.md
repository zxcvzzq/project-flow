# C1 绑定、血缘与受保护路径

结论：**通过（MET）**。派审绑定的 6 项均可独立复现。

| 绑定 | lead 值 | 独立观测 |
|---|---|---|
| PF_CI_D_OID | `287c96e36469e09ea7728f60385ced54155257b1` | `git -C <PF_CI_WORKTREE> rev-parse HEAD` 同值 |
| PF_CI_D_TREE | `9a550ea40fbd36dddf92873430c1f695402f1ee8` | `HEAD^{tree}` 同值 |
| PF_CI_S_OID | `a561b5fcf509dc3b0b2b52840907a01df9f4ccf3` | commit 存在且为链起点 |
| PF_CI_S_R1_OID | `33bb404c4c55351ec875d81d45cbb6e36f82bb20` | commit 存在，位于修订链中 |
| PF_CI_WORKTREE | `/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-02-aud` | `rev-parse --show-toplevel` 同路径，detached HEAD，`status --porcelain` 空 |
| PF_CI_AUD_SETUP_OID | `6edf316629f298c1388ba80108428ede0d45e8e9`（tree `851897a1e3bd25138711352ef63f7a4d8ca8e0b2`） | main HEAD/tree 同值 |

## 完整血缘

`git log --ancestry-path S_CI..D_CI` 得到连续四跳：`S_CI a561b5fc → a21708f7 → S_CI_R1 33bb404c → 9cce6d47 → D_CI 287c96e3`；任务书所述 `S_CI → a21708f7 → S_CI_R1 → D_CI` 的 3 个 `merge-base --is-ancestor` 调用全部 exit 0。`D_CI` 到 `main` 的同一调用 exit 1，`git branch -a --contains D_CI` 仅显示 `+ pf-ci-repair-02`，未合入 `main`。

## 受保护路径

`git diff --name-status --no-renames S_CI D_CI -- package-lock.json docs/DESIGN.md docs/engineering/audit docs/engineering/tasks/PF-LAYOUT-03.task.json docs/engineering/tasks/任务书-PF-LAYOUT-03.md docs/engineering/evidence/PF-LAYOUT-01 docs/engineering/evidence/PF-LAYOUT-02 src/cli.ts src/commands src/tools src/core/scheduler.ts src/core/progress.ts src/core/role-session-ledger.ts dsh-pf-route-config tests/c2-native-observer.test.ts tests/fixed-layout-init.test.ts tests/project-status.test.ts tests/eval-matrix.test.ts tests/task-preflight.test.ts` exit 0，输出 **0 字节**。

原始日志：`logs/C1-bindings.log`、`logs/C1-protected.diff`。审计只写 main 允许的 receipt/证据路径；D 工作树始终未改。
