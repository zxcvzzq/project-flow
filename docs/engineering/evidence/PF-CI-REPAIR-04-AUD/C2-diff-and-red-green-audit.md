---
title: "C2 四测试 diff 逐行审查与独立先红后绿"
doc_type: evidence
status: READY_FOR_REVIEW
owner: auditor-ci-repair-04
last_verified: 2026-12-25
verified_against: ec9d60d0ac3272de11c0246961aced25e6124bb0
---

# C2 — 四份测试 diff、零弱化与先红后绿

判据结论：**met**。审计员未改测试；仅由 S、D 两个绑定对象的 `git show`/`git archive` 构造首红副本并在干净 D 工作树复跑。

## 逐行 diff 结论

原始 diff：`logs/C2-four-tests.diff`（`+64/-7`）；独立字节核对：`logs/C2-zero-weakening.txt`。

- `tests/progress.test.ts`：`GIT_ARGS` 追加 `-c maintenance.auto=false`、`-c maintenance.autoDetach=false`、`-c gc.auto=0`（D:44）；新增 `initGitRepo`（D:181–186）在 `git init -q` 后立即设置同样三项本地 config；三处初始化（D:919/937/1359）均改为该 helper，对应 3 处 commit（D:921/939/1391）均展开带三项 `-c` 的 `GIT_ARGS`。新增回归 `C1: temporary git fixtures ...`（D:1383–1398）检查三项 `--local --get` 精确值、无残留 `maintenance.lock`/`gc.pid`，并用 `.git/pf-ci4-probe` 写入后摘要变化反证快照未跳过 `.git`。
- `tests/delivery-check.test.ts`：`commitAll`（D:118–131）的 commit 参数新增同三项 `-c`；`makeFixture`（D:239–266，config 在 247–249）在 init 后追加三项本地 config；新增回归 D:954–959 检查三项精确值。
- `tests/exec-contract-cli.test.ts`：`makeGitRepo` 在 init 后追加三项 config（D:97–99），两处 commit（D:102、107）均带同三项 `-c`；新增回归 D:551–556。
- `tests/task-preflight.test.ts`：`makeRepo` 在 init 后追加三项 config（D:97–99），唯一 commit（D:102）带同三项 `-c`；新增回归 D:849–854。

## 零弱化反证（均逐字节比较）

`snapshotTree`/`snapshotDir` 函数体 S 与 D 完全相同，行号只因前置新增行顺移：

| 函数 | S 行 | D 行 | 字节 | SHA-256 |
|---|---:|---:|---:|---|
| `tests/progress.test.ts:snapshotTree` | 155 | 156 | 650 | `d6b6aa079ad988c32688034f895580ccfb060f65496af96c4a7e0d63aaf81fd9` |
| `tests/delivery-check.test.ts:snapshotTree` | 277 | 283 | 784 | `417c6456e5b65bc8317600ac3e8c892b51e3f01ca402842c093e02a569338b6` |
| `tests/exec-contract-cli.test.ts:snapshotDir` | 204 | 207 | 656 | `92500e7cdc4306882ec52c10db5df4cc1ffd5f1a39aff4c15ea4c658e15e9496` |
| `tests/task-preflight.test.ts:snapshotDir` | 240 | 243 | 872 | `e411dc1a092ea84db1e91a078d2439fd7852d15e129f48d2e94b0b4b833121ff` |

`tests/delivery-check.test.ts` 的锁断言 S:911 与 D:917 内容均为 `assert.ok(!path.endsWith('.lock'), 'unexpected lock file: ' + path);`，未改。四函数仍遍历（含 `.git/**`）全部普通文件；diff 未添加任何过滤/排除。

## 独立先红（系统 /tmp 临时归档）

从 `git archive S_CI4` 导出到 `/tmp/pf-ci4-aud-red.rxUHFq`，只追加 D 的 4 条回归断言并保留 S 的旧夹具：三份 sibling 是 D 尾块原文追加；progress 的断言只把新 helper 调用还原为 S 原内联 `git(dir, ['init', '-q'])` 并增加断言所需 `existsSync` import。未将任何配置修复带入首红副本。注入哈希、方法与完整 diff 记录在 `logs/C2-red-injection-provenance.txt` 与 `logs/C2-red-injection-*.diff`；临时目录已清理。

| 文件 | exit | tests | pass | fail | evidence |
|---|---:|---:|---:|---:|---|
| progress | 1 | 47 | 46 | 1 | `logs/C2-red-progress.log/.exitcode` |
| delivery-check | 1 | 29 | 28 | 1 | `logs/C2-red-delivery.log/.exitcode` |
| exec-contract-cli | 1 | 15 | 14 | 1 | `logs/C2-red-exec.log/.exitcode` |
| task-preflight | 1 | 36 | 35 | 1 | `logs/C2-red-preflight.log/.exitcode` |

四条均失败在各自新增断言：progress 为 `AssertionError ... git config --local --get maintenance.auto:`；delivery 为 `git config --local --get maintenance.auto failed`；exec/task 为 `runGit` 调起 `git config --local --get maintenance.auto` 的 execFileSync 非零。首红是未修复夹具的确定性配置回归失败，不冒充远端非确定性 `.git/objects/maintenance.lock` 竞态原样复现。

## 独立转绿（干净 D）

- `for i in 1 2 3 4 5; do node --test tests/progress.test.ts; done`：5 轮分别 exit=0，每轮 47 tests / 47 pass / 0 fail / 0 cancelled / 0 skipped，real 25.39 / 25.41 / 25.27 / 25.29 / 25.18s；完整日志 `logs/C2-green-progress-repeats.log`，退出码 `...exitcode`。
- `node --test tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts`：exit=0，80 tests / 80 pass / 0 fail / 0 cancelled / 0 skipped，real 14.72s；`logs/C2-green-siblings.log/.exitcode`。
- 本轮先红进程全部退出后才启动上述绿色复跑；`logs/C2-green-run-meta.txt` 保存 HEAD/tree、TMP、起止进程样本及状态。样本仅误匹配到采样器自己的 `awk` 命令文本，没有外部测试或残留测试进程。

## 对照 builder 原件

D 中 `docs/engineering/evidence/PF-CI-REPAIR-04/logs/` 保留四条原测试的完整红/绿日志与退出标量；独立读取摘要与回执一致：progress 红 47/46/1 exit1、绿 47/47/0 exit0，5 repeat 均 exit0；siblings 红 80/77/3 exit1、绿 80/80/0 exit0。其原日志和 D 的四个测试 diff 都在绑定提交内，未引用工作区外历史。第一轮审计的绿色后台任务曾与审计自己的首红短时重叠；发现后作废并整组重跑，当前留存的 `C2-green-*` 为无重叠的最终一轮（10:48:27 开始）。
