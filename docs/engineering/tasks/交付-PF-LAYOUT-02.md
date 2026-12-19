---
title: PF-LAYOUT-02 交付记录
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: DSH subagent layout02-builder
last_verified: 2026-12-19
verified_against: b6d3858b8c304868cddf2a5d23e1d74dfaba324d
---

## 一句话结果

在获派隔离仓完成 PF-LAYOUT-02 固定布局初始化切片 2b 的 C1–C8，并按外部独立审计的 F1 意见返修规范根/同义别名边界。S=`a5d5733e8547f565785550a633964d882a3def80` 保持祖先；初版内容提交 D=`dfcd6a1456a11ca3d2139e434d2541232e0727db`、回执提交 F=`f38f4cd8efbd1ce286bb73832641de41287c0adc`；F1 终版内容提交 G=`b6d3858b8c304868cddf2a5d23e1d74dfaba324d`（tree `5063bd32ffdbe82a2dc69adfaa849863a5047817`），本回执先提交为 H=`81de1c1dff61a750c0664943131cbb42c7b82706`；随后 check-return 发现变更文件段的旧说明把 setup 配置文件名写作反引号路径，被 CR-04/CR-12 解析成声明变更；仅修正回执文字并单独提交为 J（最终 HEAD，本回执不预填 J OID）。相对 S 仍是原授权 13 个新普通文件，无既有文件改动。实际执行者为 DSH subagent `layout02-builder`，可见 runtime model `deepseek-flash`，会话 ID `7719544c-f5c3-4f39-94f4-16419661faf1`，profile `desktop`；角色是 builder，不是独立审计，未生成 runner 或 `agent-runs.jsonl` 台账行。结构、测试与独立复核均由外部 lead 处理，本记录不是验收。

## 变更文件

- `src/core/fixed-layout-init.ts`
- `tests/fixed-layout-init.test.ts`
- `docs/engineering/evidence/PF-LAYOUT-02/scope.md`
- `docs/engineering/evidence/PF-LAYOUT-02/identity.md`
- `docs/engineering/evidence/PF-LAYOUT-02/boundary.md`
- `docs/engineering/evidence/PF-LAYOUT-02/exclude.md`
- `docs/engineering/evidence/PF-LAYOUT-02/transaction.md`
- `docs/engineering/evidence/PF-LAYOUT-02/legacy.md`
- `docs/engineering/evidence/PF-LAYOUT-02/isolation.md`
- `docs/engineering/evidence/PF-LAYOUT-02/verification.md`
- `docs/engineering/evidence/PF-LAYOUT-02/manifest.json`
- `docs/engineering/evidence/PF-LAYOUT-02/attempts.jsonl`

以上为相对 S 的 12 个内容文件，均 A/新增；本回执自身由仅回执提交 H 添加为第 13 个新文件，J 只修正回执文字；按 CR-12 不把回执自身列入声明。G 相对 F 修改上列 12 件（两受测文件、8 判据 md、attempts、manifest）；F 仍是初版内容 D 后的仅回执提交。未改 01 模块/测试、合同、setup 配置、任务包/任务书、main 或外部只读原件；未改模型、无 push/merge/publish/gate/正式验收。

## 逐条判据结论

