---
title: "PF-C6B4-TOOL-FORMAL-01-R2 · DSFlash 隔离工具试点有限归档 · R1 硬停后的验证证据修订"
doc_type: task
status: PREPARED
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 3
last_verified: 2026-12-22
verified_against: 8f407ca126759aa7aa967fe6e1c89d163f10081e
authoring:
  seat: Astra
  output_ref: pf-c6b4-formal-hfv6sf-rework-r2/PF-C6B4-TOOL-FORMAL-01-R2/v3
  content_sha256: 6a72e035eb6977cfb363649e5b8e86d67eb5228a37f3d0301c74bd1152fe819b
---

# PF-C6B4-TOOL-FORMAL-01-R2 · DSFlash 隔离工具试点有限归档 · R1 硬停后的验证证据修订

**PREPARED · Astra 作者稿，未签发、未派工。** 只在获签 S3 全新隔离副本新增 R2 自有 checks.txt 和交付回执。以真实完整内联复算及原始读数纠正旧 D 证据失真，保留 READOUT 原字节和已认可的 C1/C2 数值事实，披露失效引用及 R1 零交付。以下是获签后的要求和历史核对基准，不是 R2 实测结果。

独立合同审阅通过、lead 采纳核原件并另签后，才由 lead 冻结 S3；核签发 OID、隔离和预算闸后，才可由 lead 按 role=builder 自动路由，不指定 profile。R1/R2 修订工作总硬帽 1000000000u（¥10），含 R1 已耗 82379600u；R2 新尝试独立预算闸 917620400u（¥9.176204）。仅一次全新隔离副本、全新 native DSFlash builder 会话，最多 32 个上游请求、约 360 秒硬限。失败、越界、退出非零、超时、触限或预计超限即停，保留原样；无追加、无重试、无 fallback、不换模型、不再派。候选仍须独立终审 ACCEPTED、lead 采纳、正式 gate/review；flow push 须另行授权。

## 起点和写入权限

- main `8f407ca126759aa7aa967fe6e1c89d163f10081e` / tree `1f02d33385ea5eec46583cdc6bfbd78dc31d6614`。repo.head/tree 仅绑定起草来源 main。S3 尚待 lead 冻结，唯一父为 S2 43c43a70141ad78592c466448338d82ccdfc34cd。执行时在另签全新隔离副本根，HEAD 必须为签发的 S3；verified_against 用实测 S3 完整 OID，不用 main、S2 或 D。后续如冻结候选，其唯一父为 S3。主仓、准备仓、父根、旧根和原件均不得动。
- S2 原封保留表中前九件；S3 仅在此基础上冻结后五件及本包书 `docs/engineering/tasks/PF-C6B4-TOOL-FORMAL-01-R2.task.json`、`docs/engineering/tasks/任务书-PF-C6B4-TOOL-FORMAL-01-R2.md`。表内旧包书只作历史输入，不是执行指令。不得切分支或跟随外部链接。
- 相对 S3 只允许在签发副本的真实目录下直接新增两个普通文件，不覆盖、不建链接；除创建它们必然涉及的父目录元数据外，禁止任何其他主动写入：
  1. `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/checks.txt`
  2. `docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R2.md`

- 原任务与 R1 目录、所有 inputs、READOUT、各轮包书均只读，禁补建旧 D checks 或 R1 两件，禁止链接、复制件或占位文件冒充。
- 只用直接写入/编辑工具在获签副本新增白名单两件普通文件（除必然的父目录元数据外无其他写），禁止 /tmp、仓外和一切非 allowed 路径的主动写入，含脚本、输出、缓存、临时文件、空文件、manifest、备份、根点文件和账本。禁止 shell 重定向落盘、tee、heredoc 落盘、node /tmp/... 与文件脚本替代内联断言。不得先写后删。
- 仅在获签副本读 S3 内提供的材料及本次两件，不读父根、仓外链接或旧运行根。只用书列命令和必要只读查阅。PF check-return 自带隔离 FLOW_HOME 账本及 wrapper 自存取证仅限编排预设，builder 不主动读写或借用。不安装、不联网、不接触凭据、不调模型或付费、不派工或用子代理、不暂存、提交、gate、merge、push、发布或自审签发。
- 禁止把实跑脚本冒充内联命令、删改函数体、调用或读数、重排或截断证据、预写结果、删声明迁就检查。隔离、授权、起点、摘要、写集、证据或预算不符即停，原样保留已发生事实并报 lead。
- 写文件只能用不会生成旁路文件的直接 write/edit 操作。连空 stderr、临时中转、自动备份和编译缓存也禁止。不得用 `>`、`>>`、`2>` 等向任何文件重定向，包括两条白名单。禁用 shell 脚本、管道转存、拼接摘要及以输出路径作脚本。PF 的唯一 CLI 例外是下列 check-return，wrapper 的 meta/session 与隔离日志由外层留存。由编排预设 Git 不刷新索引、无额外缓存。若无法满足即停。
- 不补救、覆盖、删除或重试旧 D，不改历史账本、报告、旧试点或永久 HELD 校准。不读旧源根重算 meta/trace，不重跑试点，不新增采样、实现或完整 C6/B4 验收，不宣称供应商账单、实扣、served-model、普遍质量或性能结论。

