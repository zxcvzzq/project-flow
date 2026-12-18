# A1 普通 CLI 事实定位：正例

新公开 JSON 只在同键的明确会话引用或明确起点有冲突时附加证据。每条冲突原始记录的 source.path 和 source.line 指向自己的原始 JSONL 行。两条记录各自的 conflict.fields 和 conflict.sources 共享冲突字段和来源行。两种输入顺序、sessionRef 和 startedAt 两种冲突、正常条数和 limit=1 均通过。位置是物理行号；空行和一条坏行后的有效记录仍位于第 4 行。终态保留 durationMs=4000，查询不写账本。project-status 保有按 attempt 投影的职责；公开 runs 的记录仍是原始形状，不应作为两个已完成 attempt 计数。
