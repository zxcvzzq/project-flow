---
title: 交付-PF-EFF-05-FIX
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 67065548698f79c2eed011b5b6f054ac0db13ccc
---

# 交付记录：PF-EFF-05-FIX committed receipt facts must not be bypassed by section removal

## One-line result

check-return 的事实层不再信任工作区的"退出声明"：提交于 HEAD 的回执密封了 `## 交付事实` 后，仅在工作区删除该 section 现在以 FACT-02 error 失败（同时点名 committed blob 与工作区副本两个哈希），其余 FACT 规则继续以 committed 副本对账（先红：修复前同场景 exit 0/errors=0；后绿：修复后 exit 1，F14 回归固化）；FACT-05 的"仅工作区存在"分支由 F15 断言真实消息、不再被 FACT-02 短路（AUD-02 覆盖缺口闭合）；重复相同的 evidence 条目在解析层按首次出现确定性去重（F16 + 2 个 parser 单测）；全量 `npm run check` 963/963 exit 0。

## Criteria matrix

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 通过：独立场景复现审计 varF（修复前 exit 0/errors=0，committed `cdf639fb…` vs 工作区 `44a7fb65…`）；修复后同输入 exit 1，FACT-02 `section-removal bypass` 双哈希点名，余下规则跑 committed 副本；套件内 F14(a) 健康事实仅 FACT-02、F14(b) committed changedCount=999 时 FACT-04 照引 999 | `docs/engineering/evidence/PF-EFF-05-FIX/C1.md` |
| C2 | 通过：F15 以 committed 回执 + 仅工作区证据断言逐字 FACT-05 消息（`exists in the working tree but is not committed`）并断言无 FACT-02；varJ 独立场景 errors=1 单条命中；F9 更名消除 overclaiming | `docs/engineering/evidence/PF-EFF-05-FIX/C2.md` |
| C3 | 通过：`parseEvidence` 新增确定性 else 分支——相同/弱化重复折叠进首次出现、含 blob 重复并入首位、唯一条目顺序不变；2 个聚焦 parser 夹具 + F16（修复前 FACT-05 drift 双发 → 修复后单发） | `docs/engineering/evidence/PF-EFF-05-FIX/C3.md` |
| C4 | 通过：typecheck exit 0；`npm run check` exit 0，963/963/0（≥958）；`git diff --name-only 4cc47c5` ⊆ allowed_paths，forbidden 全干净；本回执 check-return 终验（errors=0）见「验证证据」密封两段实况 | `docs/engineering/evidence/PF-EFF-05-FIX/C4.md` |
| C5 | 交付审计件而非结论：C5.md 提供独立复审工具包（复现脚本 repro-varF.sh、双方向步骤、旁路面枚举、已知边界声明）+ builder 自查结果（明确标注非独立）；独立结论由 auditor slot 填写，本会话不自证 | `docs/engineering/evidence/PF-EFF-05-FIX/C5.md` |

## Changed files

- `src/core/receipt.ts`
- `src/commands/check-return.ts`
- `tests/check-return-core.test.ts`
- `tests/check-return-diff.test.ts`
- `docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md`
- `docs/engineering/evidence/PF-EFF-05-FIX/C1.md`
- `docs/engineering/evidence/PF-EFF-05-FIX/C2.md`
- `docs/engineering/evidence/PF-EFF-05-FIX/C3.md`
- `docs/engineering/evidence/PF-EFF-05-FIX/C4.md`
- `docs/engineering/evidence/PF-EFF-05-FIX/C5.md`
- `docs/engineering/evidence/PF-EFF-05-FIX/repro-varF.sh`
- `docs/engineering/experience/GEN-PF-EFF-05-FIX.md`
- `docs/engineering/tasks/交付-PF-EFF-05-FIX.md`

## Verification evidence

先红（测试先行，实现未动，基线 4cc47c5）：

- `node --test tests/check-return-core.test.ts tests/check-return-diff.test.ts` → **exit 1**：tests 61 / pass 57 / fail 4；红集 = F14、F16、两个 dedup 夹具。F14 断言消息即 varF 实况：`section removal must not pass: … errors=0 warnings=1`。F15 在红态即绿（它闭的是覆盖缺口，非实现缺陷，见 C2.md §1 如实标注）。
- 独立场景 varF（repro-varF.sh 于修复前树）→ **exit 0**、errors=0、零 FACT 检出；committed blob `cdf639fb1921a31c195d111aabfc40a920ff0374` vs 工作区 `44a7fb65cbc032196cc8b829aaf1573a05c1033c`（self_check 第 1 条的精确哈希对）。

后绿（实现后）：

