# C3 · 共享修复范围、候选全集与其它调用者

结论：**met**。修复位于共享 runTask 最终候选解析处，不是 dual-seat 特判；对所有最终 candidates 逐个校验，且在 ledger/attempt/spawn 之前。直接调用者 flow run / flow model explain（dryRun）/ flow dispatch 已复核。

## 源码事实（D2 worktree 只读）

- `src/commands/run.ts:146-156` 新增 `assertResolvedCandidatesReadOnlyEligible(config, candidates, role)`：role 仅 auditor/reviewer 生效；`for (const alias of candidates) assertReadOnlyEligible(config, alias, role, 'Resolved candidate')`。`assertReadOnlyEligible` 要求 `config.executors[entry.executor]?.readOnly === true`，否则抛 RunInputError `<label> "<alias>" is not read-only for role "<role>".`（helper hint: Choose a read-only executor for every auditor/reviewer assignment in the chain）。
- `src/commands/run.ts:1007-1011` 调用点在最终 candidates 定型之后（resolveProfile → estimate.primary/fallback 既有 Assignment/Fallback 校验 → adaptiveSelection / v1 chain 后），并在 `runnerLedgerPaths()`、ledger row、evidence 目录/attempt、receipt 与 spawn 之前。D2 diff 见 `git diff S2 D2 -- src/commands/run.ts`（仅这两处新增 + 注释）。
- `src/commands/dual-seat.ts:753`：`const code = /not read-only/i.test(text) ? CODES.reviewerReadonlyGate : CODES.reviewerRunError;`，随后 `return fail('reviewer', code, 'reviewer runTask threw: ' + text)`；不吞错误文本。实测 state 中 message 保留 `not read-only` 原文，code=reviewer_readonly_gate。
- runTask 调用点检索：`src/cli.ts:1069`（flow run）、`src/cli.ts:1386`（flow model explain，dryRun:true）、`src/commands/dual-seat.ts:614`（builder）、`:742`（reviewer）。dual-seat 是直接 consumer，不需要自身特判；其他调用者共享同一 gate。

## 独立 caller fixture（D2 导出副本，raw/callers-c3.cjs；raw/callers-c3-rcpt.cjs 为带合法回执的正向控制）

| case | cmd | exit | executor 启动 | 关键结果 |
|---|---|---|---|---|
| d0-run-auditor-writable-noest | D0 flow run | 1 | **1** | executor 被启动（attempt 后因 fixture 无回执 delivery 失败）；flow-home 下写出 agent-runs.jsonl/quota.jsonl |
| d0-explain-auditor-writable-noest | D0 explain | 0 | 0 | ok=true（旧选择成功） |
| d2-run-auditor-writable-noest | D2 flow run | **2** | **0** | input error: Resolved candidate "aud-model" is not read-only for role "auditor" |
| d2-run-reviewer-writable-noest | D2 flow run | **2** | **0** | 同上，role reviewer |
| d2-run-auditor-writable-estimate | D2 flow run | 2 | 0 | Assignment "aud-model" is not read-only for role "auditor"（原语义保持） |
| d2-run-auditor-mixed-pool | D2 flow run | 2 | 0 | 首个只读 + 后续 writable 也整体拒绝，message 指向 aud-model |
| d2-run-dry-auditor-writable-noest | D2 flow run --dry-run | 2 | 0 | 同 Resolved candidate 错误 |
| d2-run-dry-reviewer-writable-noest | D2 flow run --dry-run | 2 | 0 | 同 |
| d2-run-dry-auditor-readonly-noest | D2 flow run --dry-run | 0 | 0 | ok=true（正向不退化） |
| d2-run-auditor-readonly-noest-rcpt | D2 flow run | **0** | 1 | ok=true delivered=true（合法回执正向控制） |
| d2-run-auditor-mixed-estimate | D2 flow run（estimate readOnly primary） | 1 | 1 | 执行了 readOnly 候选；因 fixture 假 executor 不写回执报 Receipt is missing or empty（非 gate 问题） |
| d2-explain-auditor-writable-noest | D2 explain | **2** | 0 | input error（不再成功选择） |
| d2-explain-reviewer-writable-noest | D2 explain | **2** | 0 | 同 |
| d2-explain-auditor-mixed-pool | D2 explain | 2 | 0 | 同 |
| d2-explain-auditor-readonly-noest | D2 explain | 0 | 0 | ok=true 正向控制 |
| d2-dispatch-auditor-writable-noest | D2 dispatch | 0 | 0 | 只生成提示词，不执行进程（符合预期） |

- D2 四个拒绝场景 fixture 根目录下 `find <root> -name agent-runs.jsonl -o -name quota.jsonl` 均无结果；D0 flow run 场景则存在两条 ledger 文件。证明 D2 拒绝发生在 ledger/attempt/executor 之前。
- 原始摘要：raw/caller-fixture-summary.json；每 case 完整 stdout/stderr/cwd/argv 可在 /private/tmp/aud-rew-01/results/<case>.json 复查（审计已归档关键摘要）。
- 范围外：`flow run --managed` 不走 runTask，本包不改；builder 的 C3 证据记录了该路径缺同型只读约束（Findings/后续建议）。本次审计未真实运行 managed 路径，列为未验证；不因此扩张修复。
