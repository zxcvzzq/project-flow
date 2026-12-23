# C2 旧 objective 与旧 C1–C3 的逐条对照

旧 objective 与旧 non_goals 原文见 baseline-and-meaning.md。下表仅以旧任务 JSON 的 C1–C3 为判据，不加真实环境或 E1/E3/E4 门槛。

| 原判据 | 结论 | 原文要点与本席核验 |
|---|---|---|
| C1 | met | 原文：“同一冻结输入重复给出相同排序与理由；优先负责人显式席位，额度读数附来源和时刻，失败影响只在已授权策略内生效。”`src/core/model-routing.ts:299-308` 对同一时刻冲突读法返回无归属；`321-394` 为纯函数，候选只取传入 approved 清单，owner 排序键最高（即使允许额度降权），quota 才可降权；`350-371` 输出冻结顺序/权重/贡献、来源和时刻。当前 test 1、3 实跑通过；本席只读独立 probe 对深冻结输入调用两次输出相同且输入不变，`ADVISORY/NONE/b`，顺序 `b,c,a`，余额带来源与时刻。 |
| C2 | met | 原文：“未上报不推算余额；认证或安全阻断不得换渠道；投影不能自动学权重、改 models.json、扩大候选或把同后端不同壳计独立。”`src/core/model-routing.ts:333-375` 中缺失/非法/未来/同时刻冲突余额为 null 或字段 null，auth/authorization/policy/security 任一有效观察使 `BLOCKED` 且无建议；`389-415` 仅排序只读对象，组按已知 backend 去重，未知单列。新函数无写入、随机、时间读取、调用执行器或学习逻辑；既有 contributions 仅复制展示。当前 test 2、4、5 实跑通过；probe 的 security 输出 `BLOCKED/null/[]`，models.json 前后 SHA-256 一致。 |
| C3 | met | 原文：“实际 diff 属于本包冻结写集；提交回执列 C1/C2 的命令、退出码、原件与未验证，提供可定位的修复前后版本和影响面回归。”`git show` 证 E2 单提交 10 文件均属旧 allowed_paths；旧回执 34–39 行列红/绿命令、退出码、原件定位与 ## 未验证。E2 父 877536 无新导出、子 eb379f9 有，当前字节相同，前后可定位。旧 red/green 只是历史；本席当前重跑 route-health 5/5、typecheck/docs check exit 0，见 spot-checks。 |

旧 objective 的“复用”核对：新函数不重写打分或反馈规则；`src/core/routing-policy-v1.ts:716-757` 的既有 explain 与 compute 同源，只有 lead-verified feedback 参与既有计算（该文件 221、286–288 行注释），新视图通过 `frozenExplain` 只读承接 score、relativeWeight、probability 与 contributions，并原样列 scorecard 引用（`model-routing.ts:364-370`）。这满足离线复用；没有证据表明旧任务要求新 API 自己调用 CLI/runner。

“仅纯视图、未接 CLI/runner”按旧 non_goals 与 C1–C3 属限制而非旧判据缺口：旧任务禁止真实动作，C1/C2 约束投影语义，C3 约束冻结 diff/回执；无接线条款。不得因此声称已产生实际选择、实际授权或正式运行验收。
