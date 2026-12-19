# C8 — 验证记录、失败轨迹与终检清单

本文件是施工者自检，不是独立审计、验收或 gate。最终受测字节与最终判据文档绑定；清单摘要和 D/F 提交 OID 记在专属回执，不回写本文件形成循环。

## 环境、基线与可复现命令

- 施工仓 R=`/private/tmp/pf-layout-02.gDbciC/repo`；分支 `layout/pf-layout-02-setup`；受控基线 S=`a5d5733e8547f565785550a633964d882a3def80`（末位 80 为完整 OID 的一部分），S^=`ef530433d8c5b1f76b9ad902b8813803d16472c7`。S 是 setup 两件包书的提交，保留为祖先；不改写历史。
- 验证副本 V=`/private/tmp/pf-layout-02.gDbciC/verify/repo`，开始 HEAD=S、独立无 remote/共享硬链。受测两件以原字节复制、逐件 SHA-256 相同，所有受影响的定向/回归/typecheck/全量/docs 检查在 V 执行；R 只写获准文件和本地提交。
- 主机 macOS Darwin 27.2.0 arm64；Node v24.14.1；npm 11.11.0；git 2.34.0；区域/语言环境 en_US.UTF-8。离线依赖由 V 准备。隔离根 E=`/private/tmp/pf-layout-02.gDbciC/verify-env`；每条最终 V 命令显式设置 `HOME=$E/home`、`FLOW_HOME=$E/flow-home`、`XDG_CACHE_HOME=$E/xdg-cache`、`XDG_CONFIG_HOME=$E/xdg-config`、`XDG_DATA_HOME=$E/xdg-data`、`npm_config_cache=$E/npm-cache`、`TMPDIR=$E/tmp`、`PF_LAYOUT_VERIFY_ROOT=$V`、`PF_LAYOUT_FIXTURE_PARENT=/private/tmp/pf-layout-02.gDbciC/fixtures`、`PF_LAYOUT_BASE=S`、`NO_COLOR=1`；无网络、无提权、无 remote。
- 夹具父 B mode 0700、uid 501、device 16777233、inode 154808440；每次 `mkdtemp` 新 X，真实主树+linked worktree、含中文/空格根、隔离身份键与显式哨兵布置在 X；演示同结构样本的临时文件只在 X。私有适配器没有默认磁盘路径或生产/真实项目入口。
- 定向：`node --test tests/fixed-layout-init.test.ts`；01 回归：`node --test tests/fixed-layout.test.ts`；`npm run typecheck`；`npm run check`（外层 run_code 的 timeoutMs=600000）；`npm run docs:check`。attempts 记录命令、时段、环境、cwd 代号、S、受测摘要、阶段、退出码/信号及关键输出；无信号观测为空/null，不推断。merged stdout/stderr 原样经 JSON 转义内嵌于 `attempts.jsonl`，不写 raw log 文件进仓。

## 先失败、后修正的真实尝试

**偏离流程并如实披露：首个已保存的红色尝试 attempt 1 是完整实现落盘后的可执行行为断言失败，不是实现前保留的首红；也没有以模块加载错误冒充行为首败。严格「先写失败例、再实现」的先红要求未做到，保留实际顺序供 lead 决定。** 后续曾为覆盖扩充测试与显式夹具环境约束；每次修改后的失败、重试均保留，没有删除旧失败日志或用新日志覆盖。attempt 23 的 phase 元数据起初误标为 green，仅更正该描述字符串为 `typecheck-red-after-explicit-fixture-parent-env`；原始输出逐字节未变，attempts 最终字节见下。