## C1 · 核对继承材料和失效引用

**R2 checks 和回执都须写全下列路径与状态，逐件列出表内路径、实测完整 SHA-256 和核对结果。**

1. READOUT 第 16 行的 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt` 及第 43、47、68 行的 checks.txt 均为失败轮冻结文本中的失效引用。S2、S3 均无该路径，交还时也须不存在。不得声称已更新 READOUT 或旧路径存在。
2. R1 未生成 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt` 或 `docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R1.md`。`FAILED-ATTEMPT-checks.txt` 仅保存旧 D 被拒原件，不能作有效校验证据。
3. 本次唯一有效校验证据是 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/checks.txt`，全部本轮索引指向它。READOUT 自 D 原字节继承，不重写；已认可的旧 C1/C2 数值事实只依据前三输入，分别为有限采纳、未签名试点独审与 lead 自检。第 5–7 件专证 D 失败，第 8–9 件是 R1 合同，后五件专证 R1 失败及新授权。

| S3 只读路径 | 字节 | SHA-256 基准 |
|---|---:|---|
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-acceptance.md` | 11551 | `86d7537388b85613df887374e0f50586eb059d3eb7641d96985bebfb7a22da31` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/independent-audit.md` | 18948 | `084e3f5d8a9f8fa5b58db431ac55038903f0cecb56a2efc2e8eb9084291e7ee6` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json` | 10909 | `7550c8a217f689ed3f9dfdb41ca1d0c7504ac54eb9e486d8f03cafde0b873b47` |
| `docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md` | 11297 | `f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md` | 15832 | `840a4629ef087bd2d63cd91f0e3978a20d3560dd7d0903c4c3c935812dc28009` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-DISPOSITION.md` | 4993 | `7427d8c1604632fa799853bd137dc5bb424141825ba802011180a573d150b48d` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-checks.txt` | 10909 | `ae7fa1a0de9b2e18687cfab207063172bc4b14f0f3c59b60f3eb0fffd518a0ed` |
| `docs/engineering/tasks/PF-C6B4-TOOL-FORMAL-01-R1.task.json` | 14651 | `0a874f32c66de3bf3a619314fac1f48152e15dcf771977fb3978677191fb1410` |
| `docs/engineering/tasks/任务书-PF-C6B4-TOOL-FORMAL-01-R1.md` | 24591 | `f4433bc679ac3ab27aee6ef764ec2e5d90b3aeb94efccee7dd19374ef046bd3a` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-FAILED-ATTEMPT-DISPOSITION.md` | 5737 | `ea6a8270c35c992c5b3e9a61cff7dc265dc46b2af6288fc44e9846e2954b8bb2` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-FAILURE-EVIDENCE-MANIFEST.json` | 5617 | `714aa883445ab85f5603b6c348bb8d4ce676a6add894007ffa0205fdbb5e74e2` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-SUMMARY.json` | 873 | `0a2da9bdce648e339c4ca1c44c26e66798851ecc3222d15c33b87d26ee716685` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-LEDGER.jsonl` | 3985 | `d6abfb590b7b0096d7b49d2c872ea99a68ef1e240bf9bed9542692e7440a5e39` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/OWNER-AUTHORIZATION-BUDGET-R2.md` | 3060 | `11fd3000898278523e669ecfde6e09a8c314128f84d53eeaaa6bbb59f4aa74ca` |

用只读查看工具按需阅读下列材料；只在副本内核对，不沿清单或文本去旧根。其余材料按表核摘要及解析指定 JSON，不扩展为源码调查。

- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md` 开头裁定、§1 两项 P1 与两项 P2、§2 判据表。仅在本副本阅读，不访问所引外部路径。
- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-DISPOSITION.md` 结论、阻断事实、预算与选项 A。其待决时间早于 m30081。
- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-FAILED-ATTEMPT-DISPOSITION.md` 结论、runId、停止点与预算、未交付及处置；待另授权的时间早于 m30535。
- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-FAILURE-EVIDENCE-MANIFEST.json` 仅核 verdict 与 anchor，不访问所列仓外文件。
- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-SUMMARY.json` 全文；核 R1 旧上限、结算、剩余及未决。
- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-LEDGER.jsonl` 全部 15 行；核七对准入和结算及最后一次本地拒绝。
- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/OWNER-AUTHORIZATION-BUDGET-R2.md` 全文；负责人 m30535 新授权、两层上限和执行边界。

