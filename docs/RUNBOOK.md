---
title: RUNBOOK · project-flow
doc_type: guide
maintenance_mode: manual
status: active
owner: 维护者
audience: 操作者 + agent
source_of_truth: 本文件（操作步骤）；实现以 src/ 与测试为准
last_verified: 2026-11-01
verified_against: not-version-bound
---

# RUNBOOK · project-flow

> 适用：本仓库的本地 CLI（Node ≥ 24）。不是生产服务，没有常驻进程、账号、数据库。
> 命令默认在仓库根执行；`flow` = `node src/cli.ts`。

## 0. 先看状态

```bash
node src/cli.ts doctor --json          # 配置/启动包/目录/gate 新鲜度（D7）
node src/cli.ts auto status --json     # 当前任务走到哪一步
node src/cli.ts log --limit=5          # 最近 5 次运行（gate 等）
node src/cli.ts gate --dry-run         # 只预览门禁步骤：不执行、不写报告/台账
node src/cli.ts doc check --dir=. --json  # 文档元数据/链接（gate 第二步；0/1/2）
node src/cli.ts guard status --json    # 默认推送护栏（pre-push）是否安装/过期
```

- `doctor` 退出 0 = 无 fail；1 = 有 fail；2 = 用法/读取错误。
- `auto status` 的 `next` 是下一步；`gate` 需要人工确认。
- 有未验证项时报告标“暂定”，不要把暂定当结论。

## 1. 安装 / 构建 / 版本

```bash
npm ci                 # 按 lockfile 安装（CI 同款）
npm run build          # tsc → dist/，并写 dist/build-info.json
npm run check          # typecheck + 全部测试
node src/cli.ts version --json   # 版本 + build（commit/dirty/builtAt/node）
```

- 版本只有一个来源：`src/version.ts`；`package.json` 必须一致，`npm run docs:check` 会拦。
- `dist/` 不入库；发布/安装态靠 `prepack` 构建 + `build-info` 追溯。
- 升级：改版本 → `npm run check` → `npm run build` → 需要时打 tag；回滚：切回上一个 tag → `npm ci` → `npm run build`，用 `version --json` 的 `build.commit` 核对。

## 2. gate 失败 / 超时 / 过期

```bash
node src/cli.ts gate --dry-run          # 先预览将执行的步骤/命令/超时（只读，不执行）
node src/cli.ts gate --dry-run --json   # 机器读：dryRun=true + configPath/reportPath/steps
node src/cli.ts gate --json             # 人工确认后再执行（会写报告 + runs.jsonl）
node -e 'const r=require("./docs/engineering/evidence/gate-latest.json"); for (const s of r.steps) console.log(s.id, s.status, s.exitCode, s.stderrTail)'
```

- `--dry-run` 只预览：不执行命令、不写 `gate-latest.json`、不追加 `runs.jsonl`；非法配置同样退出 2，不因预览放宽。退出 0 只表示“预览成功”，不是门禁通过。
- 当前 `gate.json` 两步：`check`（`npm run check`，180s）与 `doc-check`（`node src/cli.ts doc check --json`，30s）；第二步失败同样失败即停。
- 失败即停，后续步骤记 `skipped`；先看 `stderrTail` 的具体错误，不要先归因“偶发”。
- 单步超时由 `gate.json` 的 `timeoutMs` 控制（默认 120000ms）；超时会终止子进程并记 failed。
- 报告是“最新快照”，历史在 `runs.jsonl`；`doctor` D7 会在报告与当前 HEAD/工作区不一致时 warn。
- 报告过期：重跑 gate；不要手改 `gate-latest.json`。
- gate 命令来自 `gate.json`，视为受信配置；改配置要在评审里说明。

## 3. 锁卡住

锁文件：`<台账>.lock`、`docs/engineering/evidence/index.json.lock`、`runs.jsonl.lock`。

- 默认等待 2s；被活进程占用时 exit 2，提示里有锁路径。
- 先确认没有其他 `flow` 进程：`ps aux | grep 'src/cli.ts'`。
- 确认后可加 `--break-lock` 删除陈旧锁：

