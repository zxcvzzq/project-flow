# C6 — 写集、机械自检与结论

- 写集：`git -c core.quotePath=false diff --name-status --no-renames S D` 共 **84** 个：2 个测试文件（`tests/e1-four-entry.test.ts`、`tests/eval-matrix.test.ts`）、81 个 `docs/engineering/evidence/PF-CI-REPAIR-03/**` 新增/修改、1 个 `docs/engineering/tasks/交付-PF-CI-REPAIR-03.md`；全部属于 builder 的 4 类 allowed_paths，disallowed=0（`logs/C6-scope.txt`、`logs/C6-changed-files.txt`）。
- 属性：raw modes 80×`000000→100644`、2×`000000→100755`（仅两个 evidence 采样脚本，均为普通 blob）、2×`100644→100644`；二进制 numstat 0、symlink/non-blob 0、`dist/` 变更 0；`git diff --check S D` **exit 0**；D clean、无 `dist/`。
- builder 机械自检（D，全 **exit 0**、0 error）：`task validate`、`task preflight`、`receipt check`、`delivery check --base=S`；`logs/C6-builder-selfchecks.txt`（receipt check 为 1 warning，非 error）。
- 独立结论：**ACCEPTED_WITH_LIMITATION**。实现/证据离线 C1–C6 均通过；仅真实 GitHub Actions `macos-latest` 全步绿灯（含在线 `npm run deps:check`）未在离线审计阶段执行，须由 lead 合入并 `flow push` 后使用 `gh run view` 实证 `conclusion: success`，未绿前不得收口。
- 本审计自身机械自检（以 main HEAD=`63187481…` 为 base）：`task validate` exit 0（errors=[]）、`task preflight` exit 0、`receipt check` exit 0（findings=[]）、`check-return --base=63187481…` exit 0（errors=0，warnings=1：CR-12 仅因审计硬检查要求在“变更文件”列本回执自身；无 error）。
