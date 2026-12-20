---
title: "交付记录 · PF-E1-ORIGINALS-01"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: e1-originals-builder
last_verified: 2026-12-20
verified_against: e15c4ea024e786fd6d85dcb19d3950d93b492515
---

# PF-E1-ORIGINALS-01 · 交付记录

## 一句话结果
已在唯一尝试 E1-ORIGINALS-01-attempt01 新增纯内存、未接线的 `compareE1Originals` 与 285 项行为测试，先红后绿，交付状态为 READY_FOR_REVIEW，待另席复验与 lead 评定；不是 ACCEPTED，不授权或触发释放，不宣称 E1 完成。

## 变更文件

- `src/core/e1-originals.ts` — 新增唯一同步纯函数 compareE1Originals(expected, submitted)，只读三件有效字节快照，逐层核对并固定返回 materialOnly:true、jointVerified:false、releaseAuthorized:false。
- `tests/e1-originals.test.ts` — 新增 285 项测试：两组冻结正例、全部分支与优先序、边界/异常输入、不可变与无回显探针，及旧合成核的拒绝方向实跑。
- `docs/engineering/evidence/PF-E1-ORIGINALS-01/matrix.md` — 独立预期向量、覆盖矩阵、首红转绿、纯度证据与局限。
- `docs/engineering/evidence/PF-E1-ORIGINALS-01/verification.md` — C1 写前绑定、完整命令与退出/计数、原始 SHA-256、未验范围。
- `docs/engineering/tasks/交付-PF-E1-ORIGINALS-01.md` — 本回执。

D=e15c4ea024e786fd6d85dcb19d3950d93b492515（tree 6c5a31046ac75a54f206a7a1f5d5fb56e7eca6cb，唯一父为 S=f49e0283c55bb368a1636fd18aed190731599167）含前四件；F 是 D 的单父提交，相对 D 仅新增本回执。工作树仅有预置未跟踪（已按 lead 补充授权本地忽略）的只读 node_modules 软链，不是新增提交内容。

## 逐条判据结论

- **C1 — 满足并留证，待独立复核。** 写前实查授权 SHA-256、I→S 单父、S 树、任务包/书原字节、两个隔离副本、无 remote/alternates、allowed 均不存在及撤销标记 absent；授权下仅本地 D/F；随后按已签补充授权仅向隔离副本 .git/info/exclude 追加 /node_modules（补充授权 SHA-256 2aaeef2ab591963b8cee1af6f5ffaaba64af5e5318560db7696a5265e7e6ccac），排除预置只读软链，无其他范围扩展。详见 verification 的 C1 段及 01-c1-baseline/01b-c1-supplement 原始日志。
- **C2 — 已实现并实测，待独立复核。** 按任务书固定同步接口、精确自有关键/类型/安全段，捕获预期与三件各一次；A/B 两组用冻结独立预期逐件核实际长度与 SHA-256、Astra/无 waiver、版本、head/tree、包书规划声明与 canonicalPlanningPackageDigest 复算。联合摘要仅为对照，结果永不释放。矩阵第 1、2 节与两组正例测试覆盖。
- **C3 — 已实测先红后绿，待独立复核。** 初始实现故意仅缺 NOTE_RAW，真实测试 exit 1，修夹具不改实现后仍 10 项行为红，仅补 note 原始长度+SHA 检查后同套 285 项全绿。覆盖改书正文、换说明、等价 JSON 改字节、跨版/跨组、重算错、歧义书头、非法 UTF-8、替代席/projection/dispatch、多错首因、边界与异常；逐例深比完整对象。真实旧合成核两个规划正例均 digest-mismatch/refused/releaseAuthorized:false。详见 matrix 第 2、3 节。
- **C4 — 已实现并静态/行为核验，待独立复核。** 每次从自有描述符捕获为快照，纯内存无 IO/时钟/环境/随机/日志/进程/网络/缓存；坏输入收束为固定拒绝且不回显哨兵/异常；测试核重复一致、输入和 backing 未变；静态闭包仅 node:crypto、authoring.ts、authoring-source-evidence.ts，基线无入口消费且未新增接线/信任源/行为动作。结论限于静态审阅与合成测试，不等于运行期隔离证明。详见 matrix 第 4 节与 11-c4-static 日志。
- **C5 — 施工检查完成，独立复验与最终外部终检未闭合。** 定向 285、旧回归 206、类型、文档、全量 1912 均实测 exit 0；D 提交后类型、文档与全量 check 复跑 exit 0。最终 F 后差异/status/check-return 的仓外终检日志与 OID 由最终交接向 lead 报送，按任务书不回填受检提交；另席复算复演与 lead 评定仍待完成。详见 verification 的实测段、原始日志与未验证段；不能在本席自称正式验收。

## 验证证据

