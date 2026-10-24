---
title: 交付记录：P0A-02 CLI 参数解析与两个静默 bug
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent B
last_verified: 2026-10-24
verified_against: 4abe660
---

# 交付记录：P0A-02 CLI 参数解析与两个静默 bug

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent B
- 审查 Agent：主会话
- 变更文件：
  - `src/cli.ts`（修改：用 `node:util.parseArgs` 替换手写解析，统一错误出口；含复核后 TS2352 类型修复）
  - `tests/cli.test.ts`（新建：C1—C7 命令级子进程测试）
  - `docs/engineering/tasks/交付-P0A-02-CLI.md`（新建：本记录）
- 关联需求 / 决策 / 契约：DESIGN §10.1、§10.2-2、§10.3「写 check-return 前」；D5「不静默」；L-001 / L-002 / L-003；任务书 P0A-02
- 风险等级：L2
- 工作区基线：HEAD `4abe660`

## 实现摘要

做了什么：

- `src/cli.ts` 删除手写 `parseFlags`，改用 `node:util.parseArgs`；两个命令各自声明 options，统一 `strict: true`、`allowPositionals: true`。未知标志、缺值由 `parseArgs` 抛错，`main` 捕获后经 `fail()` 写到 stderr 并 `exit 2`，只打印消息、用法与修法，不打印堆栈。
- 新增命令级校验：`--check` 必须配 `--out`；`--write` 与 `--check` 互斥；`--kit=` / `--out=` 空值显式失败；缺少位置参数显式失败。
- `--kit` 同时接受 `--kit=路径` 与 `--kit 路径`；`--exclude` 使用 `multiple: true` 支持重复，并保留原来的逗号分隔写法；空 `--exclude` 不覆盖默认 README 排除。
- 合法路径保持原语义：无 `--out` 打印；`--out` 无 `--write` 打印且不落盘；`--check` 一致 0、不一致 1；`scaffold` 成功 0、启动包无效 2；`version` 0；`help` 0；未知命令 2。
- 新增 `tests/cli.test.ts`：C1—C7 用 `node:test` + `spawnSync(process.execPath, [src/cli.ts, ...])`，从真实子进程断言退出码、stdout/stderr 与副作用。
- 类型检查修复（主会话复核后）：`isParseArgsError` 先 `instanceof Error` 收窄，再从 `{ code?: unknown }` 读取 `code` 并判断，消除 `Error` 直接断言导致的 TS2352；运行时判定逻辑不变。

没做什么（非目标 / 禁止路径）：

