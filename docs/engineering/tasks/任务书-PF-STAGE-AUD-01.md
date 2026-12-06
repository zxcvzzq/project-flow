# 任务书 — PF-STAGE-AUD-01（贯穿三包的独立跨包审计）

> 状态：已由 lead 审签，待执行。本任务包与任务书由 **MiniMax M4（CodeBuddy）** 起草；MiniMax M4 不是 Astra。负责人 2026-12-07 指示“这次就按你说的做”（m29730），即按 lead 推荐由 MiniMax M4 起草本批；随后负责人指出 Grok 周额度仅余约 8%，要求 Grok 与 CC qwen 分执行。据此本包改为 CC qwen 主审、Grok 仅做 C1/C2 机械抽检，`authoring` waiver 已写入任务包，替代起草豁免仍待负责人最终追认；若负责人拒绝追认，本包作废并按 Astra 起草重做。
> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review=L3。
> 起草席不得复核自身产出；本包的执行席不得是 MiniMax M4，也不得是 lead 的同一会话。

## 1. 审计对象与基线（开工前必须逐项核对）

| 事实 | 值 |
| --- | --- |
| 审计仓（lead 创建的独立检出） | `/Applications/My_everything/dsh/project-flow-stage-aud` |
| 主线基线（本包 `repo.head`） | `c423749`（完整 OID `c42374949acf5179d73b99852bd2ec620ef481fb`） |
| 交付合同 | `delivery.requireCommit=false`、`delivery.checkReturn=true`、`delivery.base=HEAD` |
| 时间盒 | primary 25 分钟 + extension 5 分钟 = 30 分钟硬上限 |
| 证据目录 | `docs/engineering/evidence/PF-STAGE-AUD-01/**` |
| 审计回执 | `docs/engineering/tasks/交付-PF-STAGE-AUD-01.md` |
| 新增经验（唯一允许的 experience 写入） | `docs/engineering/experience/GEN-PF-STAGE-AUD-01.md` |

审计对象是**主线历史中的既有提交**，不重跑已接收包的交付，不修改任何被审包。三包及其 FIX 的冻结对象如下（全部取自各裁决与任务包，审计席须自行验证可解析性，不得直接采信）：

| 包 | setup / 基线 | 交付 D | 回执 R | 审计 U / V |
| --- | --- | --- | --- | --- |
| `PF-CONTRACT-01` | `07f87e0dc548c2ba043f49736dec13f83b18770e`（任务包 `repo.head`） | `df9446ecf844bcccdbc5b3936f9e0916d2662988` | `df9446e` | 审计 `f06d4687184ee79e5c6547b7567b1f9df5d3172c`；审计 base `983b67991f5f4c81d20ecd4b1bbeeb8f69a4ef82` |
| `PF-CONTRACT-01-FIX` | `8536b8ab2862d7d177c17d0eddd4cdb774e20222`（任务包 `repo.head`） | `692d90bca6214ac44b3d01e61a96b6328eb9fb1b` | `9132354` | 审计 `26a51cc4995e3e829ac1ce931745f81ebee80c1e`；审计 base `687b3e47fbf2df867f4aa2644822dbedd1ffcb28` |
| `PF-CHECK-01` | setup 合同 `5c7d3127f288110f6073771117db932a000651d9` | `907f9ec29892046ba874f83509ac45f09a16aae2` | 阶段回执 `90e2a18eb84a80e2a882cc9581668cdbfd9c4bdb` | 审计包 `8c40896`；审计产物机械提交 `619b9de` |
| `PF-CHECK-01-FIX` | A `b585cb81e87068336ebb904950748a3917f4c3c7` | D `2e3cac8b26b766f1afd39e48d02c44d7d4d00a39` | 最终回执 `59486ad` | 复核席 `grok-47-ro`（见裁决） |
| `PF-GATE-01B` | A `f64d604f199c19391e5c41e3f59bc24aa446bccd` | D `4ddff18fb9eda8c7a0c45442a59d9815c789f610` | R `ca68843da1cb6bbae20fd74d8b16f25fc2609736` | U `151193a7ed5745aaeabb54d66f7e62a428e4f520`；V `3cd20f2b3c5b00de079561a295ff9e0a54dda992` |
| `PF-GATE-01B-FIX` | A_FIX `6c863dd5791a71621b3365f28ead7b32b29428e9` | D_FIX `6d7cc6d448ce73882f8959c9187216d5dc38332d` | R4 `6419e25c39fe68e112250feaedc21d24fe439824` | U `343d7ce0872a5875a33d41e0dd507c7cbb2d4560`；V `f29a5282be5e907f794320b292a7089dfc0aebd7`；合并 `37ceb29` / `fa0aee6` |