全部测试在隔离 builder clone 的工作区（cwd=/private/tmp/pf-e1-originals.baHXYg/impl/repo，branch layout/pf-e1-originals-01，基线 HEAD=S）通过本任务 env wrapper 运行：Node v24.14.1、npm 11.11.0、wrapper git 2.50.1。原始日志在仓外 /private/tmp/pf-e1-originals.baHXYg/impl/logs/；源码/测试最终 SHA-256 为 88132ee794534e20f02ea837a752b86a40155fcb4162129b01c2185fb62c4dd3 与 9d0ae487f1b220afac5fa166118a9de3ab401b318d43e8dfbe8682d07c617b13。

| 命令（均在 cwd=隔离 repo） | 日志 | 退出 | 关键输出/计数 |
|---|---|---:|---|
| 先红：node --test tests/e1-originals.test.ts | 04-red-tests.log | 1 | tests 285 / pass 273 / fail 12 / cancelled 0 / skipped 0 / todo 0；v0 缺 NOTE_RAW，其中 10 项真实行为红、2 项测试夹具错，原日志保留 |
| 修夹具后仍先红：同命令 | 04b-red-tests.log | 1 | tests 285 / pass 275 / fail 10 / cancelled 0 / skipped 0 / todo 0；10 项全是缺 NOTE_RAW 的行为失败 |
| 后绿：同命令 | 05-green-tests.log | 0 | tests 285 / pass 285 / fail 0 / cancelled 0 / skipped 0 / todo 0；仅加入 note 原始长度/SHA 比较后同套测试转绿（04c-red-to-green.diff） |
| 旧回归：node --test 九文件（authoring、authoring-source-evidence、e1-projection、e1-preflight、contract-seal、brief、dispatch、run、managed-job-cli） | 06-legacy-regression.log | 0 | tests 206 / pass 206 / fail 0 / cancelled 0 / skipped 0 / todo 0 |
| npm run typecheck | 07-typecheck.log | 0 | tsc --noEmit，无诊断 |
| npm run docs:check | 08-docs-check.log | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） |
| npm run check | 09-full-check.log | 0 | tests 1912 / pass 1912 / fail 0 / cancelled 0 / skipped 0 / todo 0 |
| D 提交后复跑 npm run typecheck | 12-final-typecheck.log | 0 | 在 HEAD=e15c4ea024e786fd6d85dcb19d3950d93b492515，tsc --noEmit 无诊断 |
| D 提交后复跑 npm run docs:check | 13-final-docs-check.log | 0 | 在 HEAD=e15c4ea024e786fd6d85dcb19d3950d93b492515，文档校验通过（启动包 v4.6，工具 0.1.0） |
| D 提交后复跑 npm run check | 14-final-full-check.log | 0 | 在 HEAD=e15c4ea024e786fd6d85dcb19d3950d93b492515，typecheck 通过；tests 1912 / pass 1912 / fail 0 / cancelled 0 / skipped 0 / todo 0 |

- 冻结独立预期：02-vectors.json / 02-freeze-vectors.log（exit 0，2026-12-20T12:35:58.583Z；未导入待测函数）。完整 A/B 值、按组计数与全部负例/边界说明见 matrix。先红源码快照 03-red-source.snapshot.ts 为 14366 字节，SHA-256 cd56c940afba6f3d241ab053e5467ba1f5f01d90245e2f2b81802cbe283b8964；最终字节摘要同上。
- 首次全量 09a 因外层工具 120 秒等待上限中断，保留原日志 805 pass / 0 fail / 69 cancelled，不记作产品失败或通过，不据此掩盖；随后完整重跑 09 exit 0/1912 全过。静态扫描早期失败 10a（工具 TypeScript 入口不完整未分析任何文件）和 10b（禁词过宽误标依赖的内存 Buffer.byteLength/注释）均留痕；最终 11-c4-static.log exit 0。
- 回执预检与补充授权：15-pre-f-check-return exit 1，因本回执变更文件多出非路径反引号触发 CR-04 并连带 CR-12（errors 2 / warnings 2），仅在回执移除该额外反引号，原日志保留；15b-pre-f-check-return exit 1，仅余 CR-12 node_modules 未声明（errors 1 / warnings 1）。随后 lead 补充授权 SHA-256 2aaeef2ab591963b8cee1af6f5ffaaba64af5e5318560db7696a5265e7e6ccac 仅允许在隔离 builder clone 的 .git/info/exclude 追加一行 /node_modules：实际只追加该行，exclude SHA-256 从 6671fe83b7a07c8932ee89164d1f2793b2318058eb8b98dc5c06ee0a5a3b0ec1 变为 d63262d9d1e06eed4d9bced5462ba6b9da195a5ace1e59f3a7bd6ea5861c8e33，git check-ignore 命中第7行，status 只剩未提交回执。未改依赖、未改版本化文件、未排除其他路径，D/F 均不含此本地元数据。随后 15c-pre-f-check-return exit 0（errors 0 / warnings 1，仅未提交回执尚不计入实际改动）。
- 写入 D 与 F 前均检查撤销标记不存在。D 提交前 staged diff --check 与 name-status 核得仅四个 A 文件（matrix、verification、实现、测试）。F 之后另取 git diff --check S、git diff --name-status --no-renames S、git status --porcelain=v1 --untracked-files=all --ignored、check-return --task=... --receipt=... --base=S --json；受检对象之外的原始日志、最终 OID 和 check-return 计数以仓外终检及最终交接答复为准，不写入本已提交回执。