- 未改 `src/commands/**`、`src/kit.ts`、`tests/index.test.ts`、`tests/scaffold.test.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`README.md`、`.flow.json`、`docs/kit/**`、`docs/DESIGN.md`。
- 未实现 `--json`、`brief`、`check-return`。
- 未跑 `npm install`、未执行 `git add/commit/push`；`npm run typecheck` 仅在复核后补跑并记录（见「类型检查修复」），统一门禁仍由主会话复跑。

有意的兼容性收紧（任务书「风险与兼容性」已声明）：

- 未知标志、缺值、`--write --check`、`--check` 缺 `--out`、`--kit`/`--out` 空值现在退出 2，不再静默忽略或回落默认值。
- `--exclude=` 空值仍视为“未指定”，保留默认 README 排除（与旧行为一致）。

## 验证证据

| 检查项 | 命令/方式 | 退出码/结果 | 证据位置 | 状态/限制 |
|---|---|---|---|---|
| 先红 | `node --test tests/*.test.ts`（改实现前） | 1；8 通过 / 4 失败，失败恰为 C1—C4 | 下方「先红输出」 | 符合预期 |
| 后绿 | `node --test tests/*.test.ts`（改实现后） | 0；12/12 通过 | 下方「后绿输出」 | 全绿 |
| B1 `--check` 缺 `--out` | `node src/cli.ts index <tmp> --check` | 2 | stderr 含 `--out`；stdout 无索引表；无堆栈 | PASS |
| B2 空格形式 `--kit` | `node src/cli.ts scaffold <tmp>/new --kit /nope` | 2 | `<tmp>/new` 未被创建 | PASS |
| B3 未知标志 | `node src/cli.ts index <tmp> --nope` | 2 | stderr 含 `--nope` | PASS |
| B4 互斥组合 | `node src/cli.ts index <tmp> --out=x --write --check` | 2 | 未产生输出文件；无堆栈 | PASS |
| B5 原有行为不回归 | C5/C6/C7 + 既有 5 条 | 0 | 12/12 通过 | PASS |
| B6 先红后绿有记录 | 本记录「先红输出」「后绿输出」 | — | 完整命令输出 | PASS |
| B7 无越界改动 | `git status --short` | — | 见「越界改动核对（B7）」 | PASS（含并行说明） |
| 类型检查（复核后补跑） | `npm run typecheck` | 修复前 1（TS2352）；修复后 0 | 下方「类型检查修复」 | PASS（统一门禁仍由主会话复跑） |

### 先红输出（改实现前）

命令：`node --test tests/*.test.ts`
退出码：1（8 通过 / 4 失败；失败恰为 C1—C4，C5—C7 与既有 5 条通过）

```
✖ C1 index --check 缺 --out：退出 2，stderr 指出 --out，不打印索引表 (67.272083ms)
✖ C2 scaffold --kit 空格形式指向不存在路径：退出 2，目标目录不被创建 (68.071ms)
✖ C3 index 未知标志：退出 2，stderr 含 --nope (64.395375ms)
✖ C4 index --write 与 --check 互斥：退出 2 (67.57075ms)
✔ C5 version：退出 0 并打印版本号 (65.027625ms)
✔ C6 scaffold --kit=<有效启动包>：退出 0，目录被创建 (68.605875ms)
✔ C7 index --out 先 --write 再 --check：均退出 0 (128.584667ms)
✔ 扫描：排除 README、按文件名排序、缺 H1 时回落文件名 (10.250417ms)
✔ 渲染：只出文件与标题两列，标题里的竖线转义 (0.167584ms)
✔ syncIndex：--check 能发现不一致，--write 后一致 (1.902833ms)
✔ scaffold 铺目录、记录启动包版本、不复制规则正文 (3.658667ms)
✔ scaffold 幂等：已存在的文件跳过，--force 覆盖 (1.771791ms)
ℹ tests 12
ℹ suites 0
ℹ pass 8
ℹ fail 4
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 616.132542

✖ failing tests:

test at tests/cli.test.ts:34:1
✖ C1 index --check 缺 --out：退出 2，stderr 指出 --out，不打印索引表 (67.272083ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  0 !== 2
  
      at TestContext.<anonymous> (file:///Applications/My_everything/dsh/project-flow/tests/cli.test.ts:40:10)
      at Test.runInAsyncScope (node:async_hooks:228:14)
      at Test.run (node:internal/test_runner/test:1118:25)
      at Test.start (node:internal/test_runner/test:1015:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 0,
    expected: 2,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at tests/cli.test.ts:45:1
✖ C2 scaffold --kit 空格形式指向不存在路径：退出 2，目标目录不被创建 (68.071ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  0 !== 2
  
      at TestContext.<anonymous> (file:///Applications/My_everything/dsh/project-flow/tests/cli.test.ts:51:10)
      at Test.runInAsyncScope (node:async_hooks:228:14)
      at Test.run (node:internal/test_runner/test:1118:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:787:18)
      at Test.postRun (node:internal/test_runner/test:1247:19)
      at Test.run (node:internal/test_runner/test:1175:12)
      at async startSubtestAfterBootstrap (node:internal/test_runner/harness:358:3) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 0,
    expected: 2,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at tests/cli.test.ts:55:1
✖ C3 index 未知标志：退出 2，stderr 含 --nope (64.395375ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  0 !== 2
  
      at TestContext.<anonymous> (file:///Applications/My_everything/dsh/project-flow/tests/cli.test.ts:61:10)
      at Test.runInAsyncScope (node:async_hooks:228:14)
      at Test.run (node:internal/test_runner/test:1118:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:787:18)
      at Test.postRun (node:internal/test_runner/test:1247:19)
      at Test.run (node:internal/test_runner/test:1175:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:787:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 0,
    expected: 2,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at tests/cli.test.ts:65:1
✖ C4 index --write 与 --check 互斥：退出 2 (67.57075ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  1 !== 2
  
      at TestContext.<anonymous> (file:///Applications/My_everything/dsh/project-flow/tests/cli.test.ts:72:10)
      at Test.runInAsyncScope (node:async_hooks:228:14)
      at Test.run (node:internal/test_runner/test:1118:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:787:18)
      at Test.postRun (node:internal/test_runner/test:1247:19)
      at Test.run (node:internal/test_runner/test:1175:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:787:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 1,
    expected: 2,
    operator: 'strictEqual',
    diff: 'simple'
  }
```

### 后绿输出（改实现后）

命令：`node --test tests/*.test.ts`
退出码：0（12/12 通过）

```
✔ C1 index --check 缺 --out：退出 2，stderr 指出 --out，不打印索引表 (67.933208ms)
✔ C2 scaffold --kit 空格形式指向不存在路径：退出 2，目标目录不被创建 (64.114375ms)
✔ C3 index 未知标志：退出 2，stderr 含 --nope (64.916625ms)
✔ C4 index --write 与 --check 互斥：退出 2 (64.94025ms)
✔ C5 version：退出 0 并打印版本号 (64.379667ms)
✔ C6 scaffold --kit=<有效启动包>：退出 0，目录被创建 (70.612459ms)
✔ C7 index --out 先 --write 再 --check：均退出 0 (136.089042ms)
✔ 扫描：排除 README、按文件名排序、缺 H1 时回落文件名 (10.116542ms)
✔ 渲染：只出文件与标题两列，标题里的竖线转义 (0.163833ms)
✔ syncIndex：--check 能发现不一致，--write 后一致 (1.831667ms)
✔ scaffold 铺目录、记录启动包版本、不复制规则正文 (2.706875ms)
✔ scaffold 幂等：已存在的文件跳过，--force 覆盖 (2.026542ms)
ℹ tests 12
ℹ suites 0
ℹ pass 12
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 617.200292
```

### 类型检查修复（主会话复核后补跑，2026-10-24）

复核发现 `src/cli.ts` 的 `isParseArgsError` 把 `Error` 直接断言成 `{ code: string }`，统一 typecheck 报 `TS2352`。先复现（先红）：

命令：`npm run typecheck`
退出码：1

```
> project-flow@0.0.1 typecheck
> tsc --noEmit

src/cli.ts(44,6): error TS2352: Conversion of type 'Error' to type '{ code: string; }' may be a mistake because neither type sufficiently overlaps with the other. If this was intentional, convert the expression to 'unknown' first.
  Property 'code' is missing in type 'Error' but required in type '{ code: string; }'.
```

修复（`src/cli.ts` 第 40—44 行）：先用 `if (!(error instanceof Error)) return false;` 收窄，再从 `{ code?: unknown }` 读取 `code` 并判断，去掉对 `Error` 的直接断言。修改后（后绿）：

命令：`npm run typecheck`
退出码：0

```
> project-flow@0.0.1 typecheck
> tsc --noEmit
```

同时 `node --test tests/*.test.ts` 退出码 0（12/12），并复测未知标志、缺 `--out` 仍为 exit 2、stderr 无堆栈。

### 最终代码的 CLI 级验收（2026-10-24 复跑）

对最终代码以真实子进程断言退出码与副作用；错误用例同时断言 stderr 中匹配 `^[[:space:]]+at ` 的堆栈行数为 0：

```
B1	exit=2(expected 2)	stack=0	PASS
B1 stderr含--out: PASS
B1 stdout无索引表: PASS
B2	exit=2(expected 2)	stack=0	PASS
B2 目标目录未创建: PASS
B3	exit=2(expected 2)	stack=0	PASS
B3 stderr含--nope: PASS
B4	exit=2(expected 2)	stack=0	PASS
B4 未写文件: PASS
C5	exit=0(expected 0)	stack=0	PASS
C6	exit=0(expected 0)	stack=0	PASS
C6 .flow.json存在: PASS
C7a	exit=0(expected 0)	stack=0	PASS
C7b	exit=0(expected 0)	stack=0	PASS
S1	exit=0(expected 0)	stack=0	PASS
S1 空格--kit生效: PASS
S2	exit=0(expected 0)	stack=0	PASS
S2 exclude重复生效: PASS
S5	exit=1(expected 1)	stack=0	PASS
S5 --check不一致未写文件: PASS
S7	exit=2(expected 2)	stack=0	PASS
S8	exit=2(expected 2)	stack=0	PASS
E4	exit=2(expected 2)	stack=0	PASS
E5	exit=0(expected 0)	stack=0	PASS
SUMMARY PASS=15 FAIL=0
```

补充说明（同轮手工命令，均退出 0/1/2 符合预期）：

| 场景 | 命令 | 退出码 | 观察 |
|---|---|---|---|
| 有效空格形式 `--kit` | `node src/cli.ts scaffold <tmp>/ok-space --kit <fakeKit>` | 0 | `.flow.json` 的 `kit.path` 为传入路径，启动包版本 v4.4 |
| `--exclude` 可重复 | `node src/cli.ts index <tmp> --exclude a.md --exclude b.md` | 0 | 输出不含 `a.md`、`b.md` |
| 逗号形式兼容 | `node src/cli.ts index <tmp> --exclude=a.md,b.md` | 0 | 输出不含 `a.md`、`b.md` |
| 无 `--out` 打印 | `node src/cli.ts index <tmp>` | 0 | stdout 为索引表，不落盘 |
| `--out` 无 `--write` | `node src/cli.ts index <tmp> --out=<fresh>` | 0 | 打印索引表，文件未创建 |
| `--check` 不一致 | `node src/cli.ts index <tmp> --out=<stale> --check` | 1 | stderr 提示用 `--write` 更新，文件未创建 |
| `--kit=/nope`（等号） | `node src/cli.ts scaffold <tmp>/bad-eq --kit=/nope` | 2 | 目标目录未被创建 |
| `--kit` 缺值 | `node src/cli.ts scaffold <tmp>/missing --kit` | 2 | stderr 为 `Option '--kit <value>' argument missing` |
| `--out` 缺值 | `node src/cli.ts index <tmp> --out` | 2 | stderr 为 `Option '--out <value>' argument missing` |
| 未知命令 | `node src/cli.ts nope` | 2 | stderr 含“未知命令：nope” |
| `help` | `node src/cli.ts help` | 0 | 打印完整用法 |
| 默认 README 排除 | `node src/cli.ts index <tmp>` 与 `--exclude=` | 0 / 0 | 两种写法都不把 README.md 列进索引 |

所有退出 2 的错误用例 stderr 均无堆栈（`^[[:space:]]+at ` 计数 0），且非法组合在产生文件副作用之前失败。

### 越界改动核对（B7）

交付时 `git status --short`：

```
 M package.json
 M src/cli.ts
 M tsconfig.json
?? docs/engineering/tasks/
?? package-lock.json
?? tests/cli.test.ts
```

说明：

- B 自属改动只有 `src/cli.ts`（内容改写；可执行位 `100644 => 100755` 是并行 Agent A 按任务书执行的 `chmod +x`，非 B 内容改动）、`tests/cli.test.ts`、本交付记录。
- `package.json`、`tsconfig.json`、`package-lock.json` 是并行 Agent A 的 P0A-01 范围，不是 B 的改动；任务书明确“A 负责 package.json / tsconfig.json / 安装 devDeps，B 不得碰这些文件”，B 未碰。
- `docs/engineering/tasks/` 整体未跟踪：其中两份任务书非 B 新建，本记录是 B 的交付物，任务书指定写在该目录。
- 未出现 `src/commands/**`、`src/kit.ts`、`tests/index.test.ts`、`tests/scaffold.test.ts`、`README.md`、`.flow.json`、`docs/kit/**`、`docs/DESIGN.md` 的改动。

## 未验证项与风险

- 类型检查：复核后已补跑 `npm run typecheck`，修复 `TS2352` 前红（exit 1）后绿（exit 0），证据见「类型检查修复」。按任务书，最终统一门禁仍由主会话在 A 完成依赖对齐后复跑；本记录不把该次运行当作合并后的最终结论。
- 未跑 `npm install`：devDeps 与 lockfile 由 A 负责；本记录测试运行于工作区现有 `node_modules`。
- 未验证 `--json`、`brief`、`check-return`：不在本任务范围。
- 额外位置参数（如 `index a b`）仍沿用旧行为只取第一个、不报错；任务书未要求收紧，本次未改。
- 测试临时目录位于 `os.tmpdir()` 且不清理（任务书允许），不影响仓库。
- 环境：Node v24.14.1、macOS；`parseArgs` 的 `multiple` / `strict` / `allowPositionals` 自 Node 18.3 起可用，在当前 `package.json` engines 范围内（engines 的调整属 A 的 P0A-01）。
- 兼容性提醒：README「已知问题」两条在修复后过期，按任务书由主会话验收后同步 README；本任务未改 README。

## 经验系统交付检查

- 检索的相关经验/规则：DESIGN §10.1 / §10.2-2 / §10.3；D5「不静默」；L-001「静默回落 = 事故」；L-002「先红后绿」；L-003「负向用例必须证明路径真的通到目标行为」。
- 采用或未采用的条目及理由：
  - 采用 L-001：四类负向输入全部显式 exit 2，不回落默认启动包或默认输出。
  - 采用 L-002：先写 C1—C7，记录 8 通过 / 4 失败（C1—C4），再改实现到 12/12 全绿。
  - 采用 L-003：C2 除退出码外断言 `<tmp>/new` 不存在；B4 断言不产生输出文件；所有错误用例核对 stderr 无堆栈行。
- 新增问题 ID：无。
- 新增经验/知识/规则候选 ID：无新增。
- 失败尝试记录：首次先红时 C7 意外失败，原因是测试夹具把 `--out` 放在被扫描目录内，第二次扫描把索引文件自身当成新条目，导致 `--check` 退出 1；这是测试夹具问题而非实现问题。将输出文件移到被扫描目录之外后，先红恰为 C1—C4。本记录中的「先红输出」为修正夹具后的结果。
- 自动化固化结果：`tests/cli.test.ts` 新增 7 条 CLI 级测试，随 `node --test tests/*.test.ts` 执行。
- 无新增经验/知识/规则。
