---
title: Task book · AUD-C2-04
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: TODO
risk: TODO
---

# Task book · AUD-C2-04 Audit C2 fixture

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L1
- Repository: TODO
- HEAD: TODO
- Read-only: yes
- Allowed paths: docs/**
- Forbidden paths: src/**
- Risk: TODO

### Required reading

- TODO

## Goals and non-goals

### Goal

Exercise experience rendering.

### Non-goals

- TODO

## Work items

### C1. fixture criterion

- Evidence: `docs/evidence/audit-fixture.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | fixture criterion | docs/evidence/audit-fixture.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

检索命中两条，按 id 顺序注入。

### L-001 (hit: project; path check-return)

- Rule: first rule
- Why: first why
- Evidence: docs/engineering/ledger/经验台账.md

### L-002 (hit: project; path check-return)

- Rule: second rule
- Why: second why
- Evidence: docs/engineering/ledger/经验台账.md

## Document impact

- Note: audit fixture only

## Role card (/private/tmp/pf-exp01-aud/kit/08-角色卡/builder.md)

---
title: Fixture role card · builder
doc_type: role_card
status: ACTIVE
owner: fixture
last_verified: 2026-12-06
verified_against: fixture
risk: L1
---

# 构建者（fixture）

只读夹具角色卡：用于审计 brief / dispatch 的角色卡渲染路径。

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

## 派单预算

- Effective minutes: 30
- Extension minutes: 15
- Source: default
- Confidence: medium
- Basis: default estimate
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
- checkReturn: false
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-AUD-C2-04.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: not required by the delivery contract
- Report back: changed files, commands and exit codes, unverified items, deviations
