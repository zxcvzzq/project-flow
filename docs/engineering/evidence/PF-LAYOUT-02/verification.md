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

`attempts.jsonl` 最终 29 行、967251 字节、SHA-256 `64db730177cc0a848022eedfd9b1a518bf3dbbde4875f372dac88c6747c14496`。attempts 1–29 的全部输出已保存，不依赖易丢的外部日志；初始 1–4 的原始输出也 JSON 转义内嵌。

## 受测摘要、进程隔离与 V 前后事实

- 最终 `src/core/fixed-layout-init.ts` SHA-256 `f89ca1564f79479fee3a10795a0f98a065c478ea142777acc8e55c67c348a76f`。最终 `tests/fixed-layout-init.test.ts` SHA-256 `a3e6448a37eec2bda64f5a5e557933b2be79746bada9415f98ec3fb60d15830d`。R 与 V 在最终尝试前逐件复算一致；未修改 01 模块/测试、合同、包书、`.flow.json`、main 或外部原件。
- 最终定向例覆盖 C1 导入/导出与静态接线检查、C2 元数据/绑定/能力拒绝、C3 路径/边界/身份/链接与替换攻击拒绝、C4 排除规则纯函数与真实两树 `git check-ignore -v --no-index`、C5 预览/两树起点/幂等/各阶段故障补偿及显式撤回/漂移、C6 六类旧引用只读核对与域/身份/尺寸/摘要拒绝、C7 全树快照与隔离、C8 重试/证据。具体行号与结果在 scope/identity/boundary/exclude/transaction/legacy/isolation 文档。
- attempt 29 前/后的受控记录位于 E 外置工作区：`head-before/after-attempt29.txt` 均为 S；`tracked-before/after-attempt29.txt` 均 0 字节。V 的全状态清点前 1388 行（2 个 `??` 是两受测新文件；1386 个 `!!` 中 `.scratch` 660、`node_modules` 726），后 1520 行（仍 2 个 `??`；`.scratch` 792、`node_modules` 726）。新增 132 条全部是现有全量测试在一次性 V 生成的忽略 `.scratch` 项，删除 0，V 外路径新增 0，受控源码/Git 被跟踪内容差异 0。R 没有运行全量，只有许可文件变更。V 的忽略缓存不是交付物。
- 环境路径变量已显式落地并经最终 attempts 25/26/27/29 验证；没有发现影响判据结果的路径偏差。无网络访问；真实项目的写入口保持关闭（模块只有纯函数/类型与显式注入适配器接口，无生产适配器、无 CLI/MCP 接线）。
- 定向最终例有意保留失败恢复现场 15 个合成 X 在 B（供人工查）；其余自建成功/正常拒绝夹具已逐路径验证父目录、前缀、uid/device 后清理：`pf-layout-02-16J32w,1xJfBK,2EZ396,7UaBaa,A0uYXa,D72Gwy,EbFycX,HE1Cjw,JKvyZ6,SjNpPc,U4exIl,YETqhD,foZFBP,tJggLi,wJAHXF`。B 父目录属性保持 0700/501/16777233/154808440。保留目录不属于仓写集、不含真实数据，测试不会自动删除 recovery_required 现场。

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

5 个临时 X 在演练后用显式父目录/前缀/非链接校验核实并全部删除，retained=0；B 只保留前述 intentional recovery fixtures 15 个。

另以任务书 §5.3 的只读复算脚本对 R 最终实际清单运行（stdout/stderr/退出记入回执）；它只读最终 11 个证据文件与两受测源，不在写集造日志。C9 的独立留存与对应 F 复核仍待外部 lead。
