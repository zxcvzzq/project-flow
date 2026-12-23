# 预登记 · PF-TOKEN-02-EVAL-01-R2 — B4 R2 重设计（负责人重新批准 B4 先行）

状态：**Astra 草案，待 lead 审签；未签、未 setup、未调用。** 文中的 caps、路径、原字节等须在 lead 签收并 setup 冻结后才生效。

日期：2026-12-23（Asia/Shanghai）。起草：Astra；执行：ops；审阅/批准：lead。

## 0. 这版相对旧 R2 草案改了什么

负责人最新指示不是“原样加钱重跑”，而是根据实际结果重新设计评估问题、题量/caps/停止规则。旧 R2 草案（per-request 160m / arm 80m / 64 req）只作算术备选，**本版不采用**。本版：

1. **评估问题**改为：在按 R1 实测数据重算的 caps 下，哪些预注册 arm 能**未触 cap** 到 harness 自然结束？对全部臂分别报告 grader 正确性、回执、token/cache、请求数、本地估计和停止原因；不宣称某臂优越、不把“截断状态下的 grader pass”当完成率、不外推。
2. **题量经重核保持 4题×2臂=8 arm**。缩题或换题会把 R1 结果带进选样（cherry-pick）并削弱多题覆盖；预算问题应由 caps 和停止规则修正，不是砍题。R2 仍然所有 8 臂全部各跑一次。
3. **caps 全部重算**为：totalCap=720,000,000u；per-request=125,000,000u；armSettledCapU=84,000,000u；armRequestCap=64；全局最多512请求。**不设** harness 不支持的“单题两臂 cap”作为自动停止。
4. **停止规则**明分：只有超出本轮算定的 per-request、单臂已结算、单臂请求数、全局总帽，或认证/供应商额度/证据不变量失败才停；普通错误/无回执是 arm 结果；不到自然结束一律如实写 `budget_truncated`，不补跑、不加钱、不改 cap；**不承诺 8 臂一定跑完**。
5. 只有 R2 新独立预算池，不动旧池；仍是同四题/同两臂/同模型/已验收 harness/同计价公式；R1 只读、两轮分开。

## 1. R1 事实（只读输入）

- `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/results.json` SHA-256 `e122cdf340227ca86409181b4d058b73ae246e7b1b4ddb975b04b0234b6cc9af`；ledger 副本 SHA-256 `a68d12d75eb5e244aa78d10fceae9d9fea0cdc9e3c294f4e061fcd4811d1da09`；原始 214 request records 在 `/private/tmp/pf-token-02-eval-01/records/`（全部只读）。
- R1 214 次总尝试=206 次真实转发+8 次本地拒绝；206 次全部结算，累计本地保守估计 **217,976,136u**（总帽360,444,000u，余142,467,864u）；8/8 `budget_truncated`、globalStop=null；无重试、无补跑。单臂已结算最高 31,677,900u，所以单臂 40m cap 从未先触发。
- 4 臂到32请求上限：T2-F（30,621,432u）、T2-V（31,677,900）、T3-V（23,359,308）、T3-F（31,450,656）。
- T1-F/T4-V/T4-F 下一请求 body 271,619/281,741/323,657B（起算 reservation 86,400,900/89,437,500/102,012,300u）超过旧 per-request 80m 的 body 容限250,282B；T1-V 下一 body 251,046B，reservation 80,229,000u>80m。
- 4/8 在截断时点的 grader 通过（T1-F 6/6、T2-V 7/7、T3-F 4/4、T4-V 7/7），7/8 无回执，唯一 T3-F 有 1 个 CR-12 warning；只是受限描述性 pilot，不是模型能力/PF 功能失败，也不是完整多题对照。

## 2. 重新设计的评估问题、题量、caps 与停止

### 2.1 评估问题

**主问题（描述性）**：在从 R1 实测 body/ledger 重算的 caps 下，8 个预先固定的 arm 中，有多少能在未触 cap 的情况下走到 harness 自然结束？每个 arm 的冻结 grader 结果、回执有效性和本地估计成本（含截断样本）分别是什么？

- 不以“谁赢”的显著性检验作为目标；样本只有4题×2臂，任何差都只是描述。
- R1 的 4/8 grader 通过率不是 R2 基线/分母；R1 所有 arm 都被截断。R2 若仍 truncated，照实视为 censored，不把其 grader 中间结果当成功。
- R2 只有结果报告，**不自行把 B4 认作收口**；B4 完整收口与否由独立审阅和 lead 决定。

### 2.2 题量：4题×2臂全部保留

