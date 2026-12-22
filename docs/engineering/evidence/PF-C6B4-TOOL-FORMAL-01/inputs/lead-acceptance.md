# Lead 采纳回执：PF-C6/B4 真实 DeepSeek Flash 工具型隔离试点

日期：2026-12-22（Asia/Shanghai）  
范围：只验收本轮**隔离、小样本、工具型试点**。  
**结论：ACCEPTED_WITH_FINDINGS（仅隔离试点记录）。不是正式 C6/B4 验收，不是 gate，不授权再调用、合入、推送或发布。**

## 1. 本轮做了什么，边界在哪里

- 主仓 `/Applications/My_everything/dsh/project-flow` 只读；审计结束核得 HEAD=`8f407ca126759aa7aa967fe6e1c89d163f10081e`，工作区仅有既有未跟踪文件 `.models.json.pf-route-backup-1797871168610-6678c6c3`。本轮未修改主仓实现、任务、配置或原件，未运行正式 gate、merge、push，未重做旧试点或校准。旧校准仍永久 HELD；本轮未触碰校准。
- 隔离根 `/private/tmp/pf-c6b4-tools.3xzjKV`。上一轮已采纳的无工具试点 `/private/tmp/pf-c6b4-live.UbE3F1` 仅只读用于历史账本汇总。本轮另起 **3 次工具型模型启动**，共 **26 次实际上游请求**：C6 自动派工 1 次，B4 对照 2 次；没有重试、fallback 或额外模型调用（此判断限于本隔离根可审计材料）。
- 两个任务都是隔离夹具中的单行 Markdown 相对链接修复：C6 用 `docs/guides/connect.md`，B4 用 `docs/guides/faq.md`；fixture 自带固定期望校验 `scripts/verify-guide.mjs`。任务包明确披露未派发三源经验检索、未注入候选，不主张三源无命中。
- 三个阶段均为 headless DSH、只把请求发给本机 per-run gate，再经预算代理到 `https://api.deepseek.com/anthropic/v1/messages`。记录的上游请求参数为 `model=deepseek-v4-flash`、`max_tokens=4096`、`stream=true`、12 tools；DSH 配置 `retryPolicy.maxRetries=0`，外层每次仅一次 PF attempt。工具仅 read/bash/edit/write，写入限于各自隔离 repo 的目标文档和回执。
- 预算/耗时/用量是本地账本和代理记录，非官方账单或独立 served-model 证据。代理在冻结前已停止；`59356` 无监听；本轮后没有任何新的真实模型调用。

## 2. 三次运行的事实（不以 delivered 代替 runner 成功）

| 运行 | 派工方式 | runner | 上游请求 | 工具调用 | raw stdout → 磁盘回执 | 本地 tokens：input/output/cache_read/cache_creation | 本地保守 chargeU |
|---|---|---|---:|---:|---|---|---:|
| C6-TOOL-01 | 省略 `--profile`，隔离 `roles.builder=builder` 自动选择唯一 DSFlash 候选 | **exit 1, ok:false, delivered:true** | 12 次 200；第 13 次本地 429 RATE_LIMIT | 13 steps，14 次（read4/bash5/edit4/write1） | 89B 进度句，**不是回执** → 3530B 有效磁盘回执 | 12,168 / 3,053 / 129,664 / 0 | 61,617,600 |
| B4-TOOL-FULL | 隔离 `b4-full-prompt`，stdin 送标准全量 prompt | exit 0, ok:true, delivered:true | 7 次 200 | 7 steps，8 次（read3/bash3/edit1/write1） | 2687B → 2687B，逐字节相同 | 8,984 / 2,469 / 68,352 / 0 | 34,884,800 |
| B4-TOOL-TRIMMED | 隔离 `b4-trimmed-prompt`，`--prompt-file` 送人工确定性裁剪 prompt | exit 0, ok:true, delivered:true | 7 次 200 | 7 steps，7 次（read2/bash3/edit1/write1） | 2585B → 2585B，逐字节相同 | 4,760 / 2,030 / 44,800 / 0 | 23,072,000 |

1u=1e-8 元；本地保守计费公式为 `(input+cache_read+cache_creation)*400 + output*1600`，未给缓存读折扣并含 2 倍安全系数。本轮合计 25,912 input、7,552 output、242,816 cache_read、0 cache_creation，**119,574,400u=¥1.195744**。旧试点本地已记 11,353,600u=¥0.113536；两轮直接相加 **130,928,000u=¥1.309280 < 原总额 ¥5**。这是保守预算估算，不是供应商发票、实付或官方最终 usage。

