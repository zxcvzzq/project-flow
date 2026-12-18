---
title: 交付记录 · PF-EVID-01 同一路径两轮回执的对象与来源绑定
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-a3-builder
last_verified: 2026-12-18
verified_against: 0dc1aff34a15f824b923ae7d01874780a068481b
---

# 交付记录：PF-EVID-01

## 一句话结果

同一路径的两个已提交回执可使用 check-return 按各自载体复核；新冻结检查合同可要求独审来源记录精确绑定基线、候选、回执对象、检查和证据 blob，以及命令、退出码与原始输出摘要和行号。回放证据与独立性是不同事实。只核验受控既有文件，不执行归档命令。

## 变更文件

- `src/core/check-contract.ts`
- `src/core/check-provenance.ts`
- `src/commands/check-return.ts`
- `tests/check-provenance.test.ts`
- `docs/engineering/evidence/PF-EVID-01/manifest.json`
- `docs/engineering/evidence/PF-EVID-01/negative.md`
- `docs/engineering/evidence/PF-EVID-01/positive.md`
- `docs/engineering/evidence/PF-EVID-01/raw/a3-green.log`
- `docs/engineering/evidence/PF-EVID-01/raw/a3-red.log`
- `docs/engineering/evidence/PF-EVID-01/raw/a3-regression.log`
- `docs/engineering/evidence/PF-EVID-01/raw/a3-typecheck.log`

## 逐条判据结论

| 判据 | Builder 自检（独立复验待办） | 证据 |
|---|---|---|
| C1 | 同路径 D1/D2 使用实际测试 CLI 查到不同提交、回执 blob、证据 blob 与 stdout 摘要；两版均可分别回读 | `docs/engineering/evidence/PF-EVID-01/positive.md` |
| C2 | 旧意见与新版本错配、回执单独变版、错 blob、错输出摘要、错行、缺原件、缺命令、只报退出码均不可确认；Builder 自证的独立性仍为冲突，旧归档的精确回放状态未知 | `docs/engineering/evidence/PF-EVID-01/negative.md` |
| C3 | 三个获准核心/CLI 文件、一个获准测试、本回执及包内证据；比较基线固定为 A1 离线技术接收提交，manifest 逐件绑定字节与 SHA-256 | `docs/engineering/evidence/PF-EVID-01/manifest.json` |

## 验证证据

- 先红：冻结父对象的三项新增验收组，0/3、exit 1；后绿：相同测试在候选处 3/3、exit 0。见 a3-red.log 和 a3-green.log。
- 定向旧兼容及新验收合计 9/9、exit 0；npm run typecheck exit 0。见 a3-regression.log、a3-typecheck.log。
- 同一路径验证运行的是测试所陈列的实际 Git 读取命令；原始成功结果记录两个对象、命令、退出码、输出位置与摘要。所有夹具一次性，未运行历史归档记录中的命令，也未修改任何旧对象。

## 未验证

未完成独立审查或真实外部席的采集、签审、全量回归。命令、退出和输出来自本轮受控测试；历史不存在原件不能倒填。新产品只核验证据，不声明已接入某个真实 auditor 的外部采集。旧角色/来源冻结检查仍可读，但不推定精确回放已核。

## 自决记录

在冻结 check_contract 内显式开启 reviewReplay: required，不由可变的审计清单决定是否需要证明。将当前 checkout 的 Git 回执载体与 facts.head 代码候选分别标识。同一候选的回执内容变版也需新的绑定。从既有受控外部目录读执行记录和第二个原始输出文件，以行号、原始摘要和观察值精确匹配。保留原 CR-16/17 角色判断，事实为 verified 不授予签审或独立权限。

## 需要人工复核

独立复验应按 Git 比较精确父版本、实际交付对象、提交回执与 manifest。按两个候选和同路径替代回执复验，确认失败不被旧意见覆盖。

## 需要决定

无新增

## 经验系统交付检查

采用 LESSON-GEN-003：保留先红后绿和实际操作结果；未将本轮 Builder 的夹具输出当成 Sol 独审。

## 本次发现

无新增经验