题量重核后**不缩**：T1 CSV 单行解析器、T2 JSONL 汇总 core+CLI、T3 统一 diff 统计、T4 flow task ids；FULL_DISPATCH 与 ROLE_VIEW 两臂。理由：缩题/换题会按 R1 已知结果选样并失去多题覆盖。四题 task/book 与 MANIFEST、隐藏 grader 必须是 R1 的同一原字节（grader SHA-256 `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`）；R1 source baseline 保持 `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`。

### 2.3 Caps（由 R1 实测，除以 720m 上限）

沿用 R1 同一计价公式（本地保守上界，不是官方账单）：reservationU=bodyBytes*300+maxTokens*1200（max_tokens=4096，常数4,915,200）；完整 usage 的 charge=input_tokens*300+cache_read_input_tokens*6+cache_creation_input_tokens*300+output_tokens*1200；缺 usage/非2xx/超时/不完整按最坏 reservation。

| cap | 本 R2 值 | 由 R1 实际值重算的裕度 |
|---|---:|---|
| totalCap | **720,000,000u** | 负责人新批准的 R2 上限；新独立 ledger；旧池剩142,467,864u 不使用。 |
| per-request | **125,000,000u** | 可容 body ≤400,282B；R1 最大 attempted 323,657B 留76,625B（23.7%）；其 reservation 102,012,300u 留22,987,700u（22.5%）。旧80m 的250,282B 容限正是 T1-F/T4-V/T4-F 的触发。 |
| armSettledCapU | **84,000,000u** | 按已结算，不含当前未结预占。R1 最高单臂31,677,900u，是2.65倍；R1 全局均值1,058,136.58u/请求×64≈67,720,741u，距84m留16,279,259u（19.4%）。但 R1 最高单臂均值1,419,205u/请求×64≈90.8m>84m，**不保证完成**。 |
| armRequestCap | **64** | R1 4 臂在32被截断；64 是2倍。64×8=512 全局请求上限。 |

**可算性（最坏假设）**：8×84m=672m<720m，留48m（6.7%）。若前7臂都已结算各84m=588m，仍有132m≥125m per-request reserve，可给第8臂发一次预占（R1 ledger每条reserve=perRequestCap 80m；当前未结预占不计入armSettled，只计全局）。若前臂最后settle轻微超过84m或实际预占更高，全局总帽/证据规则仍兜底；这不是保证。

**停止规则**：单臂达到/越过84m、已用64次请求、或下一请求 reservation>125m（body>400,282B）→该臂不再发新请求，记 budget_truncated（越限请求不 reserve/不转发），继续按固定顺序下一臂；若全局剩余不够下一次合法预占，或认证/供应商额度错误、run-evidence 证据不变量失败→全局 stopping。模型答案对错、无回执、普通超时是 arm 结果，不全局停。**不重试、不补跑、不充值、不改caps、不自动追加；R2 仍触帽就如实报告，不自动开 R3。**

## 3. 固定设计与轮次独立性（与 R1 相同部分）

- 新 EVAL_ROOT=`/private/tmp/pf-token-02-eval-01-r2`；8 个新独立 clean clone，各来自同一个 EVAL_SOURCE_BASE（b2a25…）；每个 arm 独立 HOME/DSH_HOME/session/输出；不使用 worktree/common-dir；不自动 clone。
- 固定顺序 T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F；8臂在 R2 全部重跑各一次：不得只补 R1 失败臂、不得把 R1 通过臂当 R2 数据、不得合并 n=16。每臂一次有效 invocation，不重答、不重试、不换模型。
- 同模型 deepseek-v4-flash（models-eval.json 同字节，无 fallback）、同工具/权限/超时/ executor、同 task/book。FULL_DISPATCH 是 `node src/cli.ts dispatch --task=...` 的完整原 stdout；ROLE_VIEW 是同 task/book + 本次 new clone 的 frozen runtime 经 exec-contract compile 再 role-view compile --role=builder 的原始 UTF-8 view（含 roleGuidance），不手改。
- R2 重新预生成 8 份 prompts/runtimes（新 EVAL_ROOT、新路径、新 approvalRef、新 dispatchId）；R1 prompt/runtime 不能直接复用；所有新字节/SHA 在首次调用前冻结。
- 沿用已验收 PF-TOKEN-02-EVAL-HARNESS-01、四题/grader/模型/计价公式；**不改 harness 代码、题包、grader 或体系**。任何实际不可用/版本变化停报 lead，不换模型。
- R1 `/private/tmp/pf-token-02-eval-01` 与所有 R1 prereg/lock/frozen/evidence/ledger 全部只读，绝对不在 R2 写入/重放。

