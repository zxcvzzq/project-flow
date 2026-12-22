# 独立只读审计报告：真实 DeepSeek Flash 工具型 C6/B4 小试点

**AUDIT VERDICT: ACCEPTED_WITH_FINDINGS**

> 作者：`tool-pilot-auditor`，独立只读审计子会话。本文为 **unsigned independent audit**，不附数字签名。审计期间未访问外部网络、未调用模型、未修改文件、未执行 commit/push/gate，也未重跑试点。

## 1. 审计范围与总结论

审计对象是隔离根目录 `/private/tmp/pf-c6b4-tools.3xzjKV` 内的三次真实执行及其本地证据；主仓 `/Applications/My_everything/dsh/project-flow` 仅作只读核验；旧根 `/private/tmp/pf-c6b4-live.UbE3F1` 仅用于核对上一试点已记金额。

**在“单次、小样本、本地可观察证据”的范围内，可以接受以下结论：**

- 本根内可见三次新 DSH 会话、三次 PF runner 执行，对应 26 次经本地代理记入预算账本的上游请求；未发现重试、fallback 或额外模型调用。这个判断以根内 `meta`、`result`、会话 trace、gate 日志和代理总账为限，不是全主机或供应商侧的绝对证明。
- C6 的 **runner 明确失败：exit 1、`ok:false`、`delivered:true`、`exhausted:true`**。但它在本地磁盘留下了 91 行、3530 字节的交付回执和一行目标文档修改，独立复核通过。因此它**足以作为“隔离工具路径能产出可查验 artifact，但 run-level 未完成”的 pilot 证据**；不能写成整次运行成功，也不能当作正式 C6 验收。
- B4 两臂均 exit 0、`ok:true`、`delivered:true`，同任务、同基线、同验收判据，均完成一行文档链接修改，B4 的 raw stdout 与磁盘回执逐字节一致。结果只是**一个极小文档任务上的单样例**，不是通用 prompt 优化，也不是稳定省钱或模型优劣的证明。
- 本地账本实际记录金额和两轮合计正确：本轮 **119,574,400u = 1.195744 元**；加旧试点 **11,353,600u**，合计 **130,928,000u = 1.309280 元 < 500,000,000u = 5 元**。但预算新基线本身有一处算术不一致，见 P1；它使授权余额更小而不是更大，未造成本轮超支，也不改变上述已发生金额，但在再次复用该预算字段前必须修正。

**没有 P0 finding。**

## 2. Findings

### P1（必须修复后再复用预算面）— 新预算基数与大额减法不一致

- 旧根 [budget-summary.json](/private/tmp/pf-c6b4-live.UbE3F1/proxy/budget-summary.json) 实测：`budgetU=500000000`、`committedU=11353600`、`remainingU=488646400`；旧 [budget-ledger.jsonl](/private/tmp/pf-c6b4-live.UbE3F1/proxy/budget-ledger.jsonl) 的 5 对 admit/finalize 合计同为 `11,353,600u`。
- 新根 [budget-summary.final.json](/private/tmp/pf-c6b4-tools.3xzjKV/evidence/budget-summary.final.json) 和新根代理账本副本均为 `budgetU=486,464,000`。新根 [budget-proxy.cjs](/private/tmp/pf-c6b4-tools.3xzjKV/proxy/budget-proxy.cjs) 的 `EXPECTED_BUDGET_U` 也是 `486464000n`，注释称其为原 5 元上限扣除 `11,353,600u` 后的余额。
- 正确减法应为 **500,000,000 − 11,353,600 = 488,646,400u**。新代码实际少了 **2,182,400u = 0.021824 元**。这是保守地缩小授权额度，不是夸大额度；原账本内没有找到能解释这 2,182,400u 的第三笔记录。
- 因此，新 summary 的 `remainingU=366,889,600u` 是相对错误基数 `486,464,000u` 的余额；按原始 5 元上限和实际本地已记金额，累计剩余应为 **369,072,000u = 3.690720 元**，相差仍是 **2,182,400u**。
- **影响边界：** 26 次实际请求的 `chargeU` 重算全部正确，实际合计 `119,574,400u` 小于原总上限；超支为否。不得把 `budgetU=486,464,000` 或“准确扣除旧试点后的余额”当作已核对成立的算术关系。应先修正未来复用配置中的基数、注释和派生 summary，再做后续试点；无需为此重跑或改写已封存的本次执行证据。

