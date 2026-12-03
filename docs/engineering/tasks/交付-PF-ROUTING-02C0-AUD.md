---
title: 交付 · PF-ROUTING-02C0-AUD 评分公式与归因夹具独立审计
doc_type: record
status: AUDITED
owner: external-executor (auditor)
last_verified: 2026-12-04
verified_against: b796ac4c7c0334f89ea4c06daee66d4605180cc9
---

# PF-ROUTING-02C0-AUD 独立审计回执

## 一句话结果

从 cases.json 先独立手算+通用脚本复算 29 查询/39 行候选并落盘，再对照 expected.json：398 项逐字段检查 0 失配，A1–A6 全部成立，结论 ACCEPTED。

## Review conclusion

ACCEPTED —— 每条判据均有可复现证据（独立复算先于 expected 阅读、两次重算逐字节一致、交付树 check-return 0 errors/0 warnings、D1/D2 边界 11 产物全在白名单）；未验证项不影响本批结论。

## 审计范围

- 对象：交付树 b796ac4（D1=d99d794 冻结 policy/cases/expected；D2=b796ac4 证据与回执），setup 基线 6dadb17。
- 输入：cases.json（sha 2db594da…）、policy.md v1（sha 1ff99b37…）；对照 expected.json（sha e80a2b18…）。
- 只读审计：未改产品/夹具/policy/expected/builder 证据；本回执与证据仅写入本包 allowed_paths。隔离克隆在 /tmp/pf-02c0-aud-MsYavC/repo（git clone --no-hardlinks，不改主仓）。
- 独立性：本审计未参与 02C0 实现，无利益冲突。

## 变更文件