- **C1 — 满足并有定向与全量实测；无真实入口接线。** 核心仅有显式注入端口的纯核心/协议与能力检查，导入不做磁盘写入，无 CLI/MCP/真实项目调用点；沿用 01 既有分类/路径合同。C1 有静态入口引用核对、全新进程导入无副作用与导出集合核对。证据 `docs/engineering/evidence/PF-LAYOUT-02/scope.md`；最终 attempt 33 定向 33/33、attempt 36 全量 1256/1256。范围上不声称后续接线或真实布局已生效。
- **C2 — 满足并实测。** 规范 JSON 元数据严格字段/版本/UTF-8/大小/规范化编码，绑定检查根、空间标识、项目键、cloneKey 与 linked 关系；夹具能力仅本进程签发，拒绝伪造/重放、撤销、过期、动作/根越权；观察身份匹配 fixture 四要素/工作区标识。F1 新增严格 `isCanonicalAbsoluteRoot` 与 `isWithinDirectory`：规范绝对根逐段拒 `.`/`..`、重复斜线、反斜杠、冒号、控制码和非 NFC；authority 请求根非法时 `CAPABILITY_ROOT_DENIED`，metadata/binding/ledger 根非法时 `INVALID_BINDING`；commonDir 与 linked 不相等且互不包含。证据 `docs/engineering/evidence/PF-LAYOUT-02/identity.md`、`docs/engineering/evidence/PF-LAYOUT-02/boundary.md`；新增四例与最终 attempts 33/36 通过。
- **C3 — 满足并实测。** 仅 W 的 `.pf/layout.json`，逐码点拒绝 C0/DEL/C1 U+0080–U+009F 及不安全相对名、NFC/空白/分隔路径；真实主树+linked 树、中文空格根/子目录、界外哨兵；观察拒绝符号链接/硬链接/FIFO/非法目录/意外内容，遇替换叶等污染返回 `recovery_required` 不强删。F1 后 linkedGitDir 必须为 canonical 且在 `commonDir/worktrees` 的逐段严格后代；非法别名在 observe/io 之前拒绝，零调用零写且快照不变。证据 `docs/engineering/evidence/PF-LAYOUT-02/boundary.md` 与 isolation.md。
- **C4 — 满足并实测。** 读取真实 `info/exclude` 原字节，只在缺规则时保留原换行/权限并一次追加根锚定 `/.pf/`；两树 `git check-ignore -v --no-index` 核对实际来源文件/行号/模式，正常 status 不暴露 `.pf` 且保留哨兵；已有 `/.pf/` 幂等，拒绝冲突、tracked/staged/HEAD、已布局却缺 exclude、错误来源/过宽命中/畸形 Git 输出。真双工作树测试不是 mock Git 输出替代。F1 未改排除纯函数或双树 C4 断言，新增的绑定拒绝发生在 observe 前。证据 `docs/engineering/evidence/PF-LAYOUT-02/exclude.md`。
- **C5 — 满足并实测。** 先预览/排除后发布唯一 W/.pf/layout.json，步骤记录/复读一致，二次 `unchanged` zero-write；只有本进程真实 applied 的冻结 change 记录可撤回，凭其 baseline 逆序补偿并 observation/digest 核对；逐阶段故障注入成功时 `rolled_back` 保留首因，漂移/复核不符或补偿异常报 `recovery_required`，不自动重试/强删。F1 未改事务/补偿逻辑；`:2425` 例证明 commonDir 别名绑定拒绝在 observe 前零 I/O、零写、steps=[]。证据 `docs/engineering/evidence/PF-LAYOUT-02/transaction.md`；attempt 33/36 通过。
- **C6 — 满足只读的六类旧引用核对；无迁移/放行。** 仅 `old-runs`、`old-quota`、`old-worktrees`、`old-scratch`、`old-backups`、`old-external` 的域/根身份/字节/摘要匹配，检查越界、尺寸和无界读取拒绝，返回冻结的 `{kind,matched,bytes,sha256}`，不执行/迁移/改写旧包；六旧件 mtime/摘要保持不变，零旧任务放行。F1 后 O 域根必须 canonical，任何解析到 W 的别名在适配器前 `INVALID_BINDING`；canonical 但域内给 `LEGACY_DOMAIN_MISMATCH`，合法外部同前缀兄弟仍可核对。真实别名首红在 attempt 30，最终 attempt 33/36 通过。证据 `docs/engineering/evidence/PF-LAYOUT-02/legacy.md`。
- **C7 — 满足并实测隔离/完整快照。** 真实双工作树及隔离 HOME/FLOW_HOME/XDG/npm/TMPDIR、中文空格与哨兵；全树快照含 `.git` 内容、忽略 scratch、私有环境标记，预览/拒绝零写，首次应用仅允许 `主 树/.git/info/exclude`、`主 树/.pf`、`主 树/.pf/layout.json` 三差异；两树 status 不变、linked 无 `.pf`、幂等零写、正常撤回恢复 baseline；F1 新增 authority/binding/commonDir/legacy 别名例均核对 X、两树、隔离环境与哨兵不变并保持零写。证据 `docs/engineering/evidence/PF-LAYOUT-02/isolation.md`。
- **C8 — 实现、测试和证据齐；保留真实红色轨迹并披露流程偏离，不是独立审计。** 初版先实现后测试的首个已保存红 attempt 1（17 tests/10 pass/7 fail）未改写成实现前首红；后续失败/重试原样保留。F1 则先在旧核心保存 attempt 30 真实行为红（33 tests/29 pass/4 fail）再修，attempt 32 曾因既有静态顺序断言 32 pass/1 fail，修 helper 书写（不改语义）后 attempt 33 定向 33/33。最终 attempt 34 typecheck exit 0，35 01 回归 9/9 exit 0，36 全量 `npm run check` 1256/1256 exit 0，38 docs:check exit 0。失败/重试输出逐次内嵌 `attempts.jsonl`（38 行、1152858 B、SHA-256 `cdb17cc993471649816d20c889484c93fc36ff9b3b77f6a9f3cc51f750a69137`；前 29 行历史前缀摘要仍为 `64db730177cc0a848022eedfd9b1a518bf3dbbde4875f372dac88c6747c14496`）。证据 `docs/engineering/evidence/PF-LAYOUT-02/verification.md` 与 attempts。
- **C9 — 清单和机器核对样本已实测；最终 G 与回执提交 J 对应证据待外部独立复核。** manifest 只绑定 8 md+attempts 与两受测 SHA，9 项按 G 字节重算，1891 B、SHA-256 `35253852fd2569661c2e8b9129dbf9a2d01f8040fb7464d98385b92d61cbfaf3`；任务书 §5.3 只读复算退出 0、stderr 空、stdout `manifest 35253852fd2569661c2e8b9129dbf9a2d01f8040fb7464d98385b92d61cbfaf3 files 9`。在 B 下新建 5 个合成 X 演练同逻辑：正样 accepted、删文件/加 raw.log 因集合不符拒绝、改字节因 bytes mismatch 拒绝、路径穿越 `../escaped.md` 因非法相对名拒绝；全部清理 retained=0，未改真证据。回执的 `verified_against` 是 G 完整 OID；最终 J 的 `check-return --base=S` 外部留存与独立复核仍由 lead 补，不预先回写或编造结果。

