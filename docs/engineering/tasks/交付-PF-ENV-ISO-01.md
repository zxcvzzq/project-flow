---
title: 交付记录 · PF-ENV-ISO-01 配置一致性退修
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: replacement-builder-b3
last_verified: 2026-12-18
verified_against: 6bf50bc88c27c1984fe5e25b27131f669f6269d9
---

# 交付记录 · PF-ENV-ISO-01 配置一致性退修

## 一句话结果

替换施工修复跨次目录登记的父子冲突判断和日历时钟严格校验；本地替身及 CLI 回归通过，待独立复验。

## 变更文件

- `src/core/environment.ts`
- `tests/environment-isolation.test.ts`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/manifest.json`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/positive.md`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/negative.md`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/regression.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/raw/calendar-red.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/raw/lease-red.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/raw/calendar-green.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/raw/green.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/raw/green-sealed.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/repair-01/raw/typecheck-sealed.log`

## 逐条判据结论

| 判据 | 本轮结论 |
| --- | --- |
| C1 | 本地临时根及端口替身下独立目录、数据和释放行为通过。原生端口未重验。 |
| C2 | 同目录、父子两方向及普通时钟错误在临时夹具中被拒绝；保留联合作业的对照。独立复验另计。 |
| C3 | 本轮差异仅限原合同授权文件及新证据。按精确基线的回执、测试和类型检查留有原件。 |

## 验证证据

先红：在基线运行新增正常配置用例，目录矩阵和日历用例分别退出 1。后绿：同一套环境隔离测试在纯内存 TCP 替身下运行，19/19，退出 0；实际 CLI D9 拒绝非法日期；类型检查退出 0。先红、后绿和首次不完整替身输出均在证据清单中。旧回执保持可由基线提交定位，旧原生、替身和全量验证原件从未改动。

## 未验证

未跑真实端口、独立跨进程争用和全项目全量回归；旧独审核对中原生 loopback 受 EPERM，旧替身 4/6，旧全量 1,189 过、37 败，原因未独立核实。本轮新替身结果不能代替上述实测与独审。不接真实 DB、密钥或外部服务。

## 自决记录

用短时目录登记锁串联判定和写入，对活动目录元数据不明及登记冲突保守拒绝。现有锁所有者的操作不被接管，异常残留须由环境负责人另行处理。严格日期比较保留合法 UTC 声明和毫秒截断。未修改 doctor、重写原始证据，或操作正式 gate、push、签署。

## 需要人工复核

以新的确切提交、对应回执及清单固定独审，原生与替身证据分别记账。

## 需要决定

无

## 经验系统交付检查

- 采纳 LESSON-GEN-005：保持临时资源和证据分别归属，不接入真实业务服务。
- 新增：无新增。

## 本次发现

无新增
