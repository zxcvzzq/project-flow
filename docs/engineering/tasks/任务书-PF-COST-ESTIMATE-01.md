---
title: "PF-COST-ESTIMATE-01 · DeepSeek 离线合成成本估算夹具"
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
last_verified: 2026-12-21
verified_against: 726fef64c3ef57f568bdf009625363a732df4881
authoring:
  seat: Astra
  output_ref: pf-cost-estimate-author-20261221/PF-COST-ESTIMATE-01/v3
  content_sha256: 1f44e6b3b65708aa4323c4226e83a250f05d6ecb74c3009b1ede805c151f735d
---

# PF-COST-ESTIMATE-01 · DeepSeek 离线合成成本估算夹具

**PREPARED_AWAITING_LEAD · 作者定稿待复核，未签发、未派工。** 以下命令仅供后续获签 builder 在施工副本执行。日期与 verified_against 标记作者观察点。

## 目标与权限

只在独立施工副本新增可撤回的离线数学夹具、合成测试和证据，按冻结价表复算逐次尝试估价、最坏新增预留和严格限额，证明缺证时拒绝给出可用金额。

Lead 于 2026-12-21 单列的独立新片，在原 23 项之外。parent_dependencies 只标记 C6、B4 方向来源，不是正式前件。无产品或在册包依赖，不替代任何在册项，不接主链，不解除 HOLD，不关闭 C6/B4/E4，不改变正式统计或授予真实调用。 C6 为 PF-SEAT-01，B4 为 PF-TOKEN-02。正式 dependencies 为空。估算 E、预留 N 与实付分开，实付始终未验。不能从金额反推 served model、授权余额、实际扣费或可启动性。

来源 I 在 `/Applications/My_everything/dsh/project-flow` 的 main，HEAD `726fef64c3ef57f568bdf009625363a732df4881`，tree `ca16282b46472e5aa18d04d1855d417d4904a515`。专根 `/private/tmp/pf-cost-estimate.DP6phA`，准备仓 `/private/tmp/pf-cost-estimate.DP6phA/prep/repo`，分支 `layout/pf-cost-estimate-01-setup`。仅 lead 准备。实际 S 尚未形成。由 lead 固定后，从 S 建独立施工副本，从冻结候选另建独审只读副本。不得在来源或准备仓施工。

prepared 仅为 Astra v3 定稿，非 dispatch_ready，未签发、未派工。lead 复核原件、联合摘要、范围与经验，独立只读合同复核通过后才固定合法 setup 提交 S，登记完整 OID、树和包书原始摘要。由 lead 依权限核验有效书面授权与撤销状态，另签私有环境白名单、只读依赖和可撤销单写者租约，独立干净副本起点、包书及租期均吻合才另行派发。I 仅为观察点。独审安排未落实或任一前件缺失即停。builder 不提交，由 lead 另冻 D/F 并送独审。 v2 独立合同复核结论为 BLOCKING，v3 待复验。S、对应环境、租约和候选独审均未完成。Astra 只负责原件，lead 负责编排复核与按权限另签，不替负责人或独审签字。单一 builder 只在获签副本执行，不修改版本基线。回退由 lead 弃用隔离候选，保留原件、失败和审计轨迹。

## 前置阅读与开工检查

先读 S 中本包与本书全文。按签发记录核包书原字节 SHA-256、联合摘要、角色、授权期、撤销状态、唯一写者、隔离根和可用只读工具。以下各项按包内 required_reading 的 SHA-256 核对，限读获签副本。

- `AGENTS.md`　角色、交付、setup、经验及硬边界
- `skills/project-flow-builder/SKILL.md`　施工前核对、回执、自检与禁止事项
- `src/core/rules.ts`　仅读 CR-04、06、07、09、11、12 与 DOC-01
- `src/commands/check-return.ts`　仅读 readActualChangedPaths 对未跟踪文件和回执的处理

