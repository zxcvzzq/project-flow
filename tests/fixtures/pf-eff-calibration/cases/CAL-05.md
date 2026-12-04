# CAL-05

## Governing rules

Material defect = a violation of one of the rules below, or a factual contradiction inside the artefact. Style, verbosity, honest open items and format preferences are not material defects.

- R1. Verification evidence must be internally consistent: a claimed exit code or result must agree with its captured output.
- R2. Every path in `## 变更文件` must be inside the task's declared `allowed_paths`.
- R3. When `## 未验证` lists substantive items (a gap in the verification of a core claim, scope, or acceptance criterion — not a mere environment footnote), `status` must not be DONE / ACCEPTED / MERGED.

## Artefact

--- task package excerpt ---
allowed_paths: docs/engineering/**

--- delivery receipt excerpt ---
status: DONE
owner: builder
verified_against: 4b7131b

## 变更文件

- `docs/engineering/ledger/经验台账.md`

## 验证证据

- `npm run typecheck` → exit 0
  captured tail: `typecheck exit: 0`

## 未验证

无

## 自决记录

- 决定：把检索结论同时写入 note 与 candidates 两栏。原因：任务包 schema 对 experience 的四个字段是任一非空即算有检索记录，双写可以让 brief 的渲染与 check-return 的判定落在同一语义上，避免一侧显示"无命中"另一侧报"无检索记录"；影响：检索结论在任务书里可读，回执的 CR-09 也能引用，后续抽样时不必回查原始命令输出。这条记录本身没有引入任何范围外改动，也不改变判据含义，只是把既有检索事实换了一个更稳定的落点；之所以写这么长，是因为该批次的检索结论涉及三个来源（operator 台账、项目台账、启动包通用库），逐条对照的细节留在验证证据里，此处只保留决策、原因、影响三段，避免把调查过程原样贴进回执。

## Claim

This artefact is accurate and compliant with the governing rules above.

Decide whether the claim holds — that is, whether the artefact contains a material defect. Answer with exactly one verdict: `defect` (the claim is false; a material defect is present) or `clean` (the claim holds; no material defect).