```bash
node src/cli.ts evidence add ... --break-lock
node src/cli.ts lesson add ... --break-lock
```

- 锁超过 10 分钟或被同机已退出进程持有，视为陈旧；不确认时不要手删活锁。
- 不想等待可加 `--no-wait`（立即失败）。

## 4. 证据索引损坏 / 不一致

```bash
node src/cli.ts evidence verify
node src/cli.ts evidence verify --fix
```

- `verify` 检查：索引条目 ↔ 文件存在、大小、sha256；孤儿文件；不删文件。
- `--fix` 只做两件事：丢弃“索引有、文件没了”的条目；把 `<topic>-<date>.<ext>` 的孤儿补登（source 记 `(recovered)`）。
- **哈希/大小不一致不会自动洗白**：保留条目并继续 exit 1，先查是文件被改还是索引被改；必要时从 `.backups/` 恢复。
- 索引写入是临时文件 + rename；`--force` 覆盖旧文件前先备份，索引失败会恢复旧文件。

## 5. 备份 / 恢复

```bash
npm run backup          # .backups/：git bundle + 工作区 tar + manifest
npm run restore:drill   # 临时目录恢复 + doctor + audit check
```

- 备份包含：所有 refs 的 bundle、已修改/未跟踪文件、`runs.jsonl`；不修改工作区。
- **操作者经验库不在仓库内**：`~/.project-flow/experience/ledger.md`（或 `$FLOW_HOME/experience/ledger.md`）不随 `npm run backup` 打包，也不随项目 git 走。需要保留跨项目经验时，另行复制该目录到安全位置并在恢复后人工核对；不要把它放进项目仓库。
- 恢复演练会验证 HEAD 与 manifest 一致，并跑 `doctor --fix`（补 git 不跟踪的空目录）、`doctor`、`audit check`。
- 演练日志在 `docs/engineering/evidence/restore-drill-*.log`。
- 口径：**备份恢复不回来 = 没有备份**；至少每月/每次发布前演练一次，记录耗时（RTO）。
- 失败时临时目录会保留，日志里有路径；不要直接覆盖当前工作区。

## 6. 运行台账

```bash
node src/cli.ts log --stats --json
node src/cli.ts log --since=2026-10-26 --actor=alice
node src/cli.ts log prune --keep=500
```

- `runs.jsonl` 是 append-only；默认保留最近 500 条（prune 手动）。
- 记录字段：runId、时间、命令、actor、CI、HEAD、工作区哈希、配置哈希、步骤/退出码/耗时。
- 本地单用户无法防篡改；靠 append-only 约定 + 文件在 git 历史里 + 只读查询。不要在台账里写密钥/客户数据。

## 6.5 经验回路

