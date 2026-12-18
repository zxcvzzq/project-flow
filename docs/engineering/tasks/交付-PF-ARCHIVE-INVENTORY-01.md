---
title: 交付记录 · PF-ARCHIVE-INVENTORY-01 · 补充独审返工
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-builder-d3
last_verified: 2026-12-18
verified_against: 74d01efc96c5fd1d2254d27b8afa49392c2fc620
---

## 一句话结果

对独审补充意见做狭义返工：会话关联字段不合法或未知且目标无法绑定时，不认为资源已确认闲置；合法冲突线索同时保护两个资源；外部账本不接受不合法或互相矛盾的目标数据；测试观测器不刷新索引。

## 变更文件

- `src/core/archive-inventory.ts`
- `tests/archive-inventory.test.ts`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0835/red.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0835/green-final.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0835/typecheck-final.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0835/manifest.json`

## 逐条判据结论

- C1：未变更 detached 对象枚举与输出；原 7 项定向测试全部保留并通过，包含固定时钟、两条 detached 线共祖及具名 tag 对照。
- C2，F01/F02：缺少可信关联或未知未解析目标时阻止待归档；active 明确给出不同 checkout 与 branch 时，保留两条可能的关联。已确认为闲置且证据匹配的历史正例保持。
- C2，F03：扁平和嵌套值都验证类型与一致性，不合法的显式值不被当作字段缺失；路径和 ref 的等价形式可以并列给出；仓库、资源、当前 OID、摘要及原所有者规则保留。
- C2，F04：所有夹具 Git 观察禁用可选锁，避免测试里的只读状态命令自己的 stat 刷新写回索引。前后覆盖 Git refs、索引、工作树登记、HEAD、状态和无删除动作。
- C3：基线 `74d01efc96c5fd1d2254d27b8afa49392c2fc620`；上一版回执和证据均仍从准确父提交读回。本次釆用实际替换 Builder 身份；历史 `deveco-ds-flash` 声称与同次 DSH headless 启动记录并存，历史真实模型仍未证实。本回执不构成签署。

## 验证证据

- 先红：`node --test --test-name-pattern='D3 followup' tests/archive-inventory.test.ts`，在 `74d01efc96c5fd1d2254d27b8afa49392c2fc620` 的未改源码上新增两组夹具，实际 0/2、退出 1（`docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0835/red.log`）。
- 后绿：`node --test tests/archive-inventory.test.ts`，退出 0、9/9（含七项旧定向和两项新场景循环），原件 `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0835/green-final.log`。
- `npm run typecheck` 退出 0，原件 `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/repair-0835/typecheck-final.log`。
- 对唯一父提交的机械 `check-return` 独立于 Git diff 和哈希；执行原冻结任务包与确切本次修复基线对照。

## 未验证

冻结父版本的原场景独审 24/24、补充 11/17 与索引观测器的失败记录保留。新版不声称已复跑原独立 24 项或补充 17 项；新全量、真实会话与账本、真实归档、并发变更仍未验证。

## 自决记录

将合法冲突提示看作多个可能归属，不把一条有效线索覆盖为另一条。显式非法字段或平面/嵌套冲突不得使关联弱化；合法规范化别名保持可用。只测一次性本地临时 Git 仓。

## 需要人工复核

请在只读固定子提交复验原 24 项历史矩阵与补充 17 项、核对本回执 blob 和证据 SHA-256，并确认夹具观察不写 Git index。

## 需要决定

- needs: lead
- blocking: false
- question: 是否将本子提交送独立只读复审？
- options: (A) 精确绑定后复审；(B) 保留并补证。
- recommendation: A，复用原冻结矩阵，但不执行历史日志内容。
- consequence: 在确切新版独审未通过前，不作正式接收或下游放行。

## 经验系统交付检查

- 采纳 LESSON-GEN-009：在临时仓内验证只读与不清理约束，保全旧失败和真实退出码。

## 本次发现

无新增
