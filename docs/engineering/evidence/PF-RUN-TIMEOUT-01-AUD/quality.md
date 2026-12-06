# C4 全量质量门（审计员本人执行）— PF-RUN-TIMEOUT-01

- 执行时间：2026-12-06 22:20–22:47（Asia/Shanghai）
- 对象：`157a7a314c6f19f3e4bb601384b4de28de7ece52`；主工作区 HEAD `cd9af4c9c3e83d111695934c0274d453103ebbc2`（含 audit setup，产品源码与交付基线相同）
- 原则：builder 的 6 个证据文件只作比对，以下输出均为本人本次运行；主工作区运行前后 `git status --porcelain -uall` 均为 0 行
- 运行位置：主工作区（交付源码未改动，node_modules 为仓库自带只读依赖）；未在隔离副本重复跑全量门

## 0. 运行前后工作区状态

```
$ git status --porcelain=v1 --untracked-files=all | wc -l
0
```

（C4 开始前与全部质量门结束后各一次，均为 0；C2 的 worktree 已在仓外并删除，不影响主工作区。）

## 1. `npm run typecheck`

- 命令：`npm run typecheck`
- 退出码：**0**
- 关键输出（完整）：

```
> project-flow@0.1.0 typecheck
> tsc --noEmit
```

## 2. `node --test tests/run.test.ts`（全文件）

- 命令：`node --test tests/run.test.ts`
- 退出码：**0**
- 关键输出：

```
✔ PF-RUN-TIMEOUT-01: a timed-out executor that exits 0 is booked as a timeout, not a missing receipt (533.173834ms)
ℹ tests 52
ℹ pass 52
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 15094.818125
```

- 首败：无（0 失败）。

## 3. `node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts`（目标用例）

- 命令：`node --test --test-name-pattern=PF-RUN-TIMEOUT-01 tests/run.test.ts`
- 退出码：**0**
- 关键输出：

```
✔ PF-RUN-TIMEOUT-01: a timed-out executor that exits 0 is booked as a timeout, not a missing receipt (541.964208ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
ℹ duration_ms 682.392625
```

## 4. `npm run check`（typecheck + 全量测试）

- 命令：`npm run check`
- 退出码：**0**
- 实际分母：**1185 个测试，1185 通过，0 失败，0 跳过**
- 关键输出：

```
ℹ tests 1185
ℹ pass 1185
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 216130.47625
```

- 与回执口径比对：builder 回执与 `evidence/PF-RUN-TIMEOUT-01/npm-run-check.txt` 为 1185/1185、duration 202506ms；本人本次同为 1185/1185，分母一致，仅墙钟时长不同（216130ms，环境负载差异，不影响判据）。首败：无。
- 完整输出共 1210 行，已完整保存在本次运行的仓外日志；本文只截关键计数行（未截断部分不影响结论）。

## 5. `npm run docs:check`

- 命令：`npm run docs:check`
- 退出码：**0**
- 关键输出（完整）：

```
> project-flow@0.1.0 docs:check
> node scripts/check-docs.mjs

文档校验通过（启动包 v4.6，工具 0.1.0）。
```

## 6. `git diff --check 6869379..157a7a3`

- 命令：`git diff --check 6869379d04f42eaf6e0e23880ff7d899dfc8a71d 157a7a314c6f19f3e4bb601384b4de28de7ece52`
- 退出码：**0**
- 输出：空（无 whitespace/conflict 问题）。

## 7. 与 builder 证据的比对（不作为独立证据）

| 项 | builder 证据 | 本人本次 |
|---|---|---|
| typecheck | exit 0，无输出（`typecheck.txt`） | exit 0，同为 tsc 无错误 |
| 目标用例 | 1/1 通过，541.9ms（`green-after-fix.txt`） | 1/1 通过，541.96ms |
| run 全文件 | 52/52（`run-test-full.txt`） | 52/52 |
| npm run check | 1185/1185，202506ms（`npm-run-check.txt`） | 1185/1185，216130ms |
| docs:check | 通过（`docs-check.txt`） | 通过 |
| diff --check | exit 0（回执声明） | exit 0 |

## 8. 限制

- 质量门在 macOS + Node v24.14.1 上执行；Windows 与真实供应商 30 分钟超时不在此覆盖（见回执“未验证”）。
- 未运行 `flow gate`/`auto run`/`flow push`（任务包红线）。

## 结论

C4 **满足**：五条质量门均由本人执行并全部 exit 0；`npm run check` 实际分母 1185/1185，与回执口径一致；主工作区前后 clean。