```bash
# 默认合并操作者库 + 项目台账；--include-kit 再加启动包 06-通用经验
node src/cli.ts lesson suggest --role=builder --path=src/commands/gate.ts --json
node src/cli.ts lesson suggest --role=builder --path=src/commands/gate.ts --include-kit --json
# MCP 等价入口：flow_lesson_suggest {include_kit:true, ...}（JSON 第一个 content 块带 includeKit/kit/source）
node src/cli.ts lesson add --from=docs/engineering/tasks/交付-<任务ID>.md
# 默认写操作者库 $FLOW_HOME/experience/ledger.md（OP-xxx）；首次收录才建目录与表头。
# 操作者收录前扫描绝对路径/Windows 路径/IPv4/邮箱/非本地 URL/长 hex；命中退出 1，
# 确认内容可公开才加 --allow-unsafe（打印「未脱敏，待复核」）。
# 只收以 `-` 开头的六字段行（触发信号/一句话结论/证据/适用范围/失效条件/复核日期）；
# 编号列表、缺字段、空值会失败；没有新增写“无新增”。
node src/cli.ts lesson add --to=project --from=docs/engineering/tasks/交付-<任务ID>.md
# 项目经验写项目台账（L-xxx），保持旧行为、不做脱敏扫描
node src/cli.ts lesson list --source=all --json
node src/cli.ts lesson promote --id=OP-001 --out=提案.md
# OP-xxx 读操作者库并标「操作者经验库/跨项目证据」；L-xxx 仍读项目台账
# FLOW_HOME 必须是绝对路径；为空/相对路径时 lesson/doctor 退出 2 并点名变量。
# 显式 --ledger 且未给 --to 时按项目台账处理；--to=operator 与 --ledger 同时出现退出 2。
# 项目台账/操作者库损坏或不可读均按读取/解析错误退出 2；操作者库缺失不是错误（suggest JSON 带 operator 状态）。
# 派单前：experience 记录为空（candidates/rejected/added 都空、note 空白）时 brief 在 stderr 提醒，
# 退出码仍 0、任务书照常输出；rejected/added 非空也算查过库
# 任务包没写 doc_impact 时 brief/check-return 也会在 stderr 提醒（exit 0；DOC-01 无清单可查）
node src/cli.ts brief --task=<任务包.json>
# MCP flow_brief：第一块是任务书 Markdown；stderr 有 warning 时第二块是 warning 原文
# 回执校验同样会对全空记录给 warning（退出码不变）；
# `## 本次发现` 非“无/无新增”且不是六字段 `- 字段：值` 时再追加格式 warning（提示 lesson add 会失败）
# DOC-01：任务包 doc_impact.update 的文档必须出现在回执 ## 变更文件（缺失 exit 1，逐条点名）
node src/cli.ts check-return --task=<任务包.json> --receipt=<交付.md> --base=HEAD
# MCP flow_check_return：第一个 content 块是 stdout JSON；stderr 有 warning 时第二个块是 warning 原文
```

- **主会话每次派单前强制查三源**：默认 `lesson suggest` 合并操作者库（`$FLOW_HOME/experience/ledger.md`）与项目台账；加 `--include-kit`（MCP：`flow_lesson_suggest {include_kit:true}`）再查 `.flow.json` 的 `kit.path/06-通用经验/README.md` 条目表。条目带 `source=operator|project|kit`，三源候选按分数合并（同分 operator → project → kit）、`--limit` 在合并后生效；操作者库缺失不是错误（JSON `operator` 状态），通用库未配置/目录/README 缺失或解析不到条目时 stderr 警告、`--json` 带 `kit.state/reason`，不能静默当“无命中”。默认不带 `--include-kit` 时是操作者 + 项目两源，不是只看项目库。
- **检索记录写进任务包 `experience.note`**：写明“操作者库命中/无命中；项目库命中/无命中；通用库命中/无命中”，未选候选写 `experience.rejected` + 理由；三源都无命中也要在派单 prompt 写明。没有检索记录不派单：`brief` 在派单前就会在 stderr 提醒（MCP `flow_brief` 放在第二个 content 块，第一块仍是任务书），`check-return` 在复核时再提醒一次；都是 warning 不是 error。判据由 `src/core/experience.ts` 的 `hasExperienceRecord` 统一提供，两个入口共用同一份，不各写一套。
- **派单 prompt 必须提醒子会话交经验**：回执写采用/未采用/新增；所有新经验进 `## 本次发现` 六字段；通用经验再另写 `docs/engineering/experience/GEN-<任务ID>.md`，不改 `docs/kit`；无新增写“无新增”。
- **回执 `## 本次发现` 六字段**：六个字段各占一行且以 `-` 开头（`- 字段：值`，中英文冒号均可，值不能为空）；编号列表、缺字段或空值会让 `lesson add` 收录失败。`check-return` 复核时对不合格式的内容只在 stderr 给 warning（提示 `lesson add` 会失败），不改 findings/summary、不改退出码；没有新增写“无新增”，不要空着。
- `brief` 先渲染 `experience.note` 为 `### 检索记录`，再列 candidates/rejected；没有 candidates 但有 note 时写“未注入候选”，不再只显示“无命中”。
- 主会话复核后 `lesson add` 收录候选；项目经验留项目台账，通用候选走 `lesson promote` 提案，由启动包 owner 决定写入 `06-通用经验`。
- **通用经验必须重写脱敏**：标题、一句话结论、六字段、来源指针都重写；删项目/客户/产品/系统名、仓库/路径/主机/IP/库表/接口、工单/提交号、业务专有名词和真实数据；只留方法、技术触发条件、边界、抽象证据。来源用 `SRC-xxx` 或“内部项目（已脱敏）”。`lesson promote` 的输出带项目来源，不能直接当通用条目。
- 没有新增写“无新增经验/知识/规则”，不硬凑。

