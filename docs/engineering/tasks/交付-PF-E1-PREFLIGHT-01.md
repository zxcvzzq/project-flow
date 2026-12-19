---
title: PF-E1-PREFLIGHT-01 交付记录
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: e1-preflight-builder
last_verified: 2026-12-20
verified_against: 1b250c5d562c2c7b930c37e8289cf980ae49edba
---

# PF-E1-PREFLIGHT-01 交付记录（R1 纠错重交付）

## 一句话结果

原尝试止于 C5：旧 F `610de14e073e0c28a14ae899e08ce41ffa9fe10f`（tree `dc0b1a8e82bcdb2fdb83e696a5641253516716d3`）保留为 **BLOCKED at C5**、不 amend：旧 F 终检 `git diff --check S` exit 2，报 verification.md 第 92 行与回执第 143 行末尾多余空行。按外部 R1 纠错发行，从同一 S=`48abed144184fd0ca54a5e4659858db52f05422f` 新开尝试：三件内容（src/tests/matrix）与旧 D 逐字节相同；仅把 verification.md 与回执的末尾多余空行改为恰好一个换行、在 verification.md 追加 R1 记录并重算 manifest。新 **D2=`1b250c5d562c2c7b930c37e8289cf980ae49edba`**（tree `dabf27ffb84242416b95fb87d3290fe1cc263eb3`，唯一父 S）后仅新增本回执即 **F2**（唯一父 D2，其 OID/tree 不预填）。新验证副本 V 上五条完整验证全绿（14/14、58/58、typecheck exit0、docs:check exit0、全量 check 1520/1520）；新 manifest 4/4 实测匹配（901 B，sha256 `302326773d358f0d4393ebbe8902039e0eff6560b076c23c1f0a5ad7e6eb232c`）。状态 READY_FOR_REVIEW，自检交付不等于独立审计或正式 gate 通过。

## 变更文件

`src/core/e1-preflight.ts`
`tests/e1-preflight.test.ts`
`docs/engineering/evidence/PF-E1-PREFLIGHT-01/matrix.md`
`docs/engineering/evidence/PF-E1-PREFLIGHT-01/verification.md`
`docs/engineering/evidence/PF-E1-PREFLIGHT-01/manifest.json`

以上五项是 D2 相对 S 的全部新增（均 A，无其他路径；各件 bytes、sha256 与 R1 变更说明见验证证据）；本回执是 F2 相对 D2 的唯一新增，按 CR-12 不列入本清单。未改任务包、任务书、既有源码/测试/合同/文档/配置；旧 D/旧 F 保持只读。

## 逐条判据结论

