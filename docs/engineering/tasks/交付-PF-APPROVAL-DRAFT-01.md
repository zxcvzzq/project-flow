---
title: 交付记录 · PF-APPROVAL-DRAFT-01
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-d1
last_verified: 2026-12-18
verified_against: da9ec16ca8bab227c26c72ea8177db09cdab512e
---

# D1 · 本地未签门禁草稿

## 一句话结果

`flow gate approval new` 只创建显著标记 `UNSIGNED`、无授权的本地文档；`flow gate approval status` 只读核对批次和 Git HEAD，过时则指出新的复核对象。两条入口不发送、不启动、不验证、不授权正式门禁。

## 变更文件

- `src/cli.ts`
- `src/commands/gate.ts`
- `src/core/approval-draft.ts`
- `tests/approval-draft.test.ts`
- `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/positive.md`
- `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/negative.md`
- `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/baseline.log`
- `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/verification.log`
- `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/manifest.json`

回执本身随同提交，依机械差异规则不另列。

## 逐条判据结论

| 判据 | Builder 结果 | 证据 |
|---|---|---|
| C1 | 本地夹具满足，非正式授权 | `positive.md` 保存创建、新鲜、过时三个实际输出；SHA-256 以顺序固定的复核输入复算一致。 |
| C2 | 本地拒绝和只读检查满足 | `negative.md` 保存拒绝已有文件、缺环境、批次不一致；定向套件另查无签发选项、无效预算、重复范围和错误摘要。 |
| C3 | 仅冻结写集 | 起点为 B1 接收提交 `da9ec16ca8bab227c26c72ea8177db09cdab512e`。清单绑定实际文件、相对路径、字节、SHA-256 和 Git blob，外层接收时固定最终提交。 |

## 验证证据

**先红**：固定基线上 `gate approval new` 退出 2，未落盘；原始输出见 `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/baseline.log`。

**后绿**：修改后创建退出 0、读取当前退出 0、HEAD 改变或不符批次退出 1、缺环境和输出已存在退出 2。结果和输出见 `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/positive.md`、`docs/engineering/evidence/PF-APPROVAL-DRAFT-01/negative.md`。旧草稿字节不变。

`node --test tests/approval-draft.test.ts` 和 `npm run typecheck` 的实际退出见 `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/verification.log`。

## 未验证

未运行真实或正式 gate，未签发、发送、验签或采纳任何授权；未验证外部环境、其他平台及正式工作流，不声称全量回归或独立验收。Builder 结果仅适用于本次普通 Git/CLI 一次性夹具。

## 自决记录

草稿采用专有 schema 和 `.draft.json` 文件名，使用独占创建，不读正式 gate 配置。显式复核输入为完整 HEAD、批次、范围、环境目标和整数预算；不含时钟和签名字段。比较命令只读，不把当前状态称为批准。

## 需要人工复核

审阅确定性、Git 状态变更、批次边界及文件保留，确认没有触达真实门禁。

## 需要决定

- needs: lead
- blocking: false
- question: 独立复核是否确认本地未签草稿行为满足 C1/C2？
- options: (A) 按固定提交复核；(B) 对不符合判据的行为退修。
- recommendation: A，保持正式判据和授权未验证。
- consequence: 本次仅可结算离线草稿行为，不能代替正式负责人决定。

## 经验系统交付检查

采纳 LESSON-GEN-009 的环境边界原则：目标环境必须显式声明，测试使用本地一次性夹具，不运行真实 gate。

## 本次发现

- 采纳 LESSON-GEN-009：环境目标缺失拒绝写草稿，当前状态不表示授权。
