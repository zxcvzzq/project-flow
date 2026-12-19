# PF-LAYOUT-03 R1 C8–C9 验证与证据复算

本文件是 builder 对 R1 清洁重做的时序自检与复算记录，不是独立审计、正式 gate 或验收。R1 从 S 新建隔离交付仓、验证仓、attempts 和日志；旧交付、旧 F、旧审计与旧 attempts 原样保留，但不作为本链实测证据。完整脱敏原输出只在仓外 rework/builder-work，不作为仓库第 14 个新增文件；交付物为八份证据 Markdown、attempts.jsonl、manifest.json、两份源码/测试与回执。

## 受测对象与隔离

- S（PF_LAYOUT_BASE）=e05f023aefb3c1ed70d040018f72cec584133ad6；交付仓 /private/tmp/pf-layout-03.CFfQxm/rework/repo，新分支 layout/pf-layout-03-rework。V=/private/tmp/pf-layout-03.CFfQxm/rework/verify/repo 起步 detached clean at S（540 commits，tree f4b662f12bd8aa69805c178eba1e1976433a0380），只同步两份受测文件为未跟踪普通文件并核 SHA；不提交 V，不同步证据、不装包、不改锁文件。
- 最终受测源 SHA-256：src/core/fixed-layout-custody.ts=15ae2e284b558b34d1e3ac0531d5b878ab4fb8fde5dd98beeaee32e543e2ef5c（2046 行，100350 字节）；tests/fixed-layout-custody.test.ts=339669be68d415919da3841892f3691aaa8275ae45cef920a2f2576785e486d2（2518 行，158708 字节）。各次受测摘要、输入快照见 attempts.jsonl；最终六命令前后两份摘要与 V 的未跟踪副本一致，V HEAD 仍为 S。
- 固定工具 Node v24.14.1、npm 11.11.0、git 2.34.0。每次 shell source rework/builder-work/env.sh，逐次导出 PF_LAYOUT_BASE=S、隔离 HOME/FLOW_HOME/XDG_CACHE_HOME/XDG_CONFIG_HOME/XDG_DATA_HOME/NPM_CONFIG_CACHE/TMPDIR（均在 rework/verify-env 下）、NPM_CONFIG_OFFLINE=true、GIT_CONFIG_NOSYSTEM=1、GIT_CONFIG_GLOBAL=/dev/null、GIT_CONFIG_COUNT=0、GIT_TERMINAL_PROMPT=0、固定 PATH，并清除 NO_COLOR、FORCE_COLOR、NODE_OPTIONS。无 hooks、无网络、无共享配置写入。
- 每次内容验证/调试复跑统一经 builder-work/run-attempt.mjs：先快照两份受测文件，spawn 同步执行并超时 580000 ms，保存 stdout/stderr，再只追加 attempts.jsonl。记录 seq、真实 at/endedAt、phase、executor、sessionId、setupCommit=S、完整命令、cwd、环境概要、两份 testedSha256、快照路径、exit/signal/timedOut、原始输出及 SHA、stderr 及 SHA、输出摘要。运行入口使用至少 600000 ms 的工具等待时间，避免 120 s 截断冒充结果。
- 03 测试的 C5–C7 写入只在 PF_LAYOUT_03_FIXTURE_PARENT 核准 B03（uid 501、dev 16777233、ino 155819141、mode 0700）内自建 mkdtemp X 并在 finally 清理；C1 复核 B03 身份并拒绝 B02/错 mode/错路径。B02（uid 501、dev 16777233、ino 154808440、mode 0700）经核准只供历史 02 原测试经 PF_LAYOUT_FIXTURE_PARENT 使用，不改其测试或父目录，不作为 03 夹具。

## AUD-02 修复与独立回归

