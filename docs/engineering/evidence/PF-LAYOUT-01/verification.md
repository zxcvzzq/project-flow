# PF-LAYOUT-01 / C7–C8 — 先红后绿、原始日志与只读边界

执行者：DSH subagent `layout01-builder`（父会话 `lead`；运行模型 `deepseek-flash`；暴露的会话 ID `e85ed0fe-7bcd-499f-8eee-befaf1b73208`，profile `desktop`）。未调用外部执行器，未写 `agent-runs.jsonl`。时间窗口：2026-12-19 09:58–10:30 +08:00。工具链：node v24.14.1、npm 11.11.0、git 2.34.0、macOS 27.2.1。

隔离仓 `/private/tmp/pf-layout-01.xK9dbP/repo`，分支 `layout/pf-layout-01-setup`。所有命令使用仓外隔离 HOME/FLOW_HOME/TMPDIR/XDG_CACHE_HOME/npm cache，位于 `/private/tmp/pf-layout-01.xK9dbP/tmp-layout01-builder/`。未使用提权、未请求权限扩大、未改真实配置、未访问远端。

## 冻结基线

启动时从外部签发记录核验并始终使用字面量 `S=fe9446e924012c45ef198c2519c08fdb071712c9`；S 的原提交为 I=`1a682b60a2e49841a7cb8d91f397b1dea0b154f6`，S 是 I 的后代。启动时 `HEAD=S`、分支正确、`git status --porcelain -uall` 为空，签发与原件摘要通过自检。后续命令没有用 HEAD 或 `--last` 代替 S 作为基线。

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
| `logs/typecheck-04.log` | `npm run typecheck` | 0 | 最终源码类型检查无诊断。 |
| `logs/targeted-green-04.log` | `node --test tests/fixed-layout.test.ts` | 0 | 修正 C7 测试隔离后 8 / pass 8 / fail 0；duration_ms 4766.102792。 |
| `logs/full-check-01.log` | `npm run check`（typecheck 后全量 `node --test tests/*.test.ts`） | 1 | tests 1222 / pass 1221 / fail 1 / cancelled 0 / skipped 0；唯一失败为本片 C7 拷贝进其他并发测试产生的工作区外 `.scratch/gate01b/test.*`，非基线既有失败。 |
| `logs/full-check-02-interrupted-harness-timeout.log` | `npm run check` | 未捕获进程退出码 | run_code 外层 120000 ms 截止中断；已捕获部分 tests 1190 / pass 1189 / fail 0 / cancelled 1，project-status.test.ts pending。此日志是执行超时，不记录为产品通过或失败，也不删减用例。 |
| `logs/full-check-03.log` | `npm run check`（外层超时提高到 360000 ms） | 0 | typecheck 通过；tests 1222 / pass 1222 / fail 0 / cancelled 0 / skipped 0；duration_ms 122707.835042。 |
| `logs/docs-check-02.log` | `npm run docs:check`（全部证据写入后） | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0）。 |

早先 `typecheck-01..04.log` 的工具调用已观察到退出码，随后只把真实观察到的 `[exit code: N]` 标记补到对应日志末尾，不修改原有诊断正文；保留该说明以便审计。`full-check-02` 日志载明中断原因，未伪造退出码。每次复跑均保留，失败的 `targeted-green-01/02` 未当作通过。

## C7 首败与修复（真实原因、未弱化）

首次全量运行唯一失败：`C7 independent temp restore: removing only this slice leaves baseline S byte-identical`，deepStrictEqual 实际多出许多 `.scratch/gate01b/test.*` 未跟踪文件。根因是 C7 用 `cpSync(repoRoot, copyDir)` 复制了整个工作树，而 baseline 全量测试并发在共享 cwd 生成临时 `.scratch`，其非本片产物被复制到副本；C7 单独定向运行时为绿，证明是测试复制范围缺陷而实现删除逻辑没问题。

修复只在测试的临时副本捕获方式：用 `git ls-tree -r -z --name-only S` 列出 S 的每个已跟踪文件，从工作树复制这些 S 基线对象；再加本片五个允许路径（若存在）。在临时副本中只删除合同、模块、测试、回执与证据目录，随后以 `git archive S` 解出的独立基线的全部文件和字节做 deepStrictEqual。这样既验证排除本片新增物后可逐字节还原 S，也不会把共享运行中别的测试临时物当成本片基线或改写它们。未跳过、删除、弱化任何断言或现有测试。首败日志 `full-check-01.log` 原样保留，修复后 targeted-green-04 与 full-check-03 为绿。

