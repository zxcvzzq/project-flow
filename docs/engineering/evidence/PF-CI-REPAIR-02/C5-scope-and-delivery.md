# C5 — 极窄写集、机械自检、十节回执与 READY_FOR_REVIEW 本地提交

- 冻结基线：`S_CI_R1=33bb404c4c55351ec875d81d45cbb6e36f82bb20`（v2 lead setup）；Phase 1 基线 `S_CI=a561b5fcf509dc3b0b2b52840907a01df9f4ccf3`，Phase 1 候选 `a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83`。
- 最终候选 `9cce6d47f3f3cee012bc0ce894072570195fe087`（tree `077657b8c64f2c47c0c24e1c4611fdd900372978`）已在 `S_CI_R1` 上通过 C4；本阶段只新增 C4/C5 证据并定稿回执，未再改代码/配置，随后在同分支本地提交（不 push、不跑 gate、不碰 main）。

## 写集（相对 S_CI_R1 的 Phase 2 diff）

- 代码/测试：仅 `tests/fixed-layout-custody.test.ts`（+7/−3 静态哈希同步与历史锚点）。
- 证据：`docs/engineering/evidence/PF-CI-REPAIR-02/**`（C1–C5 记录与 `logs/**` 原件）。
- 回执：`docs/engineering/tasks/交付-PF-CI-REPAIR-02.md`。
- 整任务并集（相对 `S_CI`）另含 Phase 1 七文件：`.github/workflows/ci.yml`、`package.json`、`src/core/fixed-layout.ts`、`tests/fixed-layout.test.ts`、`tests/agent-runs.test.ts`、`tests/role-view-wiring.test.ts`、`docs/RUNBOOK.md`；全部落在 v2 十类 `allowed_paths` 内。
- `git diff --check 33bb404c4c55351ec875d81d45cbb6e36f82bb20` → **exit 0**（`logs/C5-diff-check.exitcode`、`logs/C5-diff-check.txt`）。
- 不变项：`package-lock.json`、`docs/DESIGN.md`、`docs/engineering/audit/evidence.json`、`src/core/scheduler*`、`src/core/progress*`、`dsh-pf-route-config/**` 与其它测试零 diff；无新依赖、无二进制、无符号链接（`logs/C2-static-checks.txt`）。

## 四项机械自检（全部 exit 0）

| 检查 | 命令 | exit | 日志 |
|---|---|---|---|
| task validate | `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --json` | 0 | `logs/C5-task-validate.json` / `.exitcode` |
| task preflight | `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --json` | 0 | `logs/C5-task-preflight.json` / `.exitcode` |
| receipt check | `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-02.md --json` | 0 | `logs/C5-receipt-check.json` / `.exitcode` |
| delivery check | `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-02.md --base=33bb404c4c55351ec875d81d45cbb6e36f82bb20 --json` | 0 | `logs/C5-delivery-check.json` / `.exitcode` |

- delivery check 最终结果：`ok=true`、`taskValidate=true`、`receiptPreflight=true`、`checkReturn=true`、`gitDiffCheck=passed`；0 error；8 条为非阻断的 `CR-12` warning（Phase 1 七文件与 `docs/RUNBOOK.md` 在 Phase 2 base→HEAD 无 diff，但按 v2 修订单仍须列在回执 `## 变更文件`）；DOC-01 0 error（`docs/RUNBOOK.md` 已声明）。

## 十节回执

- 回执路径 `docs/engineering/tasks/交付-PF-CI-REPAIR-02.md`；front matter 六字段齐全，`doc_type: delivery_receipt`，`status: READY_FOR_REVIEW`。
- 固定十节顺序/非空：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现；C1–C5 全部在 `逐条判据结论` 覆盖。
- 未验证：真实 GitHub Actions `macos-latest` workflow 与联网 `npm run deps:check` 尚未执行（须由 lead 合并/推送后以 `gh run view` 验真绿，若仍红继续返修）；本 CI 仅覆盖根仓 `tests/*.test.ts`。
- 本地提交：commit 含代码 + 全部证据 + 回执，仅提交到分支 `pf-ci-repair-02`，不 push、不跑 gate、不合并 main；提交 OID 由 lead 以 `git rev-parse HEAD` 直接读取（避免自指哈希）。
