---
title: GEN-PF-EFF-05-FIX — an opt-in gate must read its opt-in from the same authority the checks enforce
doc_type: experience
status: PROPOSED
owner: external-executor (builder, PF-EFF-05-FIX)
last_verified: 2026-12-04
verified_against: PF-EFF-05-FIX delivery commit (see receipt facts block)
risk: L1
---

# GEN-PF-EFF-05-FIX (generic experience proposal — sanitized, for reviewer decision)

## 触发信号

A checker decides "is this artifact sealed/declared?" by reading the mutable
working copy, while its actual verification compares against an immutable
committed object (VCS blob, signed manifest, registry digest).

## 一句话结论

Detection and verification must share one authority: if the committed object
is authoritative for the checks, it must also be authoritative for deciding
whether the checks apply — otherwise deleting the declaring block from the
working copy silently converts "sealed" into "opted out" and the entire
control layer is bypassed with exit 0.

## 证据

Reproduced on a checker that returned exit 0 / zero findings when the sealing
section was removed from the worktree copy of a receipt that still sealed it
at HEAD. After routing the opt-in probe through the committed blob (parse the
committed copy, require FACT-style mismatch errors naming both object ids, and
continue the remaining checks against the committed copy), the identical
scenario exits 1 with the mismatch named; legacy artifacts (no section in
either copy) stay byte-for-byte unaffected, and reverse-direction drift
(corrupted committed claim, "fixed" worktree copy) still fails quoting the
committed values. Red-before-green fixtures exist on both sides.

## 适用范围

Any sealed-artifact validation loop: delivery receipts, audit manifests,
lockfile/attestation checkers, policy gates that skip themselves when a marker
is absent.

## 失效条件

The checker cannot read the committed store (then the committed copy cannot be
probed and everything is an unverified claim); or the workflow legitimately
allows de-sealing by advancing HEAD — that must be an explicit, reviewable
step, not something a worktree edit accomplishes.

## 复核日期

2027-03-04

> Sanitization note: tool names, task ids, repo paths and client context are
> removed; a reader from any project can apply the pattern without knowing the
> source. Proposal only — promotion to `docs/kit` requires the kit owner's
> `lesson promote` decision, not this file.
