---
title: PF-LAYOUT-02 交付记录
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: DSH subagent layout02-builder
last_verified: 2026-12-19
verified_against: dfcd6a1456a11ca3d2139e434d2541232e0727db
---

## 一句话结果

在获派隔离仓实现并自检 PF-LAYOUT-02 固定布局初始化切片 2b 的 C1–C8，形成 D=`dfcd6a1456a11ca3d2139e434d2541232e0727db`（仅源码、测试和 8 判据证据/attempts/manifest 共 12 个新文件），再以本回执单独提交得 F；交付仅 13 个新普通文件、无旧文件改动，供 lead 独立复核、决定及正式 gate，不表示已接线、已验收或审计通过。实际执行者为 DSH subagent `layout02-builder`，可见 runtime model `deepseek-flash`，会话 ID `7719544c-f5c3-4f39-94f4-16419661faf1`，profile `desktop`；角色是 builder，不是独立审计，未生成 runner 或 `agent-runs.jsonl` 台账行。

## 变更文件

`src/core/fixed-layout-init.ts`
`tests/fixed-layout-init.test.ts`
`docs/engineering/evidence/PF-LAYOUT-02/scope.md`
`docs/engineering/evidence/PF-LAYOUT-02/identity.md`
`docs/engineering/evidence/PF-LAYOUT-02/boundary.md`
`docs/engineering/evidence/PF-LAYOUT-02/exclude.md`
`docs/engineering/evidence/PF-LAYOUT-02/transaction.md`
`docs/engineering/evidence/PF-LAYOUT-02/legacy.md`
`docs/engineering/evidence/PF-LAYOUT-02/isolation.md`
`docs/engineering/evidence/PF-LAYOUT-02/verification.md`
`docs/engineering/evidence/PF-LAYOUT-02/manifest.json`
`docs/engineering/evidence/PF-LAYOUT-02/attempts.jsonl`

（以上为相对 S 的 12 个内容文件，均 A/新增；本回执自身为随后仅回执元数据提交 F 添加的第 13 个文件，按 CR-12 不列入上述声明。未改 01 模块/测试、合同、.flow.json、任务包/任务书、main 或外部只读原件；未改模型、无 push/merge/publish/gate/正式验收。）

## 逐条判据结论

