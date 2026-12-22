---
title: "PF-C6B4-TOOL-CLOSEOUT-01 · DSFlash 隔离工具试点有限正式归档收口"
doc_type: task
status: PREPARED
preparation_status: prepared
author: lead
role: builder
owner: builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 3
last_verified: 2026-12-22
verified_against: 8f407ca126759aa7aa967fe6e1c89d163f10081e
authoring:
  seat: lead
  output_ref: pf-c6b4-closeout-r3/PF-C6B4-TOOL-CLOSEOUT-01/v3
  content_sha256: f36551c4885fde8b1f1698eae1963d2e43413465d880b25b5581f91d7addfe7a
---

# PF-C6B4-TOOL-CLOSEOUT-01 · 有限正式归档收口

**PREPARED — lead 起草（负责人 m31204 已授权修改流程细节并视为 Astra 派发；真实起草席位在 authoring 中以 lead + owner waiver 披露），尚未签发/冻结。** 只在 lead 另签的全新隔离副本新增两个普通文件：`docs/engineering/evidence/PF-C6B4-TOOL-CLOSEOUT-01/CLOSEOUT.md` 和十节交付回执 `docs/engineering/tasks/交付-PF-C6B4-TOOL-CLOSEOUT-01.md`。本任务是有限归档收口，把已有试点和失败记录如实整理给负责人审阅，**不是完整 C6/B4 验收，不新增采样、不重跑模型**。

## 起点和写入权限

- S4 是 lead 从 R2 S3 `e6313b0a53d3f733c2a9a5d104f4a76ae6cfdee8` 上冻结的唯一父提交；执行副本根基线为 S4，`git rev-parse HEAD` 的完整 40 位 OID 才是你的 `verified_against`，不得写 main/S3/旧 D/R1/R2 的 OID。repo.head/tree 仅是包书起草时的主仓来源。
- 两 allowed 路径都只能**直接新建普通文件**：不要覆盖，不要链接，不提交。允许创建它们的必要父目录（目录 mtime 变化不算主动写文件）。
- 除两 allowed 外，禁止任何主动写入，包括但不限于 `/tmp`、`TMPDIR`、`HOME`、仓外、缓存、备份、临时脚本、空白占位、日志、`tee`、shell 重定向、heredoc 落盘、先写后删。所有命令均不得写文件。不要读父根或旧根、凭据、网络、共享配置；不要调用子代理、后台任务、安装、gate、merge、push。
- 允许的工具仅用于读取 S4 冻结材料、运行列明验证命令和写两个 allowed 文件。若需要写临时脚本或改冻结输入/脚本/任务书，立刻停。

## 背景事实（以任务包 C1 和 CLOSEOUT-INPUTS.md 为准）

本包只收口以下既有事实，全部来自冻结输入：

1. 旧工具试点审计和 lead 采纳是 **ACCEPTED_WITH_FINDINGS（仅隔离试点）**，P0=0、P1=1、P2=6。P1 是 lead 把新代理基数少算了 2,182,400u（设 486,464,000u；500,000,000−11,353,600 应 488,646,400u），未超支但该预算面禁用。六项 P2 限制需概括：B4 两臂投递/路径偏移、手工任务专项裁剪、C6 note V1 与 B4 note V2 不可直接比、模板含旧 sessions 但 trace 是新会话、合规只是观察到的工具范围不是 OS 强隔离、usage/耗时/费用只是本地安全估价非账单或 served-model 证明。
2. 第一份正式归档 D 被独立审 **CHANGES_REQUESTED**（P0=0、P1=2、P2=2），lead 拒绝，不得重试或修复旧 D，未 gate/merge/push。P1-01：超越白名单在 `/tmp` 写 8 个文件；P1-02：把 `/tmp/verify_pf.js` 脚本冒充 `node -e` 内联全文并删改。
3. R1 在本地预算闸完成 7 笔请求后拒绝下一笔（剩 59,713,600u，下次预留 65,123,200u，差 5,409,600u；R1 已结算 82,379,600u，本地 429，零交付）。R2 完成 12 笔、218,577,600u、余 699,042,800u，零交付：抄写 05a 命令漏了三个 `pair.` 前缀，ReferenceError 后触发 max-tokens；冻结任务书原命令可复现 exit0/ASSERT PASS。不得改写旧尝试或旧账。
4. 全部 usage、charge、耗时均是本地观察/保守估价，不是官方账单、实付或 served-model 证明；校准永久 HELD；主仓/生产/交易/共享配置未改。

## Work items

### C1 — 新增简短收口 CLOSEOUT.md

先读 `docs/engineering/evidence/PF-C6B4-TOOL-CLOSEOUT-01/inputs/CLOSEOUT-INPUTS.md` 全文（只读），再写 `docs/engineering/evidence/PF-C6B4-TOOL-CLOSEOUT-01/CLOSEOUT.md`。建议 2–4KB，清楚、不抄长脚本或日志。必须包含任务包 C1 要求的所有身份/数值/结论：READOUT 11,297B 和完整 SHA-256 `f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542`；ACCEPTED_WITH_FINDINGS 的 P0/P1/P2 计数与 P1 基数错误/未超支/禁用；六项 P2 限制要点；D 的两项 P1 及拒绝/未采纳/未 gate/merge/push/不得重试；R1 和 R2 的笔数、金额、剩余、无效交付及原因；非官方账单/served-model、校准 HELD、不改生产/交易/共享配置/旧证据。**文末逐字粘贴 verifier 的完整 stdout**（13 行，以 `PF-CLOSEOUT-CHECK status=OK` 开始，含 scriptSha256）。

### C2 — 只读 verifier、仓库核对、自检

完成收口内容所需的唯一验证是从副本根运行：

