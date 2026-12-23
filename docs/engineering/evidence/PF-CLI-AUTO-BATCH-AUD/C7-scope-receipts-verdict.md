# C7 — 整批写集、五包回执机械核验与独立只读证明

时间：2026-12-23T17:33Z 前后（自检随后追加）。

## 整批写集与分片

命令：`cd /Applications/My_everything/dsh/project-flow && node --check /private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c7.mjs && node /private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c7.mjs > docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/logs/C7-preaudit-run.log 2>&1` → shell exit **0**；`SUMMARY {"total":41,"failed":0}`。归档 `harness/c7.mjs`、`harness/c7-results.json`。

- 绑定：`git -C WT rev-parse HEAD HEAD^{tree}` = `1528e24b68782064be8d921c2476e6e075880d4c` / `686379a9e239104593bff1b0ff2ba09c245abefd`；`git -C WT status --porcelain=v1` 0 行；main HEAD=`41516468a44798ece62f02f488a00a416d39df2d`（写回执前）。
- `git -c core.quotePath=false diff --name-status --no-renames S_BATCH D_BATCH` 共 **103** 条：A 102 + M 1（仅 `src/cli.ts`）。精确分类：8 个新源码（5 commands + 3 core）、6 个新测试、5 份 builder 回执、83 个 builder evidence 文件、1 个修改的 `src/cli.ts`。全部落入 5 个 `allowed_paths` 的并集，无外部路径。
- 无 `package.json`/`package-lock.json` 改动；`git diff --check S D` exit 0（0 字节输出）；`--numstat` 无 `-\t-` 二进制；`--raw` 新文件均 100644，已有 `src/cli.ts` 旧/新均为 100755（既有可执行位原样保留），无 symlink/gitlink/submodule。
- 四个 Wave1 提交父均=S_BATCH，各自 diff 严格在该包 allowed_paths 内且互不相交；`D_BATCH` 唯一父=S_W2，Wave2 diff 只在 wiring 的 allowed_paths；五片 diff 的并集恰等于整批 103 文件。Wave 1 四提交及 S_BATCH/S_W2 均为 D_BATCH 祖先（C1 已核，本次复核仍成立）。

## 五份回执机械校验（在 /private/tmp 的 --shared clone 内切到各自提交）

每份都在其提交快照上（Wave1 用 base=S_BATCH；WIRING 用 base=S_W2）独立运行：`task validate`、`node src/tools/receipt-helper.ts check`、`node src/cli.ts check-return` 与 D_BATCH 版 `node src/cli.ts delivery check --dir=<clone>`。四类对五份回执共 20 次调用全部 **exit 0**，JSON 均可解析且 ok=true；delivery check 的 boundary=`mechanical-preflight-only`，四步 `taskValidate/receiptPreflight/checkReturn/gitDiffCheck` 全 passed，skippedSteps=[]、warnings=[]。

| 回执 | doc_type / status | 十节 | task validate | receipt-helper | check-return | delivery check |
|---|---|---|---|---|---|---|
| DELIVERY-01 | delivery_receipt / READY_FOR_REVIEW | 全且各一次 | 0 | 0 | 0 | 0 |
| PREFLIGHT-01 | delivery_receipt / READY_FOR_REVIEW | 全且各一次 | 0 | 0 | 0 | 0 |
| MANIFEST-01 | delivery_receipt / READY_FOR_REVIEW | 全且各一次 | 0 | 0 | 0 | 0 |
| ADAPTERS-01 | delivery_receipt / READY_FOR_REVIEW | 全且各一次 | 0 | 0 | 0 | 0 |
| WIRING-01 | delivery_receipt / READY_FOR_REVIEW | 全且各一次 | 0 | 0 | 0 | 0 |

十节=一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现（各标题恰好出现一次）。

## 审计自身回执自检（写入回执后实测）

- 在 main 仓执行 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-BATCH-AUD.task.json --json` → **exit 0**，errors=[] warnings=[]。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-BATCH-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-BATCH-AUD.md --json` → **exit 0**，ok=true，findings=[]，stdoutCompared=false（未声称 --stdout 比较）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-BATCH-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-BATCH-AUD.md --base=41516468a44798ece62f02f488a00a416d39df2d --json` → **exit 0**，errors=0 warnings=1；唯一 warning 是 CR-12「declared … receipt path … but not actually changed」。原因是 check-return 的 actual changes 明确排除 receipt 自身，而任务硬要求 read-only audit 的 `## 变更文件` 要列 receipt 路径；该 warning 非错误、保持如实记录。
- D_BATCH 版交叉：`node <D_BATCH>/src/cli.ts delivery check --task=… --receipt=… --base=S_BATCH --dir=<main> --json` → **exit 0**，boundary=mechanical-preflight-only，四步皆 passed，warnings 同上 1 条。
- 首轮机械自检曾因 `## 需要决定` 未写六字段格式报 `DECISION_FIELD_MISSING`/`CR-13`（exit 1）；将其改为 `无`（与任务空决策语义一致）后全通过。全过程原始输出已追加在 `logs/C7-preaudit-run.log`，未删改失败记录。
- 最终只读证明：main HEAD 仍=`41516468a44798ece62f02f488a00a416d39df2d`；`git -C main status --porcelain=v1 -uall` 共 36 个 `??`（35 个 AUD evidence 文件 + 本 AUD 回执，全部在 allowed_paths，无其它改动）；D_BATCH HEAD/tree 仍等于绑定且 `git -C WT status --porcelain=v1` 为 0 行。
- 结论：C1–C6 均 met、无 P0/P1；维持 **ACCEPTED_WITH_LIMITATION**（仅离线 CLI 边界；不替代 gate/merge/push），P2 见主回执 Findings。