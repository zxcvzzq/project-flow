# 作者自检清单（Astra 作者席）

> 配合 `skills/project-flow-author/SKILL.md` 使用。它只用于作者起草与交付前自检，不是签发、验收或 gate 结论。作者不直接改实现；只读 reviewer/auditor 不写源码或测试。
> 用法：在仓库根逐项运行命令并读回输出，把 cwd、完整命令、exit code、关键输出记入证据；全部勾上才交 lead 审签。口头声明不算自检；未运行的项写“未验证”并停报。

## 1. 范围与授权

- [ ] 已读到 lead 的批准范围与冻结基线（完整 OID）；任务包 JSON、正式任务书和 `required_reading` 已读。未批准、范围冲突或基线不清时已停报，未开工。
- [ ] 核对写集：`allowed_paths` 内只写授权文件，`forbidden_paths` 与实际 git diff 无交集；不含旧任务、旧证据目录、账本、kit 或配置。读回：`git diff --name-status --no-renames <S>`、`git status --porcelain`；`node src/cli.ts task validate --task=<file> --json` 预期 exit 0。
- [ ] 任务 id、证据目录与回执路径一致：`docs/engineering/evidence/<ID>/C<N>.md` 和 `docs/engineering/tasks/交付-<ID>.md` 用的是当前 ID，没有借用旧任务证据目录（目录名旧 ID ≠ 当前 ID 即停）。
- [ ] 角色与判据相容：role 为 `builder` / `ops` 才有写实现判据和写集；`reviewer` / `auditor` 是只读，判据只读证据/回执与给结论，没有给只读角色派写源码或测试；`node src/cli.ts task validate --task=<file> --json` errors 为空（无 `ROLE_READ_ONLY_PATH` / `CROSS_ROLE_WRITE_PATH`）。
- [ ] 非目标与红线已确认：不改运行时代码/旧记录/依赖/配置，不联网、不真实模型、不读凭据、不写外部状态；不自行签发、不跑 gate、不 push。

## 2. 单一来源与摘要

- [ ] **任务包 JSON 是唯一机器事实源**：判据、写集、角色、预算、authoring 从 JSON 读；没有用 lead 摘要或压缩提示替代任务包/任务书，没有漏写 C1 或任何明示条件，没有增加未批准条件。逐条对照任务包 `criteria` 全项。
- [ ] lead 摘要与完整合同逐项核对过；有漏项已报 lead 重发，不按摘要缩范围。`node src/cli.ts task validate --task=<file> --json` 的 `errors` 逐条读回；交付阶段 `node src/cli.ts check-return --task <task.json> --receipt <receipt> --repo . --base <S> --json` 的 CR-02 覆盖所有判据 id。
- [ ] 任务书由 JSON 渲染并读回：`node src/cli.ts brief --task=<file> --out=<scratch-file> --force` exit 0，读回 `<scratch-file>` 与正式任务书一致；没有手写第二份冲突副本，书中写集/判据/角色/文档影响与 JSON 一致。
- [ ] **文档影响声明可核**：任务包 JSON 的 `doc_impact`（每个 `update` 路径或 `note`）与任务书 `## Document impact`、回执 `## 变更文件` 和实际 `git diff --name-status --no-renames <S>` 相互核对；已声明的路径必须实际改动且出现在回执，缺失声明只提醒补写（不是自动失败），无文档更新时写明 `note`。
- [ ] `authoring` 声明形状合法：`seat`、`output_ref`、`content_sha256` 齐全，`content_sha256` 为 64 位小写十六进制，可选 waiver 三字段非空；`node src/cli.ts task validate --task=<file> --json` exit 0。
- [ ] **输出引用段数与 `plan_version` 一致**：`output_ref` 恰为三段 `<session>/<id>/v<正整数>`，第 2 段等于任务 id，第 3 段等于 `v<plan_version>`（`v1` 对 `plan_version: 3` 必须改成 `v3`）；改版本时同步重算摘要。
- [ ] **canonical 摘要核对**：运行 SKILL.md §2.2 的 `canonicalAuthoringTaskBookDigest(raw, book)` 完整命令，读回 `equal:true` 且 exit 0；任务 JSON `authoring.content_sha256` 与任务书前置唯一摘要行相同。没有用 `canonicalPlanningPackageDigest` 的 planning-only 结果冒充联合摘要或权威绑定。
- [ ] 边界表述诚实：说明现行 `validateAuthoring` 只验证声明形状与包内绑定，不读原稿、不重算摘要、不证明来源；不声称 PF-AUTHOR-01B 已完成或已自动强制；不把 synthetic-only 检查当生产证明。

