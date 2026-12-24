---
title: "PF-TASK-PANEL-V2-01-REWORK-01 返修范围、脱敏边界与分支拓扑说明"
doc_type: plan
status: draft
owner: agy neon xhigh
last_verified: 2026-12-25
verified_against: b66927cdb8db8ce783fd1455323e8d4b60eb2607
---

# 面板 V2 最小返修说明（`PF-TASK-PANEL-V2-01-REWORK-01`）

> 本文档为 lead 审签前草稿（落盘于 `.scratch/next-phase-20261224/planner/final-panel-rework/`，未改动 `main` 或 `docs/`）。

## 1. 背景与唯一阻断事实（F-01）

- **当前 `main`**：`b66927cdb8db8ce783fd1455323e8d4b60eb2607`（`tree` = `9640f29f068d0d0d3d8b59a72dbbba192efb1591`，clean），已记录 `PF-TASK-PANEL-V2-01-AUD` 审计回执（`docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-AUD.md`）、证据（`docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/**`）与 lead 裁决单（`docs/engineering/review/审查-PF-TASK-PANEL-V2-01-AUD-2026-12-25.md`）。
- **待返修候选交付 `D_PANEL`**：`23d79f4dcfab5394bcf5f565a7cd1905dfe3c486`（`tree` = `62daf5ca1121b2a77fcd3fd6ffd5b4dc1594a1f7`；父提交 `1ca2f170141d5fbfba0aa46e17c2ca12bb621d97`；setup 基线 `S_PANEL = 080af007e2417d56d4c28018f2676b426360334a`；尚未合入 `main`）。
- **审计结论**：`PF-TASK-PANEL-V2-01-AUD` 出具 **`CHANGES_REQUESTED`**（C1/C2/C3/C5/C6 met，**C4 not met**），唯一阻断 **F-01（P1）**：
  - `dsh-pf-route-config/src/progress-service.js:188-193` 当前 `redactAbsolutePaths` 使用 `/(^|[\s(\uFF08[\{"'`:：=,])((?:\/[A-Za-z0-9._-]+)+)/g`，遇路径段内空格即截断；
  - 独立审计探针输入 `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）`，`projectProgressForPanel` 输出 `（[path] NEXT.app/Contents/Resources/app.asar）`，泄漏了首个空格后的真实宿主应用路径后缀，违反 `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md:73` 的完整脱敏承诺；
  - builder 原回归 `dsh-pf-route-config/test/progress-service.test.mjs:867` 仅测了连字符 `DSH-NEXT.app` 变体，未测空格变体。

## 2. Lead 已锁定的修复边界与防误伤约束

1. **必须完整脱敏含空格 POSIX 绝对路径（不留后缀泄漏）**：
   - 括号/引号包裹（含末段也带空格的场景）：
     - `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` → `（[path]）`
     - `(/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT)` → `([path])`
     - `"/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT"` → `"[path]"`
     - `'/Users/alice/My Projects/App V2/index.js'` → `'[path]'`
     - `` `/Users/alice/Application Support/DSH NEXT/cfg.json` `` → `` `[path]` ``
   - 无引号/无括号的正文句中（后接逗号、分号、中文标点、中文/英文正文）：
     - `failed at /Applications/DSH NEXT.app/Contents/Resources/app.asar, retry` → `failed at [path], retry`
     - `路径 /Users/alice/My Projects/app/src/cli.ts。请检查` → `路径 [path]。请检查`
     - `修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts` → `修复 [path] 与 src/core/scheduler.ts`
     - `see /Users/alice/My Folder/file.ts and src/core/scheduler.ts` → `see [path] and src/core/scheduler.ts`
2. **严格防止过度吞噬与旧 bug 回退**：
   - **相对路径原样保留**：`src/core/scheduler.ts`、`dsh-pf-route-config/client.js`、`docs/engineering/tasks/T1.task.json` 绝不得再被篡改为 `src[path]`；
   - **不吞噬无引号绝对路径之后的正常正文或后续相对路径**：
     - `see /Users/secret/file.ts and src/core/scheduler.ts` 必须保留 ` and src/core/scheduler.ts`（注意不能用贪婪跨空格匹配把 `file.ts and src/core/scheduler.ts` 当成一个含空格路径段吃掉！）；
     - `failed at /Users/someone/private/secret/project/src/cli.ts ` + `'x'.repeat(400)` 必须保留尾随 `' xxxxx...'`（保障既有 688 行截断断言原样通过）；
   - **Windows 盘符路径持续脱敏**：`C:\Users\secret\a.ts` 等继续替换为 `[path]`；
   - **防回溯（无 ReDoS）**：解析/正则面对超长重复斜杠与空格输入须在毫秒级线性完成，不发生指数回溯；
   - **保持既有安全守卫**：继续通过未修改的 `dsh-pf-route-config/test/bundle.test.mjs` 全部静态安全检查（仅异步 `execFile`、`shell: false`、封闭 7 键 env 白名单、零写盘、零 `ctx.tools`）。
3. **零回退保护**：已通过首轮审计的当前阶段过滤（唯一 `plan`）、Rules A/B/C 采纳判定、最近 5 条富化、三源运行中信号、Tab 顺序与默认进度、49 个 `--pf-*` Design Tokens / CSS 与标题「PF 任务面板」全部保持零改动、零回退。

## 3. 极窄写集与任务对

| 任务 ID | 角色 | `read_only` | 允许写集（`allowed_paths`） |
|---|---|---|---|
| `PF-TASK-PANEL-V2-01-REWORK-01` | `builder` | `false` | 严格 4 项：`dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/test/progress-service.test.mjs`、`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/**`、`docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md` |
| `PF-TASK-PANEL-V2-01-REWORK-01-AUD` | `auditor` | `true` | 严格 2 项：`docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01-AUD.md`、`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/**` |

两任务 `allowed_paths` **零重叠**；严禁改动 `client.js`、`index.js`、`src/service.js`、`src/routing.js`、`src/**`、`tests/**`、`PANEL-V2-DESIGN.md` 或任何既有任务/回执/证据。若实现中发现必须改动其它文件，**立即停报 lead**。

## 4. 分支与审签流转拓扑（零编造 SHA）

```text
main = b66927cdb8db8ce783fd1455323e8d4b60eb2607  (已记录 PF-TASK-PANEL-V2-01-AUD 审计回执与 lead 裁决单)
                                                  [未合入 D_PANEL]

D_PANEL = 23d79f4dcfab5394bcf5f565a7cd1905dfe3c486 (tree 62daf5ca..., setup S_PANEL = 080af007...)
   │
   ▼  (1) lead 审签本对任务包/书，从 D_PANEL 切出返修 setup 分支并提交本对正式任务文件
S_REWORK = ${PF_PANEL_REWORK_S_OID}  (由 lead 冻结并绑定)
   │
   ▼  (2) 派 builder (PF-TASK-PANEL-V2-01-REWORK-01) 在独立干净工作树 ${PF_PANEL_REWORK_WORKTREE} 施工并提交
D_REWORK = ${PF_PANEL_REWORK_D_OID}  (父为 S_REWORK，tree = ${PF_PANEL_REWORK_D_TREE}；仅 READY_FOR_REVIEW)
   │
   ▼  (3) 派独立只读 auditor (PF-TASK-PANEL-V2-01-REWORK-01-AUD)，绑定全部 5 项变量复核 C1–C6
审计回执 交付-PF-TASK-PANEL-V2-01-REWORK-01-AUD.md (ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED)
   │
   ▼  (4) 若通过且 lead 采纳：由 lead 合并至 main、执行 gate、并重启真实 DSH 做浏览器视觉/点击验收
```

> **跨分支读档提示**：`docs/engineering/review/审查-PF-TASK-PANEL-V2-01-AUD-2026-12-25.md` 与 `docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-AUD.md` 位于 `main`（`b66927c`）；若 `S_REWORK` 直接从 `D_PANEL` 派生而未含 `b66927c`，在工作树内可用 `git show b66927cdb8db8ce783fd1455323e8d4b60eb2607:<path>` 只读查阅。

## 5. 待 lead 派前绑定的占位符

- builder 派工绑定：`${PF_PANEL_REWORK_S_OID:?}`（`S_REWORK`）、`${PF_PANEL_REWORK_WORKTREE:?}`（独立干净工作树，注意按 OP-008 错开其它独占全量门禁授时）。
- auditor 派审绑定：`${PF_PANEL_REWORK_D_OID:?}`（`D_REWORK`）、`${PF_PANEL_REWORK_D_TREE:?}`（`D_REWORK^{tree}`）、`${PF_PANEL_REWORK_S_OID:?}`（`S_REWORK`）、`${PF_PANEL_REWORK_WORKTREE:?}`（干净只读 `D_REWORK` 工作树）、`${PF_PANEL_REWORK_AUD_SETUP_OID:?}`（审计自身机械自检基线 OID）。
