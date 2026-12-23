# C1 · 基线核对、旧夹具实跑与 120ms 计时竞态根因

## 1. 冻结绑定与工作树

- 任务：`PF-CLI-PROGRESS-01-REWORK-01`（builder；只修 F-01 的既有计时夹具 flake）
- lead 绑定 S_REWORK = `8b4426569b1336e881be293895ef83eef510ff87`；本工作树 cwd：
  `/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01`，
  branch `pf-cli-progress-01-rework-01`，HEAD = S_REWORK，`git status --porcelain` 0 行。
- 旧交付 D = `9594fc4d309aee813862b298e656c163a2f81bc0` 是 S_REWORK 的祖先：
  `git merge-base --is-ancestor 9594fc4d... HEAD` exit 0。
- 基线实测记录：`logs/C1-baseline-state.log`（HEAD/tree/branch/node v24.14.1/npm 11.11.0/clean/旧 D 祖先；改前
  `tests/eval-matrix.test.ts` sha256 = `a984ec09a3a692ea7f7aac64f74e1fa90f14ee628edd581cfd8a8a0565857c32`）。
- 说明：新任务书列出的审计原件（`docs/engineering/review/审查-PF-CLI-PROGRESS-01-AUD-2026-12-24.md`、
  `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-AUD.md`、`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/**`）
  位于 main 检出（commit `ed7662a`）而不在由旧 D 长出的 S_REWORK 树内；本次只读查阅 main 检出中的同一文件，
  未修改、未复制进本分支。

## 2. 修改前原夹具实跑（如实记录：隔离下未复现）

命令（cwd = 上述 worktree，未改 `tests/eval-matrix.test.ts` 之前）：

```
node --test --test-name-pattern='executor timeout and nonzero exit' tests/eval-matrix.test.ts
```

结果：**exit 0**；tests 1 / pass 1 / fail 0 / duration_ms 46979.498458；real 47.03s；
`✔ executor timeout and nonzero exit are arm-level failures: every arm is attempted and the matrix does not stop (40656.565375ms)`。
原始日志：`logs/C1-prefix-timeout-fixture-run1.log`。

**结论：隔离单次运行未复现 `7 !== 8`**（与审计独立隔离复跑 exit 0 一致，见其
`logs/C5-eval-matrix-isolated-rerun.log`，该次测试耗时 37537.334583ms）。因此本次没有伪造红日志；
F-01 的真实失败来自审计在干净 D 树的独占全量运行（下节原文）。

## 3. F-01 的真实失败事实（审计原件，只读引用）

来源（main 检出）：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/logs/C5-full-check.log`；
摘要：`docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/C5-tests-and-exclusive-full-check.md` §3。

- 干净 D（`9594fc4d…`）树，OP-008 独占 `npm run check`：**exit 1**；tests 2695 / pass 2694 / fail 1 /
  cancelled 0 / skipped 0 / todo 0 / duration_ms 501820.395916（real 503.25s）。
- 唯一失败：`tests/eval-matrix.test.ts:698` 的 timeout 测试，断言在 :704：
  `AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: 7 !== 8`（actual 7 / expected 8，
  `assert.equal(readMarkers(timeoutRun.markerDir).length, 8)`），该测试耗时 20219.526709ms。
- 审计结论：pre/post `ps` 0 匹配、16 次 mid 采样无外部测试进程，排除并发测试进程干扰；
  同文件 S↔D 完全未改（sha256 `a984ec09…857c32`），隔离复跑 exit 0；lead 裁决
  `docs/engineering/review/审查-PF-CLI-PROGRESS-01-AUD-2026-12-24.md` 记 F-01 P1 为唯一阻断。

## 4. 代码走查与竞态根因（修改前）

证据指针：`tests/eval-matrix.test.ts` 修改前第 69–109 行的 `FAKE_EXECUTOR_SOURCE`，与第 698–704 行
timeout 测试。

1. `:702` 设置 `executorEnv: { FAKE_SLEEP_MS: '5000', FAKE_REQUESTS: '0' }, timeoutMs: 120`；harness 的
   `runExecutor`（`src/tools/eval-matrix.ts:598` 起）在 `spawn(process.execPath, [fake-executor.mjs])` 之后
   `setTimeout(120ms)`，到点 `child.kill('SIGKILL')`。
2. 修改前的假执行器脚本，把**写 marker 的全部前置动作**放在 `process.stdin.on('end', async () => {…})`
   回调内：先 `Buffer.concat(chunks)`、`randomUUID()`、写 stdin dump 文件、组装 marker，再
   `writeFileSync(markerPath, JSON.stringify(marker))`（原第 73–90 行）。只有 stdin 收完 `end` 后才写 marker。
3. 因此一条 arm 要在 120ms 内先后完成：Node v24 冷启动 + 模块加载（`node:fs`/`node:crypto`/`node:path`）、
   harness 写入并关闭 stdin、子进程读完全部 stdin、同步写 stdin dump、同步写 marker JSON。
   在独占全量的满载（多测试文件并发、CPU/IO 竞争）下，这些步骤偶发超过 120ms，子进程在写出 marker 前
   即被 SIGKILL，导致 `readMarkers(...).length` 为 7 而 :704 期望 8。普通隔离运行负载低，通常远低于
   120ms，故未复现。120ms 是对冷启动的**极端紧绷**假设，属既有测试夹具的计时竞态，不是产品缺陷
   （`flow progress` 实现、其它断言与 harness 逻辑均无关）。

## 5. 最小修复方向（C2 实施）

只改 `tests/eval-matrix.test.ts`：
- 假执行器新增由显式环境变量 `FAKE_EAGER_MARKER=1` 控制的**启动即原子写初始 marker**
  （写同目录 `.tmp` 后 `renameSync`，读端永远不会看到半截 JSON），stdin end 后仍用同一原子写函数
  写完整 stdin 字段更新（保留 `stdinBytes`/`stdinSha256`/`stdinDump`/`envHasLeak`/`statuses` 等字段）。
- timeout 测试把 `timeoutMs` 由 120ms 放宽为 5000ms，`FAKE_SLEEP_MS` 由 5000ms 提高到 60000ms
  （远大于 timeout，保证真实超时先于脚本自身结束），并给该测试显式加 `FAKE_EAGER_MARKER: '1'`。
- 不改、不删、不弱化任何断言；不改 `src/**`、不改其他测试；其他测试未设置该环境变量，行为保持不变。
