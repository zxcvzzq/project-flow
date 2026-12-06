# C3 独立性与来源 — PF-STAGE-AUD-01

## 1. CLI 台账（`node src/cli.ts runs --task=<ID> --role=<role> --json`，11 次 + 本包 1 次，exit 全 0）

命令读取的是**仓外** runner ledger（输出 path 字段：`~/.project-flow/runner-ledger/projects/project-flow-618be4ea66ffff2f/.../agent-runs.jsonl`），不是仓内 `docs/engineering/evidence/agent-runs.jsonl`：

| task[role] | entries | 内容（executor/model/attempt/exit） |
|---|---|---|
| PF-CONTRACT-01[builder] | 2 | codex/codex-sol a1 exit0；mimo/mimo-pro a1 exit0 |
| PF-CONTRACT-01-AUD[auditor] | 2 | dsh-audit/dsh-audit a1 exit0；dsh-audit a1 exit1 |
| PF-CONTRACT-01-FIX[builder] | 1 | dsh/dsh-deepseek a1 exit0 |
| PF-CONTRACT-01-FIX-AUD[auditor] | 1 | dsh-audit/dsh-audit a1 exit0 |
| PF-CHECK-01[builder] | 6 | dsh-deepseek exit1+exit0；codebuddy-hy4 a1/a2；agy-hydrogen-high exit3/exit1 |
| PF-CHECK-01-AUD[auditor] | 1 | dsh-audit/dsh-audit a1 exit0 |
| PF-CHECK-01-FIX[builder] | 1 | dsh/dsh-deepseek a1 exit0 |
| PF-GATE-01B / -AUD / -FIX / -FIX-AUD | **全 0** | 无台账行 |
| PF-STAGE-AUD-01[auditor]（本包自证） | 0 | 本席由 lead 直接派生，不经 flow run |

## 2. 仓内 jsonl（只读统计，未补造）

- `wc -l docs/engineering/evidence/agent-runs.jsonl` → **1**；该行 taskId=PF-OBS-01A2（model cc-qwen38-flash，2026-12-03）。三包 11 个任务 ID 的 `grep -c` 全为 **0**。
- `wc -l docs/engineering/evidence/quota.jsonl` → **1**（同一 runId）；四个 ID grep 均 0 → 额度/换席记录**缺失**。
- 结论：仓内两份台账不覆盖被审链——这是**来源缺失**，只能写 unverified，不能写“已排除”。GATE 线四包既无 CLI 台账行也无仓内行：其 builder/auditor 模型与会话的**唯一记录源**是回执/裁决文字与（FIX 线）仓外 manifest。

## 3. 仓外 provenance manifest（只读 `ls` + node 解析）

`~/.project-flow/provenance/projects/` 仅两目录：
- `project-flow-618be4ea66ffff2f/2e3cac8…json`：**closed=true**；attempts: builder exec=dsh actualModel=deepseek-v4-flash session=dsh:pf-check-…；auditor exec=grok actualModel=grok-4.7 session=grok:pf-check… blindInputRef=…/blinded-packet.json（目录内含 blinded-packet.json/builder-9f229100.json/grok-review.json/inventory.json，均存在）。
- `project-flow-gate01b-fix-4656b1c45c95e928/6d7cc6d…json`：**closed=true**；builder dsh/deepseek-v4-flash；auditor grok-4.7 blind-packet（目录含 blind-packet.json/builder-f36189e2.json/grok-review.json/inventory.json）。
- **907f9ec（CHECK-01 原始）与 4ddff18（GATE-01B 原始）无 manifest 文件**：原始链的 closed:false 说法（审查-PF-CHECK-01-2026-12-06.md:36）只能取自裁决文字，仓外无文件可复核 → unverified（缺 manifest 原件）。
- 注意：两 FIX manifest 的 `auditor` 槽登记的是 **grok 盲评席**；实际执行审计的 dsh-audit（deepseek 族、非盲）session 未入 attempts。manifest 闭合不等于审计席独立性被登记证明——与回执自述一致（交付-PF-GATE-01B-FIX.md:220-222），登记为口径事实 P2。

## 4. 逐包独立性判定（声明 vs 记录，引用均为本席 grep 行号）

| 包 | builder | auditor/reviewer | 同模型? | 同会话? | 先读施工证据? | 盲? | 是否把 same-model 写成 independent? |
|---|---|---|---|---|---|---|---|
| PF-CONTRACT-01 | codex-sol、mimo-pro（台账） | dsh-audit（台账 2 行含 1 次 exit1） | 跨族（codex/mimo vs dsh-audit）；模型血缘未证 | 不同（session 各异） | 未见声明 | 未声明 | 未发现此类表述 |
| PF-CONTRACT-01-FIX | dsh-deepseek | dsh-audit | 未知（两者均属 dsh 系，血缘 unverified） | 不同 | 未见声明 | 未声明 | 未发现 |
| PF-CHECK-01 | dsh-deepseek 等 6 次尝试 | dsh-audit=deepseek-v4-flash **同模型** | **是**（审查:35；交付-PF-CHECK-01-AUD.md:5,:270） | 不同 session | **是，已读 builder 证据**（:270） | **非盲** | **否**——回执:270 明确自请 lead 裁决，未称 independent |
| PF-CHECK-01-FIX | dsh（manifest） | grok-4.7 盲评（manifest + reviewRef 行 :147-:174） | 否 | 否 | blind-packet | **盲** | 未发现 |
| PF-GATE-01B | dsh-deepseek（交付-PF-GATE-01B.md:249） | dsh-audit：model 同为 deepseek 族、root name `lead`、非盲（交付-PF-GATE-01B-AUD.md:200,:210,:216） | **同族** | 不同 session（:200） | 已读（非盲） | **非盲** | **否**——:210 原文“不把它写成'已证明独立'” |
| PF-GATE-01B-FIX | dsh-deepseek | 审计=dsh-audit session-fa2edeef（deepseek 族、非盲）+ 复核=grok-47-ro 只读未跑 CLI（交付-PF-GATE-01B-FIX.md:220-222；FIX-AUD:169,:181） | 审计席同族 | 不同 session | 是（自述） | 审计席非盲；grok 席盲包 | **否**——:222 明示限制交 lead 记录 |

总判定：被审回执/裁决**没有**把 same-model 写成 independent；三包原始裁决（CHANGES_REQUESTED）+ 限制移交的表述与对象事实相符。同模型/非盲/root name `lead` 三项限制真实存在且**未被台账/manifest 消除**，只能由 lead 终裁。

## 5. 本包自身席位（如实登记）

- 起草席 MiniMax M4（CodeBuddy），不是 Astra；waiver `owner-msg-2026-12-07-m29730` 追认仍待负责人（本席不声称已批准）。
- 执行席 cc-qwen38-flash-audit-exec（本会话）；Grok 抽检席曾尝试、因 max turns 终止无可用证据——本席全部命令重新自跑，未引用 Grok 残稿。
- 与被审链的席位关系：本席 fallback `dsh-audit` 与三包审计席**同名**；Grok 4.7 家族与被审 `grok-47-ro` 复核席**同模型族**；qwen 未出现在被审链。
- 本包独立性仅由「不同会话 + 结论全部出自本席命令复算（施工证据只作待核对声明） + 事后写入范围核验（见 receipt-quality.md）」支撑；**最终独立性裁定归 lead**。