- **C1 — 满足并有定向与全量实测；无真实入口接线。** 新核心 `src/core/fixed-layout-init.ts` 只有显式注入端口的纯核心/协议与能力检查，导入不做磁盘写入，无 CLI/MCP/真实项目调用点；冻结约定与 01 既有分类/路径合同复用。C1 包含静态入口无引用检查及全新子进程导入零副作用/导出集合核对。证据：`docs/engineering/evidence/PF-LAYOUT-02/scope.md`，attempt 25 的 29/29 与 attempt 29 的 1252/1252。范围上不宣称后续接线或真实布局已生效。
- **C2 — 满足并实测。** 规范 JSON 元数据严格字段/版本/UTF-8/大小/规范编码，绑定验证根、空间标识、项目键、cloneKey 与 linked 关系；夹具能力仅本进程签发，拒绝伪造/序列化重放、撤销、过期、动作/根越权；主树/linked 观察身份与 fixture 四要素/工作区标识必须匹配。证据：`docs/engineering/evidence/PF-LAYOUT-02/identity.md`；最终受测字节通过定向与全量。
- **C3 — 满足并实测。** 仅 W 的 `.pf/layout.json`，逐码点拒绝 C0/DEL/C1 U+0080–U+009F 及不安全相对名、NFC/空白/分隔路径；真实主树+linked 树、中文空格根/子目录、界外哨兵；观察拒绝符号链接/硬链接/FIFO/非法目录/意外内容，遇替换叶等污染返回 `recovery_required` 不强删。证据：`docs/engineering/evidence/PF-LAYOUT-02/boundary.md`；对应拒绝与恢复断言在 final attempts 25/29 通过。
- **C4 — 满足并实测。** 读取真实 `info/exclude` 原字节，只在缺规则时保留原换行/权限并一次追加根锚定 `/.pf/`；两树 `git check-ignore -v --no-index` 核对实际来源文件/行号/模式，正常 status 不暴露 `.pf` 且保留哨兵；已有 `/.pf/` 幂等，拒绝冲突、tracked/staged/HEAD、已布局却缺 exclude、错误来源/过宽命中/畸形 Git 输出。证据：`docs/engineering/evidence/PF-LAYOUT-02/exclude.md`；真双工作树测试不是 mock Git 输出替代。
- **C5 — 满足并实测。** 先预览/排除后发布唯一 W/.pf/layout.json，步骤记录/复读一致，二次 `unchanged` zero-write；只有本进程真实 applied 的冻结 change 记录可撤回，凭其 baseline 逆序补偿并 observation/digest 核对；逐阶段故障注入成功时 `rolled_back` 保留首因，漂移/复核不符或补偿异常报 `recovery_required`，不自动重试/强删。证据：`docs/engineering/evidence/PF-LAYOUT-02/transaction.md`；final attempts 25/29 通过。
- **C6 — 满足只读的六类旧引用核对；无迁移/放行。** 仅 `old-runs`、`old-quota`、`old-worktrees`、`old-scratch`、`old-backups`、`old-external` 的域/根身份/字节/摘要匹配，检查越界、尺寸和无界读取拒绝，返回冻结的 `{kind,matched,bytes,sha256}`，不执行/迁移/改写旧包；六旧件 mtime/摘要保持不变，零旧任务放行。证据：`docs/engineering/evidence/PF-LAYOUT-02/legacy.md`。
- **C7 — 满足并实测隔离/完整快照。** 真实双工作树及隔离 HOME/FLOW_HOME/XDG/npm/TMPDIR、中文空格与哨兵；全树快照含 `.git` 内容、忽略 scratch、私有环境标记，预览/拒绝零写，首次应用仅允许 `主 树/.git/info/exclude`、`主 树/.pf`、`主 树/.pf/layout.json` 三差异；两树 status 不变、linked 无 `.pf`、幂等零写、正常撤回恢复 baseline；没有把 exclude 的 inode/mtime 变化误作原字节恢复失败，也不声称覆盖恶意并发/崩溃。证据：`docs/engineering/evidence/PF-LAYOUT-02/isolation.md`。
- **C8 — 实现、测试和证据齐；保留真实红色轨迹并披露流程偏离，并非独立审计。** 失败/重试输出逐次内嵌 `attempts.jsonl`（29 行、967251 B）；final attempts 24–29 的 typecheck/定向/01/docs/全量全退出 0。**首个已保存红尝试 attempt 1 在完整实现落盘之后，先实现后测试的真实行为断言失败，未做到实现前留行为首红；未用缺模块错误冒充首红，不能改写成满足该顺序。** 已向 lead 披露，交人工复核决定。证据：`docs/engineering/evidence/PF-LAYOUT-02/verification.md` 与 `attempts.jsonl`。
- **C9 — 清单和机器核对样本已实测；最终 F 后对应证据待外部独立复核。** manifest 仅绑定 8 md+attempts 与两受测 SHA，9 项按最终字节重算，任务书 §5.3 复算脚本本机退出码 0；在 B 下 X 副本的缺项/额外项/改字节/越界均被同一逻辑拒绝、正样通过并清理，未改真证据造例。manifest 1890 B、SHA-256 `16854a2fbd6bef97d7592810d65db2333826af94e329707f2f2197e69b34b4b3`。D 是回执绑定完整 OID；F 后最终 `check-return --base=S` 实测及仓外留存由 lead 补 C9，回执不预填或循环回写。

## 验证证据