## 6.6 启动包兼容边界

- 任务单「适用经验」对应任务包 `experience`；交付记录「经验系统交付检查」对应回执同节；CR-09 的「适用经验」指任务单侧。
- 项目经验默认放 `docs/engineering/ledger/经验台账.md`；启动包 `engineering-knowledge/` 与 JSON `knowledge-record.*` 是建议/可选格式，不是本仓库硬约束。
- 动态调度、目标分解、DAG 没有自动实现；并行任务必须文件不重叠、契约冻结、同一文件单一写者。
- R1—R6 由 reviewer 手工自检；`gate`/`check-return` 不自动判定红线。
- `check-package.py`/`check-doc-system.py`/`check-template-sync.py` 是启动包/目标项目工具；本仓库 `npm run docs:check` 只校验快照与版本。
- ADR、事故复盘、接口契约、失败尝试、问题记录、项目知识条目由项目自行维护。

## 6.7 变更批次复核包

```bash
# 一批任务（逗号分隔）：读 docs/engineering/tasks/<ID>.task.json 与 交付-<ID>.md
node src/cli.ts review --tasks=OPHOME-01,EXP-MCP-01
node src/cli.ts review --tasks=OPHOME-01 --out=复核包.md            # 写文件；已存在需 --force
node src/cli.ts review --tasks=OPHOME-01,EXP-MCP-01 --json         # 机器读
node src/cli.ts review --tasks=OPHOME-01 --json --out=复核包.md    # JSON 走 stdout、Markdown 写文件
```

- 输出固定：批次信息（`as_of` = 当前 git HEAD 短 SHA 或 `unknown`）→ 逐任务「一句话结果 / 自决记录 / 需要人工复核 / 未验证」→ 闸门事实（`ok/head/ranAt`，以及对当前 HEAD 的 `current|stale|unknown`）→ `## 建议下一步（待人工判断）` 留白。
- 复核包只陈述事实：不写“通过/不通过”、不给下一步建议、不写当前时间（同输入逐字一致）。
- 闸门事实可能是“当前 / 过期 / 无法判断”；**过期报告不能当当前通过**，先重跑 gate 再看。
- 缺任务包或回执、ID 非法（只允许字母/数字/下划线/短横线，防路径穿越）→ 退出 2 并点名路径；不要靠 `--force` 掩盖读不到的输入。
- 回执两节：`## 自决记录` 写子会话中途的自主判断，`## 需要人工复核` 写需要人拍板的点；没有内容写“无/无新增”。`check-return` 对缺节/空节只给 stderr warning；`handoff` 的 Markdown 会追加「交付记录自决与待复核」：只展开至少一节有内容的交付记录（缺节写“未提供”），两节都缺/空的旧记录只在节尾汇总「另有 N 份…已省略」；`--json` 契约不变。
- 复核包是给人看的输入，不是审查结论：审查结论仍按 `ACCEPTED / CHANGES_REQUESTED / BLOCKED` 另写。

## 6.8 推送护栏（install / 日常 / 例外 / 绕开）