- src/core/fixed-layout-custody.ts:1266 的签发事件时间下界从 expected.decision.validFrom 改为 expected.issuance.from；条件为 `if (input.event.at < expected.issuance.from || input.event.at >= expected.issuance.until) return reject('time', 'ISSUANCE_TIME_WINDOW');`。now 的签发窗仍由 checkWindow 检查（ISSUANCE_NOT_YET_VALID/ISSUANCE_EXPIRED），审批窗的事件/时钟约束仍由既有路径执行。
- tests/fixed-layout-custody.test.ts:1377–1400 是独立 AUD-02 回归（不替换既有 1346–1375 的五窗边界测试）：now=ISSUE_FROM、at=ISSUE_FROM-1 拒绝 time/ISSUANCE_TIME_WINDOW；now=from、at=from 接受；now=until-1、at=until-1 接受；now=until-1、at=until 被事件时序检查拒绝 time/TIME_IN_FUTURE（半开上界不可签发）；now=from-1 报 ISSUANCE_NOT_YET_VALID；now=until 报 ISSUANCE_EXPIRED。
- 首版新增边界测试额外假设审批下界事件 at=APPROVAL_FROM-1 可走到签发动作；但 authority.seenAt=ISSUE_FROM 更晚，prepareCall 合法地先报 time/CLOCK_ROLLBACK。seq2 保留该真实失败；随后只删除这个与审计要求无关、且违反事件时序前提的测试块，保留上述六个审计边界断言，seq3 重跑 27/27 通过。没有弱化核心检查。

## C8 先红、失败与逐次落账（attempts.jsonl）

- seq1 是本 R1 第一条真实内容运行：在 V 运行最小红例 `node --test tests/fixed-layout-custody.test.ts`，core 为可导入占位（SHA-256 98a372e0cfba228d47a56444175733a4d83c4ef1c32a6e95cc706cfc06754a42，148 字节），test 为最小 encodeCanonical 断言（SHA-256 c9a9383f7415c09670fc3bedfc8a489e1ae506cdf26700d63fbefab401772d10，288 字节）。真实 AssertionError：actual ''、expected '{"a":"x","b":1}'；tests 1、pass 0、fail 1、skipped 0，exit 1、signal null、timedOut false。原始 stdout `/private/tmp/pf-layout-03.CFfQxm/rework/builder-work/attempts/01-first-red-canonical.out` SHA-256 e3eedcacab4424d26b56d89f5775778032a2068974b1c4afb17d0f0fba210584，stderr 空 SHA e3b0c442…；快照在 attempt-snapshots/1。不是缺模块、权限拒绝或无关断言。
- seq1 落账故障如实披露：证据目录当时尚未建立，执行完成后的 appendFileSync 报 ENOENT，导致该次运行在结束后短暂未落账；原始 stdout/stderr 和输入快照完好。在任何下一次内容运行前建立目录，从原始产物计算 SHA/统计并追加 seq1，`at` 取 stdout mtime UTC、`atBasis` 明示没有捕获真实开始时刻，`loggedAt` 与 `logIncident` 记录故障与恢复经过；随后 runner 增加 mkdirSync。seq1 不是补造，也没有隐藏调试复跑。
- 首红之后才写入完整核心与 C1–C7 测试、再应用 AUD-02 修改。seq2 运行完整定向套件得到 tests 27、pass 26、fail 1，失败即上述新测试的 CLOCK_ROLLBACK 前置条件（raw attempts/02-02-r1-targeted-after-aud02-fix.out，SHA 6782aa36…），退出 1；随后仅修测试，seq3 重跑同一命令 tests 27、pass 27、fail 0、skipped 0、duration 1413.431334 ms，退出 0（raw attempts/03-03-r1-targeted-aud02-boundary-retry.out，SHA 819d86e3…）。
- seq4 `node --test tests/fixed-layout.test.ts` 退出 0，tests 9、pass 9、fail 0、skipped 0（raw 04-04-r1-layout-01-regression.out，SHA 07647bd1…）。seq5 `node --test tests/fixed-layout-init.test.ts` 退出 0，tests 33、pass 33、fail 0、skipped 0（raw 05-05-r1-layout-init-02-regression.out，SHA 31e76e25…）。seq6 `npm run typecheck` 退出 0，无诊断（raw 06-06-r1-typecheck.out，SHA a49c5e25…）。
- seq7 证据写定前预检 `npm run check` 退出 0：typecheck + 全套 `node --test tests/*.test.ts`，tests 1283、pass 1283、fail 0、cancelled 0、skipped 0、todo 0，duration 202524.138541 ms（raw 07-07-r1-preflight-full-check.out，SHA 7f69bae7…）。seq8 预检 `npm run docs:check` 退出 0：文档校验通过（启动包 v4.6，工具 0.1.0）（raw 08-08-r1-preflight-docs-check.out，SHA bde2c7b4…）。seq2–8 stderr 均空，SHA e3b0c442…。以上均真实通过 runner 追加，未复制旧 attempts 或旧日志。
- 此后的内容只写证据、清单与回执，不改变两份受测文件。最终六命令与完成文档后的复核行按时间继续追加，实际命令、摘要、退出/信号、原始日志路径和 SHA 全部以 attempts.jsonl 及仓外原输出为准；没有未落账的调试复跑。

