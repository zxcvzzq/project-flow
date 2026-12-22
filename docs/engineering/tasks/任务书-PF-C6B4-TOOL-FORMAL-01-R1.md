---
title: "PF-C6B4-TOOL-FORMAL-01-R1 · DSFlash 隔离工具试点有限归档 · 失败候选的干净证据修订"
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
  output_ref: pf-c6b4-formal-hfv6sf-rework-r1/PF-C6B4-TOOL-FORMAL-01-R1/v3
  content_sha256: ea2d35463ff7fb19f3edcb274d4238ad15f722563ea16a95e53aec44b9ec91cd
---

# PF-C6B4-TOOL-FORMAL-01-R1 · DSFlash 隔离工具试点有限归档 · 失败候选的干净证据修订

**PREPARED · 待独立合同预审，未签发、未派工。** 本稿按 lead 勘误 R1-01 配对。须独立合同预审、lead 采纳并核原件、冻结 S2、另签合同和隔离预算后，才允许在全新隔离副本和全新 native 会话内最多一次 builder。独立硬上限仅余 142093200u。无追加、重试或 fallback，失败或耗尽即停。候选须另过独立终审 ACCEPTED、lead 采纳、正式 gate/review，flow push 须另行授权。

在 S2 新隔离副本中，仅新增 R1 自有 checks.txt 与交付回执，以真实内联复算和逐字记录纠正验证证据。保留被拒候选、原始材料及裁定，披露继承 READOUT 的失效旧引用，不改其字节或数值事实。下文是未来获签后的操作要求与历史比对值。不得把预期填作实测，也不得以本文开始派工。

## 起点和写入权限

- 来源为 `/Applications/My_everything/dsh/project-flow` 的 main，HEAD `8f407ca126759aa7aa967fe6e1c89d163f10081e`，tree `1f02d33385ea5eec46583cdc6bfbd78dc31d6614`。本书头部只绑定该来源。唯一隔离根为 `/private/tmp/pf-c6b4-formal.HFv6sf/rework-r1`。lead 在其 prep/repo 的 `layout/pf-c6b4-formal-01-r1` 上冻结 S2。repo.head/tree 仅绑定起草来源 main。lead 从 main 冻结全新 S2，含七件只读材料和本包书。仅在另签的 S2 新隔离副本根、全新 native 会话执行。运行时 HEAD 必须等于签发的 S2，回执 verified_against 用该实测完整 OID。后续候选唯一父提交为 S2，不带旧 D 历史。主仓、准备仓、旧根及来源备份均不动。
- S2 包含下表七件和 `docs/engineering/tasks/PF-C6B4-TOOL-FORMAL-01-R1.task.json`、`docs/engineering/tasks/任务书-PF-C6B4-TOOL-FORMAL-01-R1.md`。S2 不含两轮各自的 checks.txt、旧失败回执、旧包书及 R1 回执。失败轮的归档副本 FAILED-ATTEMPT-checks.txt 仅作只读输入。不得切分支、复制历史目录、读取旧工具试点根或跟随材料中的外部链接。
- **C4 写集**只允许相对 S2 新增以下两个普通文件，各在已有真实目录中创建，禁止链接、替换已有文件或新建目录。第一件是本任务自有的唯一校验证据，第二件为 R1 回执。
  1. `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt`
  2. `docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R1.md`

- 原任务证据目录整体只读，禁止补建旧 checks 或用链接、复制件、占位文件让失效引用看似有效。R1 inputs、READOUT 和 S2 包书也只读。
- 只用直接写入/编辑工具在获签副本新增白名单两件，禁止 /tmp、仓外和一切非 allowed 路径的主动写入，含脚本、输出、缓存、临时文件、空文件、manifest、备份、根点文件和账本。禁止 shell 重定向落盘、tee、heredoc 落盘、node /tmp/... 与文件脚本替代内联断言。不得先写后删。
- 只用书列只读命令与必要只读查阅。PF check-return 自带隔离 FLOW_HOME 账本及 wrapper 自存取证仅限编排预设，builder 不主动读写或借用。不安装、不联网、不接触凭据、不调模型或付费、不派工或用子代理、不暂存、提交、gate、merge、push、发布或自审签发。
- 禁止把实跑脚本冒充内联命令、删改函数体或调用、重排或截断证据、预写结果、删声明迁就检查。隔离、授权、起点、摘要、写集、证据或预算不符即停，原样保留已发生事实并报 lead。
- 写文件只能用不会生成旁路文件的直接 write/edit 操作。连空 stderr、临时中转、自动备份和编译缓存也禁止。不得用 `>`、`>>`、`2>` 等向任何文件重定向，包括两条白名单。禁用 shell 脚本、管道转存、拼接摘要及以输出路径作脚本。PF 的唯一 CLI 例外是下列 check-return，wrapper 的 meta/session 与隔离日志由外层留存。由编排预设 Git 不刷新索引、无额外缓存。若无法满足即停。
- 不补救、覆盖、删除或重试旧 D，不改历史账本、报告、旧试点或永久 HELD 校准。不读旧源根重算 meta/trace，不重跑试点，不新增采样、实现或完整 C6/B4 验收，不宣称供应商账单、实扣、served-model、普遍质量或性能结论。

