---
title: PF-LAYOUT-01 交付记录
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: layout01-builder
last_verified: 2026-12-19
verified_against: 78063b6129b8f1b4a86dca80e17f0e291181439d
---

## 一句话结果

已在获派隔离分支完成 PF-LAYOUT-01 的仓内固定布局合同、122 项路径登记、纯生成/反向分类和只读 Git 工作区定位，并交付 C1–C8 实测证据与回执供 lead 独立复核及正式 gate；不表示任何能力已接线，也不表示后续布局已生效。

## 变更文件

`docs/engineering/evidence/PF-LAYOUT-01/isolation.md`
`docs/engineering/evidence/PF-LAYOUT-01/logs/docs-check-01.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/docs-check-02.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/first-red.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/full-check-01.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/full-check-02-interrupted-harness-timeout.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/full-check-03.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/targeted-green-01.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/targeted-green-02.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/targeted-green-03.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/targeted-green-04.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/typecheck-01.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/typecheck-02.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/typecheck-03.log`
`docs/engineering/evidence/PF-LAYOUT-01/logs/typecheck-04.log`
`docs/engineering/evidence/PF-LAYOUT-01/manifest.json`
`docs/engineering/evidence/PF-LAYOUT-01/negative.md`
`docs/engineering/evidence/PF-LAYOUT-01/paths.md`
`docs/engineering/evidence/PF-LAYOUT-01/registry.md`
`docs/engineering/evidence/PF-LAYOUT-01/verification.md`
`docs/engineering/evidence/PF-LAYOUT-01/worktrees.md`
`docs/engineering/plans/PF-FIXED-LAYOUT.md`
`src/core/fixed-layout.ts`
`tests/fixed-layout.test.ts`

（回执自身已作为紧随其后的元数据提交；此处按 CR-12 列除回执外的全部实际内容变更。）

## 逐条判据结论

