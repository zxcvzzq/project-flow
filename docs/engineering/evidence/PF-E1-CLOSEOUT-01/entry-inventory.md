# C1 · 逐入口现状与接线（独立只读读回）

- 审阅对象（subject main）：9a93f99430a6f7bc52c80a367af9254d89f5dc77，tree d5bbd5423295e8b1b51c301bb3b106390dfb39ca（git rev-parse HEAD^ 与 HEAD^^{tree} 实读，cwd=/Applications/My_everything/dsh/project-flow）。
- 本次交付 base：lead 的 setup 提交 57f35af885076df1d8e399daa048603d88b9c825（tree 65c854cd67186a1172db18d69ae24b7491be9ee9 = subject main tree + 本审计任务包/任务书两个文件）。源码、测试与 subject main 字节一致，故代码锚以 subject main 为准并用当前工作树实读。
- 四入口共享 E1-A；四个入口共享同一 task/book 原始字节快照读取与纯函数准入。

## 共享流程（同一实现，四入口都调用）

1. src/commands/e1-admission.ts:87 captureE1Admission：一次读取 task 原始字节（strict UTF-8）与 book 原始字节（缺失/不可读分别建模），在 :161 调用 decideE1Admission。
2. src/core/e1-admission.ts:114 decideE1Admission（纯函数，不读文件/环境/时钟）：
   - :115-117 taskEncodingValid=false → refuse(legacy, task-encoding-invalid)；:118-126 JSON.parse 失败或非对象 → refuse(legacy, task-json-invalid)。
   - :127-129 无 own authoring 属性 → allow(legacy, legacy-no-authoring)；旧包政策原样保留，旧 dispatch contract seal 仍是独立检查（dispatch.ts:400-406）。
   - :131-161 有 authoring：先核对 identity(id/plan_version) 与快照一致；validateAuthoring + assertAuthoringDeclaration（src/core/authoring.ts:153、195）校验 seat=Astra 或 waiver.substitute、output_ref=<session>/<task-id>/v<plan_version>、waiver 形状与 content_sha256 64 位小写十六进制。
   - :163-180 book 缺失/不可读/非 strict UTF-8/含 CR/含 NUL 分别拒绝。
   - :181-199 extractBookDeclaration 读 book frontmatter 唯一 content_sha256；canonicalAuthoringTaskBookDigest（src/core/authoring-source-evidence.ts:201-208：ordered task JSON 去除 authoring.content_sha256 与 dispatch_contract.seal_sha256 后与 extractBook(book).body 组成数组哈希）必须同时等于 book 声明（:192-194）与 task.authoring.content_sha256（:195-197），两处相等才 :198 allow(authoring, authoring-canonical-verified)。
3. 口径校正（非 Finding）：book frontmatter 只回写 content_sha256，不复制 seat/output_ref/waiver；三字段由任务包 authoring 解析/校验并被 canonical 摘要（覆盖 task JSON 的 authoring 投影）绑定。现行代码的相等关系是 canonical 摘要 == book 声明 == task.authoring.content_sha256，不是三字段在两份文档各复制一份相等。
4. 拒绝先于副作用：brief/dispatch 的 --out 哨兵不被改写；run/managed 在持久化/预留/启动之前拒绝（C2/C3 测试名与 C3 读回）。

## 四入口现状（恰好四行）