环境与边界：施工仓 R=`/private/tmp/pf-layout-02.gDbciC/repo`，分支 `layout/pf-layout-02-setup`，S=`a5d5733e8547f565785550a633964d882a3def80`，S^=`ef530433d8c5b1f76b9ad902b8813803d16472c7`；D=`dfcd6a1456a11ca3d2139e434d2541232e0727db`，D tree=`1a086e16bd08348580d4f9d2e66c841f46affe31`，S tree=`8e1cead43c8818efa8142a7f99c72accabdabebe`，D^=S。V=`/private/tmp/pf-layout-02.gDbciC/verify/repo`（HEAD=S，无 remote）逐件复制受测两件后 SHA 相同；受影响的定向/回归/typecheck/全量/docs 全在 V 用显式隔离 HOME/FLOW_HOME/XDG/npm/TMPDIR=`verify-env/*`、`PF_LAYOUT_VERIFY_ROOT=V`、`PF_LAYOUT_BASE=S`、`PF_LAYOUT_FIXTURE_PARENT=B`、NO_COLOR=1 运行；B=/private/tmp/pf-layout-02.gDbciC/fixtures mode 0700/uid501/dev16777233/inode154808440，每次新 mkdtemp X。Node v24.14.1，npm 11.11.0，git 2.34.0，Darwin 27.2.0 arm64。无网络、无提权、无生产/真实项目/真实凭据访问。

- **红色到绿色（原输出内嵌 attempts）**：attempt 1 `node --test tests/fixed-layout-init.test.ts` exit 1，17 tests / 10 pass / 7 fail（实现后真实行为首败；非实现前首红）；attempt 2 exit 1，14/3；attempt 3 exit 1，15/2；attempt 4 exit 0，17/17。扩充后 attempt 5 exit 1，28 total / 23 pass / 5 fail（测试预期纠正）；attempt 6 exit 0，28/28。attempt 9、21 外层 run_code 120 s 取消，未取得退出码记 null/interrupted，日志保留 cancelled 且**不算通过**；改用外层 timeoutMs=600000 后 attempt 10 exit 0（1251/1251）、attempt 22 exit 0（1252/1252）。attempt 12 是新增导入例后 TS6133，attempt 13 修复 exit 0；attempt 23 显式环境变量窄化 TS2769/TS2345，attempt 24 修复 exit 0。首败、重试、失败日志未删，全部脱敏输出在 `attempts.jsonl`，不另放 raw log 文件。
- **最终绿色（受测 core `f89ca1564f79479fee3a10795a0f98a065c478ea142777acc8e55c67c348a76f`，tests `a3e6448a37eec2bda64f5a5e557933b2be79746bada9415f98ec3fb60d15830d`）**：attempt 24 `npm run typecheck` exit 0；attempt 25 `node --test tests/fixed-layout-init.test.ts` exit 0，tests 29 / pass 29 / fail 0 / cancelled 0 / skipped 0 / todo 0，59178.388875 ms；attempt 26 `node --test tests/fixed-layout.test.ts`（01 既有回归）exit 0，tests 9 / pass 9 / fail 0 / cancelled 0 / skipped 0 / todo 0，4680.207083 ms；attempt 27 `npm run docs:check` exit 0，输出 `文档校验通过（启动包 v4.6，工具 0.1.0）。`；attempt 28 exit 0 全量重跑 1252/1252；attempt 29 `npm run check` exit 0，tests 1252 / pass 1252 / fail 0 / cancelled 0 / skipped 0 / todo 0，214087.456833 ms。attempts 最终 SHA-256 `64db730177cc0a848022eedfd9b1a518bf3dbbde4875f372dac88c6747c14496`。attempt 23 的 phase 描述误标 green 仅更正为 red 元数据并重算摘要，原输出未改。
- **清单与受测摘要**：manifest `docs/engineering/evidence/PF-LAYOUT-02/manifest.json` 1890 B、SHA-256 `16854a2fbd6bef97d7592810d65db2333826af94e329707f2f2197e69b34b4b3`，taskId=`PF-LAYOUT-02`、planVersion=1、setup=S、files=9；任务书 §5.3 只读复算退出 0、stderr 空，关键输出 `manifest 16854a2fbd6bef97d7592810d65db2333826af94e329707f2f2197e69b34b4b3 files 9`。files 逐项：`scope.md` 4307 B `5dca3ae74369557bda6d39b230b064c52da35570f7ed0867887241a7fb8286dc`；`identity.md` 3911 B `bc22e100c2241b45910270d261be93c3dd8df7702d03a69339415d2de8e4388b`；`boundary.md` 3953 B `1400ab6c0c3afea2ab73b05762e375b38701ea0b42e77a3ab58c7484b77720a7`；`exclude.md` 4303 B `76fdec3d4b56ea437a2c7dee3251b71f957585d3a5bf9bc0159547958b5a2227`；`transaction.md` 5630 B `e0643007fe4c7f92d5de6a8303d7d63f22bb6cd65918fee30423eb297bb055ba`；`legacy.md` 4079 B `f9992b96b6cdc4a7504860a97ccdbc6d565d48aab3bc3009d47af8b738d0df13`；`isolation.md` 4518 B `676f9e393c130774c185b413d5085214bc9ba294ef3cf9b8a4eb237d0440fd2b`；`verification.md` 11305 B `562399270a31aa434b18c0e0dec297c3ba6f86d24d8ed5306b7bd7bcca80eac7`；`attempts.jsonl` 967251 B `64db730177cc0a848022eedfd9b1a518bf3dbbde4875f372dac88c6747c14496`。
- **隔离与清理实证**：attempt 29 前/后 V HEAD 均 S，tracked 差异空；V 全状态清点新增 132 条全为既有全量测试在一次性 V 生成的忽略 `.scratch`，node_modules 数量未变（726）、删除 0、V 外新增 0；受控两源/测试文件未变。R 中 D 前未跟踪非忽略恰 12 件；既有 ignored 726 条均 node_modules，未改。在 X 演练清单副本共 5 个（1 正例+4 负例），全部清理 retained=0；B 只留 15 个故意 `recovery_required`/漂移/替换拒绝现场（`pf-layout-02-16J32w,1xJfBK,2EZ396,7UaBaa,A0uYXa,D72Gwy,EbFycX,HE1Cjw,JKvyZ6,SjNpPc,U4exIl,YETqhD,foZFBP,tJggLi,wJAHXF`），真实项目/仓外原件零写。
- **终检状态**：D 的提交内容及回执见 git；F 是本回执单独提交，其 OID/tree、最终白名单/diff/包书一致、F 后 `check-return --base=S --json` 的 stdout/stderr/exit 由 builder 在最后一次实际运行后只向 lead 回报，不在本回执预填、不为回填改写 F；外部对应 F 的复核留档仍待 lead。

