---
title: 交付记录 · SCAFFOLD-02
doc_type: task
status: READY_FOR_REVIEW
owner: builder（SCAFFOLD-02 子会话）
last_verified: 2026-10-29
verified_against: c9c1f10 + 未提交工作区
risk: L1
---

# 交付记录：SCAFFOLD-02 scaffold 忽略本地产物 + 首任务基线提示

## 一句话结果

`flow scaffold` 现在会在目标项目维护一个 append-only 的 managed `.gitignore` 块（注释标记 + 恰好两条 `docs/engineering/evidence/gate-latest.json`、`runs.jsonl`）：没有 `.gitignore` 时新建并进 `created`；已有文件只追加缺失项、不覆盖不重排，进新返回字段 `appended`，人类输出多一行“追加 .gitignore（managed 块）”（新建仍由“新建 .gitignore”覆盖，幂等无追加行）；两条都在（无论有无标记）时一个字节都不改；连续两次 scaffold 第二次不再改 `.gitignore`；`--force` 也不覆盖它，README/`.flow.json` 的 force 语义不变。生成的 `docs/engineering/README.md` 增加“派单前 / 收口”三条提示。未改 gate/run-log 产物路径，未加 doctor baseline 检查，未实现 phase/autonomy/doc check。

## 变更文件

- `src/commands/scaffold.ts`
- `src/cli.ts`（仅 runScaffold 增加一行 appended 输出）
- `tests/scaffold.test.ts`
- `tests/cli.test.ts`（C13：追加有输出 / 幂等无输出 / 新建不误报）
- `README.md`
- `docs/DESIGN.md`
- `CHANGELOG.md`
- `docs/engineering/experience/GEN-SCAFFOLD-02.md`

本回执自身不计入实际改动（check-return 会排除回执）；任务包/任务书已在 setup baseline fcb6bcf，不再是实际改动，故不声明。本回执的改动不涉及本仓库的 .gitignore、docs/kit、package.json、.flow.json、gate/push/guard 命令、docs/design（任务包 forbidden）；工作区里没有其它未跟踪改动。

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| S1 | 通过 | `src/commands/scaffold.ts:30` 定义两条托管条目、`:69` 的 `ensureGitignore` 在无文件时写块并 `created.push('.gitignore')`；`tests/scaffold.test.ts:69` 断言文件存在、注释标记、恰两条条目、无 `.scratch/`/`dist/`；CLI 演示首次输出 `新建  .gitignore` |
| S2 | 通过 | `src/commands/scaffold.ts:51` 只拼缺失项、`:69` 按去掉首尾空白的整行匹配已有条目与标记；`tests/scaffold.test.ts:87` 原内容逐字在最前且每条只出现一次、`:105` 已有标记块缺一条时只补缺的那条（不重复条目与标记）、`:122` 两条都在（无标记）文件逐字不变、`:137` 连续两次第二次不动；两次运行 `.gitignore` 的 sha256 相同 |
| S3 | 通过 | `src/commands/scaffold.ts:69` 的 `.gitignore` 分支完全不读 `options.force`；`tests/scaffold.test.ts:152` 在 `force: true` 下断言用户原内容仍保留、`README.md` 仍被覆盖（`created` 含 `README.md`）；原有 `tests/scaffold.test.ts:53` 的跳过/覆盖用例保留且绿 |
| S4 | 通过 | `src/commands/scaffold.ts:111` 的 `engineeringReadme` 增加“## 派单前 / 收口”三条：baseline → `--base`、复核包放忽略目录/仓库外（`as_of` 过期）、gate 产物已由 managed 块排除、不靠删除产物；`tests/scaffold.test.ts:171` 断言三条关键文案，未复制启动包正文 |
| S5 | 通过 | `tests/scaffold.test.ts` 9 条全绿（原 2 条 + 新 7 条：新建 / 追加 / 缺一条 / 两条都在 / 连续两次 / force / README 提示）；`tests/cli.test.ts:128` 的 C13 覆盖追加输出；`npm run check` 498 条全绿，无回归 |
| S6 | 通过 | README 命令注释与状态、DESIGN §2.1/§2.3（函数级 12 条、命令级 8 条）/§5.1（scaffold 契约，含人类输出）/§16 v0.33、CHANGELOG 未发布已同步；`npm run docs:check` exit 0；`package.json` 未改（无新增依赖）；未改 `docs/kit`、gate 产物路径 |
| S7 | 通过 | `src/cli.ts:424` 在 `runScaffold` 里对 `result.appended` 打印“追加 .gitignore（managed 块）”，其它命令未动；`tests/cli.test.ts:128` 的 C13 三分支：已有 `.gitignore` 缺条目时 stdout 有追加行、无“新建 .gitignore”；第二次幂等无追加行；全新目录只有“新建 .gitignore”、无追加行 |