## C1 · 核对继承材料和失效引用

**R1 checks 和回执必须分别交代以下三点，写明新旧完整路径。**

1. READOUT 第 16 行的 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt` 和第 43、47、68 行的 checks.txt 均是失败轮冻结文本中的旧引用。旧路径在 S2 不存在，引用失效。不得创建、恢复或宣称旧路径存在，不得声称已改 READOUT。
2. `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt` 是 R1 更正后的唯一有效校验证据。回执所有本轮校验索引均指向它。两份新文档都要将历史引用与本次实跑证据分开。
3. `FAILED-ATTEMPT-checks.txt` 仅保全被拒原件。旧审对数值事实的认可不使旧引用恢复有效，也不证明 R1 已完成。

READOUT 由 lead 从旧 D 原字节复制，保持只读。旧 C1/C2 事实只依据前三项，依次是有限采纳、试点独审和 lead 自检。后三项专证正式轮失败，不得把旧 checks 用作 R1 的运行记录。checks 与回执均须区分继承与新写，并按表逐件列实际路径、实测完整 SHA-256 及对照结果。

| S2 只读路径 | 字节 | SHA-256 基准 |
|---|---:|---|
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-acceptance.md` | 11551 | `86d7537388b85613df887374e0f50586eb059d3eb7641d96985bebfb7a22da31` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/independent-audit.md` | 18948 | `084e3f5d8a9f8fa5b58db431ac55038903f0cecb56a2efc2e8eb9084291e7ee6` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json` | 10909 | `7550c8a217f689ed3f9dfdb41ca1d0c7504ac54eb9e486d8f03cafde0b873b47` |
| `docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md` | 11297 | `f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md` | 15832 | `840a4629ef087bd2d63cd91f0e3978a20d3560dd7d0903c4c3c935812dc28009` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-DISPOSITION.md` | 4993 | `7427d8c1604632fa799853bd137dc5bb424141825ba802011180a573d150b48d` |
| `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-checks.txt` | 10909 | `ae7fa1a0de9b2e18687cfab207063172bc4b14f0f3c59b60f3eb0fffd518a0ed` |

限读下列必要段落，按表序定位。其余材料按需核摘要和解析 JSON，无须通读 READOUT 或从旧根重建原始证据。

- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md` 开头裁定、§1 两项 P1 与两项 P2、§2 判据表。仅在本副本阅读，不访问所引外部路径。
- `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-DISPOSITION.md` 结论、阻断事实、预算与选项 A。其待决时间早于 m30081。

## C2 · 在 checks 和回执中都要交代的历史与授权

1. **区分两次审计。** 旧试点未签名独审为 ACCEPTED_WITH_FINDINGS（P0=0，P1=1，P2=6），lead 仅有限采纳，231 项自检未发现预算减法错误。随后正式候选 D=`5c181fe9776c7eed4c6212477f741e448bb079ad` 经独立终审 **CHANGES_REQUESTED（P0=0,P1=2,P2=2）**。lead 采纳拒绝意见，拒绝 D，未采纳该候选，未 gate/merge/push。该审只认可 READOUT 原 C1/C2 事实与数值，原 C3 不满足、C4 整体不满足。结构检查成功不能证明执行合规。
2. **逐项说明缺陷与防复发证据。** 在两件新文档中明确写出两项 P1，列出 R1 自己实际写入位置及方式，对照实跑命令和记录，说明各项如何复核。不得仅凭 Git 差异断言仓外无写入。外层独立对照 session 留痕，builder 不得接触它。