原审档案恢复相关对象：`bf98d67`（合入 `ca68843`）、`acbfd82`（合入 `151193a`、`3cd20f2`）、原裁决提交 `fd41464`。

开工第一步（记录原始输出，不得省略）：

1. `git rev-parse HEAD` — 记录实际 HEAD。若 HEAD 不是 `c423749` 的后代，立即停止并按 BLOCKED 上报，不得自行追平。
2. `git cat-file -t c42374949acf5179d73b99852bd2ec620ef481fb; echo "exit=$?"` — 必须为 `commit`、exit 0。
3. `git status --porcelain -uall` — 开工时必须为空（lead 的 setup 提交已包含本包与本书）。若不为空，记录实际内容并停止。
4. 记录本仓与主线的关系：`git merge-base --is-ancestor c423749 HEAD; echo "exit=$?"`。

**退出码取法（硬要求）**：不得把命令接进 `head` / `tail` / `grep` 管道再取退出码，管道会覆盖被测命令的退出码。必须写成 `git cat-file -t <sha>; echo "exit=$?"` 这类形式，或使用 `set -o pipefail` 并说明。

## 2. 目标

落实计划 57 第 99 行“W3 另做一次贯穿三包的独立审计”，并检查**封本（CONTRACT-01 seal）→ 逐项检查（CHECK-01 check_contract）→ 正式凭据（GATE-01B formal credential）**三者的版本传递：

- C1：三包链的 delivery / receipt / audit 提交可解析、无悬空、无循环、无未绑定资产；逐包写清原始裁决与 FIX 后裁决。
- C2：schema_version / plan_version / criteria 规范哈希 / gate.json / package manifest / evidence blob 的跨包一致性，至少复算 6 个关键哈希。
- C3：三个包的 builder / auditor / reviewer 实际模型与会话，是否同模型、同会话、非盲；回执是否把 same-model 写成 independent。
- C4：被审包引用的 evidence 在声明 commit 与当前基线上的可达性，至少抽查 8 条。
- C5：只读边界、回执十节、收口 `check-return` exit 0 且 errors=0、跨包结论与 P0/P1/P2。

结论取 `ACCEPTED` / `CHANGES_REQUESTED` / `BLOCKED` 之一，并给出跨包结论（可收口 / 有条件收口 / 不可收口）。

## 3. 非目标

- 不重跑已接收包的交付，不复现被审包的测试矩阵或反例探针，不重新裁决任何已接收包。
- 不改产品代码、测试、`gate.json`、`package.json`、计划、裁决、历史证据、台账、`docs/kit`。
- 不运行 `flow gate`、`auto run`、`flow push`、`flow run`；不 commit、不 push、不接触任何真实远端。
- 不跑全量 `npm test` / `npm run check` / `npm run docs:check` / `npm run typecheck`；定向 `node --test` 最多 2 个。
- 不补造 `agent-runs.jsonl` / `quota.jsonl` 行，不生成封本，不晋升任何 GEN，不改写历史回执。
- 不评价模型能力或人员，不替代负责人对独立性、正式运行授权与发布决定的裁决。

## 4. 写集与禁区

**允许写入（仅此五项，全部在审计仓内）**：

- `docs/engineering/tasks/PF-STAGE-AUD-01.task.json`
- `docs/engineering/tasks/任务书-PF-STAGE-AUD-01.md`
- `docs/engineering/tasks/交付-PF-STAGE-AUD-01.md`
- `docs/engineering/evidence/PF-STAGE-AUD-01/**`
- `docs/engineering/experience/GEN-PF-STAGE-AUD-01.md`

本包与本书通常已由 lead 在 setup 提交中包含，审计席不再改动；若确需改动，只允许在这两个路径内。

