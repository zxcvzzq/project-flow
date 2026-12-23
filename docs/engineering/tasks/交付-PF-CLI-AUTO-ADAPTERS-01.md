---
title: 交付记录 · PF-CLI-AUTO-ADAPTERS-01 已验收合同与回执助手的薄 CLI 适配层
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-cli-auto-adapters-01
last_verified: 2026-12-24
verified_against: 41516468a44798ece62f02f488a00a416d39df2d
---

# 交付记录 · PF-CLI-AUTO-ADAPTERS-01

## 一句话结果

新增 `src/commands/exec-contract.ts`（`CONTRACT_USAGE` / `runContract`）与 `src/commands/receipt.ts`（`RECEIPT_USAGE` / `runReceipt`）两个薄 CLI 适配层，直接复用已验收的 `compileExecContract`/`checkExecContract` 与 `parseReceiptTaskSpec`/`buildReceiptSkeleton`/`checkReceiptText`，并新增 `tests/exec-contract-cli.test.ts`（14 tests）与 `tests/receipt-cli.test.ts`（15 tests）完成双入口对账与 `compileRoleView` 互操作验证；未改 `src/cli.ts`、`src/core/**`、`src/tools/**` 或既有测试。全量门禁状态见「验证证据」，本交付仅供 lead 复核，未跑 gate/merge/push。

## 变更文件

