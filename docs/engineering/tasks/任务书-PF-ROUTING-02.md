---
title: Task book · PF-ROUTING-02
doc_type: task
status: READY
owner: unassigned
reviewer: codex-main
verified_against: TODO
risk: L1
---

# Task book · PF-ROUTING-02 Score dispatch identities and control first-choice frequency

## Basic info

- Role: builder
- Reviewer: codex-main
- Review level: L1
- Repository: TODO
- HEAD: TODO
- Read-only: TODO
- Allowed paths: src/core/models.ts, src/core/model-routing.ts, src/core/agent-runs.ts, src/commands/run.ts, src/commands/model-feedback.ts, src/cli.ts, tests/models.test.ts, tests/model-routing.test.ts, tests/run.test.ts, models.example.json, README.md, docs/DESIGN.md, docs/已装Agent与模型清单-2026-12-03.md, skills/project-flow-model-routing/SKILL.md, docs/engineering/tasks/交付-PF-ROUTING-02.md, docs/engineering/experience/**
- Forbidden paths: docs/kit/**, dsh-plugin/**, models.json, .flow.json
- Risk: L1

### Required reading

- src/core/model-routing.ts
- src/core/models.ts
- src/commands/run.ts
- src/commands/model-feedback.ts
- skills/project-flow-model-routing/SKILL.md

## Goals and non-goals

### Goal

Make PF implementation dispatch use score-driven frequency, identify a candidate and its scoring history by exact Agent, provider model ID, and reasoning setting, and add the user's Grok Build route. Record the future premium-model deliberation design without enabling multi-model discussion in this release.

### Non-goals

- No KIE edits, no active multi-model council, no new MCP endpoints, no provider calls by the builder, no hard-coded latency result, no automatic rating of model output, no commits/push/gate. The main session manages the ignored models.json and installed skill copies.

## Work items

### W1. A candidate scoring identity is exact Agent ID + pinned provider model ID + configured reasoning effort. Add optional stable executors.<id>.agent defaulting to executor ID for older configs. Wire to newly written dispatch rows, feedback identity validation, and preview human/JSON output (display missing effort as executor/provider default, never infer actual setting). Preserve backward compatibility of legacy rows and feedback; rows with modelName but no agent ID can use recorded executor ID, older ambiguous rows without model name stay unscored. Alias renames or alternate adapters with the same declared Agent/model/effort can share evidence within project/role/profile. Same text model under a different Agent or effort must not share scores. Deduplicate exact identities in weighted profiles so aliases cannot give one tuple extra odds. Existing public flow runs projection stays backward compatible.

- Evidence: TODO

### W2. Add opt-in profiles.<id>.strategy="weighted" with adaptive:true; legacy static and ranked configs retain their order behavior. Percentages combine normalized exponential weights 2^((score - maxScore)/4) for 85% and a uniform 15% share for 15% total, giving each distinct eligible tuple a positive weight. Use a stable hash draw across task IDs and role/profile, so unchanged preview inputs give the same choice and enough distinct tasks converge on the declared weighting. Order first-choice then the remaining candidates by score; preserve retry.maxAttempts, quota-only fallback and auth/ordinary-failure immediate stop. Preview shows actual primary, complete fallback order, chances and identity, and performs no writes or launches. Keep independent audit/review static and read-only through the existing role boundary.

- Evidence: TODO

### W3. Update machine-shaped example for builder weighted with Codex GPT-6.2 Sol high, Grok Build grok-4.7-build-fast, existing Copilot Sol, and MiMo Flash as a low-initial-share subscription-quota implementation candidate. Pick performance-first priors (Codex Sol, Grok Build, Copilot Sol, MiMo Flash) and document that weights can move by evidence. Grok model ID appears in the authenticated local catalog; configure native one-shot '-p {prompt}', '--cwd {dir}', '-m {model}', '--sandbox workspace', '--permission-mode acceptEdits', '--no-memory', '--no-subagents', '--disable-web-search', '--output-format plain'; no unconditional approval. Default Grok reasoning can be recorded as provider/executor default when unset. Leave the existing fixed planner and audit gates/roles. Move MiMo Flash away from the default first ops position and give smoke/budget use an accurate note. No actual providers launched by builder.

- Evidence: TODO

### W4. Update README, DESIGN, local inventory routing section and the previously installed routing skill source with actual odds and Agent/model/reasoning meaning. Document future multi-vendor premium decision eligibility (e.g. Astra, Grok 4.7, Qwen4-Max, DeepSeek V4 Pro, Gemini Carbon when available, MiMo Pro, and compatible premium Kimi/GLM routes). KIE-style sequence: common evidence, independently frozen proposals, critique/evidence and consensus synthesis with explicit dissent/unknowns, independent reviewer and human approval. Make this design only, no active council/approval automation, no assumption a catalog entry means a validated adapter. Distinguish provider/agent, model, effort, and plan eligibility.

- Evidence: TODO

### W5. Prove with fake executors and pure distribution tests: many stable task IDs give every distinct tuple a chance, feedback changes empirical/theoretical frequencies, same task preview aligns with real local fake dispatch, same names across different Agents/efforts isolate, duplicates and alias migrations, old ledger and old reviews, old profile order and public projection, quota/auth semantics, and reviewer remains static. Run npm run check, doc check, check-return against the committed clone baseline, and write receipt. No provider inference in clone.

- Evidence: TODO

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| W1 | A candidate scoring identity is exact Agent ID + pinned provider model ID + configured reasoning effort. Add optional stable executors.<id>.agent defaulting to executor ID for older configs. Wire to newly written dispatch rows, feedback identity validation, and preview human/JSON output (display missing effort as executor/provider default, never infer actual setting). Preserve backward compatibility of legacy rows and feedback; rows with modelName but no agent ID can use recorded executor ID, older ambiguous rows without model name stay unscored. Alias renames or alternate adapters with the same declared Agent/model/effort can share evidence within project/role/profile. Same text model under a different Agent or effort must not share scores. Deduplicate exact identities in weighted profiles so aliases cannot give one tuple extra odds. Existing public flow runs projection stays backward compatible. | TODO |
| W2 | Add opt-in profiles.<id>.strategy="weighted" with adaptive:true; legacy static and ranked configs retain their order behavior. Percentages combine normalized exponential weights 2^((score - maxScore)/4) for 85% and a uniform 15% share for 15% total, giving each distinct eligible tuple a positive weight. Use a stable hash draw across task IDs and role/profile, so unchanged preview inputs give the same choice and enough distinct tasks converge on the declared weighting. Order first-choice then the remaining candidates by score; preserve retry.maxAttempts, quota-only fallback and auth/ordinary-failure immediate stop. Preview shows actual primary, complete fallback order, chances and identity, and performs no writes or launches. Keep independent audit/review static and read-only through the existing role boundary. | TODO |
| W3 | Update machine-shaped example for builder weighted with Codex GPT-6.2 Sol high, Grok Build grok-4.7-build-fast, existing Copilot Sol, and MiMo Flash as a low-initial-share subscription-quota implementation candidate. Pick performance-first priors (Codex Sol, Grok Build, Copilot Sol, MiMo Flash) and document that weights can move by evidence. Grok model ID appears in the authenticated local catalog; configure native one-shot '-p {prompt}', '--cwd {dir}', '-m {model}', '--sandbox workspace', '--permission-mode acceptEdits', '--no-memory', '--no-subagents', '--disable-web-search', '--output-format plain'; no unconditional approval. Default Grok reasoning can be recorded as provider/executor default when unset. Leave the existing fixed planner and audit gates/roles. Move MiMo Flash away from the default first ops position and give smoke/budget use an accurate note. No actual providers launched by builder. | TODO |
| W4 | Update README, DESIGN, local inventory routing section and the previously installed routing skill source with actual odds and Agent/model/reasoning meaning. Document future multi-vendor premium decision eligibility (e.g. Astra, Grok 4.7, Qwen4-Max, DeepSeek V4 Pro, Gemini Carbon when available, MiMo Pro, and compatible premium Kimi/GLM routes). KIE-style sequence: common evidence, independently frozen proposals, critique/evidence and consensus synthesis with explicit dissent/unknowns, independent reviewer and human approval. Make this design only, no active council/approval automation, no assumption a catalog entry means a validated adapter. Distinguish provider/agent, model, effort, and plan eligibility. | TODO |
| W5 | Prove with fake executors and pure distribution tests: many stable task IDs give every distinct tuple a chance, feedback changes empirical/theoretical frequencies, same task preview aligns with real local fake dispatch, same names across different Agents/efforts isolate, duplicates and alias migrations, old ledger and old reviews, old profile order and public projection, quota/auth semantics, and reviewer remains static. Run npm run check, doc check, check-return against the committed clone baseline, and write receipt. No provider inference in clone. | TODO |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

Operator OP-001/004/005 matched; project ledger no match; generic LESSON-GEN-001 and 011 matched using lesson suggest --include-kit; OP-001/004/005 are unrelated to the project-local routing state and no doc checker is being changed.

### LESSON-GEN-001 (hit: kit/06-通用经验:路由和配置测试)

- Rule: Prove the actual CLI and target profile, then cover positive and negative cases.
- Why: Avoid testing a helper while the CLI continues to use another candidate order.
- Evidence: kit/06-通用经验/LESSON-GEN-001-测试目标与独立判据.md §证据与验证

### LESSON-GEN-011 (hit: kit/06-通用经验:确认实际生效配置)

- Rule: Confirm the target config, tuple, and ledger are read before marking a scenario green.
- Why: Same-name model identities or wrong explicit profile can look like a valid result.
- Evidence: kit/06-通用经验/LESSON-GEN-011-环境差异复现确认生效层.md §证据与验证

### Rejected

- OP-001: No external shared ledger.
- OP-004: No managed ignore blocks.
- OP-005: No document checker logic changes.

## Document impact

- Needs update: `README.md`
- Needs update: `docs/DESIGN.md`
- Needs update: `docs/已装Agent与模型清单-2026-12-03.md`
- Needs update: `skills/project-flow-model-routing/SKILL.md`
- Note: Sync the operator CLI contract, local candidates, installed-skill source and later deliberation design.

## Role card (/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/builder.md)

---
title: 角色卡 · 施工员
doc_type: role_card
status: ACTIVE
owner: 启动包维护者
last_verified: 2026-10-25
verified_against: 6840c51
risk: L2
---

# 施工员（builder）

## 适用任务
- 按任务包实现改动，交付可复核的回执与证据。
- 需要在一个明确的允许路径范围内工作。

## 必读片段
- 任务包 `required_reading`；至少包含项目架构/契约与相关红线页。
- `../00-核心规范/任务状态与完成定义.md`：什么时候算完成。
- `../01-模板/交付记录.md`：回执格式。
- `../00-核心规范/回执与证据规范.md`：CR-01—CR-12 与证据 JSON。

## 允许 / 禁止
- 允许：任务包 `allowed_paths` 内的改动、运行项目测试/构建命令。
- 禁止：越过 `forbidden_paths`、改生产环境、改任务包/回执骗过检查。

## 判据
- 每条判据有可观察结果与证据；先红后绿。
- 未验证项如实写；状态不得把未验证写成 DONE。
- 改动路径 ⊆ 允许路径；有实际 diff 时用 `--base` 对照声明。

## 输出 schema
- 交付记录：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 本次发现 / 建议 / 经验系统交付检查。

## 红线
- R1—R6 任一命中：停工并上报；不把“没发现”写成“已排除”。

## 证据要求
- 命令 + 退出码 + 关键输出；失败尝试也留记录。
- 回执 `verified_against` 指向实际代码版本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] TODO

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 改动文件、验证证据、未验证、经验系统交付检查
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02.md
- Hand off to the reviewer; do not git add / commit / push
- Report back: changed files, commands and exit codes, unverified items, deviations
