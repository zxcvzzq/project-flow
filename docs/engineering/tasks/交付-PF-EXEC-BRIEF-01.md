---
title: 交付记录 · PF-EXEC-BRIEF-01 单一来源执行合同编译器与漂移预检
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-exec-01
last_verified: 2026-12-22
verified_against: 568b2824357fab000caa68cd1fd53a74f5890494
---

# 交付记录 · PF-EXEC-BRIEF-01 单一来源执行合同编译器与漂移预检

## 一句话结果

新增纯函数执行合同核心 src/core/exec-contract.ts、仅用 Node 内置模块的独立入口 src/tools/exec-contract.ts 与 26 个 node:test；从冻结任务包、任务书与显式 runtime 事实（真实 git 只读核验）生成确定、完整、可复算的合同，拒绝摘要/身份/占位/角色路径/运行时漂移及合同或 supplement 篡改。实现与证据在本地提交 I `568b2824357fab000caa68cd1fd53a74f5890494`；本回执封存在其后的本地提交 D 中。`npm run check` 由 lead 在 DSH danger-full-access、运行 HEAD `1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb`（当时 clean）代跑：exit 0，tests 2026 / pass 2026 / fail 0 / cancelled 0 / skipped 0 / duration_ms 279799.085；此前 4 条 watchdog 失败根因是 workspace-write 沙箱 `/bin/ps` EPERM（非代码缺陷），C1–C6 均已满足。仍保留其它未验证范围，status=DONE_WITH_UNVERIFIED。

## 变更文件

- `src/core/exec-contract.ts`
- `src/tools/exec-contract.ts`
- `tests/exec-contract.test.ts`
- `docs/engineering/evidence/PF-EXEC-BRIEF-01/C1.md`
- `docs/engineering/evidence/PF-EXEC-BRIEF-01/C2.md`
- `docs/engineering/evidence/PF-EXEC-BRIEF-01/C3.md`
- `docs/engineering/evidence/PF-EXEC-BRIEF-01/C4.md`
- `docs/engineering/evidence/PF-EXEC-BRIEF-01/C5.md`
- `docs/engineering/evidence/PF-EXEC-BRIEF-01/C6.md`

## 逐条判据结论

- **C1 通过**：`src/core/exec-contract.ts` 暴露纯函数 `compileExecContract`/`checkExecContract`，`src/tools/exec-contract.ts` 仅 import node:* 与本地 core；compile/check 退出码 0/1/2 契约、无 --force 拒覆盖、失败不写半成品、重编字节一致由 6 个 C1 测试锁定。命令：`node --test tests/exec-contract.test.ts`；证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C1.md`。
- **C2 通过**：合同按固定顺序包含身份、双份原字节 sha256、完整性范围、全部 6 条 criteria 原文、全部路径/条件数组、experience/doc_impact 原文、output_schema、delivery/回执义务与 stopping_rules；无摘要删条（哨兵测试 + deepEqual 原数组）。命令：`node --test tests/exec-contract.test.ts`；证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C1.md`。
- **C3 通过**：`canonicalAuthoringTaskBookDigest` 校验联合摘要（不符 `AUTHORING_DIGEST_MISMATCH`）；仅 `canonicalPlanningPackageDigest` 匹配时给 severity=warning 的 `LEGACY_PLANNING_DIGEST` 并以 error 保守拒绝；书 frontmatter/H1/required_reading 身份、output_ref 绑定、`{{...}}` 占位与 `validateTaskPackageRoleContract` 的角色/路径冲突分别报 `BOOK_ID_MISMATCH`/`ROLE_PATH_MISMATCH`/`UNRESOLVED_PLACEHOLDER`。证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C2.md`。
- **C4 通过**：runtime 显式字段被逐项校验；在 workdir 对真实 git 只读核对 actual HEAD/tree/branch/clean、sourceHead/sourceTree、sourceHead/baseline 祖先与可解析性；不满足分别 `RUNTIME_IDENTITY_MISMATCH`/`RUNTIME_DRIFT`；预算只记录事实、不从环境取默认。证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C3.md`。
- **C5 通过**：`--supplement` 只附加带 `人工补充（非冻结合同，不覆盖前文）` 标记与 supplementSha256 的附录，核心字节不变；check 从四类原始输入重编并逐字节比对，任何核心/附录/运行时/漏带/多带 supplement 差异报 `CONTRACT_DRIFT`。证据：`docs/engineering/evidence/PF-EXEC-BRIEF-01/C4.md`。
- **C6 通过（lead 全权限代跑全量 check 通过）**：`tests/exec-contract.test.ts` 共 26 个 node:test（≥18），覆盖全部要求及“压缩提示漏 C1 后从原始包重编仍含 C1”等回归夹具；`npm run typecheck`、`npm run docs:check`、`node src/cli.ts task validate ...`、`git diff --check S` 均通过。`npm run check` 由 lead 的 shell（DSH danger-full-access）在 cwd `/Applications/My_everything/dsh/project-flow/.worktrees/pf-exec-brief-01`、运行 HEAD `1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb`（当时 clean）代跑：exit 0，tests 2026 / pass 2026 / fail 0 / cancelled 0 / skipped 0，duration_ms 279799.085（日志 `/tmp/pf-lead-recheck-pf-exec-brief-01.log`）。此前 4 条 watchdog 失败是 workspace-write 沙箱 `/bin/ps` EPERM 所致，非代码缺陷；C5 证据记为满足。详见 C5.md 与「验证证据」。