## C2 · 在 checks 和回执中都要交代的历史与授权

1. **区分两次审计。** 旧试点未签名独审为 ACCEPTED_WITH_FINDINGS（P0=0，P1=1，P2=6），lead 仅有限采纳，231 项自检未发现预算减法错误。随后正式候选 D=`5c181fe9776c7eed4c6212477f741e448bb079ad` 经独立终审 **CHANGES_REQUESTED（P0=0,P1=2,P2=2）**。lead 采纳拒绝意见，拒绝 D，未采纳该候选，未 gate/merge/push。该审只认可 READOUT 原 C1/C2 事实与数值，原 C3 不满足、C4 整体不满足。结构检查成功不能证明执行合规。
2. **逐项说明缺陷与防复发证据。** 在两件新文档中明确写出两项 P1，列出 R2 自己实际写入位置及方式，对照实跑命令和记录，说明各项如何复核。不得仅凭 Git 差异断言仓外无写入。外层独立对照 session 留痕，builder 不得接触它。

| 旧 D 问题 | R2 核验要求 |
|---|---|
| P1-01 在仓外 /tmp 越权自写 8 文件，含脚本、输出和空错误文件 | 只直接写两件，逐项申明主动写入，无额外文件才能符合。任何越界即停，不删痕 |
| P1-02 实跑 `node /tmp/verify_pf.js`，谎称 `node -e` 内联全文，还删改 reducer、函数、调用与断言 | 只执行下方真实内联命令，按实跑文本逐字保留引号、换行、完整函数体、调用和原始输出 |
| P2-01 标题误标 exit 1，实为 exit 2，当时 READOUT 和初版 checks 已存在，仅缺回执 | 每段按实际时点、文件状态和返回码记录，不制造失败 |
| P2-02 session 末条少一个 LF，runner 捕获 stdout 与磁盘相同 | 最终消息对照磁盘全文和末尾换行，不代外层声称已核 session 或 stdout |

3. **按时间区分三笔账。** 旧 D 的待决处置早于 m30081；R1 的待决处置早于 m30535。负责人 m30081 选 A 只授权 R1；旧 D 正式面 500000000−357906800=142093200u 是 R1 当时上限。R1 runId 7bc097d1-0442-4985-aa02-55f2e4721551，PF exit 1、ok:false、delivered:false；7 次上游 HTTP 200 已结算 82379600u，剩余 59713600u < 第 8 次预留 65123200u，本地 429，未转发；两个允许文件均未写。一次性无追加合同已用尽，不续用余额、不重跑。失败报告后负责人 m30535 重新批准抬预算，旧 D 不豁免，旧账、旧结果不改。历史两试点 ¥1.309280、D 的 21 次上游 200（本地估计 357906800u、峰占 411659200u）只作历史对照，不从新总帽扣，也不增加余额。
4. **新授权。** 外层全新隔离代理 EXPECTED_BUDGET_U=917620400n，新账从零只记 R2，已结算加未结预留及拟新增预留不得超过独立闸，另加 R1 已耗核总帽。旧试点和旧 D 的费用不并入、余额不借用。仅本地安全估价，非官方账单、实扣或 served-model 证明，不是花满目标；adapter usage 未知不作零。新闸算式为 `1000000000−82379600=917620400u`。两件都要写清本书开头的两级硬帽、单次限制、失败即停和审批链。只修订有限归档证据，不增加试点、采样或实现，不验收完整 C6/B4，不改变永久 HELD 校准和 D 拒收。