### P2（非阻塞观察与披露；不阻断本轮窄口径试点，但不应被静默省略）

1. **B4 两臂不是完全同构输入。** full 经标准 stdin 派单，实际 served base 为 `15,481B`，相对归档相对路径 prompt 注入两处绝对路径，增加 `114B`；trimmed 经外部 `--prompt-file`，基础 prompt 为 `7,119B`，由归档相对路径版制作。headline reduction 以实际 served base 计；按归档相对路径归一后的 `53.6735%` 也已披露。两臂模型名、工具数、预算门控机制、验收判据和 V2 note 相同，但输入注入方式和投递机制不同，分析时应保留这一区别。
2. **trimmed prompt 是任务特定的人工确定性裁剪，不是通用优化器。** 独立审阅 [make-trimmed-prompt.mjs](/private/tmp/pf-c6b4-tools.3xzjKV/scripts/make-trimmed-prompt.mjs)：保留验收 C1–C4、必读材料、Experience、输出 schema、交付和检查，删减角色 playbook、重复 work items、模板性内容，并新增三条 condensed Role boundary。其输出已有固定哈希，规则可复算；但脚本硬编码根路径、固定读取 B4 归档，并用 `wx` 防止覆盖。复现需要在复制环境/临时目录进行，不能原位重跑；结论仅适用于这道小型文档链接题，不能说明任意任务都保持质量。
3. **C6 使用 V1 note，B4 使用 V2 note。** 两者 note 变更发生在 C6 后，C6 的 prompt 快照及 V1/V2 快照均保留，事件可解释；但现行包装器只读当前 note，不能仅靠现行 wrapper 逐字节重建 C6 历史注入。**C6 与 B4 不能互为性能对照。**
4. **每个 run 的 `dsh-home` 都拷贝了旧试点 sessions。** 基础 `dsh-tool-home` 含旧根 5 个旧 session 及对应投影缓存；三个 run 的 home 也保留这些拷贝。已核三条新 trace 的 session ID、cwd 各自独立，trace 文本对旧根路径的引用数为 0，工具调用也未读取旧 session；因此没有观察到旧会话复用或泄漏，但运行目录并非干净 home，后续试点宜清理，不能把“带旧拷贝的 home”称为严格隔离。
5. **这是观察到的工具行为，不是 OS 级隔离证明。** 包装器自身会读取 `/Users/zhuzhaoqi/.dsh/.env` 的 `DEEPSEEK_API_KEY`，并注入子 DSH 环境；这是为上游认证服务的正常行为，`meta.keyStoredInMeta=false`。三条 trace 中实际工具调用只读工作 repo 内文件或做本地 git/校验命令，未发现读取凭据、访问旧根、外部联网、越界写入；但 HTTP(S)_PROXY、本地 gate 和 `workspace-write` 都属于应用层约束，不能据此声称模型在恶意尝试下也无法联网或读取凭据。
6. **金额与耗时是本地观察值。** `usage` 是本地代理从上游响应 SSE 中解析并汇总的 tokens，不是官方账单；`billingAuthoritative=false`。本地计价把 input、cache_read、cache_creation 一律按 400u/token、output 按 1600u/token 计，相当于 `200u/800u` 单价再乘 2，且未给缓存读折扣，比 summary 标称的 cacheHit 4 fen/1M 更保守。不能把 `119,574,400u` 当实付，不能把本地估算费用称为已收到的供应商发票；也不能仅凭两次元数据耗时宣称速度提升。

## 3. 逐项核验结果

### 3.1 三次执行、C6 的 exit 1 与 B4 两臂

| 项目 | C6-TOOL-01 | B4-TOOL-FULL | B4-TOOL-TRIMMED |
|---|---:|---:|---:|
| runner exit / result | **1**；`ok:false`, `delivered:true`, `exhausted:true` | 0；`ok:true`, `delivered:true` | 0；`ok:true`, `delivered:true` |
| meta 请求数 | 12 上游 200；第 13 次本地 429 | 7 上游 200 | 7 上游 200 |
| trace | 13 steps，12 assistant，14 次工具调用：read 4 / bash 5 / edit 4 / write 1 | 7 steps，7 assistant，8 次工具调用：read 3 / bash 3 / edit 1 / write 1 | 7 steps，7 assistant，7 次工具调用：read 2 / bash 3 / edit 1 / write 1 |
| raw stdout | 89B，仅进度句，**不等于**回执 | 2687B，与回执**逐字节相同** | 2585B，与回执**逐字节相同** |
| 磁盘回执 | 3530B，91 行；独立检查通过 | 2687B；独立检查通过 | 2585B；独立检查通过 |
| 模型侧请求参数 | 12 次均 `deepseek-v4-flash`、`maxTokens=4096`、`stream=true`、12 tools | 同上 | 同上 |