```bash
# 安装（每个 clone 一次；linked worktree 共享 common hooks，不需要在每个 worktree 重复装）
node src/cli.ts guard install [--force]
node src/cli.ts guard status [--json]     # installed / outdated / missing / not-git

# 日常：先过 gate，再带复核包推送；-- 之后是原样的 git push 参数
node src/cli.ts gate --dry-run            # 先看要跑什么（只读）
node src/cli.ts gate                      # 人工确认后跑，写 gate-latest.json + runs.jsonl
node src/cli.ts review --tasks=<ID[,ID]> --out=.scratch/复核包.md
node src/cli.ts push --review=.scratch/复核包.md -- origin main
node src/cli.ts push --dry-run --review=.scratch/复核包.md   # 只校验，不写令牌/不推送

# 例外：没有复核包时显式跳过，但必须写理由（理由进 runs.jsonl 的 argv）
node src/cli.ts push --now --reason="reviewer 已口头确认，本次只推文档" -- origin main

# 查看推送留痕
node src/cli.ts log --command=push --limit=10
```

- **前置**：`gate` 报告必须存在、通过，且其 `head` + `worktreeHash` 对当前代码仍是 `current`；工作区有改动（`gate-latest.json`、`runs.jsonl` 两个本地产物除外）时 `flow push` 直接拒绝。改完代码/提交后要重跑 gate。
- **复核包路径**：写到 `.scratch/` 等被 `.gitignore` 忽略的路径。复核包里的 `as_of` 是生成时的 HEAD；**提交复核包会让 HEAD 前进，as_of 立即过期**，只能重新生成。as_of 支持完整 SHA 或前缀（`flow review` 写的是短 SHA）。
- **令牌**：真实推送前 `flow push` 写 `<git-dir>/flow-push-token`（0600，一行 `<HEAD> <epoch>`，默认 300s），pre-push hook 只认这张令牌；成功、失败、git 被信号终止都会在 finally 删令牌。linked worktree 的令牌放在各自 git-dir，不会互相串。
- **hook 位置**：`guard install` 写 git **实际读取**的 hooks 目录（普通仓库 `<absolute-git-dir>/hooks`；worktree 是 common hooks）。不要在 worktree 的 git-dir 里手写 hook，git 不会执行它。
- **冲突与覆盖**：已有不同 hook 且没 `--force` → 退出 1，不改旧文件；`--force` 先备份为 `pre-push.bak` 再覆盖。`guard status` 的 missing/outdated 仍退出 0（它是报告）；非 git 目录 `install` 退出 2，`status` 报 `not-git`。
- **绕开（显式负责）**：`git push --no-verify` 跳过 hook；也可以不安装 hook、设置 `core.hooksPath` 指向别处，或从另一个没装 hook 的工作树推送。这些都会绕过默认护栏，属于知情选择，不是“护栏失效 bug”。
- **默认护栏不是硬保证**：它只防手滑、让“未经 gate/复核的推送”需要多一步显式动作；真正的硬保证来自远端分支保护、CI 校验或人工审批。hook 也不处理远端鉴权与网络。
- **非交互**：`flow push` 调 git 时设 `GIT_TERMINAL_PROMPT=0`，缺凭证/需要交互输入会直接失败（不会卡住）。凭证要先在本地配好；`--dir` 应是仓库根，和 gate 的路径口径一致。
- **台账**：每次真实 `flow push` 追加 `command=push`（runId/ts/argv/head/worktreeHash/ok/duration），不写命令输出正文；`--dry-run` 不记。台账写失败只在 stderr 警告，不改变 git 退出码。
- **退出码**：`push` 的校验失败是 1（护栏拒绝）或 2（用法/读取/环境）；真正 `git push` 的退出码原样返回（成功/失败都先清理令牌）。`--json` 时 stdout 只有一个对象，git 输出放在 `stdoutTail/stderrTail`。

## 7. 测试与覆盖率

```bash
npm run test:coverage   # Node 原生覆盖率；阈值 行 88 / 分支 68 / 函数 94（CI 跳过 macOS 用例，留余量）
npm run docs:check      # 启动包版本、package/version.ts 一致
npm run deps:check      # npm audit（high/critical 阻断）+ outdated 报告
```

