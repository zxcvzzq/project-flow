---
title: 交付记录 · PF-GATE-01A-AUD 独立审计：门禁环境断言
doc_type: delivery_receipt
status: AUDITED
owner: external-executor (auditor)
last_verified: 2026-12-06
verified_against: a796d9c77a66c242dc057453e20b9141b6f9d596
---

# PF-GATE-01A-AUD 独立审计回执

## Review conclusion

ACCEPTED —— C1—C7 全部由独立夹具重跑通过；基线 `cb41783` 的同一 137 项矩阵红 89 项、
exit 1，交付 `2044ebb` 全绿、exit 0；配置错误/检查失败均在任何受保护步骤之前发生且零
副作用；builder 的 `check-return`（base `cb41783`）为 errors=0。残留 F1（与本次交付无关的
managed-job 计时测试在并发负载下偶发失败）和真实 Compose/DB、Windows 未验证项已单列。

## 一句话结果

独立重建 137 项探针后，PF-GATE-01A 的环境断言、净化、失败边界与旧路径兼容均成立；
审计结论 ACCEPTED，附 1 项 P2 测试稳定性残留风险和 3 项未验证边界。

## 判据对照（Criterion coverage）

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 无 `environment` 时旧行为保持：只解析 steps、报告无 `environment` 键、步骤继承进程环境、旧测试不变 | 达成：直接解析形状 `keys=["steps"]`、落盘报告无 `environment` 文本、步骤读到宿主 `PF_AUD_MARK=kept`；`tests/gate.test.ts` 17/17，diff 无删除行；同一 C1 块在 `cb41783` 基线也通过 | `docs/engineering/evidence/PF-GATE-01A-AUD/C1.md` |
| C2 非法/未知 environment 在检查、步骤、报告写入之前 exit 2；至少覆盖未知字段、重复 check id、空 checks、非法 timeout、缺 PATH 来源 | 达成：独立夹具 6 个必测反例 + 宿主机无 PATH 运行期分支全部 exit 2、`error.code=config`、stderr 空、无栈，检查/步骤哨兵、报告、`runs.jsonl` 均不存在 | `docs/engineering/evidence/PF-GATE-01A-AUD/C2.md` |
| C3 checks 先于 steps、同一净化环境；报告逐项记录 id/phase/status/exitCode/durationMs/tails；期望/禁止文本失败 exit 1 且跳过受保护步骤 | 达成：正例 trace=`12`、phase 序列 `pre/pre/before:second/before:second`、七字段齐全；缺文本与出现禁止文本 exit 1、步骤 `skipped`；另验证 timeout（exitCode=null）与命令不可解析（exitCode=127） | `docs/engineering/evidence/PF-GATE-01A-AUD/C3.md` |
| C4 错 project/端口/卷/数据库名/同名异端口在步骤前拒绝；哨兵不存在、目标字节不变、代码无自动启动/修复分支 | 达成（夹具级）：5 个反例均 exit 1、3 个哨兵全 false、`.observed-target.json` SHA-256 前后一致、步骤全 `skipped/null/0`；批准身份控制例 exit 0；静态检索只命中注释，环境路径仅两处 spawn | `docs/engineering/evidence/PF-GATE-01A-AUD/C4.md` |
| C5 `recheckBeforeEachStep=true` 时第一步后漂移以 `before:<stepId>` 停止后续步骤；false 时只跑一次且两步都执行；错 project 切换被检出 | 达成：true 时步骤 `passed/skipped/skipped`、phase `["pre","before:second"]`、第一哨兵存在而第二/三不存在；false 时 phase 仅 `["pre"]`、两步都 `passed` | `docs/engineering/evidence/PF-GATE-01A-AUD/C5.md` |
| C6 项目 `.env` 与未列宿主变量不进检查/步骤；只有 inheritEnv 与 vars 可见；无批准 DATABASE_URL 时为空值 | 达成：批准值 `postgres://approved` 与 `INHERITED=yes` 可见，`HOST=unset`，`from-dotenv/host-bad/host-leak` 均不出现；去批准值后步骤尾部精确为 `DATABASE_URL=`；模块无文件 IO | `docs/engineering/evidence/PF-GATE-01A-AUD/C6.md` |
| C7 全量检查通过、范围合规、builder check-return base `cb41783` errors=0、回执 provenance 指向交付提交 | 达成：typecheck/docs/build/diff-check 均 0；`npm test` 隔离重跑 1066/1066 exit 0；交付 16 文件全在 allowed、forbidden 零命中；builder check-return `errors=0`（1 条预期的 CR-12 receipt 自声明 warning）；builder 回执 `verified_against=2044ebb`，交付后 `src/tests` 无差异。F1 记录了首轮并发负载下的偶发失败 | `docs/engineering/evidence/PF-GATE-01A-AUD/C7.md` |