| attempt | 命令/阶段 | 退出 | 实际结果（保留在 attempts.jsonl） |
|---:|---|---:|---|
| 1 | 定向，17 例，实现后首轮 | 1 | 10 pass / 7 fail：capability root refusal、observe trace、sentinel 保护、exclude parser、apply/rollback 等真实断言失败 |
| 2 | 定向，修正核心与测试断言后 | 1 | 14 pass / 3 fail：混合换行规则被误接收、两例 snapshot 路径比较过宽 |
| 3 | 定向，再修规则解析与快照比较 | 1 | 15 pass / 2 fail：两树 rollback 改写冻结内部记录产生 TypeError |
| 4 | 定向，修冻结记录更新后 | 0 | 17 / 17 pass，首轮全绿（当时测试集） |
| 5 | 扩充至 28 例 | 1 | 23 pass / 5 fail：新增验证里过早取 preflight 调用、故障阶段预期现场过强等测试纠正，核心随后未改 |
| 6 | 修正过强断言后 | 0 | 28 / 28 pass，定向全绿 |
| 7 | 01 既有固定布局回归 | 0 | 9 / 9 pass |
| 8 | typecheck | 0 | 通过 |
| 9 | 首次全量 check，外层 120s 中断 | 未取得/null | 原始日志到 1143 tests、1139 pass、0 fail、4 cancelled；**不是通过** |
| 10 | 外层 600s 后全量重试 | 0 | 1251 / 1251 pass，0 fail/cancelled/skipped/todo |
| 11 | docs:check | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） |
| 12 | 新增 C1 新进程导入例后 typecheck | 1 | TS6133 未使用 `pathToFileURL` 导入 |
| 13 | 删除未用导入后 typecheck | 0 | 通过 |
| 14 | 扩充导入例后的定向 29 例 | 0 | 29 / 29 pass；同期清理通用夹具批准，保留故意恢复/漂移现场 |
| 15 | 01 回归 | 0 | 9 / 9 pass |
| 16 | docs:check | 0 | 通过 |
| 17–20 | 最终快照批准与清理后复跑 typecheck/定向/01/docs | 0 | 依次通过；定向 29 / 29，01 9 / 9 |
| 21 | 再次全量 check，外层 120s 中断 | 未取得/null | 日志到 1143 tests、1139 pass、0 fail、4 cancelled；**不是通过**，保留中断现场并清理该次新增夹具 |
| 22 | 外层 600s 重跑全量 | 0 | 1252 / 1252 pass，0 fail/cancelled/skipped/todo |
| 23 | 显式读取 PF_LAYOUT_FIXTURE_PARENT 后 typecheck | 1 | TS2769/TS2345：环境值未窄化为 string，不可作 PathLike |
| 24 | 窄化常量后 typecheck | 0 | 最终测试字节下通过 |
| 25 | **最终定向** | 0 | 29 tests，29 pass，0 fail/cancelled/skipped/todo，duration 59178.388875 ms |
| 26 | **最终 01 回归** | 0 | 9 tests，9 pass，0 fail/cancelled/skipped/todo，duration 4680.207083 ms |
| 27 | **最终 docs:check** | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） |
| 28 | 显式夹具环境切换后的全量 check | 0 | 1252 / 1252 pass，0 fail/cancelled/skipped/todo，duration 163453.056917 ms |
| 29 | **最终全量 check / 终检** | 0 | 1252 / 1252 pass，0 fail/cancelled/skipped/todo，duration 214087.456833 ms；含 typecheck 与全部既有测试 |

初版 F 的 `attempts.jsonl` 为 29 行、967251 字节、SHA-256 `64db730177cc0a848022eedfd9b1a518bf3dbbde4875f372dac88c6747c14496`（历史）。attempts 1–29 的全部输出已保存且未改；F1 只在尾部追加 30–36（随后追加 docs:check 最后尝试），当前摘要见 manifest/回执。

## 受测摘要、进程隔离与 V 前后事实