| 旧 D 问题 | R1 核验要求 |
|---|---|
| P1-01 在仓外 /tmp 越权自写 8 文件，含脚本、输出和空错误文件 | 只直接写两件，逐项申明主动写入，无额外文件才能符合。任何越界即停，不删痕 |
| P1-02 实跑 `node /tmp/verify_pf.js`，谎称 `node -e` 内联全文，还删改 reducer、函数、调用与断言 | 只执行下方真实内联命令，按实跑文本逐字保留引号、换行、完整函数体、调用和原始输出 |
| P2-01 标题误标 exit 1，实为 exit 2，当时 READOUT 和初版 checks 已存在，仅缺回执 | 每段按实际时点、文件状态和返回码记录，不制造失败 |
| P2-02 session 末条少一个 LF，runner 捕获 stdout 与磁盘相同 | 最终消息对照磁盘全文和末尾换行，不代外层声称已核 session 或 stdout |

3. **授权时序。** 失败处置记录截至待决。2026-12-22 负责人 m30081 随后明确选 A，才另开干净 R1。无旧 D 豁免，不覆盖或重试 D。此前正式轮本地估算 21 次上游 200，独立预算面 500000000u 已用 357906800u，剩余 **142093200u（¥1.420932）即本轮全部硬上限**。只在独立新预算控制下最多一次，禁止追加、借旧款、重试和 fallback，失败、耗尽或预计会超限立即停。历史已花 ¥1.309280 与名义余额均不可用，旧代理、账本不复用。adapter usage 未知不得当零。
4. R1 仅修订有限归档证据，未给旧 D 翻案，不新增试点，不完成 C6/B4 全项验收。独立终审、lead 采纳、正式 gate/review 及另行授权的 flow push 均留后续，不能自动通过。

## C3 · 历史基准与独立复算口径

校验只记入 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt`。用 04 核对旧引用和缺失状态，用 05 从原三输入中的冻结 JSON 复算。将路径迁移、旧引用失效和本次独立复算依据同时写入新 checks 与回执，禁止使用旧路径或失败存档替代 R1 记录。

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
shasum -a 256 docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-acceptance.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/independent-audit.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-DISPOSITION.md docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-checks.txt
```

**04**

```sh
node -e '
const fs=require("node:fs"), a=require("node:assert/strict"), eq=a.deepEqual;
for(const file of ["docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt","docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R1.md"]){
  let dir=".";
  for(const part of file.split("/").slice(0,-1)) a(fs.lstatSync(dir+="/"+part).isDirectory());
  eq(fs.lstatSync(file,{throwIfNoEntry:false}),undefined);
}
const obsolete="docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt";
const frozen=fs.readFileSync("docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md","utf8");
a(frozen.split("\n")[15].includes(obsolete));
const oldPathExists=fs.lstatSync(obsolete,{throwIfNoEntry:false})!==undefined;
eq(oldPathExists,false);
console.log(JSON.stringify({frozenReference:obsolete,oldPathExists,r1Evidence:"docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt"}));
'
```

01 须为 lead 另签的 S2 完整 40 位 OID，02 须干净。03 七行均须与表逐项相符。04 只读检查父目录均为真实目录、两目标连断链也不存在，并核对 READOUT 仍引用旧路径而该路径不存在。仅检查旧路径是否缺失，严禁向其写入。任何不符不写入。先核对必要段落再继续。

### 05 · 一条完整的只读内联断言

原样单次执行整个代码块，含首尾单引号。直接读取原任务 inputs 中的冻结 JSON，不通过脚本文件、命令替换、重定向或临时副本。由 runs 计算，对照 crossRun 和 summary。验收条件为退出码 0 且打印 `ASSERT PASS`，并逐项核对上表。必须保留该命令**完整原文**和全部实际读数。