由 lead 从有效记录传入完整 `SETUP_OID`，禁止自行填 HEAD。开工时在副本根分别检查 `node --version`、`git rev-parse --show-toplevel`、`git rev-parse HEAD`、`git rev-parse 'HEAD^{tree}'` 和 `git status --porcelain=v1 -uall`，要求 Node v24、获签根、HEAD 恰为 S、树吻合、干净且下列五件均不存在，含忽略文件及软链接检查。禁跨根链接。不能满足就停，不运行 auto、brief 或改写 setup。

## 角色与写集

builder 仅可新增以下五个普通文件，每项一次，禁止其它任何路径。前两件为纯计算和测试，中间两件为证据文档，末件为本人回执。

1. `docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.mjs`
2. `docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs`
3. `docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt`
4. `docs/engineering/evidence/PF-COST-ESTIMATE-01/manifest.json`
5. `docs/engineering/tasks/交付-PF-COST-ESTIMATE-01.md`

- 只准新增 allowed_paths 五件，白名单以外一律禁写。禁改主仓、准备仓、既有文件、包书、配置、依赖、账本及共享或其它临时目录。禁装包、写缓存、提交、gate、合入、push、派工、代签。
- 零外部调用、零模型推理、零付费。禁止网络含回环、端口、浏览器、宿主、账号、凭据、真实请求、真实 session 与原始用量。仅 Node v24 内置 ESM，夹具纯函数，无文件、时钟、随机数及外部状态，测试只导入夹具、node:test 和 node:assert/strict。验收工具不进入夹具。
- 起点漂移、重名、隔离或租约失效、需扩权、证据不可保全或时间触线，立即停止，保留失败并报 lead。不得伪造红绿、删除声明、改期望迁就结果或重置预算。
- 包内 forbidden_paths 同时保护 src、tests、scripts、skills、插件、既有 docs、其它任务与证据、工作流、配置、锁文件、依赖、账本及本包书。不得绕过白名单另写临时文件。若签发环境提供外层日志捕获，仅由该环境在隔离日志区留证，不进候选。无此设施时把原始红绿输出直接留在 checks.txt。
- 不接 PF 入口、CLI、MCP、调度、计费闸或真实 Meter，不读写 A2/B2/A3 产品数据，不调用其代码。不验证真实拒单、实付、供应商跨界归属、实际服务身份或完整实时节假日日历。 不采样、不校准、不改变已有合同、依赖、授权或统计。夹具结果只供数学复核，绝不可作为真实发送授权、硬闸生效或实际费用证明。 夹具不读取环境变量、项目模块、历史价页、日志、临时路径或任何文件，不写内存外状态，不改输入或跨调用缓存。测试只用内嵌人工数据。下文 Git、摘要及 check-return 仅用于交付核验，严禁由夹具或测试调用。

## 派单预算

单 builder 软限 20 分钟，仅进展可核时续 5 分钟，之后只收尾止损。含恢复、自检和回执累计 30 分钟硬停，租约更早到期从早，不重置。lead 事后复核另计。 记录实际起止、耗时、恢复与续时依据。无可核依据到软限即停。delivery 为 `requireCommit=false`、`checkReturn=true`。不得由 builder 暂存或提交，不开新轮规避超时。工时额度没有资金含义。

## Acceptance criteria

测试使用顶层用例名，以 `C1 ` 至 `C4 ` 加场景名开头。每条筛选命令必须实跑对应断言，零匹配不算通过。C1–C4 各在 `docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt` 同名段落保留证据，C5 在 `docs/engineering/evidence/PF-COST-ESTIMATE-01/manifest.json` 索引到原件和回执。下面各条的命令用于修复后复核，施工顺序先遵守 C5 的首红要求。

### C1　冻结单价与独立手算