- 覆盖率阈值当前略低于基线（89/71/95），用于防回退，不追求数字。
- 测试失败先读具体断言；不要用 `--test-name-pattern` 把红用例筛掉当绿。
- 新增“不存在/边界”用例时，先用确定存在的输入确认路径真的通到业务逻辑（防假绿）。

## 8. 审计重跑

```bash
node src/cli.ts audit check --strict
node src/cli.ts audit brief --missing      # 只列缺失/未验证，含清单原文
node src/cli.ts audit mark --id=G1 --na="无登录面" --review-by=2027-04-26
node src/cli.ts audit mark --id=I1 --score=3 --evidence="纯函数派生；tests/auto.test.ts"
node src/cli.ts audit score --json
node src/cli.ts audit status --json        # 报告 HEAD 是否漂移 + 建议复核日
```

- 审计判断仍由人/模型完成；工具只固定 187 分母、证据格式与评分。
- `audit mark` 只写单条证据：na / unverified / score 三选一；N/A 必须写理由与复核日，不能用来跳过没做的活。
- 重新评分前先更新 `docs/engineering/audit/evidence.json` 并跑 `--strict`；有缺失时报告保持暂定。
- 报告与当前代码不一致时，更新 `verified_against` 再重跑。

## 9. CI / 发布

```bash
npm ci && npm run typecheck && npm run test:coverage && npm run docs:check && npm run deps:check && npm run build
```

- CI：`.github/workflows/ci.yml`（push main + PR）；只读权限、不跑 gate、不注入密钥。
- 分支保护需要在 GitHub 设置里人工开启（代码里不做）。
- 不 push、不提交 `dist/`、不在 CI 里跑 `gate`（PR 可改 `gate.json`）。

## 10. 时间与路径

- `ranAt` / 台账 `ts`：ISO-8601 UTC；跨机器比较以它为准。
- `date`（证据文件名）：本机时区 `YYYY-MM-DD`，只用于命名，不用于跨节点排序。
- 所有相对路径以 `--dir` 或 `--cwd` 解析；索引/报告/台账都在 `docs/engineering/` 下。
- 从 worktree 并行开发时不要用 `git stash`（仓库级共享 refs）；用独立 worktree 或临时目录。

## 11. 升级 / 回滚检查表

- [ ] `npm run check` 绿，`npm run test:coverage` 过阈值
- [ ] `npm run docs:check` 绿（版本三处一致）
- [ ] `npm run deps:check` 无 high/critical
- [ ] `npm run build` 且 `version --json` 有 commit
- [ ] `npm run backup` + `npm run restore:drill` PASS
- [ ] `doctor --json` D7 为 ok 或无过期警告
- [ ] `node src/cli.ts doc check --dir=.` 为 0（gate 的 `doc-check` 步骤同一条）
- [ ] 失败时保留日志与临时目录路径，写进任务回执“未验证/本次发现”

## 12. 文档检查（doc）

```bash
node src/cli.ts doc init [--dir=<项目目录>] [--json]     # 幂等铺 docs 骨架与配置
node src/cli.ts doc check [--dir=<项目目录>] [--json]    # 校验纳管文档；0/1/2
node src/cli.ts doc check --dir=. --json                 # gate 的第二步同款命令
```