- 同一命令 → **exit 0**：61/61；`npm run check` → **exit 0**：typecheck 0 错误，tests 963 / pass 963 / fail 0。
- 同场景重放（修复后 CLI，同两个 blob 哈希）→ **exit 1**，唯一 FACT error：`FACT-02 section-removal bypass: … hashes to 44a7fb65… and carries no ## 交付事实 section, but the committed receipt blob cdf639fb… at HEAD seals delivery facts; the committed blob is authoritative`；完好对照场景 → exit 0/errors=0（无健康回执回归）。
- 反向（self_check 第 2 条，「曾经通过、现在失败」类的对偶）：committed changedCount=999、工作区改"对"为 2 → exit 1，FACT-02 + 两条 FACT-04 照引 **committed 的 999**（工作区副本不被采信）；FACT-05 仅工作区证据场景 varJ → exit 1、errors=1、命中逐字消息且无 FACT-02，随后按正当路径提交该证据文件后转为设计的 FACT-03 stale（C2.md §2）。
- 本回执自身的密封对照（self_check 第 1 条延伸）：批前基线（facts.base、--base）`4cc47c50f0a655e5aada7c1049e039e9c479c69f`；实现/证据提交（facts.head、verified_against）`67065548698f79c2eed011b5b6f054ac0db13ccc`；证据 blob（D1 时点）：C1 `bea6ec3086c68592dcce555f46f35dfead9ba367`、C2 `0692664f6917522c07548a22ce94b63f1aead151`、C3 `90f8f5bf3ede4ac0c482bc71605be38f8d1c27ae`、C4 `0ebc3dcb3e3d8e0ae9dab8136d7a94fee62cc005`、C5 `c80e4eb64e738b51426d2bd7addab39cc692bdde`。回执不声明自身 blob（自指）；由 check-return 比较 `git rev-parse HEAD:docs/engineering/tasks/交付-PF-EFF-05-FIX.md` 与工作区 `git hash-object` 完成密封。
- 密封前运行 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-05-FIX.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-05-FIX.md --base=4cc47c5` → **exit 1**，`FACT-02 receipt is not committed at HEAD 67065548698f79c2eed011b5b6f054ac0db13ccc; the working-tree facts are not sealed`，errors=1（设计好的红，证明未密封回执不被放行）。
- receipt-only 提交后同命令复跑 → **exit 0**，`errors=0 warnings=1`（唯一 warning 是 CR-12 对回执载体自身的「声明但未计入 diff」，与 PF-EFF-05 批次口径一致）；追加本段后再次 receipt-only 提交并对最终 committed blob 复跑，仍 **exit 0 / errors=0**（审计方可直接复跑核验）。

## Unverified

- C5 的独立复审结论未产生（builder 不得自证）；工具包与自查记录在证据里，ACCEPTED/CHANGES_REQUESTED 由 auditor slot / 主会话裁决。
- 通过 receipt-only 提交移除事实段（推进 HEAD 去密封）仍会落回 opt-in 沉默——这是已声明的边界（计划文档 FIX 段），封堵属 PF-EFF-06 接线；本包未实现。
- 仅在本机 macOS + 当前 git 版本实测；Windows/Linux、老版本 git 的 `rev-parse HEAD:<path>` / `hash-object` / 非 ASCII 路径行为未验证。
- 大规模仓库/超长 diff 下新增的 committed 探测（每回执 +3 次 git 只读调用）未压测。
- `flow evidence add` 台账归档、gate、push 属主会话步骤，未执行。

## Self-decisions

- 环境自决 / 本 worktree 的 `node_modules` 是指向兄弟签出的悬空符号链接（`tsc: command not found`，与 PF-EFF-05 同类）：解除符号链接、仅在本 worktree `npm install`（4 个 devDeps 包），`package-lock.json` 随后还原为提交态；不改任何仓库交付文件。
- 红线实现选择 / opt-in 探测与验证同源：`!workingFacts.sectionFound` 不再直接 return，而是解析 committed 副本——committed 也无 section 才算 legacy（F2 逐字节保留）；有 section 即 FACT-02 error 并以 committed 副本继续跑 FACT-01/03/04/05（F14 双方向）。
- 失败封闭 / committed blob 存在但 front matter 不可解析且工作区副本无 section 并已漂移：按 FACT-02 error 处理（无法证明"从未密封"时不静默放行）；纯 legacy（两侧均无 section，committed 副本正常）仍完全沉默。
- 去重位置自决 / 折叠放在 `parseEvidence`（解析层唯一权威）而非 check-return 循环内：所有消费方共享同一去重语义；冲突 pair 的重复条目一并丢弃（[b1,b2,b1] → 全清），与"从不猜测"一致。
- 证据卫生 / 场景复现日志写到临时仓库外（首轮日志写进 varG 被 CR-12 计为未声明变更、污染计数，已重跑）；varJ 构造为除目标 FACT-05 分支外零 error。
- 收尾时序 / 「验证证据」最后两条 run 结果在 D1 之后以 receipt-only 提交追加：facts.head..HEAD 仅涉回执路径，FACT-03 允许；追加后对最终 committed blob 复跑（见「交付事实」与下段实况）。

## Human review required

- 主会话派发独立 auditor 槽按 C5.md §A 复跑双方向并填写 §D 结论栏；builder 自查不能替代。
- 主会话复核：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-05-FIX.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-05-FIX.md --base=4cc47c5` → errors=0；再决定 gate / evidence add / push。
- GEN-PF-EFF-05-FIX.md 为提案：`lesson add`/`lesson promote` 由主会话与启动包 owner 裁决。
- 已知边界（HEAD 推进式去密封）是否可接受、还是要求 PF-EFF-06 强制，需 lead 定夺。