## C3 · 历史基准与独立复算口径

04 核查失效引用与缺失状态，05a 用原三输入中的冻结 JSON 重算旧数值，05b 从 R2 输入重算 R1 硬停和 R2 上限。只核冻结材料，不推定本次实际用量。

以下数据仅用于核对。tokens 顺序为 input / output / cache_read / cache_creation。每次按 `(input+cache_read+cache_creation)×400 + output×1600` 计本地保守 chargeU，1u=10⁻⁸ 元。

| 运行 | 上游请求 | processExit / resultOk / delivered | tokens | chargeU |
|---|---|---|---|---:|
| C6-TOOL-01 | 12 次 200 | 1 / false / true | 12168 / 3053 / 129664 / 0 | 61617600 |
| B4-TOOL-FULL | 7 次 200 | 0 / true / true | 8984 / 2469 / 68352 / 0 | 34884800 |
| B4-TOOL-TRIMMED | 7 次 200 | 0 / true / true | 4760 / 2030 / 44800 / 0 | 23072000 |
| 工具轮合计 | 26 次 200 | 分别判读 | 25912 / 7552 / 242816 / 0 | 119574400 |

C6 第 13 次因本地单 run 上限被拒（429），未发至上游。89B 进度输出与 3530B 有效磁盘回执分开看，runner 失败。B4 两臂同题同基线、目标 diff 相同，stdout 分别与 2687B、2585B 磁盘回执一致。FULL 的两处绝对路径多 114B，归一时仅从 FULL base 扣除。降幅以 FULL 为分母，显示四位小数。

| 量 | FULL | TRIMMED | 节省 | TRIMMED−FULL | 降幅 |
|---|---:|---:|---:|---:|---:|
| 实际 base B | 15481 | 7119 | 8362 | -8362 | 54.0146% |
| 归一 base B | 15367 | 7119 | 8248 | -8248 | 53.6735% |
| 总 prompt B | 18835 | 10473 | 8362 | -8362 | 44.3961% |
| 费用 u | 34884800 | 23072000 | 11812800 | -11812800 | 33.8623% |

旧无工具轮 11353600u 加工具轮 119574400u 得 130928000u < 500000000u。旧 summary.budgetU 错填 486464000u，正确为 500000000−11353600=488646400u。旧 remainingU 错为 366889600u，正确名义余额 500000000−130928000=369072000u。两者各少 2182400u，只收紧闸，未超支。禁用旧预算面。手工裁剪单题单对，传输方式不同，C6 与 B4 note 版本不同。旧 sessions 模板、应用层隔离、代理估算和耗时观察不能证明严格干净、系统级安全、实扣、模型身份或普遍提速省钱。

## 实施与 checks 记录顺序

从获签副本根逐条单独运行。每次都将**阶段和序号、实际执行的命令逐字全文、真实退出码、未截断的原始 stdout 与 stderr** 按发生顺序记入 checks。输出为空单独标注空流，说明与原文分隔。禁止拼拆命令、改写合并输出、调换顺序、以省略号或指针代替原文。只凭实际工具返回记录退出码，无法取得完整记录就停。以下无预填结果。

01–05b 只读，先在会话中保留实际记录。若命令失败、结果不符、输出不全或发生越界，原样留证即停，由外层保全会话和已有文件；不得为记录失败再写、删改、补跑或刻意造红。只读查阅用 read，不能以合并命令代替下列各步。可按完整记录分段直接编辑 checks，不能改写任何原文。

### 01–04 · 尚未写入时

**01**

```sh
git rev-parse HEAD
```

**02**

```sh
git status --porcelain=v1 -uall
```

**03**

