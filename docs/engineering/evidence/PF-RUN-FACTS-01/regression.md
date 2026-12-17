# PF-RUN-FACTS-01 · 修复前后版本与影响面回归

- 基线（修复前）：`1a682b60a2e49841a7cb8d91f397b1dea0b154f6`（任务包 `delivery.base`，冻结写集内原样）。
- 候选（修复后）：本候选交付提交，文件级原文以 git blob 定位如下（base → candidate）。
- 说明：这是新版本重建，不声称恢复历史 `021c609`，也不声称旧审计/旧签批适用于本次候选。

## 可定位的文件版本（git blob）

| 路径 | 修复前 blob | 修复后 blob（候选工作树） |
|---|---|---|
| `src/core/agent-runs.ts` | `4535a62bb17ce10071280d934a8c28e9fa052c88` | `02992e60e4f9ce24df0c38428af28e9fde88e0ed` |
| `src/commands/run.ts` | `62bd032cea6dbf99d583ed89f177ab435bde229e` | `1e28525ae11c4bb6732cc054268500878bbba7a9` |
| `src/commands/agent-runs.ts` | `1a0f5e2305bbb36414dd55552b56e87f6401ca02` | `c2b9b0c8f8be8da5b8bf9316bf914daa76ce27f8` |
| `src/core/project-status.ts` | `3c4a850d54ef6eb9251633c0a60195d91c8db410` | `3c994c3e3931586f1c95b372ff071621d91571e1` |
| `tests/agent-runs.test.ts` | `6076f2ca5c493c5e9b19380573bbbebba1dd7e56` | `f11e0f578519e62e78385166aeacb2f58ee9ac4d` |
| `tests/project-status-core.test.ts` | `1ebd38368df26f3bed119288adb481bd9adc3fb6` | `b55daeac6016d67ee57ca6f5c980b19e8225be54` |

## 先红后绿（新增的 8 个 PF-RUN-FACTS-01 用例）

把候选的两个测试文件复制到基线 `1a682b6` 的临时导出树（仅临时目录，不改本仓库历史）运行同一命令：

```
$ git archive 1a682b6 | tar -x -C <tmp-red> && cp tests/agent-runs.test.ts tests/project-status-core.test.ts <tmp-red>/tests/
$ cd <tmp-red> && TMPDIR=/tmp node --test --test-name-pattern='PF-RUN-FACTS-01' tests/agent-runs.test.ts tests/project-status-core.test.ts
ℹ tests 8 / pass 0 / fail 8；exit 1
```

候选工作树上同一命令：

```
$ TMPDIR=/tmp node --test --test-name-pattern='PF-RUN-FACTS-01' tests/agent-runs.test.ts tests/project-status-core.test.ts
ℹ tests 8 / pass 8 / fail 0；exit 0
```

原始日志：`raw/red-before.log`、`raw/green-targeted.log`（失败原因均为基线尚无 lifecycle 字段/projectKey/partial/conflict 扩展语义）。

## 影响面回归

- 类型检查：`npm run typecheck` → exit 0，日志 `raw/typecheck.log`。
- 全量既存 + 新增回归：`TMPDIR=/tmp npm test`（经 `npm run check`）→ `tests 1222 / pass 1222 / fail 0`，exit 0，完整日志 `raw/npm-check.log`。
- 说明：本机 harness 的默认 `TMPDIR` 位于 `$HOME` 下的目录，而 `$HOME/.git` 存在，导致既有非 git 临时目录用例的前提（临时目录在任何仓库之外）不成立（基线同样失败 28 项）；因此测试命令显式设 `TMPDIR=/tmp`，未改动该环境判定代码，也不把此环境因素写成产品修复。
- 写集核对：`git diff --name-only 1a682b6` 只包含 `allowed_paths` 内文件（4 个 src、2 个 tests、本回执与 evidence 目录）；未触 `forbidden_paths`、未运行 gate/push/merge、未改任何权限或删除既有数据。

## C3 证据对象

- C1 正例：`positive.md` + `raw/positive-raw.json`（脚本 `verify-positive.mjs`，exit 0，30 项断言）。
- C2 反例：`negative.md` + `raw/negative-raw.json`（脚本 `verify-negative.mjs`，exit 0，15 项断言）。
- 清单：`manifest.json` 记录各原件相对路径、字节数、SHA-256、来源 actor、时间与目标提交（`manifest.json` 自身为自指文件，原因在清单 `omitted` 中注明）。
