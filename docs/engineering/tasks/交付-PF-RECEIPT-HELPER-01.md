---
title: 交付记录 · PF-RECEIPT-HELPER-01 回执骨架与机械预检助手
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-receipt-01
last_verified: 2026-12-22
verified_against: f85df6a96075a0b14463e02c9c55bcf5be6c3382
---

## 一句话结果

新增独立纯函数回执助手 `src/core/receipt-helper.ts`、Node 内置模块入口 `src/tools/receipt-helper.ts`，以及 24 个离线测试与正反夹具：按任务 output_schema 生成确定且只含占位符的骨架，并对前端/标题/顺序/判据/六字段/原字节 stdout 做带行号机械预检；不替代 check-return 或验收。

## 变更文件

- `src/core/receipt-helper.ts`
- `src/tools/receipt-helper.ts`
- `tests/receipt-helper.test.ts`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C1.md`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C2.md`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C3.md`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C4.md`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C5.md`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C6.md`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/fixtures/valid-receipt.md`
- `docs/engineering/evidence/PF-RECEIPT-HELPER-01/fixtures/invalid-receipt.md`

## 逐条判据结论

- C1：满足；确定性骨架、占位符语义、schema 顺序、criteria 细分、已存在拒绝/`--force` 原子替换/exit 2 错误路径均有真实命令与测试；见 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C1.md`。
- C2：满足；按任务 output_schema.sections 驱动的结构预检、H2 忽略围栏、缺/多/重复/错序节、frontmatter、空节、判据 id、占位符、只读稳定与退出码语义见 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C2.md`。
- C3：满足；`需要决定` 与 `本次发现` 六字段逐行、非空、枚举与行号锁定；合法两节与 `无`/`无新增` 对照通过；见 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C3.md`。
- C4：满足；stdout 原字节比较无归一化，缺尾换行/多换行/多空格/CRLF 均 STDOUT_MISMATCH 并带首个 offset 与 1-based 行；未给 `--stdout` 不宣称对照；scopeNote/help 陈述边界；见 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C4.md`。
- C5：满足；`tests/receipt-helper.test.ts` 24 个测试（node:test/assert、临时目录）全部通过，含真实 CLI 夹具读回；`npm run typecheck`、`npm run docs:check` 退出码 0；全量 `npm run check` 由 lead 在本 worktree、HEAD `b4044ea326be4ac019893d55369b6b6046ddbed1` 以 danger-full-access shell 代跑：exit 0，tests 2024 / pass 2024 / fail 0 / cancelled 0 / skipped 0，duration_ms 261820.913583；此前 4 个 c2-native-observer 失败根因是 workspace-write 沙箱拒绝 `/bin/ps`，非代码缺陷；见 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C5.md`。
- C6：满足；相对 S 的 diff 仅 allowed_paths 普通文件、空白检查通过、`task validate` 退出码 0；受测提交 D 与最终交付提交、范围与命令见 `docs/engineering/evidence/PF-RECEIPT-HELPER-01/C6.md`。

## 验证证据

**先红（填充前的生成骨架）**：`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json --receipt=/tmp/pf-rh-ev/skeleton-a.md --json` → **exit 1**，`ok:false`，32 findings：`PLACEHOLDER_REMAINS` 20（首个 `PLACEHOLDER_REMAINS@2`）、`DECISION_FIELD_MISSING` 6、`DISCOVERY_FIELD_MISSING` 6。

**后绿（把同一任务 schema 填满的合规夹具）**：`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json --receipt=docs/engineering/evidence/PF-RECEIPT-HELPER-01/fixtures/valid-receipt.md --json` → **exit 0**，`ok:true`，`findings:[]`，`stdoutCompared:false`。