## 未验证

- 未读取、决定或证明真实原件/清单、授权签发/撤销、验签、真实材料库资格或负责人身份；未运行真实模型、外网、生产、交易动作，也未处理真实数据。
- 未证明所有运行时/引擎/优化下的绝对无副作用或隔离，无系统调用跟踪；仅以静态源码审阅、闭包扫描和有限合成测试为据。
- 未另行建立第三副本或独立重算重演；最终 F 后外部终检、另席复验与 lead 评定尚待完成，本席不自称 ACCEPTED。
- 不声称通用 YAML、完整原件解码或清单来源可信；函数仅对给定清单和三件字节做一致性核对，清单与三件同时被换仍无法识别。

## 自决记录

- 用反射读取自有属性描述符并复制成快照，不用普通属性访问：避免 getter/Proxy 在核验中被调用，同时支持 null 原型普通记录；失败一律收束到 EXPECTED 或 SNAPSHOT；影响是拒绝访问器和抛错陷阱、干净 Proxy 不走 get。
- 将会话安全段限定为 ASCII 字母数字下划线连字符 1–128，并按 <session>/<taskId>/v1 三段精确核对：书只给“同范围安全段”，不能扩大为任意路径字符，也不依赖旧 validateAuthoring 的宽松 output_ref 规则；影响是安全短段接受、超长/不合法段在 EXPECTED 或 IDENTITY 拒绝。
- 复用既有 canonicalAuthoringTaskBookDigest 作 FORMAT 的词法/书头门槛、canonicalPlanningPackageDigest 作最终复算，不在新模块重写或改旧代码：保持既有权威与摘要定义，匹配值不替代 task/书声明；影响是异常归 FORMAT 或 PLANNING，旧文件零修改。
- 首红采用只缺 NOTE_RAW 比较的真实行为增量，另将首次运行发现的 2 个测试夹具错误与 10 个真实行为失败分开留痕：不把夹具错冒充实现错，也不删失败历史；影响是 04b 仍红、补一处实现后 05 同套转绿。
- 按 lead 的明确本地提交授权拆 D/F（D 四件、F 仅回执且 verified_against=D），不复用 setup clone、不改包书或范围：满足原任务书不自行提交的边界由后续明确授权更新；影响是只做可逆本地提交，无 push/gate/merge/release。
- 在 lead 书面补充授权下仅向隔离副本本地非版本化 .git/info/exclude 追加 /node_modules，并保留预检 15/15b 的真实失败日志：将基线已有只读依赖软链与交付改动区分，未改依赖、.gitignore 或其他配置/文件；影响是 F 后 status/check-return 只审实际五路径，排除项不进 D/F、可逆。

## 需要人工复核

- 请另席按任务书从固定输入独立复算 A/B 原始长度/摘要/规划/联合对照值，复演正反例、优先序、真实先红后绿与全量，并核最终 D/F 的 S 基准差异与外部终检日志；本 builder 自检不是验收。
- 请复核精确书头解析的窄口径：只认首个 front block 的指定三行，正文同名诱饵不参与，额外/重复/错层/引号键拒绝；并核 outputRef 会话段 ASCII 1–128 的同范围解释，以及 EXPECTED→SNAPSHOT→TASK_RAW→BOOK_RAW→NOTE_RAW→FORMAT→IDENTITY→PLANNING 的归因。
- 是否接受 READY_FOR_REVIEW、是否另授权后续工作由 lead 与独立复核决定；当前不宣布 E1 完成、不派发、不发布，也不把 material-match 解释为真实原件或联合验证/释放。

## 经验系统交付检查

- adopted：无；任务包 experience.candidates 为空，无可采纳候选。派发前记录只作为边界事实，不虚构候选或采纳。
- not adopted：无候选可评估；operator ledger 可读但 7 条无匹配，project 无匹配，starter-kit 通用经验目录缺失、未检索状态 unavailable（不能写成无匹配）。任务包 rejected 为空；不推断未检索来源。
- new：无新增。未改 docs/kit、未写经验账本或伪造操作账本；本任务三源边界与实查 unavailable 原记录照实保留。

## 本次发现

无新增

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受本切片为 READY_FOR_REVIEW 并安排独立复验，然后决定是否进入后续流程？
- options: 按独立复验结果评定接受 / 要求补证或修正 / 停止本候选；任何后续范围或发布均需另行明确授权。
- recommendation: 先由另席独立复算复演并由 lead 评定；本 builder 不自行定案，不据本回执宣布 E1 完成或释放。
- consequence: 在独立复验与 lead 评定前，本切片仅为待复核交付，无运行迁移、无释放动作。