## 验证证据

先红（写实现前，先加 7 条 S1—S4 用例）：
- `node --test tests/scaffold.test.ts` → **exit 1**，`tests 9 / pass 2 / fail 7`（原 2 条通过，7 条新用例全红：`result.appended` 不存在、无 `.gitignore`、README 无新节）。
- 补强 S2 标记块用例（已有标记但缺一条）时再次先红：同一命令 **exit 1**，`pass 8 / fail 1`（原实现会追加第二个标记），改为“标记已在就不再追加标记”后转绿。
- S7 先红：先加 C13 再跑 `node --test --test-name-pattern=C13 tests/cli.test.ts` → **exit 1**（`src/cli.ts` 还没有追加输出行）；加输出行后同一命令 **exit 0**。

后绿（实现后同一命令）：
- `node --test tests/scaffold.test.ts` → **exit 0**，`tests 9 / pass 9 / fail 0`。
- `node --test --test-name-pattern=C13 tests/cli.test.ts` → **exit 0**，1 条通过。
- `npm run check` → **exit 0**：typecheck 通过；`tests 498 / pass 498 / fail 0`（原 490 + scaffold 7 + cli 1）。
- `npm run docs:check` → **exit 0**，“文档校验通过（启动包 v4.6，工具 0.1.0）”。

行为证据（临时目录里的真实 CLI；未碰本仓库 `.gitignore`）：
- 首次：`node src/cli.ts scaffold <tmp>/demo --kit=<tmp-kit>` → **exit 0**，stdout 含 `新建  .gitignore`；`.gitignore` 内容为 1 行注释标记 + 恰好两条托管条目，无 `.scratch/`、`dist/`。
- 追加：目标已有 `node_modules/` 的 `.gitignore` → stdout 多一行 `追加 .gitignore（managed 块）`，且没有 `新建  .gitignore`。
- 连续两次：第二次运行后 `.gitignore` 的 sha256 与第一次相同（`87ae1b07…`，两次一致），stdout 无追加行。
- 只缺一条（无标记）：原文件为 `node_modules/` + 已有 `gate-latest.json`；scaffold 后原文逐字保留，只追加注释标记 + `runs.jsonl`，两条各出现 1 次。
- 只缺一条（已有标记块）：原文件为 `node_modules/` + 标记 + `gate-latest.json`；scaffold 后只追加 `runs.jsonl` 一行，标记仍只出现 1 次、两条各 1 次。
- 生成 README 尾部含「## 派单前 / 收口」三条提示（baseline/`--base`、复核包/`as_of`、gate 产物/不靠删除）。

回执自检：`node src/cli.ts check-return --task=docs/engineering/tasks/SCAFFOLD-02.task.json --receipt=docs/engineering/tasks/交付-SCAFFOLD-02.md --base=HEAD`（HEAD=`c9c1f10`，setup baseline=`fcb6bcf`）→ **exit 0**，`errors=0 warnings=0`，stderr 无 warning；CR-01/02/04/05/06/07/08/09/11/12 全部通过，`## 变更文件` 与实际改动一致（不再声明 baseline 里的任务包/任务书）。

## 未验证

- 未在 Windows/Linux 实机验证：CRLF 追加分支（实现按原文件行尾追加，但未单测）、路径分隔符、只读/符号链接 `.gitignore`（`writeFileSync` 会抛错，无专门错误提示）。
- 未验证超大 `.gitignore`、多 GB 仓库的写入耗时；只在临时小文件上验证。
- 未在本仓库 `.gitignore` 上实测（forbidden，且已存在两条目标条目）；所有行为验证都用临时目录。
- 未验证 `appended` 输出行在 `--json` 场景（scaffold 没有 `--json`）与管道/CI 日志里的呈现；只在终端 stdout 断言。
- 未跑 `gate`、未 commit/push（任务边界）；`check-return` 已在 HEAD=`c9c1f10` + `--base=HEAD` 跑到 0 error / 0 warning，复核由 reviewer 最终确认。
- 未验证 `docs/engineering/README.md` 的生成内容在真实目标项目（已有自定义 README）上的 force 覆盖，只按原逻辑复用未改。

## 自决记录