- **C1 — 满足并实测。** `docs/engineering/plans/PF-FIXED-LAYOUT.md` 仓内自足说明现行/兼容/目标、责任席、受控槽与生命周期、两种账本身份和仓外保管、作者 session、普通与受管运行、旧包、E1 三项编译阻塞与分批停止点，并声明未接线。`src/core/fixed-layout.ts` 登记与受审清单逐项对应：122 个无重复 ID，C34/W50/H4/J13/R2/K9/G5/D4/O1；9 根、12 角色、8 个展开后每项非空的策略；existing 65/proposed 51/legacy 6；92 resolvable、30 describe-only（每条有拒绝原因，生成均 `DESCRIBE_ONLY`）。登记、条目与列表冻结，未知查询返回 `undefined`。见 `docs/engineering/evidence/PF-LAYOUT-01/registry.md`。
- **C2 — 满足并实测。** `generateLayoutPath` 与 `classifyLayoutPath` 只读冻结的内存表与参数，不读环境、磁盘或 Git；12 个指定带根模板逐一实测，92/92 resolvable 各自独立期望值往返、重复调用稳定、参数与登记序列化不变；同名异根、静态优先、目录尾斜线边界、保留名与旧账本品身份 API 实际输出均核对。见 `docs/engineering/evidence/PF-LAYOUT-01/paths.md`。
- **C3 — 满足并实测。** 生成与分类在归一化前拒空值/空段、点/父段、NUL、反斜线、绝对/盘符/UNC、缺参/多参、错类型、零/负/不整数/越界/前导零版本与尝试号、非法或矛盾 ID、保留槽冲突、未知模板和仅描述项；错误有 code/reason/message，分类失败不返回 path/template/params；合法但未登记的旧前缀、相似前缀、错根与目录边界明确 `unknown`。两套负例用例均通过。见 `docs/engineering/evidence/PF-LAYOUT-01/negative.md`。
- **C4 — 满足并实测。** C4 在隔离 TMPDIR 建真非 bare 仓库、一次本地提交及真 linked worktree，根路径含空格和非 ASCII；主树根、子目录、linked 根、子目录四点各探测三次，与真实 `git rev-parse`/`worktree list` 及夹具交叉核对：checkoutRoot 各自正确、workspaceRoot 同为主树、gitDir 各异、commonDir 同为主树 `.git`、isLinked 正确且结果冻结；保留并调用了既有 `runnerLedgerPaths`/`deriveProjectKey`，未复制身份算法。见 `docs/engineering/evidence/PF-LAYOUT-01/worktrees.md`。
- **C5 — 满足并实测。** 非仓库、真 bare、坏 `.git` 指针、PATH 无 git、坏起点均显式 `LayoutLocatorError`；使用可控探针替身覆盖超时、非零退出、空/多行输出、主树不可证、身份矛盾，报 stage 与 reason，不静默回退 cwd/父目录/第二套 `.pf`/旧账本；故障解除后健康输入可定位。见 `docs/engineering/evidence/PF-LAYOUT-01/worktrees.md`。
- **C6 — 满足并实测。** C6 对比正反例前后两树文件清单、HEAD、含 ignored 的完整状态、worktree 登记、local config、gitDir/commonDir 明细与 exclude/index 字节、隔离 FLOW_HOME 和哨兵字节；无 `.pf`、锁或额外目录，既有文件未改。新进程动态导入无副作用，毒环境与两次注入故障后恢复定位仍正确；清理仅限隔离 TMPDIR 中带 `pf-layout-01-test-` 前缀的自建夹具。见 `docs/engineering/evidence/PF-LAYOUT-01/isolation.md`。
- **C7 — 满足并实测。** `node:test` 初始骨架先红：退出 1、8 项中 1 通过 7 行为断言失败；中间靶向红稿、typecheck 红稿与后续每次复跑原样保留。最终定向 `targeted-green-04.log` 退出 0、8/8；`typecheck-04.log` 退出 0；`full-check-03.log` 退出 0、全量 1222/1222（0 fail/cancelled/skipped）；`docs-check-02.log` 退出 0。首轮全量仅本片 C7 因并发测试的 `.scratch` 被全树拷贝暴露失败，修复只让临时副本取 S 已跟踪基线加本片允许路径，再独立还原 S 字节清单，未减弱用例；全程只在隔离仓及隔离环境，未改入口或 runner。见 `docs/engineering/evidence/PF-LAYOUT-01/verification.md`。
- **C8 — 已交付并实测清单，最终复核由 lead 外存。** 回执含指定十节与实测命令/退出码/关键输出/版本/未验证项；`manifest.json` 排除自身，逐件列 20 项（6 份 Markdown、14 份原始日志）的普通文件相对路径、大小、SHA-256、执行者、时间、命令、目标基线 S 与受测源摘要，历史中间版未记录的摘要如实标 unavailable、不反推。独立只读复算 `ok=true`、漏项/额外项/越界/符号链接/大小或摘要不符均为 0；清单大小 20,770 字节、SHA-256 `243bad6555fb1b05f36e4b66ac2c24ba395e1c2b0ba3af61dea28c82c72180a8` 另记于本回执。DOC-01 精确列合同路径；最终 HEAD 上以字面量 S 运行 `check-return` 的退出 0 原始输出及清单核验记录交 lead 仓外留存。见 `docs/engineering/evidence/PF-LAYOUT-01/manifest.json`。

## 验证证据

先红后绿：初始骨架退出 1（first-red.log，1 pass / 7 fail），最终退出 0（targeted-green-04.log 8/8、full-check-03.log 全量 1222/1222、docs-check-02.log 文档检查）。

执行身份：DSH subagent `layout01-builder`，父会话 `lead`；运行模型 `deepseek-flash`（本会话注入的模型身份）；会话 ID `e85ed0fe-7bcd-499f-8eee-befaf1b73208`，profile `desktop`。未派子代理、未用外部执行器，未写入或编造 `agent-runs.jsonl`。实际版本：node v24.14.1、npm 11.11.0、git 2.34.0、macOS 27.2.1。外部签发 S=`fe9446e924012c45ef198c2519c08fdb071712c9`，原提交 I=`1a682b60a2e49841a7cb8d91f397b1dea0b154f6` 为 S 的父提交，不是差异基线。