**禁区**：`src/**`、`tests/**`、`docs/DESIGN.md`、`gate.json`、`package.json`、`package-lock.json`、`models.json`、`models.example.json`、`.flow.json`、`docs/kit/**`、`docs/engineering/plans/**`、`docs/engineering/review/**`、`docs/engineering/ledger/**`、`docs/engineering/evidence/{agent-runs.jsonl,quota.jsonl,runs.jsonl,index.json,gate-latest.json,PF-GATE-01B-RECOVERY.md}`、三包及其 FIX/AUD 的全部证据目录、三包及其 FIX/AUD 的任务包/任务书/回执、三包及其 FIX/AUD 的 GEN 文件。完整清单以任务包 `forbidden_paths` 为准。

**仓外只读参考（可读、不可写）**：`~/.project-flow/provenance/projects/**`（provenance manifest 与盲包）、`~/.project-flow/experience/ledger.md`（operator 台账）、`~/.project-flow/seals/`（若不存在，如实记录不存在）。不得在这些位置写入、创建或修改任何文件。

**不 commit**：本包 `delivery.requireCommit=false`，且 `delivery.base=HEAD`。收口 `check-return --base=HEAD` 的“实际变更”取自 `git diff --name-only HEAD...HEAD`（空）并上 `git status --porcelain -uall`；若本席提交了任何内容，实际变更集合会变为空，导致 `## 变更文件` 中每一条都变成 CR-12「声明但未实际变更」。因此**必须把所有产物留在工作树/未跟踪状态，不得 `git add`、不得 `git commit`**。

## 5. 席位、独立性与只读边界（必须写进回执 `## 独立性记录`）

- 主执行席 `cc-qwen38-flash-audit-exec`（CC qwen3.8-flash，只读工具 + Bash）；失败时按序转 fallback `dsh-audit`，最后 `grok-47-audit-exec`。Grok 周额度仅余约 8%，不得把 Grok 作为主审或长跑席位。
- **分执行约定**：Grok 只做 C1/C2 机械抽检（已尝试一次，因 max turns 提前结束，未产出可用证据）；CC qwen 负责 C1–C5 全量独立审计、证据落盘与终稿。qwen 必须自己执行命令，不得把 Grok 的残稿或任何被审包回执当作独立证据；若 qwen 发现 Grok 残稿中的任何结论，须重新执行对应命令后才可引用。
- **本包执行席不得是 MiniMax M4，也不得是 lead 的同一会话。** 起草席 MiniMax M4 不参与执行与复核。
- **起草 waiver**：任务包 `authoring.waiver.approval_ref=owner-msg-2026-12-07-m29730`；`authoring.content_sha256` 绑定 MiniMax 原始草稿包（2026-12-07 01:26，SHA-256 `0b25a2e0…`）。lead 只改了执行席、estimate 与 authoring，不改 C1–C5 判据。
- **已知同模型/同名风险，必须如实记录而非回避**：被审链中 `PF-CHECK-01-FIX` 与 `PF-GATE-01B-FIX` 的只读复核席为 `grok-47-ro`（模型 `grok-4.7`），与本包 Grok 抽检席同属 Grok 4.7 模型族；被审链中 `PF-CONTRACT-01-AUD`、`PF-CHECK-01-AUD`、`PF-GATE-01B-AUD` 的审计席 profile 均为 `dsh-audit`，与本包 fallback 席同名；CC qwen 未出现在被审链中。因此本包独立性只能由「不同会话 + 未读施工证据 + 事后写入范围核验」支撑，**最终独立性裁定归 lead**。
- **只读是约定 + 流程性的，不是 OS 级强制**：只读靠角色（auditor）、workspace 沙箱与干净检出实现；因此必须事后核验：回执 `## 独立性记录` 列出 `git status --porcelain -uall` 与 `git diff --name-only` 的实际输出，逐项证明写入仅在 §4 写集内。
- 执行席 `claude-ro-safe`（`claude --safe-mode`，禁用插件市场同步）禁用 `Edit`/`Write` 工具，但允许 `Bash`；审计员必须用 `Bash` 在写集内落盘证据，并在最后消息输出完整回执（runner 从 stdout 提取第一条 `---` 起的内容写入回执文件）。不得用 `Bash` 改产品代码、被禁路径或任何写集外文件；lead 收件后核对 `git status --porcelain -uall` 与 `git diff --name-only`。
- 不得先读被审包的施工证据再形成结论：被审包的回执、证据文件、裁决只能作为**待核对声明**，不能作为独立证据。