- `node --test tests/receipt-helper.test.ts` → exit 0：**tests 24 / pass 24 / fail 0 / skipped 0 / todo 0**（约 26s）。
- `npm run typecheck` → exit 0（tsc --noEmit 无错误）。
- `npm run docs:check` → exit 0（文档校验通过，启动包 v4.6，工具 0.1.0）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json --json` → exit 0，`ok:true`、`errors:[]`、`warnings:[]`。
- `git diff --check f5b875e048c6954b852a9ed6ef9114367790dccd` → exit 0；`git -c core.quotePath=false diff --name-status --no-renames ...` 只列 allowed_paths 内普通新增文件（见 C6.md）。
- `npm run check` → **exit 0**（lead 以 DSH danger-full-access shell 在 cwd=本 worktree、HEAD `b4044ea326be4ac019893d55369b6b6046ddbed1`、工作树 clean 时代跑）：tests 2024 / pass 2024 / fail 0 / cancelled 0 / skipped 0，duration_ms 261820.913583；exit 文件 `/tmp/pf-lead-recheck-pf-receipt-helper-01.exit` 为 0、日志 `/tmp/pf-lead-recheck-pf-receipt-helper-01.log`。此前 worktree 内 4 个 c2-native-observer watchdog 失败根因是 workspace-write 沙箱 `/bin/ps` EPERM（ps 探针 status=null），换全权限 shell 后同 HEAD 全部通过。
- 独立进程确定性：两次 skeleton 输出 SHA-256 同为 `b99db91c…30ef7`、`cmp` exit 0；`--force` 后同字节；重复不合规 check stdout `cmp` exit 0（详见 C1/C2/C5）。

## 未验证

- 仅在 macOS arm64、Node v24.14.1 实测；未验证 Windows/Linux 或其他 Node 版本。
- 机械预检不判断证据真假或语义充分性，不能从回执独立检出“长脚本摘要冒充全文”之类的语义替代，也不替代 `check-return`、独立审计、gate 或最终验收。
- 未做并发写入/跨文件系统压力测试；复用既有 `writeFileAtomic` 语义，已测存在拒绝、`--force` 替换与失败清理，不承诺高并发下等价性。
- 未接入 `src/cli.ts`/MCP，未更新外部帮助或设计文档（明确 non-goal，后续接线任务同步）。

## 自决记录

- 拆两段本地提交：受测提交 D=`f85df6a96075a0b14463e02c9c55bcf5be6c3382`（实现/测试/夹具/C1–C5），交付收尾提交 F（本回执与 C6.md、必要的证据订正）为 HEAD。原因：回执 `verified_against` 必须引用 D 的完整 OID，单提交无法自指；沿用仓库 PF-C2-NATIVE-OBS-01 先例。
- lead 裁决接受 `verified_against` 绑定 D=`f85df6a96075a0b14463e02c9c55bcf5be6c3382`、最终交付提交为 HEAD `b4044ea326be4ac019893d55369b6b6046ddbed1` 的口径；并裁决接受 lead 全权限代跑的全量检查通过、不派基线修复。
- helper 使用自有的最小任务读取（只要求 `id` 可选、output_schema.sections 与 criteria），而不调用全量 `parseBriefTaskPackage`；这样独立入口能处理任意自定义 schema 夹具，权威 task package 校验仍由 `task validate` 承担。
- `本次发现` 复用共享 `isNoDiscoveryContent` 与 `LESSON_FIELDS`；`需要决定` 按 CR-13 的字段/枚举/分块口径实现，但把字段后空白限为水平空白以捕获单行空值（CR-13 的 `\s*` 会跨换行），该更严差异已由测试显式记录。
- 未添加 `## 交付事实`：任务 output_schema 恰有 10 个二级标题，而事实层在 check-return 中是可选 opt-in；不制造额外节。
- 全部验证为本地离线：无联网、无真实模型调用、未读凭据、未装依赖、未 push、未 gate、未改 allowed_paths 外文件。

## 需要人工复核

- lead 已裁决全量检查通过并接受 verified_against=D / 最终 HEAD 口径；独立审计与 gate 仍由 lead 按流程另行处理（执行者不作独立审计或验收结论）。

## 需要决定

- needs: lead
- blocking: false
- question: 先前 workspace-write 沙箱下 npm run check 的 4 个 c2-native-observer 失败，是否接受全权限代跑的全量通过并不派基线修复？
- options: （A）接受 lead 裁决：全量检查在 HEAD b4044ea326be4ac019893d55369b6b6046ddbed1 全权限代跑 exit 0（tests 2024 / pass 2024 / fail 0），不派基线修复；（B）另派基线修复或复验。
- recommendation: 已裁决 A：lead 接受全量通过、不派基线修复（2026-12-22），且接受 verified_against=D、最终交付提交=HEAD 的口径。
- consequence: C5 记为满足；全量失败根因为 workspace-write 沙箱拒绝 /bin/ps（EPERM），非代码缺陷；其余未验证边界保留。

## 经验系统交付检查

- adopted OP-006：回执骨架与预检按任务 output_schema/criteria 生成，未为 note-only doc_impact 硬造文档项；变更清单按实际文件核。
- adopted L-002：判据/字段/占位预检收敛到纯函数核心，正反用例同时锁定通过与失败；复用共享字段口径。
- adopted L-001：新增 `checkEscalationTemplate` 同输入对照测试，并显式记录 helper 对单行空值更严的差异，避免静默漂移。
- not adopted OP-001：helper 不管理共享外部状态，只读本地文件，与其合并/脱敏场景无关。
- not adopted OP-002：warning 消费者审计原则已由 L-002 覆盖；本工具 findings 是显式失败而非新非阻断 stderr 警告。
- new：无新增；未改经验账本或 kit。

## 本次发现

无新增