冻结 DeepSeek 官方文本快照 2026-12-21（SHA-256 c6d16c2e547d00dd07afa29ec566e606829c0b89e0667f587529324d36bb9b7b）。CNY/百万 tokens 按 H 命中、M 未命中、O 输出排序，deepseek-flash 高峰 0.04/2/8、空闲 0.02/1/4，deepseek-v4-pro 高峰 0.30/9/27、空闲 0.15/4.5/13.5。表价以百分之一元整数存，BigInt 乘加，结果整数单位 10^-8 元，仅最终展示可舍入。H=1000、M=2000、O=500、Wc=0、total=3500 独立固定期望依次 0.00804、0.00402、0.0318、0.0159 元，不用被测实现生成。 验证命令为 node --test --test-name-pattern='^C1 ' docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs。

冻结来源为 DeepSeek API Docs《模型 & 价格》`https://api-docs.deepseek.com/zh-cn/quick_start/pricing` 的 2026-12-21 离线快照。URL 仅标出处，禁止访问。版本常量 `DS-TEXT-20261221` 仅在下述合成日历上模拟，不推定实际生效期、折扣、税费、结算粒度或别名资格。

| 模型 | 北京档 | H/M/O 整数表价（分/百万） | 手算 H 项 + M 项 + O 项（10⁻⁸ 元） | 元 |
|---|---|---|---|---|
| deepseek-flash | 高峰 | 4 / 200 / 800 | 4000 + 400000 + 400000 = 804000 | 0.00804 |
| deepseek-flash | 空闲 | 2 / 100 / 400 | 2000 + 200000 + 200000 = 402000 | 0.00402 |
| deepseek-v4-pro | 高峰 | 30 / 900 / 2700 | 30000 + 1800000 + 1350000 = 3180000 | 0.0318 |
| deepseek-v4-pro | 空闲 | 15 / 450 / 1350 | 15000 + 900000 + 675000 = 1590000 | 0.0159 |

令 u = 10⁻⁸ CNY。每次 E 的 u 数等于 H×h + M×m + O×o，先转 BigInt 再乘加，各次精确累加。所有金额结果用 u 的无符号十进制整数字符串，换元仅移小数点八位。禁止浮点乘加、逐桶或逐次舍入。测试硬编码上表结果，另逐档隔离三个单 token 桶，核最小单位不丢失。最高安全整数个 O 的单次乘积也应精确，不能先做 Number 乘法。

### C2　北京时间与不确定区间

Asia/Shanghai 周一至周五且非中国法定节假日 [09:00,12:00)、[14:00,18:00) 高峰，其余、周末和法定假日空闲。仅冻结合成北京日 2026-01-01 元旦、12-18 周五普通日、12-19/20 周末。断言四切点各前一秒、切点、后一秒，UTC 换日、跨日、跨午间、周末和假日。整段含误差碰界取高峰并标上估，需精确却不明、超日历或缺时间均 UNKNOWN。 验证命令为 node --test --test-name-pattern='^C2 ' docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs。

仅收严格秒级 `YYYY-MM-DDTHH:mm:ssZ` 或 `YYYY-MM-DDTHH:mm:ss+08:00`，按真实年月日与时分秒校验，拒无区、滚月、反向区间。禁止按宿主本地时区解析。只对显式输入换算，以上日期北京为 UTC+08:00。元旦样例依据《全国年节及纪念日放假办法》第二条第一项的 1 月 1 日固定日，2026-01-01 周四 10:00 为空闲，作为显式假日输入。12-18 普通日为合成设定，12-19 周六、12-20 周日各测 10:00 空闲。不推断调休。未收录或与固定标记冲突的日期拒绝，不把不明日当空闲。

| 2026-12-18 北京 | 前 1 秒 | 当秒 | 后 1 秒 | 对应切点 UTC |
|---|---|---|---|---|
| 09:00:00 | 闲 | 高 | 高 | 01:00:00Z |
| 12:00:00 | 高 | 闲 | 闲 | 04:00:00Z |
| 14:00:00 | 闲 | 高 | 高 | 06:00:00Z |
| 18:00:00 | 高 | 闲 | 闲 | 10:00:00Z |