- **C1（先读与隔离，满足）**：新尝试只读加载 R1 外部发行 `/private/tmp/pf-e1-preflight.yILaIb/rework-r1/ISSUANCE-PF-E1-PREFLIGHT-01-R1.md`（sha256 `b8b6f02dda7d95e29173493f4f0ce1d2814a0cbd273fc99bb9c10ca6e94ae2c5`，issuanceId `PF-E1-PREFLIGHT-01-R1-48abed14`，issuedAt 2026-12-19T16:47:45Z，validUntil 2026-12-20T16:47:45Z，程序性记录非密码学签名）、同名 `.json`（sha256 `17740d13ea7c3d23e5d13fc14c833e9465db9a3324459e2f83f4ad25086ff3a7`）与 `paths.txt`（sha256 `738528a69d38d29be79e5058015a05b6049da1cd1b7db1a609844634fb703fd6`）；同时复核原发行与任务原件哈希未变：task.json `4abaf3ad…`（blob `bc9d92f6…`）、任务书 `bb2f1287…`（blob `85167acc…`）、AUTHOR-NOTE `deef78f1…`、LEAD-REVIEW `5d007e9c…`、原 issuance `d67d4228…`/`a13d1c3f…`、experience-suggest `955f3e21…`。新交付仓 R=`…/rework-r1/repo` 分支 `layout/pf-e1-preflight-01-rework`，开工实查 HEAD=S、tree=`c78ca8814acdbcc0426ce295da28771d997be458`、`rev-list --parents -n 1 S` 唯一父=`3e895c41bb6d978fb46b47071aecb9e2b2649c55`，`status --porcelain=v1 --untracked-files=all --ignored` 为空且无 node_modules；唯一测试处 V=`…/rework-r1/verify/repo` 为 detached S（tree 同），有独立离线 node_modules、未提交；隔离环境根 `…/rework-r1/verify-env`；无联网、真实原件/密钥/真实数据。S 与 D2 的 task.json/任务书 blob 与原件一致（`git diff --quiet S D2 -- <两件>` exit 0）。
- **C2（纯内存核心与先红后绿，满足；本次两件字节未变，历史 RED/纠错日志保留沿用）**：`src/core/e1-preflight.ts`（12518 B，sha256 `4029be3f…`）只导出一个同步纯函数 `preflightE1Fixture`，直接复用既有 `inspectE1Projection` 与 `checkSyntheticAuthoringSource`（不改、不复制）；无 IO/时间/随机/env/fs/git/process/network/session/job/log/cache 依赖，无正式 E1 或四入口接线。`mode='fixture'` 必须显式且目录 synthetic-only，否则在读取任何 payload 字段前拒绝；同一快照捕获给两核心、私有拷贝、拒绝共享缓冲、严格 UTF-8 与既有字节上限；来源仅 Astra 可 eligible，waiver 与 legacy 来源可 eligible 但组合按合同明确拒绝 applicability；独立 expectedApprovalRef 须等于唯一合成发行记录的非空 approvalRef；仅 Astra eligible + PF-E1-PAIR-1 一致 + 摘要对齐 + 外部 pins 全部通过才 `allow-fixture`；所有结果（含拒绝）均 `fixtureOnly:true, releaseAuthorized:false`，拒绝不抛错、不泄 payload 哨兵、不累积状态。原尝试真实行为首红：写入仅凭投影一致即 `allow-fixture` 的可调用 stub（e645a1be…，从未进入交付仓），同一测试在旧 V 上 `node --test tests/e1-preflight.test.ts` exit 1、tests 14/pass 3/fail 11（`ERR_ASSERTION`，actual `{kind:'allow-fixture',…}` vs expected `{kind:'reject',stage:'source',reason:'original-unavailable',…}`），stub/test 原始字节/指纹/diff/命令/输出存旧根 `builder-work/red`、`builder-logs/RED-*`；随后真实核心 R1→R4 的失败与修正（测试侧 fixture 修正、仅类型修正）日志均在旧根 `builder-logs` 保留，未覆盖；最终同一测试 14/14 通过。详见 `docs/engineering/evidence/PF-E1-PREFLIGHT-01/verification.md` §3–§4 与 `matrix.md`。
- **C3（合同矩阵，满足；测试/matrix 字节未变）**：`tests/e1-preflight.test.ts`（58122 B，sha256 `488463f7…`）与 `matrix.md`（33931 B，sha256 `b372f9d3…`）由旧 D 原样复用。测试 14 个顶层块覆盖完整 C1–C5 矩阵行及首失败优先（mode、快照共享/UTF-8/上限/不可读、source 身份/批准/原件、applicability legacy/waiver、issuance 缺失/重复/空 approvalRef/独立期望不等、projection 一致/封印/摘要/PIN、alignment 二次读取）；正例含固定校准向量、两个独立种子生成身份、第三个仅版本差异身份；组合 `allow-fixture` 仅 Astra；另含确定性复调用、输入不可变与 C4 观测。新 V 上测试 14/14 全过。
- **C4（隔离 C4 证据范围，满足）**：原观测/校准测试随同一测试文件在新 V 通过：临时目录/随机数仅测试侧使用，核心零观测事件、不读取哨兵、两核心结论与手工拼装参照一致、输入字节指纹不变、所有路径结果 `fixtureOnly:true/releaseAuthorized:false`。证据范围限制见 `verification.md` 与 `matrix.md`：测试侧计数只证明本进程调用链；词法静态检查不证明 syscall 级无 IO、不证明真实入口不存在；不作正式 E1 或安全沙箱声明。
- **C5（证据与收尾，满足至本回执可独立记录的范围；F2 及 F2 上终检为形成后外核）**：D2 已建立（OID/tree/父见上）；D2 内含 src、tests、matrix.md、verification.md、manifest.json 五条 A；`git diff --check S D2` exit 0（旧 F 的两处 `new blank line at EOF` 已修复：verification.md 以恰好一个 LF 结尾；本回执写入时同样恰好一个 LF 结尾）。`manifest.json` 901 B sha256 `302326773d358f0d4393ebbe8902039e0eff6560b076c23c1f0a5ad7e6eb232c`，恰 4 entries（src 12518/`4029…`、tests 58122/`4884…`、matrix 33931/`b372…`、verification 28427/`bc7f…`），Python 白名单独立枚举、逐件读取实测 bytes/sha256 全匹配，无 manifest 自身/回执/未来提交/日志项。相对旧 D，diff 为：src/tests/matrix 0 字节变；verification（19062→28427 B）；manifest（verification 项 19062/`62fd…`→28427/`bc7f…`，其余三项不变）；旧 D 五件与旧 F 未改。**待外核**：F2 形成后的 F2 full OID/tree、本回执 sha256、以及 F2 上 `git diff --check S`、`git diff --name-status --no-renames S`、`git status --porcelain=v1 --untracked-files=all --ignored`、`node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-PREFLIGHT-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md --base=$PF_E1_BASE --json` 的实际退出/计数不预填进本回执（会自引用或预言未来 OID），形成后只记仓外 `R/builder-logs/F-final-*` 与 `BUILDER-REPORT.md`，交独立席复核。

