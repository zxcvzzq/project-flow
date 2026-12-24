---
title: "审查-PF-CI-REPAIR-02-AUD-2026-12-25 · CI 修复独立审计 lead 采纳（ACCEPTED_WITH_LIMITATION）"
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-25
verified_against: 287c96e36469e09ea7728f60385ced54155257b1
---

# 审查 · PF-CI-REPAIR-02-AUD lead 采纳（2026-12-25）

## 结论

- 采纳独立只读审计 `PF-CI-REPAIR-02-AUD` 的 **ACCEPTED_WITH_LIMITATION**，接收 `D_CI=287c96e36469e09ea7728f60385ced54155257b1` 作为 CI 修复交付。
- C1–C6 全通过：v2 范围扩权（仅 `tests/fixed-layout-custody.test.ts` 静态哈希迁移）与 `S_CI_R1=33bb404…` 一致；先红后绿、独立覆盖率（2848/2848，91.58/77.03/96.14，88/68/94 未降）、干净 D_CI 独立全量 2848/2848 exit 0 均复现。
- 修复内容：CI runner 改 `macos-latest` + `fetch-depth: 0`；兼容新版 Git 的 gitfile 报错文案；role-view 干跑哈希归一化；`test:coverage` 仅统计 `src/**`；新增 custody 静态哈希迁移锚点。
- **Limitation**：真实 GitHub Actions `macos-latest` 与在线 `npm run deps:check` 尚未在远端验证；必须在合并 push 后用 `gh run view` 确认真实 success，若仍红则继续返修，不得以此记录冒充 CI 已绿。

## 绑定与证据

- `D_CI=287c96e36469e09ea7728f60385ced54155257b1`（tree `9a550ea40fbd36dddf92873430c1f695402f1ee8`），`S_CI= a561b5fc…`，`S_CI_R1=33bb404c…`；审计回执 `docs/engineering/tasks/交付-PF-CI-REPAIR-02-AUD.md`，证据 `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/`。
- 审计期间外部 models 配置更新产生的 `.models.json.pf-route-backup-*` 不属于交付；lead 已原样保留并加入本地 `.git/info/exclude`（不跟踪、不修改源文件）。
- 本记录不替代最终 gate/push；CI 远端结论以 push 后 GitHub Actions 为准。

## 下一步

- 合并 `pf-ci-repair-02` 到 main；更新本阶段 README 为最终任务集（旧的 CHANGES_REQUESTED 不再混入当前阶段）；跑最终 gate 并用 `flow push` 推送；随后 `gh run view` 验证 macOS Actions 真实 success，并重启 DSH 实测新面板。
