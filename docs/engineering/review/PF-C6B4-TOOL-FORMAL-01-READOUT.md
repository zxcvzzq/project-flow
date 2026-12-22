---
title: PF-C6B4-TOOL-FORMAL-01 · DSFlash 隔离工具试点正式归档 READOUT（限定范围）
doc_type: review_readout
status: FINAL
owner: dsflash-isolated-builder
last_verified: 2026-12-22
verified_against: b5ac640862bfa7466383db29ff7520d40c9ecadc
---

# PF-C6B4-TOOL-FORMAL-01 · DSFlash 隔离工具试点归档 READOUT

范围声明：本 READOUT 是**限定范围的文档归档**，不是新增模型采样、不是正式 C6 或 B4 验收、不是 gate、不授权再次调用、合入、推送或发布。它只把已经发生并封存的隔离工具试点证据整理成仓内可审计记录；未重做无工具试点、工具对照或永久 HELD 的校准，未改账、未重新采样、未实现产品或通用优化器。永久 HELD 的校准不重试、不改账。

## 1. 事实来源（仅三份冻结输入）

本 READOUT 只以以下三件冻结输入为事实来源；仓内路径与 SHA-256 逐件如下（其摘要已在 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt` 中用 `shasum -a 256` 复核，与任务包 `required_reading` 逐项一致）。

| 输入 | 仓内路径 | 字节 | SHA-256 |
|---|---|---:|---|
| lead 采纳回执（有限采纳、三次运行、预算面禁用裁定） | `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-acceptance.md` | 11551 | `86d7537388b85613df887374e0f50586eb059d3eb7641d96985bebfb7a22da31` |
| 独立只读审计报告（未签名历史独审、P1 算术、六项 P2） | `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/independent-audit.md` | 18948 | `084e3f5d8a9f8fa5b58db431ac55038903f0cecb56a2efc2e8eb9084291e7ee6` |
| lead 自检产物（summary、runs、crossRun，`assertionsPassed=231`） | `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-verification.json` | 10909 | `7550c8a217f689ed3f9dfdb41ca1d0c7504ac54eb9e486d8f03cafde0b873b47` |

**三类来源的身份必须分开读，不可混用：**

- **lead 的有限采纳**：`lead-acceptance.md` 的结论是 `ACCEPTED_WITH_FINDINGS（仅隔离试点记录）`，即只验收本轮隔离、小样本、工具型试点记录；明确不是正式 C6/B4 验收、不是 gate、不授权再调用/合入/推送/发布。
- **历史独立独审（未签名）**：`independent-audit.md` 由审计子会话 `tool-pilot-auditor` 出具，原文为 **unsigned independent audit，不附数字签名**；结论 `ACCEPTED_WITH_FINDINGS`，P0=0、P1=1、另有 6 项 P2 非阻塞披露。归档不伪造、不补签该签名。
- **lead 自检**：`lead-verification.json` 的 231 项 `assertionsPassed` 只是编排自检计数，**没有发现 P1，也不能替代独立审计**。

三份输入引用的隔离根 `/private/tmp/pf-c6b4-tools.3xzjKV`、旧根 `/private/tmp/pf-c6b4-live.UbE3F1` 与主仓 `/Applications/My_everything/dsh/project-flow` 属历史外部路径，**不在本次归档副本内、不作为本次事实来源重新采样**；本归档仅引用三份冻结输入所载内容。三份输入对三次运行的请求数、tokens、chargeU、prompt 字节与差额的口径一致，lead-verification.json 的 `runs`/`crossRun` 字段在同一口径下可复算。

## 2. 三次运行结果（不以 `delivered` 代替 runner 成功）

| 运行 | 派工方式 | runner 结果 | 上游请求 | raw stdout → 磁盘回执 | 代理观察 tokens：input / output / cache_read / cache_creation | 本地保守 chargeU |
|---|---|---|---|---:|---|---:|
| C6-TOOL-01 | 省略 `--profile`，隔离 `roles.builder=builder` 自动选择唯一 DSFlash 候选 | **exit 1、ok:false、delivered:true**（exhausted:true） | 12 次上游 200；第 13 次本地 429 | 89B 进度句，**不是回执** → 3530B 有效磁盘回执 | 12168 / 3053 / 129664 / 0 | 61617600 |
| B4-TOOL-FULL | 隔离 `b4-full-prompt`，stdin 送标准全量 prompt | exit 0、ok:true、delivered:true | 7 次上游 200 | 2687B → 2687B，逐字节相同 | 8984 / 2469 / 68352 / 0 | 34884800 |
| B4-TOOL-TRIMMED | 隔离 `b4-trimmed-prompt`，`--prompt-file` 送人工确定性裁剪 prompt | exit 0、ok:true、delivered:true | 7 次上游 200 | 2585B → 2585B，逐字节相同 | 4760 / 2030 / 44800 / 0 | 23072000 |

- 1u = 10⁻⁸ 元；本地保守计费公式 `(input+cache_read+cache_creation)×400 + output×1600`，即上游 `200u/800u` 单价乘 2 倍安全系数，且未给缓存读折扣。`billingAuthoritative=false`。
- **C6 不能写成成功**：C6-TOOL-01 的 runner 结果是 exit 1、`ok:false`、`delivered:true`。前 12 次上游请求各自返回 200，第 13 次请求被 lead 设置的**每个 run 最多 12 次上游请求的本地单 run 上限**拒绝，返回 `RATE_LIMIT`/429 `per-run isolated request cap reached`（`localRejects[0].reason=per_run_request_cap, limit=12`），**属于本地闸而非供应商限额**。raw stdout 的 89B 只是此前进度句，`rawStdoutEqualsDisk=false`、`rawStdoutIsFinalText=false`，不是回执；磁盘上 3530B 回执经独立复核有效，但有效只表示 PF runner 封存了符合契约的磁盘回执，**不代表 runner 成功**，不覆盖 exit 1 / `ok:false` / `exhausted:true`。C6 只作为“隔离工具路径能留下可用产物”的有限存在性证据。
- **B4 两臂**：同任务包 `PILOT-TOOL-B4-01`、同即时基线、同验收判据、同 V2 运输 note，目标 diff 逐字节相同（`docs/guides/faq.md` 一行链接替换）；各 exit 0、`ok:true`、`delivered:true`，各 7 次上游 200，raw stdout 各与磁盘回执逐字节相同（2687B、2585B，`rawStdoutEqualsDisk=true`）。
- **合计**：三次运行共 **26 次实际上游请求**；代理观察 tokens 合计 **25912 / 7552 / 242816 / 0**；本地保守 chargeU 合计 **119574400u = ¥1.195744**。旧无工具轮本地已记 **11353600u = ¥0.113536**；两轮直接相加 **130928000u = ¥1.309280 < 500000000u = ¥5**。逐 run 的 chargeU 已按公式在 `checks.txt` 中由 `lead-verification.json` 的 `providerReportedUsageForRun` 独立重算并断言一致；该合计只是本地保守预算估算，不是官方账单、实付或最终 usage 对账。

## 3. B4 FULL → TRIMMED 的定向对照（单题单对，仅作观察）

以 FULL 为分母（百分比四位小数），已由 `checks.txt` 独立重算并核对 `crossRun`：

| 量 | FULL | TRIMMED | 差额 | 降幅（四位小数） |
|---|---:|---:|---:|---:|
| 实际 served prompt base | 15481B | 7119B | −8362B | −54.0146% |
| 归一（归档相对路径版）prompt base | 15367B | 7119B | −8248B | −53.6735% |
| 实际总 prompt（含同一渲染 V2 note） | 18835B | 10473B | −8362B | −44.3961% |
| 本地保守 chargeU | 34884800 | 23072000 | −11812800 | −33.8623%（−¥0.118128） |
| meta 耗时（仅观察） | 10718ms | 8547ms | — | 不声称加速 |

- 本地保守估算少 **11812800u = ¥0.118128（-33.8623%）**。meta 耗时由 10718ms→8547ms 仅作单次观察，**不据此声称加速**。
- 两臂 prompt 自带同一渲染 V2 note（各 3354B）；`sameTask`、`sameImmediateBaseSha`、`sameTaskPackageSha`、`sameTargetDocumentDiffBytes`、`bothExitZero`、`bothTargetsExact` 均为 true。
- 这是一道很小、确定性文档链接修复题上的**单题单对样本**，描述性观察而非统计证明，**不外推稳定省钱、质量保持、模型优劣或生产路由**。

## 4. 历史独审与 P1 预算基数的算术错误（必须记录并禁用复用）

- 历史独审（`independent-audit.md`，**未签名**）结论 `ACCEPTED_WITH_FINDINGS`：**P0=0、P1=1、P2=6**。lead 仅按该同结论采纳隔离小试点；lead 自检 231 项未发现 P1，不能替代独审。
- **P1 事实**：lead 算错了当时工具轮（本轮新预算面）的预算基数。`summary.budgetU = 486464000u` **是错的**；正确基数应为 `500000000 − 11353600 = 488646400u`，少算 **2182400u = ¥0.021824**。该错误是保守地缩小闸值而非放宽。
- **未超支**：只收紧闸，两轮实际合计 **130928000u < 500000000u**，未超支；26 次实际请求的每条本地计费重算一致。
- **两种余额**：按原授权（`500000000u`）与实际两轮本地计费直接相加，名义余 **369072000u = ¥3.690720**；错误 `summary.remainingU = 366889600u` 沿用错误基数，**非权威**。两者相差仍是 2182400u。
- **裁定**：该错误由 lead 编排计算造成、由审计及时抓出，不阻断本轮窄口径采纳；**该预算面标记为不可复用**，任何原始证据/账本/summary 都不改写、不重跑；将来若有新授权须新造正确基数、注释与 summary 并单独审。**余额不授权消费**；本次归档不改旧账、不重跑、不自动花剩余预算。
- 上述错误与两种余额已在 `checks.txt` 中用原授权、旧轮与本轮数值重算并断言“确实存在”（错误基数与正确/名义余额的差额均为 2182400u）。

## 5. 六项 P2（逐项披露，非阻塞）

1. **B4 两臂非同构输入**：FULL 经 stdin 两处绝对路径注入使实际 served base 多 114B；TRIMMED 经 `--prompt-file` 用归档相对路径版（基础 7119B）。headline（54.0146%）以实际 served base 计，归一版（53.6735%）也已披露。
2. **裁剪是任务特定手工确定性裁剪**：脚本硬编码、固定读取 B4 归档、`wx` 防覆盖，保留验收/判据/交付契约/必读/经验/输出 schema，删重复 playbook 并压缩边界；**不是通用优化器**，不能推任意任务保持质量。
3. **note 版本不可互作性能对照**：C6（V1 note）与 B4 两臂（V2 note）的 note 快照保留，但 C6 与 B4 不可互作性能对照；现行 wrapper 只读当前 note。
4. **home 非严格干净**：模板拷贝了旧试点 sessions，三条实际 trace 为新 session、未读旧路径；未观察到旧会话复用，但**不称严格干净的 home**。
5. **安全只是观察到范围**：包装器认证读取用户 `.dsh/.env` 的 key 并传给子进程（meta 不存 key）；代理 / `workspace-write` 属**应用层约束**，不是 OS 级或恶意提示注入下的硬隔离证明。安全结论仅限观察到的工具调用范围。
6. **usage、金额与耗时仅为本地观察**：是本地代理从上游响应 SSE 解析、汇总的本地记录，`billingAuthoritative=false`，**不是官方账单、实付、最终 usage 对账、served-model 路由证明或速度证明**。

## 6. 边界、未验证与不外推

- 未验证/不可声称：官方最终账单、独立最终 usage 对账、served-model 路由证明、多题/多对样本的稳定省钱或质量保持、真实工程带工具完成率、完整角色卡与正式 C6 流程、B4 正式对照、任何正式 gate / 合入 / 推送 / 发布；不重做旧无工具试点或永久 HELD 的校准。
- “只有三次新模型启动、无隐藏调用”的判断限于隔离根的本地可审计材料，不是全主机或供应商侧的绝对证明。
- 本次正式归档是**文档工作**，不是新增模型采样、不是新增试验样本、不是完整 C6/B4 验收；不改旧账、不重新采样、不实现产品或通用优化器。
- 是否继续正式 C6/B4、用修正预算新跑或走正式 gate，需负责人另行明确授权、范围与预算；本 READOUT 不构成该项授权。