## 6. 30 分钟时间盒与“先交骨架”规则

| 时段 | 内容 |
| --- | --- |
| 0–2 分钟 | §1 四项环境核对；建证据目录；**先写回执骨架**（见下） |
| 2–10 分钟 | C1 三包链与引用完整性（`chain.md`） |
| 10–17 分钟 | C2 版本与哈希传递，至少 6 个哈希（`version-hash.md`） |
| 17–21 分钟 | C3 独立性与来源（`independence.md`） |
| 21–24 分钟 | C4 至少 8 条 evidence 可达性（`evidence-reachability.md`） |
| 24–25 分钟 | C5 收口：补全回执、跑 `check-return --base=HEAD`（`receipt-quality.md`） |
| 25–30 分钟 | 仅在 extension 内补 unverified 项的说明；不得新开审计动作 |

**先交骨架规则（硬要求）**：

1. 开工后 2 分钟内必须先落盘 `docs/engineering/tasks/交付-PF-STAGE-AUD-01.md` 的**骨架**：front matter 六字段（`title` / `doc_type` / `status` / `owner` / `last_verified` / `verified_against`）、`## Review conclusion`（先写 `BLOCKED（进行中）`，收口时改为三选一终值）、`## 一句话结果`、`## 逐条判据结论`（C1–C5 各一行当前状态）、`## 变更文件`、`## 验证证据`、`## 未验证`、`## 自决记录`、`## 需要人工复核`、`## 经验系统交付检查`、`## 本次发现`、`## 需要决定`、`## 独立性记录`。骨架中不得留待填标记，未完成项一律写 `unverified（原因）`。
2. 骨架落盘后立即跑一次 `node src/cli.ts check-return --repo=. --task=docs/engineering/tasks/PF-STAGE-AUD-01.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-01.md --base=HEAD --json`，把这次的**真实 exit 与 findings 原文**记入 `## 验证证据` 的「先红」段（预期 exit 1，原因是骨架未完成）。这是本包 CR-06「先红后绿」的真实来源，不得用编造的红绿替代。
3. 到 **25 分钟**必须落终稿回执：已完成的判据写结论与证据，未完成的写 `unverified` + 原因 + 缺什么材料。**不得用全量测试、`flow gate` 或额外探针填时间**，不得静默续跑到 30 分钟之外。
4. extension 5 分钟只用于把 unverified 项写清楚，不用于新增审计动作。

## 7. 允许与禁止的命令

**允许（只读）**：

- `git cat-file -t <sha>`、`git cat-file -t <sha>:<path>`、`git rev-parse <sha>:<path>`、`git show <sha>:<path>`、`git log`/`git diff --name-only`（只读范围）、`git status --porcelain -uall`、`git merge-base --is-ancestor`
- `shasum -a 256`（对 `git show` 输出或工作树只读文件计算字节哈希）
- `node src/cli.ts check-return --repo=. --task=... --receipt=... --base=HEAD --json`
- `node src/cli.ts runs --task=<ID> --role=<role> --json`（只读派单台账查询；缺台账是空结果 exit 0）
- `node src/cli.ts lesson suggest --include-kit --role=auditor --json`（只读检索）
- `node -e '<只读脚本>'`（规范 JSON 序列化与 SHA-256 复算；不得写文件到仓库）
- 最多 **2 个**定向测试：`node --test tests/contract-seal.test.ts` 与 `node --test tests/check-contract.test.ts`（仅在需要确认哈希/合同语义时使用；跑不了就写 unverified）

**禁止**：`flow gate`、`flow run`、`flow auto run`、`flow push`、`flow dispatch`、`git commit`、`git add`、`git push`、`npm test`、`npm run check`、`npm run docs:check`、`npm run typecheck`、`npm run build`、`npm install`、任何写入被审包或仓外受控位置的操作。

