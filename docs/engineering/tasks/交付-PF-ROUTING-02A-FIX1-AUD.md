---
title: 交付-PF-ROUTING-02A-FIX1-AUD
doc_type: delivery_receipt
status: AUDITED
owner: claude-auditor
last_verified: 2026-12-03
verified_against: df834e2dd56b94ebc7e40ffa929b2347233aeb28
---

# PF-ROUTING-02A-FIX1-AUD 审计回执

一句话结果：对 FIX1 交付链（交付头 b7e78bd，审计运行基线 df834e2）独立复跑全部检查并直接验证交付/提交语义，结论 ACCEPTED；3 条 P2 过程发现（交付后 setup 提交造成 check-return 过期、任务包 legacy 嵌套字段、库内无真实 flow run 台账），无 P0/P1。

## Review conclusion
ACCEPTED — A1–A6 全部由本审计自行复现：642/642、verifyDeliveryCommit 正负例、自建假执行器场景、可复现红→绿对；发现均为 P2 过程/证据注记，不改变本批结论。

## 判据复核（Criterion coverage）

| criterion | result | evidence |
|---|---|---|
| A1 | 达成 | ec2b21a 是 b7e78bd 祖先（is-ancestor exit 0）；ec2b21a..b7e78bd 变更 9 路径（含中文回执）全在 FIX1 allowed_paths，无 forbidden；5cf7d7d 仅含 8 个代码/文档路径，b7e78bd 仅追加回执；回执 blob a1b87204… == 工作树 hash-object（diff --quiet exit 0）；未 push：origin/main=bca8e90，5cf7d7d/b7e78bd 不在其中（本地领先 11），无 flow-push-token；9394cb9/dd79429 仍为 HEAD 祖先。 |
| A2 | 达成 | 本审计亲跑：npm run typecheck exit 0；npm run check exit 0（ℹ tests 642 / pass 642 / fail 0）；npm run docs:check exit 0（启动包 v4.6）。未引用 builder 日志。 |
| A3 | 达成 | 自建假执行器 harness（/tmp，不依赖库内测试）验证：exit0+有效回执→delivered/ok=true；空回执→missing_receipt、CLI exit 1 而台账行保持 exitCode 0/failure other/delivered false；旧/错任务/符号链接→invalid_receipt、delivered false；exit 7 保留真实 exitCode 且行5封存 delivered=true/ok=false；requireCommit 缺提交→missing_commit、额外路径/blob 不一致→invalid_commit、delivered false；check-return warning-only→ok=true，内容错→verification_failed+exitCode 1（delivered true），基础设施缺失→exitCode 2；quota 封存 attempt1 行 delivered=true 后 fallback attempt2 行 delivered=false（src/commands/run.ts:435 逐 attempt 重置生效）。 |
| A4 | 达成 | 直接调用 verifyDeliveryCommit（b7e78bd 检出的克隆）：真实链正例 ok=true；非 ASCII 额外路径 额外.md→invalid_commit extra、models.json→forbidden、orphan 分支→非后代 invalid_commit、无新提交→missing_commit、blob 不符→invalid_commit；对照实验：`git diff --name-only` 不带 -z 时 交付-*.md 呈 `\344\272\244` 八进制转义，带 -z 保留原始路径（src/core/delivery.ts:164 注释与实现一致），修复为真实因果。 |
| A5 | 达成（见 F-AUD-01） | 克隆内 HEAD=b7e78bd、--base ec2b21a：exit 0、errors=0、warnings=1（唯一 CR-12「声明回执但实际变更未含」——回执路径被设计上排除）；现 HEAD df834e2 重跑：exit 1、errors=2（均为 AUD 任务包/任务书——交付后的 setup 提交进入实际变更集，非 FIX1 缺陷）。dry-run：exit 0、attempts[].dryRun=true、运行前后 agent-runs.jsonl/quota.jsonl 均保持不存在、git status 不变；brief 与 preview 的 estimate/delivery 逐字段一致（15/8、cc-qwen38-flash、mimo-flash、requireCommit=true、checkReturn=true、base=HEAD）。 |
| A6 | 达成 | renderDelivery 按 delivery.requireCommit 分支、无硬编码禁提交（src/core/brief.ts:675-679；对 FIX1 包重生成 brief 渲染「Hand off: stage and commit … never push」，该语义自 9394cb9 起在库、FIX1 未再触碰 brief/dispatch）；exit 0 不直接当 ok（run.ts:496 起必须先过 validateAttemptReceipt）；逐 attempt 重置在 run.ts:431-437；README、docs/DESIGN.md、skills/project-flow-builder/SKILL.md、skills/project-flow/SKILL.md 均在 5cf7d7d 同步了 delivered/ok 与 -z 语义（+行文本核对）；发现按 ID/P2/file:line 列于 Findings。 |

