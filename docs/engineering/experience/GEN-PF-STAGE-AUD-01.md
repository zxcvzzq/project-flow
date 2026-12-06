---
title: 通用经验提案 · 跨包审计的 criteria 哈希必须按裁决声明对象复算，工作树副本可能已再基线
doc_type: experience
status: PROPOSED
owner: cc-qwen38-flash-audit-exec
last_verified: 2026-12-07
verified_against: c42374949acf5179d73b99852bd2ec620ef481fb
---

# 通用经验提案 · criteria 哈希按固定对象复算（未晋升，评审归 lead）

- 触发信号: 跨包审计中复算任务包 criteria 规范 JSON 哈希时，setup 提交与工作树/基线副本给出不同 SHA-256。
- 一句话结论: 任务包判据可能在裁决后、封本前被留痕再基线（如 PF-CONTRACT-01：`979ad5c7…`@07f87e0 → `101154e4…`@c423749），审计/封本一律按裁决声明的固定对象重算并同时报告两处值，禁止拿工作树副本冒名“封本时哈希”。
- 证据: `docs/engineering/evidence/PF-STAGE-AUD-01/version-hash.md` §1/§5a（本席 node+git 复算，含 `git diff 07f87e0 c423749 -- docs/engineering/tasks/PF-CONTRACT-01.task.json` 与 `git log --follow` 历史）。
- 适用范围: 一切按规范哈希绑定的审计、封本、check_contract 复算（CONTRACT/CHECK/GATE 系与本机制同构的任务）。
- 失效条件: 任务包被约定为不可变（setup 后禁改判据）或哈希锚点改为内容寻址的独立封本文件时。
- 复核日期: 2027-06-01（下次 PF 封本轮换或 schema v2 时提前复核）。