## 验证证据

环境与边界：施工仓 R=`/private/tmp/pf-layout-02.gDbciC/repo`，分支 `layout/pf-layout-02-setup`，S=`a5d5733e8547f565785550a633964d882a3def80`，S^=`ef530433d8c5b1f76b9ad902b8813803d16472c7`。初版 D=`dfcd6a1456a11ca3d2139e434d2541232e0727db`（tree `1a086e16bd08348580d4f9d2e66c841f46affe31`）、F=`f38f4cd8efbd1ce286bb73832641de41287c0adc` 是历史祖先；F1 终版内容 G=`b6d3858b8c304868cddf2a5d23e1d74dfaba324d`（tree `5063bd32ffdbe82a2dc69adfaa849863a5047817`，G^=F），初回执 H=`81de1c1dff61a750c0664943131cbb42c7b82706`，仅文字修正的最终回执 J 的 OID 由仓外实测核对。V=`/private/tmp/pf-layout-02.gDbciC/verify/repo`（HEAD=S，无 remote）逐件复制最终受测两件后 SHA 相同；定向/回归/typecheck/全量/docs 全在 V 用隔离 HOME/FLOW_HOME/XDG/npm/TMPDIR=`verify-env/*`、`PF_LAYOUT_VERIFY_ROOT=V`、`PF_LAYOUT_BASE=S`、`PF_LAYOUT_FIXTURE_PARENT=/private/tmp/pf-layout-02.gDbciC/fixtures`、NO_COLOR=1 运行。Node v24.14.1，npm 11.11.0，git 2.34.0，Darwin 27.2.0 arm64。无网络、无提权、无生产/真实项目/真实凭据访问。