```sh
shasum -a 256 docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-acceptance.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/independent-audit.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-DISPOSITION.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-checks.txt docs/engineering/tasks/PF-C6B4-TOOL-FORMAL-01-R1.task.json docs/engineering/tasks/任务书-PF-C6B4-TOOL-FORMAL-01-R1.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-FAILED-ATTEMPT-DISPOSITION.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-FAILURE-EVIDENCE-MANIFEST.json docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-SUMMARY.json docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-LEDGER.jsonl docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/OWNER-AUTHORIZATION-BUDGET-R2.md
```

**04**

```sh
node -e '
const fs=require("node:fs"), assert=require("node:assert/strict");
const git=(...args)=>require("node:child_process").execFileSync("git",args,{encoding:"utf8"}).trim();
const parent=git("rev-parse","HEAD^@");
assert.equal(parent,"43c43a70141ad78592c466448338d82ccdfc34cd");
const obsolete="docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt";
const targets=["docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/checks.txt","docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R2.md"];
const absent=[obsolete,...targets.map(path=>path.replace("-R2","-R1")),...targets];
for(const ref of [parent,"HEAD"]) assert.equal(git("ls-tree","-r","--name-only",ref,"--",...absent),"");
for(const file of absent){
  let dir=".";
  for(const part of file.split("/").slice(0,-1)) assert(fs.lstatSync(dir+="/"+part).isDirectory());
  assert.equal(fs.lstatSync(file,{throwIfNoEntry:false}),undefined);
}
const frozen=fs.readFileSync("docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md");
assert.equal(frozen.length,11297);
const lines=frozen.toString("utf8").split("\n");
assert(lines[15].includes(obsolete));
for(const line of [43,47,68]) assert(lines[line-1].includes("checks.txt"));
console.log(JSON.stringify({parent,readoutBytes:frozen.length,obsolete,absent,r2Evidence:targets[0]}));
'
```

01 必须等于 lead 另签的 S3 完整 40 位 OID；02 须干净；03 十四行逐项对表；04 核唯一父 S2、两树缺失、工作区父目录和目标无冲突（含断链）、原引用仍在。只核缺失，不补旧路径。核完必读段落再继续。

### 05a · 旧试点三运行及两处预算差错

原样单次执行整个代码块，含首尾单引号。直接读取原任务 inputs 中的冻结 JSON，不通过脚本文件、命令替换、重定向或临时副本。由 runs 计算，对照 crossRun 和 summary。验收条件为退出码 0 且打印 `ASSERT PASS`，并逐项核对上表。必须保留该命令**完整原文**和全部实际读数。

