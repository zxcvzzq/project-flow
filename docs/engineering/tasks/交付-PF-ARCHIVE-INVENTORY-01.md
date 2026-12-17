---
title: 交付记录 · PF-ARCHIVE-INVENTORY-01 · 07:04 换席返工
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-builder-d3
last_verified: 2026-12-18
verified_against: 0c0f46bd5b67630d8822f644490659d439476520
---

## 一句话结果

基于独审退修版本完成只读清单的六类反馈处置：未知会话不列待归档、外证绑定同仓资源及当前 OID/摘要、锁定 checkout 保护其分支、完整列出可判定的 detached-only 祖先并保留所有来源与理由、明确旧候选的席位归属矛盾。未执行任何归档/清理，未完成新版独立验收。

## 变更文件

- `src/core/archive-inventory.ts`
- `tests/archive-inventory.test.ts`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/d3-red.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/d3-green.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/d3-green-final.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/d3-green-verified.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/d3-typecheck-final.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/manifest.json`

## 逐条判据结论

- C1 自测：原具名分支与合入明细保持；两条 detached 历史共祖仅列一次，两个 HEAD 都保留来源；具名 tag 可达对象不误列。临时多工作树同一时间参数的重复查询逐字节相同。浅历史或读失败标为待人工核实。
- C2 自测：会话输入省略、同仓文件缺失、JSON 无效、明确 unknown 均将原本可归档的候选保留待核。缺摘要、错摘要、缺 OID、旧 OID、不匹配资源、同名跨仓与未绑定仓库均不可提供归档资格。确切证据的正例保留，锁定 checkout 及其 branch 保留。四个原测试继续覆盖脏树、未知使用者、缺证、路径边界和五项写类参数拒绝；测试夹具比较 refs、工作树登记、HEAD、index 和工作区状态；删除动作始终为空。
- C3 自测：唯一直接父版本 `0c0f46bd5b67630d8822f644490659d439476520`，保留旧回执 blob `c57ea92732a8cccdccec3c2272deb2cbf14fa30b`。原清单声称 `deveco-ds-flash`，但同次启动记录为 DSH headless；历史实际模型未知。本次为独立替换 Builder，历史原件不变。新版制品的内容哈希由独立者按此次子提交复核；Git 自引用原因不把将生成的提交哈希写入自身。

## 验证证据

- 先红：在未修正的基线源码上运行 `node --test --test-name-pattern='D3 repair' tests/archive-inventory.test.ts`，退出 1，新增 3 个用例皆失败，保留 `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/d3-red.log`。
- 后绿：`node --test tests/archive-inventory.test.ts`，最终退出 0、7/7（原四项和本轮三项，每个新用例包含独立场景循环）；原始 `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/d3-green-verified.log`。保留首次通过以及并跑时限内记录到的 fixture 观测器自身刷新 Git index 的失败；已把 fixture 的 Git status 明确改成禁止可选锁再复跑，未把失败原件覆盖为通过。
- `npm run typecheck` 退出 0，原始 `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0704/d3-typecheck-final.log`。
- 修订外层与相对基线的机械核验使用 `flow check-return`（通过 Node CLI），独立者需从精确子提交覆验。

## 未验证

旧独审 15/24 保留且没有在 Builder 侧冒充新版 24/24。原独审的 Git 2.34 首次探针失败与全套未验证保持。新全套未运行；真实 session、ledger、档案动作、历史实际模型未知。没有调整真实凭据、仓库或环境。

## 自决记录

明确的空会话清单区别于缺失证据；有确切 active 则保留，可能未知不当作无活动。外证可用与 owner 须收口到匹配的事实；仓库身份可用显式仓库或属该仓已登记的工作树来绑定。也不把仅由 Git 命名引用可达的对象重复算成 detached-only；不可完整枚举时记录人工复核理由。

## 需要人工复核

在只读的确切子提交上按原 24 项矩阵独立复验，并复查 Git 状态与证据摘要；确认普通输出消费者兼容新增 detached 来源与仓库绑定。

## 需要决定

- needs: lead
- blocking: false
- question: 是否从此次单一子提交进入独立只读复验？
- options: (A) 进入独立复验；(B) 退回补证。
- recommendation: A，使用原矩阵复验并核对外层版本与证据哈希。
- consequence: 在新版独立复验完成前不得将结果当作正式验收或放行。

## 经验系统交付检查

采用 LESSON-GEN-009 的可逆只读守卫与脱离真实资源的临时夹具。

## 本次发现

无新增
