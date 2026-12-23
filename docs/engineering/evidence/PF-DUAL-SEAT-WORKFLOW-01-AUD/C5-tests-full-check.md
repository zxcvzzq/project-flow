# C5 独立证据 · 离线测试、红绿与整体回归

## 读 D 测试

`tests/dual-seat.test.ts` 1033 行，26 个 `test(...)`（`grep -c '^test('` = 26，≥16）。用例名见文件 435–990 行：help/limits、坏 plan 矩阵、未知 flag/子命令/缺值、15+ 预检/角色/taskId/dirty/HEAD/reviewer 已存在/重叠/state-dir/state 内嵌、成功两席/顺序/交接、reviewer role=reviewer、缺 usage 不填 0、--models 透传+省略默认、--dry-run 零写、同 state 重跑拒绝、builder 三类失败不启 reviewer、writable reviewer gate、reviewer 改源码/越界/builder 篡改、结论非法/缺失、CHANGES_REQUESTED/BLOCKED 合法完成、status 成功/失败只读与缺/坏 state。fixture 自建临时 git seed→clone、fake node executor、临时 models、临时 state-dir，不调用真实模型/网络/宿主。

## 独立复跑（cwd=D，真实 exit）

- `node --test tests/dual-seat.test.ts tests/dispatch.test.ts tests/run.test.ts tests/role-view-wiring.test.ts` → **exit0**，tests **113** / pass **113** / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms **24897.421083**（`raw/c5-aud-targeted-run.txt`）。
- `npm run typecheck` → **exit0**（`raw/c5-aud-typecheck.txt`）。
- `npm run docs:check` → **exit0**（`raw/c5-aud-docs-check.txt`）。
- 独占 `npm run check`（OP-008）：起跑前 19:34:24+0800 `pgrep/ps` 无 `node --test|npm run check|npm test`；以单进程 `npm run check`（cwd=D，head=D）运行并每 20s 采样（`raw/c5-sampler.mjs` → `raw/c5-aud-full-check-sampling.txt`），start=2026-12-23T11:34:30Z / end=11:40:35Z，**EXIT_CODE=0**，typecheck 通过，tests **2496** / pass **2496** / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms **363943.259959**（`raw/c5-aud-full-check.txt`）。采样 19 次：起跑 sample0 count=0；运行中 11 条进程全为单一链 `npm run check(71088)→sh -c npm run typecheck && npm test→npm test→node --test tests/*.test.ts(71192)` 加其并发 worker 子进程（父 PPID 均 71192），无第二个 full check/npm test 链；结束前递减到 5，结束后无残留（复跑 pgrep 空）。D HEAD 仍 D、tracked clean。

## builder 历史日志独立读回（不补造）

D 证据目录 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/`：
- `red-before.txt`：tests 25 / pass 0 / fail 25 / cancelled 0 / skipped 0 / todo 0，duration_ms 7815.563458，末行 `EXIT_CODE=1`；失败项为新入口测试（help 输出缺 dual-seat、plan 拒绝等）。
- `green-attempt-1..5.txt`：真实中间试次（名称叫 green，但数据为）0/25→7/18→12/13→23/2→25/0（tests 均 25）；均无显式 exit 码字段。
- `green-after.txt`：tests 26 / pass 26 / fail 0，duration_ms 21839.276375；日志内无显式 EXIT_CODE（26 pass/0 fail 对应 exit0，仅缺显式记录，非计数矛盾）。
- `npm-run-check.txt`：tests 2496 / pass 2496 / fail 0，duration_ms 326535.405375，`EXIT_CODE=0`；`process-sampling.txt` 记录启动前/中/后单链采样。
- `npm-run-check-interrupted.txt`：tests 1178 / pass 1102 / fail 0 / cancelled 76，无 exit 码（工具外层 120s 中断），`process-sampling-interrupted.txt` 保留；builder 回执明确“不计为通过”，已由后续独占 2496/2496 复验。
- 多次 green 的解释（回执验证证据行 57）：均为实现接线后夹具/约定修正（estimate.fallback=[] 非法、收据缺判据 C1、handoff.reviewerBaseHead 未赋值、usageSummary byResolvedIdentity 未知事件），每次保留原始日志；原始日志只显示失败计数，无法从日志独立证明每条失败的具体原因（历史不自证，不据此补造）。最终 D 的 26 测试与独立复跑全绿一致；未发现未解释的最终失败。

## 红态可复现（独立）

在 `/tmp/pf-ds-red-*` 用 `git archive S` 展开 S（`ab1b870…`）源码树，复制 D 的 `tests/dual-seat.test.ts`，运行 `node --test tests/dual-seat.test.ts` → **exit1**，tests **26** / pass 0 / fail **26**，duration_ms 12608.756833（`raw/c5-aud-red-repro.txt`）。证明“实现前红”不是补造：S 状态（无双席实现）+ D 测试确实全部失败。

## C5 覆盖缺口（随 F1）

- `tests/dual-seat.test.ts:884-903` 的 writable reviewer 用例使用 `buildFixture({reviewerReadOnly:false})`，而 `buildFixture` 默认给 reviewer task 写入 `estimate.primary='reviewer-model'`（`:306-308`），因此只覆盖 `runTask` 冻结 primary 的只读 gate。独立反例显示无 estimate 的合法 task 会绕过该 gate 并真实执行 writable reviewer（C2 F1）。故测试数量与既有场景通过，但“writable executor 被拒且未执行”的覆盖不足，与 F1 同源。

## 结论

C5 测试、红绿复现、定向/typecheck/docs:check 与独占全量均实跑通过（2496/2496 exit0）；历史日志读取保留全部失败/中断事实。但只读 gate 覆盖缺口归入 F1，需修复后随 C2 复审。
