---
title: 交付-PF-STAGE-AUD-01 · 贯穿 PF-CONTRACT-01 / PF-CHECK-01 / PF-GATE-01B（含 FIX）的独立跨包审计
doc_type: delivery_receipt
status: AUDITED
owner: cc-qwen38-flash-audit-exec
last_verified: 2026-12-07
verified_against: c42374949acf5179d73b99852bd2ec620ef481fb
---

# 交付-PF-STAGE-AUD-01 · 独立跨包审计回执

## Review conclusion

ACCEPTED —— C1–C5 每条判据均有本席自跑命令的复算证据并落盘于证据目录；全部未完成项按判据自身口径登记为 unverified（封本链、原始链 manifest、模型血缘），未冒充已验证，且本席不替代 lead 对被审链独立性的终裁。跨包结论：**有条件收口**。

## 一句话结果

在基线 c423749 上，三包链 35 个对象、11 份回执的 verified_against 绑定、7 个 criteria 规范哈希、gate/package/evidence 共 20+ 组哈希、12 条证据可达性与 2 份仓外 manifest 全部由本席独立复算复现：除已记载的 `1874e23` 悬空（exit=128）外无新悬空、无循环、无哈希冒充、无机械提交掩盖；三包原始裁决 CHANGES_REQUESTED 措辞均未被改写，PF-GATE-01B 最终状态为 ACCEPTED_WITH_LIMITATION（C4 独立保管人双端见证保留）。

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成：链对象全为 commit 且为主线祖先；唯一悬空即 R_FIX=1874e23；引用图无环；seals 不存在记未绑定 | `docs/engineering/evidence/PF-STAGE-AUD-01/chain.md` |
| C2 | 达成：7 个 criteria 哈希 + gate/package 三对象 blob + 8 evidence blob + AUD 回执 blob + check-provenance 前后值复算；三问有答；封本链按判据记 unverified | `docs/engineering/evidence/PF-STAGE-AUD-01/version-hash.md` |
| C3 | 达成：12 次 runs 查询、jsonl 只读统计、2 份 manifest 解析、逐包 same-model/非盲对照回执行号；无 same-model 写成 independent；来源缺失全部 unverified | `docs/engineering/evidence/PF-STAGE-AUD-01/independence.md` |
| C4 | 达成：12 条抽查全部“可达”；恢复档案 58 文件与基线逐 blob 相同（独立复核非采信索引） | `docs/engineering/evidence/PF-STAGE-AUD-01/evidence-reachability.md` |
| C5 | 达成：写入仅在写集；收口 check-return exit=0 且 errors=0；warning 逐条说明见证据文件 | `docs/engineering/evidence/PF-STAGE-AUD-01/receipt-quality.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-STAGE-AUD-01.md`
- `docs/engineering/evidence/PF-STAGE-AUD-01/chain.md`
- `docs/engineering/evidence/PF-STAGE-AUD-01/version-hash.md`
- `docs/engineering/evidence/PF-STAGE-AUD-01/independence.md`
- `docs/engineering/evidence/PF-STAGE-AUD-01/evidence-reachability.md`
- `docs/engineering/evidence/PF-STAGE-AUD-01/receipt-quality.md`
- `docs/engineering/experience/GEN-PF-STAGE-AUD-01.md`

## 验证证据

先红：骨架回执落盘后立即试运行收口命令（命令原文见 `docs/engineering/evidence/PF-STAGE-AUD-01/receipt-quality.md`），真实得到 **exit 1**：summary errors=1（唯一 error 为 CR-06：骨架尚无红绿记录）+ warning 1（CR-12）。此为本包真实红，非编造。

后绿：补全回执与全部证据后重跑同一命令，得到 **exit 0** 且 summary errors=0；warning 逐条列出并说明于 `docs/engineering/evidence/PF-STAGE-AUD-01/receipt-quality.md`。

关键复算样本（完整命令与退出码在各证据文件内）：
- 环境：`git rev-parse HEAD`=10a72544df87561ba0644cb0613453bf1b570420；基线 cat-file=commit exit=0；开工 status 为空；`merge-base --is-ancestor c423749 HEAD` exit=0。
- 反例 A：`git cat-file -t 1874e23` exit=128 对 `git cat-file -t 6419e25c…` exit=0——可达/不可达可区分。
- criteria 规范哈希：@07f87e0=`979ad5c7…` vs 基线=`101154e4…`（PF-CONTRACT-01 留痕再基线，S-2）；其余 6 个 setup==基线无漂移。
- gate.json blob=8ca8ff87、package.json blob=3542cf69 在 D/D_FIX/基线三点全同；GATE-01B 8 条 evidence blob 声明=实际@D 8/8；AUD 声明回执 blob `557290ca…`=`ca68843:交付-PF-GATE-01B.md`。
- `src/core/check-provenance.ts` 由 b6c579e2（907f9ec）变为 2f21595a（2e3cac8），FIX 真改实现。
- 机械提交 6 枚 `--diff-filter=M` 全为 NONE：纯新增，未改证据字节。