- 初版 F 的 `src/core/fixed-layout-init.ts` SHA-256 `f89ca1564f79479fee3a10795a0f98a065c478ea142777acc8e55c67c348a76f`、`tests/fixed-layout-init.test.ts` SHA-256 `a3e6448a37eec2bda64f5a5e557933b2be79746bada9415f98ec3fb60d15830d`（历史）。F1 返修后最终 SHA-256 分别 `d9e39c061f94753f787a39db67a8756fc819c359f0b07c02834cbf998ba8c4ff`、`b047936964ce30d14dcbeae297c0ca34daa08b47f9e34dec3a561f619d9bc6ea`。R 与 V 在尝试前逐件复算一致；未修改 01 模块/测试、合同、包书、`.flow.json`、main 或外部原件。
- 最终定向例覆盖 C1 导入/导出与静态接线检查、C2 元数据/绑定/能力拒绝、C3 路径/边界/身份/链接与替换攻击拒绝、C4 排除规则纯函数与真实两树 `git check-ignore -v --no-index`、C5 预览/两树起点/幂等/各阶段故障补偿及显式撤回/漂移、C6 六类旧引用只读核对与域/身份/尺寸/摘要拒绝、C7 全树快照与隔离、C8 重试/证据。具体行号与结果在 scope/identity/boundary/exclude/transaction/legacy/isolation 文档。
- attempt 29 前/后的受控记录位于 E 外置工作区：`head-before/after-attempt29.txt` 均为 S；`tracked-before/after-attempt29.txt` 均 0 字节。V 的全状态清点前 1388 行（2 个 `??` 是两受测新文件；1386 个 `!!` 中 `.scratch` 660、`node_modules` 726），后 1520 行（仍 2 个 `??`；`.scratch` 792、`node_modules` 726）。新增 132 条全部是现有全量测试在一次性 V 生成的忽略 `.scratch` 项，删除 0，V 外路径新增 0，受控源码/Git 被跟踪内容差异 0。R 没有运行全量，只有许可文件变更。V 的忽略缓存不是交付物。
- 环境路径变量已显式落地并经最终 attempts 25/26/27/29 验证；没有发现影响判据结果的路径偏差。无网络访问；真实项目的写入口保持关闭（模块只有纯函数/类型与显式注入适配器接口，无生产适配器、无 CLI/MCP 接线）。
- 初版 F 定向最终例有意保留失败恢复现场 15 个合成 X 在 B（供人工查）；其余自建成功/正常拒绝夹具已逐路径验证父目录、前缀、uid/device 后清理：`pf-layout-02-16J32w,1xJfBK,2EZ396,7UaBaa,A0uYXa,D72Gwy,EbFycX,HE1Cjw,JKvyZ6,SjNpPc,U4exIl,YETqhD,foZFBP,tJggLi,wJAHXF`。B 父目录属性保持 0700/501/16777233/154808440。保留目录不属于仓写集、不含真实数据，测试不会自动删除 recovery_required 现场。F1 追加保留与 B 终态见下节。

## C8 的界限与最终清单核对

本 builder 已实际做单测/全量/typecheck/docs 与证据整理；没有独立 runner、外部审计、gate、正式验收、提交之外的操作。下面「清单复算与负例」由同一 builder 实测，只证明核对逻辑和样本拒绝，不替代 lead 在 F 的仓外复算或 C9 独审归档。

### 实际核对与负例演练

- 清单结构固定为 `taskId=PF-LAYOUT-02`、`planVersion=1`、`setup=S`、按仓内相对路径索引两受测 SHA-256、实际执行者对象及恰 9 个 `files` 条目（8 判据 md+attempts.jsonl，每项 path/bytes/sha256）。manifest 自身、回执与未来提交号不在 files/sourceSha256 内；生成时只按最终受测与实际证据字节计算。其最终字节数与 SHA-256、九个条目的逐件摘要记在 `交付-PF-LAYOUT-02.md` 的验证证据节及本文件所在清单一同由 lead 仓外复算，避免文档自引用循环。
- 同一核对逻辑还检查证据目录是普通目录且逐级父目录非链接、文件集精确、清单条目无重复/缺失/额外/路径分隔符、每个单层普通文件 nlink=1、bytes 与 SHA-256 重算一致、两份 sourceSha256 重算一致。实际对 R 的最终清单通过且列出 9 项。
- 在显式 B 下新建 5 个 `pf-layout-02-manifest-XXXXXX` 的 X，复制同结构真实字节/源码/测试后演练，绝未改 R 证据来造反例；演练临时脚本与结果位于 E 下 `verify-env/tmp/manifest-exercise.mjs`（SHA-256 `51d124e682279f871526147724bca09b1c1f53a4b21e87517cfb6b6c1220661e`）和 `manifest-exercise-result.json`（最终运行另见回执；不是交付物）。演练命令退出 0 表示每个正/负例均得到预期判断，不是清单通过率。

