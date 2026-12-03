---
title: 交付-PF-OBS-01A4V
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder sub-session (external-executor, cc-qwen38-flash)
last_verified: 2026-12-04
verified_against: 12094138c46acd3b71aec7fdf3b571eb14906e8b
---

# 交付-PF-OBS-01A4V · 观测台 A4 静态界面预演

## 一句话结果

在固定 setup `12094138` 上交付可双击离线打开的单文件静态预演 `preview.html`（内嵌六场景数据、零外部引用）、
GenUI 摘要卡→独立详情→返回的映射说明 `spec.md` 与由冻结投影 `buildProjectStatus` 生成的 `fixtures.json`
（逐字节可复现，snapshotId 为真实内容哈希），并用 headless Chrome 断网走查 22/22 断言通过、10 张原始截图、
网络事件仅 2 个且全为 `file://`；已知为零/未知/部分预算/坏文档/入口不可用五态可分辨，悬空证据引用只在
对应弹窗报错；未接 MCP、未动 src/tests/配置/台账，未 commit、未 push、未跑 gate。

## 变更文件

- `docs/engineering/plans/PF-OBS-01A4V/preview.html`
- `docs/engineering/plans/PF-OBS-01A4V/spec.md`
- `docs/engineering/plans/PF-OBS-01A4V/fixtures.json`
- `docs/engineering/evidence/PF-OBS-01A4V/M1.md`
- `docs/engineering/evidence/PF-OBS-01A4V/M2.md`
- `docs/engineering/evidence/PF-OBS-01A4V/M3.md`
- `docs/engineering/evidence/PF-OBS-01A4V/M4.md`
- `docs/engineering/evidence/PF-OBS-01A4V/M5.md`
- `docs/engineering/evidence/PF-OBS-01A4V/file-digests.txt`
- `docs/engineering/evidence/PF-OBS-01A4V/generate-fixtures.mjs`
- `docs/engineering/evidence/PF-OBS-01A4V/validate.mjs`
- `docs/engineering/evidence/PF-OBS-01A4V/drive.mjs`
- `docs/engineering/evidence/PF-OBS-01A4V/network-requests.jsonl`
- `docs/engineering/evidence/PF-OBS-01A4V/walkthrough-result.json`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-01-summary-normal.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-02-filter-b1.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-03-detail-budget.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-04-back-retained.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-05-known-zero.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-06-unknown.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-07-partial-budget.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-08-baddoc-ghost-modal.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-09-entry-unavailable.png`
- `docs/engineering/evidence/PF-OBS-01A4V/screenshots/shot-10-reopen-hash.png`
- `docs/engineering/tasks/交付-PF-OBS-01A4V.md`

## 逐条判据

| 判据 | 输入与版本 | 期望 | 实际 | 证据 |
|---|---|---|---|---|
| M1 | `fixtures.json`（10b1dc43…）+ 契约 `eae3c412`/`8f239207…` + setup `12094138` | 列来源 SHA、asOf、snapshotId、输入摘要；声明合成与正式字段关系；A3 未知显式占位 | 六场景溯源表齐全；信封全部由真实投影生成、唯一声明式损坏在 corruption 中登记；`a3Placeholder` 固定 unknown 事实并被页面渲染 | `docs/engineering/evidence/PF-OBS-01A4V/M1.md` |
| M2 | `preview.html` + 场景 normal（`3d6dd6778a685fe8`）+ Chrome 157 | 仅打开即见批次/进度/run/预算已用/阻塞/回执/裁决；摘要→详情→返回保持筛选与同一 snapshotId | 首屏 9 面板含全部 7 项要素；真实点击断言：B1 筛选保持、返回后 `snapshotId retained = 3d6dd6778a685fe8`；带 hash 重开整组状态复原 | `docs/engineering/evidence/PF-OBS-01A4V/M2.md`、shot-01…04、10 |
| M3 | 五异常场景 + bad-doc 悬空引用 + validate 第 2/3/7 项 | 覆盖已知为零/未知/部分预算/坏文档/入口不可用；详情只导航到包内样例证据；错误局限在对应组件 | 五场景断言全 PASS（0 带“枚举完整”、未知带原因、partial+超软估、诊断 5 类、error 信封横幅）；弹窗数据 100% 来自包内 fixtures；悬空引用只报错于弹窗、9/9 面板完好 | `docs/engineering/evidence/PF-OBS-01A4V/M3.md`、shot-05…09 |
| M4 | drive.mjs：headless Chrome 157.0.8103.81 + resolver 黑洞 + 死代理 | 断网、本地文件方式重开并实际走筛选/详情/返回；记录浏览器、步骤、原始截图（摘要/详情/异常）、网络检查、文件摘要 | exit 0、22/22 PASS；10 张原始 PNG；Network 事件共 2 个全为 `file://`（0 个非 file）；文件摘要 `file-digests.txt`；物理断网与真机鼠标未做（见未验证） | `docs/engineering/evidence/PF-OBS-01A4V/M4.md`、`network-requests.jsonl`、`walkthrough-result.json` |
| M5 | 本回执 + 全部交付文件 + setup→工作区 diff | 交回 preview/spec/fixtures 与 M1–M5；解析所有 JSON；列输入/输出 SHA、重做步骤、实际值、未验项；setup→D1→D2 只含白名单产物；check-return 对固定 setup 0 errors；warnings 逐项记录 | 交付清单齐全；3+6+2 个 JSON 全部解析 exit 0；重跑生成器逐字节一致、validate exit 0、drive exit 0；`git status` 变更集仅 `docs/engineering/plans/PF-OBS-01A4V/` 与 `docs/engineering/evidence/PF-OBS-01A4V/`；check-return errors=0 | `docs/engineering/evidence/PF-OBS-01A4V/M5.md` |