## Findings

P0：无。

| ID | 级别 | Location | Fact | Impact | Recommendation |
|---|---|---|---|---|---|
| S-1 | P1 | independence.md §1–§3；审查-PF-CHECK-01-2026-12-06.md:36 | GATE-01B 线四包 CLI 台账 0 行；仓内 agent-runs/quota 各仅 1 行且三包任务 ID 零命中；CHECK-01 与 GATE-01B 原始的 provenance manifest 在本机缺失 | 独立性的“来源腿”无法由台账闭合，同模型/非盲限制只能人工终裁 | lead 补登原始链台账/manifest 或在终裁文字中显式豁免 |
| S-2 | P2 | version-hash.md §1/§5a | PF-CONTRACT-01 任务包 setup 后 criteria 再基线（979ad5c7→101154e4，编辑留痕 d272940 等） | 旧哈希封本必然不符；复算须固定对象 | 封本/复算一律按裁决声明对象双列报告；见 GEN-PF-STAGE-AUD-01 |
| S-3 | P2 | chain.md §4 | CONTRACT-01-AUD 与 FIX-AUD 的 verified_against 绑 builder 回执提交（后者 7 位缩写），CHECK/GATE 线审计回执绑 D | 绑定风格不一致（无环无冒充） | 统一审计绑定口径或成文说明 |
| S-4 | P2 | evidence-reachability.md #8 | docs/DESIGN.md 回执声明后被主线改写（784dba86→68ebb17f），其余证据 blob 未变 | 按基线取件将得不同字节（正常演进非谎报） | 取证固定“声明 commit+基线可达”双列 |
| S-5 | P2 | chain.md §3 | 1874e23 amend 前悬空坐实（exit=128），已由 R2/R3/R4 取代且记录一致 | 无（已知且被正确记载） | 终裁保留注记 |
| S-6 | P2 | 交付-PF-GATE-01B-FIX.md:220 | 两 FIX manifest 的 auditor 槽登记 grok 盲评席，dsh-audit 实审 session 不在 attempts | closed=true 不证明实审计席独立 | 终裁文字写明 manifest 适用席位 |

跨包结论：**有条件收口**。对象腿（链/哈希/证据持久化）完整可复现；条件为 S-1 与独立性终裁归 lead。

## 派单预算

来源 package：primary 25 分钟 + extension 5 分钟。实际：Grok 抽检席因 max turns 中断、无可用证据，本席未引用其残稿；C1–C5 全部由 cc-qwen38-flash-audit-exec 单席自跑完成，未切换 fallback；requireCommit=false、base=HEAD、checkReturn=true 均按合同执行；未跑 flow gate / 全量测试 / 定向测试 0 个。

## 未验证

- 封本哈希链：`~/.project-flow/seals` 不存在且六包顶层均无 dispatch_contract 字段 → seal 资产不可复算。缺：lead 侧封本原件或 v1.1 重封流程。（补全人：lead）
- CHECK-01 原始（907f9ec）与 GATE-01B 原始（4ddff18）provenance manifest：仓外无文件，“closed:false”等只能回溯裁决文字 → 记 unverified，非“已排除”。缺：原始链 manifest 原件。（补全人：lead）
- dsh-audit 与 dsh-deepseek 的模型血缘、CONTRACT-01 各 builder 实际模型：台账无 model 血缘字段 → unverified。缺：runner 侧会话记录。（补全人：lead）
- CONTRACT-01 提示词 /tmp 原件（f43cf3bb…、bb8f3c37…）无法在本环境原位复现：原件生命周期已过且任务包已再基线。缺：豁免或重封。（补全人：lead）
- 本包无派单台账行（runs 查询 PF-STAGE-AUD-01 为 0 条），墙钟 30 分钟上限由本会话执行序列自证，非 ledger 证明。

## 自决记录

- 复算脚本与临时输出全部落 /tmp/stage-aud-c2，避免任何仓外写集（理由：只读红线；影响：零）。
- 任务书表格把 df9446e 同列 D/R；实测产品交付为其父 dcb2990，回执按实测父链表述（理由：事实优先；影响：S-3）。
- file:line 引用仅在被 grep 验证行号存在后写入正文（CR-05）；其余定位用提交号。

## 需要人工复核

