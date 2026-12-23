# C4 限制、未验证与旧证据适用性

旧回执 `## 未验证` 原文实读：“没有接入 CLI 或执行路径。没有真实供应商调用、额度、认证/重置行为、调度、真实渠道替换或完整套件；不得当作实际许可、权重学习或正式验收。”这些限制现在仍成立：本席只读源码并运行合成 fixture 的 5 个 route-health 测试及 typecheck/docs check，没有 provider、真实额度/认证/重置、调度、真实渠道替换、完整套件或 E1/E3/E4 验收证据。

旧 manifest `baseCommit=877536cc124c82e67146d77625d5ba8382e1bc05` 是旧 E2 实现提交 eb379f9 的父，不是 current HEAD S；旧回执 `verified_against` 同一旧 OID。它证明历史前后绑定，不证明现在通过。本席重新核对当前 blob 与清单 9/9 大小/SHA-256 一致，且当前对象与 E2 提交 diff 为空，故旧证据可用于对象同一性；旧 red/green 仍只作历史复述，不替代本席当前实跑。

“无 CLI/runner 接线”不是 C1–C3 的缺口：旧 non_goals 只覆盖本包行为，要求禁止真实动作；旧 objective 的复用可由传入既有 frozen explain 达成，不要求新执行入口。它是当前功能的适用边界：仅离线解释、不可用于授权/自动路由。无权重学习、无 `models.json` 修改、无候选扩大在全函数读回与 probe 中有据。

实现采用保守边界：有效观察窗口内任一合格硬阻断即 BLOCKED（不靠 later success 自行修复）；未知 backend 不进 groups，未知余额/时间不推算；同时刻冲突读法为未知。这是本批可观察语义，不是新增的真实环境验证。

最终交付 `check-return` 尚未运行：按 lead 2026-12-23 的并行停手指令，写完后不运行、不改文件，待隔离 C4 的未跟踪文件后由 lead 补跑。此事项属于 C6 交付自检，不是旧 C1–C3 功能缺口；在补跑前不声称 C6 met 或 check-return 已通过。