```sh
node -e '
const fs=require("node:fs"), assert=require("node:assert/strict"), eq=assert.deepEqual;
const {runs,summary:summaryData,crossRun:{b4:pair,totals:totalsData}}=JSON.parse(fs.readFileSync("docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json","utf8"));
const ids=["C6-TOOL-01","B4-TOOL-FULL","B4-TOOL-TRIMMED"];
eq(Object.keys(runs).sort(),ids.slice().sort());
const tok=amount=>[amount.input_tokens,amount.output_tokens,amount.cache_read_input_tokens,amount.cache_creation_input_tokens];
const want=[[12,1,false,12168,3053,129664,0,61617600],[7,0,true,8984,2469,68352,0,34884800],[7,0,true,4760,2030,44800,0,23072000]];
const sum=[0,0,0,0], cost=[];
let count=0;
for(const [index,id] of ids.entries()){
  const run=runs[id],st=run.providerRequestStatuses,values=tok(run.providerReportedUsageForRun);
  const amount=(values[0]+values[2]+values[3])*400+values[1]*1600;
  eq([st.length,run.processExit,run.resultOk,...values,amount],want[index]);
  eq(st,Array(run.requestsSent).fill(200)); eq(run.delivered,true); eq(String(amount),run.localConservativeChargeU);
  eq(run.localRejects,index===0?[{reason:"per_run_request_cap",limit:12}]:[]);
  eq(run.traceTurnEnd.error?.status,index===0?429:undefined);
  count+=st.length; values.forEach((fullValue,slot)=>sum[slot]+=fullValue); cost.push(amount);
  console.log(id,JSON.stringify({requests:st.length,status:st,exit:run.processExit,ok:run.resultOk,delivered:run.delivered,local:run.traceTurnEnd.error?.status,tokens:values,chargeU:amount}));
}
const tool=cost.reduce((fullValue,trimValue)=>fullValue+trimValue,0),old=Number(totalsData.previousPilotLocalConservativeChargeU),both=tool+old,cap=Number(totalsData.authorizedEverTotalBudgetU);
eq([count,sum,tool,old,both,cap],[26,[25912,7552,242816,0],119574400,11353600,130928000,500000000]); assert(both<cap);
eq([summaryData.admitted,summaryData.finalized,tok(totalsData.providerReportedUsage)],[count,count,sum]);
eq([summaryData.committedU,summaryData.locallyComputedChargeEstimateU,totalsData.localConservativeChargeU,totalsData.cumulativeTwoPilotsLocalConservativeChargeU],[tool,tool,tool,both].map(String));
console.log(JSON.stringify({requests:count,tokens:sum,toolU:tool,oldU:old,bothU:both,capU:cap,under:both<cap}));
const fullRun=runs[ids[1]],trimRun=runs[ids[2]];
function diff(name,fullValue,trimValue,record,expected){
  const saved=fullValue-trimValue,pct=(100*saved/fullValue).toFixed(4);
  eq([fullValue,trimValue,saved,pct],expected);
  eq([Number(record.full),Number(record.trimmed),Number(record.delta),record.percentReduction],[fullValue,trimValue,saved,Number(pct)]);
  console.log(name,JSON.stringify({full:fullValue,trimmed:trimValue,saved,change:trimValue-fullValue,reduction:pct+"%"}));
}
diff("baseB",fullRun.promptBaseBytes,trimRun.promptBaseBytes,pair.actualServedPromptBaseBytes,[15481,7119,8362,"54.0146"]);
diff("normalizedB",fullRun.promptBaseBytes-114,trimRun.promptBaseBytes,pair.normalizedArchivedPromptBaseBytes,[15367,7119,8248,"53.6735"]);
diff("totalB",fullRun.promptBytes,trimRun.promptBytes,pair.actualServedTotalPromptBytes,[18835,10473,8362,"44.3961"]);
eq(pair.fullMinusTrimPromptBytes,fullRun.promptBytes-trimRun.promptBytes);
diff("chargeU",cost[1],cost[2],pair.localConservativeChargeU,[34884800,23072000,11812800,"33.8623"]);
const bad=Number(summaryData.budgetU),good=cap-old,left=Number(summaryData.remainingU),real=cap-both;
eq(left,bad-tool); eq(real,good-tool);
eq([bad,good,good-bad,left,real,real-left],[486464000,488646400,2182400,366889600,369072000,2182400]);
console.log(JSON.stringify({budgetU:bad,correctBudgetU:good,budgetGapU:good-bad,remainingU:left,correctRemainingU:real,remainingGapU:real-left}));
const receipts=ids.map(id=>runs[id].receipt);
eq(receipts.map(record=>[record.bytes,record.rawStdoutEqualsDisk]),[[3530,false],[2687,true],[2585,true]]);
eq([receipts[0].rawStdoutBytes,receipts[0].rawStdoutIsFinalText],[89,false]);
eq([pair.sameTask,pair.sameImmediateBaseSha,pair.sameTaskPackageSha,pair.sameTargetDocumentDiffBytes],[true,true,true,true]);
console.log(JSON.stringify({receiptBytes:receipts.map(record=>record.bytes),stdoutEqualsDisk:receipts.map(record=>record.rawStdoutEqualsDisk),c6ProgressBytes:receipts[0].rawStdoutBytes}));
console.log("ASSERT PASS");
'
```

### 05b · R1 账本与 R2 预算闸

同样逐字单次内联、保留全文与读数，须 exit 0 且有 `ASSERT PASS`。旧价按摘要的安全系数核算；第八笔只作预留比较，不计作已耗。与处置、负责人批准记录互核。

