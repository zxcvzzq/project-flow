---
title: 交付记录 · PF-EXP-01-AUD 独立审计
doc_type: delivery_receipt
status: AUDITED
owner: independent-auditor
last_verified: 2026-12-06
verified_against: 4408cdc45bf7da7ee95f72269463b2766789ce88
---

# 交付记录 · PF-EXP-01-AUD

## Review conclusion

CHANGES_REQUESTED — C1/C3/C4/C5 独立复现成立（C3 带 F-03 限制），但 C2 的“含义不明的空候选”和“只在 note 记录来源不可读”两种状态被渲染成 `检索无命中`，违反冻结 C2“不能从空列表推断无命中”（F-01，P1）。

## 一句话结果

在 `B=9c21049`、`D=4408cdc`、`R=12eea7d` 上用独立夹具、真实 CLI、B/D 字节对照和 112 个历史包解析回归核验了 C1–C5：共享解析的三入口反例全部 exit 2 且点名、旧包 brief/dispatch 四流逐字节一致、EXP-01/CR-09/CR-11 的 0/1/2 语义成立、DESIGN 四步与临时三库落点一致、typecheck/定向 234/全量 1171/docs:check 全绿、R 上以 B 为基线 check-return exit 0；唯一判据失败是 C2 对模糊或缺源 note 的 `检索无命中` 断言。

## 变更文件

- `docs/engineering/tasks/交付-PF-EXP-01-AUD.md`
- `docs/engineering/evidence/PF-EXP-01-AUD/**`

> lead 归档补记：只读审计席位按任务书只声明回执自身；为让证据目录进入 CR-12 声明范围，lead 在此补一行目录声明，不改变审计结论与证据。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 共享解析与历史兼容 | **Met** | 4 正例 × 3 入口 exit 0；21 反例 × 3 入口全部 exit 2、点名 `experience…` 字段/索引、无堆栈、无 `--out`、三库/夹具零副作用；省略 `experience` 的旧包 B/D brief 与 dispatch 四流逐字节相同（brief `4ccbc30b…`、dispatch `25e3a4c2…`）；4 个真实无 experience 旧包 B/D 相同；B 的 112 个任务包 B/D 均接受、0 新拒绝。`docs/engineering/evidence/PF-EXP-01-AUD/C1.md` |
| C2 经验段可见性 | **Not met** | 9 例矩阵的跨入口 `## Experience` 均逐字节相等、同入口两次输出相同、角色替换/note 优先/零命中/全数排除/已记入 rejected 的缺源均成立；但 note 只写“已查”或只在 note 写“kit 不可读”时，实际输出 `检索无命中`，违反冻结 C2。`docs/engineering/evidence/PF-EXP-01-AUD/C2.md`；F-01 |
| C3 回执闭环与兼容 | **Met（F-03 限制）** | 22 个单变量：`无新增…`/带完整来源的同一条处置不告警；只有动作/只有 ID/裸前缀/脏词/跨行/仅他节/历史 `无`/自由文字/六字段无来源得到具名 EXP-01 且 exit 0；CR-09/CR-11 缺节或空节 exit 1；8 份真实历史回执 B/D findings 完全相同；真实 `lesson add` 完整六字段得 OP-002/L-003、缺字段 exit 1、`无新增` no-op。`docs/engineering/evidence/PF-EXP-01-AUD/C3.md`；F-03 |
| C4 DESIGN 与真实落点 | **Met** | §6.2/§7/§8.2.1（DESIGN 906、1154、1190–1193、1202–1207）逐项与真实 CLI 对照；三源 suggest（含 operator missing、kit unavailable 状态）、`lesson add` 默认 operator / `--to=project`、按真实 OP-002/L-003 的 `promote` 提案（E1_EVIDENCED/GLOBAL/PROPOSED）、三库零写入均成立。`docs/engineering/evidence/PF-EXP-01-AUD/C4.md` |
| C5 回归、范围与无自动写回 | **Met** | D 干净副本：typecheck 0、定向 167/167、扩展定向 234/234、全量 1171/1171、docs:check 0、`git diff --check B..D/B..R` 0；`B..D/B..R` 19 路径全在 allowed、0 forbidden，`D..R` 只改回执；R 上 `check-return --base=B` exit 0/errors=0；suggest/brief/dispatch/check-return 前后三库 sha256 不变，源码只有人工 `lesson add`/`promote --out` 写文件。`docs/engineering/evidence/PF-EXP-01-AUD/C5.md` |

