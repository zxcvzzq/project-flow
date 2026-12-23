---
title: 交付回执 · PF-CLI-AUTO-DELIVERY-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-cli-delivery-01
last_verified: 2026-12-24
verified_against: 41516468a44798ece62f02f488a00a416d39df2d
---

# PF-CLI-AUTO-DELIVERY-01 交付回执

## 一句话结果

已按 CLI-CONTRACT §3.1 新增纯聚合核心、只读 `delivery check` 命令模块与 28 个离线测试；四步机械检查真实复用既有入口，局部验证已通过，等待 lead 独立复核、独占全量门禁与最终本地交付提交。

## 变更文件

- `src/core/delivery-check.ts`
- `src/commands/delivery-check.ts`
- `tests/delivery-check.test.ts`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C1-contract-and-cli.md`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C2-reuse-and-parity.md`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C3-boundaries-legacy-readonly.md`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-red-before-green-initial.log`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-red-before-green-green.log`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-directed-regression.log`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-typecheck.log`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-docs-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-full-check.log`
- `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C5-scope-and-delivery.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过（本地自动化） | 冻结导出、帮助变体、用法错误 exit 2 单行 JSON/空 stderr、人类输出边界；证据 C1-contract-and-cli.md。 |
| C2 | 通过（L-001） | 同夹具与 validateTaskFile、receipt-helper、checkReturn、git diff --check 深度比对；正例及角色边界/H2/错序/空节/未填占位符/frontmatter/stdout 差一字节/CR-12/DOC-01/CR-02/空白/冲突/多缺陷均一致。 |
| C3 | 通过（OP-002） | exit 2 预检矩阵、legacy skipped 精确 shape、非法 output_schema exit 1、frontmatter CheckReturnInputError 折叠、warnings 透传、正/exit 1/exit 2 三路径只读快照。证据 C3-boundaries-legacy-readonly.md。 |
| C4 | 通过（本地自动化） | 先红 exit 1 → 同命令后绿 exit 0，28 pass；定向回归 167 pass；typecheck、docs:check exit 0；全量见 C4-tests-and-full-check.md 与 C4-full-check.log。 |
| C5 | 通过（本地机械验证） | 窄写集、无新依赖/符号链接/二进制，机械自检与 `git diff --check`；证据 C5-scope-and-delivery.md。 |

## 验证证据

- 先红：`node --test tests/delivery-check.test.ts` 在实现缺失时 exit 1（tests=1, pass=0, fail=1，`ERR_MODULE_NOT_FOUND`）；日志 `C4-red-before-green-initial.log`。
- 后绿：同一命令 exit 0（tests=28, pass=28, fail=0, cancelled=0, skipped=0, todo=0, duration_ms=12906.157917）；日志 `C4-red-before-green-green.log`。
- 定向回归：`node --test tests/delivery-check.test.ts tests/task-tools.test.ts tests/receipt-helper.test.ts tests/check-return.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/e1-four-entry.test.ts` → exit 0（tests=167, pass=167, fail=0, cancelled=0, skipped=0, todo=0, duration_ms=31467.730541）；日志 `C4-directed-regression.log`。
- `npm run typecheck` → exit 0；`npm run docs:check` → exit 0（启动包 v4.6，工具 0.1.0）；日志 `C4-typecheck.log`、`C4-docs-check.log`。
- 独占全量门禁（OP-008）：授权后先做 ps 采样（匹配其它测试进程计数 0），独占运行一次 `npm run check` → exit 0；tests=2531, pass=2531, fail=0, cancelled=0, skipped=0, todo=0, duration_ms=343394.626292，cwd/argv/采样/输出见 `C4-full-check.log`；运行后采样计数 0。
- 机械自检：task validate exit 0（errors=0, warnings=0）；receipt-helper check exit 0（ok=true, findings=[], stdoutCompared=false, stderr 空）；check-return --base=S exit 0（ok=true, summary.errors=0, summary.warnings=0, findings=[]；stderr 空）。

## 未验证

- `src/cli.ts` 顶层注册、帮助入口与分发留给 Wave 2 `PF-CLI-AUTO-WIRING-01`，本包按合同未修改、未验证整条 `flow delivery check` 顶层 CLI 调用。
- 独立 review、审计、gate、验收结论与合并均由 lead 执行，本回执只声明 READY_FOR_REVIEW。
- 离线环境只验证 macOS 当前 Node/git；未验证其它平台、真实模型、网络或宿主集成。

## 自决记录

- 复用 `checkReturn` 时仅在同步调用期间临时设置 `GIT_OPTIONAL_LOCKS=0` 并在 finally 恢复：既不改既有模块，又防止其内部 `git status` 刷新 `.git/index`；由 C3 全目录 SHA-256 快照证明正/exit 1/exit 2 三路径零写入。
- `git diff --check` 解析只收定位诊断行，跳过尾随空白诊断后 git 追加的 `+...` 内容样本；exit 2 映射为步骤 failed 与总 exit 1，不误报 exit 2。
- 旧任务包仅当 `output_schema` 顶层缺失且未传 `--stdout` 时显式 skipped；显式传 `--stdout` 退出 2；存在但格式非法记 failed 并退出 1。
- 只新增允许写集内文件，未改 `src/cli.ts`、既有规则模块、旧测试或依赖。

## 需要人工复核

无额外人工待办；独立复核、审计、gate 与最终裁决由 lead 安排。

## 需要决定

无

## 经验系统交付检查

- 采用 L-001：同一临时 git 夹具与四个独立入口逐字段深度一致；采用 OP-002：JSON 下 stderr 严格为空、warnings 全量进 JSON 与步骤字段，人类模式显式输出；采用 OP-008：全量门禁仅按 lead 授权并在进程采样后独占运行。
- 项目台账 L-001 命中；通用库 `state=unavailable`（启动包目录未配置），不声称其无匹配。拒绝 OP-003/OP-009/OP-012：本任务不操作 hooks、不写封存锁、无预算生命周期。
- 新增 1 条项目级候选（见 `## 本次发现`）；`docs/engineering/experience/**` 不在写集且属项目级，未写 GEN 文件，由 lead 决定是否入项目台账。

## 本次发现

- 采纳 L-001：本任务用同一临时 git 夹具逐字段核对 delivery check 与四个既有入口。
- 未采纳 OP-003：本任务不操作 git hooks。
- 触发信号: 复合只读校验在临时 git 仓库中复用 checkReturn 后，整目录快照显示 `.git/index` 哈希变化；单独给新命令的 git 加 --no-optional-locks 并不能覆盖既有模块内部调用。
- 一句话结论: 复用会调用 git status 的既有同步函数且承诺严格只读时，应临时设置 GIT_OPTIONAL_LOCKS=0 并在 finally 恢复原值，避免可选 index refresh 写回仓库。
- 证据: C3 三路径只读快照测试与 C4 定向回归均 exit 0；C3-boundaries-legacy-readonly.md 记录了设置前后观察。
- 适用范围: 本项目同一 Node 进程内同步复用 checkReturn 等会运行 git status 的只读命令与测试。
- 失效条件: 被复用函数显式覆盖 GIT_OPTIONAL_LOCKS，或 Git 不再遵守该变量，或改由独立子进程并全面传 --no-optional-locks。
- 复核日期: 2027-06-23