- `src/commands/exec-contract.ts`
- `src/commands/receipt.ts`
- `tests/exec-contract-cli.test.ts`
- `tests/receipt-cli.test.ts`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C1-contract-adapter.md`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C2-receipt-adapter.md`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C3-dual-entry-parity.md`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-check-return.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-contract-cli-tests.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-diff-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-docs-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt1-ps-after.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt1-ps-before.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt1-ps-mid.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt1.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt2-ps-before.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt2-ps-mid.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt2.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt3-ps-after.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt3-ps-before.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt3-ps-mid.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt3-start.txt`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt3.exit`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-fullcheck-attempt3.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-green-after-impl.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-receipt-cli-tests.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-receipt-helper-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-red-before-impl.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-targeted-regression.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-task-validate.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-typecheck.log`
- `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C5-scope-and-delivery.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过（待 lead 复核） | `src/commands/exec-contract.ts` 导出 `CONTRACT_USAGE`/`runContract`，支持 compile/check 与全部帮助形态；直接调用核心并采用与工具一致的 `git --no-optional-locks` 只读事实采集；compile 与 `node src/tools/exec-contract.ts compile` 逐字节相等（含 supplement），`writeFileAtomic` 原子写，无 `--force` 冲突 exit 2 `OUTPUT_EXISTS`、语义失败 exit 1 不写；check 只读重编比对，篡改/运行时漂移/补充文件漂移 exit 1；test 14/14。 |
| C2 | 通过（待 lead 复核） | `src/commands/receipt.ts` 导出 `RECEIPT_USAGE`/`runReceipt`，直接调用回执核心；skeleton 与工具逐字节相等、不预填、`writeFileAtomic`；已存在无 `--force` → exit 2 `OUTPUT_EXISTS`（USAGE 与测试明示对齐 brief/role-view/contract），原文件不变，`--force` 原子替换；check 只读保留 `scopeNote`，findings exit 1（`STDOUT_MISMATCH` 含 offset/line），用法/IO/非 UTF-8/坏任务包 exit 2 无 stack 且 JSON 时 stderr 为空；test 15/15。 |
| C3 | 通过（待 lead 复核） | 双入口对账：compile/skeleton 落盘文件逐字节相等；check 对合规与合同篡改、运行时漂移、planning-only 摘要、回执缺节/错序/空节/未填占位/六字段错/`--stdout` 尾换行差、缺判据给出与工具一致的 findings code；`runContract compile` 产物直接通过 `compileRoleView`。见 `C3-dual-entry-parity.md` 与两份测试。 |
| C4 | 通过（待 lead 复核） | 先红 exit 1（29 fail）→ 实现后后绿 exit 0（29 pass）；定向回归 6 文件 116/116 pass；typecheck、docs:check exit 0；独占 `npm run check` attempt3 **exit 0**（tests 2532 / pass 2532 / fail 0 / duration_ms 331771.54；before/after 采样 fullCheckCandidates 0）。attempt1 exit 1 为未改动 eval-matrix 的 120ms 计时失败（2531/2532，隔离复跑 1/1 pass）、attempt2 为 harness 120s 中断（无效结果），三次日志均保留。 |
| C5 | 通过（待 lead 复核） | 相对 S 仅 allowed_paths 内文件；`git diff --check` exit 0；`task validate`、`receipt-helper check`、`check-return --base=S` 结果见「验证证据」；唯一本地交付提交 D 见下。 |

## 验证证据

- **先红**（先写两份测试、实现文件尚不存在时）：`node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts` → **exit 1**，`tests 29 / pass 0 / fail 29 / cancelled 0 / skipped 0 / todo 0 / duration_ms 2209.57`（日志 `C4-red-before-impl.log`）。
- **后绿**（实现后同一命令）：`node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts` → **exit 0**，`tests 29 / pass 29 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 13018.04`（日志 `C4-green-after-impl.log`）。
- 分文件：`tests/exec-contract-cli.test.ts` exit 0（14 tests / 14 pass）；`tests/receipt-cli.test.ts` exit 0（15 tests / 15 pass）。
- 定向回归：`node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts tests/exec-contract.test.ts tests/receipt-helper.test.ts tests/role-view-wiring.test.ts tests/e1-four-entry.test.ts` → **exit 0**，`tests 116 / pass 116 / fail 0 / duration_ms 18262.35`（`C4-targeted-regression.log`）。
- `npm run typecheck` → **exit 0**；`npm run docs:check` → **exit 0**（`C4-typecheck.log`、`C4-docs-check.log`）。
- **独占全量（OP-008，三次历史均保留）**：attempt1 `npm run check` **exit 1**（`tests 2532 / pass 2531 / fail 1 / duration_ms 339913.009125`）；唯一失败 `tests/eval-matrix.test.ts:704` 的 120ms 计时断言 7!==8（该文件未被本包改动、不 import 新模块，隔离复跑 exit 0，1/1 pass）。attempt2 被外层 `run_code` 默认 120s 中断（harness 超时，不是 npm 结果：停在 tests 1105 / pass 1021 / fail 0，无 summary）。经 lead 再次授权，attempt3 独占 `npm run check` **exit 0**：`tests 2532 / suites 0 / pass 2532 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 331771.537083`（`elapsed_s=332`），before/after `fullCheckCandidates: 0`、mid 仅本包 npm/node --test 树。详见 `C4-tests-and-full-check.md` 与 `C4-fullcheck-attempt{1,2,3}*.log`。
- 机械自检（回执定稿后、提交前）：`task validate` **exit 0**（ok:true，errors 0/warnings 0）；`receipt-helper check` **exit 0**（ok:true，findings 0）；`check-return --base=S` **exit 0**（ok:true，errors 0 / warnings 0）；`git diff --check S` **exit 0**（日志 `C4-task-validate.log`、`C4-receipt-helper-check.log`、`C4-check-return.log`、`C4-diff-check.log`）。
- 交付提交：唯一本地交付 commit D，parent=S=`41516468a44798ece62f02f488a00a416d39df2d`，分支 `pf-cli-auto-adapters-01`；SHA 见回报（提交自引用不写进回执）；提交后 worktree clean；未 push、未 gate/merge。

## 未验证

- lead 独立复核、gate、合并与最终验收尚未进行；本交付只到 `READY_FOR_REVIEW`，不自称 ACCEPTED。
- 顶层 `flow contract` / `flow receipt` 的 `src/cli.ts` 注册按计划由 Wave 2 的 PF-CLI-AUTO-WIRING-01 完成；本包未改 `src/cli.ts`，故独立交付提交上顶层入口（`flow contract ...`）尚未接线，只有命令模块导出与测试 runner 的调用已实测。
- Windows 与非 macOS 平台的 `git` / 路径语义未实跑覆盖（本次仅在 macOS / Node v24.14.1 离线验证）。
- 高并发同时覆盖同一 `--out` 的竞争窗口未做压力测试；已用 `writeFileAtomic` + 冲突时 exit 2 的常规路径验证。
- `tests/eval-matrix.test.ts` 的 120ms 计时夹具在 attempt1 全量中曾出现一次 7!==8 失败（隔离复跑 1/1 pass，attempt3 全量 2532/2532 pass）；其长期稳定性不在本包写集内，未做修复。

## 自决记录

- 决定：合同/运行时 JSON 语法预检放在适配层（exit 2 `INVALID_JSON`），schema/摘要等语义仍交核心（exit 1 findings）｜原因：遵守 CLI-CONTRACT §1「非法 JSON exit 2」且不重写核心规则｜影响：仅非法 JSON 语法的输入退出码为 2，与工具不一致但符合冻结通用规则。
- 决定：合同产物 JSON 报告使用 `command:"contract"` + `subcommand`，保留工具的 contractSha256/coreSha256/coreByteLength/supplementSha256/expectedContractSha256/findings 字段｜原因：§1 要求 command 为命令名，同时与工具字段可直接对账｜影响：Wave 2 与审计可直接解析。
- 决定：成功 check 时 `expectedContractSha256` 保持 null（核心成功路径原样）｜原因：不改核心返回语义，与工具一致｜影响：只有漂移失败时该字段为期望哈希。
- 决定：`receipt skeleton` 覆盖冲突 exit 2 与工具 exit 1 的差异仅在文档与测试中记录，并在 USAGE 明示对齐产品 CLI 口径｜原因：冻结合同明确要求｜影响：有意差异，可审计。
- 决定：不添加 `## 派单预算` 到回执（该节不在 output_schema 固定十节中，加入会触发 receipt-helper `SECTION_UNEXPECTED`）｜原因：C5 要求 receipt-helper check exit 0；派单预算已在任务书呈现｜影响：回执严格十节。
- 决定：attempt1 exit 1 后停报 lead 并仅在获得重跑授权后才重跑；attempt2 harness 中断后同样停报，未自行做第三次；未修改测试阈值或过滤用例｜原因：OP-008 与 lead 逐次授权、失败须如实保留｜影响：全量历史 3 条（exit1 / harness 中断 / exit0）全部写入证据。

