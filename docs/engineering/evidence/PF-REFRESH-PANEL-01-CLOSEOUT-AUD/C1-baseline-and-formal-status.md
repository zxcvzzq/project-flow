# C1 — 基线、formal 资格与原/当前实现适用性

结论：**met（事实与资格边界已核明）**。这是 2026-12-23 对 2026-12-21 旧隔离实测的**追溯 closeout**，不是把旧运行追认为曾预登记，也不是本人 gate。

## 1. 审阅基线与被审对象

- 审阅/交付 base：`861d24f209aec1aa026049bad1924e63ddd86f3f`（main，单父 `0c5b18c9607dc44e8eb486bfebaf0427755aa620`）；`raw/setup-commit.txt`。父提交到 setup 只新增归档 C5 旧证据、本 AUD 任务包/任务书；`src plugin skills` 无 diff。
- 被审材料：原根 `/private/tmp/pf-c5-live.fuYXhG`（只读）及其归档 `docs/engineering/evidence/PF-C5-LIVE-20261221/`。归档说明 `ARCHIVE-NOTE-2026-12-23.md:1-5` 明记由 lead 从原根复制、结论仍是旧的技术标签、独立 closeout 是后续审阅。归档 manifest 与原根 manifest 实际 SHA-256 同为 `1756db21c631fee05d010ac729da82c5456071bfc582d7b50cf53a5879742555`。
- 旧回执自身观察的主仓当时为 `8f407ca126759aa7aa967fe6e1c89d163f10081e`（`C5-LIVE-REAL-REFRESH-RECEIPT.md:5`）。任务包作者观察写的是更早 `0c5b18c`；lead 已补充实际 setup/base 是 `861d24f`，本审计据此，不把作者观察字段冒充 base。

## 2. PLAN 原 C5 目标与 2026-12-23 更正

- `docs/engineering/plans/next-phase-20261222/PLAN.md:3`：负责人选择功能优先；原将 C5 真实评估当阶段硬门的表述不再作为本阶段功能硬门；记录仍区分已完成/未验证，不冒充完成。
- `PLAN.md:133-137`（H.2 `PF-REFRESH-PANEL-01`）：依赖为证据工具已验收、真实模型与窗口另批、冻结刷新前数据/面板基线；验收要求**可识别的新调用产生新数据（invocation id、时间、原始返回、用量）→真实取数链到已存在面板→前后可见变化/新旧状态或可复算读回**，不能拿静态面板/缓存旧值；停止点为无窗口/预算、无法区分新数据/缓存、无法读回、触碰真实生产/共享配置或越权写入。
- `LEAD-DECISION-2026-12-23-functions-first.md:3,5-12`：功能优先、不拿该评估堵阶段门；未完成照未验证记录；“This is a scope/priority decision… no token or real call is authorized”。本审计未调用任何真实模型/网络。
- `e3e4-readiness-2026-12-23.md:26,33`：当时记录 C5 `PF-REFRESH-PANEL-01` 未做、没有正式任务/验收；并明确 C5 不是旧只读 GenUI/MCP 静态面板任务。`审查-PF-ROLEVIEW-WIRING-01-2026-12-23.md:35` 的下一步是按批准范围做 C5 真实刷新端到端验收。以上是当时仓库状态，不证明永久没有其它副本。

## 3. 旧回执/manifest 的 formal 资格事实

- 旧回执 `C5-LIVE-REAL-REFRESH-RECEIPT.md:3-6`：结论 `TECHNICAL_PASS_ISOLATED_REAL_REFRESH_ONLY`；只证该次隔离链路、没改产品源码/正式任务包/真实配置、未正式合入发布、未称正式 C5 全项验收；授权仅引负责人直接消息“做 C5…最多1次刷新…2元…c6/b4待会儿做”；回执在取证后由 lead 编写，非模型生成/正式 gate（:60）。授权原话仅作为旧回执记载，不能由本审计重新向负责人认证。
- manifest：`schema=pf-c5-live-evidence-manifest.v1`，`root=/private/tmp/pf-c5-live.fuYXhG`，`generatedAt=2026-12-21T17:08:57.481Z`，`conclusion=TECHNICAL_PASS_ISOLATED_REAL_REFRESH_ONLY`，`scopeNote=One isolated real user refresh on a synthetic PF project; not product source change, formal gate, merge, push or full official C5 acceptance.`，`manifestExcludesItself=true`，`fileCount=95` 且 `files.length=95`。独立重算见 C2；不将原始自报 conclusion 当作本席结论。

