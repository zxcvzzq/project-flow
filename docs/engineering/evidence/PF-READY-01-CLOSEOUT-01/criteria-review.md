# C2 · 旧 objective 与 C1–C3 原义逐条对照

## 1. 原文（来自旧任务 JSON，不是 replacement 回执）

来源：`/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/C4/input/PF-READY-01.task.json`，6496 B，SHA-256 `9ca6ff2f1039ebae07b5cdeb5e4328e85ad15cfb4449632055d168e6f480307d`（本席重算）。以下从该 JSON 字段原样引用。

**objective（`objective`）**：

> 提供 flow ready --why 的任务依赖、当前版本裁决、共享资源冲突、等待起点和缺证原因；公开纯投影合同。

**旧 C1（`criteria[0].statement`）**：

> A/B 独立、C 只依赖 A；B 在 A 待审时可派，A 当前版本被接受后 C 可派且不等 B。对等待记录给观测时刻与依据。

**旧 C2（`criteria[1].statement`）**：

> 旧版本接受、环、缺依赖、端口/数据库/临界区冲突分别解释；无时间写 null；查询不会加锁、开进程、发通知或改文件。

**旧 C3（`criteria[2].statement`）**：

> 实际 diff 属于本包冻结写集；提交回执列 C1/C2 的命令、退出码、原件与未验证，提供可定位的修复前后版本和影响面回归。

旧 `release_criteria` 是「Dot 核对每个直接前件在选定提交的 Sol 意见和版本裁决；合并所需对象到干净集成点后编译。」；旧 `dependencies` 为 `PF-EVID-01`、`PF-ENV-ISO-01`、`PF-ADJUDICATE-01`。它们没有成为旧 C1–C3 的功能断言，本轮不另增门槛。

## 2. 逐条对照（1×3 行）

| 判据 | 位置/原文 | 当前证据与本席读回/命令 | 结论 |
|---|---|---|---|
| 旧 C1 | `criteria[0].statement`：A/B 独立、C 只依赖 A；A 待审时 B 可派，A 当前版本接受后 C 可派且不等 B；等待记录给观测时刻与依据 | `tests/ready.test.ts:14-38`（A/B 独立、C→A；A pending 时 B=ready、C=waiting 且 reason 含 `pending-review`、`observedAt`、`basis`，`waitSince`=观测时刻；A accepted 后 C=ready 且 `waitSince:null`，A=`already-accepted`）；`:40-48` 旧候选 accepted 不被当前 A/C 使用（`stale-decision`，不 ready）；`:132-140` 重复/矛盾等待证据保守置 null；本席实跑 `node --test tests/ready.test.ts` exit 0（11/11）；临时夹具 CLI pending 查询：B=`ready`、C=`waiting` 并回显 `observedAt=2026-12-18T00:05:00.000Z`、`basis=fictional review recorded`，accepted 后 `--task=C` 输出 C=`ready`、exit 0（`spot-checks.md`） | **met** |
| 旧 C2 | `criteria[1].statement`：旧版本接受、环、缺依赖、端口/数据库/临界区冲突分别解释；无时间写 null；查询不加锁、不开进程、不发通知、不改文件 | `src/core/ready.ts:36-57`（旧候选→`stale-decision`、缺失→`decision-missing`、同候选冲突→`conflicting-decisions`，观察缺失/相矛盾时 `observedAt:null`）；`:59-73,99-118`（自环/环/祖先结构异常/缺节点/缺依赖候选均单独给出 reason）；`:17-19,34,125-134,137-139`（`port`/`database`/`critical-section` 按 kind+label 精确比较、资源/占用未知、无时间/有任一 null 时 `waitSince:null`）；`:79-80` 重复 task id 拒绝；`src/commands/ready.ts:35-71` 只校验并读一个显式本地文件；`tests/ready.test.ts:40-140` 覆盖各类负例、日期/OID/重复 id/非法 kind 拒绝；`:142-162` 实际 CLI 检查目录前后仅 `facts.json` 且字节不变；本席独立临时夹具前后目录/两文件 SHA-256 完全一致、缺任务 exit 2 无栈（`spot-checks.md`）；`src/core/ready.ts:75-144` 与 `src/commands/ready.ts:1-71` 无锁/子进程/通知/写文件代码 | **met** |
| 旧 C3 | `criteria[2].statement`：实际 diff 属冻结写集；回执列 C1/C2 的命令、退出码、原件与未验证，可定位修复前后版本和影响面回归 | 旧 `allowed_paths` = `src/cli.ts`, `src/core/ready.ts`, `src/commands/ready.ts`, `tests/ready.test.ts`, `docs/engineering/tasks/交付-PF-READY-01.md`, `docs/engineering/evidence/PF-READY-01/**`；本席 `git diff --name-only 10e10c… ef5384e…` 得 15 个路径=manifest 14 项 + 按 `selfReferencePolicy` 排除的 `manifest.json` 自身，全部在旧 allowed 写集，无越界；旧 receipt `docs/engineering/tasks/交付-PF-READY-01.md` 列 C1/C2 自检表、命令（`node --test tests/ready.test.ts`、`node --test tests/cli.test.ts tests/check-provenance.test.ts`、`node node_modules/typescript/bin/tsc --noEmit`、`check-return`）、`## 未验证`(:48-50) 与原件索引；`raw/targeted.log` 11 pass/0 fail、`exit=0`，`raw/typecheck.log` `exit=0`，`raw/check-return.log` `{"schemaVersion":1,"ok":true,…, "findings":[]}`/`exit=0`，`raw/regression.log` 59 pass/0 fail/`exit=0`，`raw/base.log` 红例 `Unknown command: ready`/`exit=2`、`raw/help.log` 后绿；manifest 为 14 项记录相对路径/size/SHA-256/actor/role/time，`baseCommit=10e10c…`；修复前=父提交 `10e10c…`，修复后=提交 `ef5384e…`，二者均可在仓库 git 历史定位且 `ef5384e` 是 HEAD 祖先；当前重算旧 manifest 为 13 SAME/1 DIFF（仅 `src/cli.ts` 被后来改动），不拿旧 manifest 证明当前（`baseline-and-meaning.md`） | **met** |