## 3. 路径角色与命令可执行

- [ ] 每条判据（C1、C2……）都有执行路线：执行角色、工具、工作目录（cwd）、输入、精确命令或发现命令的方法、预期退出码、关键输出、证据路径、失败时如何记/停；缺一项即补。
- [ ] 判据命令真实存在且能按给定 cwd 运行：先用 `node src/cli.ts help` 读回已注册命令与 flag，再读对应源码/测试确认参数；预期 exit code 与关键输出已写明，未知命令写清怎样发现和缺少哪个前置就停。
- [ ] 角色写集/禁改区已逐路径核对：`allowed_paths` / `forbidden_paths` 与任务书正文、回执 `## 变更文件`、实际 diff 一致；书说文件数与实际相符；不把目录或通配写进回执清单。
- [ ] 证据路径逐判据存在且位于授权目录；回执引用 `file:line` 都存在且在文件行数内；关键事实有真实命令+退出码+输出，不粘贴编造输出。
- [ ] **冻结长输入哈希**：若有长夹具/验证器，已冻结为只读文件并写明路径、原字节 `sha256`、完整调用命令、验证范围、不验证范围；没有把长脚本贴进书让人手抄，也没有把摘要冒充全文；运行前用 `shasum -a 256 <冻结路径>` 对账。无冻结长输入时写明“无”。
- [ ] **无占位、无旧任务路径**：任务书/回执/清单实例中没有未替换的 TBD / TODO / 待填 / `<...>` 占位符（命令模板的尖括号除外，实跑命令必须换成实值），没有旧任务 id、旧证据目录或旧回执路径；`node src/cli.ts task validate --task=<file> --json` 的 errors/warnings 已逐条读回。

## 4. 预算停止点与交付自检

- [ ] `estimate`（预算分钟、extension）与 `delivery`（requireCommit、checkReturn、base）已读并固定；不自行放宽、不改任务包合同、不越过预算继续；预算或前置不清即停报 lead。
- [ ] 已运行只读自检并读回：`node src/cli.ts task validate --task=<file> --json` exit 0、`ok:true`、`errors:[]`；canonical 摘要 `equal:true`；`npm run docs:check` exit 0；任务判据要求的其他检查（typecheck、测试）均有命令与 exit code。
- [ ] **先红后绿**：新增测试先在目标产物缺失时用同一命令真实失败（exit 1），再在同一条命令全绿（exit 0）；未弱化或跳过任何断言；证据保存两次命令、退出码、摘要与最终测试数。
- [ ] `npm run typecheck`、`npm run check`、`node --test tests/<file>.test.ts` 的结果已记录（exit code、通过/失败测试数）；没跑的项诚实写入“未验证”，不写成通过。
- [ ] `git diff --check <S>` exit 0 无输出；`git diff --name-status --no-renames <S>` 只含 allowed_paths 内普通文件；没有改既有测试、源码、kit、账本、旧任务/回执/证据或配置；`node src/cli.ts task validate --task=docs/engineering/tasks/<ID>.task.json --json` exit 0。
- [ ] 回执已按任务包 output_schema 写：frontmatter 六字段齐全，10 个 H2 顺序正确（一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现），逐条判据 C1… 有结论与证据，`## 未验证` 真实，`## 本次发现` 无新增或六字段，`## 需要决定` 写“无”或六字段。
- [ ] 交付自检 `node src/cli.ts check-return --task <task.json> --receipt <回执> --repo . --base <S> --json` exit 0、0 error；`git diff --check <S>` 通过；按合同完成本地提交 D，回执 blob 与提交一致（如 requireCommit）；未跑 gate、未 push。
- [ ] 已把任务包 JSON、渲染任务书、自检记录、未验证与未决交 lead 审签；没有自行签发、没有代替独立审计、没有在 lead 审签前派工或开始实施。