## 验证证据

- **R1 新环境/版本/隔离**（仓外 `R/builder-logs/final-env.txt`，1377 B，sha256 `4f8abc9dfc6c65f6cfc889e8dc4b915926a6ea943781ee8bd7a94523a9dead05`，记录于 2026-12-19T16:48:56Z）：Darwin Bookie.local 27.2.0 arm64；macOS 27.2.1 26B131；`/usr/local/bin/node` v24.14.1；`/usr/local/bin/npm` 11.11.0；`/opt/homebrew/bin/git` 2.34.0；TZ CST+0800；actor `e1-preflight-builder`；cwd=V。每个 shell 先 `unset` 全部 `PF_*`/`NO_COLOR`/`FORCE_COLOR`/proxy 变量，再设置 `PF_E1_BASE=48abed144184fd0ca54a5e4659858db52f05422f`、`HOME=E/home`、`FLOW_HOME=E/flow-home`、`XDG_CACHE_HOME=E/xdg-cache`、`XDG_CONFIG_HOME=E/xdg-config`、`XDG_DATA_HOME=E/xdg-data`、`npm_config_cache=E/npm-cache`、`TMPDIR=E/tmp`、`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=E/empty.gitconfig`、`npm_config_offline=true`。R/builder-logs、builder-work 是本次唯一日志/工作区（仓外）；交付仓内无日志、无 symlink。
- **新 V 上五条最终命令**（cwd 均 `/private/tmp/pf-e1-preflight.yILaIb/rework-r1/verify/repo`；顺序执行；均 exit 0；stderr 均 0 B sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`；所有 raw 日志：`/private/tmp/pf-e1-preflight.yILaIb/rework-r1/builder-logs/final-<序号>-<名>.{stdout.log,stderr.log,exit,meta.txt}`，meta 均记 actor=`e1-preflight-builder`、cwd=V、head=S、head_tree=`c78ca881…`、base=S、命令、起止）：
  1. `node --test tests/e1-preflight.test.ts`：2026-12-19T16:48:59Z–16:48:59Z，exit 0；tests 14 / pass 14 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 205.377792；stdout 1803 B sha256 `e757e1a90f88c5a307ec435d98db24df2223103291d268f699c0e38fdeb8ed54`（`final-01-task-test.stdout.log`；meta sha256 `b0334cf97e8667d2ff6410b668da269aca0917289bd5ac8da4e1dd4bfee470c8`）。
  2. `node --test tests/authoring.test.ts tests/authoring-source-evidence.test.ts tests/e1-projection.test.ts tests/contract-seal.test.ts`：16:49:00Z–16:49:31Z，exit 0；tests 58 / pass 58 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 31322.086459；stdout 6055 B sha256 `6f4c4398f581d520dcebf60d777e3dc93100c27ffbc539911afb6e41915af22e`（`final-02-regression.stdout.log`；meta `012c4fd734cf2c4a4bca280f178e05c12509f609f29c2c07052364cbc800e30b`）。
  3. `npm run typecheck`：16:49:31Z–16:49:33Z，exit 0；`> project-flow@0.1.0 typecheck` / `> tsc --noEmit` 无诊断；stdout 48 B sha256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`（`final-03-typecheck.stdout.log`；meta `05f469cd5dbb76a613e1fb12d42647f65144a395683ebbf7214d242952af1c2b`）。
  4. `npm run docs:check`：16:49:33Z–16:49:33Z，exit 0；`文档校验通过（启动包 v4.6，工具 0.1.0）。`；stdout 121 B sha256 `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880`（`final-04-docs-check.stdout.log`；meta `7328298a4f38c1be414d063ad64909051601eb56ab4463e372c8f4cd77cb77d6`）。
  5. `npm run check`：16:49:36Z–16:53:38Z，exit 0；先内嵌 `npm run typecheck`（tsc --noEmit）通过，再全量 `node --test tests/*.test.ts`：tests 1520 / pass 1520 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 240786.579584；stdout 217023 B sha256 `9bcc3904d66bd96ddad952de0ea23ee19c3ada85f449a9f509688f26a245c226`（`final-05-check.stdout.log`，完整尾部含汇总，无 `✖`；meta `bee7a785742668e281bb34549f6fc7a28ae3f32e85b3fcf6845fda27ac89702a`；exit 文件 `final-05-check.exit` 内容 `0` sha256 `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa`）。该条由 `run_in_background` 启动（job id `bash-a378b199e4dc4e49`）并以 `job_output(wait:true)` 同步收回 completed/exit code 0，非中断或部分日志。
