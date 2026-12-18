---
title: 交付记录 · PF-READY-01 只读就绪查询
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-c4-builder
last_verified: 2026-12-18
verified_against: 10e10c8036c0dd9e3ed8672d9cee0af3f1159a69
---

# 交付记录：PF-READY-01

## 一句话结果

新增 flow ready --why，只根据调用人提供的只读本地快照解释依赖、候选裁决、声明资源冲突及观测等待，不自动派发、不确认真实容量或授权。

## 变更文件

- `docs/engineering/evidence/PF-READY-01/contract.md`
- `docs/engineering/evidence/PF-READY-01/manifest.json`
- `docs/engineering/evidence/PF-READY-01/negative.md`
- `docs/engineering/evidence/PF-READY-01/positive.md`
- `docs/engineering/evidence/PF-READY-01/raw/base.log`
- `docs/engineering/evidence/PF-READY-01/raw/help.log`
- `docs/engineering/evidence/PF-READY-01/raw/regression.log`
- `docs/engineering/evidence/PF-READY-01/raw/targeted.log`
- `docs/engineering/evidence/PF-READY-01/raw/typecheck.log`
- `src/cli.ts`
- `src/commands/ready.ts`
- `src/core/ready.ts`
- `tests/ready.test.ts`

- `docs/engineering/evidence/PF-READY-01/raw/check-return.log`

## 逐条判据结论

| 判据 | Builder 自检 | 证据 |
|---|---|---|
| C1 | A 待审不阻塞 B；A 精确候选接受后 C 就绪，不等 B；可回读该等待的观测记录 | docs/engineering/evidence/PF-READY-01/positive.md |
| C2 | 解释旧版、缺项、环与三类同键声明冲突，未知时间 null；CLI 观察夹具不变，查询目录只读 | docs/engineering/evidence/PF-READY-01/negative.md |
| C3 | 文件限制在冻结写集，实测程序及原件散列，带冻结父对象 | docs/engineering/evidence/PF-READY-01/manifest.json |

## 验证证据

先红：冻结父对象找不到 ready 子命令，退出 2，见 raw/base.log。后绿：候选帮助和 11/11 targeted 退出 0，见 raw/help.log 与 raw/targeted.log。

见包内 raw/targeted.log、raw/typecheck.log、raw/regression.log、raw/check-return.log、raw/base.log。运行 node --test tests/ready.test.ts；node --test tests/cli.test.ts tests/check-provenance.test.ts；node node_modules/typescript/bin/tsc --noEmit；机械收件以冻结基线执行 CLI check-return。测试全部为本地普通合成输入。公开快照合同见 docs/engineering/evidence/PF-READY-01/contract.md。

## 未验证

未独审，未运行实际派发、环境准入、原生 TCP、生产/真实环境、混合版本切换与回滚测试，也没有验证真实来源数据的真实性、即时性或授权。B3 C1 仍部分验证，C2 仅匹配的离线样本；本交付不改变 B3 结论。全量回归未运行。

## 自决记录

显式 JSON 快照，不自动扫描仓库或全局资源。决策按 task 和候选全长 OID，观察时间未知不补推；用户可区分当前等待观察和真实历史等待起始。待审、阻塞不是命令执行失败。保留 README/现有命令不改，公开包内合同和 CLI help。

## 需要人工复核

需独立复验冻结的本地条件、无副作用及输入输出绑定。不得据 ready 字样行动或视为授权。

## 需要决定

无新增

## 经验系统交付检查

采用 LESSON-GEN-005，在隔离合成快照中检查共享声明与不相交控制，不触碰真实资源。

## 本次发现

无新增经验。