| 入口 | 入口函数与当前代码锚 | 接到的公共流程 | 适用的已验收分片与 lead 验收记录 | 负责该入口边的测试/读回证据 | 本入口“不适用”的能力 |
|---|---|---|---|---|---|
| brief | runBrief src/cli.ts:770 → generateBrief :799 → src/commands/brief.ts:249、:255 调用 captureE1Admission/decide | 同一 task/book 原始字节快照 → captureE1Admission → decideE1Admission；有 authoring 走 canonical 三方相等，无 authoring 走 legacy allow | E1-A PF-E1-FOUR-ENTRY-01；审查-PF-E1-A-2026-12-23.md（status ACCEPTED_WITH_LIMITATION，结论 :14、:16，采纳 :34-35） | tests/e1-four-entry.test.ts 26/26（C2 brief 成功与显式 --book、legacy 不变；C3 brief 拒绝不写 --out 哨兵；四入口同一失败快照给出相同稳定 reason code）；logs/e1-four-entry.log | 不适用预算(B1/B2/B3/E1-C/E1-D)、证据、续写：brief 没有 attempt 与执行器；不是缺口 |
| dispatch | runDispatch src/cli.ts:843 → buildDispatchPrompt :875 → src/commands/dispatch.ts:312、:319 调用准入；存在 dispatch_contract 时 :400-406 走旧 contract seal（canonical 先于旧 seal） | 同一 task/book 原始字节快照 → captureE1Admission → decideE1Admission；authoring 走 canonical 三方相等，legacy 不因 E1-A 被改政策，旧 seal 仍独立核验 | E1-A PF-E1-FOUR-ENTRY-01；审查-PF-E1-A-2026-12-23.md（:14、:16、:34-35） | tests/e1-four-entry.test.ts 26/26（C2/C4 dispatch 成功与 legacy 不变、canonical/book 不匹配不写 --out、旧 seal 坏拒/好通过、seal 与 canonical 各自独立拒绝）；logs/e1-four-entry.log | 不适用预算/证据/续写：dispatch 只生成可粘贴提示，不执行；不是缺口 |
| run（foreground） | runRun src/cli.ts:919 → runTask :1008 → src/commands/run.ts:589、:694 调用准入 | 同一快照 → captureE1Admission → decideE1Admission；authoring/legacy 同共享流程 | E1-A；E1-B1 PF-RUN-BUDGET-01（审查-PF-RUN-BUDGET-01-2026-12-23.md）；E1-B2 PF-RUN-EVIDENCE-02（审查-PF-RUN-EVIDENCE-02-2026-12-23.md）；E1-B3 PF-RUN-CONTINUE-02（审查-PF-RUN-CONTINUE-02-2026-12-23.md）；E1-D PF-RUN-BUDGET-EVIDENCE-01（审查-PF-RUN-BUDGET-EVIDENCE-01-2026-12-23.md） | tests/e1-four-entry.test.ts 26/26、tests/run-budget.test.ts 25/25、tests/run-evidence-runner.test.ts 32/32、tests/run-continue-runner.test.ts 40/40、tests/run-budget-evidence-runner.test.ts 30/30（本次实跑，logs/*.log 与 logs/node-test-six.log） | 不适用 E1-C（managed 专属预算生命周期）；含 B3 的组合与 evidence+dry-run 为未支持/输入拒绝（见 scope-limitations.md），不是“不适用” |
| run --managed | runRun src/cli.ts:919 的 managed 分支 :976-1002 → acceptManagedRun :982 → src/commands/managed-job.ts:587、:604 调用准入（accept 时准入；之后 job start/handoff 使用冻结 plan） | 同一快照 → captureE1Admission → decideE1Admission；预算仅 E1-C 冻结绑定（budgetBinding 进入冻结 plan），无 E1-C 选项时保持旧形状 | E1-A PF-E1-FOUR-ENTRY-01（审查-PF-E1-A-2026-12-23.md）；E1-C PF-RUN-BUDGET-02（审查-PF-RUN-BUDGET-02-2026-12-23.md，结论 :14、范围 :36） | tests/e1-four-entry.test.ts 26/26（C2 managed 准入优先于 ledger/stateDir 副作用）；tests/managed-job-budget.test.ts 24/24；tests/managed-job-cli.test.ts 既有边界（本次未单跑，见未验证） | B2 run-evidence、B3 run-continue、E1-D 前台预算×证据组合不适用 managed（CLI :970、:977 显式拒绝 managed+续写/证据）；B1 前台预算 helper 不直接用于 managed，managed 预算由 E1-C 单独接线 |

## E1-A 别名覆盖（不算第五入口）

- src/commands/auto.ts:406 → generateBrief（auto next 共享 brief 准入）。
- src/cli.ts:1323 → runTask（model explain dry-run 共享 run 准入）。
- plugin/mcp-server.mjs:484 case flow_brief → CLI brief（MCP 与 CLI brief 同源别名）。
- 以上仅列作共享准入覆盖；不被计为独立入口，不被用来扩写已验收范围。

## 读回小结

- 四入口调用链与任务书锚点一致；未发现入口漏接、绕过共享准入或调用链断言错误。
- 未支持组合与未验证项另见 scope-limitations.md；本表不把未支持能力计为缺口，也不把“不适用”计为缺口。
