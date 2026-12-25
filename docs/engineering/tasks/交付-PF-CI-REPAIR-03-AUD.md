---
title: 交付记录 · PF-CI-REPAIR-03-AUD 独立只读审计
doc_type: delivery_receipt
status: AUDITED
owner: auditor-ci-repair-03
last_verified: 2026-12-25
verified_against: 197ecffc81e379a082577f73ce6187ec24236b71
---

# 交付记录 · PF-CI-REPAIR-03-AUD（独立只读审计）

## Review conclusion

ACCEPTED_WITH_LIMITATION

C1–C6 均有独立源码/命令/字节证据支持；真实 GitHub Actions `macos-latest` 全步绿灯与在线 `npm run deps:check` 未在离线审计执行，须由 lead 合入并 `flow push` 后用 `gh run view` 实证 `conclusion: success`，未绿前不得收口。

## 一句话结果

对最终 D=`197ecffc81e379a082577f73ce6187ec24236b71`（tree `274f7cc858d0eb5a929c2e989d70430262092643`）的独立审计通过：两份测试夹具的修复严格在允许写集内，先红后绿可复现，独立独占 coverage（2875/2875，91.57/76.98/96.12）与完整 `npm run check`（2875/2875）均 exit 0；仅余真实 macOS CI 与联网依赖检查的离线限制。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 五项绑定、血缘与受保护路径 | met | `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/C1-binding-and-boundary.md`：D/tree/worktree 一致且 clean，S→D ancestor exit 0、D→main exit 1，受保护 diff 为 0 |
| C2 两份测试 diff、零弱化、先红后绿 | met | `C2-diff-and-red-green-audit.md`：`treeSnapshot` 未改；e1 red exit 1→green 5×exit 0；eval red exit 1→full green 14/14 exit 0 |
| C3 阈值零下降与独立 OP-008 coverage | met | `C3-coverage-audit.md`：配置未改；2875/2875 pass，all files 91.57/76.98/96.12；33 mid 样本 EXTERNAL=0 |
| C4 typecheck、docs:check、tmpdir build | met | `C4-directed-and-build-check.md`：三命令 exit 0；tmp build-info 合法；D clean 且无 dist |
| C5 独立 OP-008 完整 npm run check | met | `C5-exclusive-full-check.md`：2875/2875 pass、0 fail/cancel/skip，real 457.34；31 mid 样本 EXTERNAL=0 |
| C6 写集、机械自检、三选一结论 | met | `C6-scope-receipts-verdict.md`：84 路径全 allowed、diff --check exit 0；builder 四项自检 exit 0；本席自检见验证证据 |

## 变更文件

- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/C1-binding-and-boundary.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/C2-diff-and-red-green-audit.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/C3-coverage-audit.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/C4-directed-and-build-check.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/C5-exclusive-full-check.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/C6-scope-receipts-verdict.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C1-git-evidence.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-diff.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-green-1.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-green-2.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-green-3.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-green-4.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-green-5.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-green-exits.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-red-meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-e1-red.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-eval-diff.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-eval-green-meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-eval-green.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-eval-red-meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C2-eval-red.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-attempt2-enospc-summary.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-attempt2-enospc.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-attempt2-enospc.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-post.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-pre.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage-summary.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C3-coverage.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C4-build-meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C4-build.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C4-directed.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check-post.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check-pre.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check-summary.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C5-full-check.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C6-builder-selfchecks.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C6-changed-files.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/C6-scope.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03-AUD/logs/op008-sampling.sh`
- `docs/engineering/tasks/交付-PF-CI-REPAIR-03-AUD.md`

## 验证证据

- **C1 绑定/边界**：`git -C "$PF_CI3_WORKTREE" rev-parse HEAD^{tree}` → `274f7cc8…`；`git merge-base --is-ancestor 63187481… 197ecffc…` **exit 0**；`git merge-base --is-ancestor 197ecffc… main` **exit 1**；worktree `status --porcelain` 0 行；`git diff S D -- <受保护路径>` 0 行（`logs/C1-git-evidence.txt`）。
- **C2 真实先红→后绿（D 未改）**：在 `/tmp` 的 S archive 中只保留 D 新回归测试并回退夹具修复行：`node --test tests/e1-four-entry.test.ts` → **exit 1**，`ℹ tests 27 / pass 26 / fail 1`，`Command failed: git config --local --get maintenance.auto`；随后干净 D `node --test tests/e1-four-entry.test.ts` 连续 5 轮均 **exit 0**，每轮 `tests 27 / pass 27 / fail 0`（`logs/C2-e1-red.log`、`logs/C2-e1-green-{1..5}.log`）。eval tmp 副本回退 `task.repo` 行后 `--test-name-pattern='PF-CI-REPAIR-03 C2: all four temporary task copies' tests/eval-matrix.test.ts` → **exit 1**（tests 1/pass 0/fail 1，actual=/Applications/My_everything/dsh/project-flow，expected=/private/tmp/…）；干净 D 全文件 `node --test tests/eval-matrix.test.ts` → **exit 0**（`ℹ tests 14 / pass 14 / fail 0 / cancelled 0 / skipped 0`，real 219.17；`logs/C2-eval-red.log`、`logs/C2-eval-green.log`）。builder 原始 red/green 退出码 1/0 也已核对（14→13 pass/1 fail 与 14/14）。
- **C3 配置+coverage**：`git diff --exit-code S D -- package.json package-lock.json .github/workflows/ci.yml` **exit 0**；`npm run test:coverage`（OP-008 采样）→ **exit 0**，`ℹ tests 2875 / pass 2875 / fail 0 / cancelled 0 / skipped 0`，`all files | 91.57 | 76.98 | 96.12`，real 493.44；pre/post 0 行、mid 33/OWNED 294/EXTERNAL 0（`logs/C3-coverage.*`）。
- **C4 定向/隔离构建**：D 上 `npm run typecheck` **exit 0**、`npm run docs:check` **exit 0**；`git archive D` 到 `/tmp/pf-ci3-audit-build.t5NRmx` 后 `npm run build` **exit 0**，`dist/build-info.json` 合法（name/version/ISO builtAt/node，commit=null 因 archive 无 .git），`valid:true`；D status 0 行且 `dist/` 不存在（`logs/C4-*.log`）。
- **C5 完整 check**：OP-008 独占 `/usr/bin/time -p npm run check` → **exit 0**，`ℹ tests 2875 / pass 2875 / fail 0 / cancelled 0 / skipped 0`，real 457.34；pre/post 0 行、mid 31/OWNED 342/EXTERNAL 0，跑后 D status 0 行（`logs/C5-full-check.*`）。
- **C6 写集/自检**：`git diff --name-status --no-renames S D` 共 84 路径，全部落于 4 类 allowed_paths（tests 2、builder evidence 81、receipt 1），disallowed 0、二进制 0、symlink 0、dist 0；`git diff --check S D` **exit 0**。builder `task validate` / `task preflight` / `receipt check` / `delivery check --base=S` 均 **exit 0 / 0 error**（`logs/C6-builder-selfchecks.txt`）。
- **C3 过程反例（环境已排障）**：清理主机临时目录前，第一次 coverage 出现未改动 `deepseek-calibration-gate.test.ts` 的 R3 30s callback timeout；第二次 ENOSPC（`logs/C3-coverage-attempt2-enospc.log`，30 fail）。系统 TMPDIR 中历史 eval 残留约 4.9GB，清理后可用约 10GB，同一 D 上第三次 coverage 与完整 check 均达上述全绿；未改 D 任何文件。
- **本席机械自检**：`task validate` **exit 0**（0 errors）、`task preflight` **exit 0**、`receipt check` **exit 0**（findings=[]）、`check-return --base=63187481…` **exit 0**（errors=0，warnings=1：CR-12 仅因按审计硬检查 #9 在“变更文件”自列本回执，check-return 不把回执自身计为实际 diff；无 error）。

## Findings

无（未发现需要修改 D 的 P0/P1/P2 缺陷；审计主机资源失败的反例与既有计时敏感风险见 C3 证据及“未验证/需要人工复核”）。

## 派单预算

预算 effective 50min、extension 25min；本次在延期窗口内完成（含 lead 重绑最终 D 与清理审计主机临时盘）。

## 未验证

- 真实 GitHub Actions `macos-latest` workflow 全步绿灯（含在线 `npm run deps:check`）未在离线审计阶段执行，须由 lead 合入并 `flow push` 后使用 `gh run view` 实证 `conclusion: success`，未绿前不得收口。
- 未联网运行 `npm run deps:check`（`npm audit`/`npm outdated`），不声称依赖在线检查通过。
- 未验证 Linux/Windows runner 与独立子包 `dsh-pf-route-config/test/*.test.mjs`（本仓库根测试命令不覆盖）。
- C3 第一次主机资源压力下的 R3 callback 30s 超时未另做隔离复现；清理后首次绿色 run 未重现，不能据此证明该既有测试对低磁盘/高负载完全免疫。

## 自决记录

- lead 在审计中途将最终 D 从 `ffb5453` 更新为 `197ecffc`；立即停用旧 D，删除旧绑定证据日志，并在最终 D/tree 上重取 C1 及后续全部验证。
- C2 红态仅在 `/tmp` 的 `git archive S` 副本中回退夹具修复行（保留新增回归测试），不修改仓库测试；eval 红态用 `--test-name-pattern` 单独运行新增正向用例，完整 eval 绿态仍在 D 上跑全文件 14/14。
- C3 先在主机临时目录清理历史 `pf-matrix-*` 残留（约 4.9GB，均为测试临时副本，未触仓库文件），再重跑 OP-008；失败尝试日志保留为 attempt2-enospc，第一次 timeout 原始日志未单独保留，已在 C3 证据如实注明。
- C4 仅在 `/tmp` archive 副本软链原仓库现有 `node_modules` 供 `tsc` 使用；archive 无 `.git`，build-info 的 `commit:null` 属脚本既有行为；D 全程无 `dist/`。

## 需要人工复核

- 既有未改动的 `tests/deepseek-calibration-gate.test.ts` R3 回调测试在主机资源紧张时曾出现 30s `callback-not-reached` 超时，清理后未重现；不属于本批写集，是否另开任务处理其资源敏感性请 lead 决定。
- 真实 GitHub Actions 绿灯与在线 deps 检查须在 lead 合入推送后复核（见“未验证”），未绿前不得收口。

## 经验系统交付检查

- 采纳 OP-008：coverage 与完整 check 均串行独占并留存 pre/mid/post `ps` 采样（两次最终绿色运行 EXTERNAL 均为 0）。
- 未采纳 L-001/OP-003/OP-006/OP-009/OP-012（与本任务两份测试夹具的 CI 修复无关，理由见任务书）。
- 无新增经验：`无新增`。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

本席 auditor-ci-repair-03 未参与 PF-CI-REPAIR-03 实现；仅在本任务 allowed_paths 写本回执与证据，不改源码、测试、任务包或历史证据；未 commit/merge/gate/push。审计结论为独立三选一，最终采纳仍由 lead 决定。