- **证据链与旧失败（未覆盖、未重造）**：旧尝试仓 `/private/tmp/pf-e1-preflight.yILaIb/repo` 的旧 D/旧 F、旧 `builder-work` 与 `builder-logs` 保持只读；旧 `verification.md` §3–§4 记有 RED（3 pass/11 fail，断言不符）及中间 R1（11 pass/3 fail，测试 fixture 期望有误）、R2（13 pass/1 fail，waiver fixture 改坏原件摘要绑定）、修正后 R3 14/14、随后首次最终运行 typecheck 与 check exit 1（仅测试文件 TS2739/TS6133，R4 仅类型修正：`runPreflight` 包装与未用解构修正）等全文；对应原始日志在旧根 `builder-logs`（`RED-node-test.*`、`GREEN-node-test.*`、`typecheck-after-fixtype.*`、`final-01..05-*` 等）。本次因 src/tests/matrix 字节相同未重跑 RED/中间步骤，只用新 V 的五条新原始输出作为本次最终验证；旧尝试 `D/builder-logs/FIXTURE-CORRECTIONS.md`、`TYPE-FIX-R4.md` 保留。R1 新尝试中 D2 提交原始输出为 `R/builder-logs/D2-commit.stdout.log`（含 git 自动探测提交者说明）、`D2-commit.stderr.log`（空）、`D2-commit.exit`（0）、`D2-commit.info.txt`（D2/tree/parents/branch/时间）。
- **清单与摘要复算**：本次 D2 的 manifest 自身 901 B sha256 `302326773d358f0d4393ebbe8902039e0eff6560b076c23c1f0a5ad7e6eb232c`；verification.md 28427 B sha256 `bc7fab77dcbc842f447d060e3aea11351d7e7ba2bab1d4dc43d9d4c21d636d06`；复算用 Python 对白名单恰四路径独立实测 bytes/sha256，全部相等（输出 `manifest 4/4 OK`）。本文件不内嵌 manifest 自身/回执摘要以免循环。V 终态：detached HEAD=S、tree=`c78ca881…`，`status --porcelain=v1 --untracked-files=all` 仅 `?? src/core/e1-preflight.ts` 与 `?? tests/e1-preflight.test.ts`（sha 同 D2），V 未提交；仅 V 出现全量测试的忽略目录 `.scratch/`（`--ignored` 可见），交付仓 R 无 `.scratch`/`node_modules` 且 D2 提交后 `status --porcelain=v1 --untracked-files=all --ignored` 为空。

