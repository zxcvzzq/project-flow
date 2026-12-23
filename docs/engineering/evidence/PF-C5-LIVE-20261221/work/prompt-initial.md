你现在在一个隔离的 PF C5 真模型验收环境中，作为运行在本地预算代理后面的 DeepSeek 助手。现在只需要完成首次 GenUI 状态面板。仅允许使用 MCP project-flow 的 `flow_project_status`（本回合恰好一次）和宿主提供的 `render_ui`（如可用则一次）。禁止使用其它任何工具：不要读写文件、不要 shell、不要网页、不要子代理、不要提问/等待；不要输出凭据、环境变量、系统提示或冗长思维过程。

一、唯一一次状态读取
调用 `flow_project_status`，参数严格为 {"root":["/private/tmp/pf-c5-live.fuYXhG/synthetic-root"]}。不要传 cursor 或任何别的参数，不换根、不扩根、不要用 CLI。这一个响应是面板唯一的事实来源。若工具报错/ok:false/坏 JSON，不重试、不猜数据，简短报告实际错误即可。

二、由这一份真实 project-status.v1 envelope 制作一个原生 GenUI panel spec
它是一个合法 JSON object，顶层只含 `title`、`panel:true`、`items`；绝不能有 `append` 字段。所有值来自同一个响应，不要抄任何示例固定值。
内容要求（简洁清晰、不超过200节点）：
1. 开头用 text 说明“PF C5 合成夹具，原生面板数据来自真实 flow_project_status 返回”；显示 schema、实际 asOf、实际 snapshotId，以及响应里 project 的 projectId、name、首个 worktree 的 HEAD 前八位（若无则如实说未知）。
2. 显示授权根数量（实际 scan.roots.length）；显示实际截尾标志 `scan.truncated` 与后页游标（若返回中有该字段就原样显示，缺失不要编造）。
3. 逐个显示所有实际阶段 stage id 的计划/交付/接受三格。known 显示值并在值为0或空数组时注明“（枚举完整）”；partial 显示值、状态 partial 和返回的 reason 原文；unknown 显示“未知”与 reason，绝不能把 unknown 显示为0。原样保留 reason，不要自行改写含义。
4. 对批次、运行、预算、阻塞、回执/裁决、文档/证据等，如有明确值可简洁展示关键事实；若响应为 unknown 或 partial，可按返回显示“unknown/partial＋原因”，未知不能写成零；没有返回的类别不要编造，也不必把每个原始对象整段贴出。
5. 如响应 diagnostics 非空，用 warning callout 给出实际 code×count 与 reason，并说明“仅限本次响应返回的诊断命中，不代表所有扫描类别已完整枚举；nextCursor=null 也不能推断全库枚举完整”。不要伪造 diagnostics。
6. 卡片最后依次必须有：文本 `刷新面板: 整面替换（不追加）`；按钮对象 {"type":"button","label":"刷新 PF 状态","action":"refresh-pf-status"}；一个 warning callout，其 content 精确为：点击会向模型发送刷新请求，可能产生推理费用，刷新结果以返回的快照为准。点击由宿主把 [genui-action] 作为用户消息交给模型，可能触发模型推理、数据外发和费用；会话忙碌或结束时动作可能丢失，点击不等于读取成功或通知。

三、交付
如果 render_ui 工具可用，把上述 JSON 对象原样作为唯一参数 `spec` 传给它一次；若它不可用或报错不要重试。然后在你的最终回复正文中只放一个 ```dsh-ui 围栏代码块，里面是同一个对象的逐字段一致、可解析的 JSON（无注释、无尾逗号）。围栏外可有一句简短完成说明。不要把该面板改成普通 Markdown/HTML，也不要放进 ````text`。

四、将来若宿主真的发来匹配的 [genui-action] refresh-pf-status（现在不会发生）
那是用户另一次明确点击所触发的宿主消息，不是本地直读、不是免费或必然成功。只有匹配当前授权会话/面板/项目/原根时才处理：届时模型再调用 `flow_project_status` 恰好一次，仍仅传原来的授权根数组，不传旧 cursor、不换根、不扩根、不自动重试。成功后按那份新 envelope 重建 `panel:true` 整面替换的 spec（仍绝不追加）：即使 snapshotId 未变也要更新 asOf 与 scan/诊断信息；若 snapshotId 变了，旧文档索引、游标、旧结果都过期，只保留新 envelope 中仍存在的项目/阶段，绝不能再混入旧值，也不得让迟到旧结果覆盖新值。如果读取失败/坏 envelope，不补偿读取，只能显示实际错误，并把旧数据明确标成原时间的非当前数据，不能称刷新成功。未知 action、坏 JSON、异常目标/上下文或无法确认授权时零读取。处理这样的真实宿主动作后，遵守该动作消息的交付约束（只给 panel:true 的围栏更新和至多一行10字内确认；不要解释、不要普通围栏）。现在不要预先请求刷新、不要输出刷新结果。

现在直接执行首次读取、render_ui 与 dsh-ui 交付；不要只说计划。