- `docs/engineering/tasks/交付-PF-ROUTING-02C0-AUD.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/AUD-A1.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/AUD-A2.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/AUD-A3.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/AUD-A4.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/AUD-A5.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/AUD-A6.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/hand-calc.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/recompute.py`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/recompute-run1.json`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/recompute-run2.json`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/compare.py`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/compare.txt`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/shas.txt`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/commands.md`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/replay-rerun1.txt`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/replay-rerun2.txt`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/check-return-02c0-at-b796ac4.json`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/check-return-aud-self.json`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/check-return-02c0-at-current-head.json`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/check-return-02c0-at-current-head.stderr`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/d1d2-paths.txt`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/neg-invalid-task.json`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/neg-invalid-base.json`
- `docs/engineering/evidence/PF-ROUTING-02C0-AUD/npmtest-b796ac4.txt`

## 逐条判据

| 判据 | 输入与版本 | 期望 | 实际 | 证据 |
|---|---|---|---|---|
| A1 | cases.json M1 @b796ac4，policy v1 | +7/+2/−5/缺用量总+5/legacy 0/±8/±40/去重截断顺序+反例 | 全部独立复现：[1,6,0,7,7]、[−2,4,0,2,2]、−5 两例、+5 两例、legacy 0、d-lower D=−6、caps T=±8、H=±40；折叠先于截断；bonus/出窗/自评反例成立 | [AUD-A1](../evidence/PF-ROUTING-02C0-AUD/AUD-A1.md)、hand-calc.md、compare.txt |
| A2 | cases.json M2/M4 | 差4→2:1、0.85/0.15、43/120+77/120=1、64.17%、未舍入、固定保序 | w=[0.5,1]；fractions 独立验证 43/120+77/120=1；77/120→64.17%；概率逐位相等（tol=0），max\|ΣP−1\|=1.11e−16；fixed P=[1,0] primary=a fallback=[b] | [AUD-A2](../evidence/PF-ROUTING-02C0-AUD/AUD-A2.md) |
| A3 | cases.json M3 | UTC 闭区间两端包含、毫秒反例、最近5不同任务、排除本单、第6项理由、别名合并与四重隔离 | w-upper/w-lower-a/z 入窗，±1ms 反例排除；合格序 6 项取前 5，w-lower-z 因同毫秒 ASCII 排序第 6 淘汰；current 排除；a/a-shadow 合并，effort/role/profile/project 各隔离 | [AUD-A3](../evidence/PF-ROUTING-02C0-AUD/AUD-A3.md) |
| A4 | cases.json M4 | 中立/冲销/误报/漏检/后加需求/同根/pending/撤销更正/前后分数概率/原日期选窗/自评无效 | neutral 0；外因冲销 −2→0；R −3→−2→4，T_c 2→3→8，P_c 64.17%→67.34%→79.73%；old-task 恒窗外；self-* 与越权更正无效（invalidCorrections 记录） | [AUD-A4](../evidence/PF-ROUTING-02C0-AUD/AUD-A4.md) |
| A5 | cases.json→独立输出→expected | 先算后读、29/39、两跑逐字节一致、JSON 全解析、replay 一致、SHA | 落盘顺序合规；29 查询/39 行；run1==run2（sha dc2b646f…）；103 JSON 101 解析+2 预期负夹具；replay.py 两跑 exit 0 与 replay.txt 逐字节一致；M5 表 9 SHA 全相符 | [AUD-A5](../evidence/PF-ROUTING-02C0-AUD/AUD-A5.md)、shas.txt |
| A6 | git 6dadb17→d99d794→b796ac4 | D1 仅3件、D2 仅8件、11 产物全 allowed、无代码/push/正式gate、check-return base 6dadb17 exit 0 errors 0 | diff 恰 11 路径全白名单，代码/配置改动 0；无 upstream、gate-latest.json 不存在；隔离克隆 b796ac4 check-return exit 0 errors=0 warnings=0 stderr 空；负例两枚 exit 2 无栈迹；691/691 测试通过 | [AUD-A6](../evidence/PF-ROUTING-02C0-AUD/AUD-A6.md)、d1d2-paths.txt、check-return-02c0-at-b796ac4.json |

## 独立复算

- 手算：hand-calc.md 逐查询推导（含 caps 每任务 raw 9→T 8、M3 合格序与第 6 项、M4 六个时点），先于 expected 阅读落盘；两处心算概率近似（M3/main、auditor-corrected，差 ≤5e-6）以补记更正，精确值以脚本为准。
- 脚本：recompute.py 通用实现 policy v1 全规则（可见性→去重→supersedes→尝试终值→同根折叠→D/Q/R→截断→选窗→概率），仅以 cases.json 为输入；run1/run2 逐字节一致。
- 对照：compare.py 398 项检查 0 失配，权重与概率按 tol=0 逐位相等；exactProbabilities 用 fractions 独立验证。
- 命令、退出码与 SHA 全记录：commands.md、shas.txt（两段，以首次读取 expected 为界）。

## 反例与负向

- 夹具反例（独立复算确认拒绝）：bonus-no-measurement / bonus-no-registration（bonus=0）；w-upper-after / w-lower-before（出窗）；w-lower-z（第 6 淘汰）；current（排除本单）；self-claim / self-finding / self-replace（自评与越权更正无效）；disputed（pending 0）；later（后加需求 0）；old-task（窗外更正不刷新）；rx-repeat / block-1-redelivery / w-mid 重投（去重）。
- CLI 负例（隔离克隆复现）：无效 task JSON → exit 2 error.code=input（line 1 column 3），stderr 空；无效 base → exit 2 error.code=input，stderr 空；均无栈迹。
- 当前 HEAD 直接 check-return exit 1（13×CR-12）如实保留于 check-return-02c0-at-current-head.json，未掩盖；成因与处置见 Findings F-AUD-01。

## 验证证据

先红：在当前 HEAD 574f866 对 02C0 交付跑固定 base 校验，交付后的 AUD setup 与本审计证据混入 diff，exit 1、13 个 CR-12 error（原始输出 check-return-02c0-at-current-head.json，stderr 0 字节）：

```json
{"schemaVersion":1,"ok":false,"summary":{"errors":13,"warnings":0}}
```

后绿：按红线 4 以交付树 b796ac4 为对象，在 /tmp 隔离克隆（工作树干净）复跑同一命令，exit 0、0 errors、0 warnings（check-return-02c0-at-b796ac4.json，stderr 0 字节）：

```json
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}
```

其余命令与退出码逐项见 commands.md：独立复算两跑 exit 0 且 cmp 逐字节一致；compare.py exit 0（checks=398 errors=0）；replay.py 两跑 exit 0 与冻结 replay.txt 逐字节一致；JSON 扫描 exit 0（103 个，101 解析，2 个预期负夹具拒绝）；隔离克隆 node --test exit 0（691/691）；无效 task JSON 与无效 base 两负例各 exit 2、error.code=input、stderr 空、无栈迹。

本回执自检：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTING-02C0-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTING-02C0-AUD.md --base=HEAD --json`。首跑 exit 1（CR-06 缺先红后绿记录），补本节后复跑 exit 0 / errors 0。剩余 1 条 CR-12 warning 为结构性：DOC-01 要求 doc_impact.update 中的本回执路径必须出现在变更文件，而 --receipt 又把回执自身从实际改动比较中排除，故自声明必得一条 warning-only 提示；不阻塞，如实记录。