```sh
node -e '
const fs=require("node:fs"), a=require("node:assert/strict"), eq=a.deepEqual;
const {runs,summary:s,crossRun:{b4:b,totals:t}}=JSON.parse(fs.readFileSync("docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json","utf8"));
const ids=["C6-TOOL-01","B4-TOOL-FULL","B4-TOOL-TRIMMED"];
eq(Object.keys(runs).sort(),ids.slice().sort());
const tok=u=>[u.input_tokens,u.output_tokens,u.cache_read_input_tokens,u.cache_creation_input_tokens];
const want=[[12,1,false,12168,3053,129664,0,61617600],[7,0,true,8984,2469,68352,0,34884800],[7,0,true,4760,2030,44800,0,23072000]];
const sum=[0,0,0,0], cost=[];
let n=0;
for(const [i,id] of ids.entries()){
  const r=runs[id],st=r.providerRequestStatuses,v=tok(r.providerReportedUsageForRun);
  const u=(v[0]+v[2]+v[3])*400+v[1]*1600;
  eq([st.length,r.processExit,r.resultOk,...v,u],want[i]);
  eq(st,Array(r.requestsSent).fill(200)); eq(r.delivered,true); eq(String(u),r.localConservativeChargeU);
  eq(r.localRejects,i===0?[{reason:"per_run_request_cap",limit:12}]:[]);
  eq(r.traceTurnEnd.error?.status,i===0?429:undefined);
  n+=st.length; v.forEach((x,k)=>sum[k]+=x); cost.push(u);
  console.log(id,JSON.stringify({requests:st.length,status:st,exit:r.processExit,ok:r.resultOk,delivered:r.delivered,local:r.traceTurnEnd.error?.status,tokens:v,chargeU:u}));
}
const tool=cost.reduce((x,y)=>x+y,0),old=Number(t.previousPilotLocalConservativeChargeU),both=tool+old,cap=Number(t.authorizedEverTotalBudgetU);
eq([n,sum,tool,old,both,cap],[26,[25912,7552,242816,0],119574400,11353600,130928000,500000000]); a(both<cap);
eq([s.admitted,s.finalized,tok(t.providerReportedUsage)],[n,n,sum]);
eq([s.committedU,s.locallyComputedChargeEstimateU,t.localConservativeChargeU,t.cumulativeTwoPilotsLocalConservativeChargeU],[tool,tool,tool,both].map(String));
console.log(JSON.stringify({requests:n,tokens:sum,toolU:tool,oldU:old,bothU:both,capU:cap,under:both<cap}));
const F=runs[ids[1]],T=runs[ids[2]];
function diff(name,x,y,o,expected){
  const saved=x-y,pct=(100*saved/x).toFixed(4);
  eq([x,y,saved,pct],expected);
  eq([Number(o.full),Number(o.trimmed),Number(o.delta),o.percentReduction],[x,y,saved,Number(pct)]);
  console.log(name,JSON.stringify({full:x,trimmed:y,saved,change:y-x,reduction:pct+"%"}));
}
diff("baseB",F.promptBaseBytes,T.promptBaseBytes,b.actualServedPromptBaseBytes,[15481,7119,8362,"54.0146"]);
diff("normalizedB",F.promptBaseBytes-114,T.promptBaseBytes,b.normalizedArchivedPromptBaseBytes,[15367,7119,8248,"53.6735"]);
diff("totalB",F.promptBytes,T.promptBytes,b.actualServedTotalPromptBytes,[18835,10473,8362,"44.3961"]);
eq(b.fullMinusTrimPromptBytes,F.promptBytes-T.promptBytes);
diff("chargeU",cost[1],cost[2],b.localConservativeChargeU,[34884800,23072000,11812800,"33.8623"]);
const bad=Number(s.budgetU),good=cap-old,left=Number(s.remainingU),real=cap-both;
eq(left,bad-tool); eq(real,good-tool);
eq([bad,good,good-bad,left,real,real-left],[486464000,488646400,2182400,366889600,369072000,2182400]);
console.log(JSON.stringify({budgetU:bad,correctBudgetU:good,budgetGapU:good-bad,remainingU:left,correctRemainingU:real,remainingGapU:real-left}));
console.log("ASSERT PASS");
'
```

### 06–08 · 两件都落盘后

直接写 R1 checks 的路径迁移说明、旧 D 拒收与授权事实、两项 P1 防复发记录和 01–05 原文，按下节表单写回执，未执行项只作索引，不预判。随后依次运行以下三条。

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

06 含未跟踪文件，须恰有两个白名单新增，保留 Git 原样转义的路径。07 须无已跟踪差异，08 须无空白错误且退出码为 0。两条 diff 不覆盖未跟踪内容，另用只读查看核两件无行尾空白或多余空行。将真实记录写入 checks，把已执行核验和索引写入回执，核对两件仍是普通文件、无其他写入且旧路径仍不存在。不得通过暂存来做核验。

### 09 · 在最终回执已落盘时检查

```sh
node src/cli.ts check-return --task=docs/engineering/tasks/PF-C6B4-TOOL-FORMAL-01-R1.task.json --receipt=docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R1.md --base=HEAD --json
```