## 验证证据

环境：macOS，Node `v24.14.1`，npm `11.11.0`，TypeScript `7.0.2`；`B=9c21049e636ca3cad3720de59727931941acf060`，`D=4408cdc45bf7da7ee95f72269463b2766789ce88`，`R=12eea7d087aa67ae7e638fe8c7c6089e58ed387a`，审计 setup `A=44a6c8e2998b46064c7a2d19809738628029b862`。所有行为探针在 `/tmp/pf-exp01-aud` 的隔离树与夹具中运行，真实仓库只读；临时库为 `/tmp` 下的 operator/project/kit，未指向真实 `~/.project-flow` 或 `docs/kit`。

先红（真实失败，非构造）：C3 删除 `## 本次发现` 的回执，`check-return --repo=<fixture> --json`：

```text
exit 1
{"schemaVersion":1,"ok":false,"summary":{"errors":1,"warnings":0},"findings":[{"rule":"CR-11","severity":"error","message":"Missing ## 本次发现 section",…}]}
```

后绿（补回 `## 本次发现`，内容 `无新增经验`，其余不变）：

```text
exit 0
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}
```

另一组先红/后绿（`lesson add`）：缺“复核日期”的六字段 receipt → exit 1，`## 本次发现 is missing fields: review date.`；完整六字段 → exit 0，`Recorded OP-002: …`（项目落点另有 `Recorded L-003`）。

C1–C5 的关键命令与退出码：

- C1：21 个反例 × `brief`/`dispatch`/`check-return` 全部 `exit 2`；`check-return` JSON `error.code="input"`、`error.message` 点名 `experience…`；堆栈帧计数 0；`--out` 全部不存在；夹具/operator/kit 三树哈希前后相同。
- C2：9 例 + 封本 1 例；`briefDeterministic=true`、`dispatchDeterministic=true`、`crossEntryEqual=true` 全为真；封本路径在隔离 Git 合同上 `brief`/`dispatch` 均 exit 0。
- C3：22 例 exit 0/1 与 EXP-01 矩阵见 C3.md；历史 8 份 B/D findings 相同；`lesson add` 完整/残缺/无新增分别 0/1/0。
- C4：`lesson suggest` exit 0（operator missing、kit unavailable 状态可见）；`lesson add` 0/0；`lesson promote` 0/0，三库前后 `cmp` 相同。
- C5：`npm run typecheck` 0；7 文件定向 167/167 exit 0；9 文件 234/234 exit 0；`npm test` 1171/1171 exit 0（237.8s）；`npm run docs:check` 0；`git diff --check B..D` 0、`B..R` 0；R 上真实 `check-return --base=B` exit 0、`errors=0 warnings=0`。

回执自检（干净树 `A` + 仅回执）：

```sh
node src/cli.ts check-return \
  --task=docs/engineering/tasks/PF-EXP-01-AUD.task.json \
  --receipt=docs/engineering/tasks/交付-PF-EXP-01-AUD.md \
  --repo=. --base=44a6c8e2998b46064c7a2d19809738628029b862 --json
```

实际：**exit 0**，`errors=0 warnings=1`；唯一 warning 是 CR-12 对回执载体自身的预期排除（`declared in ## 变更文件 but not actually changed: docs/engineering/tasks/交付-PF-EXP-01-AUD.md`）。同一命令在真实工作区（证据文件已落盘）为 **exit 1，499 条 CR-12 error**，全部是 `docs/engineering/evidence/PF-EXP-01-AUD/**` 未列入 `## 变更文件`；按任务书保留真实结果并交 lead，不删证据、不改基线。