## 变更文件（Changed files）

- `docs/engineering/tasks/交付-PF-GATE-01A-AUD.md`
- `docs/engineering/evidence/PF-GATE-01A-AUD/harness.mjs`
- `docs/engineering/evidence/PF-GATE-01A-AUD/C1.md`
- `docs/engineering/evidence/PF-GATE-01A-AUD/C2.md`
- `docs/engineering/evidence/PF-GATE-01A-AUD/C3.md`
- `docs/engineering/evidence/PF-GATE-01A-AUD/C4.md`
- `docs/engineering/evidence/PF-GATE-01A-AUD/C5.md`
- `docs/engineering/evidence/PF-GATE-01A-AUD/C6.md`
- `docs/engineering/evidence/PF-GATE-01A-AUD/C7.md`
- `docs/engineering/experience/GEN-PF-GATE-01A-AUD.md`

以上 10 个路径全部在本次审计的 allowed_paths 范围内（证据目录、审计回执、经验文件）；
未改产品、测试、冻结 schema、builder 任务包/回执/证据或任何 runner ledger。审计未执行
gate、commit 或 push。

## 验证证据（Verification evidence）

### 1. 先红后绿（审计级，同一 harness）

先红：`git archive cb41783 | tar -x -C /tmp/pf-audit-base`，用同一 `harness.mjs` 跑基线。

```text
$ node docs/engineering/evidence/PF-GATE-01A-AUD/harness.mjs \
    --cli=/tmp/pf-audit-base/src/cli.ts --label=base-cb41783
FAIL C2.unknownField.exit: got 0, want 2
FAIL C3.pass.env.id: got undefined, want "aud-approved"
FAIL C4.wrongProject.exit: got 0, want 1
FAIL C5.true.phases: got undefined, want ["pre","before:second"]
FAIL C6.approved.stepTail: got "DATABASE_URL=postgres://host-bad|HOST=host-leak|INHERITED=yes",
                           want "DATABASE_URL=postgres://approved|HOST=unset|INHERITED=yes"
{"label":"base-cb41783", ..., "checks":137, "failed":89}
-> exit 1
```

后绿：同一脚本对当前交付。

```text
$ node docs/engineering/evidence/PF-GATE-01A-AUD/harness.mjs --cli=src/cli.ts --label=current
...
{"label":"current", "cli":".../src/cli.ts", "checks":137, "failed":0}
-> exit 0
```

89 个红项分布：C2 21、C3 26、C4 30、C5 9、C6 3；C1 旧路径在两侧都通过。每条红项的具体
断言与基线输出见 `C2.md`—`C6.md`。

### 2. 命令与退出码

```text
$ npm run typecheck                         -> exit 0（tsc --noEmit 干净）
$ node --test tests/gate-environment.test.ts -> exit 0（tests 10 / pass 10 / fail 0）
$ node --test tests/gate.test.ts             -> exit 0（tests 17 / pass 17 / fail 0）
$ npm test（首轮，并发审计负载）              -> exit 1（1065/1066，M4 偶发；见 F1）
$ node --test --test-name-pattern="M4 restart recovery" tests/managed-job-cli.test.ts
  （×3 隔离）                                 -> 三次均 exit 0（1/1）
$ npm test（隔离重跑）                        -> exit 0（tests 1066 / pass 1066 / fail 0）
$ npm run docs:check                        -> exit 0（文档校验通过，启动包 v4.6）
$ npm run build                             -> exit 0（build-info 18f7a6cc60d7）
$ git diff --check                          -> exit 0
```

`git status --porcelain` 在写回执前只有 `?? docs/engineering/evidence/PF-GATE-01A-AUD/`；
`npm run build` 只写 gitignore 的 `dist/`。

### 3. 交付范围

`git diff --name-only cb41783..2044ebb` 恰为 16 个路径（实现/测试/夹具/DESIGN/证据/
经验/builder 回执），全部在 builder `allowed_paths` 内；对 builder 每条
`forbidden_paths` 做模式匹配为 0 命中。交付提交后 `git diff --stat 2044ebb..HEAD -- src
tests` 为空，审计探针跑的是交付同源代码。

### 4. Builder check-return