## 需要人工复核

- 请 lead 复核三处有意的口径选择：JSON 语法预检 exit 2、成功 check 的 `expectedContractSha256=null`、receipt skeleton 覆盖冲突 exit 2（对齐产品 CLI，非工具 exit 1）。
- 请 lead 复核：attempt1 中 `tests/eval-matrix.test.ts` 120ms 计时用例的瞬态失败是否需要在后续任务单独立项（本包未改该文件）；最终 gate/验收与顶层 CLI 接线（Wave 2）由 lead 统筹。

## 需要决定

无

## 经验系统交付检查

- 命中/采纳：项目台账 L-001（同一输入双入口对账：compile/skeleton 逐字节 + check findings code 一致，并覆盖 compileRoleView 下游互操作）；operator OP-002（`--json` 下 stderr 严格为空、不得把「不改退出码」当无兼容成本）；operator OP-008（全量门禁独占采样与单进程，见 C4）。
- 未采纳：OP-003（本任务不操作 git hooks）、OP-009（本任务仅单文件原子写，无目录 manifest 封存）、OP-012（不涉及预算 reserve/begin）。
- 检索状态：operator.state=ok；project 命中 L-001；kit 不可用（`06-通用经验` 目录不存在），不称为无匹配。
- 新增：无新增。

## 本次发现

无新增
