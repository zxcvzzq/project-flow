---
title: 交付 · PF-EFF-03-AUD 唯一作用域与预检路径 matcher 独立审计
doc_type: delivery_receipt
status: AUDITED
owner: external-executor（PF-EFF-03-AUD 审计子会话）
last_verified: 2026-12-04
verified_against: d1434c1501bd86aa0f3c53c8a8c87b0d6f3572b8
risk: L2
---

# 交付 · PF-EFF-03-AUD PF-EFF-03 independent audit: one scope and preflight path matcher

## 一句话结果

ACCEPTED——独立取证确认 `src/core/glob.ts` 是 production 唯一路径声明 matcher（rules/delivery 全经由它，旧私有 matcher 与自由 glob 引擎零残留）；自写探针 18 项全过、17 行声明×路径表在 CR-04/CR-12/delivery 三入口 0 分叉；中间通配在匹配与任何 git 命令之前被拒并逐字点名（假 git 拦截实测 0 次调用）；R5A/R3 回归在基线 69cd6bb 独立复现先红（6 fail，含旧误导性报错原文）后绿（48/48）；typecheck 0、全量 951/951、builder 回执在其交付 HEAD 复跑 errors=0、forbidden 路径零改动。

## Review conclusion

ACCEPTED —— C1/C2/C3/C4/V1 全部有可复现证据且达成；实现与回执陈述一致，未发现 P0/P1/P2 缺陷；未验证项（PF-EFF-06 接线、历史批次回放、正式 gate、跨平台）均属后续批次或主会话职责，不影响本批结论。

## 逐条判据结论（Criterion coverage）

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过：唯一 matcher；rules.ts:177/215/227/494/511/525 与 delivery.ts:142/181/184 全经由 glob.ts 导出；`pathMatches`/`globToRegExp`/`matchGlob` grep 无匹配、无第三方 glob 库、glob.ts 外无通配处理 | `docs/engineering/evidence/PF-EFF-03-AUD/C1.md` |
| C2 | 通过：`tool*.ts`、`sql/*_validation_trials.sql` 等在 matcher 抛错点名、CR-04 报 error 点名（allowed/forbidden 两侧）、delivery 先于任何 git 短路点名；假 git 拦截 0 调用 + 非 git 目录对照实证顺序；exact/`/**`/`/*`/后缀 `*` 语义与文档一致（含不跨 `/`、目录自身、兄弟目录不覆盖） | `docs/engineering/evidence/PF-EFF-03-AUD/C2.md` |
| C3 | 通过：审计自写 17 行表 × 3 入口（CR-04/CR-12/delivery 真实临时 git 提交）0 分叉，含 R5A/R3 与后缀跨目录旧分叉行；基线 clone 复跑同一测试字节先红 6 fail（旧 delivery 报 "Commit contains extra path outside allowed_paths: toolfoo.ts"、`src/config*` 跨 `/` 判 covered），HEAD 后绿 48/48 | `docs/engineering/evidence/PF-EFF-03-AUD/C3.md` |
| C4 | 通过：typecheck 退出码 0；`npm run check` 退出码 0，951/951（≥951）；builder 回执 check-return 在其交付 HEAD ba6785b（临时 clone）errors=0；69cd6bb→ba6785b 实际改动全部在 builder allowed_paths 内，forbidden diff 为空；d1434c1 仅含审计设置文件 | `docs/engineering/evidence/PF-EFF-03-AUD/C4.md` |
| V1 | 通过：全部输入为审计自选新鲜样例（未复用 builder 探针输出）；新鲜精确路径 `src/core/findings.ts` 与 accepted glob `docs/engineering/evidence/PF-EFF-03-AUD/**` 命令级 errors=0；两条中间通配命令级 errors=1 且报错逐字点名；matcher/命令/delivery 三层退出码与消息原文留档 | `docs/engineering/evidence/PF-EFF-03-AUD/V1.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-EFF-03-AUD.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/C1.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/C2.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/C3.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/C4.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/V1.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/probe-matcher.mjs`
- `docs/engineering/evidence/PF-EFF-03-AUD/probe-cross-entry.mjs`
- `docs/engineering/evidence/PF-EFF-03-AUD/fixtures/exact-green/task.json`
- `docs/engineering/evidence/PF-EFF-03-AUD/fixtures/exact-green/receipt.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/fixtures/glob-green/task.json`
- `docs/engineering/evidence/PF-EFF-03-AUD/fixtures/glob-green/receipt.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/fixtures/r5a-red/task.json`
- `docs/engineering/evidence/PF-EFF-03-AUD/fixtures/r5a-red/receipt.md`
- `docs/engineering/evidence/PF-EFF-03-AUD/fixtures/r3-red/task.json`
- `docs/engineering/evidence/PF-EFF-03-AUD/fixtures/r3-red/receipt.md`
- `docs/engineering/experience/GEN-PF-EFF-03-AUD.md`