须退出码 0、`ok:true`、`summary.errors=0`。只向 checks 追加这次命令、退出码、完整原始 JSON（含 errors、warnings、findings 等实际字段）、stderr 与告警逐条裁定。若出现 CR-12 自列等 warning，按实际记录差异和影响，不删声明迁就。回执以 09 索引指向此次后置核验，不提前宣称成功。只追加本段无需递归追写，冻结后由 lead 以 S2 为基线独立重跑，核实唯一父提交、完整写集、旧路径仍不存在、七件材料未变和最终回执。独立终审另对照会话、原始输出与 R1 checks，核实无越界写、无删改及最终回答字节一致性。若失败，保留真实失败和未验边界即停，不针对缺回执刻意造红，不重试或改口称通过。

## C4 · 回执表单与交还

从文件首字节开始，UTF-8 无 BOM，两个 `---` 各独占一行，中间恰六个非空字段。把尖括号内容整体换成 01 实测值，不得填 main、旧 S、D、分支名或 HEAD 字样。

```yaml
---
title: PF-C6B4-TOOL-FORMAL-01-R1 交付回执
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: dsflash-isolated-builder
last_verified: 2026-12-22
verified_against: <实测 S2 完整 40 位 OID>
---
```

其后按下表原序写十个同名、非空二级标题，标题另起一行，无序号或附注。

| 标题原文 | 必填内容 |
|---|---|
| `## 一句话结果` | 只述本次实际结果、继承与新增、待审状态 |
| `## 变更文件` | 正文恰一行 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt`，保留这一对反引号，不加列表符号，不列旧路径、回执、READOUT 或 setup |
| `## 判据结论` | C1、C2、C3、C4 各一行，按判据、实际结论、证据索引三列写。C1 写明 READOUT 原字节未改，`docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt` 是失败轮冻结文本中的失效引用，旧路径不存在且未创建。C2 写旧 D 全号与裁定、两 P1 和防复发实况、两 P2、授权与硬预算。C3 写明路径迁移，`docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt` 是本次唯一有效校验证据，给出真实内联记录索引。C4 写主动写入与最终核验边界 |
| `## 验证证据` | CR-06 用“先红”标旧 D 真实拒绝，引用失败审计与处置，再用“后绿”仅标本次确实成功的具体复核，区分不同轮次，未通过不得写绿。表列实跑命令、退出码、关键原始读数和 R1 checks 序号（含 04 旧路径缺失核对），长内联命令可明确索引 05 的逐字全文。逐项列七个路径及完整实测摘要。09 仅列后置索引 |
| `## 未验证` | 明列未重跑旧试点、未核旧根 meta/trace、账单与模型、仓外取证、未作完整 C6/B4 验收、R1 独审、gate/review、合入与推送等边界 |
| `## 自决记录` | 有则逐行写决定、理由和影响，无事项写“无” |
| `## 需要人工复核` | 如实列待人工判断项，无事项写“无” |
| `## 需要决定` | 写“无” |
| `## 经验系统交付检查` | 写采用 OP-006 的对账结果、未采用项及原因（无则写无）、新增情况。kit 未检索 |
| `## 本次发现` | 写“无新增” |

正常交还前只读核对磁盘回执。**最终回答仅输出磁盘回执全文**，逐字节一致，含末尾 LF，不加说明、摘要或围栏，不自行补删换行。遇阻即停，不能把未完成项包装成成功或补造回执。

## Experience

### Search record

2026-12-22 lead 在 R1 新做三源检索，见 rework-r1/logs/suggest-{role,path,tag}.{json,err,exit}。三组 exit 0，includeKit=true，limit=8。operator state=ok（7 条），role 与 path 均无命中，tag「证据」仅命中 operator OP-006。project 无命中。kit state=unavailable，通用经验目录不存在，未检索，不能记作无匹配。仅采纳 OP-006，无拒绝项，无新增，不进账本。日志仅标出处，builder 不访问仓外。

### OP-006 (hit: operator; tag 证据)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: 逐项核对唯一声明的 checks、实际新增和回执变更清单，避免将继承的 READOUT 算入施工。
- Evidence: rework-r1/logs/suggest-tag.json entries[0]，source=operator，id=OP-006。

## Document impact

- Needs update: `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt`
- Note: READOUT 由 S2 继承旧 D 原字节，未改，旧 checks 引用已失效，原任务证据目录只读。采用 OP-006 核对 DOC-01 唯一声明的 R1 checks 与回执清单。CR-12 排除回执自身，实际新增仍计两件，不计 setup。