## 验证证据

1. **先红后绿（生成→校验链）**：`node docs/engineering/evidence/PF-OBS-01A4V/validate.mjs` 在数据块尚为
   `__A4V_FIXTURES_JSON__` 占位时首跑 **exit 1**（`FAIL: preview.html: embedded JSON does not parse … SUMMARY: 1 error(s)`）；
   内嵌 fixtures 后复跑 **exit 0**：`PASS: 6 scenarios, 342 facts shape-checked, snapshotIds recomputed,
   embedded sync + byte reproducibility + self-containment verified`（先红后绿成立；结构检查含 v1 键集、
   fact 语义、悬空引用双向核对、`computeSnapshotId` 重算、生成器逐字节复现、12 项外部引用扫描 0 命中）。
2. **先红后绿（走查链）**：`node docs/engineering/evidence/PF-OBS-01A4V/drive.mjs` 首跑 **exit 1**
   （`drive error: Sent before connected.`——WebSocket 未等待 open）；修后第二跑 **exit 1**
   （SyntaxError，`??` 与 `&&` 混用）；第三跑 **exit 1**（步骤 7 断言 `partialBadge=false`——面板头缺
   状态徽章）；补徽章/覆盖行与 about:blank 两段式重开后复跑 **exit 0**，22/22 断言 PASS，
   `WALKTHROUGH OK`，失败尝试的输出全部保留在本回执与 M4/M5。
3. **fixture 复现**：`node docs/engineering/evidence/PF-OBS-01A4V/generate-fixtures.mjs | cmp - docs/engineering/plans/PF-OBS-01A4V/fixtures.json` → exit 0（逐字节一致）；
   `shasum -a 256 docs/engineering/plans/PF-OBS-01A4V/fixtures.json` → `10b1dc43d64f91cfc1ca3c4d8f601928c62b1fd754fe0048a80a250fca6775f5`。
4. **JSON 解析**：fixtures/walkthrough-result/任务包 3 个 JSON + 内嵌块 + 2 行 network JSONL 全部可解析
   （`node -e` 断言脚本 exit 0；invalid=0）。
5. **白名单核对**：`git status --porcelain` 仅输出 `?? docs/engineering/evidence/PF-OBS-01A4V/` 与
   `?? docs/engineering/plans/PF-OBS-01A4V/`；`git diff --name-only 12094138c46acd3b71aec7fdf3b571eb14906e8b...HEAD` 为空
   （builder 无提交；D1/D2 全在工作区，由 lead 按批次规则封存）；src/tests/config/台账/审查目录零改动。