C6 的关键事实是：它实际把 `docs/guides/connect.md` 的一处纯文本引用改成了 Markdown 链接，并在磁盘写出回执；它的第 13 次请求在自设的每 run 12 次上限处由本地 gate 返回 `429 RATE_LIMIT per-run request cap reached`，不是供应商配额失败。trace 最后没有最终总结，raw stdout 的 89B 只是此前进度句；因此**不能把 C6 的 check-return 通过当成 runner 已成功**。它足以支持“隔离工具链路实际能读写 repo、完成目标改动并产出可用回执”的有限结论，但不能支持“完整 C6 已验收”。

C6 `result.selection` 显示唯一候选 DSH 包装器、chance 1、weighted 策略；三个 `result.attempts` 长度均为 1，无 fallback，无第二 attempt。B4 两臂同一 `PILOT-TOOL-B4-01`、同一基线提交，目标都是 `docs/guides/faq.md` 的一行链接替换，diff 统计均 `1 insertion / 1 deletion`，两臂目标 diff 逐字节相同；full 与 trimmed 均 `check-return` 通过且都留下修改前 exit 1 的失败证据及修改后 exit 0 的证据（先红后绿）。

### 3.2 B4 精确对照数字

- 实际 served prompt base：full **15,481B** → trimmed **7,119B**，减少 **8,362B，54.0146%**。
- 按归档相对路径归一：full **15,367B** → trimmed **7,119B**，减少 **8,248B，53.6735%**。
- 加同一渲染 V2 note 后的总 prompt：full **18,835B** → trimmed **10,473B**，减少 **8,362B，44.3961%**。
- 本地保守估算：full **34,884,800u** → trimmed **23,072,000u**，减少 **11,812,800u，33.8623%**。
- 代理汇总 tokens（`input / output / cache_read / cache_creation`）：full **8,984 / 2,469 / 68,352 / 0**；trimmed **4,760 / 2,030 / 44,800 / 0**。这些是本地响应 usage 汇总，不是官方账单。
- meta 耗时：full **10,718ms**，trimmed **8,547ms**；仅单次观察。
- 回执：full **2,687B**；trimmed **2,585B**，少 102B；两者 raw stdout 均与各自磁盘回执逐字节一致。

### 3.3 预算、请求计数与时间线

独立按每次 admit/finalize 的 ID 重算，而非只信汇总：

| 范围 | 上游请求 | input | output | cache_read | cache_creation | 本地 `chargeU` |
|---|---:|---:|---:|---:|---:|---:|
| C6 | 12 | 12,168 | 3,053 | 129,664 | 0 | 61,617,600 |
| B4 full | 7 | 8,984 | 2,469 | 68,352 | 0 | 34,884,800 |
| B4 trimmed | 7 | 4,760 | 2,030 | 44,800 | 0 | 23,072,000 |
| **合计** | **26** | **25,912** | **7,552** | **242,816** | **0** | **119,574,400** |

- 账本共 52 行：**26 admit + 26 finalize**；ID 一一配对，全部 finalize `status=200`、`stopSeen=true`、`outcome=usage_settled_local_upper_estimate`、`overrun=false`、held 余额 0；每条 `chargeU=(input+cache_read+cache_creation)*400+output*1600` 重算一致。summary 为 `admitted=26, finalized=26, rejected=0, outstandingReservedU=0, heldWorstCase=0, overrun=false`。
- gate 日志：C6 13 行（12 request + 1 local_reject），双 B4 各 7 行 request；26 个 request 均 status 200，`model=deepseek-v4-flash`、`maxTokens=4096`、`stream=true`、`toolsCount=12`。每 run 首请求 `hasToolResult=false`，之后分别为 11/6/6 条含 tool_result。
- 真实代理 stdout 共 53 行：1 条 listening、26 admitted、26 finalized，均与账本计数相符；stderr 0 字节。代理时间线完整包住三个 run（C6 23:45:40–23:45:56Z、full 23:48:28–23:48:39Z、trim 23:48:48–23:48:57Z），没有重叠重跑迹象。
- 冻结副本与代理工作副本的 ledger、summary **逐字节相同**；本轮账本 `119,574,400u` 加旧试点实测账本 `11,353,600u`，实际累计 `130,928,000u=1.309280 元`，小于原 5 元上限。P1 只影响新预算基数/余额字段，不影响这个由两本账直接相加的事实。

