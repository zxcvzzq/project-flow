# PF-C2-EVIDENCE-SINK-01 — 验证实录

- 角色：唯一获权 builder 的自测实录；不是独立审计、gate、验收、正式 C2/C7 或发布。
- 工作根（下文 `$ROOT`）：`/private/tmp/pf-c2-evidence.ve8Mmy`。隔离交付仓 `$ROOT/repo`；验证副本 `$ROOT/verify/repo`；仓外辅助 `$ROOT/builder-work`、`$ROOT/builder-logs`、`$ROOT/verify-env`。
- 本文只记最终受测字节上的实际结果；逐例刺激/预期/实测/边界见 [matrix.md](matrix.md)。

## 1. 开始前基线核对

- 任务书实施合同：`docs/engineering/tasks/任务书-PF-C2-EVIDENCE-SINK-01.md`；任务包：`docs/engineering/tasks/PF-C2-EVIDENCE-SINK-01.task.json`。我作为 `c2-evidence-sink-builder`（builder）阅读并遵守 `project-flow-builder` skill；未修改任务包、任务书、模板、旧证据、账本、配置或入口。
- 交付仓开始状态：分支 `layout/pf-c2-evidence-sink-01-setup`，HEAD=`88d7f2c0396aadd59597f57cde2b370249ee6514`（S）；除预置忽略的 `node_modules` 符号链接外干净。
- 原始 SHA-256（只读 pinned 输入）：任务包 `106a837dccd53f904040499bc0cda4d1738580eaa837c98c5064a38498fb4e57`；任务书 `c055409a764cd1b02df156076eb03cf69f66b5326183b295591fd57282961ae3`。
- 五个白名单路径开始时均不存在；先只把测试（随后受测实现）作 untracked 同步进 `$ROOT/verify/repo`，验证副本 detached 于 S 且 `git remote -v` 为空（无 origin），从未在副本提交。交付仓仅新增白名单文件；仓内无任何运行日志、数据库或凭证。
- 预置依赖由 `node_modules` 本地符号链接提供；未新增/安装/更新依赖，未改共享配置。

## 2. 平台、文件系统与验证环境

- 平台：`Darwin 27.2.0 arm64`（macOS 27.2.1，Build 26B131）；Node `v24.14.1`；npm `11.11.0`；有效 uid `501`。
- 文件系统：`mount` 报告 `/` 为 APFS（`sealed, local, read-only, journaled`）；`df -P "$ROOT/verify-env/tmp"` 指向 `/dev/disk3s5` 挂载于 `/System/Volumes/Data`，`diskutil info` 报 `File System Personality: APFS`、`Type (Bundle): apfs`。夹具实际根是 `realpathSync(TMPDIR)`=`$ROOT/verify-env/tmp`。
- 运行测试/CLI 的私有环境（自建、未用真实 HOME/FLOW_HOME）：

```text
HOME=$ROOT/verify-env/home
FLOW_HOME=$ROOT/verify-env/flow-home
XDG_CACHE_HOME=$ROOT/verify-env/xdg-cache
XDG_CONFIG_HOME=$ROOT/verify-env/xdg-config
XDG_DATA_HOME=$ROOT/verify-env/xdg-data
TMPDIR=$ROOT/verify-env/tmp
npm_config_cache=$ROOT/verify-env/npm-cache
GIT_CONFIG_GLOBAL=$ROOT/verify-env/empty.gitconfig
GIT_CONFIG_NOSYSTEM=1
PATH="$PATH"
```

- 测试在隔离 TMPDIR 下用 `pf-c2-sink-` 前缀自建目录，`after` 清理；完整运行后 `find "$ROOT/verify-env/tmp" -maxdepth 1 -name "pf-c2-sink-*" | wc -l` 为 `0`。测试只在自身进程内包装/恢复 fs 方法（`finally` 复原），没有生产代码混入测试钩子。
- 全过程只读主仓 `/Applications/My_everything/dsh/project-flow` 及真实项目/生产/真实交易/共享配置/原件/依赖；无联网、模型、真实会话、Docker、推送、合入或历史改写。