- **F1 真实先红后绿（原输出在 attempts）**：attempt 30 `node --test tests/fixed-layout-init.test.ts` 在旧核心 exit 1，tests 33/pass 29/fail 4/cancelled 0/skipped 0/todo 0，duration 64541.264833 ms，四个新行为断言失败（不是模块加载失败）；修后 attempt 32 exit 1，tests 33/pass 32/fail 1，duration 73348.351541 ms，仅既有 C3 静态源码顺序断言；修 helper 变量写法后 attempt 33 exit 0，33/33，duration 80036.136583 ms。attempt 34 `npm run typecheck` exit 0；attempt 35 `node --test tests/fixed-layout.test.ts` exit 0，9/9，duration 5892.864875 ms；attempt 36 `npm run check` exit 0，tests 1256/pass 1256/fail 0/cancelled 0/skipped 0/todo 0，duration 183331.00125 ms（含 typecheck）。
- **初版历史仍保留**：attempts 1–29 不改，初版最后 typecheck 24 exit 0、定向 25 29/29 exit 0、01 回归 26 9/9 exit 0、docs 27 exit 0、全量 29 1252/1252 exit 0；初版最终受测 sha 为 f89ca156…/a3e6448a…（全值在 verification）。attempt 9、21 外层 120 s 取消且未取得退出码记 null/interrupted，不记通过。**首个已保存红 attempt 1 在完整实现之后**，并非实现前首红；未伪造、未用缺模块冒充，保留为人工复核的流程偏离。
- **F1 最终文档校验**：attempt 37 `npm run docs:check` exit 0（首次最终 md 定稿）；补记 C9 实测段后 attempt 38 再次 `npm run docs:check` exit 0，输出 `文档校验通过（启动包 v4.6，工具 0.1.0）。`，stderr 空；最终 md 字节与 manifest 绑定。
- **最终受测字节（R=V）**：`src/core/fixed-layout-init.ts` SHA-256 `d9e39c061f94753f787a39db67a8756fc819c359f0b07c02834cbf998ba8c4ff`；`tests/fixed-layout-init.test.ts` SHA-256 `b047936964ce30d14dcbeae297c0ca34daa08b47f9e34dec3a561f619d9bc6ea`。最终 attempts 38 行 1152858 B 摘要 `cdb17cc993471649816d20c889484c93fc36ff9b3b77f6a9f3cc51f750a69137`，前 29 行前缀按原字节校验仍为 64db7301…14496；所有行可 JSON 解析。
- **清单与受测摘要**：manifest 1891 B、SHA-256 `35253852fd2569661c2e8b9129dbf9a2d01f8040fb7464d98385b92d61cbfaf3`，taskId=PF-LAYOUT-02、planVersion=1、setup=S、files=9。逐件：scope.md 5351 B `60efa6f3f325e616e1a546f1789de01b7f3f73bfc257ae61221e6b854d136f81`；identity.md 5762 B `eb7d516b7ff451003403b0405ae4602cffc2284dc23fc4fa67028c9510d1446f`；boundary.md 5651 B `626f89a30bf8bf9a8f3e5945612806c16390b2cc9a747223cd00dde13a45dcfa`；exclude.md 4759 B `14340ee18cc04f8cb72db196017173622a8ee5ed82ec81a9850b9c393c83382c`；transaction.md 6181 B `f94056a3c3a4c112a911f1c090280fc9a6fb2a858755ecdd0595c4dbcccf59c5`；legacy.md 5471 B `94db9b3796ecbeff53f0bb01ca07080013aece667b3a579d09208d7c4efedf81`；isolation.md 5091 B `f9b844fa777ad3f56365ed90ad1acc3a6fe969137569c1d0c47cc2c7ad586aff`；verification.md 17873 B `6059eaee05088ae411b285156e1956d03dd405a4e30c6123eabd0a1e2d5b467b`；attempts.jsonl 1152858 B `cdb17cc993471649816d20c889484c93fc36ff9b3b77f6a9f3cc51f750a69137`。任务书 §5.3 只读脚本实际退出 0、stderr 空，stdout `manifest 35253852fd2569661c2e8b9129dbf9a2d01f8040fb7464d98385b92d61cbfaf3 files 9`。
- **隔离与清理实证**：attempt 29 前后 V HEAD 均 S、tracked 差异空，V 全状态新增 132 条全为既有全量测试在一次性 V 生成的忽略 `.scratch`，node_modules 726 不变，删除 0，V 外新增 0；F1 attempt 36 前后 E/tmp/f1-{head,tracked,status}-{before,after}.txt：HEAD 均 S，tracked hash 均空（e3b0c442…b855），status 1520→1652（2 个 `??` 受测文件、`.scratch` 792→924、node_modules 726 不变），新增 132 全在 `.scratch`，removed 0，`.scratch`/`node_modules` 外新增 0。R 未跑全量，最终非忽略 clean（13 个新文件已提交）且既有 ignored 726 条均 node_modules。B 父目录 mode0700/uid501/dev16777233/inode154808440；F1 四次实际建夹具运行保留 65 个合成现场（30 19、32 16、33 15、36 15），加既有保留共 184 个直接子目录/0 文件，无删除既有/审计遗留；F1 清单演练临时 5 个 X 已按父目录/前缀/非链接核实清理 retained=0。失败/恢复现场不自动删，供 lead 人工查。
- **F1 清单负例演练**：`/private/tmp/pf-layout-02.gDbciC/verify-env/tmp/manifest-exercise.mjs` 在显式 B 下新建 5 个 `pf-layout-02-manifest-*` X，以与 R 相同的 validate 逻辑运行：valid-synthetic-copy accepted（files=9）；missing-file/extra-raw-log `evidence file set mismatch`；changed-byte `bytes mismatch: scope.md`；path-traversal-with-matching-outside-bytes `invalid or unknown relative file name: ../escaped.md`。运行退出 0（表示预期结果），created=5/retained=0；结果在 E/tmp/manifest-exercise-f1-final-result.json（非交付物）。

