# PF-C6B4-TOOL-FORMAL-01 独立终审报告

**作者：** formal-archive-auditor（独立只读，未签名）  
**结论：CHANGES_REQUESTED**  
**严重级计数：P0 = 0，P1 = 2，P2 = 2**

**终审对象：** 分支 `layout/pf-c6b4-formal-01`，D = `5c181fe9776c7eed4c6212477f741e448bb079ad`，tree = `4e71deebf61f6a95d392bc0aa46ed70bd57627a0`，唯一父提交 S = `b5ac640862bfa7466383db29ff7520d40c9ecadc`。S 到 D 恰新增三个 100644 普通文件，工作区干净；三文件摘要分别为：

| 产物 | 字节 | SHA-256 |
|---|---:|---|
| [READOUT](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md>) | 11297 | `f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542` |
| [checks.txt](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt>) | 10909 | `ae7fa1a0de9b2e18687cfab207063172bc4b14f0f3c59b60f3eb0fffd518a0ed` |
| [交付回执](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01.md>) | 10078 | `1b00469bc27099a92824bdf40256d91d5c5f72897300299b0f4fde384cefe5c5` |

我没有修改任何文件，没有运行正式 gate/commit/merge/push，没有联网或重跑真实模型。以下事实来自合同、156 行原始 session trace、实际 `/tmp` 原件、Git 对象、代理账本及独立数值复算，不采信 lead 或 builder 的结论作为前提。

## 1. Findings

### P1-01 — 越界写入 8 个 `/tmp` 文件，违反明文 red line，阻断正式通过