## 3. 首红与中途修订实录（红不冒充绿）

| 阶段 | 日志（`$ROOT/builder-logs/`） | 结果 | 事实与用途 |
| --- | --- | --- | --- |
| 首红：只有测试、模块不存在 | `01-red-module-missing.log` | exit 1；tests 1 / pass 0 / fail 1 | 真实加载失败：`Error [ERR_MODULE_NOT_FOUND]: Cannot find module '$ROOT/verify/repo/src/core/completion-evidence-sink.ts'`（日志中为绝对路径）。确认测试先跑且依赖待实现模块。 |
| 行为红：最小未完成实现（仅导出 no-op 工厂） | `02-red-incomplete-behavior.log` | exit 1；tests 20 / pass 1 / fail 19 | 唯一通过的是冷导入零业务副作用；其余 19 条落在真实行为断言，例如期望创建/追加后读回却 `Error: ENOENT: no such file or directory, open '…/private/completion-evidence.jsonl'`，以及期望同步受控拒绝却未抛/未停写。并非仅语法/环境错；随后才写最小完整实现。 |
| 中途 typecheck 失败（修订前） | `06-typecheck-initial-fail.log`、`10-final-04-typecheck-initial-fail.log`、`10-final-06-full-check-initial-fail.log` | 非绿；仅作修订史 | 错误原文包括 `src/core/completion-evidence-sink.ts(145,15): error TS2722: Cannot invoke an object which is possibly 'undefined'`、`error TS18048: 'process.getuid' is possibly 'undefined'`、`tests/completion-evidence-sink.test.ts(648,16): error TS2358: The left-hand side of an 'instanceof' expression must be of type 'any', an object type or a type parameter.`，及 `src/core/completion-evidence-sink.ts(199,35): error TS2345: Argument of type 'number | undefined' is not assignable to parameter of type 'number'`。修正为检查后绑定 `ownerUid: number`、按实际同步返回断言 `typeof rc5Result === "undefined"`；未放宽行为判据。 |
| 中途前台全量被工具超时打断 | `10-final-06-full-check-aborted-by-timeout.log` | 未完成，不作通过证据 | 前台 `run_code` 120s 超时中断了全量运行；该次只留仓外诊断日志，不把其中的部分/取消计数当作最终结果。随后用受管后台作业完整重跑，等其结束后才取最终退出码。 |
| 最终 green | `10-final-01` … `10-final-06`（见 §4） | 全部 exit 0 | 受测字节与最终交付两件逐字节相同；实际通过计数见下表。 |

调试期间只修过测试自身测量问题：快照读回经公开 `fs.closeSync` 且 fd 号复用，使开放失败子例的 `closeCalls` 误计，现仅在 `recording` 受测调用窗口计数；C6 的导入正则曾匹配到测试自身的正则字面量，改为只匹配实际 `from` 说明符。另修过计数辅助递归自触发。未删除故障注入、未弱化受测行为断言。

## 4. C7 最终必测命令实录

以下六条按任务书 §5.3 顺序在 `$ROOT/verify/repo` 用 §2 私有环境实际运行。受测实现/测试同步进验证副本后未再改动；日志及退出码存 `$ROOT/builder-logs/`（不提交）。