| 实际命令 | 退出码 | 关键输出 |
|---|---:|---|
| `node --test tests/fixed-layout.test.ts`（初始骨架） | 1 | first-red.log：tests 8、pass 1、fail 7；C1–C6 为行为断言失败，首个实际值是 `registry is not implemented yet` 而非加载错误。 |
| 同命令（targeted-green-01/02/03/04） | 1 / 1 / 0 / 0 | 中间红：pass 3/fail 5，再 pass 5/fail 3；随后 8/8、duration_ms 4731.446166；C7 隔离修复后最终 8/8、duration_ms 4766.102792。 |
| `npm run typecheck`（typecheck-01/02/03/04） | 1 / 0 / 0 / 0 | 首轮 TS6133、TS2339、TS2322；修正后 `tsc --noEmit` 无诊断。 |
| `npm run check`（full-check-01） | 1 | typecheck 过；全量 tests 1222、pass 1221、fail 1；唯一失败是本片 C7 拷贝进并发测试产生的 `.scratch/gate01b`。 |
| `npm run check`（full-check-02-interrupted-harness-timeout.log） | 未捕获进程退出码 | run_code 外层 120000 ms 截止中断，已见 tests 1190/pass 1189/fail 0/cancelled 1、project-status pending；属执行超时，不记作产品通过/失败，原日志保留。 |
| `npm run check`（full-check-03，外层超时 360000 ms） | 0 | typecheck 过；tests 1222、pass 1222、fail 0、cancelled 0、skipped 0、duration_ms 122707.835042。 |
| `npm run docs:check`（docs-check-01/02） | 0 / 0 | 两日志均输出 `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| `git diff --check S`（提交前工作树） | 0 | 未跟踪新文件不在此差异，随后以暂存内容复核，不以空输出代替新增物检查。 |
| `git diff --cached --check`（暂存全部内容后） | 2 | 仅原始失败日志自带尾随空白（first-red/full-check-01/targeted-green-01/02）及 Markdown/合同末尾空行 `new blank line at EOF`；原始日志不裁剪。无路径越界或冲突标记。 |
| 独立 Node 只读清单核验（非仓内改件） | 0 | `ok=true`、manifestSize 20770、SHA-256 `243bad6555fb1b05f36e4b66ac2c24ba395e1c2b0ba3af61dea28c82c72180a8`、count 20、markdown 6、logs 14、errors []。 |
| 正常 Git 本地内容提交（显式作者 `layout01-builder`） | 0 | 内容提交 C=`78063b6129b8f1b4a86dca80e17f0e291181439d`，24 文件新增、10307 insertions；提交中合同/模块/测试/清单 blob 摘要与受测文件一致。 |

受测最终文件 SHA-256：合同 66,437 字节 `7b099ee1a0413ec33fad512686ea090ee085dfa876b01bcc26f856635301e7b4`；模块 119,854 字节 `78cc5d3190d6389a9c14f13807e2f0254ec50152845ad2b8f8bf68113ab34c3f`；测试 47,849 字节 `d93b732138699a6247c5ec6aad520a9159e7755a3d3def8ffbe2a90e71307bc1`。外部权威合同/登记原字节 SHA-256 为 `801ad18c771a80a8ac793b703bb249ee57a67f724f42f1421cb69e732bcf2d8c`/`e09726f97760ec50def7bf09c01d1b031e6c6fd4871fc8e3ba3e96e3073a193d`，只读未改。

本回执 `verified_against` 绑定上述内容提交 C；其父为 S=fe9446e924012c45ef198c2519c08fdb071712c9，未回填本回执提交自身 OID。提交前暂存与未跟踪核对：暂存恰为 24 个允许内容路径，暂存后未跟踪为空。最终 HEAD 的逐提交/总差异白名单、干净状态、HEAD blob 原字节 cmp、`git diff --check S` 与字面量基线最终 `check-return` 的退出码及原始输出由 lead 仓外留存；不将最终运行时输出回填证据清单造成摘要循环。

## 未验证

- 未运行正式 gate、独立验收、合并、发布或推送；这些须由 lead/授权人另行执行。回执状态仅为 `READY_FOR_REVIEW`，不构成独立验收结论。
- 未验证 Windows、Linux、其他 macOS、其他 Node/npm/Git 版本或真实用户权限/全局 git 配置；只在上述隔离 macOS/node/git 与自建临时夹具实测。
- 未验证真实项目目录、真实用户 FLOW_HOME、真实账本写入、CLI/plugin/MCP/config 接线或运行入口；本片只新增/修改允许模块、合同、测试、证据与回执，未改任何入口或真实配置。
- 未验证任何真实项目的迁移、备份/清理、外部恢复、跨机恢复或数据保全；合同中的迁移/恢复步骤是待审设计，本次无执行或证明。
- E1 编译链问题未解决：仍为 BLOCKED，三项编译阻塞与分批停止点只写入合同，不表示已修复或绕过；后续固定布局生效与生产使用未获证明。
- 历史中间源码快照未逐一留摘要，manifest 对相关早期日志的受测源摘要明确记为 unavailable，未将最终摘要倒填；原始日志内容保留，详见 manifest.json。

## 自决记录

- 决定：C7 临时副本只复制 S 已跟踪文件加本片允许路径，而不是复制整个工作树；理由：首轮全量并发时其它测试在共享 cwd 产生的 `.scratch` 不应作为本片基线，且不得改共享测试 runner；影响：仍逐字节验证排除本片新增物即还原 S，修复后定向 8/8 与全量 1222/1222 通过，首败日志保留。
- 决定：最终 `npm run check` 用 run_code 外层 360000 ms 上限重跑同一未改源码；理由：先前 120000 ms 外层超时只是中断 harness，命令没有完整退出码；影响：完整结果以退出 0 的 full-check-03 记录，超时中断日志亦原样保留，未删减测试。
- 决定：原始日志原样入库，不清理其中 Node 输出尾随空格；理由：任务要求保留首败与全部复跑原始记录；影响：`git diff --cached --check` 对日志尾随空格及若干 Markdown/合同 EOF 空行退出 2，如实记录并请 lead 复核，不把它写成通过。
- 决定：回执与证据清单不写入最终 HEAD/check-return 原始输出，只有内容提交 C 绑定在 `verified_against`；理由：避免回填导致循环摘要并使最终复核可独立留存；影响：最终 HEAD、回执 blob、清单核验和 check-return 输出在完成回复中交 lead 外部留存。

## 需要人工复核

- 请 lead/独立审查复核合同是否完整、准确表达 C1 要求与 E1 三项阻塞，不对已接线或已生效作推断；本 builder 不自审也不运行正式 gate。
- 请复核 `git diff --cached --check` 退出 2 的空白告警是否可接受：原始失败日志的尾随空白保留，以及部分 Markdown/合同的多余 EOF 空行；路径白名单与内容摘要不受影响。
- 请复核 C7 只修测试临时副本捕获方式、未改断言与 runner 的判断；对照 `full-check-01.log` 首败和 `full-check-03.log` 全绿，并注意 `full-check-02` 是外层超时没有退出码。
- 请复核 manifest 中对早期历史日志无法回溯的中间源码摘要采用 `unavailable`、而对最终源码与 later green logs 记录实际摘要的做法，不将历史摘要误当最终。
- 最终 HEAD 上请复核相对 S 的 25 项（24 内容 + 本回执）全在白名单、S 为严格祖先、逐提交/总差异无越界、工作树及暂存区干净、HEAD 回执与文件字节一致，并留存最终 check-return 和只读清单复算输出；真实运行接入、迁移、外部恢复与 E1 另案审查。

## 经验系统交付检查

- 采用：无（无候选注入）。
- 未采用及理由：无候选可采纳——operator 无候选；project 无候选；kit unavailable（不能称三源全无）。
- 新增：无新增经验/知识/规则。

## 本次发现

无新增

## 需要决定

无
