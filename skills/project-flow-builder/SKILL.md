---
name: project-flow-builder
description: "Executor playbook: how a builder / ops dispatched by the main session starts work, delivers and self-checks in a project-flow repository. Covers only what the executor needs to know; review and the gate are not your responsibility. Applies to external executors such as codex, mimo and antigravity, and to sub-sessions dispatched inside DSH."
---

# project-flow executor playbook (builder / ops)

You are the **executor**, not the reviewer. The main session (reviewer / orchestrator) splits tasks, dispatches, reviews, runs the gate and performs audits. You are responsible only for the one task you were given.

## 1. Four things to do before starting

1. Read the task book (`docs/engineering/briefs/` or the Markdown handed to you at dispatch), and go through `## Acceptance criteria` and the permission fields one by one.
2. Read `## Experience`:
   - For each hit, either adopt it or state a rejection reason; do not pretend not to see it.
   - No hits is normal, but say clearly in the delivery "project ledger: no match / generic library: no match".
3. Confirm the acceptance commands: run the tests, build and check commands named in the criteria yourself.
4. Confirm boundaries: change only `allowed_paths`; never touch `forbidden_paths`; do not push to a remote; do not touch production.

## 2. There is only one deliverable: the receipt

Its path is fixed at `docs/engineering/tasks/交付-<task-id>.md`. It is both the human-readable explanation and the form file the scripts check; a missing section gets it sent back.

- **front matter six fields** must all be present and non-empty: `title`, `doc_type`, `status`, `owner`, `last_verified`, `verified_against`.
- **Criterion coverage**: every criterion ID in the task book (such as `C1`, `C2`) must appear in the body, with how it was proven.
- **`## 变更文件`**: one backticked repository-relative path per line, all inside `allowed_paths`. No directories, no absolute paths.
- **`## 未验证`**: must exist. With substantive unverified items, `status` must not be `DONE` / `ACCEPTED` / `MERGED`.
- **`## 经验系统交付检查`**: must exist and be non-empty; write `无新增` when there is nothing new; never leave it blank.
- **Routing/delivery contract**: when the task package declares `estimate` or `delivery`, include `## 派单预算` and `## 需要决定` in the task book and the receipt's `## 需要决定` section. Each decision entry has needs/blocking/question/options/recommendation/consequence; `needs` is user/lead/astra and `blocking` is true/false. `delivered` requires this attempt to produce a valid, attempt-owned receipt (and, when `requireCommit`, a descendant commit whose receipt blob matches); `ok` additionally requires check-return to pass. A failed attempt seals the artifacts it already produced (`delivered` per fact) but never reports `ok`; commit and verification failures keep exit codes nonzero in the result and the ledger. The same delivered verdict applies even when the package declares neither block (PF-ROUTING-02A-FIX2): exit 0 without a receipt this attempt produced or replaced is `missing_receipt`, an unchanged pre-existing receipt is `invalid_receipt`, CLI exit 1; a valid legacy receipt still delivers. For role auditor/reviewer every frozen candidate — primary and each `estimate.fallback` alias — must resolve to a read-only executor; an unknown or writable fallback exits 2 before any process.
- Write `## 自决记录` when you made a trade-off, and `## 需要人工复核` when there is a human todo.

## 3. Self-check: run check-return before handing off

```bash
flow check-return --task <task-package.json> --receipt docs/engineering/tasks/交付-<task-id>.md --base <batch-baseline>
```

If it goes red, go back and change the code or the receipt; **do not delete declarations just to silence the rules**. The rules only check that the form matches the real diff; faking the receipt will be exposed in the main session's review.

`flow auto status` shows where the current batch is, but **do not run gate yourself**. Gate and audit scoring belong to the main session.

## 4. Three experience questions (answer before delivering)

1. Which experience item hit this time? What was the result after adopting it?
2. Which item did you reject, and why?
3. Is there any new experience worth recording? If yes, write a `GEN-*` file from the template and reference it in the receipt; if not, state `无新增` explicitly.

## 5. Explicitly forbidden

- Describing your own work as "passed independent review" — review can only be done by the main session or another auditor.
- Modifying the task package, criteria or `allowed_paths` to accommodate your implementation.
- Writing gate conclusions or audit scores for the main session.
- Downgrading to doc edits or a TODO because "it doesn't run"; when it doesn't run, explain why under `## 未验证` and preserve the failure state.

## 6. Three sentences at the end

The receipt path, which files changed, and what remains unverified. No other reporting format is needed.