若审计仓缺 `node_modules` 而定向测试无法运行：允许 `ln -s /Applications/My_everything/dsh/KIE-op11-p8/node_modules <审计仓>/node_modules` 这一种只读用法，**不得在 KIE 目录内写入、不得 `npm install`**（会动 lockfile 并引入网络副作用）；仍不可用则写 unverified。

## 8. 独立反例（本席必须自建，不得引用被审包材料）

本包不是“复述裁决”，必须自建以下反例并记录命令、退出码与关键输出：

- **反例 A · 悬空引用检出**：对被审裁决点名的 `R_FIX=1874e23`（`审查-PF-GATE-01B-FIX-2026-12-06.md` 称其为 builder amend 前的悬空回执）执行 `git cat-file -t 1874e23; echo "exit=$?"`，与一个确实存在的对象（如 `git cat-file -t 6419e25c39fe68e112250feaedc21d24fe439824; echo "exit=$?"`）对照。目的：证明本席的检出路径能区分可达与不可达，而不是采信裁决文字。
- **反例 B · 哈希错配检出**：取 `交付-PF-GATE-01B.md` `## 交付事实` 中任一条 evidence 的声明 blob，与 `git rev-parse 4ddff18fb9eda8c7a0c45442a59d9815c789f610:<path>` 的实际值比对；再故意用**另一个对象**（如 `c423749:<path>`）的 blob 与该声明比对，确认比较会产生差异。目的：证明哈希比对确实能失败，而不是恒真。
- **反例 C · 回执哈希冒充交付哈希**：逐包核对回执 front matter `verified_against` 是否指向交付对象而非回执提交自身或 base（`交付-PF-GATE-01B-AUD.md` 的 `verified_against` 为 `4ddff18…`，`PF-GATE-01B-RECOVERY.md` 对此有说明）。对任一包，若 `verified_against` 指向回执提交或 setup，记为发现项。
- **反例 D · 版本回退检出**：用 `git show <setup>:<task.json>` 读出 `PF-CONTRACT-01.task.json`、`PF-CHECK-01.task.json`、`PF-CHECK-01-FIX.task.json`、`PF-GATE-01B.task.json`、`PF-GATE-01B-FIX.task.json` 的 `plan_version` 与 `check_contract.planVersion`（若存在），与 `PF-CONTRACT-01-SCHEMA.md` §6「`plan_version` 只增不减」及 `PF-CHECK-01-SCHEMA.md` §2「`check_contract.planVersion` 等于 `dispatch_contract.plan_version`；若另有顶层 `plan_version`，三者相等」对照。发现版本回退或三者不等时，记为发现项并注明该约束的适用对象（封本轮换 / 同一任务包内一致性），**不得自行改写被审包**。
- **反例 E · 封本链缺失检出**：确认三包及其 FIX/AUD 任务包是否声明 `dispatch_contract`；并只读检查 `~/.project-flow/seals/` 是否存在。若均不存在，则「封本 → 逐项检查 → 正式凭据」的 seal 哈希链在本轮**未被实际使用**，C2 中封本相关项记 `unverified` 并写明观察到的事实，不得推断为已验证，也不得据此断言机制失效（机制是否可用属实现问题，不在本包范围）。

## 9. 执行步骤与证据文件

证据目录固定为 `docs/engineering/evidence/PF-STAGE-AUD-01/`，每个文件必须含：执行时间、对象 SHA、命令原文、退出码、关键输出（截断需注明“完整输出未保留”）。禁止只写结论不写命令。

### 步骤 1 — C1 三包链（`chain.md`）

