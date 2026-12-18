---
title: 交付记录 · PF-C2-LOCAL-LEDGER-01 离线原型
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: c2-isolated-builder
last_verified: 2026-12-18
verified_against: f040e08a02935f2e5cab61778a8e43a2e35eecd9
---

# PF-C2-LOCAL-LEDGER-01 离线原型（未签）

## 一句话结果
交付独立的 C2 本地账本与人工对账只读投影，并验证两个普通本地进程竞争同一逻辑键时只允许一份获锁和入账。未接入 PF 或 DSH 入口。

## 变更文件
<!-- scope -->
- `src/core/role-session-ledger.ts`
- `tests/role-session-ledger.test.ts`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/SHA256SUMS`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/red.log`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/red.exit`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/green.log`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/green.exit`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/typecheck-final.log`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/typecheck-final.exit`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/environment.txt`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/boundary.md`

- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/SHA256SUMS`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/default-green.exit`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/default-green.log`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/strict-green.exit`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/strict-green.log`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/strict-red.exit`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/strict-red.log`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/typecheck.exit`
- `docs/engineering/evidence/PF-C2-LOCAL-LEDGER-01/umask-followup/typecheck.log`

## 逐条判据结论
- 普通并发与唯一入账：两个独立 Node 进程同步开始，SQLite `BEGIN IMMEDIATE` 与唯一键仅给一位 claim owner；只有该进程能登记一次 attach 和交付。更换 native session ID 不产生第二份 claim；未核 owner 拒绝。
- 中断对账：请求、实际 attach 和交付是不同状态。进程退出后只读对账不写入、不抢占、不自动重启；形态吻合的外部证据只返回可供人工复核，不自动确认。事务内一次合法 UPDATE 因普通退出未提交而回滚，恢复次数保持零。
- 核对对象：坏退出、失败检查、非同一候选 OID 或 receipt blob、非同一租约不发布；同租约同证据重放不改账本、不增加计数。终态同一事务内封存事件历史和准确对象绑定。

## 验证证据
- 独审 P2：父候选 `c9480f1` 在单次 subprocess umask 077 下仅目录模式负例失败（Missing expected exception）；原例实际只创建了 0700。修订只在同一自建测试目录显式设置 0755 并 stat 确认；拒绝仍由账本原实现处理。局部 umask 077、022 分别 20/20，类型检查通过；原封存历史不动。见 `umask-followup/SHA256SUMS`。
- 父版配新定向文件时模块不存在，`node --test tests/role-session-ledger.test.ts` 退出 1。当前 `node --test tests/role-session-ledger.test.ts tests/run-resume.test.ts tests/role-session.test.ts` 20/20（新 7、继承 13），退出 0；`node node_modules/typescript/bin/tsc --noEmit` 退出 0。原始见同 ID evidence 目录，各文件与退出码加总列于 SHA256SUMS。
- Lead 明确冻结独立离线 ID、父 SHA 和本变更范围；未收到新的可执行任务包，不伪造签发或借用旧 C2 的 `check-return` 合同。以确切提交与冻结白名单复核差异。

## 未验证
实际 PF/CLI 接线、原生调用/租约证据真伪、模型字面值一致性、真实时候的回执溯源、故障后主电源损失或设备控制器持久性、Node 支持下限的所有补丁版本及其他平台。原型仅允许 Darwin APFS；本机 Node 24.14.1/SQLite 3.51.2，`node:sqlite` 有实验警告。没有改 engines、安装依赖或触及任何既有数据库。无关于容灾 SLA 的承诺。

## 自决记录
现有纯构件不改；单独账本采用本机标准库和明确初始化，不用旧 C2 / 普通 run/quota 账本。合成测试只创建自己的私有目录和数据库。无产品入口或自动回填。提交的是离线原型，不是执行声明。

## 需要人工复核
复核确切新提交、SQLite 事务与文件系统前提、真实未接入边界、崩溃后的人工只读诊断与对象绑定。

## 需要决定
- needs: astra
- blocking: true
- question: 后续实际接入口、版本化模型证据和可靠持久存储宿主是否另行冻结？
- options: 明确真实前件后另开受限测试，或继续保持离线及不接入。
- recommendation: 先完成模型来源和可信原生验证，再单列入口和持久化宿主。
- consequence: 不明确就仅保留本离线原型和证据，不运行真实模型或宿主。

## 经验系统交付检查
采用 LESSON-GEN-007 的先红后绿、分开 checkpoint/attach 与交付。新经验候选：故障后把「回读可供人工核对」与「接受某次交付」拆成两个动作；独立正反例覆盖事务未提交退出、真实记账后退出、重复与冲突回放。适用有本地锁和可靠同步的环境，换文件系统、Node/SQLite 版本或原生桥时重新核对。

## 本次发现
未发现需扩本轮写集的问题；前件和实验兼容限定如上。