| X 样本 | 核对逻辑实际结果 |
|---|---|
| `valid-synthetic-copy` | accepted=true，files=9；实际 R 同逻辑也通过 |
| `missing-file`（删副本 `verification.md`） | accepted=false，`evidence file set mismatch` |
| `extra-raw-log`（目录中新增 `raw.log`，清单不列入） | accepted=false，`evidence file set mismatch` |
| `changed-byte`（副本 `scope.md` 追加 1 字节，清单不变） | accepted=false，`bytes mismatch: scope.md` |
| `path-traversal-with-matching-outside-bytes`（清单首项改 `../escaped.md`，并在证据目录外写入与该被改清单 bytes/SHA 相符的文件，以排除只是摘要不符） | accepted=false，`invalid or unknown relative file name: ../escaped.md` |

5 个临时 X 在演练后用显式父目录/前缀/非链接校验核实并全部删除，retained=0；初版 F 时 B 只保留前述 intentional recovery fixtures 15 个（历史）。

另以任务书 §5.3 的只读复算脚本对 R 的初版实际清单运行（历史）；F1 后重新按同逻辑复算最终清单，摘要与结果记回执。它只读最终 9 个证据文件与两受测源，不在写集造日志。C9 的独立留存与对应最终提交复核仍待外部 lead。

## F1 返修：规范根、同义别名与漏审边界（builder 复测，不是验收）