全部在 allowed_paths 内；未改任何 src/tests/任务包/models/台账/forbidden 路径。临时 clone、临时 git 仓库、假 git 与原始日志均在 /tmp/pf-eff-03-aud-20261204/（仓库外）。

## 验证证据

先红（基线 69cd6bb 临时 clone，复制当前 HEAD 的三个测试文件，未改任何仓库测试）：

```console
$ node --test tests/glob.test.ts tests/delivery.test.ts tests/check-return-core.test.ts   # 于 /tmp/pf-eff-03-aud-20261204/baseline-red
RED_EXIT=1
ℹ tests 11 / pass 5 / fail 6
SyntaxError: ... '../src/core/glob.ts' does not provide an export named 'UnsupportedPathDeclarationError'
✖ R5A regression: ... Input: 'Commit contains extra path outside allowed_paths: toolfoo.ts'
✖ R3 regression: ... Input: 'Commit contains extra path outside allowed_paths: sql/foo_validation_trials.sql'
✖ C3 cross-entry consistency: delivery side src/config* vs src/config/deep.ts  actual 'covered' expected 'outside'
```

命令级红（中间通配 fixture，审计自写）：

```console
$ node src/cli.ts check-return --task=docs/engineering/evidence/PF-EFF-03-AUD/fixtures/r5a-red/task.json --receipt=docs/engineering/evidence/PF-EFF-03-AUD/fixtures/r5a-red/receipt.md
[error] CR-04 unsupported path declaration in allowed_paths: `tool*.ts`
errors=1 warnings=0
exit 1
$ node src/cli.ts check-return --task=.../fixtures/r3-red/task.json --receipt=.../fixtures/r3-red/receipt.md
[error] CR-04 unsupported path declaration in allowed_paths: `sql/*_validation_trials.sql`
errors=1 warnings=0
exit 1
```

后绿（同一批检查在当前树/修正声明后）：

```console
$ node --test tests/glob.test.ts tests/delivery.test.ts tests/check-return-core.test.ts   # 当前树，同一测试字节
GREEN_EXIT=0
ℹ tests 48 / pass 48 / fail 0
$ node src/cli.ts check-return --task=.../fixtures/exact-green/task.json --receipt=.../fixtures/exact-green/receipt.md
check-return: passed (no formal issues).
errors=0 warnings=0
exit 0
$ node src/cli.ts check-return --task=.../fixtures/glob-green/task.json --receipt=.../fixtures/glob-green/receipt.md
errors=0 warnings=0
exit 0
```

其余关键命令与退出码（原始输出见各证据文件）：

- `node docs/engineering/evidence/PF-EFF-03-AUD/probe-matcher.mjs` → 退出码 0，18 checks PASS（四类形态正例/边界、8 种未支持形态抛错点名、matchesAny 短路细节、findUnsupportedPathDeclarations 逐字有序）。
- `node docs/engineering/evidence/PF-EFF-03-AUD/probe-cross-entry.mjs` → 退出码 0，17 行 × 3 入口 0 分叉；非 git 目录 delivery 预检报 "Commit scope check not run: unsupported path declaration allowed_paths: `tool*.ts`"；假 git（记录调用并 exit 99）拦截下拒绝路径 0 次 git 调用，supported 声明对照组到达 git；forbidden 侧中间通配同样预检拒绝；CR-04 在 `['src/**','tool*.ts']` 且声明路径被 src/** 覆盖时仍 rejected（预检守住短路）。
- `PATH=<假git目录>:$PATH node src/cli.ts check-return --task=.../r5a-red/task.json ...` → exit 1，git-calls.log 不存在（rules 入口无 --base 时 0 次 git 调用）。
- `npm run typecheck` → 退出码 0；`npm run check` → 退出码 0，tests 951 / pass 951 / fail 0（干净树首跑；审计产物落盘后复跑仍 951/951，见 C4 §5）。
- builder 回执复跑：当前 HEAD 下 `--base=69cd6bb` 报 2 条 CR-12 error，点名均为审计设置提交 d1434c1 的文件（编排伪差，非 builder 缺陷）；在 ba6785b 临时 clone 复跑 → `check-return: passed (no formal issues).` errors=0 warnings=0，退出码 0。
- `git diff --name-only 69cd6bb ba6785b -- <全部 forbidden 路径>` → 空；`git diff --name-only ba6785b d1434c1` → 仅 PF-EFF-03-AUD.task.json 与任务书。
- `node src/cli.ts runs --task=PF-EFF-03 --json` → total:0（本 worktree 台账无该任务记录，施工台账在原施工树）。
- 本回执自检：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-03-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-03-AUD.md --base=d1434c1` → errors=0（1 条结构性 CR-12 warning：回执自身路径被 actual 排除，沿用既有审计回执惯例），输出原文见下。

```console
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-03-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-03-AUD.md --base=d1434c1
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-03-AUD.md` (docs/engineering/tasks/交付-PF-EFF-03-AUD.md:33) (fix: Remove that path from ## 变更文件, or confirm whether --base points at the intended starting point)
errors=0 warnings=1
CR-03 (evidence grading) and CR-10 (separate advice from conclusion) are not in v0.1; a human samples for them.
EXIT=0
```

（该 warning 为结构性预期：check-return 计算 actual 时排除回执自身，见 src/commands/check-return.ts:344；与既有审计回执同款。）

## 发现分级与建议（P0/P1/P2）

P0/P1/P2：无。

观察项（非缺陷，已实测验证，供 lead 知悉）：

1. `matchesAny` 的 `.some` 短路：覆盖性声明在前时，其后的未支持声明不会在 matchesAny 内抛错；两个 production 入口均先经 `findUnsupportedPathDeclarations` 预检，实测仍拒绝（C2 §1/§4）。当前无绕过路径。
2. `check-return --base` 时命令层先跑只读 `git diff`/`git status`（src/commands/check-return.ts:315 起）收集实际改动，再执行 CR-04 预检；无 --base 时 0 次 git 调用（假 git 实证）。门禁副作用入口（delivery）严格预检先行。若把 C2 字面读成"check-return --base 也须 0 次 git 调用"，需命令层调整（属后续批次）；本审计按"拒绝先于任何有副作用的 git 执行"判定达成。
3. 文件名本身含 `?`/`*` 的真实文件无法作为声明（分类器拒绝）；builder 已在其回执上升为语义收紧确认项，本仓库现存两个 PF-EFF-03 任务包经核对无此形态。

## 未验证

- PF-EFF-06：`flow run`/`dispatch` 启动执行器前调用 `findUnsupportedPathDeclarations` 的端到端接线（本包 non-goal，命令文件 forbidden）；core 侧 API 与两入口内部预检已实测。
- R5A/R3 原始历史批次数据回放：原任务树不在本 worktree，回归用任务书同形态声明样例独立复现。
- builder 执行模型/会话台账核验：本树 `flow runs --task=PF-EFF-03` total:0，需 lead 在原施工树比对 attempt 模型与本审计位不同。
- 外部执行器全链路、正式 gate、review pack、push guardrail：主会话职责，本审计未运行、不代跑。
- 语义收紧（`?`/中间 `**`/跨目录后缀从隐式可用变拒绝）对其它仓库历史包的影响：未查。
- 跨平台/CI：仅 darwin / node v24.14.1 实测。

## 自决记录

- 决定：空 node_modules 用 `npm ci` 补齐而非 `npm install`。理由：ci 严格按 lockfile 安装、不写 package-lock.json。影响：tracked 文件零改动（git status 实证）。
- 决定：builder 回执 check-return 在其交付 HEAD ba6785b 的临时 clone 复跑。理由：当前 HEAD 含审计编排提交，`--base=69cd6bb` 会把设置文件计入 actual 产生 2 条伪 CR-12 error。影响：避免把编排伪差误判为 builder 缺陷；两种口径均如实留档（C4 §3）。
- 决定：先在干净树完成 builder 复跑与全量套件，再落审计产物。理由：未跟踪证据文件会计入 actual changes。影响：避免审计产物污染被审回执的复跑。
- 决定：变更文件声明回执 + 全部 16 个审计产物（非"仅回执"）。理由：派单硬检查 9 与判据证据文件要求/CR-12 冲突，沿用既有审计先例（交付-PF-ROUTING-02C-IMPL-AUD.md）全量声明，全部在 allowed_paths 内。影响：check-return errors=0，仅 1 条回执自身的结构性 warning。
- 决定：不 commit、不 push、不 gate；产物留工作树由 lead 封包。理由：auditor 只读边界（playbook §2）；requireCommit 由主会话 close-out 执行。影响：本回执自检以未跟踪文件计入 actual 的口径通过。
- 决定：探针/fixture 放 allowed 证据目录（可复现），临时 git 仓库/clone/假 git 放 /tmp。理由：不触 forbidden 路径且证据可复查。影响：仓库内新增文件全部可声明、可审计。

## 需要人工复核

- lead 裁定观察项 2 的口径：C2"before any git command"是否要求 check-return --base 也 0 次只读 git 调用；本审计按无副作用口径判 ACCEPTED，若按字面口径需另派命令层任务。
- lead 在原施工树核验 builder attempt 模型/会话与本审计位（qwen4-max 审计位）不同（本树台账 total:0）。
- GEN-PF-EFF-03-AUD.md（跨批次复跑基线选择）是否 lesson add/promote 由 lead 裁定；builder 的 GEN-PF-EFF-03.md 同理由 lead 裁定。
- 语义收紧确认（builder 已上升）：其它批次若用过 `src/*.ts`/`?`/跨目录后缀声明，需评估历史回执复核口径。
- 本回执 check-return 自检的 1 条结构性 CR-12 warning（回执自身路径）为预期，勿当缺陷。
- 审计产物未提交；lead close-out 时连同本回执一起封包提交（requireCommit=true），正式 gate/review pack/验收由 lead 执行。

## 经验系统交付检查

- 采纳：无（本任务包未注入 candidates；experience.note 记录主会话检索结论"Scope-matcher audit; no new lesson until accepted"）。
- 未采纳：无。
- 新增：1 条通用候选 `docs/engineering/experience/GEN-PF-EFF-03-AUD.md`（多批次分支上复跑回执检查须固定被审批次交付 HEAD；含"未跟踪审计产物会污染复跑"反例），已脱敏、仅提案，未改 docs/kit、未动台账；六字段见下节。
- 检索记录：沿用任务包 experience.note（operator/project/通用库三源结论由主会话派单时记录）；本审计未另行检索注入。

## 本次发现

- 触发信号：同一回执同一基线，交付当时检查通过，后续编排提交落库后在当前 HEAD 复跑却报"实际改动未声明"，被点名路径全属后续批次设置文件
- 一句话结论：回执检查的 actual = 基线…HEAD 差集 ∪ 工作树状态（含未跟踪文件）；复跑历史批次须固定其交付 HEAD（clone+checkout），且先复跑被审回执再落审计产物，避免双向污染
- 证据：当前 HEAD（d1434c1）复跑 builder 回执 exit 1、2 条 CR-12 error 均点名审计设置文件；ba6785b 临时 clone 复跑 exit 0、errors=0（docs/engineering/evidence/PF-EFF-03-AUD/C4.md §3）
- 适用范围：任何"声明清单 vs 版本控制实际改动"的门禁/审计复跑，多批次串行落在同一分支
- 失效条件：检查器只比较基线到指定交付提交的区间；或后续编排提交本属该批基线；或每批次独立分支/仓库
- 复核日期：2027-06-04

## 需要决定

无