1. 对 §1 表中每个 SHA 执行 `git cat-file -t <sha>; echo "exit=$?"`，记录类型与退出码。
2. 逐包写 delivery / receipt / audit 的完整 OID，并核对回执 front matter `verified_against` 指向的对象（用 `git cat-file -t` 验证该对象存在且类型为 `commit`）。
3. 引用图检查：悬空（任一被引用 SHA 不可解析）、循环（回执指向自身提交、或交付哈希与回执哈希互相冒充）、未绑定资产（被声明为受保护/封存/探针的资产既不在声明 commit 可达、也无仓外受控位置）。
4. 逐包写原始裁决与 FIX 后裁决：`PF-CONTRACT-01` 原始 `CHANGES_REQUESTED`（F1）、FIX `ACCEPTED`（残留 R1–R6）；`PF-CHECK-01` 原始 `CHANGES_REQUESTED`（F-01/F-02/F-03）、FIX `ACCEPTED`；`PF-GATE-01B` 原始 `CHANGES_REQUESTED`（F-01/F-02）、FIX `ACCEPTED` 且全包 `ACCEPTED_WITH_LIMITATION`（C4 独立保管人双端见证仍缺）。**禁止把任何原始 `CHANGES_REQUESTED` 写成通过。**

### 步骤 2 — C2 版本与哈希传递（`version-hash.md`）

至少复算以下 6 项（可更多），每项给对象、命令、退出码、实际值：

1. `PF-CONTRACT-01.task.json` 的 `criteria` 规范 JSON SHA-256（对象 `07f87e0dc548c2ba043f49736dec13f83b18770e`）。
2. `PF-CHECK-01-FIX.task.json` 的 `criteria` 规范 JSON SHA-256（对象 `b585cb81e87068336ebb904950748a3917f4c3c7`）。
3. `PF-GATE-01B.task.json` 的 `criteria` 规范 JSON SHA-256（对象 `f64d604f199c19391e5c41e3f59bc24aa446bccd`）。
4. `gate.json` 在 `4ddff18fb9eda8c7a0c45442a59d9815c789f610`、`6d7cc6d448ce73882f8959c9187216d5dc38332d`、`c423749` 三个对象上的 git blob OID 与 `shasum -a 256` 字节哈希。
5. `package.json` 在同样三个对象上的 blob OID 与字节哈希。
6. `交付-PF-GATE-01B.md` `## 交付事实` 声明的 8 条 evidence blob OID，逐条与 `git rev-parse 4ddff18fb9eda8c7a0c45442a59d9815c789f610:<path>` 比对。
7. （建议）`交付-PF-GATE-01B-AUD.md` 声明的回执 blob 与 `git rev-parse ca68843da1cb6bbae20fd74d8b16f25fc2609736:docs/engineering/tasks/交付-PF-GATE-01B.md` 比对。
8. （建议）`src/core/check-provenance.ts` 在 `907f9ec29892046ba874f83509ac45f09a16aae2` 与 `2e3cac8b26b766f1afd39e48d02c44d7d4d00a39` 上的 blob OID（FIX 前后差异）。

`criteria` 规范 JSON 的复算口径按 `PF-CONTRACT-01-SCHEMA.md` §4：递归按键名升序排序、对象内无空白、UTF-8、数组保持原顺序、禁止 `undefined`/NaN/Infinity；输入是**解析后的 `criteria` 数组**，不是文件字节。参考命令（只读，不写仓库）：

```sh
git show <sha>:docs/engineering/tasks/<ID>.task.json | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
  const t=JSON.parse(s);
  const canon=v=>Array.isArray(v)?v.map(canon):(v&&typeof v==="object"?Object.keys(v).sort().reduce((a,k)=>(a[k]=canon(v[k]),a),{}):v);
  process.stdout.write(require("node:crypto").createHash("sha256").update(JSON.stringify(canon(t.criteria)),"utf8").digest("hex")+"\n");
});'; echo "exit=$?"
```

必须回答三个问题并给依据：(a) 是否存在用后一版哈希覆盖前一版；(b) 是否存在用回执哈希代替交付哈希；(c) 是否存在用 lead 的机械提交掩盖缺口——被审裁决记载的机械提交包括 `26a51cc`（CONTRACT-01-FIX 审计产物的机械提交）、`619b9de`（CHECK-01 审计产物的机械提交）、`151193a`/`3cd20f2`（GATE-01B 原审计 setup/证据）、`343d7ce`/`f29a528`（GATE-01B-FIX 审计），逐个说明其性质、是否改变证据字节、以及是否留下未闭合缺口。

### 步骤 3 — C3 独立性与来源（`independence.md`）