## Findings
- F-AUD-01 | P2 | docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md（「验证证据」check-return 自检条） | 事实：在现 HEAD df834e2 以 --base ec2b21a 重跑 check-return 得 exit 1、errors 2（AUD 任务包/任务书为交付后 setup 提交）；交付时点 b7e78bd 为 exit 0、errors 0 | 影响：回执记录的 errors=0 是 b7e78bd 快照事实，最终 HEAD 上已过期；验收/review pack/gate 需在最终 HEAD 重新生成 | 建议：按收尾顺序在最终 HEAD 重跑 gate 与 review pack，勿沿用旧快照，也不改 FIX1 代码。
- F-AUD-02 | P2 | docs/engineering/tasks/PF-ROUTING-02A-FIX1.task.json:190 | 事实：包内仍有 legacy 嵌套 access.read_only、review.reviewer、review.level，check-return stderr 每次输出 3 条迁移告警 | 影响：告警噪音与解析语义漂移风险 | 建议：主会话下次改写任务包时收敛为 flat 字段（本审计禁改任务包，未动）。
- F-AUD-03 | P2 | docs/engineering/evidence/agent-runs.jsonl（不存在） | 事实：库内无 agent-runs.jsonl/quota.jsonl，flow runs --task=PF-ROUTING-02A-FIX1 --json 返回 total 0 | 影响：无法以库内台账证实 FIX1 经 flow run 真实派发（派单头写 external-executor）；逐 attempt 台账语义仅由单测与本审计 harness 证实 | 建议：后续真实派发让台账落 evidence 或在 .gitignore 显式声明；是否补记由 lead 决定。

## 验证证据
- 先红（可复现，独立于 builder）：克隆内 `git checkout ec2b21a -- src/core/delivery.ts` 后 `node --test tests/delivery.test.ts --test-name-pattern="non-ASCII"` → exit 1，断言原文 `Commit contains extra path outside allowed_paths: "\344\272\244\344\273\230-LFN-01.md"`；`git checkout b7e78bd -- src/core/delivery.ts` 后同命令 → exit 0，且全量 tests/delivery.test.ts exit 0（tests/delivery.test.ts:94）。
- 后绿：npm run check exit 0（642/642，含 run/delivery 全部负例）；a4 harness：正例 `{"ok":true}` + 5 负例分类全对，exit 0。
- 交付/提交语义：a3 harness 首轮 14 场景中 11 PASS、3 FAIL——复核确认 3 例为我自建夹具缺陷（git add -A 卷入越界文件、脚本重复 const 声明致 SyntaxError），非产品行为；修正夹具（a3b/a3c）后相应场景全部 PASS，输出与 failure 分类逐条记录在 /tmp/pf-audit-fix1/。负结果如实保留。
- check-return 双跑：交付 HEAD exit 0 / errors 0 / warnings 1；现 HEAD exit 1 / errors 2（F-AUD-01；JSON 存 /tmp/pf-audit-fix1/cr.json、cr2.json）。
- dry-run 哨兵：运行前后 `ls docs/engineering/evidence/agent-runs.jsonl quota.jsonl` 均「No such file」，git status 保持 clean，证明确未启动进程、未写台账。

## 变更文件
- `docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1-AUD.md`

## 未验证
- 行 5 的「被撤销/killed（spawn 无 status）」分支未端到端构造（与 builder 申报一致）；仅验证非零退出码 7/9 路径。
- Windows/Linux 与其他 Node 版本未验证（仅 macOS、Node v24.14.1）。
- 正式 gate、flow push、review pack 生成不在审计边界内，未执行。
- 真实模型/provider 与 FIX1 的真实派发链路（F-AUD-03）无法复现。
- FIX1「本次发现」的 -z 经验是否入台账/可否 promote 属主会话职权，本审计只验证其红→绿事实。

## 需要决定
无

## 经验系统交付检查
- LESSON-GEN-013（守卫须先证红）：adopted——红→绿对在克隆内用 ec2b21a 旧文件独立复现，未采信 builder 日志。
- L-001（入口一致性）：复核其主题——brief 与 dry-run preview 对同一任务包渲染/返回一致的 estimate/delivery（A5）；本包未注入候选（candidates 为空，仅 note）。
- New：无新增（F-AUD-01 属既有 close-out 规则的适用，不是新经验）。

## 本次发现
无新增

## 自决记录
- decision / reason / impact：深度验证用 git clone 到 /tmp/pf-audit-fix1/clone（detached b7e78bd）与自建夹具，未在本库 stash/改动 / 审计须只读且红绿复现需要旧版文件 / 原库工作树保持仅新增本回执。
- decision / reason / impact：check-return 在交付 HEAD 与现 HEAD 双跑 / 用于区分「FIX1 缺陷」与「编排提交漂移」 / F-AUD-01 由此成立。
- decision / reason / impact：front matter verified_against 取审计运行基线 df834e2（其链上含交付头 b7e78bd）/ 全部证据在该快照产生 / 与审计红线「setup 提交为基线」一致。
- decision / reason / impact：a3 首轮 3 例失败先归因核查再复跑 / 避免把我的夹具缺陷误报为产品缺陷，也避免隐瞒失败 / Findings 与未验证如实区分。

## 需要人工复核
- F-AUD-01：验收前在最终 HEAD 重跑 gate 与 review pack；不得把 b7e78bd 时刻的 errors=0 当作现 HEAD 事实。
- F-AUD-03：lead 确认 FIX1 的派发方式与台账缺失如何记入批次接收记录。
- F-AUD-02：任务包 legacy 嵌套字段由主会话下次收敛。
- FIX1 回执「本次发现」的 -z 经验由主会话执行 lesson add 裁决；本审计确认其证据链成立。