## 未验证

- 未在真实项目、真实用户目录、生产环境或真实固定布局启用入口执行任何写入；目前只有测试私有真实磁盘适配器，不证明真实部署行为或数据安全。
- 未验证本机 macOS/APFS 与给定 Node/git 之外的其它 OS、文件系统、Git 版本、网络盘、大小写/Unicode 规范化差异、ACL/SELinux 等；目录 fsync 平台不支持时仅记录已做文件级 fsync 与已观测目录同步，不声称断电持久化。
- 未验证恶意多进程并发、竞态 TOCTOU、强杀/断电/崩溃恢复、任意损坏存储或攻击者控制的内核环境；`fsync/rename/link` 的函数级成功和测试中注入失败补偿不等于崩溃一致性。
- 未验证或修改原 AUD-R01 模块；未执行 E1 三项编译阻塞解除、后续第 3 片/布局接线、CLI/MCP/插件/真实 runner 集成、模型路由或真实经验台账；未对旧包做迁移/放行。
- 未完成独立审计/gate/正式验收/commit 之外任何合并或发布；C9 的 F 后对应外部留存与独立复核待 lead。首红顺序偏离的合规判断留人工复核。

## 自决记录

- 决定：只新增纯初始化和测试私有适配器，不改 01 原模块、不接 CLI/MCP、不加默认真实磁盘入口 / 理由：任务写集仅 13 新文件且后续接线未授权，测试外真实写入须保持关闭 / 影响：能力需后续切片显式注入端口才能使用，当前不声称真实布局生效。
- 决定：exclude 规划接受非注释的其它 Git 行并交由真实 Git check-ignore/status 预检裁决，只自动增补根锚定 `/.pf/`；保留注释/原字节和原权限 / 理由：不能把合法自定义 ignore 规则误当只读冲突，Git 是语义权威，实际命中和来源必须核对 / 影响：缺规则时保持现有规则原文并只增补一次，已有规则幂等；冲突/错误证据拒绝。
- 决定：测试用真实主树+detached linked 树、中文空格路径与隔离身份键，并强制 `PF_LAYOUT_FIXTURE_PARENT` 显式给出 B / 理由：避免 mock 代替真实 Git 行为，避免默认写到交付仓或真实项目 / 影响：复跑必须传入隔离夹具父，成功/拒绝现场自动清理但故意恢复失败现场保留供人工调查。
- 决定：补偿不能确认恢复或遇到漂移时返回 `recovery_required` 并停止，不强删/自动重试；测试保留其 15 个合成现场在 B / 理由：保留证据和不误删未知状态高于洁净外表 / 影响：B 有 15 个非交付合成目录留查；清理须经人工/trace 后另行处理。
- 决定：原始尝试输出压缩为 JSON 转义嵌入 `attempts.jsonl`，失败和 harness 中断保留，未写单独 raw logs；attempt 23 phase 只更正元数据描述为 red / 理由：写集限定证据仅 8 md+attempts+manifest，不得增 raw log 文件；描述必须与真实失败一致 / 影响：证据较大但自含、无外部日志依赖，原输出不改。
- 决定：先保存 D 再以其完整 OID 填 `verified_against` 与回执，F 仅回执，最终实测只回报不重写 F / 理由：任务授权和 C9 外部对应 F 复核要求避免循环绑定 / 影响：本回执不预填 F 或独立审计结论。