### 2.1 C6：只能采纳为“工具路径留下可用产物”，不能采纳为整次运行成功

- 实际模型轨迹：读任务/目标/校验脚本 → 修改前运行校验 red(exit1) → 改唯一一行 → 修改后 green(exit0)、`git diff --check` exit0、读回和写回执 → 运行 `flow check-return`、几次修订回执/自检。目标确实由 `docs/guides/connect.md` 第 5 行行内代码改成 `[reference/retry.md](../reference/retry.md)` 链接；只有该目标文件一行变化，另新增回执。
- 第 13 次请求触发的是 lead 设置的**每个 run 最多 12 次上游请求的本地闸**，返回 RATE_LIMIT/429 `per-run request cap reached`，不是供应商配额失败。trace 以 error 结束，没有最终回答；raw stdout 的 89B 与磁盘 3530B 回执不一致。没有重跑。
- 磁盘上 91 行回执经 lead 和独立审计方只读复核：`verify-guide connect` exit0/PASS、`git diff --check` exit0、`git check-return --repo=<run repo> --base=0ee832... --json` exit0且 ok:true/errors0/warnings0；变更仅目标文档和回执。`delivered:true` 只表示 PF runner 封存了符合契约的磁盘回执，**不覆盖 exit1/ok:false/exhausted:true**。C6 只作为有限存在性证据，不是完整 C6 验收，不能宣传为“模型成功结束”。

### 2.2 B4：单任务单对样本的可复核对照

- 两臂同任务包 `PILOT-TOOL-B4-01`、同基线0ee832cd49705c4d06a2c0ab175671b1243133fc、同判据、同 V2 transport note，均实际先运行校验得 red exit1，再改 `docs/guides/faq.md` 一行，后运行 green exit0、`git diff --check` exit0，再写回执并 check-return。两臂目标 diff 逐字节相同，均仅目标文档1行+回执；各自磁盘回执与 raw stdout 逐字节一致。
- **关键数字**：实际注入的基础 prompt 15,481B→7,119B，少8,362B（**-54.0146%**）；若按相同相对路径归档格式归一（full的归档源15,367B），少8,248B（**-53.6735%**）。追加同一个实际渲染 V2 note 后总 prompt 18,835B→10,473B，少8,362B（-44.3961%）。
- **本地保守估算**：¥0.348848→¥0.230720，少11,812,800u=¥0.118128（**-33.8623%**）。实际代理 usage tokens：full 8,984 input/2,469 output/68,352 cache_read；trimmed 4,760 input/2,030 output/44,800 cache_read；cache_creation均为0。meta耗时10,718ms→8,547ms；回执2687B→2585B（少102B）。不使用耗时差声称速度提升。
- **限制必须原样保留**：这仅是一道很小、确定性文档链接题的一对观察样本。trimmed是人工选定、脚本固定读取归档的任务特定压缩（保留判据、交付契约、必读、经验段、输出schema；删重复角色playbook/模板并压缩边界），不是通用优化器。full经stdin且实际 served base多两处自动注入的绝对任务路径114B；trimmed经`--prompt-file`且基于归档相对路径版。故不能外推通用省钱比例、稳定质量保持、模型或被裁经验优劣、生产路由或正式B4验收。

## 3. 独立只读审计与 lead 对 findings 的裁定

独立审计员 `tool-pilot-auditor` 完成只读审计，未重跑模型、未改文件；原文：
[独立只读审计报告](/private/tmp/pf-c6b4-tools.3xzjKV/evidence/INDEPENDENT-AUDIT-PF-C6-B4-TOOL-PILOT.md)（117行，18,948B，SHA-256 `084e3f5d8a9f8fa5b58db431ac55038903f0cecb56a2efc2e8eb9084291e7ee6`）。
**Verdict: ACCEPTED_WITH_FINDINGS；P0=0，P1=1，另有6项P2非阻塞披露。** Lead 采纳其独立结论，并作如下裁定：

### P1（必须记录并禁止复用的错误）：新预算基数算少，不是超支