## Findings

无 P0/P1。两条 P2 观察项（均非交付缺陷，不阻塞）：

- F-AUD-01（P2，观察）：在当前 HEAD 574f866 对 02C0 跑 check-return --base=6dadb17 得 exit 1 / 13 CR-12，因交付后的 AUD setup 两文件与本审计证据进入 diff。与 02A 审查 F-AUD-01 已知模式同类。处置：权威校验在隔离克隆交付树 b796ac4 复现 exit 0 / 0 errors / 0 warnings；lead 封包后如需最终 HEAD 复检，应把后续 setup 纳入基线或在隔离树执行。
- F-AUD-02（P2，观察）：builder replay.py 是夹具专用断言脚本，M4 负向项按 revoke/correct 可见性硬编码推导而非通用 supersedes 解析。作为冻结夹具复核可接受；本审计的通用评分脚本独立覆盖同一规则并逐位一致，弥补其通用性缺口。无需动作。

## 未验证

- typecheck 与完整 `npm run check` 未由审计复跑：主工作树无 node_modules，装依赖需网络（本包禁止）。已在隔离克隆直跑 `node --test tests/*.test.ts` 691/691 exit 0；typecheck 绿依赖 M5 声明（临时 Git 副本），由 lead 在封包门禁统一复跑。
- 真实事件映射、生产/供应商、实际抽样种子与实抽、跨平台运行、正式 gate：本包 non-goals，未验证；由后续实现批次覆盖。
- “无 push”以分支无 upstream、回执自述与本审计未 push 为证，无法绝对证明历史负命题。
- 02C0 的 requireCommit 交付契约由 lead 封包（D1/D2 提交）完成，builder 按派单未提交；该偏差已在 builder 回执如实申报，本审计确认提交链存在且路径合规。

## 需要决定

无

## 需要人工复核

- lead 封包/合并后在最终 HEAD（或隔离树）复跑 check-return 与正式 gate，并把后续 setup 提交纳入基线（F-AUD-01）。
- typecheck/完整 check 的绿以 M5 声明+本审计 691/691 测试复跑为补偿证据，最终门禁由 lead 统一执行。
- 本审计未参与 02C0 实现，无利益冲突需申报。

## 裁决建议

建议 lead 接受 PF-ROUTING-02C0 冻结夹具（policy v1 + cases/expected + M1–M5 + replay）：公式、权重、窗口、身份隔离、归因与更正全部经独立复算证实，可作后续影子评分验收基准。下一步进入 02C 实现批次（评分器/抽样器），实现须以本冻结夹具为回归基准；F-AUD-01 的最终 HEAD 复检随封包执行。

## 经验系统交付检查

采纳 LESSON-GEN-003（独立复核实际结果）：先以 cases.json 手算+通用脚本复算并落盘（hand-calc.md、recompute-run1/2.json、shas.txt 第一段），之后才首次读取 expected.json 对照；未以 expected、builder 回执或证据作为推导输入。拒绝项无。无新增。

## 自决记录

- 任务包红线 requireCommit=true 与通用 playbook/任务书 Delivery 的 no-commit 句冲突 → 按红线明示“以本包红线和 delivery 为准”，本回执与证据 stage/commit，不 push、不跑正式 gate。
- 当前 HEAD check-return exit 1 → 判为 F-AUD-01 同类基线混入，不改 builder 回执，改在 /tmp 隔离克隆交付树 b796ac4 复现权威结果（红线 4 指定对象）。
- 完整 npm run check 需网络装依赖 → 改为隔离克隆直跑 node --test（零运行时依赖），typecheck 缺口如实记未验证。
- 手算两处概率心算近似与脚本差 ≤5e-6 → 在 hand-calc.md 追加精度补记而非静默修改，保留原始推导痕迹。

## 本次发现

无新增
