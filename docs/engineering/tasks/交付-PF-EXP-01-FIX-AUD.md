---
title: 交付记录 · PF-EXP-01-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: independent-auditor
last_verified: 2026-12-06
verified_against: 33694ea
---

# 交付记录：PF-EXP-01-FIX-AUD

## Review conclusion

ACCEPTED — C1–C5 均在实现提交 D=`33694ea` 独立复测成立，施工回执与证据可复算，未发现影响接受的缺陷。

## 一句话结果

独立审计 F-01/F-02/F-03 的修复：空候选只在连续字面串 `三源均无命中` 且无 rejected/added 时渲染 `检索无命中`；同句 `采纳 L-001的做法` 闭合；CR-11/EXP-01 只读精确 `## 本次发现`。回归五项 exit 0，B/D 成对反例、隔离三源与真实 R 回执 check-return 均符合判据。

## 变更文件

- `docs/engineering/tasks/交付-PF-EXP-01-FIX-AUD.md`
- `docs/engineering/evidence/PF-EXP-01-FIX-AUD/**`（lead 归档时按回执「需要人工复核」补声明；审计结论与证据未改）

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | MET | 自建 12 组包，`brief`/`dispatch` 各两次；空候选只认连续 `三源均无命中`，歧义/不可读/拆开标记/缺空白 note/标记与 rejected·added 共存均有反例；原文、明细、顺序、实际角色命令保留；两入口 Experience 段逐字节一致；省略 experience 的 B/D 完整输出逐字节一致。见 `docs/engineering/evidence/PF-EXP-01-FIX-AUD/C1.md`。 |
| C2 | MET | 真实 `check-return` 19 个单变量：`采纳 L-001的做法` 闭合；`NULL-001`/`XL-001`/裸 `L-`/跨行不闭合；仅 `## Findings`、仅后缀标题、Findings 前后交换均不能代答；缺/空节 CR-11 exit 1，非空未闭合 exit 0 + EXP-01，闭合 exit 0 无 EXP-01；B/D 的 `lesson add` 别名输出与账本条目逐字节相同。见 `docs/engineering/evidence/PF-EXP-01-FIX-AUD/C2.md`。 |
| C3 | MET | D 隔离副本：typecheck 0、八文件定向 207/207 exit 0、全量 1177/1177 exit 0、docs:check 0、npm run check 0；历史精确标题回执 B/D findings 与退出码相同；隔离 operator/project/kit 在 suggest/brief/dispatch/check-return 前后清单与 SHA-256 完全一致。见 `docs/engineering/evidence/PF-EXP-01-FIX-AUD/C3.md`。 |
| C4 | MET | DESIGN §8.2.1 表格与文字逐项映射到 C1/C2 实测一致；B..D 12 路径、D..R 2 路径、B..R 12 路径全部在 B 白名单、禁区命中 0；R 回执声明与真实路径一致且含 DOC-01 的 `docs/DESIGN.md`；干净 R 上 `check-return --base=B` exit 0、errors=0，唯一 warning 为已知的回执自身 CR-12。见 `docs/engineering/evidence/PF-EXP-01-FIX-AUD/C4.md`。 |
| C5 | MET | 只读入口调用路径与写入面已核对；同一畸形输入（`experience: []`）在 brief/dispatch/check-return 均 exit 2、命名 `experience`、无堆栈、stdout 空、三源 SHA-256 不变；未自动捕获或晋升；真实仓库保持只读，审计回执版本/章节/单行声明/证据路径可追溯。见 `docs/engineering/evidence/PF-EXP-01-FIX-AUD/C5.md`。 |

## Criterion coverage

C1、C2、C3、C4、C5 全部覆盖并判定 MET，证据文件为 `docs/engineering/evidence/PF-EXP-01-FIX-AUD/C1.md` 至 `C5.md`；逐条结论见上表。

## Findings

无。

## 验证证据

### 先红后绿（同一检查，基线红、交付绿）

同一断言脚本对 B 与 D 用同一输入运行：先在 B 上 exit 1（先红），再在 D 上 exit 0（后绿）：

```text
$ node probe/redgreen.mjs /tmp/pf-exp01-aud/wtB
FAIL C1 ambiguous note renders 未注入候选 and not 检索无命中 :: state="检索无命中"
FAIL C2 Findings-alias receipt exits 1 with CR-11 :: exit=0 rules=
RESULT RED failures=2
EXIT: 1

$ node probe/redgreen.mjs /tmp/pf-exp01-aud/wtD
PASS C1 ambiguous note renders 未注入候选 and not 检索无命中 :: state="未注入候选"
PASS C2 Findings-alias receipt exits 1 with CR-11 :: exit=1 rules=CR-11
RESULT GREEN failures=0
EXIT: 0
```

另一组同检查的先红后绿（干净 R 上 `check-return --base=7dedbe4`）：

```text
首次（R worktree 有审计夹具的未跟踪 node_modules 符号链接）：
  CR-12 error: actual change not declared in ## 变更文件: `node_modules`
  EXIT: 1
删除该审计夹具链接后同一命令：
  {"ok":true,"summary":{"errors":0,"warnings":1},"findings":[CR-12 warning: 回执自身]}
  EXIT: 0
```

### 关键命令与退出码