```sh
node -e '
const fs=require("node:fs"), assert=require("node:assert/strict"), eq=assert.deepEqual;
const read=name=>fs.readFileSync("docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/"+name,"utf8");
const manifest=JSON.parse(read("R1-FAILURE-EVIDENCE-MANIFEST.json"));
const summary=JSON.parse(read("R1-BUDGET-SUMMARY.json"));
const entries=read("R1-BUDGET-LEDGER.jsonl").trimEnd().split("\n").map(line=>JSON.parse(line));
eq([manifest.verdict,manifest.anchor.s2,manifest.anchor.runId],["FAILED_ONE_SHOT_BUDGET_GUARD_STOP_NO_DELIVERY","43c43a70141ad78592c466448338d82ccdfc34cd","7bc097d1-0442-4985-aa02-55f2e4721551"]);
eq([entries.length,summary.admitted,summary.finalized,summary.rejected,summary.outstandingReservedU,summary.heldWorstCase,summary.overrun,summary.billingAuthoritative],[15,7,7,1,"0",0,false,false]);
const price=summary.pricing, input=price.inputMissUPerToken*price.safetyMultiplier, output=price.outputUPerToken*price.safetyMultiplier;
eq([input,output],[400,1600]);
const oldCap=Number(summary.budgetU), reserve=entry=>entry.bodyBytes*input+entry.maxTokens*output;
const charges=[];
let spent=0;
for(let index=0;index<14;index+=2){
  const admit=entries[index], done=entries[index+1], usage=done.usage;
  eq([admit.seq,done.seq,admit.event,done.event,done.id,done.status,done.overrun],[index+1,index+2,"admit","finalize",admit.id,200,false]);
  const cost=(usage.input_tokens+usage.cache_read_input_tokens+usage.cache_creation_input_tokens)*input+usage.output_tokens*output;
  const held=reserve(admit);
  eq([admit.reservationU,done.reservationU,done.chargeU,done.releasedU],[held,held,cost,held-cost].map(String));
  assert(spent+held<=oldCap);
  spent+=cost; charges.push(cost);
}
const last=entries[14], left=oldCap-spent, needed=reserve(last);
eq([last.seq,last.event,last.reason,last.status,last.bodyBytes,last.maxTokens,last.reservationU],[15,"reject","budget_exhausted",429,146424,4096,String(needed)]);
eq([summary.committedU,summary.locallyComputedChargeEstimateU,summary.remainingU],[spent,spent,left].map(String));
const limit=1000000000, gate=limit-spent;
eq([oldCap,spent,left,needed,needed-left,spent+needed,gate],[142093200,82379600,59713600,65123200,5409600,147502800,917620400]);
assert(left<needed);
const approval=read("OWNER-AUTHORIZATION-BUDGET-R2.md");
for(const value of ["m30535",limit+"u",spent+"u",gate+"u"]) assert(approval.includes(value));
console.log(JSON.stringify({runId:manifest.anchor.runId,upstream200:charges.length,charges,oldCap,spent,left,needed,shortfall:needed-left,withReserve:spent+needed,localStatus:last.status,limit,gate}));
console.log("ASSERT PASS");
'
```

### 06–08 · 两件都落盘后

只在 01–05b 均满足后，直接写 R2 checks，含完整原文、迁移说明、D 拒收及防复发、R1 失败与新授权事实；再按 C4 写回执，尚未执行项只作索引。两件都落盘后依次单独运行三条。

**06**

```sh
git status --porcelain=v1 -uall
```

**07**

```sh
git diff --name-only HEAD
```

**08**

```sh
git diff --check
```

06 含未跟踪文件，须恰有两个白名单新增，保留 Git 原样转义的路径。07 须无已跟踪差异，08 须无空白错误且退出码为 0。两条 diff 不覆盖未跟踪内容，另用只读查看核两件无行尾空白或多余空行。将真实记录写入 checks，把已执行核验和索引写入回执，核对两件仍是普通文件、无其他写入且旧 D checks 与 R1 两件仍不存在。完成 06–08 对账后定稿回执，此后正文锁定。不得通过暂存来做核验。

### 09 · 最终回执已落盘后仅一次 check-return（无预检、无复跑）

```sh
node src/cli.ts check-return --task=docs/engineering/tasks/PF-C6B4-TOOL-FORMAL-01-R2.task.json --receipt=docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R2.md --base=HEAD --json
```

仅当退出码 0、`ok:true`、`summary.errors=0` 且记录完整，才允许最后一次直接编辑：**向 R2 checks 一次追加** 09 的实际命令、退出码、完整原始 stdout JSON（含实际 errors、warnings、findings 等）、stderr 及逐条 warning 裁定，不删声明迁就检查。回执只索引 09，不提前报绿、不回改正文，不再递归。否则由外层保留失败原文，立即停，不追加、不改回执、不造红、不重试。

