---
title: 交付-PF-ROUTING-02B0-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor (auditor)
last_verified: 2026-12-04
verified_against: c8a68fefa62c52a41a351070e1466010776f8b7b
---

# PF-ROUTING-02B0-FIX-AUD 审计回执

## 一句话结论

ACCEPTED — 自建复算器（不采信 builder replay）独立重算 12 场景与 expected 逐字段一致，F1–F7 全部收敛且终态/计数与 setup 基线逐项相同，D1/D2 零越界、691/691 全绿、check-return 0 errors、无 push 无正式 gate；仅 2 项 P3 记录性问题留 lead 收尾。

## Review conclusion

ACCEPTED — A1–A9 每条均有独立命令+退出码+原始输出支撑；先红后绿对（3db429a 基线 exit 1 → 修复版 exit 0）由本审计自建脚本复现，未运行 builder 脚本作为结论依据。

## Criterion coverage（逐条判据）

| 判据 | 结论 | 证据 |
|---|---|---|
| A1 | met。S5 seq12 confirmed reap → seq13 EV-S5-19 冻结 → seq14 停车；冻结为 §4 强制副作用（contract.md:71）；11 键齐备、空值形态合规；原事件 ID 保留仅顺延 seq；删冻结反例 exit 1 | A1.md；raw/green-fixed.log、raw/neg-s5-no-freeze.log |
| A2 | met。failure 全量仅六类或 null；timeout_handoff_candidates_exhausted 已消失，takeover_unsafe 仅在 reason/kind；S5/S7 false/false/null；v1 的 other 仅存于 v1Projection | A2.md；raw/failure-scan.log、raw/baseline-vs-fixed.log |
| A3 | met。T0 锚定+2min 差异+实现仍从 attempt_started 起算三明示（contract.md:59）；手算软 00:30/硬 00:45/a2 00:47/上限 01:00/窗口 5min 全对 | A3.md；raw/red-baseline.log（基线缺注记×3） |
| A4 | met。S8 六字段显式存在且值可解释（null/[] 为 §4 明文允许）；缺 stagedDiffHash 反例 exit 1 | A4.md；raw/neg-s8-missing-field.log |
| A5 | met。S8 exit→revoke→freeze→handoff→start2；I9 对 S3/S8 独立断言成立；违序反例 exit 1；M3 描述已更正；S4 tieSwap 结论不变 | A5.md；raw/neg-s8-order-swap.log、raw/green-fixed.log P3/P4 |
| A6 | met。30(a1)+15(a2 剩余)+15(run 级延期)=60，上限 T0+60、a2 软 00:47、extensionsUsed=0；旧错标公式反例被拒；任务包 A6 措辞沿用旧式见 P3-1 | A6.md；raw/green-fixed.log P7、raw/red-baseline.log |
| A7 | met。S0 派单 1/启动 0；S10 acks=2 含 1 no-op、投递 2、通知 1、重跑 0；CAS 边界明文化（contract.md:29）；12 场景计数与基线逐项一致 | A7.md；raw/green-fixed.log、raw/baseline-vs-fixed.log |
| A8 | met。JSON 4/4 可解析；独立重算 12/12；D1=3/D2=15 全 ∈ allowed；check-return（克隆 c7e1504，base 3db429a）exit 0 errors=0 warnings=1；npm run check exit 0，691/691 fail 0；产品零改动、无 push、gate-latest.json 不存在 | A8.md；raw/check-return-fix.log、raw/npm-check.log、raw/boundary-check.log、raw/a8-misc.log |
| A9 | met。F1–F8 自述与独立取证一致；F8 六个 SHA-256 逐一相符；封存目录现存，D1 SHA=回执 verified_against，封存 D2 与同步 c7e1504 tree/回执字节级相同；已实测/未验证区分如实；2 项 P3 | A9.md；raw/hashes-and-seal.log、raw/seal-repo.log |

## 独立反例

自建复算器内置 9 项扰动 + 3 个独立命令反例，全部按预期：P1 重复注入不变、P2 独立乱序不变、P3 tieSwap 不变、P4 冻结先于撤权拒绝、P5 删 S5 冻结拒绝、P6 缺字段拒绝、P7 旧预算错标拒绝、P8 丢 ACK→同 ID 重投→补 ACK（通知仍 1、重跑 0）、P9 迟到隔离 I7 不变；独立命令 neg-s5-no-freeze / neg-s8-missing-field / neg-s8-order-swap 均 exit 1 点名场景；畸形 JSON exit 2 无堆栈（raw/malformed.log）。