```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EXP-01-FIX.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EXP-01-FIX.md --base=7dedbe4 --json
EXIT: 0  errors=0  warnings=1（回执自身 CR-12，line 29）

$ npm run typecheck            EXIT: 0
$ node --test <八文件>          tests 207 / pass 207 / fail 0   EXIT: 0
$ npm test                     tests 1177 / pass 1177 / fail 0 EXIT: 0
$ npm run docs:check           文档校验通过（启动包 v4.6）     EXIT: 0
$ npm run check                tests 1177 / pass 1177 / fail 0 EXIT: 0
```

- C2 矩阵：D 上 19/19 符合冻结预期（`allMatch=true`），B 上 6 例不符合（F-02/F-03 反例保留）。
- C1：12 组 `brief/dispatch` 均 exit 0，`briefRepeatEqual=dispatchRepeatEqual=crossEntryEqual=true`；省略 experience 的 B/D `brief`/`dispatch` 完整 stdout SHA-256 分别相同。
- C3：隔离三源四入口均 exit 0，前后 `sha256`/`list` diff 均为空。
- 原始输出在仓库外 `/tmp/pf-exp01-aud/out/`；证据文件按判据摘录了可复算命令与关键输出。

### 交件自检

```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EXP-01-FIX-AUD.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EXP-01-FIX-AUD.md --base=91953c2 --json
（审计证据文件暂置于仓库外执行，避免把审计夹具自身计为交付变更）
EXIT: 0
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":1},
 "findings":[{"rule":"CR-12","severity":"warning",
   "message":"declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EXP-01-FIX-AUD.md`"}]}
```

唯一 warning 是回执自身被 `--base` 差异采集排除的已知 CR-12；`errors=0`。

## 审计对象与提交关系

> 本回执是只读审计交件，未写 `## 交付事实` 的机器可读密封块：审计席不 commit，FACT-02 会因回执未提交而拒绝密封。按上一轮审计惯例，交付事实由 lead 归档时补密封并复跑。

- Setup B=`7dedbe4`；实现 D=`33694ea`；施工回执绑定 R=`922b375`；审计准备 A=`91953c29533ad1263d9692cea3af48cd3a4bc5fa`（HEAD）。
- 被审计交付：D..R 仅把 `docs/engineering/evidence/PF-EXP-01-FIX/verification.md` 与 `docs/engineering/tasks/交付-PF-EXP-01-FIX.md` 的 `verified_against` 从 `7dedbe4` 改为 `33694ea`；源码/测试/设计无 D..R 变化。
- 审计开始时工作树干净；审计写入仅限任务包 `allowed_paths` 的审计证据目录与本回执。未改实现、测试、任务包、施工回执/证据、DESIGN、`.flow.json`/`gate.json`、KIE。
- 回执 `verified_against=33694ea`（被审计的实现提交）；`last_verified=2026-12-06`。

## 未验证

- 未在 Windows/Linux 实机运行；本机 macOS 27.2.1 arm64 + Node v24.14.1，路径分隔符/终端差异未覆盖。
- 未执行正式 `gate`、commit、push 或发布（审计边界禁止）；审计证据的归档与白名单声明由 lead 完成。
- 本回执只声明自身一行；`docs/engineering/evidence/PF-EXP-01-FIX-AUD/C1.md`…`C5.md` 已实际写入并在判据表引用，但按只读审计口径不在 `## 变更文件` 声明，归档时由 lead 补声明。

## 自决记录

- 决策：以 D=`33694ea` 为被审计实现、R=`922b375` 为含最终施工回执的取件点。原因：任务包 head=R，但复测对象是 D，R 仅绑定 `verified_against`。影响：回执 `verified_against=33694ea`。
- 决策：所有夹具、worktree、三源与原始输出放在 `/tmp/pf-exp01-aud/`，真实仓库不落原始输出。原因：任务包红线要求真实仓库全程只读。影响：证据文件只摘录关键输出与复算命令。
- 决策：干净 R 首次 CR-12 失败后，删除审计席自己放入的未跟踪 `node_modules` 符号链接再重跑，而不是修改交付或 `--base`。原因：该链接是审计夹具，不是交付内容；保留首次失败记录。影响：第二次 exit 0、errors=0。
- 决策：不修改施工回执/证据，不把 B 的 F-01/F-02/F-03 反例改写成“通过”。原因：保留首次失败与反例是审计红线。影响：C1/C2 证据同时列 B 与 D。

## 需要人工复核

- lead 归档审计证据时，按白名单在回执 `## 变更文件` 增补 `docs/engineering/evidence/PF-EXP-01-FIX-AUD/**` 声明，并为归档提交补 `--base`；预期会新增一条“回执自身未在 diff 中”的 CR-12 warning，不影响本次 ACCEPTED 结论。
- 审计席遇到“隔离副本中未跟踪的 `node_modules` 符号链接被 CR-12 记为实际变更”的坑，是否收进经验库由 lead 决定；本回执未擅自新增经验。

## 经验系统交付检查

- 采纳：L-001（同一输入跨入口逐入口对照）——C1 对同一包比较 brief/dispatch 字节，C2 对同一回执同时核对 CR-11 与 EXP-01。
- 采纳：L-002（成对正反例核对非阻断告警与 lesson add 格式）——C2 用闭合/未闭合、B/D 成对验证 EXP-01 与 `lesson add`。
- 未采纳：无。
- 新增：无新增。

## 本次发现

无新增。

## 需要决定

无
