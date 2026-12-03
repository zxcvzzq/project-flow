---
title: 交付-PF-OBS-01A2-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (DSH subagent, claude / qwen4-max)
last_verified: 2026-12-04
verified_against: 576c1d8
---

# 交付-PF-OBS-01A2-AUD · MCP 只读入口独立审计

## Review conclusion

ACCEPTED — B1–B6 全部在固定版本（HEAD 576c1d8，plugin/src/tests 与 builder 交付版 ceb0973 逐字节一致）上以自建夹具与独立探针复跑为真；50/50 断言 PASS，npm run check 691/691，check-return 在 builder 交付版 exit 0/errors=0；无 P0/P1，唯一 P2 为判据证据未归档的流程留痕缺口（任务包 allowed_paths 设计所致，非伪绿），不构成本批代码事实性否定。

## 一句话结论

`flow_project_status` 的注册/只读标注/输入白名单、与 CLI 同一投影的双入口深相等（含翻页、多根、跨入口游标）、只读不变量与越界/错误/授权根边界均经独立负例实证；自述数字凡可复现者全部为真，两处不可复现项如实降级未验证。

## 逐条判据

| 判据 | 结论 | 证据 | 命令与退出码 |
|---|---|---|---|
| B1 注册与信封 | 达成 | evidence/PF-OBS-01A2-AUD/B1.md | probe.mjs exit 0；tools/list 19（15ro+4w）、readOnlyHint=true、properties 恰 root/limit/cursor、additionalProperties=false；单块可解析 schema=project-status.v1 全键齐 |
| B2 双入口一致 | 达成 | B2.md | parity 红 exit 1（仅 asOf 差）→ 绿 exit 0；page1/page2 归一深相等、snapshotId/nextCursor 逐字节；多根 3 项目两页一致；CLI 游标喂 MCP 互通；双连跑 snapshotId 稳定 |
| B3 只读与边界 | 达成 | B3.md | 摘要/git status/.git/index 前后全同；越界 symlink（含 symlinked .flow.json）零出现+symlink-skipped；14 非法参数 -32602 且探针证明零启动+阳性对照；不存在根/坏/陈旧游标无栈信封+CLI exit 2；无 root 三形态拒绝不扫 cwd |
| B4 质量门与交付链 | 达成（带基线注记） | B4.md | npm run check exit 0（691/691≥685）、docs:check exit 0；builder diff 8 文件全 allowed 零 forbidden；check-return 红@HEAD exit 1/errors=5（均 setup 提交）→ 绿@clone-ceb0973 exit 0/errors=0/warnings=1；无 origin/obs-a2、gate-latest.json 缺失 |
| B5 回执真实性 | 达成 | B5.md | 691/691、19 工具、6 新测试（17 总）、台账 run 记录均独立核实；snapshotId 7ed3f29e1d021eca 与历史首红不可复现→列未验证；GEN 两条脱敏六字段齐 |
| B6 发现与建议 | 达成 | B6.md | P0/P1 无；P2×1、P3×4 逐条定位；未验证与建议分列，不替 lead 裁决 |

## 独立反例（超出 builder 测试维度，均 PASS）