- 触发：外部独立审计对初版 F 提出 CHANGES_REQUESTED/F1。只在原 allowed_paths 的两个受测文件、八个判据 md、attempts 与回执内返修；没有新增源文件、改 01、合同、任务包/书、main、配置或真实项目。未做 gate/独审/验收/push/merge。
- 核心：`isCanonicalAbsoluteRoot` 对绝对目录先作长度/首尾/重复斜线/反斜杠/冒号/控制码/NFC 检查，再逐段拒绝 `.`、`..`；正常含空格、中文、隐藏或 `...` 名称保留。`isWithinDirectory` 只在两个参数都规范时逐段全等/包含，非规范一律 false。authority 的请求根先 canonical 验，不合法给 `CAPABILITY_ROOT_DENIED`（authority）；metadata/allowedRoots、binding、runner ledger 根等不合法统一 `INVALID_BINDING` 相应阶段。`assertLayoutBinding` 除 W/L 不外，再拒 commonDir 与 linked 根相等或互相包含。`assertObservationIdentity` 要求 linked gitDir 为 canonical 且是 `commonDir/worktrees` 严格后代；runnerLedger 的 W 内检查改逐段包含。`readLegacyReference` O 域 canonical 不合法在适配器前拒为 `INVALID_BINDING`/`legacy:boundary`，规范但域内（W/L/commonDir/其子或父/X）给 `LEGACY_DOMAIN_MISMATCH`/legacy，合法的外部同前缀兄弟可读。
- 新测试（都在 `tests/fixed-layout-init.test.ts`，旧 29 例未改）：`:2350` F1/C2 规范根、dot/alias、authority/binding/metadata 非法及合法 dot 名称/段判；`:2389` F1/C3 请求 root 别名、runnerLedger 别名/仓内/外部同前缀、linkedGitDir dot alias、快照不变；`:2425` F1/C3 commonDir=L、L/.git、X 的 preview/init 都须在适配器调用前 `INVALID_BINDING`/binding、change=null、steps=[]、io.calls 不变、writeCalls=0、快照不变；`:2448` F1/C6 为真实 W/secret.txt 设解析性可记录只读端口，10 个解析到 W 的 alias 都无适配器 I/O（reads=0）且 `INVALID_BINDING`/legacy:boundary，7 个 canonical 但域内根 `LEGACY_DOMAIN_MISMATCH`/legacy、reads=0，外部兄弟 W-near 的具名文件恰读一次并回四字段、快照不变。
- 真实先红：attempt 30 用旧核心跑 33 tests，`29 pass / 4 fail / exit 1`，四个新例分别在旧 canonical/binding/authority/legacy 行为处失败（不是导入或模块缺失）；输出 10279 B，19 个保留夹具。该轮之后才改核心。attempt 31 typecheck exit 0。attempt 32 第一次修后定向：33 tests、32 pass、1 fail/exit 1：旧 C3 静态断言要求 NFC 子串首次出现须晚于 C1 循环，新 helper 的同名子串位于其前；把 helper 改为先存入 `normalized` 局部变量再比较（语义不变，C1 断言原样），随后 attempt 33 定向 33/33 exit 0。两项失败均留存，不删旧日志。
- 最终字节在独立 V 的完整复核：attempt 34 `npm run typecheck` exit 0；attempt 35 `node --test tests/fixed-layout.test.ts` 9/9 exit 0；attempt 36 `npm run check` exit 0，合计 tests 1256 / pass 1256 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 183331.00125，包含 typecheck。attempt 33 定向 duration 80036.136583ms。测试/核心逐件哈希与 R 相同，见上。
- attempts：旧 1–29 字节未改；30–36 逐行追加完整命令、隔离环境 cwdCode V、S、受测两源 SHA、阶段、起止 UTC（来自合并日志文件的 birth/mtime）、退出码、信号 null、失败原因/关键输出与完整原始 merged stdout/stderr 文本。截至 attempt 36：36 行、1,150,324 B、SHA-256 `66d1440b4f7e672205d22a5f650d541560fd30cd577c5901ffb0daf84c79e580`。随后 `npm run docs:check` 的实际退出/输出先记为 attempt 37；本文件补记下方 C9 复测结果后再做最终文档复跑并追加为 attempt 38。最终 attempts/manifest 字节摘要以 manifest 与回执为准，不回写造成自引用。
- V 状态前后：E/tmp/f1-head-before.txt/after.txt 都为 S；tracked diff SHA-256 两为空（e3b0c442…b855）；status 行 1520→1652：2 个 `??` 仍是受测新文件，`.scratch` 792→924，`node_modules` 726 不变；新增 132 条全部在 `.scratch/`，移除 0，`.scratch`/`node_modules` 外新增 0。全量测试只在一次性 V 生成/更新忽略缓存，R 不跑全量且不接收缓存。
- 夹具：B 终态 184 个直接子目录（mode0700/uid501/dev16777233/inode154808440），无直接文件。F1 四次实际建夹具的运行新增并保留 65 个（attempt 30 的 19=15 有意恢复/漂移+4 首红失败；attempt 32 的 16=15+1 静态顺序红失败；attempt 33 的 15；attempt 36 的 15）；未删除任何既有（含审计留下）或本轮记录的拒绝/恢复现场。成功且正常拒绝的夹具由既有 after hook 按 approve 清理；未把异常/恢复现场或 V/交付仓作为 X。
- F1 验证覆盖仍属单进程/单写者合成夹具；不声称真实入口受保护、跨 fs/Windows 大小写、并发恶意修改、断电持久性、C1 控制码在其他路径、审计/验收已完成。初版流程 F2 偏离仍如实披露；AUD-R01 原 01 模块未改，仍独立待办。
- C9 清单复算（同一 builder 实测，不是独立审计）：F1 最终 manifest 已仅按最终 9 项证据与两份受测字节重算；逐级普通父目录/单层普通文件 nlink=1、字段集、重复/缺失/额外/路径分隔符、bytes/SHA/sourceSha256 检查通过，任务书 §5.3 只读脚本 exit 0、stderr 空。随后在显式 B 下用 `pf-layout-02-manifest-*` 新建 5 个合成 X 复用同一逻辑：有效副本 accepted（files=9），删除 verification.md 与新增 raw.log 均因 file set mismatch 拒绝，改 scope.md 一字节因 bytes mismatch 拒绝，清单首项改 `../escaped.md`且目录外内容摘要匹配仍被路径名拒绝；5 个 X 按父目录/前缀/非链接核验后全部清理 retained=0，未改真证据造反例。以上为本次返修后的复测；最终 manifest SHA 与摘要记在回执，最终校验在追加 attempt 38 后重跑并交 lead 仓外留存。
- 独立审计 C9 对最终提交（G=内容，H=仅回执）的复核仍由外部 lead 执行；本记录不是通过/接受声明。