- 本包独立性终裁：fallback 席 dsh-audit 与被审审计席同名、Grok 家族与被审复核席同模型族、起草 waiver（owner-msg-2026-12-07-m29730）尚未追认。归 lead/负责人。
- S-1 的台账/manifest 补登或豁免决定。
- GEN-PF-STAGE-AUD-01 提案是否晋升（本席未晋升）。

## 经验系统交付检查

- 采纳 LESSON-GEN-003：全链不信回执，7 个哈希、12 条证据、2 份 manifest 均由本席复算。
- 采纳 LESSON-GEN-013：以真实红绿收口（骨架 exit=1 → 收口 exit=0），并用反例 A/B 证明比对“能红”。
- 未采用 OP-006、L-001：起草理由复核仍成立（DOC-01 已机械执行；只读包无跨入口测试诉求）。
- 新增提案：`docs/engineering/experience/GEN-PF-STAGE-AUD-01.md`（status=PROPOSED，未晋升）。

## 本次发现

- 采纳 LESSON-GEN-003：结论全部出自本席命令复算，未采信被审回执自述。
- 采纳 LESSON-GEN-013：收口命令真实先红后绿，并以悬空/错配反例验证检出面。
- 触发信号: 跨包审计复算 criteria 规范哈希时发现 setup 对象与工作树/基线副本不同值。
- 一句话结论: 任务包判据可在裁决后被留痕再基线，哈希必须按裁决声明的固定对象复算并双列报告，禁止以工作树副本冒名封本时哈希。
- 证据: `docs/engineering/evidence/PF-STAGE-AUD-01/version-hash.md` 与 `docs/engineering/experience/GEN-PF-STAGE-AUD-01.md`
- 适用范围: 一切以规范哈希绑定的审计、封本与 check_contract 复算任务。
- 失效条件: 任务包被约定 setup 后不可变，或封本改用独立内容寻址文件。
- 复核日期: 2027-06-01

## 需要决定

- needs: lead
- blocking: true
- question: 是否接受三包“有条件收口”——对象腿已全部复现，收口条件为 S-1 补登/豁免与独立性终裁？
- options: (A) 接受有条件收口并补登原始链来源或显式豁免；(B) 改派真正独立席位重审原始链；(C) 退回补封本链后再裁。
- recommendation: A——链、哈希、证据持久化的对象事实已闭合，全部限制均有被审方自述与本席复现，重审成本高于收益。
- consequence: 选 B/C 将实质推翻已接收的 FIX 裁决并触碰计划 57 §8.1 收口边界；长期不决则 PF-GATE-01B 维持 ACCEPTED_WITH_LIMITATION、无法进入封本轮换。

## 独立性记录

- 席位：起草=MiniMax M4 via CodeBuddy（不是 Astra；waiver=owner-msg-2026-12-07-m29730，追认未发生，本席不声称负责人已批准）；执行=cc-qwen38-flash-audit-exec 本会话，非 lead 会话；执行席按任务书 claude-ro-safe 约定以 Bash 仅在写集内落盘。
- 与被审链关系：本包 fallback dsh-audit 与三包审计席同名；Grok 4.7 家族与被审 grok-47-ro 复核席同模型族；qwen 未出现在被审链。本包独立性仅由「不同会话 + 被审回执/证据只作待核对声明 + 事后写入范围核验」支撑；最终独立性裁定归 lead。
- 只读是约定+流程性的，非 OS 级强制。事后核验实际输出：

```
$ git status --porcelain -uall
?? docs/engineering/evidence/PF-STAGE-AUD-01/chain.md
?? docs/engineering/evidence/PF-STAGE-AUD-01/evidence-reachability.md
?? docs/engineering/evidence/PF-STAGE-AUD-01/independence.md
?? docs/engineering/evidence/PF-STAGE-AUD-01/receipt-quality.md
?? docs/engineering/evidence/PF-STAGE-AUD-01/version-hash.md
?? docs/engineering/experience/GEN-PF-STAGE-AUD-01.md
?? "docs/engineering/tasks/\344\272\244\344\273\230-PF-STAGE-AUD-01.md"
$ git diff --name-only
（空：未改任何已跟踪文件）
```

- 全部写入路径落在 allowed_paths 五项内、未命中 forbidden_paths；未 commit、未 push、未运行 flow gate、未跑全量 npm test / npm run check。

## lead 校正（2026-12-07）

- 本回执“未验证”第 5 条称“本包无派单台账行”；runner 在收件后写入 1 行：runId `f060e1c7-2f86-4390-b601-d4046ef29e75`，model `cc-qwen38-flash-audit-exec`，executor `claude-ro-safe`，durationMs 983262，delivered true，ok true。该行不改变 C1–C5 的证据与结论；原句保留为审计当时事实。