1. 对每个被审包及其 FIX/AUD 包执行 `node src/cli.ts runs --task=<ID> --role=<role> --json`（只读），记录 `entries` 数、`invalid` 数与每行的 `role/executor/model/modelName/agent/effort/attempt/exitCode/failure/receiptPath`。
2. 只读统计 `docs/engineering/evidence/agent-runs.jsonl` 与 `quota.jsonl` 的行数与任务 ID 分布（不得补造行、不得改写）。
3. 与被审回执 `## 派单预算`、各裁决记载的模型/会话/沙箱描述交叉核对；仓外 provenance manifest（`~/.project-flow/provenance/projects/**`）若可读，只读核对 `closed`、`attempts[]`（`actualModel`/`sessionRef`/`parentSessionRef`/`contextFrom`/`blindInputRef`）。
4. 逐包判断：是否同模型、是否同会话、是否先读施工证据、是否非盲；并核对回执/裁决是否把 same-model 写成 `independent`。已知需核对的口径：`PF-CHECK-01` 审计为 deepseek 同模型且非盲、provenance `closed:false`；`PF-GATE-01B` 审计与 builder 同属 deepseek 族且非盲；`PF-CHECK-01-FIX` 与 `PF-GATE-01B-FIX` 的只读复核为 `grok-4.7` 且未执行 CLI。
5. 来源缺失一律写 `unverified` 并列出缺什么材料；**不得把“未找到”写成“已排除”，不得补造台账行。**
6. 记录本包自身席位关系（§5），独立性裁定留给 lead。

### 步骤 4 — C4 证据持久化（`evidence-reachability.md`）

抽查至少 8 条，逐条给 `path`、声明 commit、`git cat-file -t <commit>:<path>; echo "exit=$?"`、以及在 `c423749` 上是否仍可达，结论只写“可达”或“不可达”。必须覆盖：

- `交付-PF-GATE-01B.md` `## 交付事实` 的 8 条：`observations.json`、`boundary.md`、`regression.md`、`mapping.md`、`red-before-green.txt`、`regression-baseline-compare.txt`、`boundary-probe.txt`、`docs/DESIGN.md`。
- `交付-PF-CHECK-01-FIX.md` 引用的 `observations.json`、`stage-count.md`、`regression.md`（位于 `docs/engineering/evidence/PF-CHECK-01-FIX/`）。
- `审查-PF-CONTRACT-01-2026-12-05.md` 点名的 `docs/engineering/evidence/PF-CONTRACT-01-AUD/managed-bypass.mjs`。

必须回答：是否有证据只存在于 `/tmp` 或临时 clone；是否有证据被后续提交删除或改写（比较声明 commit 与 `c423749` 上的 blob OID）；是否有 manifest 指向仓外路径而仓内无对应对象。`PF-GATE-01B-RECOVERY.md` 记载原审档案曾不可达、已恢复——本席须独立复核 `ca68843` / `151193a` / `3cd20f2` 及其文件的可达性，**不得直接采信该索引**。不可达项按 P0/P1/P2 分级并写明影响。

### 步骤 5 — C5 只读、回执与质量（`receipt-quality.md`）

1. 记录 `git status --porcelain -uall` 与 `git diff --name-only` 的实际输出，证明写入仅在 §4 写集五项内、未命中任何 `forbidden_paths`。
2. 补全回执（§10），跑收口命令（§11），记录真实 exit 与 `summary.errors` / `summary.warnings` 原文。
3. 给出跨包结论（可收口 / 有条件收口 / 不可收口）与 P0/P1/P2 清单。

## 10. 回执要求

front matter 六字段必须齐全非空：`title`、`doc_type`、`status`、`owner`、`last_verified`、`verified_against`。`owner` 必须与任务包 `reviewer`（`lead`）不同（CR-08）。`status` 用 `AUDITED`；若 `## 未验证` 有实质内容，`status` 不得为 `DONE`/`ACCEPTED`/`MERGED`（CR-07）。

必须包含的章节（十节 + 两项）：

