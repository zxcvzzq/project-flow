# C4 · 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

## 1. 运行时机与环境

- cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-rework-01`
- 运行起点 HEAD = 候选 D `5864fba233398ce4163024e1bb4d156ff70d57f8`（tree `738e62ff17c3d93c11d0c48a7a9986ae4dfd7a67`，parent = S_REWORK `5f1676725415ed9d54f6550181d23e00f00ba1c3`）。
- 运行前 `git status --porcelain=v1 --branch` 只有分支行 `## pf-task-panel-v2-01-rework-01`（工作树 clean，见 `C4-OP008-pre-ps.log`）；运行期间未修改仓库内任何文件（全量日志先写 `/tmp/pf-rw-c4/`，运行结束后原样复制入本证据目录）。
- 获 lead `RUN_FULLCHECK PF-TASK-PANEL-V2-01-REWORK-01 now` 独占授时（此前 `LANE_CLEAR` 下已完成 C1–C3 定向测试并提交候选 D）。
- 命令：`/usr/bin/time -p npm run check`（scripts：`check = npm run typecheck && npm test`，`test = node --test tests/*.test.ts`）；Node `v24.14.1` / npm `11.11.0`。
- 时间：`start_utc=2026-12-24T17:28:55Z` → `post_utc=2026-12-24T17:36:18Z`（本地 2026-12-25 01:28:55 → 01:36:18 +08:00）。
- 采样：`C4-OP008-sampler.sh` 运行期间每 20s 执行一次 `ps -axo pid,ppid,etime,command | grep -E 'node --test|npm (run check|test)|npm test' | grep -v grep`，预/后各一次。

## 2. OP-008 pre / mid / post 采样

- **pre**：`C4-OP008-pre-ps.log` 的 `pre_ps:` 段 **0 行**匹配（lane 空闲，零外部测试进程）。
- **mid**：`C4-OP008-mid-01-ps.log` 至 `C4-OP008-mid-21-ps.log` 共 **21** 份；汇总 `C4-OP008-summary.log`：`mid_samples=21`、`match_lines=242`、`unique_pids=69`、`in_chain_pids=69`、`outside_chain=[]`。
  - 唯一进程链：`83615`（采样 wrapper shell）→ `83617` `/usr/bin/time -p npm run check` → `83618` `npm run check` → `83641` `sh -c npm run typecheck && npm test` → `83693` `npm test` → `83723` `node --test tests/*.test.ts` → 全部测试文件子进程。69 个唯一 pid 全部能沿 ppid 追到 `83615`，无第二棵测试进程树、无外部并发。
- **post**：`C4-OP008-post-ps.log`：`waiter_exit=0`、`mid_samples=21`、`POST_PS_MATCHES=0`。
- 落盘说明：`ps` 定宽输出在命令行末尾带填充空格；持久化时仅对 pre/mid/post ps 日志按行执行 `sed -E 's/[[:blank:]]+$//'` 去除行尾空白（不改任何字段/行内容），使 C5 要求的 `git diff --check 5f1676…` exit 0；`C4-full-check.log` 与 `C4-OP008-summary.log` 原样。


## 3. 真实结果

`C4-full-check.log` 尾部原文：

```
ℹ tests 2863
ℹ suites 0
ℹ pass 2863
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 424427.939875
real 425.62
user 1731.76
sys 530.09
FULL_CHECK_EXIT=0
```

- **`FULL_CHECK_EXIT=0`**；2863 tests / 2863 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo，`duration_ms 424427.939875`，`real 425.62s`。
- 对照检索 `^✖|failing tests|^not ok` 在 `C4-full-check.log` 中 **0 行**。
- 本次运行未重复：只有这一次独占全量；无失败重跑，无日志改写。

## 4. 证据文件（均在 allowed 证据目录）

| 文件 | 说明 |
|---|---|
| `C4-full-check.log` | `/usr/bin/time -p npm run check` 完整 stdout+stderr 与 `FULL_CHECK_EXIT=0` |
| `C4-OP008-pre-ps.log` | 运行前 HEAD/tree/status、Node/npm 与 pre `ps` 采样（0 匹配） |
| `C4-OP008-mid-01-ps.log` .. `C4-OP008-mid-21-ps.log` | 运行期间每 20s 的原始 `ps` 采样 |
| `C4-OP008-post-ps.log` | post `ps` 采样（0 匹配）、`waiter_exit=0`、`mid_samples=21` |
| `C4-OP008-summary.log` | mid 采样汇总：样本数、匹配行、唯一 pid、全部在链、outside_chain=[]、链路顶层 |
| `C4-OP008-sampler.sh` | 本次采样与运行的脚本原件（不含仓库内执行逻辑） |

## 5. 声明边界

- 全量在 clean 候选 D 上完成；之后只追加 C4/C5 证据并更新交付回执，不改任何实现/测试/配置/旧证据，随后做最终本地提交。
- 未在最终提交之后重跑全量：被验证的代码/测试/配置内容与候选 D 完全一致（最终提交只含 allowed 文档）。
- 未 merge、未运行 gate、未 push。
