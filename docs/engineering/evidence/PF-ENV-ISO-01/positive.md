# PF-ENV-ISO-01 C1 positive evidence

## 输入与范围

- 任务包：`PF-ENV-ISO-01`（冻结判据 C1）。
- 基线目标：`1a682b60a2e49841a7cb8d91f397b1dea0b154f6`（本仓库隔离候选的起点）。
- 范围：仅本包写集内的 `src/core/environment.ts`、`src/commands/doctor.ts`、`tests/environment-isolation.test.ts` 与证据/回执。
- 固定输入全部是本地合成夹具：临时目录由 `mkdtempSync(tmpdir(), ...)` 创建；端口只绑定 `127.0.0.1` 的临时端口；DB 使用纯内存测试替身；clock 为注入的固定 UTC 时间；没有任何真实业务库、外部主机、凭据文件或历史命令被执行。

## 命令、退出码与实际输出

### 1) 隔离正例测试（两任务独立根、动态端口、独立 DB 替身、注入 clock、哨兵、释放）

```text
$ node --test tests/environment-isolation.test.ts
✔ C1: two tasks in independent temp roots, dynamic ports, DB doubles and injected clocks do not cross-talk (138.565291ms)
✔ C2: reused declared port is rejected before startup and writes nothing (1.017041ms)
✔ C2: a port bound by another owner is rejected without terminating it (1.352583ms)
✔ C2: a port leased by an active task cannot be reused by a second task (44.082916ms)
✔ C2: the same database key is rejected before startup (72.095583ms)
✔ C2: a shared or outside-workspace writable dependency directory is rejected before startup (10.257167ms)
✔ C2: a missing required variable is rejected and only source/presence is reported (5.917459ms)
✔ C2: target root drift, head drift and unverifiable head are rejected before startup (1.658625ms)
✔ invalid isolation declarations fail closed with a hint (0.494125ms)
✔ doctor CLI runs environment preflight read-only and never prints a runtime secret (2258.479166ms)
✔ doctor CLI rejects each unsafe declaration in D9 with exit 1 and no socket/path side effects (15902.111584ms)
✔ doctor CLI reports malformed isolation JSON as D9 fail without a stack trace (3075.965375ms)
ℹ tests 12
ℹ suites 0
ℹ pass 12
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 22236.395417
[exit code: 0]
```

原件：`docs/engineering/evidence/PF-ENV-ISO-01/raw/green-targeted.log`。

### 2) 用户 CLI 只读预检正例（两角色独立声明）

```text
$ node docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.mjs
{"label":"positive-two-independent-roles","exitCode":0,"expectedExitCode":0,"d9Status":"ok","expectedD9":"ok","d9Message":"environment isolation preflight passed (2 role(s); offline and clock strategies declared)","secretLeaked":false,"workspaceCreated":false,"stderr":""}
...
[exit code: 0]
```

原件：`docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.log`。

## 对象与断言核对

- 两个角色声明：`task-a/builder` 与 `task-b/auditor`；各自独立 workspace、`databaseKey`、`writableDependencyDir`。
- 预检返回 `ok=true`，并返回本调用拥有的 lease；8 个独占键全部存在（每角色 workspace / port / database / dependency 各 1 个）。
- 动态端口由 `127.0.0.1` 临时绑定取得，两个值均为正整数且互不相等；测试随后分别用这两个端口监听成功。
- 两个注入 clock 分别固定在 `2026-12-15T00:00:00.000Z` 与 `2026-12-16T00:00:00.000Z`，互不串扰。
- 哨兵：`task-a` 写入 `sentinel-a.txt`、`task-b` 写入 `sentinel-b.txt`；各自目录只包含自己的哨兵与 `.cache`，互不可见。
- DB 替身：两个内存替身写入同一个逻辑 key 后分别读到 `value-a` / `value-b`；删除 `task-a` 的一条记录后 `task-b` 仍保留且 size=1。
- 环境变量事实只输出 `{name, source:"runtime", required, present}`；测试断言报告序列化结果不含合成密钥值 `synthetic-secret-a-9c1f` / `synthetic-secret-b-7d2e`。
- 释放：关闭本任务自己绑定的两个 loopback 服务后调用 `lease.release()`；8 个 lease 键全部消失，`unrelated-owner/keep.txt`（另一所有者资源）保持原样；重复调用 release 幂等；释放后同一位置可重新预检成功并释放。
- 用户 CLI 侧：`doctor --dir=<temp project> --json` 返回 `D9 ok`、exit 0、未创建任何 workspace、stdout/stderr 均不含合成密钥值。