原始输出与脚本：`docs/engineering/evidence/PF-EXP-01-AUD/C1.md`–`C5.md`、`raw/C1`–`raw/C5`、`scripts/`。

## 未验证

- **交付事实密封块未写**：只读席位不能 commit；`## 交付事实` 的 fenced JSON 会触发 FACT-02（receipt 未在 HEAD 提交）并使 check-return 无法通过，prose 版本又会触发 FACT-01。故本回执按只读审计惯例不写该节；需 lead 提交本回执与证据后补密封并复跑。
- **真实工作区的 CR-12**：证据文件已按白名单落在 `docs/engineering/evidence/PF-EXP-01-AUD/**`，但本回执 `## 变更文件` 按任务书只列回执自身，因此直接在真实工作区以 `--base=A` 运行会把证据文件报为 CR-12 error。已用“从 A 起只改回执”的干净树复跑得到 exit 0；真实工作区的 CR-12 结果按任务书保留并交 lead 归档，未删证据、未改基线。
- **非严格盲审**：审计会话在冻结全部预期前已阅读 builder 回执与 DESIGN，独立性弱于“先自拟探针再读答案”；但 C1–C5 的输入、预期和 B/D 对照均按冻结任务书独立重建。是否需另派全新盲审席位由 lead 决定。
- **平台与并发**：未在 Windows/Linux 运行；`npm test` 本次一次通过，未复现 builder 所述 `perf.test.ts` 2s 抖动，不能证明 CI 并发下不会抖动。
- **DSH 展示**：未验证 DSH 客户端对 `flow_check_return` 第二个 content 块（EXP-01 告警）的实际展示。
- **gate/push/handoff**：按本包边界未运行；不得援引旧 gate 作为本次通过证据。

## 自决记录

- 决定：实际 diff 检查使用 `A` 起只含回执的干净临时树；理由：只读席位不能 commit，而任务书要求 `## 变更文件` 只列回执；影响：真实工作区的 CR-12 证据路径错误按实保留在未验证。
- 决定：不写 `## 交付事实` JSON；理由：只读无法提交回执，FACT-02/FACT-05 必红，prose 又触发 FACT-01；影响：由 lead 在提交后补密封。
- 决定：把“模糊 note/只在 note 写缺源”判为 C2 失败而非 P2 限制；理由：冻结 C2 明确禁止从空列表推断无命中，且 brief/dispatch 会同时误导派单；影响：结论为 CHANGES_REQUESTED。
- 决定：`L-001的…` 的 EXP-01 误报列为 P2；理由：非阻断且文档示例用 `L-001：`；影响：不改变结论。
- 决定：本回执把 `## 本次发现` 排在 `## Findings` 之前；理由：`sections.ts` 把 `Findings` 当作 `本次发现` 的别名且取第一个命中，否则 `lesson add`/EXP-01 会读缺陷节；影响：章节顺序偏离 output_schema 的列举顺序，但语义与工具读取正确。

## 需要人工复核

- F-01 修复口径：是改渲染（无可靠零命中标记时输出“未注入候选”），还是把 DESIGN 1203 收窄为“必须写明确零命中标记”，需 lead 定；修复后应重跑 C2 的 07/08 与既有 03 用例。
- 本审计非严格盲审（先读了 builder 回执）；是否另派未接触交付的席位复核 C2/C4，由 lead 决定。
- F-02 的误报是否接受为已知限制。
- F-03 的章节歧义：是否修改 `sections.ts` 让 EXP-01/CR-11 只认精确 `## 本次发现`，或只在模板/文档层规定顺序；本次未改代码。
- lead 需在提交本回执与证据后，用干净交付树补跑 check-return，并决定是否写交付事实密封块。

## 经验系统交付检查

- 采用 L-001（同一输入分别走多个入口验证一致性）：同一合法包与 21 个坏包同时贯穿 `brief`/`dispatch`/`check-return`，同一合法包比较 brief 与 dispatch 的 `## Experience` 原文。
- 采用 L-002（用正反例对齐格式告警与 `lesson add` 的实际收录口径）：C3 同时锁定 EXP-01 有无、六字段告警有无、CR-09/CR-11 与真实 `lesson add` 的 0/1 结果。
- 新增：无新增（本次为只读审计，未产生可收录的新经验；F-01/F-02 是缺陷记录，不冒充经验）。

