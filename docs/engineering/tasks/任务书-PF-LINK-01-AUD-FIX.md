---
title: 任务书 · PF-LINK-01-AUD-FIX 补齐独立审计五项判据证据
doc_type: task
status: PREPARED
owner: independent-auditor
reviewer: lead
risk: L2
plan_version: 1
verified_against: ac86f65
---

# 任务书 · PF-LINK-01-AUD-FIX

## 1. 背景与目的

PF-LINK-01-AUD 的独立审计回执已在 ac86f65 提交，结论为 ACCEPTED，C1-C5 均有内联命令与输出。但该审计把五项判据证据留在 /tmp 的原始日志中，没有按原任务包要求落盘到 docs/engineering/evidence/PF-LINK-01-AUD/C1.md 至 C5.md。临时目录不可长期复核，因此本包只做证据补齐与一致性核对，不重做完整审计。

本包不改变产品行为，不改变 C1-C5 判据，不预设 ACCEPTED 必须保留。若拆分时发现回执与原始日志矛盾，必须如实降级相应结论并写明理由。

## 2. 签发与执行身份

- 起草：lead。Astra 在 2026-12-06 19:47 触发 Codex 额度上限，恢复时间为 21:52；本包是机械性证据补齐，不是设计包，故由 lead 起草并自审路径与判据。后续设计类任务包仍由 Astra 起草。
- 签发与最终裁决：lead。
- 执行：独立审计席位 dsh-audit（只读角色）；回退 grok-47-ro、gpt-astra-ro。执行者不得是 PF-LINK-01 的起草者或实现者。
- 提交：本包 requireCommit=false。执行者不提交；lead 收件后机械提交证据与回执。最终 check-return 由 lead 在原审计基线上执行。

## 3. 起始状态与版本关系

| 项 | 值 |
|---|---|
| 仓库 | /Applications/My_everything/dsh/project-flow-link01 |
| 本包 setup | ac86f65（已含 PF-LINK-01-AUD 回执） |
| 原施工基线 B | ab09c042fe00e7d76996dd8afb2872cf89c06313 |
| 原施工交付 D | ef0e9449eb5f1509b3b22ed3196e8a77ae1b8b7a |
| 原施工回执 R | 6f7f865c3d7bcc355a956100f8ab720b7e27b25d |
| 原审计 setup A | 041173d5d54a7a83a17998b10fd2c1eff608dbbc |
| 原审计回执提交 | ac86f65 |

原始证据目录：/tmp/pflink01-aud-20261206T113146Z/。其中 probes/c1.mjs、probes/c2c3-clean.mjs 与 logs/ 下的 41 个日志是本包的唯一原始来源。若目录或文件缺失，必须在证据中写明缺失项，不得用回执文字冒充原始日志。

## 4. 必读

- skills/project-flow-auditor/SKILL.md
- docs/engineering/tasks/PF-LINK-01-AUD.task.json
- docs/engineering/tasks/任务书-PF-LINK-01-AUD.md
- docs/engineering/tasks/交付-PF-LINK-01-AUD.md
- docs/engineering/tasks/PF-LINK-01.task.json
- docs/engineering/tasks/任务书-PF-LINK-01.md
- docs/engineering/tasks/交付-PF-LINK-01.md
- docs/engineering/evidence/PF-LINK-01/README.md
- docs/engineering/review/PF-OWNER-DECISIONS-2026-12-06.md

## 5. 交付物

### 5.1 C1.md

对应原判据 C1（任务索引内容）。至少包含：

- 判据原文与结论（满足/不满足/部分满足）。
- 命令：node probes/c1.mjs D/docs/engineering/tasks/README.md。
- 退出码与关键输出（至少 22 项 PASS、FAIL_COUNT=0）。
- 逐项事实：正式表 7 列、2 行；四态与生命周期四态；缺回执=未交付；独立验收才 accepted；三条表外示例逐行绑定项目/任务/尝试/版本且无活动链接。
- 原始日志路径 logs/c1-probe.txt 与回执行号。

### 5.2 C2.md

对应原判据 C2（scaffold 创建/保留/恢复）。至少包含：

- 命令：node probes/c2c3-clean.mjs。
- 退出码与关键输出：首次 created 恰一次、默认重跑 skipped 且字节不变、--force created 恰一次、证据计数 2/2/2、索引只读 0444 时 exit 0 且 mtime 不变。
- 源码边界：src/commands/scaffold.ts:221 唯一调用、209-216 唯一写入分支。
- 原始日志路径 logs/c2c3-clean.log 与回执行号。