1. `## Review conclusion` — 首行给出 `ACCEPTED` / `CHANGES_REQUESTED` / `BLOCKED` 之一（唯一终值）。
2. `## 一句话结果`
3. `## 逐条判据结论` — C1–C5 逐条，CR-02 要求每个判据 ID 出现在正文。
4. `## 变更文件` — 逐条用反引号列出**实际写入的每个路径**（含证据文件与 GEN）。CR-12 规则：实际变更未声明是 error；声明了但未实际变更是 warning。回执自身被排除在“实际变更”之外，列出它只会产生一条 warning，可自行取舍。
5. `## 验证证据` — 必须含「先红」段（§6 第 2 步的骨架 `check-return` 真实输出，预期 exit 1）与「后绿」段（终稿 `check-return` 真实输出，要求 exit 0），以此满足 CR-06；另逐条列命令、退出码、关键输出。
6. `## Findings` — 每条给 Location（`file:line` 或 commit）、Fact、Impact、Reproduction、Recommendation，并标 P0/P1/P2。CR-05 要求每个 `file:line` 指向存在的文件与存在的行号；引用前先确认行号有效。
7. `## 派单预算`
8. `## 未验证` — 如实登记，写“未验证 + 原因 + 缺什么材料”；不得写成“已排除”。
9. `## 自决记录` — 每条一行（决定 / 理由 / 影响）；无则写“无”。
10. `## 需要人工复核` — 无则写“无”。
11. `## 经验系统交付检查` — 写“采用 / 未采用（理由）/ 新增”；无新增写“无新增”。
12. `## 本次发现` — 有新增经验必须六字段逐行 `- field: value`（触发信号 / 一句话结论 / 证据 / 适用范围 / 失效条件 / 复核日期），否则 `lesson add` 会失败；无新增写“无新增”。
13. `## 需要决定` — 六字段（needs / blocking / question / options / recommendation / consequence）；无则写“无”。
14. `## 独立性记录` — 席位、模型、起草席与执行席关系、起草 waiver 状态、`git status --porcelain -uall` 与 `git diff --name-only` 输出、以及“只读是约定而非 OS 级强制”的事实。

**不要写 `## 交付事实`**：本包 `requireCommit=false`，回执不提交；`## 交付事实` 会启用 FACT 层并要求回执已在 HEAD 封存（FACT-02），与本包交付合同冲突。命令与退出码改记在 `## 验证证据`。

## 11. 收口命令

```sh
node src/cli.ts check-return --repo=. \
  --task=docs/engineering/tasks/PF-STAGE-AUD-01.task.json \
  --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-01.md \
  --base=HEAD --json; echo "exit=$?"
```

要求：`exit=0` 且 `summary.errors=0`。warning 允许，但必须逐条列出并说明（例如 CR-12「声明但未实际变更」、CR-09/CR-11 之外的经验格式提示、`## 自决记录`/`## 需要人工复核` 缺失提示）。若出现 error：按提示修正**回执**（只允许改 §4 写集内的文件），不得改任务包判据、不得改被审包、不得放宽判据。

若 `check-return` 无法达到 errors=0（例如环境或规则限制），如实记录真实 exit 与 findings 原文，结论按 §12 处理，不得伪造通过。

## 12. 失败处理

- 额度/429 类信号：转 fallback 席 `dsh-audit`，保留已产出证据；记录切换事实。
- 登录/凭据问题：立即停止上报，先修登录，不视作席位不可用继续切换。
- 其它失败（进程/网络中断且有部分产物）：优先恢复同一会话续跑（Codex `codex exec resume <session-id>` 或 `--last`），在回执记录 session id 与 resume 次数；仅当会话不可用或输入实质变化才新起。
- HEAD 漂移、工作区开工时不 clean、审计仓不是 `c423749` 的后代：停止，结论 `BLOCKED`，写明观察到的事实。
- 判据不过：`CHANGES_REQUESTED` + 具体缺项；不改代码、不降级判据、不修改任务包。
- 时间到 25 分钟仍未完成：落终稿回执，未完成项写 `unverified`，不得静默续跑。

## 13. 交回

回执与全部证据留在审计仓工作树（不 commit、不 push）。`node src/cli.ts runs --task=PF-STAGE-AUD-01 --role=auditor --json` 为只读台账查询（缺台账是空结果 exit 0）。后续 gate、GEN 晋升评审、push、批次验收记录与独立性裁定均由 lead 执行并向负责人汇报；本席不代替这些决定。
