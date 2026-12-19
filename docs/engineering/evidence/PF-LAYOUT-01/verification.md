# PF-LAYOUT-01 / C7–C8 — 先红后绿、原始日志与只读边界

执行者：DSH subagent `layout01-builder`（父会话 `lead`；运行模型 `deepseek-flash`；暴露的会话 ID `e85ed0fe-7bcd-499f-8eee-befaf1b73208`，profile `desktop`）。未调用外部执行器，未写 `agent-runs.jsonl`。时间窗口：2026-12-19 09:58 至本轮 F-01 收尾 +08:00。工具链：node v24.14.1、npm 11.11.0、git 2.34.0、macOS 27.2.1。

隔离仓 `/private/tmp/pf-layout-01.xK9dbP/repo`，分支 `layout/pf-layout-01-setup`。所有命令使用仓外隔离 HOME/FLOW_HOME/TMPDIR/XDG_CACHE_HOME/npm cache，位于 `/private/tmp/pf-layout-01.xK9dbP/tmp-layout01-builder/`。未使用提权、未请求权限扩大、未改真实配置、未访问远端。

## 冻结基线

启动时从外部签发记录核验并始终使用字面量 `S=fe9446e924012c45ef198c2519c08fdb071712c9`；S 的原提交为 I=`1a682b60a2e49841a7cb8d91f397b1dea0b154f6`，S 是 I 的后代。启动时 `HEAD=S`、分支正确、`git status --porcelain -uall` 为空，签发与原件摘要通过自检。后续命令没有用 HEAD 或 `--last` 代替 S 作为基线。首轮交付保留旧内容提交 `78063b6129b8f1b4a86dca80e17f0e291181439d` 与旧回执提交 `a7707835a8e4de3a854728eccde502ca3ed38043`；F-01 在此历史之上继续提交，未改写旧提交或旧日志。

## 原始日志时间线（全部原字节保留）

| 日志（相对证据目录） | 实际命令 | 退出码 | 关键结果 |
|---|---|---:|---|
| `logs/first-red.log` | `node --test tests/fixed-layout.test.ts`（初始骨架） | 1 | tests 8 / pass 1 / fail 7；C1–C6 行为断言失败，C7 通过。首个 C1 实际值 `PF-LAYOUT-01 registry is not implemented yet.` 与期望 schemaVersion 不符；不是加载失败。 |
| `logs/typecheck-01.log` | `npm run typecheck` | 1 | TS6133 未用 `statSync`；TS2339 `.kind` 不在 `LayoutRegistryEntry`；TS2322 `null` 不能赋给 `string \| undefined`。 |
| `logs/targeted-green-01.log` | `node --test tests/fixed-layout.test.ts` | 1 | 8 / pass 3 / fail 5；C1 schemaStatus、C2 缺失 `kit` 角色分类、C3 evidence ext 校验、C4 linked 身份、C5 错误契约仍有差异。 |
| `logs/targeted-green-02.log` | `node --test tests/fixed-layout.test.ts` | 1 | 8 / pass 5 / fail 3；C2 cross-root W 仍被接受；C3 非法 evidence ext 的 reason 应 unknown；另 C1 元数据差异（后续修正）。 |
| `logs/targeted-green-03.log` | `node --test tests/fixed-layout.test.ts` | 0 | 8 / pass 8 / fail 0；duration_ms 4731.446166。 |
| `logs/typecheck-02.log`、`logs/typecheck-03.log` | `npm run typecheck` 两次 | 0 | 各输出 tsc --noEmit 无诊断。 |
| `logs/docs-check-01.log` | `npm run docs:check` | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0）。 |
| `logs/typecheck-04.log` | `npm run typecheck` | 0 | 首轮 C7 隔离修复后的源码类型检查无诊断。 |
| `logs/targeted-green-04.log` | `node --test tests/fixed-layout.test.ts` | 0 | 首轮修正 C7 测试隔离后 8 / pass 8 / fail 0；duration_ms 4766.102792。 |
| `logs/full-check-01.log` | `npm run check`（typecheck 后全量 `node --test tests/*.test.ts`） | 1 | tests 1222 / pass 1221 / fail 1 / cancelled 0 / skipped 0；唯一失败为本片 C7 拷贝进其他并发测试产生的 `.scratch/gate01b/test.*`，非基线既有失败。 |
| `logs/full-check-02-interrupted-harness-timeout.log` | `npm run check` | 未捕获进程退出码 | run_code 外层 120000 ms 截止中断；已捕获部分 tests 1190 / pass 1189 / fail 0 / cancelled 1，project-status.test.ts pending。此日志是执行超时，不记录为产品通过或失败，也不删减用例。 |
| `logs/full-check-03.log` | `npm run check`（首轮，外层超时提高到 360000 ms） | 0 | typecheck 通过；tests 1222 / pass 1222 / fail 0 / cancelled 0 / skipped 0；duration_ms 122707.835042。 |
| `logs/docs-check-02.log` | `npm run docs:check`（首轮证据写入后） | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0）。 |
| `logs/f01-targeted-red-01.log` | `node --test tests/fixed-layout.test.ts`（F-01 新增第九项） | 1 | tests 9 / pass 8 / fail 1；唯一失败为新增缺斜线零尝试号：实际 `unknown`，期望 `invalid`。 |
| `logs/f01-targeted-green-01.log` | 同定向命令（首次分类原因分离，名字为当时预留标签，原始内容实际为红） | 1 | tests 9 / pass 8 / fail 1；旧分类测试的 `.MD` 扩展名由期望 unknown 变为 invalid，说明不能无条件提升。 |
| `logs/f01-typecheck-green-01.log` | `npm run typecheck`（首次宽点号守卫中间稿） | 0 | 中间稿 `tsc --noEmit` 无诊断；非最终源码，见下。 |
| `logs/f01-targeted-green-02.log` | `node --test tests/fixed-layout.test.ts`（临时全局点号守卫） | 0 | 9/9；此中间稿被 lead 指出仍把点号非法 worktrees/tmp 值降成 unknown，已弃用，仅保留迭代证据。 |
| `logs/f01-full-check-green-01.log` | `npm run check`（临时全局点号守卫） | 0 | tests 1223 / pass 1223；全量通过也不代表规则正确，lead 复核拒绝该宽豁免，未作为最终依据。 |
| `logs/f01-targeted-red-02.log` | `node --test tests/fixed-layout.test.ts`（加入三个点号非法组合后、尚未收窄前） | 1 | tests 9 / pass 8 / fail 1；首个新组合 `.pf/worktrees/r-1/a.b` 实际 `unknown`，期望 `invalid/INVALID_PARAM_VALUE`。 |
| `logs/f01-targeted-green-03.log` | `node --test tests/fixed-layout.test.ts`（收窄至 task-evidence 模板） | 0 | tests 9 / pass 9 / fail 0 / cancelled 0 / skipped 0；duration_ms 4304.964667。 |
| `logs/f01-typecheck-green-02.log` | `npm run typecheck`（最终窄规则） | 0 | `tsc --noEmit` 无诊断。 |
| `logs/f01-full-check-green-02.log` | `npm run check`（最终窄规则，外层 300000 ms 预算） | 0 | typecheck 通过；tests 1223 / pass 1223 / fail 0 / cancelled 0 / skipped 0；duration_ms 123287.77075。 |
| `logs/f01-docs-check-green-01.log` | `npm run docs:check`（F-01 最终文档） | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0）。 |