- Lead 根[proxy/budget-proxy.cjs](/private/tmp/pf-c6b4-tools.3xzjKV/proxy/budget-proxy.cjs) 把本轮可用额度错写成 `486,464,000u`；原总授权500,000,000u减旧试点已记11,353,600u应为 **488,646,400u**。少算 **2,182,400u=¥0.021824**；冻结[budget-summary.final.json](/private/tmp/pf-c6b4-tools.3xzjKV/evidence/budget-summary.final.json) 的remainingU=366,889,600u也继承了该基数。
- 26次实际请求的每条本地计费重算一致且合计119,574,400u；两轮实际本地计费合计130,928,000u，仍低于原500,000,000u。**没有超授权，错误只收紧了闸而不是放宽。** 按原始授权和两本账直接相加，未来可参考的余额为 **369,072,000u=¥3.690720**；不把错误summary中的remaining当权威。
- **裁定**：该错误由lead编排计算造成；审计及时抓出。它不改变已经发生且可核的三次运行产物、请求数或实际估算总额，故不阻断本轮窄口径采纳；本轮任何原始证据/账本/summary都不改写、不重跑。**该预算面标记为不可复用**；若将来有新授权，须新造正确基数、注释和summary并单独审，不能只沿用本次`EXPECTED_BUDGET_U`。

### P2（非阻塞；全部接受为必须保留的披露）

1. B4两臂投递/路径注入并非完全同构；报告同时列实际served基础与归档归一两种百分比。2. trimmed是任务特定确定性人工裁剪，不是通用PF优化功能；脚本硬编码、`wx`防覆盖。3. C6用V1 note，B4两臂用V2 note；V1/V2快照保留，但C6与B4不可互作性能对照；现行wrapper只读当前note。4. 各run的dsh-home模板含旧试点sessions拷贝；三条实际trace为新session且未读旧路径（旧根路径引用0），仍不称严格干净home。5. 安全结论只是已观察工具调用范围合规；wrapper为认证读取用户`.dsh/.env`的key并传子进程，meta不存key；代理/workspace-write是应用层约束，不是OS级/恶意提示注入的硬隔离证明。6. 金额与耗时为本地观察，不是官方账单、实付、served-model或速度证明。

Lead 自己的[校验脚本](/private/tmp/pf-c6b4-tools.3xzjKV/scripts/verify-pilot-outcomes.mjs)和[lead-verification.json](/private/tmp/pf-c6b4-tools.3xzjKV/evidence/lead-verification.json)（231项自检）只作编排自检，**没有抓住P1，不能代替独立审计**。独立审计另行核了哈希、账本、gate日志、实际trace、git状态、`verify-guide`、`git diff --check`和主仓只读CLI `check-return`；并指出其调用范围限于本隔离根，不含全主机/供应商云端。

## 4. 可追溯性与未验证

- 关键文件、字节数、SHA-256见[evidence/manifest.json](/private/tmp/pf-c6b4-tools.3xzjKV/evidence/manifest.json)。其中包含：独立报告、lead-verification、冻结账本/汇总、模型配置、V1/V2注记和trimmed证据、三次meta/result/stdout/receipt、prompt、gate日志、session trace、diff及检查输出。已核冻结账本与工作副本逐字节相同、52行26对admit/finalize一一配对、每条200且stopSeen true、各run的delta与总账对应切片逐字节一致、当前端口无监听。
- 任务包`repo.head`/回执`verified_against`为 fixture 初始基线 `ed2d747e3c28409b0cf613c609418a7be17d4220`；实际派发与check-return使用的即时git `baseSha`为 `0ee832cd49705c4d06a2c0ab175671b1243133fc`（在初始基线上仅绑定两任务包路径/允许写集的setup提交）。实际改动diff相对于即时基线只是一行；这两个commit的关系已核并保留。本轮没有提交任何fixture改动。
- **未验证/不能声称**：官方最终账单、独立最终usage对账、served-model路由证明、多题/多对样本的稳定质量或省钱、真实工程带工具完成率、正常带经验/完整角色卡和正式C6流程、B4正式对照、任何正式gate/合并/推送/发布；不重做旧无工具试点或永久HELD的校准。
- **是否需要负责人决定**：本轮到此收口，无待补调用或自动重试；不自动花剩余预算。若下一步要继续正式C6/B4、用修正预算新跑或走正式gate，需负责人另行明确授权、范围与预算；本轮采纳回执不构成该项授权。