6. **check-return**：`node src/cli.ts check-return --task docs/engineering/tasks/PF-OBS-01A4V.task.json --receipt docs/engineering/tasks/交付-PF-OBS-01A4V.md --base=12094138c46acd3b71aec7fdf3b571eb14906e8b --json`
   → exit 0、errors=0；stdout/警告逐项见 `docs/engineering/evidence/PF-OBS-01A4V/M5.md` §4（含 CR-12 回执自指 warning 先例同 A2）。
7. **全仓回归**：`node --test tests/*.test.ts` → exit 0、`tests 691 / pass 691 / fail 0`（与 A2 基线同数，
   本批未触 src/tests，仅确认零干扰）。如实注记：`npm run check` 在本派单工作树未跑通——该 worktree
   无 `node_modules`（`sh: tsc: command not found`，exit 127），typecheck 分量未执行；测试分量已用
   package.json 同一条命令直接跑过。tsc 回归由 lead 在含依赖的主工作树随 gate 覆盖（见需要人工复核）。
8. **红→绿期间的截图重生成**：drive 复跑覆盖同名 10 张 PNG；最终一批 sha256 见 `file-digests.txt`。

## 派单预算

- 计划 30 分钟 + 单次延期 15 分钟（任务包 `estimate`，confidence medium）；主执行面（生成器/页面/走查/证据）一次完成，
  延期未动用整单额度；走查三次失败重试计入本单时长内。实际墙钟由宿主计量，本会话未自报精确分钟数；
  调用数 1（`estimate.calls: 1`），无第二候选启用。

## 需要决定

无

## 未验证

- **物理断网未做**：未拔线/未关 Wi-Fi；“断网”由 `--host-resolver-rules=MAP * ~NOTFOUND` + 死代理 +
  全事件记录（0 非 `file://` 请求）+ 页面零外部引用四重机制模拟，如 lead 要求真实断网复验，重跑
  `drive.mjs` 前先物理断网即可（脚本无需改动）。
- **真机鼠标/键盘操作未做**：走查为 headless Chrome CDP 合成点击/`change` 事件；焦点可达性与真实
  双击手势未覆盖（页面无需键鼠即可用性承诺，属 A4-J 宿主面）。
- **真实宿主渲染未做**：本包 non-goal（不接 MCP/DSH/插件）；GenUI 卡片实际渲染、冷启动与插件禁用
  的真机表现留给 A4-J。
- **跨浏览器/跨平台未做**：仅本机 Chrome 157.0.8103.81；Safari/Firefox、Linux/Windows 的 `file://`
  行为差异未测。
- **最终提交哈希无法自证**：红线 4 禁止用本回执证明自身最终提交哈希；D1/D2 由 lead 封包后按固定 SHA
  记录终态校验输出。
- **像素级视觉回归未做**：截图经人工目测 + DOM 文本断言，无基线比对工具。

## 自决记录

- fixtures 用冻结投影函数生成而非手写信封：消费已冻结 `project-status.v1` 的最强形式，结构/状态/哈希
  与 CLI/MCP 同源——影响：预览数据不可“美化”，坏态呈现完全服从契约语义；重做入口为 `generate-fixtures.mjs`。
- bad-doc 悬空 evidenceId 采用“投影后注入 + `computeSnapshotId` 重算 + corruption 显式声明”：制造真实
  断链又不破坏信封自洽，校验器据此区分“声明损坏”与“意外不一致”——影响：该场景 snapshotId
  `fa1689fcf2e96190` 与其余场景同规则可复算。
- 入口不可用用 `{schemaVersion:1, ok:false, error}` 错误信封表达，而非给成功信封加字段：与 CLI 错误面
  同形，v1 契约零扩张——影响：页面需按 `ok!==true` 分支渲染（spec.md §4）。
- 页面状态唯一真源为 URL hash（`scenario/batch/view/panel`）：使“双击重开恢复”“返回保持”“截图定态”
  三个要求共用同一机制——影响：M4 步骤 10 必须两段式导航（同文档改 hash 不触发 load）。
