# Wave-12 B4 R2 作者修订稿 v2（未签、未 setup、未调用）

日期：2026-12-23。Astra 作者席只写入 `.scratch`；以下为修订后草案，供 lead 重签，不代表授权/执行。上一稿被独立复核判 `REJECT`；当前仓库 main=`8ebeb139155cf61fb75d917f119dbd68721d570b`（tree `49649063b786b95a05104c9c5b30f14795d30f53`）仍保留上一稿的旧签收，作者把它只当观察 H，不是有效授权。

## 文件与哈希（v2）

| 文件 | bytes | sha256 |
|---|---:|---|
| 预登记-PF-TOKEN-02-EVAL-01-R2.md | 16737 | `82db9f6f6d49dcf676210d88a812e6ac3975064dbfa1c09f53074899c72fba82` |
| PF-TOKEN-02-EVAL-01-R2.task.json | 42550 | `bc29e858d777f075b5a01d049dfd056449de29d760a8951de5f19a88a5acb8eb` |
| 任务书-PF-TOKEN-02-EVAL-01-R2.md | 50907 | `bbd232649babc4fe1a319b515e69f035579e66a0cbffc69b96b148dbe210fa10` |
| R2-EXECUTION-PLAN.md | 15067 | `a860558450756dba03f686a6e885dc347ddba309677c3c9a6847017719a2a0fb` |

`node src/cli.ts task validate --task=.scratch/next-phase-20261222/astra/wave-12/PF-TOKEN-02-EVAL-01-R2.task.json --json` 实跑 exit 0，errors=[] warnings=[]；task JSON 与任务书 frontmatter 的 `authoring.content_sha256` 均为：

```
dbce09b44f44ed8e6d694c73b1c310c2fb71e2c2cf40cbb7e5f059cdc50a33e6
```

canonicalAuthoringTaskBookDigest 重算相同。

## v2 必须保留的修正

- 题量不缩：同四题 T1–T4 × FULL_DISPATCH / ROLE_VIEW 两臂 = 8 arm；R1 原 task/book/MANIFEST/隐藏 grader 原字节不动，source baseline 仍 b2a25…。问题仍是描述性，不称 B4 收口、不称官方账单、不外推。
- 新池 approvalRef=`LEAD-P3-BUDGET-R2-2026-12-23`；caps **totalCap 720,000,000u / perRequestCap 125,000,000u / armSettledCapU 70,000,000u / armRequestCap 64**；最多 8×64=512 请求；旧池余 142,467,864u 不动。数字须在预登记、task C4/config.proxy、任务书、执行计划和 README 一致。
- 真实 budget-gate 语义：每次 reserve 固定预占 125m 且要求 remaining≥125m，所以累计 spent>595m 后下一次 reserve 必 `INSUFFICIENT_REMAINING → global_cap_exhausted`；实际可用支出上界约 595m。8×70m=560m，仅剩 35m 给尾请求超冲；单次 incomplete/缺 usage/非 2xx/超时固定按 perRequestCap=125m 最坏结算。仍**不保证 8 臂完成**，不补跑、不自动开 R3；不得再写“8×N<720m 所以可跑完”。
- 首调前 `ledgerPath` **必须不存在**：不得预建 0 字节，不得手动 init；`eval-matrix run` 自动 init，已有文件会 `LEDGER_EXISTS`/空文件 `LEDGER_EMPTY`。ops 仅写 activation；lead/setup 做 setup 与 lock。
- R2 frozen 的 executor/runtime 独立：executor 从 R1 复制到 R2 后，run-dsh.mjs 仅改说明与 `DSH_PACKAGE_DIR` 到 R2 专用 pinned DSH 路径；models-eval.json 是路径重定向副本（非 R1 同字节）。R2 relay 从 R2 路径在 R2-only 端口启动，`GET /healthz` 必须 200 且 ok=true；每 clone 的 node_modules 是从 R2 私有目录复制的真实 gitignored 目录，不是 symlink、不共享。
- 校准口径：`102,012,300u` 是 T4-F 第 20 次尝试的公式推算预占，不是第 32 请求所需。T1-F/T4-V/T4-F 的 86,400,900 / 89,437,500 / 102,012,300u 都是按 max_tokens=4096 公式推算，原始 record 因 maxStoredBytes=266,667B 截断而 `maxTokens=null`、`reservationU=null`；T1-V 的 80,229,000u 才是原始 reservation。4 个到 32 请求上限的臂第 33 次尝试约 59.8–65.1m u，撞的是 armRequestCap=32。

## lead 重签前必须做

1. 修改 `docs/engineering/plans/next-phase-20261222/LEAD-DECISION-2026-12-23-B4-R2-GO.md` 的 setup 责任归属：lead/setup 做 setup+lock，ops 只写 activation；并把旧决定/旧指针与新的 tracked 决定对齐。不要改作者文件代替 lead 重签。
2. 用本 v2 文件替换 docs 下旧草案并重写签收，引用新的 bytes/SHA 与 canonical digest。当前旧签收无效。
3. 审签后由 lead/setup 做 setup（新 EVAL_ROOT、8 clone、R2 executor/DSH/relay、frozen、实际 lock），ops 只写 activation；lead 再给执行起点。

详见同目录 `R2-EXECUTION-PLAN.md`。C6/C3/C5 仅另见 `../c6-c3-c5-preplan.md`，未签、未 setup、未调用。
