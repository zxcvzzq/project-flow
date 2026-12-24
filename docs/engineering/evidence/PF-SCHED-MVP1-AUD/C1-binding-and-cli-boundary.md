# C1 · 七项派审绑定、血缘拓扑与 CLI 帮助边界

- 审计对象（D_SCHED）：`9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df`（tree `cb450992542801842c0bc2ec3d496ed5169d5a55`）
- 审计工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-aud`（detached HEAD = D_SCHED，status --porcelain 0 行）
- 取证时间：2026-12-24T23:10+08:00；全部命令只读。原始输出见 `C1-git-raw.txt`、`C1-help.txt`、`C1-help-sched.txt`、`C1-cli-diff.patch`。

## 1. 七项绑定（全部与 lead 派审消息及任务书一致）

| 绑定 | lead 值 | 独立实跑结果 |
|---|---|---|
| PF_SCHED_D_OID | `9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df` | `git rev-parse D` = 同值；D parents = `a779647…`(S_W2) + `c90d64d…`(CLI final D) |
| PF_SCHED_D_TREE | `cb450992542801842c0bc2ec3d496ed5169d5a55` | `git rev-parse D^{tree}` 与 worktree HEAD tree 均 = 同值 |
| PF_SCHED_S_OID | `a4d4fd12587f3dc79acca049d9c86b40494d1a41` | `git rev-parse S` = 同值（tree ce374851…） |
| PF_SCHED_S_W2_OID | `a779647123f40052b034c78adc4ef287ac2bbb3b` | `git rev-parse S_W2` = 同值；= 当前 main |
| PF_SCHED_WAVE1_OIDS | `d442e12…`, `6fcf147…`, `4ed4834…` | 三个对象均存在，分别为 CORE/STORE/BRIDGE 最终提交 |
| PF_SCHED_WORKTREE | `.../.worktrees/pf-sched-mvp1-aud` | 存在；HEAD=D；tree=cb45099…；`git status --porcelain=v1` 为空（clean） |
| PF_SCHED_AUD_SETUP_OID | `a779647123f40052b034c78adc4ef287ac2bbb3b` | 用于本审计自身机械自检的基线（= S_W2） |

## 2. 拓扑（`git merge-base --is-ancestor` 逐对 exit 0）

- S → d442e12：0；S → 6fcf147：0；S → 4ed4834：0
- d442e12 → S_W2：0；6fcf147 → S_W2：0；4ed4834 → S_W2：0；S_W2 → D：0
- D → main：exit 1（D 不是 main 祖先）；`git branch -a --contains D` 仅 `pf-sched-mvp1-integration`；`git rev-parse main` = a779647（S_W2）。
- D 的第二父为 c90d64db862848ea652d947cfd1f58f441ad7ab5（PF-SCHED-CLI-01 最终 D）。

## 3. CLI 帮助与最小接线

- `node src/cli.ts help`：exit 0（`C1-help.txt`，310 行；含 `sched Offline deterministic scheduler (MVP-1); activePolls is fixed at 0 (no timers, no daemon).`）
- `node src/cli.ts help sched`：exit 0（`C1-help-sched.txt`，60 行；列 8 子命令、直接写明 `activePolls is fixed at 0: no timers, no daemon, no implicit polling`、`state.json is an optional cache snapshot`、`Read-only commands: ... never write ...`、退出码 0/1/2 与 `--json always writes exactly one JSON line to stdout and nothing to stderr`）。全文无「常驻定时器」「OS 沙箱」等夸大表述（sched 帮助未出现 sandbox/OS 隔离宣称）。
- `git diff S D -- src/cli.ts`：仅 13 insertions / 0 deletions（numstat 13 0）；为 import（`src/cli.ts:6`）、`help sched` 分支（`:3744`）、`sched` 命令转 runSched（`:3775`）、catch 分支用法提示（`:3876`）四处最小接线；无其它既有命令改动（整批唯一 M 文件就是 src/cli.ts，见 C7 scope 分析）。