## 3. 旧 objective 逐项对应

| objective 要素 | 当前落点 | 判定 |
|---|---|---|
| 任务依赖 | `src/core/ready.ts:99-118` 传递遍历依赖，区分缺依赖/缺候选/未接受/环；`tests/ready.test.ts:50-77` | met（离线快照内的声明依赖） |
| 当前版本裁决 | `src/core/ready.ts:36-57,119-120` 仅同 task + 完整候选 OID 精确匹配；旧候选/异候选不释放；同候选矛盾/重复观察保守解释；`tests/ready.test.ts:40-87,119-130` | met |
| 共享资源冲突 | `src/core/ready.ts:34,87-92,123-135` 只比较声明 kind+label；空需求/未知需求/未知占用分开；`tests/ready.test.ts:89-117` | met |
| 等待起点 | `src/core/ready.ts:137-142` 仅当全部当前 reasons 均有 observedAt 时取最早；否则 null；`tests/ready.test.ts:26-38,89-106,119-140` | met（是当前原因最早观察时刻，不重建历史队列） |
| 缺证原因 | `src/core/ready.ts:17-25,94-142` reason 码 + subject + basis + observedAt；`tests/ready.test.ts:26-130` | met |
| 公开纯投影合同 | `docs/engineering/evidence/PF-READY-01/contract.md:1-11`（旧证据，与当前实现一致）；当前 `src/core/ready.ts:75-77,144` 纯函数与 authority `advisory-only`；`src/commands/ready.ts:58-71` 单次只读；`tests/ready.test.ts:132-162` | met |

## 4. 对旧 positive/negative/contract 真实覆盖的核对

- `positive.md` 说「A pending 时独立 B ready、C 等；接受后 C ready、A 不再作为新建议；文本/JSON 同投影；CLI 运行观察夹具未变」：当前测试 `:26-38` 断言状态/原因/时间，`:142-162` 用真实 `src/cli.ts ready` 子进程断言 JSON/文本与目录/字节不变。**覆盖成立**，不是只数测试名。
- `negative.md` 列举旧/冲突裁决、缺依赖/OID/当前裁决、环/自环/祖先缺失或成环、三类声明冲突、无关标签、未知 vs 空占用、非法字段、缺输入：分别对应测试 `:40-48`、`:50-59`、`:61-77`、`:79-87`、`:89-106`、`:108-117`、`:119-130`、`:142-162`。**覆盖成立**。
- `contract.md` 的三态/原因/边遍历/等待口径与当前代码一致（见上）；`ready` 不含真实资源探测/管理/派发/授权：代码只解析输入并返回投影，未引入任何写或执行。旧契约陈述比测试更广的边界（如运行环境/来源真实性）属于非目标，见 `limitations.md`。
- 未发现旧 C1–C3 范围缺口的 P1/P2 Finding；`src/cli.ts` 后来改动已被当前定向 CLI 测试与源码读回覆盖，但不能据旧 manifest 宣称旧 CLI 字节未变。

## 5. 结论

旧 objective 与 C1–C3 均判 **met**（met 仅指旧 C4 的离线可解释 ready 投影这一小范围，不等于 E1/E3/E4、真实环境或真实授权）。
