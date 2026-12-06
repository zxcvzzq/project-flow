# C5 范围 / 回执 / 证据链核对 — PF-RUN-TIMEOUT-01

- 执行时间：2026-12-06 22:41–22:50（Asia/Shanghai）
- 对象：builder 范围 `6869379d04f42eaf6e0e23880ff7d899dfc8a71d..157a7a314c6f19f3e4bb601384b4de28de7ece52`
- 回执：`docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md`

## 1. 实际变更路径与 builder 写集

`git -c core.quotePath=false diff --name-only 6869379 157a7a3`（11 条）：

```
docs/DESIGN.md
docs/engineering/evidence/PF-RUN-TIMEOUT-01/docs-check.txt
docs/engineering/evidence/PF-RUN-TIMEOUT-01/green-after-fix.txt
docs/engineering/evidence/PF-RUN-TIMEOUT-01/npm-run-check.txt
docs/engineering/evidence/PF-RUN-TIMEOUT-01/red-before-fix.txt
docs/engineering/evidence/PF-RUN-TIMEOUT-01/run-test-full.txt
docs/engineering/evidence/PF-RUN-TIMEOUT-01/typecheck.txt
docs/engineering/experience/GEN-PF-RUN-TIMEOUT-01.md
docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md
src/commands/run.ts
tests/run.test.ts
```

用任务包 `allowed_paths`/`forbidden_paths`（`src/core/glob.ts` 同语义的匹配器）逐项判定：

```
OK  docs/DESIGN.md                                              allowed#2 forbidden#-1
OK  docs/engineering/evidence/PF-RUN-TIMEOUT-01/docs-check.txt  allowed#3 forbidden#-1
OK  docs/engineering/evidence/PF-RUN-TIMEOUT-01/green-after-fix.txt allowed#3 forbidden#-1
OK  docs/engineering/evidence/PF-RUN-TIMEOUT-01/npm-run-check.txt   allowed#3 forbidden#-1
OK  docs/engineering/evidence/PF-RUN-TIMEOUT-01/red-before-fix.txt  allowed#3 forbidden#-1
OK  docs/engineering/evidence/PF-RUN-TIMEOUT-01/run-test-full.txt   allowed#3 forbidden#-1
OK  docs/engineering/evidence/PF-RUN-TIMEOUT-01/typecheck.txt       allowed#3 forbidden#-1
OK  docs/engineering/experience/GEN-PF-RUN-TIMEOUT-01.md            allowed#5 forbidden#-1
OK  docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md                allowed#4 forbidden#-1
OK  src/commands/run.ts                                          allowed#0 forbidden#-1
OK  tests/run.test.ts                                            allowed#1 forbidden#-1
total=11 violations=0
```

结论：11/11 在 builder allowed_paths 内，0 命中 forbidden_paths。

## 2. 回执 `verified_against`

`docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md:1-8`：

```
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-codebuddy-glm53
last_verified: 2026-12-06
verified_against: 51b9270b882d2b2e94ae111be7845c639e551217
```

`51b9270` 是本链实现提交（`fix(run): book executor timeout even when the child exits 0 after SIGTERM`），回执指向实现提交而非 setup，符合 C5。

## 3. 六个 builder 证据文件与回执声明

文件数与回执“变更文件”一致（6 个）。逐项：

| 文件 | 回执声明 | 实测内容 | 一致 |
|---|---|---|---|
| `red-before-fix.txt` | 修复前 exit 1、tests 1/pass 0/fail 1、actual `Receipt is missing or empty.` | 与声明逐字一致（node test 输出，fail 1，actual/expected 同上） | 是 |
| `green-after-fix.txt` | exit 0、1/1、541.9ms | `tests 1 / pass 1 / fail 0`，541.94025ms | 是 |
| `run-test-full.txt` | 52/52 | `tests 52 / pass 52 / fail 0` | 是 |
| `typecheck.txt` | exit 0、tsc 无输出 | 仅 npm banner + `tsc --noEmit`，无错误 | 是（无显式退出码行，但内容为成功形态；回执列出 exit 0） |
| `npm-run-check.txt` | 1185/1185、duration 202506ms | `tests 1185 / pass 1185 / fail 0`，202506.997292ms | 是 |
| `docs-check.txt` | exit 0、启动包 v4.6/工具 0.1.0 | 同文 | 是 |