## 验证证据

先红（实现前，测试先行）：`node --test tests/exec-contract.test.ts` → exit 1：`ERR_MODULE_NOT_FOUND: Cannot find module '.../src/core/exec-contract.ts'`；随后实现，后绿（同一命令）：exit 0，tests 26 / pass 26 / fail 0 / duration_ms 21611.131625。完整首红/后绿输出见 `docs/engineering/evidence/PF-EXEC-BRIEF-01/C5.md`。

- `node --test tests/exec-contract.test.ts`：exit 0，26 tests / 26 pass / 0 fail（包含真实临时 git 仓、compile/check 两入口 findings 一致性、判据/路径/附录/运行时篡改、supplement 删除条件仍保留核心等）。
- `npm run typecheck`：exit 0（tsc --noEmit，无输出）。
- `npm run docs:check`：exit 0：文档校验通过（启动包 v4.6，工具 0.1.0）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json --json`：exit 0，ok=true，errors=[]，warnings=[]。
- `npm run check`（lead 代跑，DSH danger-full-access）：exit 0，tests 2026 / pass 2026 / fail 0 / cancelled 0 / skipped 0，duration_ms 279799.085；cwd = `/Applications/My_everything/dsh/project-flow/.worktrees/pf-exec-brief-01`，运行 HEAD = `1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb`（当时 worktree clean）；日志 `/tmp/pf-lead-recheck-pf-exec-brief-01.log`，exit 文件 `/tmp/pf-lead-recheck-pf-exec-brief-01.exit`（`0`）。此前在 workspace-write 沙箱下复跑的 4 条失败（tests 2026 / pass 2022 / fail 4）根因是 /bin/ps 返回 EPERM、watchdog ps 探针得到 status=null，并非代码缺陷；lead 以全权限在同一 HEAD 代跑后通过。详见 C5.md「全量 npm run check」一节。
- 真实 CLI 样例（临时 git 仓）：compile exit 0，contractSha256=8a51b216722d767de4d89abea1a63df51071a2fbe28bc60cac97b186bb010a2b；重复编译字节相同；check exit 0 同 sha；已有 out 无 --force exit 2 (`OUTPUT_EXISTS`)；语义拒绝 exit 1（如 AUTHORING_DIGEST_MISMATCH/LEGACY_PLANNING_DIGEST/BOOK_ID_MISMATCH/UNRESOLVED_PLACEHOLDER/ROLE_PATH_MISMATCH/RUNTIME_DRIFT/RUNTIME_IDENTITY_MISMATCH）；所有语义拒绝 stderr 为空。
- 合同/附录样例：无 supplement 核心 21139 字节；带 supplement 时以同一核心字节为前缀（record supplement-core-prefix-equal=true），coreSha256 相同；补丁原文 sha256=706668d06109d61d8791ddc8946033b6ad2a84ec8dad5d24633a2316eed0a58c；带/不带 supplement 的 check 均按重编逐字节判定（缺/多/改均 exit 1 CONTRACT_DRIFT）。
- 运行时样例：临时 git 仓 sourceHead=77c4eadf237d8e5c30220cecf892e457378e3e91，sourceTree=e9b54656960d661246f1dbbf71a680cbe309de44，baseline 同上，actual HEAD=14c1c87c89f363b194c4fdb06fdf520a5bb3aad5，actual tree=5d9076b55bdae5dd184cead056e6e63773af7d48，branch=main，clean=true，全部 checks=true；dirty/空 approvalRef 等反例均 exit 1 并给出对应 finding。
- `git diff --check S` exit 0（无输出）；`git -c core.quotePath=false diff --name-status --no-renames S` exit 0，只列出 allowed_paths 内的 10 个新增文件（3 个实现/测试、C1.md–C6.md、本回执）；`git status --short` 提交 D 后为空。详见 C5.md「最终范围审计」。

## 未验证

- 未运行 gate、未 push、未 merge；按任务边界这些由 lead 执行。
- 未在 Windows/Linux 或 Git SHA-256 仓库上实跑；本次只在 macOS + Node v24.14.1 + 本机 git 上验证。
- 未做并发写同一 out 的压力/断电故障注入；原子写路径使用同目录临时文件 + link/rename 与清理逻辑，已有测试覆盖一般失败和拒覆盖。
- 四入口（cli/brief/dispatch/run）接线、真实模型/网络调用与凭据读写不在本任务范围，未验证。
（此前登记的 C6 全量命令失败已消解：lead 在 DSH danger-full-access 下对同一 HEAD `1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb` 代跑 `npm run check` exit 0，tests 2026 / pass 2026 / fail 0；详见「验证证据」与 C5.md。其它上述范围仍未验证。）

## 自决记录

- 决定：旧 planning-only 摘要采用保守拒绝（输出 severity=warning 的 `LEGACY_PLANNING_DIGEST` 诊断并伴随 `AUTHORING_DIGEST_MISMATCH` error，不生成合同）；理由：拒绝静默把旧摘要当联合权威，同时 JSON diagnostics 可机检、stderr 保持空以符合 OP-002 的 stderr 消费者约定。
- 决定：纯核心不直接执行 I/O，接收调用方给出的只读 ExecGitFacts；src/tools/exec-contract.ts 在 runtime.workdir 用真实 git 只读命令采集事实并传入。理由：核心保持确定性纯函数，CLI 承担真实 git 核验。
- 决定：提交拆分为 I=`568b2824357fab000caa68cd1fd53a74f5890494`（实现+证据）与 D（在 I 之上补入 C5 最终审计并使 HEAD 含本回执）。回执无法包含自身所在提交 D 的哈希，按仓库既有做法把 verified_against 写为受测实现+证据提交 I；详见「需要决定」非阻断项。
- 决定：`npm run check` exit 1 的 4 条失败均在未改动的 tests/c2-native-observer.test.ts watchdog 测试，并在主仓 S 基线以同一命令复现（8 tests / 4 pass / 4 fail）。遵守“命令失败即保留原始输出并报 lead”，不改断言、不改 allowed_paths 外文件，将 status 设为 DONE_WITH_UNVERIFIED 并在「未验证」「需要决定」登记；C1–C5 与 C6 新增 26 tests 结论不受影响。（后续更新：lead 以 DSH danger-full-access 在同一 HEAD 1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb 代跑 npm run check exit 0，tests 2026 全通过；此前失败为 workspace-write 沙箱 /bin/ps EPERM，非代码缺陷；见验证证据与需要决定裁决。）
- 决定：runtime 的 taskId/planVersion/role/budget/格式错误归 `RUNTIME_IDENTITY_MISMATCH`；git 事实/祖先/干净/来源声明不符归 `RUNTIME_DRIFT`；`--supplement` 原文仅附在核心后，不进入核心哈希，coreSha256 与 plain 编译一致。

## 需要人工复核

无。

## 需要决定

- needs: lead
- blocking: false
- question: 回执的 verified_against 无法指向包含它自身的最终提交 D（提交哈希自指不可能）。本回执以受测的实现+证据提交 I=568b2824357fab000caa68cd1fd53a74f5890494 填写，最终提交 D 在 I 之上仅补 C5 审计与本回执；是否接受此口径？
- options: (a) 接受 verified_against=I、最终交付提交取 HEAD（D）；(b) 由 lead 给出其他绑定口径并要求重写回执/重签。
- recommendation: 采用 (a)。I 是实现与证据的真实受测提交，D 相对 I 不改变代码/测试；check-return 在 D 上以提交的回执读取并可直接复核。
- consequence: 若 lead 不接受，需要更新前 frontmatter 的 verified_against 并再提交（D 的 OID 会变；实现与证据内容不变）。
- 裁决: lead 2026-12-22 接受选项 (a)：verified_against=568b2824357fab000caa68cd1fd53a74f5890494（I），最终受测交付提交 D=1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb；后续仅证据/回执更新提交为新 HEAD。

- needs: lead
- blocking: false
- question: [lead 已裁决] 原问题：`npm run check` exit 1（tests 2026 / pass 2022 / fail 4），4 条失败全是既有 tests/c2-native-observer.test.ts 的 W7 F03 与 W20 F06 watchdog 测试；未改动的主仓 S 上同一命令也得到 8 tests / 4 pass / 4 fail。此任务 allowed_paths 不含该测试与源码，无法在边界内修复。C6 要求 `npm run check` exit 0，当前未满足：应视为基线环境失败并带未验证交付，还是要求先处理基线后重验？
- options: (a) 接受 DONE_WITH_UNVERIFIED 交付，把 4 条既有 watchdog 失败登记为基线未验证项，由 lead 另行处理或复核；(b) 不接收，先修复既有 tests/c2-native-observer.test.ts 或调整环境/基线后重跑全量 check。
- recommendation: 采用 (a)：新增 26 tests、typecheck、docs:check、task validate、diff check 与 check-return 均通过，失败 4 条在未改动基线 S 同样复现，与本次新增文件无关。
- consequence: 若 lead 不接受 (a)，需要按 (b) 先消除基线失败再重跑 `npm run check` 并复核本回执；实现、证据与测试本身无需改动。
- 裁决: lead 2026-12-22 接受全量通过，不派基线修复；lead 以 DSH danger-full-access 在 cwd /Applications/My_everything/dsh/project-flow/.worktrees/pf-exec-brief-01、运行 HEAD 1b6b59a0a8d5bb234d56b163bd1d51b04ea7c6eb（当时 clean）代跑 npm run check：exit 0，tests 2026 / pass 2026 / fail 0 / cancelled 0 / skipped 0 / duration_ms 279799.085。根因是 workspace-write 沙箱 /bin/ps EPERM（watchdog ps 探针 status=null），非代码缺陷。

## 经验系统交付检查

- L-001（adopted）：采用同一纯核心判定路径；新增测试 `C3/C6: tampered criterion digest ...` 对同一坏输入分别经 compile 与 check 断言 findings codes 完全一致，无两入口各自复制的条件分支。
- OP-002（adopted）：本工具是新的 stderr 接口面，已锁定约定：语义发现只输出 JSON findings 且 stderr 为空（测试断言），用法/文件 IO 错误才 exit 2 结构化错误；LEGACY_PLANNING_DIGEST 作为 JSON 诊断的显式 warning，stderr 无额外输出。
- OP-001（not adopted）：本任务是本地无状态合同编译器，无用户级共享状态合并且不在本包引入写前脱敏路径。
- L-002（not adopted）：该经验针对回执/warning 字段口径，本包回执结构由任务书与本回执直接落实，不改造共享回执 helper。
- OP-006（not adopted）：本任务 doc_impact 为 note（没有既有文档更新），不改造文档影响核对逻辑。
- new：无新增经验（未改 docs/engineering/ledger/**、docs/kit/**，未写 GEN 文件）。

## 本次发现

无新增