### 5.3 C3.md

对应原判据 C3（链接与边界）。至少包含：

- README 第 7/8/9 行的三类链接约定与核对要求。
- auto 三夹具 B/D 结果：缺回执 blocked、异名文档 blocked、规范回执 done。
- 通用 flow index 四份输出逐字一致（62 bytes，sha256 19dfecb…）。
- 无文件名状态推断、全局扫描、面板、ETA、历史回写。
- 日志与回执行号。

### 5.4 C4.md

对应原判据 C4（测试与回归）。至少包含：

- D 的干净 git clone 上目标测试 24/24、typecheck exit 0、npm test 1178/1178、docs:check exit 0、npm run check 1178/1178。
- 红-绿对：B scaffold + D 测试 16 项 11 pass/5 fail、D scaffold 16/16 pass。
- 首次 archive 副本因缺 .git 导致 1 项测试失败的负结果，以及改用干净 clone 的理由。
- 日志路径 logs/target-tests-git.log、logs/npmtest-git.log、logs/docscheck-git.log、logs/npmcheck-git.log、logs/red-scaffold-tests.log、logs/green-scaffold-tests.log。

### 5.5 C5.md

对应原判据 C5（范围与证据）。至少包含：

- B..D 三个文件与 allowed_paths 逐项比对。
- B..R 仅新增施工回执。
- R 上以 B 运行施工 check-return 的 JSON 与 exit 0。
- 审计回执变更文件只列自身。
- 日志路径 logs/c5-scope-fix.txt 与 /tmp/pflink01-c5-checkreturn.json。

### 5.6 E2-rerun.md

记录两次独立复跑：

- node probes/c1.mjs D/docs/engineering/tasks/README.md，记录日期、cwd、退出码、PASS/FAIL 计数。
- node probes/c2c3-clean.mjs，记录 AUD_ROOT、退出码、关键 PASS 行。

探针与夹具必须来自 D 的冻结副本；不得修改探针断言。复跑结果必须与回执一致；不一致时写入 Findings 并说明影响。

### 5.7 E4-scope.md

列出 git status 的实际改动、逐项对照 allowed_paths/forbidden_paths、确认未运行 flow gate、未提交、未 push、未改产品代码。

### 5.8 回执更新

更新 docs/engineering/tasks/交付-PF-LINK-01-AUD.md：

- 在变更文件节逐项列出 C1.md、C2.md、C3.md、C4.md、C5.md、E2-rerun.md、E4-scope.md 和回执自身。
- 增加“证据补齐说明”：原审计已于 ac86f65 给出 ACCEPTED；本包只补落盘证据并复跑两个探针，结论未改变；若某项无法复核，明确写出降级。
- 不删除原 Findings、未验证、需要人工复核。

## 6. 判据

- E1：五个判据证据文件存在、非空、含命令/退出码/输出/日志路径。
- E2：证据与回执及原始日志一致，两个探针至少各复跑一次。
- E3：回执变更文件完整，归档说明清楚，结论与证据一致。
- E4：只触碰允许路径，只读，不提交，不运行 gate。

## 7. 执行顺序

1. 读取回执与原始日志目录，建立 C1-C5 与日志文件的对应表。
2. 写 C1-C5.md，逐项引用原始输出；不确定处标注限制。
3. 复跑 c1.mjs 与 c2c3-clean.mjs，写 E2-rerun.md。
4. 写 E4-scope.md，核对 git status 与路径边界。
5. 更新回执变更文件与归档说明。
6. 自检：五个文件存在且非空；回执无 TODO；git diff 只含允许路径。

## 8. 收件与验收

lead 收件后执行：

- git diff --check
- 逐文件检查 C1-C5 非空且含命令/退出码/日志路径
- git diff --name-only 对照 allowed_paths
- 在原审计基线 041173d 上运行：
  node src/cli.ts check-return --task=docs/engineering/tasks/PF-LINK-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-LINK-01-AUD.md --base=041173d
  要求 errors=0；CR-12 对回执自身的 warning 可接受。

## 9. 边界

允许：docs/engineering/evidence/PF-LINK-01-AUD/**、审计回执、本包/书、GEN 提案。

禁止：src/**、tests/**、scripts/**、plugin/**、skills/**、gate.json、package*.json、models*.json、docs/design/**、docs/kit/**、plans/ledger/review、施工任务包与回执、施工证据目录、KIE 任何路径。

不运行 flow gate，不提交，不 push，不操作云端或生产。