## Experience delivery check

- 任务书 `## Experience` 检索记录：「RF-1 and R4 both failed on receipt/blob mismatch; this package makes the check factual.」；candidates 为空（主会话检索结论，无注入条目可采纳/拒绝）。
- project ledger: 无新增命中要求；generic library: 本次未注入（`docs/kit` 未读取、未改动）。
- 新增经验 1 条（提案）：见「本次发现」六字段 + `docs/engineering/experience/GEN-PF-EFF-05-FIX.md`（已按通用化口径改写，非项目文本复制）。

## Findings

- 触发信号: 校验层用工作区副本决定是否适用，却用 committed 对象做实际比对
- 一句话结论: opt-in 探测与验证必须同源——只要验证以 committed blob 为权威，"是否声明了事实"也必须读 committed blob，否则删除声明段就变成静默退出开关
- 证据: varF 修复前 exit 0/errors=0 → 修复后 exit 1（同 blob 哈希对 cdf639fb/44a7fb65）；F14/F15/F16 与 2 个 parser 夹具先红后绿，全量 963/963
- 适用范围: 一切"声明块+外部权威对象对账"的校验器：交付回执、审计 manifest、lockfile/attestation 门禁
- 失效条件: 校验器读不到 commit 库；或流程允许"推进 HEAD 去密封"为合法步骤（此时需显式评审而非工作区探测）
- 复核日期: 2027-03-04

## Decisions required

无

## 派单预算

- effective 45 + extension 20 分钟；primary cc-qwen38-flash（本会话）；fallback mimo-flash 未启用（无配额信号，未换道）。
- requireCommit: true / checkReturn: true / delivery.base: HEAD（=4cc47c5）——按「D1 实现+证据、D2 仅回执、D3 仅回执追加」本地提交满足，未 push。
- 实际耗时未在本会话内计时，核算以派发台账时间戳为准。

## 交付事实 (delivery facts)

```json
{
  "base": "4cc47c50f0a655e5aada7c1049e039e9c479c69f",
  "head": "67065548698f79c2eed011b5b6f054ac0db13ccc",
  "changedCount": 12,
  "commands": [
    { "command": "node --test tests/check-return-core.test.ts tests/check-return-diff.test.ts (pre-fix)", "exitCode": 1, "total": 61, "passed": 57, "failed": 4 },
    { "command": "node --test tests/check-return-core.test.ts tests/check-return-diff.test.ts (post-fix)", "exitCode": 0, "total": 61, "passed": 61, "failed": 0 },
    { "command": "node src/cli.ts check-return --repo=/tmp/pf-eff-05-fix-v1/varG --base=66811b0b (varF, pre-fix tree)", "exitCode": 0 },
    { "command": "node src/cli.ts check-return --repo=/tmp/pf-eff-05-fix-v1/varG --base=66811b0b (varF, fixed tree)", "exitCode": 1 },
    { "command": "npm run typecheck", "exitCode": 0 },
    { "command": "npm run check", "exitCode": 0, "total": 963, "passed": 963, "failed": 0 },
    { "command": "node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-05-FIX.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-05-FIX.md --base=4cc47c5 (before receipt commit)", "exitCode": 1 }
  ],
  "evidence": [
    { "path": "docs/engineering/evidence/PF-EFF-05-FIX/C1.md", "blob": "bea6ec3086c68592dcce555f46f35dfead9ba367" },
    { "path": "docs/engineering/evidence/PF-EFF-05-FIX/C2.md", "blob": "0692664f6917522c07548a22ce94b63f1aead151" },
    { "path": "docs/engineering/evidence/PF-EFF-05-FIX/C3.md", "blob": "90f8f5bf3ede4ac0c482bc71605be38f8d1c27ae" },
    { "path": "docs/engineering/evidence/PF-EFF-05-FIX/C4.md", "blob": "0ebc3dcb3e3d8e0ae9dab8136d7a94fee62cc005" },
    { "path": "docs/engineering/evidence/PF-EFF-05-FIX/C5.md", "blob": "c80e4eb64e738b51426d2bd7addab39cc692bdde" }
  ]
}
```