## 4. 首调前 setup 与冻结（lead/setup 做，不在此执行）

前置 0：lead 需先把负责人最新的 B4→C6→C3→C5 排序与“先启用 720m 做 B4”的批准写成可引用的 tracked 记录/注记；当前 main=8fdfbba 的 `LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md` 仍写 R2 待用/未启用，不得与之冲突。然后 lead 审签本预登记与 R2 task/book。

首次真实上游请求前 setup 必须完成并留哈希：

1. 新只读目录 `docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/`：预登记原字节、`PF-TOKEN-02-EVAL-01-R2.lock.json`、`frozen/`；旧 R1 目录不覆盖。
2. `frozen/` 结构沿用 R1 已验收 harness 布局：`config.json`（新 root/caps/ref/路径）、`prepared-manifest.json`、`models-eval.json`、`models-eval.json`同字节、`prompts/{T1-F,...,T4-F}.txt`、`runtimes/{T1-F,...}.json`、`contracts/*`、`views/*`、`executor/*`、新 `config.json` 指向的已验收 harness；各文件 bytes+SHA-256 入 lock。
3. 新 `/private/tmp/pf-token-02-eval-01-r2/` 下 8 个独立 clean clones，checkout b2a25…；记录 realpath/HEAD/common-dir/clean；新 ledger、records、captures、run-evidence、isolation、results 路径。
4. `lock.json` 至少记录：state（setup 冻结完成）、`approvalRef=LEAD-P3-BUDGET-R2-2026-12-23`、`EVAL_ROOT`、`EVAL_SOURCE_BASE`、`setupBaseCommit`、task/book/grader/manifests/预登记 hash、8 clones 绝对路径+realpath+HEAD、8 prompt/runtime/contract/view bytes/hash+绝对 workdir+dispatchId、模型/工具/权限/超时、**totalCap=720,000,000；perRequestCap=125,000,000；armSettledCapU=84,000,000；armRequestCap=64**、runOrder、ledger/records/results/evidence 路径、cost formula、R1只读声明、“不保证8臂完成”的停止规则；不含答案。
5. ops 只在 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/activation.json` 写 activation：引用 lock 实际 SHA-256，记录首请求前新 ledger 不存在/admitted=0；新 ledger 由已验收 harness 以 R2 approvalRef init，不复制旧 ledger。
6. 首调用前检查所有哈希/8 clone clean/8 prompt bytes；任一不同即停，不能“试一次”。只有 lead 明确“执行起点”后才可调用，本次作者不调用。

## 5. 证据路径与报告

- ops 写：`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**`、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`；其余只读。
- 每臂：新 run-evidence label（如 `pf-token-02-eval-01-r2-T1-F`）在 clone 启动前 begin、结束后 seal 一次；保存 raw request/stdout/stderr/final/session-trace/budget-before/after 与 manifest；缺角色显式 missing；不造 usage/completion。8 个 pack 独立从盘 `node src/tools/run-evidence.ts verify --pack=<...> --json` 要 exit0 + verified；analysis/metrics 是派生件引用 manifestSha256。
- 必报（全8臂逐题×臂）：status、grader 正确性（冻结断言）、receipt三查、prompt bytes/SHA、input/output/cache_read/cache_write、upstream requests/local rejects、repeatReads(unknown if no trace)、本地估计u、机器 duration、人工time(unknown if none)、缺失/停止原因。R1/R2 分节，不混样本。
- R2 ledger 的 totalCap/actual spent/remaining/active 与 events；本地估计不是官方账单/served-model；不外推显著、普遍省钱或提速。

## 6. 只读依据与 rev 级哈希

- R1 results/ledger（见 §1）；R1预登记 docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md、review 审查-PF-TOKEN-02-EVAL-01-2026-12-23.md；R1 harness review；四题 task/book/MANIFEST、grader；models-eval.json。
- 预算批准 `docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-R2-2026-12-23.md` 及 lead 最新 B4→C6→C3→C5 消息；后者须在 lead 签前写入 tracked 记录。
- R1所有原件与 /private/tmp/pf-token-02-eval-01 只读。

## 7. 生效条件与前置（lead/setup 尚未做）

本稿不授权调用、不替代 lead 签收或 setup。lead 审签→tracked冻结→8 clone/prompt/runtime/lock→activation→lead 明示执行起点→ops 才可运行。任何 cap/题量/输入改变都需要在首调前重签新预登记，首调后只可 appended deviations；若本质变则作废/停报。不得用旧 R1 预算或旧池余额。