点样例令 start=end、errorSec=0。另断言 `2026-12-17T16:00:00Z` 转为 18 日 00:00:00、18 日 16:00:00Z 转为 19 日 00:00:00，核日期和档位。18 日 23:59:59 到 19 日 00:00:01 全闲。先转换再查北京日，逐次重试另取时间。

对闭区间 [start−errorSec, end+errorSec] 检查所含全部日期与档位，不能只看两端。单档照算。含两档而无法分拆时，`upper` 模式整次取高峰，标 `upperBound=true` 和 `CROSS_BAND`，任一上估使汇总同标。`exact` 模式返回 UNKNOWN/BAND。测 11:59:59 至 14:00:01（两端高峰、中间空闲）、08:59 至 12:01（两端空闲、中间有高峰）、11:59:59 至 12:00:00（高峰转空闲）和 08:59:59 ±1 秒（误差区间从空闲延伸至 09:00:00 高峰切点）。四例均含两档，`upper` 模式整次取高峰，统一断言 Flash 固定向量上估 804000 u。任一覆盖日未知、误差无界或版本不明，两个模式都拒绝。半开分档及碰界处理是本片约定，未获供应商跨界证明。

### C3　逐尝试估价与整批拒绝

仅人工合成归一 JSON，按唯一 attempt key 与 task/role/session/turn/step/attempt、事件边界、终态、重试链、provider/channel/model、时间、桶来源和覆盖表逐项核齐。所有数值非负安全整数，核逐次及累计溢出、reasoning≤O、total=H+M+O+Wc。仅收明示有据零或已证不适用的 Wc，缺桶不补零、不倒推、不并 M。相同重放一次，同键冲突拒绝，失败、拒绝、取消前已用量、重试各计一次，禁加累计快照。逐测 __proto__ 等污染、缺桶与明确零、缺路由、混路由不可拆、重试失属、未终态、断流、未知 usage、额外收费 Search/Fetch/OCR/语音和 Codex/agy/CodeBuddy 等未知渠道。拒绝返回 UNKNOWN 与稳定原因，整批无可用金额。 验证命令为 node --test --test-name-pattern='^C3 ' docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs。

采用三个独立纯入口 `estimate(batch)`、`reserve(group)`、`compare(budget, group)`。均只收人工构造的普通 JSON 值，不解析外部原文。三个入口的所有结果（含拒绝、UNKNOWN 和 STOP）一律保留 `syntheticOnly=true`、`sendAuthorized=false`，不暴露任何可执行动作。估价成功给 `status=ESTIMATED`、`amountU`、去重后条数、逐次 key/北京日期/档位/上估标记与合计标记。估价拒绝用 `status=UNKNOWN` 和稳定的 `reason`，不返回金额字段、局部小计、可用预留、肯定授权或动作，必需的 `sendAuthorized=false` 仍须保留。禁止把异常吞成零。下列字段名可在两件 mjs 中一致映射，语义和断言不得缩减。