## 需要人工复核

- **必须先知的流程偏离（事实）**：首个已记录红色 attempt 1 在完整实现已落盘后产生，是 7 个实际行为断言失败，不是实现前所要求的行为首红；没有伪造或回退来追补首红。全部 29 次时间线、首因与原输出在 attempts；请 lead 判断其对交付合规性的影响并决定是否接受，builder 不自行豁免或宣布验收。
- **独立复核与 C9（建议由 lead 做，不是已验证事实）**：仓外对 D/F 全量 OID、树、13 新文件白名单、S/包书字节一致、R clean、manifest 实际摘要/9 文件与最终 F 后 check-return 输出复核；指派独立审计并完成正式 gate。本回执仅 builder 自检。
- 保留的 15 个合成恢复/漂移现场在 B，不在 R/V/交付物；它们是有意不自动清理，若 lead 试点/清理须另按安全流程，不得当成生产污染或成功回滚。
- `info/exclude` 正常撤回恢复字节、模式和存在性，未比较 inode/mtime（原子替换可能变化），测试明确不把它们当字节恢复失败；全树快照规则及恶意并发/断电未覆盖范围见 isolation/verification。请按判据解释边界。
- V 是独立一次性验证副本，运行既有全量后产生/更新其忽略 `.scratch` 缓存，不是交付仓污染；R 在 D 前仅 12 ?? 和既有 ignored `node_modules` 726 项，最终以非忽略 clean、精确 13 新文件及前后基线比对为准，不声称 `--ignored` 列表为空。

## 经验系统交付检查

- 采用：无候选。
- 未采用：无候选、无注入条目可拒绝；lead 的 `lesson suggest --include-kit --role=builder --limit=3` 记录 operator.state=ok 无命中（库有 7 条），project 无命中，kit.state=unavailable（通用经验目录不存在，不是无命中，未检索）。不造候选或 GEN。
- 新增：无新增经验/知识/规则。未改 docs/kit、项目经验台账或共享 operator 台账。

## 本次发现

无新增

## 需要决定

无