| # | 命令 | 退出码 | 通过/失败/取消/跳过/待办（关键输出） | 日志 |
| --- | --- | --- | --- | --- |
| 1 | `node --test tests/completion-evidence-sink.test.ts` | 0 | tests 20 / pass 20 / fail 0 / cancelled 0 / skipped 0 / todo 0 | `10-final-01-directed.log` |
| 2 | `(umask 077 && node --test tests/completion-evidence-sink.test.ts)` | 0 | tests 20 / pass 20 / fail 0 / cancelled 0 / skipped 0 / todo 0（均在 umask 077 下） | `10-final-02-directed-umask077.log` |
| 3 | `node --test tests/role-session.test.ts tests/role-session-ledger.test.ts tests/role-session-resume-port.test.ts` | 0 | tests 20 / pass 20 / fail 0 / cancelled 0 / skipped 0 / todo 0（三份既有回归合并） | `10-final-03-role-session.log` |
| 4 | `npm run typecheck` | 0 | `tsc --noEmit`，无诊断错误 | `10-final-04-typecheck.log` |
| 5 | `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` | `10-final-05-docs-check.log` |
| 6 | `npm run check` | 0 | `tsc --noEmit` 后 `npm test` 全量；tests 1540 / pass 1540 / fail 0 / cancelled 0 / skipped 0 / todo 0；`duration_ms 241354.973459`（约 4 分 1 秒） | `10-final-06-full-check.log`；退出码另存 `10-final-06-full-check.exit` 内容 `0` |

第 6 条由受管后台作业 `bash-548fdbc32fc94553` 跑完并收取完成状态 `completed`；`.exit` 为 `0`，未在完成前宣告通过，也未留后台作业。最终六条实际全绿，无失败/取消/跳过/待办。第 3 条只运行任务书点名的三份既有测试；第 6 条把新定向测试纳入全量。

## 5. 最终受测字节、同步比对与原始 SHA-256

`$ROOT/repo`（最终交付侧）与 `$ROOT/verify/repo`（验证副本）的受测两件在最终运行前后逐字节相同：`cmp -s` 两件均返回 0（日志 `11-pre-freeze-facts.log` 记 `IMPL_IDENTICAL`、`TEST_IDENTICAL`）。验证副本只有这两件 untracked 同步，未提交。

| 受测件（仓内相对路径） | 字节长度 | `shasum -a 256` 原始 SHA-256 | 验证副本比对 |
| --- | ---: | --- | --- |
| `src/core/completion-evidence-sink.ts` | 9542 | `0bff9bd20747bea633cb0392c51e97af2fd566447ab67060d73c0d92c9c0da28` | 同长同 SHA-256；`cmp` 0 |
| `tests/completion-evidence-sink.test.ts` | 72161 | `f5e40d917a709a0565a2ca9bb39928ac24e1144f075b893cb1dc3df34c4d1bc1` | 同长同 SHA-256；`cmp` 0 |

证据文档 [matrix.md](matrix.md)、本文件与回执的最终字节长度/SHA-256、D/F 提交 OID 与 tree 在提交后记录于回执/最终报告及仓外日志；文档不改变受测源码字节。本文件在 D 冻结前写成，不虚报之后的提交或 §5.6 自查结果（那些由 F 后仓外日志与回执/最终报告给出）。

## 6. 旧入口、默认关闭与导入闭包检查

- 在基线 S 上只读搜索符号 `completion-evidence-sink|createCompletionEvidenceSink|CompletionEvidence`：追踪文件命中仅任务包与任务书两份授权输入（`git grep -l ... 88d7f2c...`）；排除这两份作者输入后 `NO_HITS_AT_S_OUTSIDE_TASK_AUTHORING`。`src/cli.ts`、`plugin/mcp-server.mjs`、`package.json`、配置/脚本/其他现有源码均未命中或改动，证明本交付默认关闭且未接线，而不是运行期开关。
- 交付仓新增实现是独立模块，唯一运行时导出 `createCompletionEvidenceSink`（另仅 TypeScript 类型 `CompletionEvidence`）；实现静态导入恰为 Node 内置 `node:fs`、`node:path`、`node:util/types`（无默认路径/env/随机/外部命令/网络/计时器/控制台）。测试只导入 Node 内置 `node:assert/strict`、`node:fs`、`node:module`、`node:os`、`node:path`、`node:test`、`node:url` 与待测模块。C6 源码面断言与 C1 运行面冷导入/赋值在上表对应 T1–T3、T20 实际通过。
- D 仅新增白名单前四普通文件，F 仅新增回执；不改既有入口/模板/旧证据/账本/配置。提交后自查记录在仓外日志 `12-diff-check.log`、`13-diff-names.log`、`14-status.log`、`15-check-return.log`、`16-final-tree-hashes.log`（实际结果见最终报告与回执），本文件不预填提交 OID。