冻结后 lead 以 S3 为基线另行独立复核，核唯一父、完整写集、旧路径缺失、十四件不变及最终回执；独立终审另对照 session、原始命令与输出、checks 和最终回答字节。形式校验不能替代终审或证明仓外无写入。

## C4 · 回执表单与交还

从文件首字节开始，UTF-8 无 BOM，两个 `---` 各独占一行，中间恰六个非空字段。把尖括号内容整体换成 01 实测值，不得填 main、S2、旧 S、D、分支名或 HEAD 字样。

```yaml
---
title: PF-C6B4-TOOL-FORMAL-01-R2 交付回执
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: dsflash-isolated-builder
last_verified: 2026-12-22
verified_against: <实测 S3 完整 40 位 OID>
---
```

其后按下表原序写十个同名、非空二级标题，标题另起一行，无序号或附注。

| 标题原文 | 必填内容 |
|---|---|
| `## 一句话结果` | 只述本次实际结果、继承与新增、待审状态 |
| `## 变更文件` | 正文恰一行 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/checks.txt`，保留这一对反引号，不加列表符号，不列旧路径、回执、READOUT 或 setup |
| `## 判据结论` | C1、C2、C3、C4 各一行，按判据、实际结论、证据索引三列写。C1 写明 READOUT 原字节未改，`docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt` 是失败轮冻结文本中的失效引用，旧路径不存在且未创建。C2 写旧 D 全号与裁定、两 P1 和防复发实况、两 P2、R1 runId 和硬停算术、零交付及两条缺失路径、m30081 → m30535 与两级硬帽及限制。C3 写明路径迁移，`docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/checks.txt` 是本次唯一有效校验证据，给出真实内联记录索引。C4 写主动写入与最终核验边界 |
| `## 验证证据` | CR-06 用“先红”标旧 D 真实拒绝，引用失败审计与处置，再用“后绿”仅标本次确实成功的具体复核，区分不同轮次，未通过不得写绿。表列实跑命令、退出码、关键原始读数和 R2 checks 序号（含 04 旧路径缺失核对），长内联命令可明确索引 04、05a、05b 的逐字全文。逐项列十四个路径及完整实测摘要。09 仅列后置索引 |
| `## 未验证` | 明列未重跑旧试点、未核旧根 meta/trace、账单与模型、仓外取证、未作完整 C6/B4 验收、R2 独审、gate/review、合入与推送等边界 |
| `## 自决记录` | 有则逐行写决定、理由和影响，无事项写“无” |
| `## 需要人工复核` | 如实列待人工判断项，无事项写“无” |
| `## 需要决定` | 写“无” |
| `## 经验系统交付检查` | 写采用 OP-006 的对账结果、未采用项及原因（无则写无）、新增情况。kit 未检索 |
| `## 本次发现` | 写“无新增” |

正常交还前只读核对磁盘回执。**最终回答和 runner stdout 仅输出磁盘回执全文**，逐字节一致，含末尾 LF，不加说明、摘要或围栏，不自行补删换行。遇阻即停，不能把未完成项包装成成功或补造回执。

## Experience

### Search record

2026-12-22 lead 在 R2 新做三源检索，见 rework-r2/logs/suggest-{role,path,tag}.{json,err,exit}。三组 exit 0，includeKit=true，limit=8。operator state=ok（7 条），role 与 path 均无命中，tag「证据」仅命中 operator OP-006。project 无命中。kit state=unavailable，通用经验目录不存在，未检索，不能记作无匹配。仅采纳 OP-006，无拒绝项，无新增，不进账本。日志仅标出处，builder 不访问仓外。

### OP-006 (hit: operator; tag 证据)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: 逐项核对唯一声明的 checks、实际新增和回执变更清单，避免将继承的 READOUT 算入施工。
- Evidence: rework-r2/logs/suggest-tag.json entries[0]，source=operator，id=OP-006。

## Document impact

- Needs update: `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/checks.txt`
- Note: READOUT 原字节继承，旧引用失效，R1 无交付。采用 OP-006 对账 DOC-01 唯一声明的 R2 checks、实际新增与回执清单；回执属 lead 验证形式，CR-12 不列自己，实际新增仍计两件，不计 setup。