提交来源核对（`git log --name-status 6869379..157a7a3`）：6 个证据文件均在 `51b9270` 新增；`typecheck.txt` 在 `9df9c04` 只删了一个 EOF 空行（`git show 9df9c04 -- typecheck.txt` 显示 `-` 空行），与回执 `## 自决记录` 的说明一致；回执与 GEN 候选在 `70a4958` 新增，回执在 `9df9c04`、`157a7a3` 有文字修正。`GEN-PF-RUN-TIMEOUT-01.md` 在 `70a4958` 新增，当前内容与 `70a4958` 版本 sha256 相同（`4c274a05…`）。

## 4. 回执自报“未验证”与残留风险评估

回执 `## 未验证` 三项，如实转录并评估：

1. **真实供应商 30 分钟超时未复现**（CodeBuddy 1,800,000ms 事故）。审计评估：分类逻辑使用宿主 `spawnSync` 的 `ETIMEDOUT` 与实测耗时，与真实供应商无关；本地 500ms 同构已证明宿主层形态。残留风险 **低–中**：真实 CLI 若忽略 SIGTERM、或在 30 分钟处不返回 `ETIMEDOUT` 而自行退出 0，分类仍依赖 `durationMs >= timeoutMs` 兜底（本机实测该条件成立），但未在真实 30 分钟运行验证。
2. **Windows 信号语义未覆盖**。审计评估：主判据 `ETIMEDOUT`/耗时是 Node 跨平台行为，SIGTERM 容差是补充项；Windows 下未实测，残留风险 **中**，但不影响本包在 macOS/Linux 的结论。
3. **`durationMs >= rendered.timeoutMs` 墙钟边界**。审计评估：`>=` 按任务包判据字面实现，含 spawn 开销；默认 30 分钟下误差占比可忽略，理论上“恰在时限内完成”的合法运行可能被记为超时。残留风险 **低**，已列 builder 与本次回执的“需要人工复核”。

未发现回执把“未验证”写成“已排除”；三项均保留为未验证。

## 5. builder 回执自检的独立复跑

在 delivery 检出（`$WORK/delivery`，detached `157a7a3`）运行：

```
node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-TIMEOUT-01.task.json \
  --receipt=docs/engineering/tasks/交付-PF-RUN-TIMEOUT-01.md --repo=. --base=6869379d04f42eaf6e0e23880ff7d899dfc8a71d --json
```

结果：**exit 0**，stdout：

```json
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}
```

stderr 仅 EXP-01 提示（`## 本次发现` 为新增六字段记录而非闭合声明），与回执声明一致。

反例保留：在**当前主工作区 HEAD `cd9af4c`** 用同一 `--base=6869379` 运行，会得到 exit 1 + 2 条 CR-12 error，点名 `docs/engineering/tasks/PF-RUN-TIMEOUT-01-AUD.task.json` 与 `任务书-PF-RUN-TIMEOUT-01-AUD.md`。原因是这两个文件是 lead 在交付基线之后新增的 audit setup，超出 builder 的比较范围；不是 builder 的未声明改动。审计不把这次失败算作 builder 缺陷，但保留原始事实。

## 6. 本包最终 check-return

见本回执 `## 验证证据` 的“本包 check-return”段（审计提交上运行，`--base=157a7a314c6f19f3e4bb601384b4de28de7ece52`）。

## 结论

C5 **满足**：范围 11/11 合规；回执指向实现提交；6 个证据与声明一致；未验证项如实且残留风险已评估；builder 回执在 delivery 检出上复跑 exit 0/errors=0。