```
/usr/local/bin/node docs/engineering/evidence/PF-C6B4-TOOL-CLOSEOUT-01/verify-closeout.mjs
```

捕获真实 stdout 与 stderr；它必须 exit 0、stderr 空，stdout 完整保留到 CLOSEOUT.md 与回执。不得修改脚本或输入，也不要另造同类验证脚本。此命令只读。其后运行只读的 `git -c core.quotePath=false status --porcelain=v1 -uall`、`git -c core.quotePath=false diff --name-only HEAD`、`git diff --check`（保留中文交付回执的未转义字面路径），真实记录退出码和关键读数：相对 S4 只有两 allowed 未跟踪文件、无已跟踪修改、无空白错误。若任何输出显示越界/漂移，立即停并如实报告，不修它。

回执落盘后运行（固定完整命令，在副本根）：

```
node src/cli.ts check-return --task=docs/engineering/tasks/PF-C6B4-TOOL-CLOSEOUT-01.task.json --receipt=docs/engineering/tasks/交付-PF-C6B4-TOOL-CLOSEOUT-01.md --base=HEAD --json
```

允许为可修正的格式问题最多运行 3 次，只改两 allowed 文档且保持事实；若遇到范围、环境、脚本、任务书缺陷或预算触限则停并如实报告。**若最终 check-return exit 0 且 ok:true、summary.errors 为空，立即停止检查和写入，以磁盘回执为最终答案；不要再改回执去回填 check-return 输出或自身 SHA。** 外部会话会保存原始 check-return 输出供审计；回执只需诚实写“本轮运行了命令，自检结果由外部会话留存待独立复核”，不用声称正式通过/独立验收。

### C3 — 十节交付回执

写入 `docs/engineering/tasks/交付-PF-C6B4-TOOL-CLOSEOUT-01.md`。第一行必须是 `---`，前置 YAML 恰以下六字段（不要增删字段，值照抄；verified_against 用你实测 S4 OID）：

```yaml
---
title: PF-C6B4-TOOL-CLOSEOUT-01 交付回执
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: dsflash-isolated-builder
last_verified: 2026-12-22
verified_against: <实测S4的40位OID>
---
```

正文按以下顺序**恰好十个**非空二级标题，逐字同名：`## 一句话结果`、`## 变更文件`、`## 判据结论`、`## 验证证据`、`## 未验证`、`## 自决记录`、`## 需要人工复核`、`## 需要决定`、`## 经验系统交付检查`、`## 本次发现`。
- `## 一句话结果`：一句话说清只在隔离副本新增 CLOSEOUT 和回执，有限归档完成，非正式 C6/B4 验收。
- `## 变更文件`：唯一清单项是“- `docs/engineering/evidence/PF-C6B4-TOOL-CLOSEOUT-01/CLOSEOUT.md`”（列表横线后跟一个反引号包裹的路径），只列这一个文件；不要列回执自身、任务书或继承输入。doc_impact 声明只对账这个路径。
- `## 判据结论`：用 C1/C2/C3 三行小表，列判据、结论、证据；C1/C2/C3 都要出现，结论写实（不要写正式验收）。
- `## 验证证据`：逐条记录 verifier、git 三命令及 outputs/退出码，以及 check-return；包含 verifier 完整 stdout；不要写你没有真正运行的命令或结果。
- `## 未验证`：写清独立终审/lead 采纳、正式 gate/review、官方账单/实付/served-model、完整 C6/B4 未验证；不夸大。
- `## 自决记录`、`## 需要人工复核`、`## 需要决定`：各写 `无`。
- `## 经验系统交付检查`：写 `OP-006 已采用；未采用项：无；新增：无。project 无候选返回，kit unavailable（未检索，不可称无匹配）。`
- `## 本次发现`：写 `无新增`。

**最终回答**必须与磁盘回执逐字节一致（含结尾 LF）：先 `---`，无代码围栏、无前后解释、无额外空行；哪怕检查结果看起来已通过，也不要改写正文。只调用回答工具输出回执全文。

## 预算、次数和停止

- 本 R3 收口所有最多 3 次由 lead 另行启动的新会话共享一个独立预算闸：699,042,800u（¥6.990428）、总计最多 32 个上游请求；单次内部最多 16 请求、约 360 秒超时。无自动重试或 lead 以外追加；你这一次失败即停，由 lead 核查原样后再决定是否另开新会话。不得自调用模型或联网。
- 不花多余步骤；如遇到预算硬闸、工具不可用、git/verifier 声称不一致或文件权限问题，马上停并如实保留，不重试、不修旧物、不自创验证脚本。

## 经验、文档影响与红线

- 经验：lead 已做三源检索（operator 7 条；project 无返回候选；kit unavailable 未检索）。采用 operator `OP-006`：唯一声明 CLOSEOUT.md 对照实际改动和回执变更清单，避免把继承材料算成你的改动。
- Document impact：只更新 `docs/engineering/evidence/PF-C6B4-TOOL-CLOSEOUT-01/CLOSEOUT.md`；inputs、verifier、task、book 均为 lead setup，不得修改或列入你的变更文件。
- 红线：只在隔离副本两 allowed 新建普通文件；禁所有其他主动写（含 `/tmp`、TMPDIR、HOME、重定向、临时脚本）；只读冻结材料，不改脚本/输入/任务书/旧证据/代码/配置；不联网、子代理、提交、gate、merge、push；不使用占位或先写后删。

## 交付检查

- `delivery.requireCommit: false`，不要提交。回执未提交留存。
- 唯一许可的仓库自检为上面的 `check-return --base=HEAD --json`；最多 3 次，自检结果由外部日志证明，不要为了追补 JSON 再改回执。
- 交付格式固定：两个 allowed 文件；最终回答逐字节等于回执。