早先 `typecheck-01..04.log` 的工具调用已观察到退出码，随后只把真实观察到的 `[exit code: N]` 标记补到对应日志末尾，不修改原有诊断正文；保留该说明以便审计。`full-check-02` 日志载明中断原因，未伪造退出码。每次复跑均保留；失败的旧 `targeted-green-01/02`、中间的 `f01-targeted-green-01` 实红稿以及被 lead 拒绝的宽守卫稿均未当作最终通过。

## C7 首轮首败与修复（真实原因、未弱化）

首次全量运行唯一失败：`C7 independent temp restore: removing only this slice leaves baseline S byte-identical`，deepStrictEqual 实际多出许多 `.scratch/gate01b/test.*` 未跟踪文件。根因是 C7 用 `cpSync(repoRoot, copyDir)` 复制了整个工作树，而 baseline 全量测试并发在共享 cwd 生成临时 `.scratch`，其非本片产物被复制到副本；C7 单独定向运行时为绿，证明是测试复制范围缺陷而实现删除逻辑没问题。

修复只在测试的临时副本捕获方式：用 `git ls-tree -r -z --name-only S` 列出 S 的每个已跟踪文件，从工作树复制这些 S 基线对象；再加本片五个允许路径（若存在）。在临时副本中只删除合同、模块、测试、回执与证据目录，随后以 `git archive S` 解出的独立基线的全部文件和字节做 deepStrictEqual。这样既验证排除本片新增物后可逐字节还原 S，也不会把共享运行中别的测试临时物当成本片基线或改写它们。未跳过、删除、弱化任何断言或现有测试。首败日志 `full-check-01.log` 原样保留，修复后 `targeted-green-04`、`full-check-03` 为首轮的绿。

## F-01 复核修复：原因优先级与模板特定文件形状歧义

Lead 复核首轮交付指出：匹配目录模板但缺尾斜线时，分类先因缺斜线返回 `MISSING_TRAILING_SLASH`（或后续降为 unknown），会掩盖同一路径里的非法槽值和保留名。先加只断言行为的第九项测试并留 `f01-targeted-red-01.log` 首红，再把分类的 `firstInvalid` 与 `firstMissingSlash` 分开记录：重复槽矛盾、槽校验失败和保留名冲突进入 `firstInvalid`；仅形状合法但缺目录斜线进入 `firstMissingSlash`；最终优先级为 `firstInvalid` → `MISSING_TRAILING_SLASH` → `UNKNOWN_PATH`。静态目录仍保留原提前返回的 `MISSING_TRAILING_SLASH`；赢家/歧义在两候选之后处理。最终代码在 `src/core/fixed-layout.ts:3009–3085`，第九项在 `tests/fixed-layout.test.ts:523–549`，原有八项测试未改。