## 未验证

- 未在真实项目、真实用户目录、生产环境或真实固定布局启用入口执行任何写入；目前只有测试私有真实磁盘适配器，不证明真实部署行为或数据安全。
- 未验证本机 macOS/APFS 与给定 Node/git 之外的其它 OS、文件系统、Git 版本、网络盘、大小写/Unicode 规范化差异、ACL/SELinux 等；目录 fsync 平台不支持时仅记录已做文件级 fsync 与已观测目录同步，不声称断电持久化。
- 未验证恶意多进程并发、竞态 TOCTOU、强杀/断电/崩溃恢复、任意损坏存储或攻击者控制的内核环境；`fsync/rename/link` 的函数级成功和测试中注入失败补偿不等于崩溃一致性。
- 未验证或修改原 AUD-R01 模块；未执行 E1 三项编译阻塞解除、后续第 3 片/布局接线、CLI/MCP/插件/真实 runner 集成、模型路由或真实经验台账；未对旧包做迁移/放行。
- 未完成独立审计/gate/正式验收/commit 之外任何合并或发布；C9 的 G 与最终回执提交后对应外部留存与独立复核待 lead；初版先实现后首红的流程偏离留人工复核。F1 自身有旧核心上的行为首红 attempt 30，不改变初版的既有偏离事实。

## 自决记录