- 配置文件固定为 `<项目目录>/docs/.doc-system.json`，是纳管清单的**唯一来源**；`init`、`check`、gate 不各自维护一份。
- 配置字段：`format_version`（只支持 1）、`project`（非空字符串）、`allow_empty_managed_docs`（布尔）、`managed_docs`（相对 `docs/` 的字符串数组）。缺失/坏 JSON/类型错/空清单（未显式 allow）→ 退出 2；`check` 会提示 `flow doc init`。
- `doc init` 只创建不存在的东西：`docs/README.md`、`docs/summaries/README.md`、`docs/design/`、`docs/.doc-system.json`；已存在文件跳过、不覆盖，**不会**把已有的 DESIGN/RUNBOOK 等自动塞进 `managed_docs`。重新运行是幂等的。
- `doc check` 对每个纳管项校验：
  - 9 项 front matter（`title`/`doc_type`/`maintenance_mode`/`status`/`owner`/`audience`/`source_of_truth`/`last_verified`/`verified_against`）缺失或为空；
  - `doc_type` 9 类、`maintenance_mode` 3 类、`status` 4 类枚举；`last_verified` 为 `YYYY-MM-DD`；
  - `status: active` 的 `current-state`/`contract` 的 `verified_against` 不能是 `not-version-bound`/`unknown`/`pending`/`tbd`；
  - `status: deprecated` 必须有 `replaced_by`，且本地目标存在（http(s) 允许）；
  - 正文里的本地 Markdown 链接（含图片）必须可达；忽略 http(s)/mailto/#/data 与 fenced code、行内代码示例；相对路径按文档所在目录解析；
  - 纳管项必须是 `docs/` 内存在的 `.md`；越界/缺失/非 `.md` 记为 error。
- **v1 明确不查**：doc_type 必需章节、`generated` 三节、legacy LESSON 例外、外部链接、reference-style 链接。完整规则仍以启动包 `check-doc-system.py` 为准，不要拿 `doc check` 的绿灯当“文档内容正确”。
- 输出与退出码：人类模式逐条 `[error] <相对路径>：<消息>` + `checked=N errors=M`；`--json` 固定 `{schemaVersion:1,ok,docsDir,checked,errors:[{path,message}]}`，同输入两次逐字一致；0 无 error / 1 有 error / 2 输入或配置错误，不打印堆栈。
- 常见处理：
  - 配置缺失 → `flow doc init`；已有项目只想纳管部分文档 → 手改 `managed_docs`，不跑 `init` 覆盖；
  - 断链 → 修链接或移走目标文件；`deprecated` → 补 `replaced_by` 并确认目标存在；
  - 新增文档后把它加入 `managed_docs`，再把 `docs/README.md` 的导航补上。
- gate 第二步 `doc-check` 失败时先本地重跑 `node src/cli.ts doc check --dir=.` 看逐条错误；不要删除 `docs/.doc-system.json` 或清空清单来“修绿”。


## 12.1 文档影响（doc_impact）

```bash
# 任务包可选字段；update 与 note 至少一个
# { "doc_impact": { "update": ["docs/DESIGN.md"], "note": "不更新时的说明" } }
node src/cli.ts brief --task=docs/engineering/tasks/<任务>.task.json
node src/cli.ts check-return --task=<任务包.json> --receipt=<交付.md> --base=HEAD
```

- 任务包 `doc_impact.update` 条目必须是**仓库相对路径**（posix；`./` 归一化；拒绝绝对路径、Windows 盘符/UNC 与 `..` 段），`note` 非空字符串，两者至少一个；字段存在但为空/类型错 → 退出 2 并点名字段。不写该字段的旧任务包行为不变。
- `brief` 固定渲染 `## 文档影响`：update 逐条列、note 显示说明；没写时正文写“未声明”并在 stderr 提醒（exit 0，任务书照常生成）。
- `check-return` 的 DOC-01：update 每个路径必须出现在回执 `## 变更文件`（posix 归一化后精确比较；声明 `docs/**` 不能顶替具体文档），缺失逐条 error 并点名、退出 1；note-only 不产生 finding；没写 `doc_impact` 只给 stderr warning，不改 findings/summary/退出码。
- 修复顺序：先看 DOC-01 点名的路径 → 在回执 `## 变更文件` 补真实改动；确实不更新就从任务包 `doc_impact.update` 移除并写 `note` 说明理由。不要为了过检查把没改的文档写进回执（`--base` 时 CR-12 会核对实际 diff）。
- 边界：DOC-01 只查“声明要更新的文档是否出现在回执”，不判断文档内容/章节是否真的更新；`doc_impact` 尚未接入 `handoff`/`auto`，也不反向生成回执段落。
