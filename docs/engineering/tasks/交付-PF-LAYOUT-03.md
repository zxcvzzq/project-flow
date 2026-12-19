---
title: PF-LAYOUT-03 R1 交付记录
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: DSH subagent layout03-builder (runtime model deepseek-flash; session 68a965d0-9736-4df9-807e-d9f44abd5581; profile desktop; delegated builder subagent)
last_verified: 2026-12-19
verified_against: 9fc72f92183ab2e170b371d21df6a633e6a62517
---

# PF-LAYOUT-03 R1 交付记录

## 一句话结果

已按 R1 签发从 S 在新隔离分支 layout/pf-layout-03-rework 清洁重做：先取得行为首红并新建只含本次尝试的 attempts.jsonl，修复 AUD-02 的签发事件时间下界，重写 C1–C7 核心与独立边界测试、八份证据、清单和本回执；最终验证通过，内容提交 D2 为 9fc72f92183ab2e170b371d21df6a633e6a62517。本回执是 builder 自检的 READY_FOR_REVIEW，不是审计、正式 gate 或验收结论。

## 变更文件

- `src/core/fixed-layout-custody.ts`
- `tests/fixed-layout-custody.test.ts`
- `docs/engineering/evidence/PF-LAYOUT-03/scope.md`
- `docs/engineering/evidence/PF-LAYOUT-03/binding.md`
- `docs/engineering/evidence/PF-LAYOUT-03/integrity.md`
- `docs/engineering/evidence/PF-LAYOUT-03/issue.md`
- `docs/engineering/evidence/PF-LAYOUT-03/recovery.md`
- `docs/engineering/evidence/PF-LAYOUT-03/revocation.md`
- `docs/engineering/evidence/PF-LAYOUT-03/effects.md`
- `docs/engineering/evidence/PF-LAYOUT-03/verification.md`
- `docs/engineering/evidence/PF-LAYOUT-03/attempts.jsonl`
- `docs/engineering/evidence/PF-LAYOUT-03/manifest.json`

以上 12 项为内容提交 D2 相对 S 的全部新增文件；本回执随单独的回执提交 F2 新增，不计入内容变更声明。未修改任务包、任务书、01/02 文件、既有源码、配置、台账、审计记录或原件。

## 逐条判据结论