- 面板头统一挂覆盖徽章（known/partial/unknown/conflict）+“N 条（枚举完整）/N 条可见，覆盖不完整”行：
  首轮走查暴露缺失（步骤 7 红）——影响：fact 状态在摘要视图即可分辨，无需下钻。
- 走查/生成/校验脚本放 `docs/engineering/evidence/PF-OBS-01A4V/**` 白名单内：可重放且不污染 plans 目录——
  影响：auditor 复算仅需三条命令（M5 §3）。
- 不写 `docs/engineering/experience/GEN-PF-OBS-01A4V.md`：该路径不在本包 allowed_paths，通用候选以
  `## 本次发现` 六字段交 `lesson add` 捕获（主会话决定入账）——影响：GEN 文件缺失属预期，非遗漏。
- 未 commit/push/gate：批次基线与封包属 lead（AGENTS 交付流程 + 红线）。

## 需要人工复核

- lead：commit D1（plans 三件）与 D2（证据+回执）后按固定 SHA 封存终态校验输出；本回执 `verified_against`
  指向固定 setup `12094138`，非最终交付提交。
- lead：gate 未跑（属主会话步骤）；A4-J 联调放行由 lead 判定。本批全仓回归以 `node --test` 691/691
  为凭；`npm run check` 的 typecheck 分量因本派单工作树缺 `node_modules` 未执行（未安装依赖属越界自选），
  请在含依赖的主工作树封包提交时跑完整 `npm run check`。
- auditor-strong（cc-qwen4-max-ro → grok-47-ro）：复算入口为 M5 §3 三条命令 + M1 §2 哈希表；重点独立
  验证 validate 的“逐字节复现”与 drive 的 0 非 file 事件结论。
- lead：`fixtures.bad-doc` 的悬空引用为**声明式合成损坏**（corruption 字段），审计时勿按真实数据不一致处理。
- lead：若要求 M4 真实断网或真机鼠标复验，按“未验证”第 1/2 条操作即可复跑。

## 经验系统交付检查

- **采纳 LESSON-GEN-003（独立复核实际结果）**：按其要求独立离线打开预演（drive 步骤 1）、用**另一**筛选条件
  验证返回（B1 筛选→详情→返回断言保持）、零与未知各取一例（known-zero/unknown 双场景断言）、自行截图
  （10 张原始 PNG）并查外部依赖（静态 12 模式扫描 + Network 事件全记录）；所有结论以实际复跑值入证据，
  未复制生成器自述。效果：暴露了面板头缺状态徽章的真实缺陷（步骤 7 首跑 FAIL），修复后才转绿。
- **采纳任务包经验检索结论（`experience.note`）**：按固定对象重开证据——M4 步骤 10 以完整 hash 重开并断言恢复。
- **项目台账/操作者台账**：本派发未附带项目台账命中项；三源检索记录在任务包 `experience`（candidates 仅
  LESSON-GEN-003，rejected 空），子会话不再重复检索。
- **新增**：一条通用经验见 `## 本次发现`（六字段，交 `lesson add --from` 捕获；因 GEN 路径不在白名单，
  未另写 `docs/engineering/experience/GEN-*.md`，见自决记录）。

## 本次发现

- 触发信号：要求“断网离线双击打开”的静态页面验证，而环境无浏览器自动化依赖且 `file://` 文档内改 hash 不触发 load 事件
- 一句话结论：用死代理+DNS 黑洞启动 headless Chrome、经 CDP 文本协议合成真实点击并以 Network 事件计数证明零出网，比重装测试依赖更轻且证据是原始事件日志；页面状态放 URL hash 并做两段式导航即可证明“重开恢复”
- 证据：本批 drive.mjs 首跑失败（ws open 竞态、`??` 语法错）修复后 22/22 PASS，network-requests.jsonl 仅 2 条且全为 `file://`，shot-10 状态完整恢复
- 适用范围：任何要求离线/本地文件/网络隔离证明的前端预演或宿主懒加载验证（CLI 生态、无 Playwright 环境）
- 失效条件：项目已有受维护的浏览器自动化依赖，或宿主要求真机鼠标与可访问性审计时（合成事件不能代替）
- 复核日期：2027-03-04
