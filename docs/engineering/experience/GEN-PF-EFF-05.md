---
title: GEN-PF-EFF-05 — seal machine-readable delivery facts against committed objects, never against self-declared hashes
doc_type: experience
status: PROPOSED
owner: external-executor (builder, PF-EFF-05)
last_verified: 2026-12-04
verified_against: PF-EFF-05 delivery commit (see receipt facts block)
risk: L1
---

# GEN-PF-EFF-05 (generic experience proposal — sanitized, for reviewer decision)

## 触发信号

A delivery record embeds machine-readable facts (commit ids, counts, command
results) that a checker is supposed to validate, and an earlier review found
the record did not match the committed artifact.

## 一句话结论

Never let a document hash itself: seal machine-readable facts by comparing
externally — checker recomputes the committed object id and the working-tree
object id and requires them equal, re-parses the **committed** copy on drift,
and treats an absent committed copy as hard failure, not as a warning.

## 证据

Before/after on identical inputs: a checker that only validates structure
returned success on a receipt whose facts were stale; after adding committed
blob equality, head-ancestor and diff-count comparisons (all via read-only VCS
plumbing), the same scenario fails with the exact hashes named. Negative
fixtures (uncommitted record, drifted record, mismatched counts, absent
evidence file) turn red before the rules exist and green after.

## 适用范围

Any review loop where a sub-agent's self-reported facts gate acceptance and the
versioned object store (git or equivalent) is reachable: CI receipts, LLM-agent
delivery records, audit manifests.

## 失效条件

The checker has no access to the repository/commit store (then facts can only
be treated as unverified claims); or the artifact format allows the record to
be edited after sealing without moving HEAD (then blob equality is blind).

## 复核日期

2027-03-04

> Sanitization note: names, paths, ticket ids and the specific tool are
> removed; the pattern is stated so a reader from any project can apply it.
> Proposal only — promotion to `docs/kit` (generic library) requires the kit
> owner's `lesson promote` decision, not this file.