```text
$ （临时 clone，checkout 2044ebb）
$ node src/cli.ts check-return \
    --task=docs/engineering/tasks/PF-GATE-01A.task.json \
    --receipt=docs/engineering/tasks/交付-PF-GATE-01A.md \
    --base=cb4178381369cc891157100ff966855e19351eb0 --json
-> exit 0
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":1},
 "findings":[{"rule":"CR-12","severity":"warning",
   "message":"declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-GATE-01A.md`", ...}]}
```

同一命令在 `a796d9c`（rebind 提交）也为 `errors:0, warnings:1`；warning 是 receipt 路径被
实际 diff 排除后的预期自声明，非失败。

### 5. 回执 provenance

工作树/HEAD 与 rebind 提交 `a796d9c` 的 receipt 均为
`verified_against: 2044ebb2dbe32ea795687593fa8401b21822dd5a`；`2044ebb` 的 receipt 里仍是
rebind 前的 `cb41783`（提交无法写自身 SHA），`a796d9c` 是只改这一行的 docs 提交。`src/tests`
在 `2044ebb..HEAD` 无差异。

### 6. 审计回执自身的 check-return

```text
$ node src/cli.ts check-return \
    --task=docs/engineering/tasks/PF-GATE-01A-AUD.task.json \
    --receipt=docs/engineering/tasks/交付-PF-GATE-01A-AUD.md --base=18f7a6c --json
-> exit 0
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":1},
 "findings":[{"rule":"CR-12","severity":"warning",
   "message":"declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-GATE-01A-AUD.md`", ...}]}
```

唯一 warning 是回执路径被实际 diff 排除后的 CR-12 自声明（同样的预期行为已在 builder
回执上出现）；errors=0。审计基线取 setup 提交 `18f7a6c`（它包含本审计任务包）；若取
`a796d9c`，setup 的任务包/任务书会被算作审计改动而误报 CR-12。

## 缺陷与风险

- **F1（P2）** `tests/managed-job-cli.test.ts:896` — 首次全量 `npm test` 在审计并发负载下
  偶发 1 项失败：M4 restart recovery 的 `mid.decided` 实际 `['succeeded:a1']`、期望 `[]`
  （1065/1066）。事实：该文件不在 PF-GATE-01A 交付范围（交付只改 gate 命令/核心/环境与
  gate 测试）；隔离重跑该用例 3/3 通过，隔离全量重跑 1066/1066 通过。影响：全量检查在
  CPU 争用下不是完全稳定，可能造成假红。建议：另立任务把 managed-job 的计时测试串行化或
  放宽等待，不归因于本交付。原始日志在本次会话的 `/tmp/pf-gate-aud-npm-test.log`（首轮）与
  `/tmp/pf-gate-aud-npm-test-rerun.log`（重跑），关键输出已摘录在 `C7.md`。

## 未验证（Unverified）

- **真实 Docker Compose/PostgreSQL 目标**：C4 的 project/端口/卷/DB 身份来自只读夹具
  `tests/fixtures/gate-environment/identity-check.mjs`，未连接真实 Compose/DB；真实目标的
  只读断言应由 `ops` 在 PF-GATE-01B 完成。
- **跨平台**：只在 macOS arm64 验证；Windows 的 `PATHEXT`/`COMSPEC` 继承与 Linux/Windows
  shell 差异未实测。宿主无 PATH 的运行期分支已用无 PATH 子进程覆盖。
- **真实秘密/凭据/受保护归档**：未验证隐藏、脱敏与正式运行凭据；属于 PF-GATE-01B。
- **正式门禁运行**：按任务边界未运行 `flow gate`，因此没有本仓库的 gate-latest 运行报告；
  本回执中的 gate 命令是 C7 指定的质量检查，不是 release gate。
- **全量套件稳定性**：一次隔离重跑 1066/1066 通过，但 F1 表明并发负载下仍可能偶发；未做
  多次隔离全量重跑来估计 flake 率。
- **`--dry-run` 人类可读输出**：builder 测试覆盖并通过；本次独立 harness 未单独断言人类
  可读预览文本（只覆盖执行路径与报告）。

## 经验系统交付检查（Experience delivery check）

- **采用**：任务包 `experience.note`“环境断言需要错目标 + 零副作用探针，而不只是 schema
  校验”。落点：C2 的哨兵/报告/run-log 缺失断言、C4 的 5 个身份反例 + SHA-256 + 静态
  no-start 检索、C5 的第一步哨兵/后续哨兵分离。
- **未采用**：`GEN-PF-GATE-01A`（子串前缀假绿）——本审计直接使用现有带引号身份夹具并独立
  复现 wrong-volume 反例（`volume="kie_pgdata"` 不被 `kie_pgdata_other` 前缀命中），无需
  新增实现；拒绝理由是该经验已体现在夹具设计，不是审计要改的实现项。
- **新增**：1 条 `docs/engineering/experience/GEN-PF-GATE-01A-AUD.md`（审计夹具 shell 引号
  嵌套导致假红），六字段见 `## 本次发现`；仅为提案，未改 `docs/kit`，未自动提升。