## Findings（发现分级）

- P0/P1/P2：无。
- P3-1：审计任务包 A6 判据文本沿用旧错标式「30+15(a1)+15(a2 剩余)」措辞；修复版夹具归属正确。派单文本瑕疵，lead 后续更正，不影响本批结论。
- P3-2：FIX 回执未记录实际执行器模型/会话；flow runs --task=PF-ROUTING-02B0-FIX 返回 total=0（子代理派单不写台账，属预期）。按 AGENTS.md 需 lead 在批次验收记录补齐执行归属。

## 验证证据

先红后绿对（同一自建检查，raw/ 存原始输出）：

- 红：`git archive 3db429a … | tar -x -C /tmp/…` 后 `node audit-replay.mjs <基线三件套>` → **exit 1**，17 条：contract 缺 F3/F7/F1/F5/F2 注记×11、S3 缺 committedChanges、S3 预算错标、S5 缺冻结、S8 缺 7 键、expected S5/S7 越界 failure×2（raw/red-baseline.log）。
- 绿：同命令对修复版三件套 → **exit 0**，12 行投影逐字段等于 expected + 9 项扰动 ok（raw/green-fixed.log）。
- `npm run check` → **exit 0**，tests 691 / pass 691 / fail 0 / skipped 0（raw/npm-check.log，NPM_CHECK_EXIT=0）。
- 克隆 checkout c7e1504 内 `node src/cli.ts check-return --task …FIX.task.json --receipt …FIX.md --base 3db429a175cc… --json` → **exit 0**，ok=true errors=0 warnings=1（CR-12 自指，已知设计）（raw/check-return-fix.log）。
- 基线比对脚本 → exit 0：12 场景 finalRunState+counts 与 setup 全同，唯一变化 S5/S7 failure→null（raw/baseline-vs-fixed.log）。
- 白名单/声明比对 → exit 0：D1/D2 越界 0，回执声明 18=实际 18（raw/boundary-check.log）。
- 哈希重算 → exit 0：F8 表 6 个 SHA-256 逐一相符；封存 D2 tree=495424b5…=同步 c7e1504 tree（raw/hashes-and-seal.log、raw/seal-repo.log）。
- 本回执 check-return：`node src/cli.ts check-return --task …FIX-AUD.task.json --receipt …FIX-AUD.md --base c8a68fefa62c… --json` → **exit 0**，ok=true errors=0 warnings=1（唯一 CR-12 自指告警，已知非阻断；stderr 另有 doc_impact 未声明提示，不改退出码）（raw/self-check-return.log）。

## 变更文件

