# C4 · Dock 面板重构、统一 Design Tokens CSS 重写与标题同步

## 实现

- `dsh-pf-route-config/client.js`：
  - 标题统一 `PF 任务面板` / `PF Task Panel`（`panel.title`、`panel.toggle`）；插件 ID `pf-route-config`、包名、槽位 `conversation.input.dock`、HTTP 前缀 `/pf-route-config` 不变。
  - Tab 顺序：**进度**（默认 `useState('progress')`、`aria-selected=true`）在前，路由配置在后；挂载 `useEffect` 同时 `void loadState(); void loadProgress();`（并行非阻塞），进度失败只保留/展示 progressError，不覆盖路由摘要、不阻塞路由 Tab；零 `setInterval/setTimeout`、零 localStorage/sessionStorage。
  - 进度 Tab 默认且唯一 `reviewScope='plan'`：唯一调用 `callHost('/progress?reviewScope=plan&reviewLimit=5', 'GET')`；彻底删除审核范围 state/下拉、`scopeAll`/`scopePlan`/`scopeLabel`/`handleScopeChange`/`onScopeChange` 及任何 `reviewScope=all` / 「全部历史」/「All reviews」入口（由 bundle.test.mjs 静态锁定）。
  - 折叠头在进度成功且 `plan.state==='known'` 时优先显示 `X/Y` 药丸，`in_progress > 0` 时追加 `运行中 N` 蓝色药丸，之后柔和显示路由摘要（`summaryText` 独立节点，始终存在）。
  - 进度视图：`PfProgressTabView` 显示当前阶段徽标（当前阶段 · 日期 · 只读 / 当前阶段未知 · 只读），无范围下拉；等高双列 KPI（阶段完成度带 4px 进度条 + 审核通过率）；紧凑语义状态药丸条（进行中/审核中/就绪/待前置/需修改/阻塞/未知，tabular-nums，非零语义染色）；统一 `.pf-task-card` 卡片：当前任务（运行来源标签 agent_runs/手工开工/调度租约 + 开始时间或待采纳警示）、下一项/后续待办、未采纳审计回执（最近 5 条 + 共 N 条提示、taskId+语义结论药丸+role+右对齐 date 或「时间未知」+第二行 displayTitle，柔和琥珀左边 3px 边框，无刺眼红框）、最近审核单（最近 5 条，subjectId+语义裁决药丸+role+date+displayTitle+总数提示）；底部脚注 planPath/版本短 SHA/刷新时间/只读声明/仅非空诊断。
  - `CSS_TEXT` 全面重写：`.pf-rc-root` 集中定义完整 `--pf-*` tokens（表面/边框/文字/强调/5 语义色系/4 级字号+行高/4px 间距 sp-1..4/圆角/阴影/控件高度/过渡），兼容 `--dsw-*` 深浅色回退；组件规则仅引用 token，无散落裸十六进制/rgba 或非 token 间距（`bundle.test.mjs` 断言）；`:focus-visible` 2px accent、`:disabled` opacity 0.45/cursor not-allowed；路由配置 Tab 共用同一 Token 体系，预览/保存/取消/撤回/内存令牌/Escape 语义未改（既有静态与行为测试保持通过）。
- `dsh-pf-route-config/locale/zh.json`：title `PF 任务面板` + V2 描述；`locale/en.json`：title `PF Task Panel` + V2 描述。
- `dsh-pf-route-config/README.md` 与 `docs/DETAIL.md` 同步：标题、默认进度 Tab 前置、仅当前阶段（无历史范围入口、unknown 不回落）、最近 5 条富化、displayTitle/脱敏口径、`flow task active start|stop|list`、`--now`/`--sched-state-dir`/`PF_PROGRESS_SCHED_STATE_DIR`、封闭 7 键 env；满足 DOC-01（两份均列入回执变更文件）。

## 测试与证据

- `dsh-pf-route-config/test/bundle.test.mjs` 更新并强化静态守卫：标题/默认 Tab/挂载并行/唯一固定请求/无 scope 入口/无定时器/无存储/--pf-* tokens 存在/无裸 hex-rgba/字号与间距守卫/未采纳柔和边框/5 条富化字段/只读脚本边界/仅 progress-service 使用 child_process。
- 插件三套静态+行为测试 `tests 55 / pass 55 / fail 0` (`exit 0`, `logs/green-plugin.log`)；基线先红 `exit 1` (`logs/red-plugin.log`)。
- 视觉/真实 DSH 宿主重启与鼠标交互未在本包实测（见 C5 / 回执「未验证」）。