## 独立临时副本还原（C7 第二半）

C7 通过 `node:test` 的临时目录内副本执行还原审计，从未在实仓 reset/clean/checkout。`git archive S` 导出的基线与仅去掉五项写集后的副本进行键集合与各文件字节比较，断言相同且本片新增不存在。实仓中原有未提交物始终只有本片允许路径（manifest 未生成前的检查：git diff 为空因为文件均 untracked，`git ls-files --others --exclude-standard` 仅列合同/模块/测试/证据；无入口、配置、runner、task/book/输入修改）。

## 相对 S 的写集与提交前核对

提交前只读核对（2026-12-19 10:26 左右）：`git branch --show-current` → `layout/pf-layout-01-setup`；`git rev-parse HEAD` → S；`git merge-base --is-ancestor S HEAD` → 0；`git diff --name-only S` 为空（当时全部为本片未跟踪新文件）；`git diff --cached --name-only` 为空；`git ls-files --others --exclude-standard` 仅 `src/core/fixed-layout.ts`、`tests/fixed-layout.test.ts`、`docs/engineering/plans/PF-FIXED-LAYOUT.md`、`docs/engineering/evidence/PF-LAYOUT-01/**`；无其它未跟踪变化。正式内容提交前按显式五个写集路径暂存全部后，`git diff --cached --name-only` 仅列 24 个允许的内容路径（三项代码/合同、20 项证据、回执当时尚未创建）；`git ls-files --others --exclude-standard` 为空，确认无遗漏的未跟踪内容；`git diff --cached --check` 退出 2，仅为原样保留的日志中含 Node 测试输出自带尾随空格及新建 Markdown/合同末尾空行，未发现路径越界、冲突标记或新增物其它空白错误，不裁剪原始日志。未运行 gate、未 push、未 merge。最终提交与 `check-return --base=S` 的原始输出由 lead 仓外留存，清单不循环回填这些最终事实。

## C8 证据清单与复核方式

`manifest.json` 在最终证据定稿后按普通文件逐件重算：排除清单自身，列普通文件相对路径（相对仓库根）、字节大小、SHA-256、实际执行者、时间、命令、目标基线、受测源文件摘要。六份 Markdown（registry/paths/negative/worktrees/isolation/verification）与 logs 目录每份原始日志都纳入。生成脚本只在内存读文件并写清单，不跟随符号链接；另一次独立只读核对枚举 `docs/engineering/evidence/PF-LAYOUT-01`，拒符号链接、绝对/父段/越界路径，检查漏项、额外项、大小/SHA 不符。本清单不包含自身；自身 SHA-256 由最终回执记录，最终 check-return 和清单核验记录在仓库外给 lead。

初始骨架/中间版本不是最终源；各日志在 manifest 中各自记录可证源摘要与阶段，不从当前源码反推历史。最终源码摘要见回执：合同 `7b099ee1a0413ec33fad512686ea090ee085dfa876b01bcc26f856635301e7b4`；模块 `78cc5d3190d6389a9c14f13807e2f0254ec50152845ad2b8f8bf68113ab34c3f`；测试 `d93b732138699a6247c5ec6aad520a9159e7755a3d3def8ffbe2a90e71307bc1`。

## 暂存后空白复核

暂存后 `git diff --cached --check` 如实退出 2；警告逐条为：`logs/first-red.log`、`logs/full-check-01.log`、`logs/targeted-green-01.log`、`logs/targeted-green-02.log` 中 Node 失败输出自带的空行/尾随空格；`isolation.md`、`negative.md`、`paths.md`、`registry.md`、`worktrees.md` 与合同 `PF-FIXED-LAYOUT.md` 的 `new blank line at EOF`。原始日志为证据不改写；Markdown 的末尾空行无逻辑内容。模块、测试、manifest.json 与 verification.md 未被此检查报告。此结果不作为通过声明；其退出码和原因保留在回执验证证据。