- 返回三态：`ScaffoldResult` 新增 `appended`（本次追加过缺失项），`.gitignore` 不进 `skipped`——CLI 对 `skipped` 统一打印“已存在，--force 可覆盖”，与 `.gitignore` 的 append-only 契约矛盾；`.gitignore` 的新建/追加分别由“新建 .gitignore”与“追加 .gitignore（managed 块）”呈现，未改动时不打印。
- S7 输出实现：只在 `src/cli.ts` 的 `runScaffold` 加一行，循环 `result.appended`（目前只可能是 `.gitignore`），文案用单空格“追加 .gitignore（managed 块）”以逐字匹配判据；`新建`/`跳过` 的既有输出与其它命令未动。
- 缺一条时只追加缺的那条（而不是整块重写）：没有标记时追加“标记 + 缺失条目”，已有标记时只追加缺失条目（不重复标记），不重复已有条目、不动原行的位置。
- 标记去重是补强 S2 后的自决：追加条目落在文件末尾而不插回原标记块内部——保持 append-only 与“不重排”，代价是块被手工删除时补的条目会留在块外；已有测试锁住“不重复标记”。
- 块内容只放两条门禁产物；`.scratch/`、`dist/` 等由项目自行写在块外。注释标记写明“块内勿手改，项目自己的忽略项写在块外”。
- 排版细节：非空原文后空一行再起块；原文没有尾换行时先补换行；按原文件的 CRLF/LF 追加（`detectEol`）；空文件直接写块。
- 文档同步范围：DESIGN 页首版本升 v0.33 + §2.1 文件表 + §2.3 函数级 5→12 条、命令级 7→8 条 + §5.1 契约（含人类输出）+ §16 变更记录；README 状态补追加输出；CHANGELOG 记在「未发布」最前。未新增依赖、未改 `.flow.json`/`package.json`。
- 本仓库自己的 `docs/engineering/README.md` 未追加三条提示（reviewer 已在 baseline `fcb6bcf` 处理）。

## 需要人工复核

- 已决（reviewer，2026-10-29）：CR-12 setup/并行冲突 —— 已用 setup baseline `fcb6bcf` + 当前 HEAD `c9c1f10` 的 `--base=HEAD` 解决；本回执不再声明任务包/任务书，`check-return` 重跑目标 0 error。
- 已决：`appended` 无 CLI 输出 —— 以 S7 落地：`src/cli.ts` 只加“追加 .gitignore（managed 块）”一行，`tests/cli.test.ts` C13 覆盖“追加有输出 / 幂等无输出 / 新建不误报”。
- 已决：S2 取“只补缺的那条、补在文件末尾”，接受，不要求补回原块内部。
- 已决：`.gitignore` 不进 `skipped`，接受（DESIGN §5.1 已写明）。
- 已决：本仓库工程 README 同步由 reviewer 在 baseline 完成，不由 builder 改。
- 剩余待复核：无。

## 经验系统交付检查

- 检索结论：操作者库 3 条（OP-001—003）本任务无命中；项目库无命中；通用库按 tag=测试 命中 LESSON-GEN-001（按 tag=脚手架/忽略 无命中）。
- 采用：LESSON-GEN-001（先证明测试命中目标，再验证正反路径）——先写 7 条 S1—S4 用例并跑红（exit 1，7 fail / 2 pass），确认每条幂等路径都被真实命中，再落实现转绿；断言用字节级/条目计数，而不是只匹配“包含字样”。
- 未采用：OP-003（误命中：讲 git hooks 路径，本任务不碰 hook）、L-001（误命中：讲跨入口判定一致性，scaffold 只有单入口）；核对后确实无关。
- 新增：`## 本次发现` 1 条；通用经验提案 `docs/engineering/experience/GEN-SCAFFOLD-02.md`（已脱敏，来源 `SRC-007`；只提案，未改 `docs/kit`）。

## 本次发现

- 触发信号：给“用户已有的共享配置文件”追加工具托管片段时，只按文件是否存在决定跳过，或按标记块整体重写。
- 一句话结论：托管块要按条目做幂等合并（缺则补、全则一字不改），append-only 且覆盖开关不作用于它，并把新建/追加/未改动拆成不同结果返回，避免“文件在”被当成“内容全”。
- 证据：`tests/scaffold.test.ts:69`—`:171` 的 7 条用例覆盖六条路径（无文件新建、有内容追加、缺一条补一条、全在不变、连续两次字节不变、force 不覆盖）与 README 提示，全部先红后绿；CLI 两次运行 `.gitignore` sha256 一致。
- 适用范围：脚手架/安装器向用户已有行式配置（忽略规则、包含清单、代理/CI 片段）追加托管块，且必须与手写内容共存、要求幂等重跑的项目。
- 失效条件：配置改为结构化格式（YAML/JSON 需结构化合并）；或产品明确工具独占配置、允许整文件覆盖；或配置由外部系统托管。
- 复核日期：2026-11-29
