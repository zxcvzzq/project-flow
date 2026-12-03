---
title: 交付-PF-OBS-01A3-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor-session(pf-obs-01a3-fix-aud)
last_verified: 2026-12-04
verified_against: 482a4e3ea7f06b2e76305cdad78a21bb5150900a
---

# 交付-PF-OBS-01A3-FIX-AUD · A3-FIX 非 ASCII 脏文件解析独立复验

## Review conclusion

ACCEPTED — F1 窄修经审计自建夹具独立红→绿证实（旧解析 current 误判 exit 1 → 修复版 unknown+uncommitted exit 0），rename/字面箭头语义正确，706/706 全量门实跑绿，D1/D2 边界干净，check-return 重放 0 errors；仅 2 项新 P3（证据引用错位、派单环境跨分支必读），不影响本批结论。裁决权在 lead。

## 一句话结论

回执核心数字与红→绿全部独立精确复现，F2/F3/F5/F6/F7 确认维持上一轮残余未动，建议 ACCEPTED。

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| A1 | 达成：quotepath 未设置（默认 true）的 /tmp 自建夹具；脏 `交付-AUD9.md` 与全 CJK 未跟踪 `计划-未跟踪审计.md` 修复版均 unknown+uncommitted；干净提交态保持 current；ASCII 对照新旧均正确 | evidence/PF-OBS-01A3-FIX-AUD/A1.md、raw/A1-green-new.txt（exit 0，8/8）、raw/A1-red-old.txt（exit 1，4/8） |
| A2 | 达成：-z 原始 NUL 输出（JSON 转义+od -c）证明 `R 目标\0源\0` 顺序；RENNEW unknown、RENOLD 不投影；`箭头 -> 幻影.md`/`ARROW -> PHANTOM.md` 完整路径 unknown，无幻影条目；旧版同夹具 4 项 FAIL | A2.md、raw/A2-green-new.txt（exit 0，7/7）、raw/A2-red-old.txt（exit 1） |
| A3 | 达成：637d7f1 提取码+交付版测试 focused exit 1（27/25/fail 2/skip 0，断言与 builder 逐字一致）；交付版 exit 0（27/27）；实跑 typecheck 0、check 0（706/706/0，skip 0）、docs:check 0 | A3.md、raw/A3-red-focused.txt、raw/A3-green-focused.txt、raw/A3-npm-check.txt、raw/A3-typecheck.txt、raw/A3-docs-check.txt |
| A4 | 达成：D1 仅 2 个 allowed 产品/测试文件；D2 仅 16 个 evidence/回执/GEN；agent-runs/quota 本批零提交（diff 计数 0）；D2 克隆内 check-return base f59aa1b exit 0/errors 0/warnings 0；无远端分支含 D1/D2、gate-latest.json 不存在 | A4.md、raw/A4-boundary.txt、raw/A4-check-return.txt |
| A5 | 达成：706 绿、红/绿命令、quotepath 演示、变更清单（17 条=D1∪D2 减回执自身，无多报）逐项核对一致；F2(P2)/F3(P2)/F5(P3)/F6(P3)/F7(P3) 代码定位确认未动（core diff 为空）；发现 2 项 P3，建议 ACCEPTED | A5.md、raw/A5-single-file.txt |

## 独立反例

1. 旧解析（637d7f1）同夹具：非 ASCII 脏回执、全 CJK 未跟踪计划、staged rename 目标、CJK/ASCII 字面箭头文档**全部误判 current**（A1/A2 red，exit 1）；ASCII 对照旧版即正确——缺陷精确局限于非 ASCII/箭头路径，证实上一轮 P1 定性且修复未过度标记（干净态新旧均 current）。
2. 字面 ' -> ' 的 ASCII 未跟踪文档旧版也漏判（行式按箭头劈开取后缀丢目录前缀）：修复价值不止 quotepath，独立于 builder 用例命名复现。

## 验证证据