- `docs/engineering/tasks/交付-PF-ROUTING-02B0-FIX-AUD.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A1.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A2.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A3.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A4.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A5.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A6.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A7.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A8.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/A9.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/audit-replay.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/red-baseline.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/green-fixed.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/malformed.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/neg-s5-no-freeze.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/neg-s8-missing-field.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/neg-s8-order-swap.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/npm-check.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/check-return-fix.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/hashes-and-seal.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/seal-repo.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/baseline-vs-fixed.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/failure-scan.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/boundary-check.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/a8-misc.log`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX-AUD/raw/self-check-return.log`
- `docs/engineering/experience/GEN-PF-ROUTING-02B0-FIX-AUD.md`

## 未验证

- 真实 supervisor、时钟/进程组回收、worktree 冻结、真实 DSH 通知/唤醒/ACK、权威台账 CAS、正式 gate：契约层审计无法覆盖，属后续 JOB/ACK 实现包与主会话验证（与 FIX 回执同口径）。
- builder「git add exit 128 / index.lock」原始现场不可复现（沙箱状态已变）；以现存封存仓库+同步提交 tree 相等佐证，非独立实测。
- builder 修复前 replay exit 1 的原始日志未逐字节复核（本审计以自建脚本在 3db429a 上独立复现同类红替代）；/tmp 封存目录为易失存储，其长期存续不由本回执保证。
- 人工 resume、取消、敏感文件受限引用、双 remote 键归一：夹具无场景，契约已定义规则，实现包补测。
- 执行器模型/会话归属（P3-2）：台账无行、回执未记，待 lead 补批次记录。

## 经验系统交付检查

- 采用：L-001（先独立复算再对照期望）——自建折叠式复算器先推导 12 投影再读 expected，未运行 builder replay 作为结论依据；LESSON-GEN-003 同口径沿用。
- 未采用：无。
- 新增：1 条（见「本次发现」与 GEN-PF-ROUTING-02B0-FIX-AUD.md，已脱敏，仅提案不改 docs/kit）。

## 自决记录

- 自建复算器初版对 S4 两处误报（同刻竞态按事件 seq 判先后、省略 failure 判越界）/ 按 contract §2 竞态条款与 §5 省略规则修正校验器自身 / 红绿对以修正版固化，误报未写入被审对象缺陷。
- check-return 首跑在原工作树 cwd 误跑致 12 errors / --base diff 以 cwd 为根 / 改在 /tmp 克隆 c7e1504 内复现 0 errors，误跑归因审计操作。
- 白名单脚本首跑因 git quotepath 转义中文路径误报 FAIL / 加 core.quotepath=false 重跑 PASS / 原始误报已被覆盖，结论以修正版为准。
- 变更文件声明全部 27 个实际写入路径（含证据与 GEN）/ 派单硬检查 9「仅回执」与 CR-12「实际⊆声明」冲突 / 沿 PF-OBS-01A1/A2-AUD 先例声明全部允许路径内文件，回执自指 warning 为已知非阻断。
- 临时产物全部放 /tmp/pf-02b0-fix-aud.8EZk8G（基线导出/克隆/反例夹具），审计结束清理；不删除 builder 的 /tmp 封存目录（他人证据，留 lead 决定）。

## 需要人工复核

- P3-1：后续派单更正 A6 判据措辞（本包任务包只读，未改）。
- P3-2：lead 在批次验收记录补齐 FIX 实际执行器模型/会话，并判定执行/审计槽位独立性。
- contract §6 两端 owner 与 ledgerRoot 实名仍待 lead 冻结（沿 FIX 回执上升项）。
- /tmp/pf-routing-02b0-check.64iJl7 封存目录的清理时机由 lead 决定（本审计只读取证）。

## 需要决定

无新增

## 本次发现

- 触发信号: 独立审计中自建校验器对某合成场景报违规，而实现方校验器对同一场景通过；违规点涉及同刻竞态、字段缺省或决策规则与事件先后的区分
- 一句话结论: 先把校验器语义逐条对照规范复核（竞态的先验交是决策优先级而非事件序号约束、规范允许省略的字段取缺省值），修正校验器自身缺陷后再固化红绿对，避免把工具误报写成被审对象缺陷
- 证据: 本审计自建复算器初版对 S4 两处误报，按 contract §2/§5 修正后 12 场景通过，基线红/修复绿以修正版固化（raw/red-baseline.log、raw/green-fixed.log）
- 适用范围: 以自建重放器/校验器对照合成夹具或事件流的独立审计与契约一致性验证
- 失效条件: 规范明文以事件数组顺序为判定依据或字段不可省略时，缺省与竞态解释不适用，校验器报错应直接按违规处理
- 复核日期: 2027-03-04

## 建议

- lead 可按 ACCEPTED 封批：批次验收记录引用本回执 + A1–A9 证据，补记执行归属（P3-2）；JOB/ACK 实现包可消费修复版三件套（回滚点 2360ab3 沿红线）。
- 正式 gate 与 push 由主会话按流程另行执行（本审计未跑 gate、未 push）。

## 开工自检

- 范围与权限：只读审计；写入仅限 AUD 证据目录/回执/GEN；契约/夹具/任务包/台账零写入。
- 事务与副作用：无仓库状态变更类操作；复算只读合成事件；克隆/导出均在 /tmp。
- 幂等与并发：固定合成时间戳；重复/乱序/重投/迟到扰动逐一验证；单会话无并发写。
- 拒绝路径：缺冻结/缺字段/违序/越界分类/错标预算/畸形 JSON 六类反例全部按预期拒绝。
- 红线：R1–R6 未命中；未 push、未 gate、未碰 dev 栈、未改被审对象。
