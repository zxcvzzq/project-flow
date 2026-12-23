# C6 — 范围、检查、独立性、回执与三选一

结论：**ACCEPTED_WITH_LIMITATION**（建议 lead；非本席 gate）。仅就原 C5 技术链为一次历史隔离真实刷新留档；不是 B4/C6/C3/E4、不是正式生产/官方账单/served-model 或阶段总收口。

## 1. 审阅范围与只读行为

- 审阅开始/结束时仓库 HEAD 均 `861d24f209aec1aa026049bad1924e63ddd86f3f`。最终状态仅本 AUD 允许路径下的未跟踪证据目录和回执；无 tracked diff，无 commit/push/gate/merge，无源码/任务包/计划/别的 AUD 编辑。回执自身与证据文件由本席写入；审阅者=`lead`，本席是 executor auditor，不兼 lead/implementation。
- 旧 `/private/tmp/pf-c5-live.fuYXhG` 全为 `fs.readFileSync/statSync/readdirSync` 等只读访问；脚本从来未对旧根使用 write/append/unlink/rename/chmod，亦从未写 synthetic-root、session、预算或图。95项重核仍全匹配，原根/归档 manifest 同 SHA；证据 root manifest、session、账本、截图等 hash 见 `raw/recompute-output.json.keyFileHashes`，关键值：manifest `1756db21…42555`；before/after/reopen jsonl 见 C3/C4；budget-after ledger `fbbbdeaf…85c9`、summary `eb183128…9af6`；final spec `e066b752…8ac29`；before/final/reopen PNG 见 C4；raw refresh-result `45b3487b…64e6`；work/refresh-live.mjs `adb717fd…c8d0`。
- **偏离披露**：第一次重跑 manifest 时 shell 曾把 stdout 捕获到 `/tmp/pf-c5-aud-manifest-rerun.json`，随即复制进本 AUD 的 `raw/manifest-verification.json` 并 `rm` 自己的临时文件；没有写到旧根或仓库其他文件，无残留。该临时路径不在派单允许写集内，是已纠正的过程偏离；不影响旧证据完整性，完整披露供 lead 判断。其余审阅产物全部在 `docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/**` 或固定回执。
- 无模型/网络/宿主调用。未读 `dsh-home`（脚本跳过，不列其文件）；未打印凭据/环境变量/系统提示。读取的 proxy源码仅 Formula/price/ledger 逻辑，属于补充未封存源；没有读取或输出认证值。

## 2. 实际命令、退出码与证据

| 命令/动作 | 退出或结果 | 产物 |
|---|---|---|
| `node raw/verify-manifest.mjs /private/tmp/pf-c5-live.fuYXhG docs/engineering/evidence/PF-C5-LIVE-20261221` | exit0；95/95 bytes/SHA、archive95/95、sums sets一致 | `raw/manifest-verification.json` |
| `node raw/recompute.mjs > raw/recompute-output.json` | 初次因本席脚本BigInt序列化报错，修为 `.toString()` 后 exit0 | `raw/recompute.mjs`、`raw/recompute-output.json`；该调试失败只在审计自产脚本，不涉被审材料 |
| raw JSONL/status payload/ledger/PNG/DOM/源码只读独立核对 | 全完成；核算与图像已记 C3/C4/C5 | 同上 + 原图只读检视 |
| `git grep`/`find` prior搜索、`git diff/ls-tree`基线比较 | 完成；无先前原C5任务找到、相关实现 blob相同 | `raw/prior-registration-search.txt`、`raw/git-c5-diff.txt`、`raw/setup-commit.txt` |
| `node src/cli.ts check-return --task=… --receipt=… --base=861d24f --json`（回执尚不存在） | exit **2** input receipt not found；额外输入前置基线，不充当红绿证据 | `raw/check-return-red.txt`、`.exit` |
| 同上，用故意缺少判据/变更/未验证/经验等章节的检查草稿（仅在固定回执路径暂写，随后覆盖为正式回执） | 先红 exit **1**，ok=false，summary errors=22；缺C1–C6等规则命中 | `raw/check-return-red-incomplete.txt`、`.exit` |
| 同上，正式完整回执写毕 | 后绿 exit **0**；完整 pass JSON 留存于 receipt 的验证证据与 `raw/check-return-green.txt/.exit` | `raw/check-return-green.txt`、`.exit`；最终退出码0 |

红绿是真执行：先红记录为 incomplete draft 的真实 exit1，不是缺 receipt 的 exit2；后绿是同一命令/同一固定base对修正回执的 exit0。被审原根只读，不通过修旧文件/改任务/改标准凑过。check-return只是形式/范围检查，正确性结论由上述独立重算得出。

## 3. 独立性与不可独立证明之处

本席只读事后材料，不是 2026-12-21 运行的执行者/在场审阅者；只能证明当前95封存文件之间的字节/字段/算术/截图读回一致性，以及旧/新实现限定 paths 的 git blob 相同。无法独立证明当时进程身份、操作者确实为谁、网络到哪个服务、provider 内部 served model、官方费用、是否有人原始写过整套本地记录、私有环境是否有隐藏异常；没有外部签名/可信第三方时间戳。旧 receipt/manifest/evaluation 的作者性和自报不作为本席结论依据；仅原始证据+独立算法作为基础。无利益冲突发现；E2E未由本席重跑，重跑限制因禁止且不必要。

## 4. 固定回执要求与最终建议

回执 `docs/engineering/tasks/交付-PF-REFRESH-PANEL-01-CLOSEOUT-AUD.md` 用 `doc_type: delivery_receipt`、六字段、输出 schema 14节，Review conclusion首行严格 `ACCEPTED_WITH_LIMITATION —— <理由>`，逐条 C1–C6、Findings（F1/P2）、未验证、独立性等。对 lead 的建议：只接受为**一次隔离历史 C5 真实刷新技术链的受限追溯 closeout**，明确不能追溯预登记/formal/gate/B4/C6/C3/E4/官方账单/served-model；若仅需技术记录，现有实质证据充分，无需为此重跑；若组织要求外部可验证/预登记轨迹，另按正式授权办理且本记录不构成调用授权。本席不签 gate，不更改任何状态谓词。