## 7. 未验证与不做项（边界与残余风险）

- **同步阻塞且不接线**：实现按合同同步在一次调用内 `writeSync`→`fsyncSync`→`closeSync` 后返回；会阻塞调用者事件循环。未做异步化/队列/工作线程，未测慢盘尾延迟/SLO 或真实服务吞吐；没有调用/修改 rc.5 适配器，仅独立类型与行为验证可赋值。
- **单写者信任与并发**：没有跨进程/多实例文件锁、租约或串行协调；O_APPEND 与尾校验/长度检查不构成对并发写者的原子事务。只测列出的故障与一个离散换目标窗口；lstat/open/fstat/read/write 之间仍存在 TOCTOU 窗口，无法证明抵御有权限的并发恶意进程。只检查目标目录自身 canonical/属主/0700，未逐级认证祖先目录或 ACL/xattr；进程若被注入/以更高权限运行不在防护内。
- **持久性与残留**：每次 `fsyncSync` 成功不等于硬件/卷承诺断电持久；未 fsync 父目录、未做崩溃恢复、掉电、实际 ENOSPC/EIO、磁盘满、文件系统损坏或内核级故障注入。测试在自身进程内包装 `node:fs` 默认导出并调用 `syncBuiltinESMExports` 传播到产物具名导入，以用户态同步 API 故障注入模拟失败；只证明测试列出的调用点停写/脱敏/残留，不保证其他 Node 版本或内核下每种 errno 时序。失败后可能残留完整新行（fsync/close 报错时）或部分行/0 字节文件（短写/fstat/create 失败时）；实现按合同不重试、不补写、不截断、不删除、不回滚，需外部人工/运维流程判断残留；本任务未做清理工具。
- **校验能力**：仅接受精确 `requestModel: "deepseek-v4-flash"`、`completionStatus: "validated-stream-terminal"` 与 64 位小写十六进制摘要；不验证内容真实性、不做 HMAC/签名/密钥保护；日志按调用者 uid 可读（目录 0700/文件 0600），root/同 uid 进程可读改。只验证尾行规范，不检测更早历史行的篡改/来源；重复观察不去重，无幂等/顺序/唯一 ID。合成记录/摘要只证明本地字节规则，不声称真实模型完成、交易或审计效力。
- **平台/属主范围**：仅在 Darwin arm64 macOS 27.2.1、APFS、Node v24.14.1、uid 501 实测；Linux/Windows/其他 Node 版本/网络或 FUSE 文件系统未测。权限只核模式位与当前 uid；未创建另一 uid 的所有者负例、ACL、扩展属性、稀疏/大文件或异常 umask 之外的环境。
- **程序性**：仅 builder 自测（含 `check-return` 形式自查），不是独立审计、gate、验收、正式 C2 或 C7 发布；没有真实会话/模型/生产/推送/合入。回执 `READY_FOR_REVIEW`（如填）只表示交付待复核，不等于接受。

## 8. 隔离、白名单与未做项核对

- 仓内最终应只有五个白名单新增普通文件（前四为 D，最后回执为 F）；没有任何既有文件修改/删除/重命名、没有额外仓内文件。所有日志、哈希快照、草稿在 `$ROOT/builder-logs` 或 `$ROOT/builder-work`；验证副本不提交。
- 未安装/新增依赖、未改锁文件或共享配置、未写主仓/真实项目/生产/原件；未调用网络/模型/真实会话/Docker；未 push/merge/amend/rebase/继续改 F。自建夹具在私有 TMPDIR 清理（残留计数 0），预置 `node_modules` 保持只读符号链接。
- 未做项即 §7 所列，以及独立复核、人工裁决和发布；需要 lead/复核者判断同步阻塞可接受性、单写者前提、失败残留处置及阈值/签名需求是否超出本任务。