## 本次发现

无新增

## Findings

### F-01（P1）模糊或缺源 note 被渲染成“检索无命中”

- 位置：`src/core/brief.ts:518-519`；文档对应行 `docs/DESIGN.md:1203`。
- 事实：`renderExperience` 用 `rejected.length > 0 || added.length > 0` 二选一；当 `note` 存在、`candidates` 为空且 `rejected/added` 都为空时，一律输出 `检索无命中`。C2 用例 07（`note:"已查。"`）与 08（`note:"已查三源，其中 kit 来源不可读，其余未确认。"`）的实际经验段均为：
  `### Search record` → note → `检索无命中`。
- 违反：冻结 C2 要求“某一来源不可读，或 note 只写‘已查’而候选为空：保存原状态，显示未注入候选或等价信息；不能从空列表推断无命中”。
- 影响：派单者会把“没查清/库不可读”读成“三源均无命中”，正是本包要消除的误判；brief 与 dispatch 因共享同一渲染而同时受影响。EXP-01 与退出码不受影响。
- 建议：对无法可靠判读的 note（或未在 `rejected/added` 记录任何状态）输出 `有未确认来源，未注入候选`/`未注入候选`；只有 note 显式声明零命中（如含“三源均无命中”或明确零命中标记）才输出 `检索无命中`。同步修改 `docs/DESIGN.md:1203` 与 C2 用例。

### F-02（P2）来源 ID 紧贴汉字时产生 EXP-01 误报

- 位置：`src/core/experience.ts:105-112`。
- 事实：`lineHasFullSourceId` 在 ID 后紧跟汉字时 `continue`，所以 `- 采纳 L-001的做法。` 得到 EXP-01 告警，而 `- 采纳 L-001。`、`- 采纳L-001` 不告警（`docs/engineering/evidence/PF-EXP-01-AUD/scripts/c3-edges.json`）。
- 影响：非阻断告警的误报，不改变 exit 0；按文档示例（`L-001：`）书写不会触发。
- 建议：若保留该防脏词规则，在文档写明“ID 后需空格/标点/行尾”；或仅在 ID 前是 ASCII 字母数字时拒绝，不因后接汉字而拒绝。

### F-03（P2）`## Findings` 与 `## 本次发现` 的别名/顺序歧义可掩盖 EXP-01

- 位置：`src/core/sections.ts:69`（`'本次发现': ['Findings']`）与 `src/commands/check-return.ts:762` 的 `findReceiptSection(receipt, '本次发现')`。
- 事实：`findSection` 返回**第一个**命中关键词或别名的章节。`scripts/alias-probe.mjs` 的三个隔离回执：
  - A：`## Findings`（含 `- 采纳 L-001：…`）在前、`## 本次发现`（自由文字）在后 → exit 0，EXP-01 **不出现**；
  - B：只有 `## Findings`、完全没有 `## 本次发现` → exit 0，CR-11 与 EXP-01 都不出现；
  - C：`## 本次发现`（自由文字）在前、`## Findings` 在后 → exit 0，EXP-01 **出现**。
- 影响：审计/评审回执常按输出规范在 `## Findings` 列缺陷，若它排在 `## 本次发现` 之前，EXP-01 与 CR-11 会读错章节；EXP-01 的告警可被缺陷清单里的“采纳 L-001”字样意外闭合，缺失 `## 本次发现` 也可被 `## Findings` 顶替。它不改变 EXP-01 的 exit 语义，但会掩盖本应出现的告警/CR-11。
- 建议：EXP-01/CR-11 只接受精确 `## 本次发现`（不走 `Findings` 别名），或把审计模板的缺陷节改名为 `## Defects`/`## 发现分级`；至少规定 `## 本次发现` 必须排在 `## Findings` 之前并在文档写明。本回执已把 `## 本次发现` 放在 `## Findings` 之前以避开该歧义。

## 需要决定

无