- **检索记录**：任务包已有 note、未注入 candidates；审计未另行运行 `lesson suggest`
  （本任务只读边界内未做经验库检索，避免把未执行的检索写成已执行）。

## 自决记录（Self-decisions）

- 决定 / 理由 / 影响：用独立 `harness.mjs` 重跑，而不是只信 builder 测试；理由：审计需
  独立证据；影响：C1—C6 的每条结论都来自真实 CLI 的临时项目夹具，builder 测试仅作交叉
  核对。
- 决定 / 理由 / 影响：用 `git archive cb41783` 的基线做红测；理由：同一脚本、同一断言，
  红绿可对照；影响：89 项红证明新行为不是旧实现本来就有的，且 C1 在两侧都绿。
- 决定 / 理由 / 影响：首轮全量测试在并发负载下出现 M4 偶发失败后，隔离重跑 M4 三次并
  隔离重跑全量；理由：区分交付缺陷与环境/负载造成的假红；影响：C7 以隔离全量 1066/1066
  为通过证据，同时把首轮失败作为 F1 保留，不隐藏反例。
- 决定 / 理由 / 影响：`## 变更文件` 列出回执 + 8 个证据文件 + harness + 经验文件，而不只
  列回执；理由：C1—C7 的 evidence 路径是任务包明确要求的文件，且 check-return CR-12 要求
  实际改动 ⊆ 声明；只列回执会让证据文件成为未声明改动；影响：审计产物可被 check-return
  追踪，回执路径本身仍按设计被实际 diff 排除（CR-12 warning）。
- 决定 / 理由 / 影响：不 commit/push/gate；理由：auditor 只读边界；影响：改动留在工作树，
  由主会话/创建者决定提交。

## 需要人工复核（Human review required）

- **F1 是否影响本批接受**：首轮并发负载下 1065/1066、隔离重跑 1066/1066；建议 lead 接受
  本交付并按独立任务处理 managed-job 计时测试稳定性，而不是把它算作 PF-GATE-01A 缺陷。
- **真实目标断言**：PF-GATE-01B 需在获批的隔离 Compose/PostgreSQL 目标上用只读探针核对
  project、实际端口、卷和 DB 身份；本回执只有夹具级证据。
- **schema 措辞歧义**：冻结计划 §2 写“在每个步骤（含第一步）之前重跑全部检查”，§3 的
  执行顺序是 `pre` 在第一步前、`before:<stepId>` 只在后续步骤前；实现与 C5 均按 §3。
  若 owner 原意是额外的 `before:first` 批次，需要 schema/实现对齐；否则建议把 §2 的
  “（含第一步）”改为“第一步前为 pre”以消除歧义。
- **是否在本仓库 `gate.json` 启用 `environment`**：本包未改 `gate.json`（不在范围）；上线
  与否由项目负责人决定。
- **Windows/Linux shell 矩阵**：建议在目标平台补一次 `PATHEXT`/`COMSPEC` 与命令解析实测。

## 本次发现

- 触发信号: 审计/烟测 harness 用 `node -e "<JS>"` 生成 shell 命令，JS 内的文件名又用 `JSON.stringify` 序列化成带双引号的字符串。
- 一句话结论: 外层双引号与内层 JSON 双引号相互抵消，shell 把文件名当裸标识符，步骤以 `ReferenceError` 失败并造成“实现失败”的假红；审计夹具应使用单引号文件名或 argv 数组。
- 证据: 首轮独立 harness 的 C4 控制例与 C5 `recheck=false` 例在步骤 stderr 报 `ReferenceError: step is not defined`，环境检查本身通过；改用单引号后同一 137 项矩阵由 5 项失败变为 0 项失败（红绿见本回执与 C7）。
- 适用范围: 任何把 JS/JSON 序列化值嵌入 shell 字符串的审计、烟测、迁移或 CI 夹具，尤其是 `spawnSync(cmd, {shell:true})` 与 `node -e "..."` 组合。
- 失效条件: 命令以 argv 数组直接传递（`shell:false`），或文件名/参数不含需要 shell 引号的字符，或使用统一转义层。
- 复核日期: 2027-03-06

## 需要决定（Decisions required）

无新增