## 未验证

- **必需待外核/后续**：F2 的 full OID/tree、本回执 blob/sha256，以及 F2 上四项终检（`git diff --check S` exit、`git diff --name-status --no-renames S` 六条 A、`git status --porcelain=v1 --untracked-files=all --ignored` 为空、`check-return --base=S --json` exit0 ok:true errors0 warnings0 且 stderr 空）——本回执写入时尚未形成 F2，不预报；形成后实果只记仓外 `R/builder-logs/`。独立席复核、正式 gate/验收、合并/推送/发布未进行。
- **范围外（本任务不做，也不得据本片声称）**：正式 E1 的发行方签名信任根、真实原件库与独立保管/恢复；撤销/过期/保留与真实审计；旧包/waiver 的放行政策；例外/无封印投影模式；任何用户接口/CLI/MCP/skill/dispatch 四入口接线；生产/密钥/真实数据。
- **本次未重做/未运行**：未重跑 RED 与 R1–R4 中间步骤（代码/测试/矩阵字节与旧 D 相同，旧日志保留为证据链）；未在交付仓 R 执行测试（R 无 node_modules，唯一测试处为 V）；未清理 V 中测试自行产生的被忽略 `.scratch/`；未在联网状态验证。
- **证据范围限制**：核心无 IO/时间/随机/env 等仅有静态词法与代码审阅支持，加测试侧在本进程的观测事件/哨兵检查；词法不等价于 syscall 级隔离证明，测试观测也不构成正式安全审计。C4 仅证明测试覆盖到的调用链。

## 自决记录