- 多根翻译：MCP root 数组→CLI 重复 --root，3 项目 limit=2 两页深相等（builder 仅单根）。
- 陈旧游标：签发后改快照→MCP 拒绝并点名 different snapshot（builder MCP 测试未覆盖）。
- symlinked .flow.json（文件级越界）变体；纯空白 root、limit:true、root:[42] 等非法变体。
- 探针日志法证「零子进程启动」+阳性对照（强于 builder「无 result」断言）。
- 无 root 拒绝三形态：env 置空/env 删除/cwd=本仓库；env 授权阳性对照。
- 跨入口游标互通、snapshotId 双连跑确定性。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01A2-AUD.md`
- `docs/engineering/evidence/PF-OBS-01A2-AUD/B1.md`
- `docs/engineering/evidence/PF-OBS-01A2-AUD/B2.md`
- `docs/engineering/evidence/PF-OBS-01A2-AUD/B3.md`
- `docs/engineering/evidence/PF-OBS-01A2-AUD/B4.md`
- `docs/engineering/evidence/PF-OBS-01A2-AUD/B5.md`
- `docs/engineering/evidence/PF-OBS-01A2-AUD/B6.md`
- `docs/engineering/experience/GEN-PF-OBS-01A2-AUD.md`

## 验证证据

红→绿对（先红后绿，真实复现，两条；exit 1 输出均先于 exit 0 记录）：

1. **双入口归一墙钟**：红 `node parity.mjs out/mcp-page1.json out/cli-page1.json` → **exit 1**，`PARITY FAIL (normalize=false)`，差异仅 asOf（19:53:23.346Z vs .541Z）；绿 同命令 `--normalize` → **exit 0**，`PARITY OK snapshotId=19be37cdccf9e2ef nextCursor=eyJ2Ijox...MX0`。page2/多根归一比较均 exit 0。
2. **check-return 版本钉扎**：红 `node src/cli.ts check-return --task ...PF-OBS-01A2.task.json --receipt ...交付-PF-OBS-01A2.md --base=2554e42` 在 HEAD 576c1d8 → **exit 1，errors=5 warnings=1**，5 条 CR-12 点名 agent-runs.jsonl/quota.jsonl/AUD 任务包/任务书/builder 任务包 head 绑定，`git log` 归因均属主会话 setup 提交 e989287/576c1d8；绿 `git clone --no-hardlinks` 至 /tmp 并 checkout ceb0973 后同命令 → **exit 0，errors=0，warnings=1**（CR-12 回执自指，与 builder #5 逐字吻合）。

另：probe.mjs 50/50 PASS exit 0；npm run check exit 0（tests 691/pass 691/fail 0，duration_ms 61585.96）；docs:check exit 0；只读窗口摘要 6e31c444…、index 4745370c… 前后相同；探针后本仓库 git status 仍空。原始输出见 B1–B6.md。

## 未验证

- DSH 真实宿主客户端渲染（需重启宿主；本次仅协议层 stdio JSON-RPC）。
- 系统调用级打开取证（macOS 无 strace/dtrace）；以白名单构造+摘要/index 不变+探针零启动间接证明；真实只读挂载演练未做。
- 跨平台（仅 macOS arm64 / Node v24.14.1）；Linux/Windows 未测。
- 大工作区 cap 截断与并发扫描的双入口表现（仅固定小夹具；cap 由 A1 测试覆盖）。
- 禁读哨兵（.env/凭据零打开）未在 MCP 入口重跑；扫描侧 src/** 本批零改动，沿用 A1 已验收 CLI 测试。
- builder 自述 snapshotId 7ed3f29e1d021eca 与历史首红输出（临时夹具/时点不可回滚）；机制已独立再推导。
- gate 未跑（主会话 --yes 步骤），不对其结果做推断。

## 发现分级

- P0/P1：无。
- P2 AUD-F-01：builder 判据证据指针 M1.md…M4.md 未归档（evidence 无 PF-OBS-01A2 目录、index.json 零条目）；根因 builder allowed_paths 不含 evidence 目录而判据引用 M*.md（任务包设计缺口，A1 同款）。回执内嵌输出已独立复跑为真，非伪绿；由主会话补 evidence add 或修正指针。
- P3 AUD-F-02：AGENTS.md 仍写 14 只读，与四处文档的 15 不一致；不在 builder allowed_paths，builder 已点名；留主会话同步。
- P3 AUD-F-03：自述 snapshotId/历史首红不可独立复现（验证边界，非缺陷）。
- P3 AUD-F-04：lesson add 单块捕获约束适用本回执两条六字段发现之 builder 版——第二条需主会话显式补录（A1 同款既有工具约束）。
- P3 AUD-F-05：DESIGN 修订表未追加 v0.39 行（发版步骤决定，builder 已自决留痕）。
- 观察项（非缺陷）：MCP 对纯空白 root 按 trim 拒绝，严于 schema minLength:1；两入口均拒绝、错误形态不同，系有意收紧。

## 建议

- 倾向 ACCEPTED：无 P0/P1，P2 为验收阶段可补的流程留痕，不构成 builder 返工。请 lead 裁决 AUD-F-01 补录方式、F-02 文档同步批次、F-04 第二条 GEN 补录、F-05 发版口径。本审计未参与被审实现，无利益冲突。

## 自决记录

- builder check-return 复核钉扎其交付版 ceb0973 的 /tmp 克隆（--no-hardlinks），避免向本仓库 .git 写 worktree 元数据；当前 HEAD 的 exit 1 逐条归因 setup 提交，不判 builder 违规。
- 本回执 check-return base 取 576c1d8（含本任务书的 setup 提交）。
- 变更文件按 CR-12 与 A1 先例列全 8 个允许产物（回执+6 证据+GEN）；派单「回执自身在列、不写无」已满足。
- 只读窗口内只夹被测调用、无夹具操作（A1 窗口纪律）；探针/夹具/克隆全落 /tmp，结束清理；仓库内仅写允许路径。
- 结论 ACCEPTED 而非 CHANGES_REQUESTED：P2 属流程留痕（证据归档），被审事实已独立复跑为真。

## 需要决定

- needs: lead
- blocking: false
- question: AUD-F-01（builder 判据证据 M1–M4 未归档）由主会话验收前补 evidence add，还是退回 builder 补交？AGENTS.md 工具数（F-02）与 builder 第二条 GEN（F-04）是否随本批一并补录？
- options: 主会话补录归档/台账后按 ACCEPTED 验收；或退回 builder 补交证据并重出回执。
- recommendation: 主会话补录即可——P2 为流程留痕缺口（任务包 allowed_paths 不含 evidence 目录所致），被审事实已独立复跑为真，不构成返工。
- consequence: 维持 ACCEPTED 结论；补录动作写入本批验收记录与经验台账。

## 需要人工复核

- lead 对 AUD-F-01：验收前补 evidence add 归档 M1–M4，或把 builder 判据指针改为回执内锚点。
- lead 对 AUD-F-02：AGENTS.md 工具数 14→15 的同步批次。
- lead 对 AUD-F-04：builder 回执第二条六字段发现（墙钟归一）显式补录台账；连同本回执 GEN 提案走 lesson add/promote。
- lead 对 AUD-F-05：DESIGN 修订表 v0.39 发版口径。
- gate 由主会话另行 --yes 执行；最终验收结论由 lead 判定，本审计不代判。

## 经验系统交付检查

- 采纳 L-002（跨入口收敛同一纯函数）：实证 MCP 仅翻译参数并转发同一 CLI 投影，plugin 内零判断复制；多根/游标/错误信封双入口同构。
- 采纳 L-001（先写多入口一致性测试）：以自建夹具先做归一深比较+逐字节哈希/游标断言，红绿对锁住会红/不会红。
- 新增：一条见 ## 本次发现 与 docs/engineering/experience/GEN-PF-OBS-01A2-AUD.md（已脱敏，PROPOSED，待主会话 lesson add/promote）。

## 本次发现

- 触发信号：需要证明某入口在启动任何子进程/副作用之前就拒绝非法参数，而被测层允许经环境/配置替换其子进程入口；仅断言「返回错误、无结果」不足以证明进程未启动
- 一句话结论：把子进程入口指向只记录 argv 并以哨兵码退出的探针，断言非法用例下探针日志为空，再用一次合法调用证明探针确能记录启动（阳性对照），排除「日志为空只因探针没接上」的假阴性
- 证据：本审计 14 组非法参数全部 -32602 且探针日志文件不存在；同一探针下合法调用恰记录 1 次 project-status 启动并透传 exit 99
- 适用范围：任何「参数校验先于子进程/网络/写副作用」的边界验证（CLI 包装层、协议网关、SDK 入口）的独立审计或测试
- 失效条件：子进程入口不可经环境/配置替换，或拒绝路径不经过该可替换入口时，需改用系统调用级取证
- 复核日期：2027-03-04
