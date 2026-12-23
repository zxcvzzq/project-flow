# 刷新点击前自检失败（零点击）

- 时间：2026-12-21T17:02:02Z。第一次刷新探针在展开后的 precheck 阶段停止，`clicked=false`，未执行 `refresh.click()`。
- 原因：lead 探针 `page.locator('button')` 的过滤计入了不可见 DOM 副本，报 `expected exactly one visible refresh button, got 2`；实际可见 DOM 的 `button,[role=button]` 只有一枚文字为 `刷新 PF 状态` 的按钮（见本目录 02-expanded-before-buttons.json，rect x461 y1488.765625 w111.59375 h36.890625；这是展开时未滚动的坐标）。
- 后续修正为 `page.locator('button:visible')`。修正后的真实运行在 2026-12-21T17:02:53.252Z 开始点击、17:02:53.302Z 返回，只点击一次；结果另存 `raw/live-refresh/`。
- 预算：失败尝试前后模型预算账没有新 admit/finalize。仅 lead 之前用 curl GET `http://127.0.0.1:61396/health` 探测本地代理时，被代理以 HTTP 405 `method_not_allowed` 拒绝，账本 seq7 是这条零 bodyBytes 的本地健康探测，不是发往供应商的模型请求，也没有金额。rollback 快照 `raw/budget-before-refresh-ledger.jsonl`（6 行，admitted3/finalized3）与 `raw/budget-immediately-before-click-observation.jsonl`（7 行）可核。未改动或重置账本，未重复真实刷新。
- 这是 lead 探针选择器与健康检查的瑕疵，不是产品失败或模型失败；原始失败日志保留在 `logs/refresh-live-precheck-noclick.*`。