- 自决：导出 API 命名 `preflightE1Fixture(input: E1PreflightInput): E1PreflightResult`（任务书允许 API 名自定）/ 原因：唯一纯同步组合预检入口、类型名明确 fixture 语义 / 影响：无其他导出。
- 自决：失败阶段枚举与原因码（`mode`/`snapshot`/`source`/`applicability`/`issuance`/`projection`/`alignment`；如 `mode-not-fixture`、`catalogue-not-synthetic-only`、`snapshot-shared-buffer`、`snapshot-invalid-utf8`、`waiver-out-of-scope`、`legacy-out-of-scope`、`issuance-not-unique`、`expected-approval-ref-invalid`、`approval-ref-mismatch`、`author-digest-mismatch` 等），完全落在任务书允许的自定错误形状内 / 原因：无合同固定码、便于按来源定位且不泄 payload / 影响：仅返回结构化拒绝，不抛异常。
- 自决：`mode` 作为必选输入字段并要求严格等于 `fixture`，目录 `pathKind` 非 synthetic-only 等在任何 payload 字段被读取前拒绝；快照以 `TextDecoder(fatal)` 严格 UTF-8、拒绝 BOM 字符、拒绝 SharedArrayBuffer 共享、复制私有字节且上限 262144 B；两核心使用同一捕获快照、一次读取外部 pins / 原因：C2 快照一致与不可变要求 / 影响：拒绝不读/不泄 payload 哨兵。
- 自决：issuance 校验仅接受合成目录内唯一 issuance 记录的非空字符串 `approvalRef`（trim 后非空），并与独立传入 `expectedApprovalRef` 严格相等；不信任文件位置/额外来源 / 原因：与目录/外部 pins 独立 / 影响：缺失、重复、空 approvalRef、期望非字符串或空白均拒绝且不抛错。
- 自决：仅 Astra 来源 eligible；legacy 与 waiver 来源可由既有 source 核心判 eligible，但组合层显式拒绝 applicability / 原因：C3 合同 / 影响：不因 source eligible 而放行。
- 自决：先复用既有 `inspectE1Projection` 并透传其失败码，之后做 author/task/book 三重摘要与 pins 对齐（对 issuance 对象第二次防御性读取；已捕获的快照与密钥只读）；所有返回对象固定 `fixtureOnly:true, releaseAuthorized:false` / 原因：C2 对齐与 C3 约束 / 影响：无正式 E1 或四入口接线。
- 自决（测试 fixture 纠错，全部保留旧日志与 diff）：R1→R2 修 waiver-substitute 夹具期望与席位命名；R2→R3 改为保留已豁免 fixture 原件完整、仅改目录中 `catalogue.waivers[0].authorSeat` 触发 `refused:waiver-mismatch`（不再破坏摘要绑定）；类型修正 R4：测试内 `runPreflight` 包装自动推断参数映射既有输入类型，并去掉未用 `label` 解构（TS2739×22、TS6133×1 清零，运行语义与 R3 相同）。未改生产代码。
- 自决（R1 新尝试）：保留旧 F `610de14e…` 为 BLOCKED 不改写；新尝试从同一 S 开新分支，仅复用旧 D 同字节三件 + 修 verification/回执尾部空行 + 追加 R1 记录 + 重算 manifest，不重做 RED/中间运行（源字节未变，原证据链保留）；旧 verification 第 1–7 节按原文保留并加说明抬头、追加第 8 节 / 原因：不删真实旧记录且保留历史证据链 / 影响：旧回执与旧 F 仍为 BLOCKED 历史。
- 自决：manifest 顶层字段采用任务书 §6 的 `schema_version/id/plan_version/base_commit/executor/files`（4 entries 仅 path/bytes/sha256）；verification.md 不内嵌 manifest 摘要（无法自洽）而由本回执记录。
- 自决：隔离 git 配置为空导致 `git commit` 自动探测提交者 `朱兆祺 <zhuzhaoqi@Bookie.local>`（git 打印提示，未写任何配置文件）；若外核要求特定提交身份，应由 lead 决定后续而非改历史。
- 自决：所有日志、工作副本、V 的 `.scratch` 均留仓外/仅 V；交付仓只含包内六个允许的新路径（D2 五件 + F2 回执）。

## 需要人工复核

- R1 纠错链：确认新分支 `layout/pf-e1-preflight-01-rework` 上 S→D2→F2 为两段线性提交，D2.parent=S、F2.parent=D2；旧 F `610de14e…` 仍在旧仓原值未被 amend/rewrite；相对旧 F，仅 verification.md（`62fd…`→`bc7f…`）、manifest.json（`4c94…`→`3023…`）、回执（重写绑定 D2）变化，src/tests/matrix 三件字节一字节未变。
- 独立复核 C5：D2/F2 blob 与 manifest 四件实测一致；F2 上终检 four 项的原始输出、F2 OID/tree、本回执 sha256 由 lead 从仓外 `R/builder-logs/` 取证并记录；本席未执行、未声称审计验收或 gate 通过。
- 独立复核 C1–C4 证据范围（旧 F 已提供完整 RED/回归日志；本次五条新原始输出在 `R/builder-logs/final-*`）：检查测试是否覆盖任务书所有矩阵行，是否接受 C4 仅进程内调用链证据、词法检查不等价 syscall 级证明；检查 `需要决定` 的正式信任根/原件库/豁免/例外/接线/撤销政策是否由合适人类裁决。
- 复核提交身份自动探测（`朱兆祺 <zhuzhaoqi@Bookie.local>`）与工作区干净范围：交付仓 R 无 `.scratch`/node_modules；V 仅有两份 untracked（src 与测试）与仅 V 的忽略 `.scratch/`；旧仓与旧根全部只读。