- **C1 — 范围、权限与夹具身份：自检通过。** 测试核对 S 的对象身份、J..S 仅新增任务包与任务书、允许写集、判据与经验记录；B03 只用任务书核准的绝对路径并查 uid/dev/inode/mode，错误路径、B02 当 B03、父目录及错误 mode 均拒绝且不 skip/fallback；能力令牌伪造、错对象、重放、越 scope、过期、错 principal/writer seat 均在读取输入前拒绝。无默认写入口的静态扫描与模块依赖保持检查通过；详见 scope.md。
- **C2 — 绑定、规范编码、摘要与原始字节：自检通过。** 独立实现的规范 JSON、SHA-256、git blob 校验与核心结果交叉一致；包、书、作者源、决定和批准材料的原始字节翻转、截断及声明字段重算均按 binding 或 integrity 拒绝；对象摘要、输出引用、目标父提交、路径、blob、角色与授权动作均参与绑定；未把摘要当作签名。详见 binding.md。
- **C3 — 严格解码、追加账本与锚点：自检通过。** 严格 JSON 对重复键、尾随数据、非法 UTF-8、孤立代理和数值边界拒绝；链序号、前摘要、角色、principal、动作、时间次序、事件 ID 和节点摘要的逐项篡改均被拒绝；自洽重写前缀、截断回放与旧锚点不会获得使用权。独立重算节点摘要及历史检查区分完整与当前可用，详见 integrity.md。
- **C4 — 五角色流程与窗口：自检通过。** A 声明、P 决定、K 做 B0、V 做 R0、L 发行的正例按序追加；未造 R1/B1 不得使用，非法角色、principal、能力、状态、审批拒绝、未登记保管材料及窗口边界均拒绝；审批、发行、B0/B1 与 R0/R1 的时间绑定、登记及可重复使用的无副作用检查通过。AUD-02 修复后 event.at 自身满足签发半开窗 [issuance.from, issuance.until)，now 的签发窗校验不变；新增独立边界回归覆盖 from-1 拒、from 收、until-1 收、until 拒与 now 出窗仍拒。详见 issue.md。
- **C5 — 独立恢复与隔离：自检通过。** 从独立 B1 副本恢复到空根时，主目录被重命名隔离，私有读源审计只读到独立副本的 manifest 与对象；恢复结果独立重算链、清单与证明摘要；受测核心禁止主目录历史作为现时权威。26 个拒绝情形覆盖来源、隔离、新鲜根、实例复用、窗口、登记、重读、清单头与项内容；磁盘故障只在 B03 自建 X 中注入，主目录与哨兵未改，详见 recovery.md。
- **C6 — 撤销与封存优先：自检通过。** 发行前撤销 approval、发行后撤销 issuance 与 approval 的正例、角色/principal/能力/目标/即时生效校验、幂等重试和同事件改体冲突均有断言；撤销后发行、审批、使用及旧快照回放均被拒绝，当前拒绝不抹去历史完整事实。B2/R2 在隔离根从撤销后的四节点链恢复，旧链与当前锚点不一致只报未知且不授予权威；详见 revocation.md。
- **C7 — 效果边界与故障：自检通过。** 24 个前置失败和 5 个磁盘故障注入均未产生假成功、权威回填、主目录发布、锚点回退或受保护文件改动；真实核心零 I/O，私有磁盘适配器只在测试文件内未导出且只写 B03 自建 X。短读、缺项、越界读、中断写、回读不一致和头切换竞争的断言及清理通过，详见 effects.md。
- **C8 — 先红后绿与逐次落账：自检完成。** R1 从空 attempts 开始：seq1 是可导入占位核心上的真实行为断言失败（canonical 编码 actual 空串、expected 规范 JSON），不是导入/权限/无关错误；seq2 新增边界测试因事件时刻早于 seenAt 被核心合法报 CLOCK_ROLLBACK 的真实失败保留，修正该测试前提后 seq3 全绿；最终六命令见 seq9–14，回填验证表后另以 seq15 再核 docs:check。所有运行、失败和首条落账工具异常均如实记录，未复制旧 attempts/旧日志或补造历史，详见 verification.md。
- **C9 — 清单、负例与回执绑定：自检完成，F2 后终检由 lead 复核。** manifest 仅列 8 份 Markdown 与 attempts（9 项）及两份源码 SHA，不含自身、本回执或未来提交；任务书 §5.3 只读脚本经实测通过。缺失、多出、改一字节与路径越界只在 B03 自建 X 的合成副本上验证为拒绝，清理无残留；回执前言绑定实际内容提交 D2，随后只以回执形成 F2，不预填 F2 的提交后 check-return 与最终 git 审核。

## 验证证据