第一次分离把 `.MD` 等旧分类测试由 unknown 变成 invalid，说明不能把 `.pf` 下所有宽目录通配符都当文件；随后临时用全局“带点即不记 invalid”的守卫让新旧九项全绿（`f01-targeted-green-02.log`、`f01-full-check-green-01.log`），但 lead message m00672 只读探测指出 `.pf/worktrees/r-1/a.b`、`r-1/2.5`、`.pf/tmp/r-1/a.b` 仍错误 unknown。按指示向同一第九项加三个组合回归，`f01-targeted-red-02.log` 留新红；然后把抑制范围仅限到 `template.entry.id === 'task-evidence'` 且缺目录斜线的带点、无斜线段：`missingDirectorySlash && template.entry.id === 'task-evidence' && /\.[^/]+$/u.test(body)`。理由是只有任务证据的宽泛目录通配符与该目录无斜线的文件形状共享命名空间；无日期 evidence、坏扩展名 `.MD` 等未登记文件不能确定是非法 taskId 目录，只能 unknown。worktrees/tmp 无文件兄弟歧义，点号非法值一律 INVALID_PARAM_VALUE；有斜线的 task-evidence 点号非法 taskId 也仍 invalid。该条件只控制是否记录目录候选的 invalid 优先级，不解析、不归一化、不扩大可解析路径集合。最终绿见 targeted-green-03、typecheck-green-02、full-check-green-02、docs-check-green-01；被拒绝的宽守卫中间日志保留以呈现真实迭代，不冒充最终证据。

## 独立临时副本还原（C7 第二半）

C7 通过 `node:test` 的临时目录内副本执行还原审计，从未在实仓 reset/clean/checkout。`git archive S` 导出的基线与仅去掉五项写集后的副本进行键集合与各文件字节比较，断言相同且本片新增不存在。修复后的 C7 在最终 `f01-targeted-green-03.log` 与 `f01-full-check-green-02.log` 实跑通过。

## 相对 S 的写集与暂存前实况

首轮两提交已保留（内容 `78063b61…`，回执 `a7707835…`）；本轮 F-01 在同一隔离分支仅改 `src/core/fixed-layout.ts`、`tests/fixed-layout.test.ts`、两份证据 Markdown（negative/verification）、追加原始日志、重算 `manifest.json`，并更新回执。汇总相对 S 的改动仅为任务五个 allowed_paths；没有改入口、runner、配置、任务包、回执外的任务书、输入或历史日志。最终内容/回执提交由 `verified_against` 绑定内容提交，最终 HEAD、逐提交与总差异白名单、干净状态和字面量 S 的 `check-return` 原始输出交 lead 仓外留存；不以最终运行时输出回填造成摘要循环。未运行 gate、未 push、未 merge。

## C8 证据清单与复核方式

`manifest.json` 在最终证据定稿后按普通文件逐件重算：排除清单自身，列普通文件相对路径（相对仓库根）、字节大小、SHA-256、实际执行者、时间、命令、目标基线、受测源文件摘要。六份 Markdown（registry/paths/negative/worktrees/isolation/verification）与 logs 目录每份原始日志都纳入，包括 F-01 红/绿/被拒中间稿与最终 docs:check；总计 30 项 = 6 Markdown + 24 原始日志。生成脚本只在内存读文件并写清单，不跟随符号链接；另一次独立只读核对枚举证据目录，拒符号链接、绝对/父段/越界路径，检查漏项、额外项、大小/SHA 不符。本清单不包含自身；自身 SHA-256 由最终回执记录，最终 check-return 和清单核验记录在仓库外给 lead。

首轮历史中间源码的摘要按当时实际记录保留 `unavailable`，不反推；F-01 的中间稿同样未在改写前取摘要，清单对其如实记 unavailable。最终 F-01 源码摘要：合同仍为 `7b099ee1a0413ec33fad512686ea090ee085dfa876b01bcc26f856635301e7b4`（66,437 字节）；模块 `53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a`（120,533 字节）；测试 `8e271525de24c51847e76001c96b2c6e60a0f0c829d47152bc526cee70cd5ac1`（50,247 字节）。最终受测证据仅用 narrow 版本的 `logs/f01-targeted-green-03.log`、`logs/f01-typecheck-green-02.log`、`logs/f01-full-check-green-02.log`、`logs/f01-docs-check-green-01.log`，manifest 将对应记录绑定到这些摘要和阶段。

## 暂存后空白复核

历史首轮 `git diff --cached --check` 曾退出 2，警告为原始失败日志输出自带尾随空格/空行及若干 Markdown/合同 EOF 空行。本轮所有历史日志原字节不裁剪，新增原始日志同样保留 Node 输出原样；若最终暂存检查仍报告空白，将以其实际退出码记录在回执和给 lead 的仓外输出，不声称通过。
