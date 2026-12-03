---
title: 交付-PF-OBS-01A3-FIX
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-session(pf-obs-01a3-fix)
last_verified: 2026-12-04
verified_against: 3d33f0e
---

# 交付-PF-OBS-01A3-FIX · core.quotepath 非 ASCII 脏/未跟踪漏判修复

## 一句话结果
`probeWorktreeDocFacts` 的 git status 解析改为 `-c core.quotepath=off status --porcelain -z -uall` 的 NUL 记录解析：非 ASCII tracked-dirty/untracked/rename 目标文档现在进入 `unknown` 并给出 uncommitted 原因，不再误判 `current`；真实先红后绿，全量 706 绿。

## 变更文件

- `src/commands/project-status.ts`
- `tests/project-status.test.ts`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/F1.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/F2.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/F3.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/F4.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/F5.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/red-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/green-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/quotepath-demo.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/e2e-untracked.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/typecheck.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/npm-check.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/check-full.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/docs-check.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX/raw/check-return.txt`
- `docs/engineering/experience/GEN-PF-OBS-01A3-FIX.md`

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| F1 | 达成：`-z` + `core.quotepath=off` 解析；`交付-T9.md`（脏）与全 CJK 未跟踪 plan 均 `unknown`+uncommitted 原因；干净态仍 `current`（不过度标记）；本仓库端到端未提交回执 `unknown` | `evidence/PF-OBS-01A3-FIX/F1.md`、`raw/red-focused.txt`、`raw/green-focused.txt`、`raw/quotepath-demo.txt`、`raw/e2e-untracked.txt` |
| F2 | 达成：rename 取目标路径（`R` 记录后跳过源字段，与 check-return `parsePorcelainPaths` 同规则）；文件名含字面量 ` -> ` 不再被劈开；ASCII 脏/空状态/cap 行为不变；`slice(3)` 恒跳 `XY`+空格，状态码不进路径 | `evidence/PF-OBS-01A3-FIX/F2.md`、FIX F2 用例、`raw/green-focused.txt` |
| F3 | 达成：同一命令先红（exit 1，两条断言 `actual:'current'`）后绿（exit 0，27/27），原始输出保留 | `evidence/PF-OBS-01A3-FIX/F3.md`、`raw/red-focused.txt`、`raw/green-focused.txt` |
| F4 | 达成：`npm run typecheck` exit 0；`npm run check` exit 0、706 passed / 0 failed（基线 704+2，无删除无跳过）；`npm run docs:check` exit 0 | `evidence/PF-OBS-01A3-FIX/F4.md`、`raw/typecheck.txt`、`raw/npm-check.txt`、`raw/docs-check.txt` |
| F5 | 达成：D1=产品/测试已提交（3d33f0e），D2=证据/回执随本提交；全部在 allowed；check-return `--base f59aa1b` exit 0；未 push、未跑正式 gate、未触碰历史 A3/AUD 证据 | `evidence/PF-OBS-01A3-FIX/F5.md`、`raw/check-return.txt` |

## 先红后绿
红：仅加测试不改 src 时 `node --test tests/project-status.test.ts --test-name-pattern="FIX F1|FIX F2"` exit 1，fail 2（F1 dirty 与 F2 rename 均误报 `current`）。绿：应用 `-z` 解析后同命令 exit 0（27/27）；全量 `npm run check` exit 0（706/706）。原始输出见 `raw/red-focused.txt`、`raw/green-focused.txt`。

## 验证证据
命令与退出码逐项记录于 `docs/engineering/evidence/PF-OBS-01A3-FIX/`（F1–F5.md + raw/ 原始输出）。关键命令：`git -c core.quotepath=off status --porcelain -z -uall`（解析源，行为对照 `raw/quotepath-demo.txt`）、`node --test …`（红 1/绿 0）、`npm run check`（0）、`npm run typecheck`（0）、`npm run docs:check`（0）、`node src/cli.ts check-return --task=… --receipt=… --base=f59aa1b`（0，见 `raw/check-return.txt`）、`node src/cli.ts project-status --json`（0，本仓库端到端 `raw/e2e-untracked.txt`）。

## 未验证
- Windows/Linux 与不同 git 版本下的 `-z`/quotepath 行为未实测（本机 macOS + git 2.34 系）；`-z` 为长期稳定契约，但改名双字段顺序仅在本机 git 版本实证（目标在前）。
- 含非 UTF-8 字节的病态文件名：Node `utf8` 解码会产生替换符，仍可能丢配（该场景未构造夹具；红线要求"无法解析保守 unknown+diagnostic"仅对合法 UTF-8 非 ASCII 达成，病态字节路径未加防护）。
- 其余行式 porcelain 调用方（`src/commands/push.ts`、`doctor.ts`、`gate.ts`、`review.ts`、`handoff.ts`）仍按行解析，同类漏判可能存在于那些入口——超出本包 allowed_paths，未改、未测试。
- 浅克隆/子模块 worktree 下的 status 形态未新增夹具（沿用 A3 既有覆盖）。

## 自决记录
- 选择 `-c core.quotepath=off` + `-z` 双保险而非仅 `-z`：`-z` 本身已不转义，但显式 quotepath=off 让意图自文档化且对将来格式改动更稳。
- rename 源字段处理照抄 `check-return.ts parsePorcelainPaths` 既有规则（R/C 跳一字段），不发明第二套语义。
- 测试回执命名用 `交付-T9.md`：`RECEIPT_NAME`（core，forbidden 路径）只认 ASCII 后缀，CJK 后缀会走"非回执"投影分支，与本判据无关且干扰断言；改名/计划文档仍用全非 ASCII 名覆盖形状。
- cap 超限"跳过解析"行为原样保留（属 F5/F6 cap 诊断，non-goals 明示不改）。

## 需要决定

无

## 需要人工复核
- 行式 porcelain 解析在其他 5 个命令入口的同类风险（见未验证第 3 条）：建议主会话开后续批次统一收敛到共享 `-z` 解析函数。
- 本批未跑正式 gate（边界规定）；acceptance 前需由主会话跑 `gate` 并以最终 HEAD 重生成审阅包。

## 经验系统交付检查
- 采纳 L-001（跨入口一致性）：新解析与 `check-return.ts` 既有 `-z` 解析器同规则，本批新增 rename/箭头定向用例锁行为；未新增跨入口全量一致性测试（其他入口未改）。
- 采纳 L-002（unknown 收敛到共享纯函数）：修复只改观测层解析，三态判定仍由 `src/core/project-status.ts` 纯函数承担，dirty/untracked→unknown 分支零改动。
- 检索记录：操作者台账未查（本会话为被派单 builder，任务书已含三源检索结论）；项目库命中 L-001/L-002（如上）；通用库无额外命中（台账无 quotepath/-z 条目，见新增）。
- 新增经验：1 条（见本次发现），通用提案已写 `docs/engineering/experience/GEN-PF-OBS-01A3-FIX.md`（脱敏改写，未动 docs/kit）。

## 本次发现
- 触发信号：文档新鲜度对 `交付-*.md`/CJK 文件名判 current，而同仓库 ASCII 夹具全绿；手工 `git status --porcelain` 显示路径为 `"...\344\272\244..."`。
- 一句话结论：按行解析 porcelain + 去引号会把非 ASCII 路径变成与文件系统枚举永不相等的转义串，脏/未跟踪判定静默假阴性；程序化解析必须 `-z`（NUL 记录）+ `core.quotepath=off`，rename 取目标并消费源字段。
- 证据：`raw/quotepath-demo.txt` 两种输出对照；`raw/red-focused.txt`/`raw/green-focused.txt` 同夹具同命令红→绿；全量 706 绿无回归。
- 适用范围：任何以 porcelain 为输入判定脏/未跟踪/改名路径的代码或脚本（本仓库尚有 5 个行式调用方适用）。
- 失效条件：改用 `--porcelain=v2 -z` 或结构化 git API；或最低 git 版本契约变化。
- 复核日期：2027-03-04

## 建议
- 后续批次把 `parsePorcelainPaths` 提炼为共享工具并让 push/doctor/gate/review/handoff 统一走 `-z`。
- 若审计要求病态字节名也保守 unknown，需要新增"解析后与文档 relPath 全量比对"的 diagnostic，本批未做（超范围）。
