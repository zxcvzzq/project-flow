# BLOCKED：F3 最小修复需要更新不在 allowed_paths 的冻结摘要常量

日期：2026-12-23（UTC 13:03–13:09 左右）。基线 S3=`5667bda1395623d82b84e71ebe199f9e46d55d79`（worktree `pf-dual-seat-workflow-01-rework-02`），未创建 D3 提交。

## 已完成的真实复现与最小修复（工作树未提交）

- S3 `git archive --format=tar HEAD | wc -c` = **68,464,640 B** > 64MiB(67,108,864)（`manifests/archive-size-s3.json`，exit0）。
- 未修 S3 上 `node --test tests/fixed-layout.test.ts`（`manifests/pre-fix-red-fixed-layout.json`）：exit **1**，tests 9 / pass 8 / fail 1 / cancelled 0 / skipped 0 / todo 0，duration 4523ms；C7 在 `tests/fixed-layout.test.ts:935` 报 `spawnSync git ENOBUFS`（错误 `errno -55`, `spawnargs archive --format=tar 5667bda...`）。原始日志 `logs/pre-fix-red-fixed-layout.stdout.log`。
- 最小修改：仅将 `tests/fixed-layout.test.ts:935-937` C7 archive `maxBuffer` 由 `64 * 1024 * 1024` 提高为 `256 * 1024 * 1024`，并加两行说明注释；未改任何断言/切片/负例/其它逻辑。修改后该文件 sha256 = `d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153`。
- 修复后 `node --test tests/fixed-layout.test.ts`（`manifests/post-fix-green-fixed-layout.json`）：exit **0**，tests 9 / pass 9 / fail 0，duration 13000ms。
- 定向 6 文件（`tests/dual-seat.test.ts`, `tests/run.test.ts`, `tests/dispatch.test.ts`, `tests/role-view-wiring.test.ts`, `tests/model-routing.test.ts`, `tests/routing-shadow.test.ts`）：exit **0**，148/148，duration 33427ms（`manifests/targeted-6-files.json`）。`npm run typecheck` exit0（727ms，`manifests/typecheck.json`）；`npm run docs:check` exit0（149ms，`manifests/docs-check.json`）；`task validate` exit0，errors[] warnings[]（218ms，`manifests/task-validate.json`）。

## 阻塞：提交前独占全量门暴露额外冻结摘要测试

- 在修改后的工作树（HEAD 仍=S3）独占 `npm run check`（`manifests/precommit-full-check-exclusive.json`）：exit **1**，tests 2503 / pass 2501 / fail 2 / cancelled 0 / skipped 0 / todo 0，duration 335659ms；`logs/precommit-full-check-exclusive.process-sampling.log` 1382 行未见其它并发 PF check。
- 两个失败都在 **`tests/fixed-layout-custody.test.ts`**（该文件不在 REWORK-02 的 `allowed_paths`，也未被任务书列入可修改）：
  1. `tests/fixed-layout-custody.test.ts:1036`（在 `:917` 断言失败）：`migrated digest mismatch for tests/fixed-layout.test.ts`，actual `d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153` vs expected `5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898`。
  2. `tests/fixed-layout-custody.test.ts:1102`（在 `:1132` 断言失败）：同一常量 `migrated test digest drift: tests/fixed-layout.test.ts`，actual/expected 同上。
- 根因：`tests/fixed-layout-custody.test.ts:747-750` 定义了 `MIGRATED_TEST_SHA256` 的硬编码只读期望（固定为 C7 修复前的 `5c3d5e37...`）；只要按 C2 修改 `tests/fixed-layout.test.ts` 的任何字节，这两条冻结摘要断言就会失败。仓库内对该旧摘要的其它引用仅为历史证据 `docs/engineering/evidence/PF-CI-REPAIR-01/`（不改），无其它测试引用。
- 仅允许改 `tests/fixed-layout.test.ts` + REWORK-02 evidence + 回执时，**无法同时满足** C2（最小修 C7）与 C5（全量 `npm run check` 最终真实 exit 0）：必须更新 `tests/fixed-layout-custody.test.ts:748` 的 `MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']` 为新的已审摘要 `d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153`（若确认注释文案不改，则该摘要固定；只更新该常量、不删弱 custody 任何断言）。
- 按任务书 C2 红线和 lead 指示“若需修改 allowed_paths 以外任何路径，立即停止并上报 lead，不得扩写”：当前停止，未改 `tests/fixed-layout-custody.test.ts`，未提交 D3，未跑 receipt-helper/check-return，也未写十节回执声称完成。

## 当前工作树状态（留给 lead 决策，未清理）

- HEAD=`5667bda1395623d82b84e71ebe199f9e46d55d79`（未提交 D3；无新 commit）。
- `git status --porcelain -uall`：`M tests/fixed-layout.test.ts` 及本目录证据日志/manifests 未跟踪；无其它 tracked 修改。
- 旧 REWORK-01/AUD 证据、src、旧任务/回执均未改；未 push/gate/merge/改 main。
- 需要的决策：是否将 `tests/fixed-layout-custody.test.ts` 纳入 REWORK-02 allowed_paths（仅授权更新 `MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']` 常量）。获批后即可补该最小常量更新、重跑独占 `npm run check`（应 2503/2503 exit0）并继续固化 D3 与 C5 外置 post-commit 证明；若不允许，则本任务在现有合同下无法完成 F3+F4，应退回改合同/由 lead 决定其它方案。