## 4. prior PF-REFRESH-PANEL-01 预登记/验收搜索

实际命令与输出保存在 `raw/prior-registration-search.txt`：

```text
$ git grep -l 'PF-REFRESH-PANEL-01' -- docs/engineering .flow.json
→ 仅在 PLAN、LEAD-DECISION-B4-R2-GO、e3e4-readiness、审查-PF-TOKEN-02-EVAL-01、以及本 CLOSEOUT-AUD 的 task.json/任务书命中。
$ git grep -l 'PF-REFRESH-PANEL-01' -- docs/engineering/tasks
→ 仅本轮 PF-REFRESH-PANEL-01-CLOSEOUT-AUD.task.json 与任务书。
$ find docs/engineering/tasks -maxdepth 1 -iname '*REFRESH*' | sort
→ 仅上述两个 CLOSEOUT-AUD 文件。
检查 docs/engineering/tasks/PF-REFRESH-PANEL-01.task.json、任务书-PF-REFRESH-PANEL-01.md、交付-PF-REFRESH-PANEL-01.md：三者均 ABSENT。
```

因此：**在当前受跟踪 docs/engineering 与任务文件命名范围内未找到**旧 PF-REFRESH-PANEL-01 的原任务包/任务书/交付回执/预登记；只能称“未找到”，不能称历史上从未存在或不存在别处副本。旧回执/manifest/当时 readiness 也一致声明没有正式包、没有正式全项验收。故本审计没有预登记可追认，只能给 lead 一个保留限制的追溯建议。

## 5. 从旧 main 到当前实现对 C5 相关路径的 diff

完整命令与输出：`raw/git-c5-diff.txt`。`git rev-list --count 8f407ca..861d24f` 为 125 个提交；`git diff --stat` 限定以下路径：

| 路径 | 旧 8f407ca blob | setup 861d24f blob | 结果 |
|---|---|---|---|
| `src/core/project-status.ts` | `304e189573ce00b47c8dd4dfdc0ebc6d69f58433` | 同左 | 未改 |
| `src/commands/project-status.ts` | `ef7b395a42d9c9c0f1822b743917f40b1f4d3ff9` | 同左 | 未改 |
| `plugin/mcp-server.mjs` | `897252f3f9df006dd4320530eb322a5b0a738942` | 同左 | 未改 |
| `skills/project-flow/observatory/SKILL.md` | `8e7eabe213a67cb677cb5c265b88f5b968c4ad62` | 同左 | 未改 |
| `skills/project-flow/observatory/card-format.md` | `322e09dd9aa86d9411561a30eeb2abcc2819b4dc` | 同左 | 未改 |
| `skills/project-flow/SKILL.md` | `ef6bf570a7275efff1fc25e420e3f6d5f085dbb5` | `7f26475ef69eaf5ac8fccee627e433d96de317ed` | 仅 +4 行 Author role book，未改工具/状态实现或观察台接线 |

`git diff --unified=0` 的全部差异是 `skills/project-flow/SKILL.md:48-51` 新增作者席工作法说明，与项目状态取数/HTML 面板能力无关。0c5b18c→861d24f 对 `src plugin skills` 无 diff。结论：**在这组 C5 相关实现/契约上，旧实测仍对应当前实现，不能因 125 个提交默认全部无关；限定的同 blob 证据支持沿用其行为证据**。这不是全仓测试重跑、现代码再次真实模型调用或当前所有入口整体验收。