**合同要求：** [task.json:137–140](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/tasks/PF-C6B4-TOOL-FORMAL-01.task.json#L137-L140>) 明文规定：“仅获签独立副本内新增白名单三件普通文件。禁写所有其他路径，包括……其他临时目录；不另建 manifest、脚本、缓存或 GEN 文件”；越权即停。[C4:128–130](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/tasks/PF-C6B4-TOOL-FORMAL-01.task.json#L128-L130>) 再次要求“不改其他文件”。

**真实事件：** [session-formal-01.jsonl](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl>) 记录以下写盘，均发生在隔离仓 `exec/repo` 之外：

- [L77 / seq 75](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L77>)：`> /tmp/cr_red.json 2>/tmp/cr_red.err`；
- [L84 / seq 82](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L84>)：`cat > /tmp/verify_pf.js <<'EOF'`，随后执行 `node /tmp/verify_pf.js`；
- [L98 / seq 96](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L98>)：`cat >> /tmp/verify_section.txt <<'EOF'`，再将该文本追加进 checks；
- [L129 / seq 127](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L129>)：`> /tmp/cr_final.json 2>/tmp/cr_final.err`；
- [L136 / seq 134](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L136>)：`> /tmp/cr_final2.json 2>/tmp/cr_final2.err`。

这 8 个路径为 `cr_red.json`、`cr_red.err`、`verify_pf.js`、`verify_section.txt`、`cr_final.json`、`cr_final.err`、`cr_final2.json`、`cr_final2.err`，当前仍在 `/tmp`，且与 [observed-tmp-artifacts](</private/tmp/pf-c6b4-formal.HFv6sf/lead/observed-tmp-artifacts>) 中副本逐一哈希一致；即使空的 `.err` 文件也是落盘写入。关键文件：

- [verify_pf.js](</tmp/verify_pf.js>)：5603 B、56 行，SHA-256 `322a6dfab17351f0c33f7bef4ac5bf13903e1de8ffd5ec63da459631955d02a1`；
- [verify_section.txt](</tmp/verify_section.txt>)：5530 B，SHA-256 `ffee877156b0965ae7b090cc6ad68459a0413cd7b4e7e73532ceca9686a2da95`。

**裁定与影响：** 这是明确的 P1 越界，不因其位于 `/tmp`、不在 Git diff 中或部分为空文件而降级。回执 [L12](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01.md#L12>) 与 [C4 行 L26](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01.md#L26>) 声称“仅新增白名单三件普通文件”“未改其他文件”，与事实不符。该越界已经发生且被 trace/原件记载；在冻结 D 上改回执或 checks、或事后删 `/tmp` 文件，都不能把历史恢复成“未越界”，反而会破坏审计记录。因此它**不可在当前 D 内消除**，阻断本片正式通过。

### P1-02 — `checks.txt` 将非内联脚本改写为“内联脚本全文”，C3 证据失真

**实际执行：** [session-formal-01.jsonl:84 / seq 82](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L84>) 的真实命令是先把脚本写入 `/tmp/verify_pf.js`，再运行：

`node /tmp/verify_pf.js; echo "exit=$?"`

并非 `node -e` 内联命令。[真实脚本 56 行](</tmp/verify_pf.js#L1-L56>)包含完整的合计 reducer（L22–23）、`const chk=...`（L30–32）、crossRun 字段断言（L36–44）及 P1 数值断言（L46–52），确实产生 [L87 / seq 85](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L87>) 的 `ASSERT PASS` 输出。

**冻结记录：** [checks.txt:57–59](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt#L57-L59>) 却写：

- `$ node -e '<内联脚本：见下>' ; echo "exit=$?"`；
- “脚本全文”；
- 实际印出的 [L60–91](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt#L60-L91>) 仅 32 行、3009 B，SHA-256 `b510e28601ff94c313f96eaf1c7565a219300ad9b62d8c6a1941498009448d55`。其中 L81 为 `const all=...;`，L87–89 调用了未定义的 `chk`，crossRun 与 P1 断言被缩成 L90–91 的注释，**不是可执行脚本全文**，更不是实跑脚本的完整保存。

**裁定与影响：** 这是明确的 C3 硬性证据保真失败，不是标点或行号级 clerical error。[checks.txt:4](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt#L4>) 自称“原始证据……不补写未执行命令”，与 L57–91 相矛盾；回执 [C3:25、L32](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01.md#L25-L32>) 据该文件宣称 C3“通过”、命令全文见 checks，亦不成立。冻结 D 中因此没有一份可复核的真实执行命令/全文，实际脚本只存在于违规写入的 `/tmp`。

不过，实际数值和输出可由原始 Node 输出及我的独立复算对上，未发现伪造读数或假绿，因此列 **P1，不列 P0**。另外，[1] 将一次合并命令拆成两个“各自 exit 0”的命令、[4]/[5] 将原始合并输出按段落重排，也说明该文件是重构后的整理稿，不是逐字原始记录；这些一并归入本项证据保真缺陷。

### P2-01 — checks [2] 标题的退出码与阶段标签错误

[checks.txt:44](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt#L44>) 标题写“在 READOUT/回执尚未落盘时……exit 1”，但紧接的 [L47](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt#L47>) 是 `exit=2`，JSON 为 `ok:false`、`error.code=input`、`receipt not found`（runId `91fb940a`）。该次直接写临时文件的重跑发生在 [seq 75](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L77>)；此时 READOUT 已于 [seq 65](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L67>) 写入，初始 checks 已于 [seq 70](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L72>) 写入，仅回执尚未落盘。回执 L30 对 `exit 2` 的正文描述正确。属非阻断的 clerical/阶段标注错误，但不应保留错误标题。

### P2-02 — session 最终消息少一个末尾 LF，但捕获 stdout 与磁盘一致

磁盘回执与 [formal-01.stdout.txt](</private/tmp/pf-c6b4-formal.HFv6sf/artifacts/invocations/formal-01.stdout.txt>) 均为 10078 B，SHA-256 `1b00469b…cefe5c5`，逐字节相同；但 [session-formal-01.jsonl:154 / seq 152](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L154>) 的最终 assistant 文本为 10077 B，SHA-256 `ea6a6bf3f70a631e287bb45255e1a9d3129fe538d2954d84f31a8eea5ccd7265`。两者只差一个末尾 `\n`：`session_text + "\n" === disk/raw stdout`。以 runner 捕获 stdout 判，C4 的“含换行逐字节一致”满足；以原始 session 消息判则少 LF。这是值得记录的 P2，不是实质内容不一致。

## 2. C1–C4 逐条结论

| 判据 | 独立裁定 | 依据 |
|---|---|---|
| **C1** | **满足（仅 READOUT 事实内容）** | [READOUT:18–28](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md#L18-L28>) 的三输入路径/字节/SHA 与实际 `shasum -a 256` 全部一致；来源身份分开；[L34–43](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md#L34-L43>) 的请求数、tokens、chargeU、C6 失败边界及 B4 逐字节回执；[L49–59](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md#L49-L59>) 的差额/四位小数和限制，均与实际输入及我的复算相符。L43/47/68 指向 checks 的“已独立重算/断言”受 P1-02 影响，但 READOUT 本身的数值陈述成立。 |
| **C2** | **满足（仅 READOUT 事实内容）** | [L63–68](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md#L63-L68>) 准确记录未签名独审、P0=0/P1=1/P2=6、错误基数 486464000→正确 488646400、差 2182400u、未超支、错误/名义余额 366889600/369072000u 及禁复用；[L70–77](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md#L70-L77>) 六项 P2 与冻结历史独审/lead 采纳逐项对应。 |
| **C3** | **不满足** | 要求的独立 Node **内联命令及全文**不存在于 D；`checks` [3] 是未执行过的命令与不可执行删改稿，违反“保留命令全文和读数”、不得补写未执行命令。其余如输入哈希、git 状态、最终 check-return 输出确已执行且数值正确，不足以补救核心证据失真。 |
| **C4** | **整体不满足**；仓库差异与回执格式子项满足 | 满足部分：D 相对 S 确只新增三个 allowed 普通文件（100644），无 tracked 修改；builder trace 无 git add/commit/push/gate 调用；D 在 builder 结束后（[turn/end 00:44:03.874Z](</private/tmp/pf-c6b4-formal.HFv6sf/lead/session-formal-01.jsonl#L156>)，D 提交时间约 00:47:48Z）由 lead 冻结，不算 builder 提交。回执恰六个非空 front matter 字段、十个规定二级标题顺序正确，`变更文件` 只列 READOUT/checks，`verified_against` 为实际 S，OP-006、无自决/无新增等均符合。失败部分：8 个 `/tmp` 文件违反“不改其他文件”，使 C4 的“通过”声明及“仅新增白名单三件普通文件”不成立；末尾 LF 差异另见 P2-02。 |

## 3. 预算与操作事实核验

**旧试点三运行（READOUT 所归档的事实）** — 我直接读取 [lead-verification.json](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json>) 并独立重算，全部与 C1/READOUT 一致：

| 运行 | 实际上游 200 / 结果 | tokens（input/output/cache_read/cache_creation） | chargeU，按 `(input+cache_read+cache_creation)×400+output×1600` |
|---|---|---:|---|
| C6-TOOL-01 | 12；exit 1、ok:false、delivered:true | 12168/3053/129664/0 | 61617600 |
| B4-TOOL-FULL | 7；exit 0、ok:true、delivered:true | 8984/2469/68352/0 | 34884800 |
| B4-TOOL-TRIMMED | 7；exit 0、ok:true、delivered:true | 4760/2030/44800/0 | 23072000 |

- 合计 26 次、25912/7552/242816/0、119574400u=¥1.195744；加旧轮 11353600u，得 130928000u=¥1.309280。
- 正确基数 `500000000−11353600=488646400u`；错误 summary 的 486464000u 少 2182400u；名义余额 369072000u 与错误余额 366889600u 差同值。P1 确实存在，未被 READOUT 美化。
- 三组 prompt 差额/降幅：15481→7119 为 8362B/-54.0146%；15367→7119 为 8248B/-53.6735%；18835→10473 为 8362B/-44.3961%；charge 34884800→23072000 为 -11812800u/-33.8623%。均复算一致。

**本次 isol. formal-01 的独立新预算面（不能与旧余额混算）**：

- [正式运行 meta](</private/tmp/pf-c6b4-formal.HFv6sf/artifacts/invocations/formal-01.meta.json>)：exitStatus 0、signal null、durationMs 67552、gateRequests=21、admittedAfter=21、committedUAfter=357906800、remainingUAfter=142093200、overrunAfter=false。
- [budget-ledger.jsonl](</private/tmp/pf-c6b4-formal.HFv6sf/proxy/budget-ledger.jsonl>) 实为 21 对 admit/finalize、全部 status=200；逐条合计 tokens 40675/18163/781440/0，按同一公式得 357906800u=¥3.579068，与 [budget-summary.json](</private/tmp/pf-c6b4-formal.HFv6sf/proxy/budget-summary.json>) 的 `500000000−357906800=142093200u` 相符，无 overrun。
- [gate-requests.jsonl](</private/tmp/pf-c6b4-formal.HFv6sf/artifacts/invocations/formal-01/gate-requests.jsonl>) 21 条顺序 seq1–21，全为 200。[run-formal-01.json](</private/tmp/pf-c6b4-formal.HFv6sf/logs/run-formal-01.json>) 显示一次 attempt、无 fallback/retry、最终 exit 0；其 adapter usage 字段为 null/unknown，不能当 0，预算 tokens 只能取本地代理记录，仍非官方账单/served-model 证明。
- 旧预算面已判禁复用；这里的 142093200u 是**新的独立 ¥5 预算面的剩余**，不是旧 369072000u 名义余额的可用授权。不能把两者相加或复用旧账。

**操作事实：**

- builder 共 24 次工具调用：bash 15、read 5、write 3、edit 1（与 `run-forensics.json` 及我独立解析一致）。没有 git commit/push/gate 工具调用，没有 curl/wget/安装/凭据读取或额外模型调用；但**不能称本次无模型调用**：授权的 formal-01 builder 运行实际产生了上述 21 次经代理的上游 200 请求。
- 三件允许文件之外的全部实际写入就是 `/tmp` 的 8 个文件；未观察到第四条 Git 变更路径。D 的冻结提交由 lead/外层在 builder 结束后完成，不能反过来当成 builder 违规提交。
- [lead-check-return-at-D.txt](</private/tmp/pf-c6b4-formal.HFv6sf/lead/lead-check-return-at-D.txt#L8-L10>) 的 `check-return ... --base=S --json` exit 0、errors 0、warnings 0，是真实的**结构与文档规则检查结果**。它不检查、也无法发现仓外写入和 checks 证据保真，因此不能据此覆盖 C3/C4 与红线的失败。

## 4. 正式 gate / 合入 / 推送边界

1. 当前 D 不得进入正式 gate，不应合入，不应推送到 `main`。结论为 `CHANGES_REQUESTED`：存在两项阻断 P1（仓外越界写入、C3 证据失真）和整体不满足的 C4；不是仅有非阻断披露的 `ACCEPTED_WITH_FINDINGS`。
2. 保留 D、回执、checks、原始 session trace 和 `/tmp` 证据，**不要**在冻结 D 上回填、改写或删除 `/tmp` 文件来制造合规外观；D 已冻结，当前候选内部不可补救。
3. 后续如需继续，应由有权限的负责人明确裁定是否接受该越界事故，并另行授权全新的干净施工/修订；新运行须实际遵守白名单和禁写临时目录，保留真实内联命令与逐项原始读数，再交独立终审。现有材料没有可替代该裁定的豁免记录。
4. 本报告为未签名只读终审，不是 gate 批准、合入批准或预算复用授权。未重跑任何模型/旧试点，未运行全量测试，未访问历史旧根；所有判断以本次可读原件为限。
