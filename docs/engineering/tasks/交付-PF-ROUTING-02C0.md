---
title: 交付 · PF-ROUTING-02C0 模型评分公式与归因手算夹具
doc_type: record
status: READY_FOR_REVIEW
owner: external-executor
last_verified: 2026-12-04
verified_against: 6dadb17e8c023e5630ebae6185ec621891c02079
---

# PF-ROUTING-02C0 交付回执

## 一句话结果

评分与归因夹具 v1 已冻结，29 个查询和 39 行候选已从合成事件复算并对照预期，交 lead 复核。

## 变更文件

- `docs/engineering/plans/PF-ROUTING-02C0/policy.md`
- `docs/engineering/plans/PF-ROUTING-02C0/cases.json`
- `docs/engineering/plans/PF-ROUTING-02C0/expected.json`
- `docs/engineering/evidence/PF-ROUTING-02C0/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02C0/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02C0/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02C0/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02C0/M5.md`
- `docs/engineering/evidence/PF-ROUTING-02C0/replay.py`
- `docs/engineering/evidence/PF-ROUTING-02C0/replay.txt`

## 逐条判据

| 判据 | 输入与版本 | 期望 | 实际 | 证据 |
|---|---|---|---|---|
| M1 | v1，cases M1 | 交付和质量锚点、去重、上下截断 | +7、+2、缺回执 −5、缺用量 +5，单任务 ±8 与历史 ±40 均复现 | [M1](../evidence/PF-ROUTING-02C0/M1.md) |
| M2 | v1，cases M2 | 差 4 对应 2:1，混合项与固定顺序 | 43/120 + 77/120 = 1，高分者 64.17%，固定仍为 a 首发 | [M2](../evidence/PF-ROUTING-02C0/M2.md) |
| M3 | v1，cases M3 | 两端包含、毫秒反例、五任务、身份隔离 | 两端入样，w-lower-z 因同毫秒排序为第 6，四项隔离分别取到独立样本 | [M3](../evidence/PF-ROUTING-02C0/M3.md) |
| M4 | v1，cases M4 | 中立、外因冲销、审计归因、撤销与更正 | 审计主候选 2→3→8、64.17%→67.34%→79.73%，builder 已归因分数维持 −1，窗外更正无效 | [M4](../evidence/PF-ROUTING-02C0/M4.md) |
| M5 | 固定 setup 全 SHA 与 D1/D2 工作树快照 | JSON 解析、SHA、可复做、白名单和固定 base 检查 | 98 JSON 通过、2 个既有负夹具按预期拒绝，11 个产物均在白名单，check-return 0 errors / 0 warnings | [M5](../evidence/PF-ROUTING-02C0/M5.md) |

## 验证证据

- 先红：初次无 Git 归档环境的 `npm run check` 与 `npm test` 均 exit 1，690 通过、1 失败，MCP 状态字段断言缺 Git 上下文。
- 后绿：固定 setup 的临时 Git 副本中，`npm run build`、`npm run check` 和 `npm test` 均 exit 0，后两项各 691/691。`npm run docs:check` 在交付工作树 exit 0。
- 夹具证据 `python3 docs/engineering/evidence/PF-ROUTING-02C0/replay.py` 两次 exit 0，实际结果按字节对上冻结的 [原始输出](../evidence/PF-ROUTING-02C0/replay.txt)。各项命令、SHA、固定基线回执校验和警告见 [M5](../evidence/PF-ROUTING-02C0/M5.md)。
- 固定 setup 的 `check-return` exit 0，0 errors / 0 warnings。非法 JSON 和非法 base 两个负例各 exit 2，stderr 为空。
- 本回执是第 11 个工作树产物，按 CR-12 的约定由 `--receipt` 指定并从实际改动比较中排除。

## 未验证

- 初次归档副本的 `npm test` 和 `npm run check` 均 exit 1，`MCP tools/call read-only: audit status and log are queryable` 的 `typeof drift` 断言实际 object，预期 boolean。带 Git 元数据的相同 setup 复跑两项 exit 0。
- 真实事件映射、生产与供应商、实际抽样、跨平台运行与正式 gate 未验证。本包的独立审计、D1/D2 提交和封包后校验待 lead 处理。由于派单明确禁止 builder stage/commit，尚未验证 `requireCommit=true` 的交付提交契约。

## 自决记录

- 取派单实际 setup 全 SHA 为固定 base / 任务书 HEAD 是生成前基线 / check-return 排除 setup 文件。
- 显式冻结闭区间和同毫秒 taskId 升序 / 原计划只给时长和最近任务数量 / 同一毫秒下第 5、第 6 项可手工重算。
- 明确零分运行事实与未知 legacy 的入样口径 / 避免从进程 0 推断成功或已证实缺回执 / 仅冻结当前夹具规则。
- 用临时 Git 副本执行测试构建 / 白名单不含构建产物且 Git 归档缺少状态事实 / 在相同源码版本修复测试环境。
- 按当前派单在工作树交接 / 以明确禁止 stage/commit 的指令为准 / D1、D2 采用两阶段路径快照，待 lead 封包。

## 需要人工复核

在封包后以独立只读位从 D1 输入重算，再按固定 setup 对最终交付 SHA 核对 D1/D2 路径、回执和 warnings。

## 需要决定

无

## 建议

按派单将冻结包交独立只读审计。复算后由 lead 封存终态校验。

## 经验系统交付检查

采纳 LESSON-GEN-003。先以原始事件及独立十进制算式重算 +7、+2、77/120 和毫秒窗边、撤销与截断，再读取预期结果。原始结果保存在本包证据。拒绝项无。无新增。

## 本次发现

无新增