## 最终六条命令（seq9–seq14）

六条命令均经同一 runner 在 V 执行，实际退出均为 0、signal null、timedOut false、stderr 空（SHA e3b0c442…）。

| seq | V 内命令 | exit | 实际关键输出（node 测试汇总/工具） | 原 stdout SHA-256 |
|---:|---|---:|---|---|
| 9 | node --test tests/fixed-layout-custody.test.ts | 0 | tests 27、pass 27、fail 0、cancelled 0、skipped 0、todo 0，duration 1569.519875 ms；C1 5、C2 5、C3 5、C4 5、C5 2、C6 3、C7 2 均实跑。 | 457581ec1ffc6fc2d699d5f051780def58b9d079fdc45dc4264acc744e1c8c47 |
| 10 | node --test tests/fixed-layout.test.ts | 0 | tests 9、pass 9、fail 0、cancelled 0、skipped 0、todo 0，duration 5152.830375 ms；01 既有回归未改其测试。 | 2704796e5967e4f6cc77e76d100960599dbfdc5e2590a7792bd64fce4a1054ed |
| 11 | node --test tests/fixed-layout-init.test.ts | 0 | tests 33、pass 33、fail 0、cancelled 0、skipped 0、todo 0，duration 66664.123541 ms；02 原测试只用核准 B02。 | 9f67d8a187d25b8d729f636ff79a0c000d411158f0d7c093d90f6ebb784112da |
| 12 | npm run typecheck | 0 | project-flow@0.1.0 typecheck → tsc --noEmit；无诊断。 | a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024 |
| 13 | npm run check | 0 | typecheck + 全套 node --test tests/*.test.ts：tests 1283、pass 1283、fail 0、cancelled 0、skipped 0、todo 0，duration 183805.226958 ms；zero ✖，非挑选组。 | 41acd85dd0883da7204dfe64de0a78ad41cd771d88505792592b4635881fa59e |
| 14 | npm run docs:check | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0）。 | bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880 |

原 stdout/stderr 均在 /private/tmp/pf-layout-03.CFfQxm/rework/builder-work/attempts/，准确路径、开始/结束 UTC、摘要与退出/信号见 attempts.jsonl 的 seq9–14。最终 27/9/33 是三条定向命令的实跑计数；1283 是完整 npm run check 包含全仓测试，不等于把 27+9+33 冒充全套。此表回填只改本证据文本、不改受测文件；回填后另以 seq15 对写定的仓库文档重跑 `npm run docs:check`，实际退出与输出见 attempts.jsonl seq15。仅证明合成技术回归、隔离工作区与文档校验，不是独立复核、正式 gate 或验收。

## 清单复算、C9 负例与回执边界

- 八份证据与 attempts.jsonl 最终写定后生成 manifest.json，只列八份 Markdown 与 attempts.jsonl 九项，逐项 bytes/sha256 由实际文件复算；sourceSha256 只列两份受测文件，不含 manifest 自身、回执或未来 commit OID；含 taskId、planVersion、setup=S 与真实执行者信息。清单后只在 B03 身份核对通过的 mkdtemp X 内做缺件、额外件、同长度字节翻转、路径越界等只读/合成负例，finally 清理，不篡改交付物，也不新增仓库文件。实际结果见回执与其仓外留证。
- 回执 docs/engineering/tasks/交付-PF-LAYOUT-03.md 不属于 manifest.files。先提交内容 D（两份源码/测试、八份 md、attempts、manifest，共 12 件），再把实际 D 完整 OID 写入回执 verified_against 并单独形成 F；回执 SHA、F、check-return 与 git 写集是内容冻结后的交付步骤，不以本文件的预写文字冒充已完成。正式 gate、合入、push、发布、真实 C2/C7/E1 均不在 builder 操作范围。