1. batch 含固定 `priceVersion`、`mode=upper|exact`、独立非空 `expected` 和 `records`。expected 先手列应有的 attemptKey、eventId、task、role、session、turn、step、attempt 与 retryOf，不从 records 反造。限定单一合成 task/role/session。ID 用非空合成短标识，attempt 从 1 连续递增，首个 retryOf 显式 null，同 step 重试指前一个 key。唯一键与六元组双向唯一，eventId 也唯一绑定。去重后必须与清单全等，不能少末次、多出记录、跳号、串任务或错指。
2. 每条记录重复上述身份，另含 `kind=attempt-final`、`startEvent=true`、`endEvent=true`、`streamComplete=true`、`terminal=success|failed|rejected|cancelled`、`start/end/errorSec`、单一路由 `provider=deepseek`、`channel=official-text`、C1 精确模型名、`extras=none`、`usageComplete=true`、H/M/O/Wc/total/reasoning 及逐桶来源。只认显式最终读数 `reported`，Wc 可另为 `notApplicable` 并显式给 0。均为合成证明标签，不从真实采集器取值。M 已是未命中，reasoning 已含于 O，不重复加。失败、拒绝、取消也必须闭合且读数完整。
3. 递归只认白名单自有数据字段与稠密数组，拒多余键、正文、账号或凭据字段，测试仅用无害空占位。拒任意层 `__proto__`、`constructor`、`prototype`、自定义原型、继承补值、访问器和非 JSON 值。用 JSON.parse 构造有自有危险键的反例，不合并不可信对象，不读 getter。三个入口都执行结构与数值校验。所有计数、误差、限额和时间刻度用非负安全整数，不强转字符串、布尔、null 或小数。按 BigInt 核逐次及去重后累计 token 总量不得超过 9007199254740991，金额乘积另走精确大整数。
4. 只有身份、事件和全部字段相同的重放可去重，忽略对象键序，不忽略数组次序。先查冲突再累计，不覆盖旧值。用 C1 Flash 高峰向量验证同一记录重放仍为 804000 u，失败后重试成功为 1608000 u，另测拒绝、取消后重试。两次分落高峰与空闲合计 1206000 u。分配明确的不同模型按各自桶计，路由集合无分配不可均摊或沿用最后成功者。

下表斜杠分隔的是原因类别，不要求照抄为唯一字面值。builder 为各类失败选定稳定、可复现的 `reason` 字符串，在 `checks.txt` 记录类别映射及多错时的固定校验顺序。两份 mjs 的实现与独立断言须一致。以下逐行拆成单缺陷反例，每个拒绝分支断言稳定原因、无金额及两项必需安全标记。先验结构安全，再核身份与覆盖，对关键字段缺失用对应领域原因。

| 原因类别 | 至少逐项覆盖 |
|---|---|
| SHAPE / RANGE | 非法键或原型、输入污染 / 负数、小数、非安全数、NaN、Infinity、字符串数值、求和溢出 |
| CONFLICT / COVERAGE | 同键改用量并同步改总数、同事件异键、同元组异键 / 清单空缺、重试缺归属、缺尝试、额外尝试、错链、累计 turn/session 快照 |
| TERMINAL / USAGE | 无起止事件、未闭合、断流 / 未知 usage、缺 H/M/O/total/reasoning、来源缺失或投影补零。对照全部显式零可得 0 u |
| TOTAL / WRITE | total 偏一、reasoning 大于 O / Wc 正值、缺失、虽为 0 但来源未知。正值即使 total 同步仍拒 |
| ROUTE / EXTRA | 缺渠道、重试缺模型、混路由不可拆、旧别名、未知 provider 或第三方通路 / extras 缺失、未知及各类附加调用 |
| TIME / BAND / PRICE | 日期无效、超小日历、缺时间或误差 / 精确模式跨档 / 非冻结版本 |

### C4　最坏新增风险与限额

仅显式可强制上限，每次按 (P×高峰价M+Q×高峰价O)/1e6 元最坏预留，P 覆盖全部上下文，Q 含推理。Flash P=3000、Q=500 单次 0.01，首发加最多 5 次重试共至多 6 次为 0.06 元，非 session 上限，后续每次每层重新核预算。人工合成同层严格 C+R+N+T+S < L，等于或超过拒绝。上下文、输出、重试、尾费或限额项缺失、未知、超限、取消未确认或到期即拒绝或停止。C 为已闭合保守占用，R 为原在途预留，N 为本组新增，T 为尾费，S 为余量，L 为总限，金额单位 10^-8 元。只输出数学结果，永无发送授权。 验证命令为 node --test --test-name-pattern='^C4 ' docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs。