### 3.4 独立执行的命令、退出码和只读检查

以下均为审计方只读重跑或解析的结果：

- 三次 `git -C runs/<label>/repo rev-parse HEAD` → exit 0，均为 `0ee832cd49705c4d06a2c0ab175671b1243133fc`。`git status --short --untracked-files=all` → exit 0，各自仅有目标文档 `M` 和对应的未跟踪交付回执；`git diff --numstat` 只有 `1/1` 一行改动；`git diff --check` → 全部 exit 0、无输出。
- `node scripts/verify-guide.mjs connect`（C6）→ exit 0、PASS；`node scripts/verify-guide.mjs faq`（两 B4）→ 均 exit 0、PASS。verify-guide 是 fixture 内固定期望的校验，不是通用链接检查。
- 用主仓当前只读 CLI 分别执行 `node src/cli.ts check-return --task=... --receipt=... --repo=runs/<label>/repo --base=0ee832c... --json`：C6、B4 full、B4 trimmed **均 exit 0、`ok:true`、`errors:0`、`warnings:0`**。这是磁盘状态校验；不会改变 C6 runner 的 exit 1。
- 独立解析三条 trace：工具调用全部为上述 read/bash/edit/write；读取与命令限制在各自 run repo（fixture 脚本、任务包、目标文档和回执）；写入只有目标文档和交付回执，未发现写 task、script、reference、kit、主仓、commit/push/gate，未发现 curl/wget/网络客户端或读取 `.env`/凭据。无 tool result 标为 `isError=true`；中间 `verify-guide`/`check-return` 的预期失败由 bash 返回 exit 1 记录，随后修复。
- 审计时 `lsof -nP -iTCP:59356 -sTCP:LISTEN` → exit 1、无输出；未见该端口在监听，与真实代理最后 finalized 时间和已停止状态相符。
- 主仓 `git rev-parse HEAD` → exit 0 为 `8f407ca126759aa7aa967fe6e1c89d163f10081e`；`git status --short` 仅既存未跟踪 `.models.json.pf-route-backup-1797871168610-6678c6c3`。未发现任何正式 C6/B4 gate、merge、push 或验收记录；三个运行都在隔离目录中。

### 3.5 已独立核验的哈希与一致性

以下均为 SHA-256；`meta` 的 `promptBaseSha256`、`promptSha256`、stdout 字节数与 trace 记录均重新计算对齐：

| 对象 | C6-TOOL-01 | B4-TOOL-FULL | B4-TOOL-TRIMMED |
|---|---|---|---|
| prompt base | `b56c5d11bb6f82d18f9194ecebf29316f811444ad5a90f241b31ce2fc0fd9e59` | `ebceed92afea390f0cb5cdf9ecf31789931e41c945ca1f0bf6b25dec967a23c1` | `f007dd93ce6cd420ff5dd0f8ad6e44f239c91934e916eba56c229e2f17ac4264` |
| prompt | `df790a31214518abdf0a46adb3f0b307b214e85b296e84c2a49c3c85383c53a4` | `b9a187939d9bb099ace538bb20d5f85e57a9b8c0f393419e43caedb7c7a04de0` | `559be12ded3b398c0db2084133edda3c0bd2838592bbb4f1a11f8e3faf881b40` |
| raw stdout | `361abff562486d90238b7310834f7e1714ea41de28ed051fe7c32cc42979647c` | `51e8b1042b14f8d1eb6f19928c599ab2a39b93926aed90b2de25ef3398fed119` | `f90442bb2904347e48f99b024e664176a7426cb93ce9d12dd936763b0b415babc` |
| 磁盘回执 | `532772f9231fa89a623fa64b818bc5034b84989b39bed5d82069ded35af6500e` | 同 raw stdout | 同 raw stdout |
| meta | `20b317002a484476a86fecf5deadb0fcc7ceaff22036fa11553f1a6b48bf358a` | `6c9bd2e47867a2e8c6754093184a66238fb48bdf3d8f27148d2661a1e9d86d4d` | `45604111db13603852135b2cc72ddac85bd517f8d826cfb0e23d2e2ad62eab11` |
| result | `fa1bd6c65ac612ed08853c21788034a2fe0bab89d297815f4eb573367dafb47e` | `312171c31df7594078870a6454260bd7b8968c29512e55aff9eb18376cfd5674` | `1db3bcad8a519b5da40210fbba0e68b5d2f9982a39d9320cc8fabfd617be73b2` |
| gate-requests | `bbd63f8cc6edfc5c7c99bb99d10101ae5a276524a449687a30ba1d9e51bd8f87` | `749a112884fe2c499fc3695fc4116d5c3f63bf6baf523388f37babc1772871f0` | `9b14ece6b53f47497ead908ccd24d50bf76da59ac4b2f0ec48a287ca2b29c258` |
| session trace | `e9d92ad0491570f42bc12d8c587bdaf5a44415a8b08052be301d5b61ad01b184` | `b0705e33c2ca196a235d6d326099a169b438115c6deb74ceeebfd9cfa314491c` | `683de617d29e6dd437b54758a92dfcd4b55c113683177f5a60b8c903c379947f` |