**先红后绿（审计自建 replay.mjs，同一脚本同一夹具形状）**
- 红：`node raw/replay.mjs /tmp/aud-a3fix-old-637/src/cli.ts a1` → **exit 1**，`CHECK A1 non-ASCII tracked-dirty receipt -> unknown: FAIL (current|)`（4/8 FAIL）；a2 → exit 1（4/7 FAIL）。focused：旧码+新测试 `node --test tests/project-status.test.ts --test-name-pattern="FIX F1|FIX F2"` → **exit 1**，fail 2，`actual:'current' expected:'unknown'`。
- 绿：同脚本对 worktree CLI a1/a2 → **exit 0**（8/8、7/7），`unknown|uncommitted change affects the judgment…`；focused 同命令 → **exit 0**，27/27。
- 全量：`npm run check` exit 0（tests 706/pass 706/fail 0/skipped 0）；`npm run typecheck` exit 0；`npm run docs:check` exit 0；单文件 27/27 exit 0。
- check-return（D2 克隆）：exit 0，`{"ok":true,"summary":{"errors":0,"warnings":0}}`。
- 本回执自检：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01A3-FIX-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-OBS-01A3-FIX-AUD.md --base=482a4e3` → exit 0，errors 0（唯一 warning 为 CR-12 不把回执自身计入实际变更的结构性提示，同上一轮 A3-AUD 口径）。
原始输出均在 `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/`；环境 macOS、git 2.34.0、Node v24.14.1。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01A3-FIX-AUD.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/A1.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/A2.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/A3.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/A4.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/A5.md`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A1-green-new.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A1-red-old.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A2-green-new.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A2-red-old.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A3-docs-check.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A3-green-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A3-npm-check.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A3-red-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A3-typecheck.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A4-boundary.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A4-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A5-self-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/A5-single-file.txt`
- `docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/raw/replay.mjs`

## 需要决定

无

## 未验证

- Windows/Linux 与不同 git 版本的 -z/quotepath/rename 字段顺序（本机 git 2.34.0 实证目标在前）；builder 已自报，审计未扩环境，由后续批次/主会话补。
- 病态非 UTF-8 字节文件名（utf8 替换符丢配）未构造夹具；builder 自报的防护缺口维持挂起。
- 其余 5 个行式 porcelain 入口（push/doctor/gate/review/handoff）同类风险未测未改（超本批范围），需主会话开后续批次。
- F6 >5000 记录 cap 的实际触发仅代码审读（与上一轮同口径）。
- "无 push/未跑 gate" 为本地 absence 证据（远端分支不含 D1/D2、gate 报告缺失），负命题不能穷尽证明。
- required_reading 两份文件不在本 worktree HEAD，经 git show db53386/17f4e7f 跨分支读取；其在本分支的正式落盘由主会话决定。

## 发现分级

- **AUD-F1 · P3 · evidence-accuracy**：builder F4.md 将 `raw/check-full.txt`（实为 npm test 全量 706 输出）标为单文件 27/27 的原始输出；27/27 结论本身为真（审计独立实跑证实）。建议下次修订更正引用，不阻断。
- **AUD-F2 · P3 · audit-environment**：派单 required_reading 的审查记录与上一轮 AUD 回执不在本 worktree HEAD（在 main/obs-a3-aud 分支）；审计经 git 对象读取完成核对。非 FIX 交付缺陷，提请 lead 知悉。
- 残余维持（非新发现）：F2 latest 字典序（P2）、F3 Fact state=known 契约张力（P2）、F5 探针 cap 无聚合 diagnostic（P3）、F6 status cap 静默跳过（P3）、F7 evidence 平铺（P3），均按上一轮裁决挂起。

## 经验系统交付检查

- 采纳 L-001（跨入口一致性）：独立重放与 builder 回归驱动同一 CLI `--json` 入口、断言互证；文本入口未重测（上一轮 A3-AUD 已覆盖文本/JSON 同源）。
- 采纳 L-002（unknown 收敛共享纯函数）：实证 core 投影零改动（637d7f1→8153702 core diff 为空），uncommitted reason 字符串出自 `decideDocumentFreshness`，命令层只观测。
- 新增：无新增（quotepath/-z 教训已由 builder GEN-PF-OBS-01A3-FIX 提案覆盖，审计独立证实，不重复提案）。

## 自决记录

- 变更文件声明回执+逐条证据文件而非派单硬检查#9 字面的"仅回执"（glob 声明实测不被 CR-12 匹配，改逐条列出）：requireCommit=true 且 CR-12 对未声明的实际变更报 error，声明证据是 check-return 通过的必要条件；与上一轮 A3-AUD 实践一致。
- 用 git archive（旧码）与 git clone（D2 check-return）在 /tmp 重放，不 checkout/不改本仓库 git 状态：守住只读边界；结束全部清理。
- required_reading 缺失时经 git show 读取 db53386/17f4e7f 对象而非跳过核对：保证 F1–F7 残余判断有据；记 AUD-F2。

## 需要人工复核

- lead 裁决 ACCEPTED 与否；本回执只给建议。
- acceptance 前由主会话跑正式 gate 并以最终 HEAD 重生成审阅包（本批未跑 gate，边界规定）。
- 5 个行式 porcelain 入口的后续收敛批次、AUD-F1 引用更正、跨分支 required_reading 落盘方式。

## 本次发现

无新增

## 建议

- 接受 PF-OBS-01A3-FIX（F1 收口）；F2/F3 口径由 lead 定夺后另批，F5/F6/F7 随可观测性/A4 批处理。
- 后续批次把 -z 解析提炼为共享工具，统一 push/doctor/gate/review/handoff 入口（builder 建议同向）。