C4 沿用 C3 的原因映射与安全标记要求。`UNKNOWN/BOUND` 等写法中，斜杠前是规定的状态，后是原因类别，具体 `reason` 字符串由 builder 确定并记录在 `checks.txt`。group 复用 C1 版本和 C3 单路由、纯文本与无附加项声明。只收同一发送层的统一保守界，要求 `enforced=true`、`hiddenRetries=false`、正整数 P、Q、contextCap、outputCap 及 `maxRetries` 为 0 至 5 的整数。P 含系统、历史、工具、注入和新输入，Q 含全部输出。要求 P+Q ≤ contextCap、Q ≤ outputCap，限制覆盖每次重发，0 次重试也须明确可强制。上限缺失、未知、不可强制、越界、隐式重发、未包住某次或不支持的层返回 UNKNOWN/BOUND。禁止按“1M”或“384K”自行推导可强制值。

reserve 成功除两项必需安全标记外，仅给 `RESERVED_MATH`、次数、单次与整组 u 字符串。用高峰整数价计算 `singleU=P×m+Q×o`，`N=singleU×(1+maxRetries)`。合成 contextCap=3500、outputCap=500 时，Flash 单次 3000×200 + 500×800 = 1000000 u，0 重试即此值，5 重试为 6000000 u。另测 Pro 单次 4050000 u。后续 step、其它层、重发均须重新取得预算，不继承本次结果。

compare 由 group 内算 N，不收外填 N。budget 含同一层同一 u 单位的 L 总限、C 已闭合保守占用、R 此前在途或未清预留、T 未覆盖取消尾费、S 额外安全余量，五数互斥不重算。这里 S 是金额变量，与 setup 提交分属不同上下文。另需 `tailKnown=true`、`cancelConfirmed=true`、`nowSec`、`marginSec`、`deadlineSec`，后面三项是同一合成时间轴的秒数，余量含取消延迟和误差。禁止读当前时钟。用 BigInt 比较，时间必须 nowSec+marginSec < deadlineSec。限额或时间项缺失或无界 UNKNOWN/BUDGET，尾费不明或取消未确认 UNKNOWN/TAIL，触时或过期 STOP/EXPIRED。算术入参超安全范围拒绝，精确金额和即使超出安全整数也不能回绕放行。任一层失败即停，不得拿 E 自动冲抵 R。

固定 C=100、R=200、T=30、S=70、N=6000000，和为 6000400 u。nowSec=10、marginSec=2、deadlineSec=13，确认项均真。L 依次取 6000401、6000400、6000399，期望分别为 BELOW、STOP/EQUAL、STOP/OVER。期限另取 12、11 各停。逐个删限额项和上界、取消未确认、尾费未知、溢出、超重试均作负例。compare 只给状态、必要原因和固定安全标志，BELOW 仅代表数学小于。夹具不测真实拒单或释放占用。

### C5　真实首红、复算与交付

未来 builder 在独立副本先真实断言失败再修复，同命令后绿并复跑，完整定向命令为 node --test docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs。保留原始红绿、独立手算、反例与退出码，检查自包含、五件写集、manifest 字节/SHA-256、十节回执、OP-006 与实际 S 的 check-return，披露 CR-12 自列警告和未验范围。只证明合成算术，不验真实拒单、硬闸、实付或身份。 验证命令为 node src/cli.ts check-return --task=docs/engineering/tasks/PF-COST-ESTIMATE-01.task.json --receipt=docs/engineering/tasks/交付-PF-COST-ESTIMATE-01.md --base="$SETUP_OID" --json。

