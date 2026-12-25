---
title: "C3 OP-008 独占 test:coverage 独立复跑"
doc_type: evidence
status: READY_FOR_REVIEW
owner: auditor-ci-repair-04
last_verified: 2026-12-25
verified_against: ec9d60d0ac3272de11c0246961aced25e6124bb0
---

# C3 — 覆盖率与阈值，OP-008 独占复跑

判据结论：**met**。

## 阈值与 workflow 未改

`logs/C3-config-immutability.txt`：`git diff --exit-code S D -- package.json package-lock.json .github/workflows/ci.yml` exit 0；S/D blob IDs 相同。package.json 保持 `--test-coverage-lines=88 --test-coverage-branches=68 --test-coverage-functions=94`、`--test-coverage-include='src/**'`、零生产 dependencies（仅 devDependencies `@types/node`/`typescript`）。

## 独立运行结果

- 工作树 `HEAD=ec9d60d0ac3272de11c0246961aced25e6124bb0`，tree `99c751bf3dd3ae574181ec6fd541457f4bef4cfb`；pre 采样为空且无其它全量测试启动后才发起。
- 独占 `/usr/bin/time -p npm run test:coverage`，2026-12-25 10:51:27→10:59:58 +0800，**exit 0**，`real 497.11s`，`duration_ms 474233.663708`。原始全日志 `logs/C3-coverage.log`，退出码 `logs/C3-coverage.exitcode`，元数据 `logs/C3-coverage-meta.txt`。
- 测试：**2879 tests / 2879 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo**。
- `src/**` all files：**line 91.90%（≥88） / branch 76.90%（≥68） / funcs 96.33%（≥94）**；三个 Node 覆盖率门槛均通过（exit 0）。完整表在 `logs/C3-coverage.log` 末尾与 `logs/C3-coverage-summary.txt`。
- 跑后 `git diff --name-status D --` 为空，无 D 跟踪文件被测试改动；`git status` 行均为审计允许的未跟踪证据（`logs/C3-coverage-status-after.txt`）。

## OP-008 进程采样

- pre：`logs/C3-coverage-pre.ps.txt` 0 行；post：`logs/C3-coverage-post.ps.txt` 0 行。
- mid：`logs/C3-coverage-mid.ps.txt`，16 次周期采样（每 30s，首次 10:51:57、末次 10:59:28），16 个采样头 + **192 条进程行**；根 `/usr/bin/time` PID 54993 → npm PID 54995 → `node --test` PID 55017 及其测试 worker/子 CLI。
- `logs/C3-coverage-ps-analysis.json`：仅凭采样中保留的候选边，189/192 条可回溯到根；3 条无法回溯的行全部是本次 coverage 测试内部启动的 `node .../src/cli.ts project-status --json` 子调用（临时目录前缀 `flow-c5-mcp-*`、`flow-a4d-*`、`sc-disable-a2-*`），其父测试 worker 的命令未命中候选文本过滤，因此未出现在边集。三个临时目录前缀分别由 `tests/c5-mcp-read.test.ts:170`（flow-c5-mcp-）、`tests/observatory-detail.test.ts:130`（flow-a4d-）、`tests/scorecard-entries.test.ts:613`（sc-disable-a2）在本次测试内创建；因此这 3 条是测试自己的子调用，不是外部并发测试。采样器保留了这一分类限制；C5 改用全后代采样闭环。
- 结论：pre/post 无残留；运行期间没有外部 `node --test`/`npm run check|test` 进程，所有观测到的测试/子调用均属本次 coverage。

## 对照 builder

D 中 builder 原始覆盖日志与回执一致：2879/2879 pass、0 fail，all files 91.93 / 76.96 / 96.33，exit 0。审计独立运行得到 91.90 / 76.90 / 96.33，单个百分比有轻微差异但阈值全部满足；以本审计独立日志为准。