- 决定：只新增纯初始化和测试私有适配器，不改 01 原模块、不接 CLI/MCP、不加默认真实磁盘入口 / 理由：任务写集仅 13 新文件且后续接线未授权，测试外真实写入须保持关闭 / 影响：能力需后续切片显式注入端口才能使用，当前不声称真实布局生效。
- 决定：exclude 规划接受非注释的其它 Git 行并交由真实 Git check-ignore/status 预检裁决，只自动增补根锚定 `/.pf/`；保留注释/原字节和原权限 / 理由：不能把合法自定义 ignore 规则误当只读冲突，Git 是语义权威，实际命中和来源必须核对 / 影响：缺规则时保持现有规则原文并只增补一次，已有规则幂等；冲突/错误证据拒绝。
- 决定：F1 对 canonical 根采用严格失败关闭：逐码点 NFC/分隔/控制码与逐段 `.`/`..` 拒绝；包含判定仅接受两侧 canonical 的整段前缀 / 理由：字符串 startsWith 会把别名、前缀兄弟或 `.` 段误作同一目录，必须在任何读/写适配器前拒绝 / 影响：合法中文/空格/隐藏/三点段的规范根仍可用，解析为同一真实树的别名在观察前被拒，不给宽松归一化。
- 决定：测试用真实主树+detached linked 树、中文空格路径与隔离身份键，并强制 `PF_LAYOUT_FIXTURE_PARENT` 显式给出 B；F1 先写四新例落真实行为红再改核心 / 理由：避免 mock 代替真实 Git 行为，避免默认写到交付仓或真实项目，保留可复核红绿轨迹 / 影响：复跑必须传隔离夹具父；正常拒绝按批准清理，初版/F1 的故意恢复及红测现场保留供人工调查。
- 决定：补偿不能确认恢复或遇到漂移时返回 `recovery_required` 并停止，不强删/自动重试 / 理由：保留证据和不误删未知状态高于洁净外表 / 影响：B 保留既有及 F1 新增失败/恢复合成现场（终态 184 个）供人工查，不属于交付仓/V/清单。
- 决定：原始尝试输出 JSON 转义内嵌 attempts，失败和 harness 中断保留，未写单独 raw logs；attempt 23 旧 phase 误标只更正描述为 red，旧原输出不改 / 理由：写集限定证据仅 8 md+attempts+manifest，不得增 raw log 文件；描述必须与真实失败一致 / 影响：证据较大但自含、无外部日志依赖，历史前缀保持校验。
- 决定：初版先 D→F、F1 再 G→H→J；G 为最终内容提交并以其完整 OID 填 verified_against，H 是初回执、J 仅修回执变更文件段误识别的文字；不重写任何历史 / 理由：任务要求回执绑定已实测内容提交且外部复核对应最终回执，避免循环绑定，check-return 发现文字误报必须如实修正而非改 G / 影响：本回执不预填 J OID 或独立审计结论；最终 check-return 结果只实际运行并报告 lead。

## 需要人工复核

- **初版流程偏离（事实）**：首个已保存红色 attempt 1 在完整实现已落盘后产生，是 7 个实际行为断言失败，不是实现前所要求的行为首红；没有伪造或回退来追补首红。请 lead 判断其对交付合规性的影响并决定是否接受，builder 不自行豁免或宣布验收。F1 随后满足先行为红（attempt 30）后修，但不抹去初版事实。
- **独立复核与 C9（建议由 lead 做，不是已验证事实）**：仓外对 G/J（以及历史 H）全量 OID、tree、13 新文件白名单、S/包书字节一致、R clean、manifest 实际摘要/9 文件与最终 J 后 check-return 输出复核；指派独立审计并完成正式 gate。本回执仅 builder 自检。
- 保留的合成恢复/漂移/首红失败现场在 B（既有遗留+F1 新增 65，共 184 个直接子目录），不在本回执清单或交付树；若 lead 试点/清理须另按安全流程，不能当作成功回滚或生产污染。
- `info/exclude` 正常撤回恢复字节、模式和存在性，未比较 inode/mtime（原子替换可能变化），测试明确不把它们当字节恢复失败；全树快照规则及恶意并发/断电未覆盖范围见 isolation/verification。
- V 是独立一次性验证副本，运行既有全量后产生/更新其忽略 `.scratch` 缓存，不是交付仓污染；R 在 G 后最终非忽略 clean，既有 ignored node_modules 726 项，最终以非忽略 clean、相对 S 精确 13 新文件及基线比对为准。

## 经验系统交付检查

- 采用：无候选。
- 未采用：无候选、无注入条目可拒绝；lead 的 `lesson suggest --include-kit --role=builder --limit=3` 记录 operator.state=ok 无命中（库有 7 条），project 无命中，kit.state=unavailable（通用经验目录不存在，不是无命中，未检索）。不造候选或 GEN。
- 新增：无新增经验/知识/规则。未改 docs/kit、项目经验台账或共享 operator 台账。

## 本次发现

无新增

## 需要决定

无
