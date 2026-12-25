---
title: "审查-PF-CI-REPAIR-04-AUD-2026-12-25 · 第三轮 CI 修复独立审计 lead 采纳（ACCEPTED_WITH_LIMITATION）"
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-25
verified_against: ec9d60d0ac3272de11c0246961aced25e6124bb0
---

# 审查 · PF-CI-REPAIR-04-AUD lead 采纳（2026-12-25）

## 结论

- 采纳独立只读审计 `PF-CI-REPAIR-04-AUD` 的 **ACCEPTED_WITH_LIMITATION**，接受 `D_CI4=ec9d60d0ac3272de11c0246961aced25e6124bb0`（tree `99c751bf3dd3ae574181ec6fd541457f4bef4cfb`，唯一父 `S_CI4=ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`）作为第三轮 CI 修复交付。
- 本轮修复四份同源、未锁 custody 哈希的快照测试：`tests/progress.test.ts`、`tests/delivery-check.test.ts`、`tests/exec-contract-cli.test.ts`、`tests/task-preflight.test.ts`；只在 fixture 中禁用本地 Git 自动维护并给 commit 加 `-c` 覆盖，同时追加回归断言，未过滤或弱化 `snapshotTree`/`snapshotDir`/`.lock` 断言。
- 独立审计确认 S→D 70 条路径全部 allowed、受保护路径零改动；四文件先红后绿复现成功（独立复现四条新断言各自 exit1 → D 绿；progress 连续 5 轮 47/47）；D 上 `test:coverage` 2879/2879 exit 0，覆盖率 91.90/76.90/96.33（阈值 88/68/94 未降）；`npm run check` 2879/2879 exit 0；typecheck/docs:check/build 均 exit 0。
- **Limitations**：真实 GitHub Actions `macos-latest` 全步绿灯（含在线 `npm run deps:check`）尚未在离线审计阶段执行，必须 lead 合入、gate、`flow push` 后用 `gh run view` 实证 `conclusion: success`；未绿前不得收口。`tests/fixed-layout-init.test.ts` 与 `src/core/archive-restore.ts` 的同类残余风险因 custody 锁定/`src/**` 禁改边界本轮未触及；离线未运行 deps:check，未验证 Linux/Windows/子包；本地先红是确定性配置回归断言失败（不是远端非确定性竞态复现）。

## 绑定与证据

- `D_CI4=ec9d60d0ac3272de11c0246961aced25e6124bb0`，`tree=99c751bf3dd3ae574181ec6fd541457f4bef4cfb`，`S_CI4=ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`。
- 审计回执：`docs/engineering/tasks/交付-PF-CI-REPAIR-04-AUD.md`；证据：`docs/engineering/evidence/PF-CI-REPAIR-04-AUD/`（107 文件，C1–C6 报告与原始日志）。
- 触发失败：GitHub Actions run 51705302947（head d6f04d7）唯一失败 `tests/progress.test.ts:922` 的 `.git/objects/maintenance.lock` 竞态；本轮同时收口全仓扫描出的另外三处未锁哈希同源测试。

## 下一步

- 合并 `pf-ci-repair-04` 到 main；把当前阶段最终索引改为 CI4 任务对（CI3 保留在历史）；重新跑最终 gate，生成 review pack 并 push。
- push 后用 `gh run view` 核实新 run 的真实 `conclusion: success`；若仍红则继续返修。