- 固定对象：S=e05f023aefb3c1ed70d040018f72cec584133ad6，树 f4b662f12bd8aa69805c178eba1e1976433a0380；交付仓 /private/tmp/pf-layout-03.CFfQxm/rework/repo，分支 layout/pf-layout-03-rework。内容提交 D2=9fc72f92183ab2e170b371d21df6a633e6a62517，树 2d606a4b4178781ab6fed2b4b9d73e6e4f585f75，父提交为 S；D2 相对 S 为 12 项允许的新增文件。
- **AUD-02 修复：** src/core/fixed-layout-custody.ts:1266 的签发事件时间下界由 expected.decision.validFrom 改为 expected.issuance.from，条件为 `input.event.at < expected.issuance.from || input.event.at >= expected.issuance.until` → time/ISSUANCE_TIME_WINDOW；now 的签发窗仍由 checkWindow 校验，审批窗的事件/时钟约束保持。tests/fixed-layout-custody.test.ts:1377–1400 的独立测试实测：now=ISSUE_FROM、at=ISSUE_FROM-1 拒；now=from、at=from 收；now=until-1、at=until-1 收；now=until-1、at=until 被事件时序检查拒为 TIME_IN_FUTURE；now=from-1 报 ISSUANCE_NOT_YET_VALID；now=until 报 ISSUANCE_EXPIRED。既有 tests:1346–1375 的窗口测试保留。
- **隔离运行环境：** V=/private/tmp/pf-layout-03.CFfQxm/rework/verify/repo，HEAD=S，仅把最终两份受测文件作为未跟踪普通文件按 SHA 同步，不提交 V。每次 source rework/builder-work/env.sh：隔离 HOME、FLOW_HOME、XDG_CACHE_HOME、XDG_CONFIG_HOME、XDG_DATA_HOME、NPM_CONFIG_CACHE、TMPDIR（rework/verify-env 下），NPM_CONFIG_OFFLINE=true，GIT_CONFIG_NOSYSTEM=1，GIT_CONFIG_GLOBAL=/dev/null，GIT_CONFIG_COUNT=0，GIT_TERMINAL_PROMPT=0，清除 NO_COLOR/FORCE_COLOR/NODE_OPTIONS；无 hooks、无网络、无安装包。Node v24.14.1、npm 11.11.0、git 2.34.0。V 的 git 状态仅两份受测未跟踪文件。
- **先红（attempts seq=1）：** 在可导入占位核心（core SHA 98a372e0cfba228d47a56444175733a4d83c4ef1c32a6e95cc706cfc06754a42、148 字节；test SHA c9a9383f7415c09670fc3bedfc8a489e1ae506cdf26700d63fbefab401772d10、288 字节）上运行 `node --test tests/fixed-layout-custody.test.ts`，exit 1、signal null；tests 1、pass 0、fail 1、skipped 0；AssertionError actual ''、expected '{"a":"x","b":1}'。原始 stdout 在 builder-work/attempts/01-first-red-canonical.out，SHA-256 e3eedcacab4424d26b56d89f5775778032a2068974b1c4afb17d0f0fba210584；stderr 空。
- **逐次留痕与首条落账故障：** R1 的 attempts.jsonl 是新建文件，不含旧 attempts 行。seq1 首次运行后因证据目录尚未建立，runner 追加失败 ENOENT；原始 stdout/stderr 与快照完整保留，随后在任何下次内容运行前建目录，按原始产物计算 SHA/统计并追加 seq1，atBasis 明示 at 取 stdout mtime、loggedAt 与 logIncident 说明故障与恢复，并将 runner 增加 mkdirSync。这是真实首红，不是补造，也没有未披露的调试重跑。
- **seq2 真实失败与修正：** 完整定向套件 tests 27、pass 26、fail 1，exit 1；新增边界测试的额外 hApprovalLower 假设在审批下界安排事件，但当时 authority.seenAt 更晚，核心合法先报 time/CLOCK_ROLLBACK。保留 seq2；仅删除这个审计未要求且违反时钟前提的测试块，保留全部 AUD-02 边界断言，seq3 重跑 tests 27、pass 27、fail 0、skipped 0、exit 0。之后的阶段运行 seq4（01 原测试 9/9）、seq5（02 原测试 33/33）、seq6（typecheck）、seq7（预检完整 npm run check 1283/1283）、seq8（预检 docs:check）均 exit 0；原始输出/时间/摘要/SHA 逐行在 attempts.jsonl 与 rework/builder-work/attempts/。
- **最终六条命令（attempts seq9–14，均退出 0、signal null、timedOut false、stderr 空）：**
  - seq9 `node --test tests/fixed-layout-custody.test.ts`：tests 27、pass 27、fail 0、cancelled 0、skipped 0、todo 0；C1 5、C2 5、C3 5、C4 5、C5 2、C6 3、C7 2 全部实跑。raw stdout SHA 457581ec1ffc6fc2d699d5f051780def58b9d079fdc45dc4264acc744e1c8c47。
  - seq10 `node --test tests/fixed-layout.test.ts`：tests 9、pass 9、fail 0、skipped 0；既有 01 未改。raw SHA 2704796e5967e4f6cc77e76d100960599dbfdc5e2590a7792bd64fce4a1054ed。
  - seq11 `node --test tests/fixed-layout-init.test.ts`：tests 33、pass 33、fail 0、skipped 0；历史 02 原测试只用核准 B02。raw SHA 9f67d8a187d25b8d729f636ff79a0c000d411158f0d7c093d90f6ebb784112da。
  - seq12 `npm run typecheck`：exit 0，tsc --noEmit 无诊断。raw SHA a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024。
  - seq13 `npm run check`：exit 0；typecheck 与完整 tests/*.test.ts 共 tests 1283、pass 1283、fail 0、cancelled 0、skipped 0、todo 0，零失败行。raw SHA 41acd85dd0883da7204dfe64de0a78ad41cd771d88505792592b4635881fa59e。
  - seq14 `npm run docs:check`：exit 0，输出“文档校验通过（启动包 v4.6，工具 0.1.0）”。raw SHA bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880。seq15 在回填 verification.md 的最终结果表后对写定文档再次运行 `npm run docs:check`，exit 0、同输出、stderr 空；详见 attempts seq15。
- **清单复算与合成负例：** manifest.json 为 1892 字节，SHA-256=df28169acbda14a5731f5e6e3a05009d26266c92641d4d5604f28af6cc314a79。任务书 §5.3 只读脚本在交付仓 exit 0，stdout 为“manifest df28169acbda14a5731f5e6e3a05009d26266c92641d4d5604f28af6cc314a79 files 9”；证据目录恰 10 项（9 清单文件 + manifest）。c9-negative.mjs 只在 B03 自建 mkdtemp X 内：原样副本接受；缺 recovery.md 与多 extra.log 均 EVIDENCE_FILE_SET，scope.md 改一字节 EVIDENCE_FILE_SHA，清单路径逃逸 EVIDENCE_PATH_SET；输出 ok=true、checked=5、acceptedValid=1、rejected=4，finally 清理 residue=[]。清单生成辅助脚本首次路径检查把两份源码错拼入证据目录报 ENOENT，未写成任何清单；修正后重新生成并只读复算通过（此失败仅属清单生成脚本，不是受测内容验证，attempts 已由清单哈希锚定）。
- **最终受测与证据哈希：** core=15ae2e284b558b34d1e3ac0531d5b878ab4fb8fde5dd98beeaee32e543e2ef5c（2046 行，100350 字节）；test=339669be68d415919da3841892f3691aaa8275ae45cef920a2f2576785e486d2（2518 行，158708 字节）；manifest=df28169acbda14a5731f5e6e3a05009d26266c92641d4d5604f28af6cc314a79；attempts.jsonl 为 15 条 JSON 行、27677 字节（seq1–15，exit 依次 1,1,0..0）。交付 repo 与 V 的两份受测文件 SHA 相同。
- **夹具与残余：** B03=/private/tmp/pf-layout-03.CFfQxm/fixtures-03 原核准 uid 501、dev 16777233、ino 155819141、mode 0700；C5–C7 和 C9 全部写入只在自建 X，结束后 B03 为 0 条目、无残留。B02=/private/tmp/pf-layout-02.gDbciC/fixtures 核准 uid 501、dev 16777233、ino 154808440、mode 0700，只由历史 02 原测试使用；R1 的 seq5 与 seq11 两次 02 回归由原测试在 B02 内新增合成夹具目录，条目由 395 增至 455（60 项），未改测试或父目录、未把 B02 当 03 夹具；此新增为历史原测试运行残留，保留不清理。

## 未验证

- 本任务只交付合成、纯内存的固定布局保管核心及测试内私有磁盘适配器；没有真实签名、真实身份、真实保管服务、真实防回滚、硬件平台或生产数据验证，也没有执行真实 E1/正式 C2/C7。不能把本回执当作这些能力的证明。
- 验证只在当前 macOS 主机、隔离 V 与验证环境完成；未在其它 OS、真实外部存储或实际网络/系统服务上验证。交付仓按约束没有运行全套测试（测试只在 V 运行）。
- 未执行正式 gate、独立审计、正式验收、合入、push 或发布；ledger 与共享配置未改。F2 提交后的 check-return 原始结果及最终写集审核不在本回执内预填，需 lead 复核。

## 自决记录

- R1 清洁重做：在从 S 新建的隔离分支/仓库与验证副本进行，旧交付、旧 F、旧审计、旧 attempts 和旧日志保留只读，不作为本链实测证据。原因：按 R1 签发与 AUD-01 处置，避免继承旧链的缺口与污染。
- AUD-02：仅把签发动作 event.at 的下界改为 issuance.from，保持 now 窗和审批窗规则；新增独立边界回归并保留原有窗口测试。原因：按审查精确修复半开签发窗并验证会误接收的边界。
- 首红落账：seq1 的 runner 追加在证据目录不存在时报 ENOENT；在任何下一条内容运行前按原始产物补记 seq1，保持 mtime 推导说明、loggedAt 和 logIncident，随后修复 runner mkdirSync。原因：不隐藏落账工具故障，不伪造开始时间。
- seq2 失败：新增边界测试中的额外审批下界事件违反 seenAt 时间前提，核心报 CLOCK_ROLLBACK；仅删除该无关错误前提测试块，保留审计要求和既有窗测试。原因：失败是测试设置问题，不应弱化核心规则。
- 验证顺序：证据写定后运行最终六命令；回填 verification.md 的结果表后只改证据文本，再以 seq15 重跑 docs:check，并冻结 manifest 覆盖 8 md + attempts（9 项）。原因：避免预写通过结果，同时保持最终文档与清单可复算。
- 清单生成：辅助脚本首次把源码相对证据目录拼接导致 ENOENT，未写任何交付物；修正路径后生成并运行任务书只读复算及 B03 合成负例。原因：如实记录工具步骤，不修改受测内容或证据锚定后的 attempts。
- 文件与命名：证据固定为 scope、binding、integrity、issue、recovery、revocation、effects、verification；交付清单与测试中备份清单分开，不含自身、回执或未来提交，避免循环哈希。C9 负例只在 B03 合成副本上做，不动真证据。
- 提交边界：最终测试与证据冻结后先提交内容 D2，再仅把回执绑定 D2 并独立提交 F2；不 amend、不 rebase、不改 D2 的受测内容，不自行执行正式 gate/合入。
- 经验：任务包没有候选；不补造通用经验或 GEN 文件，不更改任何经验台账或 docs/kit。

## 需要人工复核

- 事实：最终六项验证在 V 中通过，C9 清单只读复算与合成负例通过，D2 绑定 12 项内容。需 lead 在 F2 上独立运行 check-return --base S、核对 D2/F2 的完整 OID/tree、S 后恰 13 项新增写集、工作树 clean、证据目录 10 项和包书未改；自检不能替代该复核。
- 事实：seq1 的 runner 追加故障在首次内容运行结束后发生并已按原始产物补记披露，任何下次内容运行前已恢复；seq2 的真实测试设置失败与 seq3 修正重跑均已记录。需 reviewer 判断该落账经过和 AUD-01/02 修复是否满足 R1 要求。
- 事实：B02 仅供历史 02 原测试，两次运行后其内新增 60 个测试自建合成夹具项（395→455）；B03 为 0 项。需 reviewer 核对该使用边界和残余现状。
- 事实：范围仅为合成核心与合成夹具，未做真实保管/签名/平台与正式 gate/验收。需 reviewer 确认该范围符合任务书，不应把本回执解释为真实安全能力或验收结论。

## 经验系统交付检查

- 采用：无候选可采纳。
- 未采用：无候选；lead 的 lesson suggest --include-kit 记录为 operator 无命中（库有 7 条）、project 无命中、kit unavailable（目录不存在，不是无命中）。不造候选、不新建 GEN 文件。
- 新增：无新增经验、知识或规则；未改项目经验台账、operator 台账或 docs/kit。

## 本次发现

无新增

## 需要决定

无
