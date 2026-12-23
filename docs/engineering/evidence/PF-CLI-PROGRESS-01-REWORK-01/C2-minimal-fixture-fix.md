# C2 · 最小确定性稳定 `tests/eval-matrix.test.ts:698` 超时夹具（零语义弱化）

## 1. 改动范围（仅一个文件）

`git diff --numstat HEAD -- tests/eval-matrix.test.ts` → `25  7  tests/eval-matrix.test.ts`（+25/−7），
唯一改动文件；diff 原件 `logs/C2-fixture-fix.diff`，统计 `logs/C2-fixture-fix-stats.log`。
`tests/eval-matrix.test.ts` sha256：`a984ec09…857c32`（S）→ `6121c4e3…ee5acf`。

## 2. 修法（由显式环境变量控制；同处计时放宽，互不削弱）

### 2.1 假执行器：启动即原子写初始 marker 同步点（仅 `FAKE_EAGER_MARKER=1` 生效）

`FAKE_EXECUTOR_SOURCE` 内：

- 在注册 stdin 监听**之前**（模块顶层）生成一次 `id`/`markerPath`/`startedAt`，定义
  `writeMarkerAtomic(value)`：写 `<markerPath>.tmp` 后 `renameSync(tmp, markerPath)`（同目录原子替换，
  读端永不看到半截 JSON；`.tmp` 不匹配 `readMarkers` 的 `marker-*.json` 过滤）。
- `if (process.env.FAKE_EAGER_MARKER === '1')` 时立即用该原子写落一个**完整可解析 JSON** 的初始 marker
  （`id/pid/startedAt/endedAt:null/stdinBytes:0/stdinSha256:<空输入哈希>/stdinDump:null/cwd/HOME/
  DSH_HOME/TMPDIR/envHasLeak/proxyUrl/statuses:[]`）。默认（未设置该 env）不写初始 marker，其他测试
  行为与原来一致：仍恰好 1 个 marker/arm。
- stdin `end` 后：沿用原有 `Buffer.concat(chunks)` → 写 stdin dump → 组装完整 marker（`stdinBytes`/
  `stdinSha256`/`stdinDump`/`envHasLeak`/`statuses` 原样保留）→ 用同一个 `writeMarkerAtomic` 更新同一
  `markerPath`（不是第二个文件）；`startedAt` 复用启动时值，`endedAt` 仍为完成后 `Date.now()`。
- 没有新增 stdout/stderr 输出；不改变行协议或 marker 文件名/字段。

### 2.2 计时夹具：把极端紧绷的 120ms 放宽为合理余量

timeout 测试（原 :702，现 :717 附近）唯一一行：

```
// 改前
const timeoutRun = await prepareAndRun(shared, { executorEnv: { FAKE_SLEEP_MS: '5000', FAKE_REQUESTS: '0' }, timeoutMs: 120 });
// 改后（并加两行注释说明 eager marker/environment）
const timeoutRun = await prepareAndRun(shared, { executorEnv: { FAKE_SLEEP_MS: '60000', FAKE_REQUESTS: '0', FAKE_EAGER_MARKER: '1' }, timeoutMs: 5000 });
```

- `timeoutMs` 120 → **5000**（约 41 倍余量，覆盖满载 Node v24 冷启动抖动）；
- `FAKE_SLEEP_MS` 5000 → **60000**（timeout 的 12 倍，保证 harness 的真实超时先于脚本自身结束，
  不会变成 exit 0 的普通完成）；
- 仅此测试设置 `FAKE_EAGER_MARKER: '1'`；其余测试仅 `FAKE_SLEEP_MS`/`FAKE_REQUESTS`/`FAKE_EXIT` 不变。
- 语义仍是：真实 spawn 8 个 arm、各被 `runExecutor` 的 5000ms 定时器 SIGKILL → `timedOut=true` →
  `executor_timeout`；不是把超时改为成功或跳过。

## 3. 零断言弱化证明

- `git diff -U0 HEAD -- tests/eval-matrix.test.ts | grep '^[+-].*assert\.'` 计数 **0**；
  assert 行数 before 203 = after 203（见 `logs/C2-fixture-fix-stats.log`）。
- 以下既有 timeout 断言逐字未动：`readMarkers(timeoutRun.markerDir).length === 8`、
  `result.globalStop === null`、`arm.status === 'executor_timeout'`、`arm.executor?.timedOut === true`、
  `EXECUTOR_TIMEOUT`、`arm.budget?.armSettledU === 0`；`exitRun` 的全部非零退出断言原样。
- `stdinBytes`/`stdinSha256`/`stdinDump`/`envHasLeak`/`HOME`/`DSH_HOME`/`statuses` 等 marker 字段与
  stdin dump 内容未改；其他测试不设 `FAKE_EAGER_MARKER`，仍只有 stdin end 写 marker（1 个/arm）。
- 未改 `src/**`、未改其他测试文件（`git diff --name-only HEAD` 仅 `tests/eval-matrix.test.ts`）。

## 4. 改后第一次单跑（验证路径真的可超时且 marker 齐）

命令（cwd = 本 worktree，改后）：

```
node --test --test-name-pattern='executor timeout and nonzero exit' tests/eval-matrix.test.ts
```

结果：**exit 0**；tests 1 / pass 1 / fail 0；该测试 duration 77440.848292ms，进程 duration_ms 83580.498375，
real 83.63s（改前同命令 47.03s：+8×~4.88s 即放宽 timeout 的预期增量）；原始日志
`logs/C2-postfix-timeout-fixture-run1.log`。`npx tsc --noEmit` exit 0。