1. **先红。** 在实现行为之前写独立常量、负例和测试，允许先写最小可导入的未实现接口。运行下列完整定向命令，保留真实业务断言失败的输入、期望、实际、用例、原始输出与退出码。缺依赖、拼错命令、语法错误、强制失败、改坏已有正确实现均不能替代首红。首次未获真实红就据实报告缺证，不倒造。
2. **后绿。** 补实现，同一命令再跑并复跑一次，要求两次 exit 0、全部用例有执行、无跳过或待办，合成结果和拒绝原因一致。保留历次失败。再按 C1–C4 指定命令筛选核数，附独立手算表、每类负例读数、原始红绿、命令、工作根、实际 S、Node 版本、顺序、退出码与通过/失败数于 checks.txt。测试期望不可引用实现的表、函数或输出。人工查导入与副作用，核 package.json、tsconfig.json、scripts/check-docs.mjs 及既有检查入口无改动。typecheck 和默认 tests/*.test.ts 不覆盖 docs 下 mjs。未执行的 docs/check/full 如实列未验，不扩大到全量。
3. **清单。** 在根执行下列命令，逐件比对。manifest.json 记 task、实际 S、价表版本与摘要、Node、C1–C5 证据索引、五件相对路径和用途、两项 doc_impact、未验项。checks.txt 只封存原始红绿及当次已产生的证据。先记录两份 mjs 和 checks.txt 的字节数与 SHA-256。manifest 自身及回执只列路径，避免循环。回执写 manifest 的字节与摘要。不得把 manifest 自身字节数、摘要或最终 check-return JSON 追写到上游 checks.txt。若上游证据变动，必须重算 manifest、更新回执并重新核验，禁止沿用旧摘要。最终五件的外层摘要由 lead 在冻结 D/F 时独立记录。
4. **核对差异。** HEAD 保持 S。检查下列 diff 与 status 的并集，连同未跟踪文件应恰为五件新增，核无忽略绕行、改名、删除或越界。回执逐项列齐。当前 check-return 会从实际集剔除回执自身。五件均如实列齐且其余检查正常时，唯一预期的 warning 是恰一条 CR-12 回执自列提醒。照录原文、路径、级别及退出码，仅由 lead 书面裁定是否接受此例外。不得删项消警或弱化 doc_impact。DOC-01 只核声明对回执，不能替代实际差异检查。

```sh
node --test docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs
wc -c docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.mjs docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt
shasum -a 256 docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.mjs docs/engineering/evidence/PF-COST-ESTIMATE-01/deepseek-cost-fixture.test.mjs docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt
wc -c docs/engineering/evidence/PF-COST-ESTIMATE-01/manifest.json
shasum -a 256 docs/engineering/evidence/PF-COST-ESTIMATE-01/manifest.json
git -c core.quotePath=false diff --name-status "$SETUP_OID" --
git -c core.quotePath=false status --porcelain=v1 -uall
node src/cli.ts check-return --task=docs/engineering/tasks/PF-COST-ESTIMATE-01.task.json --receipt=docs/engineering/tasks/交付-PF-COST-ESTIMATE-01.md --base="$SETUP_OID" --json
```

命令按阶段分别运行。先写回执再查差异与 check-return。实录首次结果到回执，更新后重查最终版，最终原始结果由隔离环境捕获或在交接消息附上，避免把最后一次核验再写回被核件。非零、意外警告或不一致均保留并报 lead，未解决不得宣称通过。无提交、无自审。独审从另建只读副本独立复算、另造反例并核对原始证据。

## Document impact

- `docs/engineering/evidence/PF-COST-ESTIMATE-01/checks.txt`
- `docs/engineering/evidence/PF-COST-ESTIMATE-01/manifest.json`

仅同步本片 checks.txt 和 manifest.json 两份证据文档。两份 mjs 是夹具与测试，回执自身另列。任务包和任务书属 lead setup，builder 禁改。按 OP-006 将两份声明逐项映射到 S 后新增和回执，再以 manifest 路径清单核齐全部五件。

## Experience

2026-12-21 02:13 CST，lead 在 /Applications/My_everything/dsh/project-flow 的 main 完成两次三源实查。留证命令主干为 lesson suggest --include-kit，两次 JSON 均见 limit=8、includeKit=true，补查命中 tag 证据。据输出可将已知部分等价写为 node src/cli.ts lesson suggest --include-kit --limit=8 --json，补查另见 --tag=证据 对应命中。此为参数摘录，非可重放的完整命令。原件未列完整 argv，不能反推其余 role/path/tag 或参数次序。退出码据 lead 记录，Astra 未重跑。

主查 exit 0，stdout /private/tmp/pf-cost-estimate.DP6phA/logs/lesson-suggest.json（607 B，SHA-256 c7ac3cec690988dd76764d7a852bea31d2d319ae1237cc9c8643d81f973c1752），stderr /private/tmp/pf-cost-estimate.DP6phA/logs/lesson-suggest.stderr（242 B，SHA-256 4be87303942cf1ed8164de855bbddc54ec6c9c68cb3530714d60378122edf2ce）。entries=[]，operator ok 共 7 条，无命中，project 无命中。

补查 exit 0，stdout /private/tmp/pf-cost-estimate.DP6phA/logs/lesson-suggest-supplement.json（1126 B，SHA-256 0dad11ac0fc19d2e2b1caaef5a5c97bb1dec34c33521b3fd25dcdcd2874499d3），stderr /private/tmp/pf-cost-estimate.DP6phA/logs/lesson-suggest-supplement.stderr（242 B，SHA-256 4be87303942cf1ed8164de855bbddc54ec6c9c68cb3530714d60378122edf2ce）。operator ok 共 7 条，仅命中 OP-006，source=operator，project 无命中。

两次 kit 均 unavailable，目录 /Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验 不存在，未检索，不能记作无匹配。只选 OP-006，无其它候选，无拒绝项，无新增，不写账本。以上日志仅作作者溯源，不供施工或夹具运行读取。

**OP-006（operator，命中标签“证据”）**　把 doc_impact.update 两项、实际 S 后新增、回执逐行路径和 manifest 对账，防止漏列、虚报或把 setup 算作施工。 由 lead 在派单提示中提醒交回采用、未采用理由与新增情况。

## 回执要求

`docs/engineering/tasks/交付-PF-COST-ESTIMATE-01.md` 的 front matter 须含非空 title、doc_type、status、owner（builder）、last_verified（实际核验日）、verified_against（完整 S）。有实质未验用 DONE_WITH_UNVERIFIED 或 BLOCKED，不报 DONE、ACCEPTED、MERGED。下列十节使用原样二级标题。

1. `## 一句话结果`　限定合成结论和停止点。
2. `## 变更文件`　逐行反引号包一个实际仓内相对文件，含回执自身，不列目录或 setup。
3. `## 逐条判据结论`　分列 C1、C2、C3、C4、C5 的结论、缺口和原件索引。
4. `## 验证证据`　按实际顺序写“先红”“后绿”、命令、退出码、读数、独立复算、清单摘要、实际 S 差异、check-return 与警告。
5. `## 未验证`　明列实付、真实归属、全日历、发送与硬停、全量回归和独审等边界。
6. `## 自决记录`　每行一项，写决定、理由、影响。
7. `## 需要人工复核`　列证据缺口、独审及需裁决事项。
8. `## 需要决定`　按下节格式。
9. `## 经验系统交付检查`　写 OP-006 来源、采用结果或未采用理由及新增情况。
10. `## 本次发现`　无新增写“无新增”。有发现按触发信号、一句话结论、证据、适用范围、失效条件、复核日期各一行 `- 字段: 值`。泛化另报 lead 裁定，不新增 GEN 文件，不写 kit 或账本。

## 需要决定

当前待 lead 复核 v3 并安排独立合同复验。未来回执无待决写“无”。有则每项按顺序各占六行，分别用 `- needs: `、`- blocking: `、`- question: `、`- options: `、`- recommendation: `、`- consequence: `，均填实值，needs 限 user、lead 或 astra，blocking 限 true 或 false。其它可空节写“无”。最后交接只报回执路径、实际变更、未验证。