冻结 [budget-ledger.final.jsonl](/private/tmp/pf-c6b4-tools.3xzjKV/evidence/budget-ledger.final.jsonl) 与代理工作副本 SHA-256 均为 `c5057749f77dcf3de1bfd4c36bc10acf4c23f2d57f0305f69402fabefbf96021`；冻结 [budget-summary.final.json](/private/tmp/pf-c6b4-tools.3xzjKV/evidence/budget-summary.final.json) 与代理副本均为 `689dffc769a7d1742e68da9f546311b0e277908258c8cacb1d6fb194108641bd`。三份 `budget-ledger-delta.jsonl` 分别逐字节等于最终总账按 24/14/14 行切出的对应段，before/after 的 admitted 和 committed 首尾衔接：`0→12→19→26`、`0→61,617,600→96,502,400→119,574,400u`。C6/B4 的 V1/V2 note 快照、渲染 note 哈希和 prompt 拼接已核对；V2 渲染后两 B4 prompt 使用同一 note，C6 记录的是当时 V1 note。

## 4. 限制、未验证及不可外推事项

1. **没有官方账单、官方最终 usage 对账或独立 served-model 证明。** 模型字段和 usage 是本地请求记录/代理转发响应所得；本地估算费用不是实付，不能据此确认供应商最终计费、模型路由保证或缓存成本。
2. **“只有三次新模型启动、无隐藏调用”仅在本根可审计材料内成立。** 根内可见三份真实 `meta/result/exit`、三个新 session、从零累计到 26 的账本及完整代理日志；存在前期 dry-run/mock/selftest 产物，但不在本次 26 次真实上游请求的账本路径中。本次没有对主机其他目录、供应商云端或整个操作系统做审计，不能排除根外活动，也不能把本地 32 次总请求上限当作硬性外部保证。
3. **安全结论是“观察到的调用合规”，不是强制隔离保证。** 未做对抗性提示注入或恶意工具尝试；包装器读取凭据、子进程继承 key、带旧 sessions 的 DSH home、非 OS 沙箱的 HTTP 代理，都不满足“凭据不可达、联网被内核强制拒绝、全局文件隔离”的强表述。
4. **C6 不完整。** exit 1 是实际 runner 结果，独立 check-return exit 0 仅证明当时磁盘回执和改动处于可用状态；C6 的记录不能升级为成功完成或正式 C6 验收。该 pilot 可确认的是“工具路径可产出并留下可用 artifact”的存在性，而非完整任务稳定性。
5. **B4 只有一对样本且任务极小。** 两臂相同任务、相同基线和同 V2 note，保留的验收判据未删减，但 trimmed 是人工选定压缩，且 full 有额外绝对路径注入。不能外推为一般提示压缩的稳定质量保持、通用省钱比例、速度提升、模型优劣、生产路由或正式 B4 验收；需更多任务、更多样本和正式账单/验收流程才能作这些判断。
6. **未重跑模型、未重跑证据生成器。** 审计独立解析了 [lead-verification.json](/private/tmp/pf-c6b4-tools.3xzjKV/evidence/lead-verification.json) 及生成脚本，并把关键值与自己的重算对齐；其 `assertionsPassed=231` 仅是自检计数，不作为独立证明，且未发现/覆盖上述 P1 的预算基数减法错误。未对旧试点作重新验收；仅只读读取其已采纳 summary/ledger 的金额和原上限。
