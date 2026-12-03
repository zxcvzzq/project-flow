---
title: 通用经验提案 · 进程组回收确认必须等 ESRCH
doc_type: experience_proposal
status: DRAFT
owner: builder-subsession
last_verified: 2026-12-04
verified_against: 35af1928b7c9e9db06cd0654eee5e2fdd24d4215
---

# GEN-PF-ROUTING-02B1 · 提案（未入册，待 lesson promote）

## 一句话结论

向独立进程组发终止信号后，`kill(-pgid, 0)` 在成员已死但尚未被各自父进程回收（僵尸）的短暂窗口内会返回 EPERM 而不是 ESRCH；「权限不足」不等于「组已消失」，进程隔离的完成判定必须轮询到 ESRCH，否则会把未确认回收误报为已确认。

## 触发信号

- 编排器/守护进程对子进程组做 SIGTERM→SIGKILL 回收，并用 `kill(-pgid,0)` 或同类探测断言「组已不存在」；
- 测试中出现偶发抖动：同一断言大多数运行通过，个别运行抛 EPERM。

## 证据（抽象）

- 本地真实实验：短生命周期受管子进程另派生同组长眠孙进程；组信号后断言组探测，个别轮次 EPERM（孙进程僵尸未回收，pgid 仍占位），按「EPERM=仍存在」继续轮询后稳定到 ESRCH，连续多轮无抖动。
- 修正前该分支会误判「回收确认」并放行替班，破坏「撤权→确认回收→冻结」序列的隔离保证。

## 适用范围

- POSIX 系（含 macOS/Linux）上以进程组为回收单元的 supervisor/CI runner；
- 「确认隔离后才能启动替班/复用路径」的任何安全序列。

## 失效条件

- 平台提供组级 wait/统计原语（如能直接枚举组内非僵尸成员）时不再需要以 EPERM 推断；
- 孙进程会自行换组（setpgid/setsid）的场景，本探测只覆盖原组。

## 复核日期

- 2027-03-04（三个月后随下一次受管进程改动复核）。

> 来源：internal project (sanitized)。本文件仅是提案，未写入任何台账；是否入 `docs/kit` 通用库由启动包维护者经 `lesson promote` 裁决。