## 经验系统交付检查

adopted：无（未采纳）。原派单 `experience-suggest.json`（sha256 `955f3e213910d911986b96a31d6dcfae9eb28c5fa3ee93fd706f9497a2f118dc`）为空候选：`entries=[]`、`candidates=[]`、`rejected=[]`；operator ledger 查询状态 ok、entries=7（总条目数，非命中候选）；project ledger：无条目；kit：unavailable（通用库目录不存在；不能解释为“无匹配”）。未改 `docs/kit` 或经验台账。R1 纠错发行未含/新增经验候选。
new：无新增。不得伪造经验条目。

## 本次发现

无新增

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受本片 READY_FOR_REVIEW 交付，并在 F 上执行四项终检、绑定 F/tree/回执指纹后安排 L3 独审与正式 gate？
- options: A. 先由 lead 在获准仓外记录 F 上的四项终检与 F/tree/回执 sha256，再交独立席复算复演；B. 要求补正（保留原 F，不改写历史）。
- recommendation: 选 A：先核 diff、状态、manifest 4/4 与 check-return 实际结果，再由独立席复演双向反例与全量检查；builder 不自行裁决接受。
- consequence: 未获独立审计与正式 gate 前状态保持 READY_FOR_REVIEW，不宣称 ACCEPTED、不启动发布或正式 E1。

- needs: user
- blocking: false
- question: 真实原件库与真实 E1 样本的纳入标准、独立保管/索引/恢复责任人，以及真实签发信任根（签发人、密码学身份、有效期、撤销与恢复）如何确定？
- options: A. 在启用真实材料前另立合同并明确保管、信任根与撤销责任人；B. 维持仅合成夹具与程序性发行、不启用真实材料。
- recommendation: 选 A：真实原件库、信任根与撤销机制未明确前，不把合成目录或程序性记录当正式授权；正式 E1/PF-AUTHOR-01B 维持 BLOCKED。
- consequence: 本核心结果恒 fixtureOnly:true、releaseAuthorized:false；未明确前真实来源不被接受，正式 E1 继续阻塞。

- needs: lead
- blocking: false
- question: 精确旧包政策（legacy 识别、批准引用、错版/重复/错字节处理）与 waiver 合法依据（目录、替代席、原因、批准引用规则）如何冻结，是否扩围 waiver/legacy 的联合正例？
- options: A. 维持本片仅 Astra 的交集边界不变；B. 先冻结旧包与 waiver 政策并经另案合同与复算向量后重编包书。
- recommendation: 选 A；如需 B 须先处理例外投影/无封本合同，不在本片改声明、删 waiver 或伪造片段。
- consequence: waiver/legacy 现在保持来源 eligible 但组合 applicability 拒绝（waiver-out-of-scope/legacy-out-of-scope）；扩围前不会有联合通过。

- needs: lead
- blocking: false
- question: 是否另立例外投影/无封本模式合同，以及四入口（brief、dispatch、run、run --managed）的接线、拒绝先于副作用与撤销行为验证任务？
- options: A. 另案冻结合同与复算向量，四入口分别证明拒绝先于副作用、撤销行为并独审+正式 gate；B. 不扩围，保持纯内存未接线核心。
- recommendation: 选 A 另案处理、本片不扩围：本片未改旧核、未接线、未解释完整封本，不能主张任一入口已安全。
- consequence: 本片不接入真实流程；任何接线与放行都需后续独立证明和正式门禁，当前四入口行为与拒绝先行性未验证。

- needs: user
- blocking: false
- question: 本片是否存在需负责人立即裁决的阻断项，以及何时接受或退回本交付？
- options: A. 当前无 builder 阻断，按终检与独审结果决定接受或补正；B. 若终检失败或独审发现缺陷，保留原提交并另行处理。
- recommendation: 选 A：由 lead/独审/负责人依仓外实际终检与复演结果裁决；builder 不替负责人作出接受或放行决定。
- consequence: 本回执只表示 READY_FOR_REVIEW；终检失败时不改 F，按停报保留原版并报告。
