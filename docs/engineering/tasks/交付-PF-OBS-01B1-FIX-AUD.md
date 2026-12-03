---
title: 交付-PF-OBS-01B1-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (external-executor, qwen4-max)
last_verified: 2026-12-04
verified_against: 46d35cd30bf51d4ff05c902f674b594f07b2ae5f
---

# 交付-PF-OBS-01B1-FIX-AUD · scorecard.v1 三项 P2 修复 · 独立复验

## Review conclusion

ACCEPTED —— A1–A5 全部由审计自建探针与独立复跑取证满足：三项 P2 反例在父提交 0a4a6e7 源码上真实红（定向 17/20 exit 1、审计探针 4 组 exit 1）、在 D1 源码上绿（定向 20/20、探针 31/31、MCP parity 3/3），全量 841/841 且 0 失败、docs:check 0、金本三重逐字节锁定不变，D1/D2 边界与冻结件零改动独立证实，builder check-return 钉定 D2 复跑 0 errors；无 P0/P1/P2，仅 P3×1（builder 已披露的无价格行披露收窄，判据一致、不阻断），裁决权在 lead。

## 一句话结果

以 /tmp 克隆（父提交源码 blob 哈希核对）+ 审计自写探针（不同材料/金额/哈希，非 builder 断言复用）独立复验 F1/F2/F3：多根反序分页 4 页全通且游标/信封/独立哈希三者同源（b3b00f76595b8b06）、真实变更仍正确过期；+08:00 config 归一为规范 Z 且 coverage=卡分母=诊断一致、表示孪生等价；非规范 kind（Estimated/ESTIMATED/空白/越枚举/仅凭据）全部降级、实付仅 2.5、双诊断 refs 精确、金本逐字节不变（blob 四提交一致 + CLI 金本输出父/修 cmp 0 + recompute 双跑 cmp 0）；定向 20/20、全量 841/841、docs:check 0、builder check-return（base=2e3e573）0 errors/1 warning（回执自指）；D1 恰 3 文件、D2 恰 7 文件、冻结夹具/契约/台账/冻结投影模块/MCP 注册零改动、未 push、未跑正式 gate；发现 P3×1，建议 ACCEPTED。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01B1-FIX-AUD.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A1.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A2.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A3.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A4.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A5.md`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/scripts/probe-lib.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/scripts/probe-f1.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/scripts/probe-f2.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/scripts/probe-f3.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/scripts/probe-mcp.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/scripts/gold-capture.mjs`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/red-targeted.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/green-targeted.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/red-probe-f1.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/red-probe-f2.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/red-probe-f3.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/red-probe-mcp.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/green-probe-f1.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/green-probe-f2.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/green-probe-f3.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/green-probe-mcp.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/npm-check.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/docs-check.log`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/builder-checkreturn-d2.json`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/lesson-suggest.json`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/gold-parent.stdout`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/gold-fixed.stdout`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/recompute-1.json`
- `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/aud-checkreturn.json`
- `docs/engineering/experience/GEN-PF-OBS-01B1-FIX-AUD.md`

（全部为审计自有回执/证据/提案，零实现文件改动；列法与派单硬检查 #9 的字面张力见「自决记录」第 1 条，沿用 02S-FIX/L-AUD/M-AUD/B1-AUD 先例。）

## 逐条判据（criterion coverage）

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| A1（满足） | 红=0a4a6e7 源码 blob（ef135fb9/56281c9a，/tmp 克隆 hash-object 核对）；绿=HEAD 46d35cd（blob=D1 941a99d）；审计自建 4 run 材料，根 id 序 a,b→proj-zzz(a)/proj-aaa(b)，PAGE=1 | 第 2 页不再误判过期；游标绑定值与信封 snapshotId 同源；单根 snapshotId 仍 e07ac72b6dfc16cd | 红：page2 exit 2（bound b3b00f76… vs current 2a64ca5a…）；绿：4 页全 exit 0、零重叠、末页 cursor=null，游标/信封/审计独立 sha256 三者同=b3b00f76595b8b06；真实变更材料后旧游标仍 exit 2 带原因无栈（阴性对照）；同序对照 page2 exit 0；单根金本 e07ac72b6dfc16cd=独立 sha256(events)[0:16]，信封 deep-equal expected | probe-f1 红 exit 1（8/10）→绿 exit 0（10/10） | `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A1.md` |
| A2（满足） | 同上版本；审计自建 +08:00 config（asOf/windowFrom/windowTo）+4 run（窗内、恰在 from、窗末后 30/60 分钟），不传 --as-of | asOf/window 归一规范 Z；coverage.tasksObserved 与卡分母/诊断一致；单根与金本无回归 | 红：asOf 停留 +08:00、coverage=3 vs 卡分母 2、孪生不等；绿：asOf=2026-12-04T00:00:00Z、window 规范 Z、tasksObserved=2=卡分母 2、out_of_window refs=[r-edge1,r-edge2]、偏移/规范 Z 孪生除 snapshotId 外逐字段相等；坏 config.asOf exit 2 点名 asOf 无栈；金本 deep-equal expected 且 CLI 金本输出父/修逐字节一致 | probe-f2 红 exit 1（4/9）→绿 exit 0（9/9） | `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A2.md` |
| A3（满足） | 同上版本；审计自建 9 条 USD run：actual 2.5 / Estimated 10 / ESTIMATED 20 / `  estimated  ` 30 / `estimated ` 40 / quoted 50（均带金额+凭据）/ foo 仅凭据 / unknown 已规范 / estimated 无价格 | 非规范 kind 均降级 unknown/null/false 并出诊断；actual 保留；规范 estimated 只出 estimated_cost_not_aggregated；金本逐字节不变 | 红：usd.value=152.5（变体全部混入实付）、无 non_actual 诊断、MCP 侧 12.5；绿：value=2.5 state=partial、8 未知样本 refs 长度==nUnknown、estimated refs=[r-ws,r-ws2]、non_actual refs=[r-cap,r-cred,r-enum,r-mix]、已规范/无价格行不重复披露；金本三重锁定：blob 四提交一致（fa9b9bb/d5227c38）、CLI 金本 stdout 父/修 cmp 0（sha a2ce14bc…）、recompute 双跑 cmp expected 0；MCP parity 3/3 | probe-f3 红 exit 1（4/9）→绿 exit 0（9/9）；probe-mcp 红 exit 1→绿 exit 0；cmp exit 0 | `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A3.md` |
| A4（满足） | 红实例=/tmp 克隆 HEAD+父提交两源码 blob 覆盖（测试保持 HEAD 版）；绿=本树（源码 blob=D1） | 父提交上审计探针/定向测试失败、D1 绿；定向 20/20、全量 ≥841 且 0 失败、docs:check 0 | 红：定向 tests 20/pass 17/fail 3 exit 1（恰 F1/F2/F3）+审计 4 探针 exit 1；绿：定向 20/20 exit 0、npm run check 841/841/0 exit 0（含 tsc）、docs:check exit 0；测试 diff 113 新增/0 删除（断言未放宽）；M1/M4 金本用例仍绿 | node --test 1→0；npm run check 0；npm run docs:check 0 | `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A4.md` |
| A5（满足） | D1=941a99d（父=setup 2e3e573）、D2=130e9ef、AUD setup=46d35cd；builder check-return 钉定 D2 克隆复跑 | D1 仅 3 实现/测试文件、D2 仅证据/回执/GEN；冻结夹具/契约/台账零改动；check-return 对 AUD setup 0 errors；未 push、未跑正式 gate；未验证项如实 | D1（2e3e573..941a99d）恰 src/core/scorecard.ts、src/commands/scorecard.ts、tests/scorecard-entries.test.ts；D2 恰 7 文件（F1–F5/回执/GEN）；冻结路径 diff 空、events/expected/契约 blob 四提交逐一相等、冻结投影模块与 plugin 零改动；builder check-return errors=0/warnings=1（CR-12 回执自指，与披露同口径）；origin/main(bca8e90) 为 HEAD 祖先且无 obs-b1-fix* 远端引用/无 upstream（未 push）；gate-latest.json 不存在（未跑正式 gate）；本回执自身 check-return 见验证证据；未验证 7 项如实列出 | git diff/rev-parse/merge-base exit 0；check-return exit 0；runs --json total 0 | `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A5.md` |

## 验证证据

完整原始输出见 `docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/A1–A5.md` 与 `logs/`；审计探针存 `scripts/`（均接受 repo-root 参数，可在红/绿实例重跑）。

先红（父提交 0a4a6e7 源码，/tmp 克隆，测试文件保持 HEAD 版；同一命令）：

```text
$ cd /tmp/pf-b1-fix-aud.7bGsAI/red-clone && node --test tests/scorecard-entries.test.ts
✖ F1 multi-project pagination: cursor and envelope snapshotId both follow projectId order
✖ F2 offset config times normalize before entering asOf/window
✖ F3 non-canonical cost kinds are trimmed and never enter the actual totals
ℹ tests 20  ℹ pass 17  ℹ fail 3
exit 1                                        # RED_TARGETED_EXIT=1（logs/red-targeted.log）
$ node scripts/probe-f1.mjs <red-clone>       # exit 1：F1.5/F1.6 FAIL（page2 误判 cursor expired）
$ node scripts/probe-f2.mjs <red-clone>       # exit 1：F2.2/2.3/2.4/2.6/2.8 FAIL
$ node scripts/probe-f3.mjs <red-clone>       # exit 1：F3.2/3.4/3.5/3.6/3.7 FAIL（value=152.5）
$ node scripts/probe-mcp.mjs <red-clone>      # exit 1：M.3 FAIL（MCP value=12.5）
```

后绿（D1 源码=本树 HEAD，同一命令 + 全量质量门）：

```text
$ node --test tests/scorecard-entries.test.ts
ℹ tests 20  ℹ pass 20  ℹ fail 0
exit 0                                        # GREEN_TARGETED_EXIT=0（logs/green-targeted.log）
$ node scripts/probe-f1.mjs <本树>            # exit 0：10/10 PASS
$ node scripts/probe-f2.mjs <本树>            # exit 0：9/9 PASS
$ node scripts/probe-f3.mjs <本树>            # exit 0：9/9 PASS
$ node scripts/probe-mcp.mjs <本树>           # exit 0：3/3 PASS（MCP=CLI 深等，value=2.5）
$ npm run check                               # tsc --noEmit && 全量测试
ℹ tests 841  ℹ pass 841  ℹ fail 0
exit 0                                        # NPM_CHECK_EXIT=0（logs/npm-check.log）
$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
exit 0                                        # DOCS_CHECK_EXIT=0（logs/docs-check.log）
```

金本逐字节三重锁定（详 A3）：冻结 blob 四提交一致；CLI 金本 stdout 父/修两版 `cmp` exit 0（sha256 均 a2ce14bc…）；`recompute.mjs` 双跑 exit 0 且 `cmp` expected.json exit 0。

builder check-return（/tmp 克隆钉定 D2=130e9ef，base=FIX setup 完整 SHA）：

```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01B1-FIX.task.json \
    --receipt=docs/engineering/tasks/交付-PF-OBS-01B1-FIX.md \
    --base=2e3e573c8bab20546201df3ad4371103467fd855 --json
exit 0；ok:true；summary.errors=0 warnings=1（CR-12 回执自指 declared-not-changed，line 21，非阻断）
```

审计自身封包 check-return（base=AUD setup 46d35cd 完整 SHA）：

```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01B1-FIX-AUD.task.json \
    --receipt=docs/engineering/tasks/交付-PF-OBS-01B1-FIX-AUD.md \
    --base=46d35cd30bf51d4ff05c902f674b594f07b2ae5f --json
exit 0；ok:true；summary.errors=0 warnings=1
warning CR-12（line 22）：declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-OBS-01B1-FIX-AUD.md`（回执自指——check-return 将回执自身排除出实际变更集，非阻断，与 builder/L/M/B1-AUD 同类口径；原始 JSON：logs/aud-checkreturn.json）
```

## Findings（P0–P3）

P0：无。P1：无。P2：无。

- **P3-1**｜位置 `src/core/scorecard.ts:328-335`（applyIngestionGuards P3-C）｜事实：修复后仅对"携带价格（amount 非 null 或 priceCredential=true）"的非 actual 行出诊断注记；无价格的非规范行（如 kind=estimated、amount=null、cred=false）仍被降级并进 unknownSampleRefs 钻取，但不再产生诊断注记——父源码对精确 `estimated` 行无论有无价格都出 `estimated_cost_not_aggregated`（审计红例 F3.5 refs=[r-noamt] 证实该行为差异）。｜影响：依赖诊断注记枚举"全部 estimated 行"的下游消费方会漏掉无价格行；该类行从未进入实付总额，无金额影响；builder 自决记录已披露、与判据 A3"带金额或凭据时…并出诊断"口径一致。｜建议：非阻断；与 builder"需要决定"（契约 §八 登记新标签）合并交 lead，若登记则同步告知披露收窄口径（见需要决定）。

## 独立反例

全部在 /tmp 克隆与临时根运行，被审树零改动；原始输出见 logs/：

1. F1 假过期红→绿：反序多根 PAGE=1 四页遍历，父源码 page2 exit 2（bound b3b00f76… vs current 2a64ca5a…），修复后 4 页全通、零重叠、三处哈希同源。
2. F1 阴性对照（保留真实过期）：追加 run 变更材料后旧游标 exit 2、message 带 bound/current 双哈希、无栈——修复未放宽过期校验。
3. F1 同序对照：根 id 序==projectId 序时 page2 exit 0（与原 B1 审计对照一致）。
4. F2 自相矛盾红→绿：父源码 coverage=3 vs 卡分母 2（偏移字典序误判窗末后样本入窗、恰在 from 样本出窗）；修复后 coverage=2=分母、out_of_window 精确披露两条窗末后样本。
5. F2 表示孪生等价：同一时刻偏移/规范 Z 两份 config，修复后除 snapshotId（原始字节哈希）外信封逐字段相等；父源码红。
6. F2 负例：config.asOf="not-a-timestamp" → exit 2、ok:false、点名 asOf、无栈。
7. F3 绕过红→绿：父源码 USD value=152.5（2.5+10+20+30+40+50 全混入实付）、MCP 侧 12.5；修复后 value=2.5、8 未知样本可钻取、双诊断 refs 精确、actual 保留。
8. F3 金本 no-op：已规范 unknown（r-clean）与无价格 estimated（r-noamt）不重复披露；金本完整信封 deep-equal expected、诊断集合不变。
9. MCP parity：flow_scorecard 与 CLI 同材料深等（修复经共享代码到达双入口，plugin 零改动）。

## 未验证

1. **真实规模化叠加材料**：真实 agent-runs.jsonl/全量 docs/engineering 的规模与脏数据形态、多根+偏移 config+非规范 kind 叠加的真实在线扫描未跑（红线只允许临时根，探针材料均合成）。责任：lead 接真实数据前/B2 汇合。
2. **真实 DSH 宿主在线呈现**：红线禁 8787/8812/云端/生产；本审计仅 CLI + stdio MCP 协议层实测，宿主侧卡片呈现未验证。责任：A4/宿主接入批。
3. **新诊断标签下游影响**：`non_actual_cost_not_aggregated` 对仪表盘/告警的消费方归类未验证（见需要决定）；P3-1 披露收窄的下游影响同。责任：lead/契约 owner。
4. **归一边界穷举**：跨夏令时/闰秒/非整秒偏移未穷举（normalizeIsoTime 秒级向下取整，本审计仅 +08:00 与规范 Z 实测）。责任：后续批如需。
5. **跨平台**：仅 macOS arm64 + Node v24.14.1 实测。
6. **正式 gate**：审计禁止执行，未跑；本回执不含 gate 结论或审计分数。责任：主会话。
7. **执行身份宿主侧计量**：agent-runs.jsonl 对 FIX/FIX-AUD 均 total=0（外部执行器直启，符合 AGENTS.md）；施工 qwen3.8-flash 与审计 qwen4-max 的差异依据双方回执 owner 行与本会话环境声明，宿主侧计量留 lead 核对。

## 自决记录

1. **变更文件列法**：派单硬检查 #9 要求只列回执自身，但判据 A1–A5 证据路径指向本审计证据目录，CR-12 对"实际变更未声明"判 error——证据/脚本/日志落盘时两者字面不可同时满足。按已接收先例（02S-FIX 审查记录、L-AUD/M-AUD/B1-AUD 自决记录）如实列全 31 项审计自有产物，零实现文件；请 lead 复核该口径（亦见需要人工复核）。
2. **审计封包 base**：任务包 delivery.base 字面 HEAD 在 brief 生成时点解析为 130e9ef（AUD setup 提交前）；用 130e9ef 会把 AUD setup 编排文件（任务包/任务书，属 forbidden_paths）计入审计改动触发 CR-04/CR-12 死锁。按 AGENTS.md 批次基线规则与 M-AUD 先例，自身 check-return 用 AUD setup 完整 SHA 46d35cd30bf51d4ff05c902f674b594f07b2ae5f。
3. **红实例构造**：/tmp 全新克隆（--no-hardlinks）checkout 46d35cd，仅以 `git show 0a4a6e7:<path>` 覆盖两个源码文件（hash-object 与父 blob 逐一核对），测试保持 HEAD 版使 builder F1–F3 回归对未修源码运行；审计探针自写材料（4/4/9 条 run、金额 2.5/10/20/30/40/50、独立 sha256），不复用 builder 断言与数值。克隆写仅 /tmp；被审树 git status 全程空。
4. **builder check-return 钉定 D2**：克隆 checkout 130e9ef 后复跑（base=2e3e573 完整 SHA），避免把 AUD setup 编排文件计入 builder diff；结果 errors=0/warnings=1 与 builder 披露同口径。
5. **required_reading 缺件取回**：`交付-PF-OBS-01B1-AUD.md` 不在本分支（存在于 obs-b1-aud 分支 0bab468），以 `git show 0bab468:docs/engineering/tasks/交付-PF-OBS-01B1-AUD.md` 只读取回并全文阅读（原 F1/F2/F3 反例与定级据此核对）；FIX 任务包 required_reading 同指该缺件，见需要人工复核。
6. **预工作自检补答**（任务书 TODO 项）：范围与权限=只读审计，仅写回执/证据/GEN 三类允许路径；事务与副作用=被审树零写副作用，临时克隆/探针根/输出均在 /tmp 与证据目录，不 push、不 gate、无网络、未访问 8787/8812/云端/生产/真实供应商；幂等与并发=探针纯读可重跑、固定 asOf 确定性输出、单会话无并发写；拒绝路径=真实过期/坏时间戳负例 exit 2 带原因无栈（授权根拒绝面属 builder M3 已覆盖面，本审计聚焦三修复未重测）；红线=逐条核对未命中（只读✓、模型差异✓、禁网禁 gate✓、问题只记需要决定✓）。
7. **不 commit/push/gate**：requireCommit 由 lead 封包时执行（L-AUD 先例）；本会话只落盘回执与证据。
8. **GEN 取舍**：新增 1 条"表示孪生等价"正向检验提案（本审计 F2.8 方法），与 builder GEN（快照哈希同源同序）、B1-AUD GEN（跨层派生值一致）不重复；无价格行披露收窄属 builder 已披露自决，不另立经验。

## 需要人工复核

- 变更文件列法与硬检查 #9 的字面张力（自决记录 1）：请 lead 确认按先例补列证据清单的口径。
- 审计封包 base 用 AUD setup 46d35cd 而非任务包字面 delivery.base（自决记录 2）。
- P3-1 披露收窄与 builder 原样上升的契约 §八 登记问题（见需要决定）：请 lead 合并裁决。
- `交付-PF-OBS-01B1-AUD.md` 仅在 obs-b1-aud 分支（0bab468），交付分支缺件而 FIX/AUD 任务包 required_reading 均指向它：请 lead 封包前合入或注明取回方式；本审计已只读取回，不影响结论。
- 模型/会话独立性宿主侧计量（台账 0 行，外部直启）：请 lead 按宿主计量核对 attempt 身份。
- 本包未跑 gate、未 push；gate 与最终裁决属主会话，本回执不代替裁决。

## 需要决定

- needs: lead
- blocking: false
- question: （builder 原样上升，审计证实事实基础）F3 新增对外诊断标签 non_actual_cost_not_aggregated 经审计 MCP parity 证实到达 CLI/MCP 双入口——是否在 scorecard.v1 契约 §八 诊断枚举中正式登记？另审计证实 P3-1：无价格非 actual 行修复后不再出诊断注记（父源码出），仅入 unknownSampleRefs 钻取——若登记，是否同步向下游告知该披露收窄口径？
- options: A 登记新标签并在批次记录注明披露收窄（下游按 reason 区分规范 estimated 与脏值，无价格行改走 unknownSampleRefs）；B 标签作为实现细节不写入契约、不另行告知
- recommendation: A——审计独立确认两类标签 refs 可区分且双入口一致；登记保住可观测区分度，披露收窄有钻取兜底、无金额影响
- consequence: 选 B 下游只能笼统按 unknown 处理，失去非规范金额降级的区分度；依赖 estimated_cost_not_aggregated 枚举全部 estimated 行的消费方在修复后会漏无价格行（该行从未入实付，无总额影响）

## 经验系统交付检查

- 三源检索（`lesson suggest --include-kit --role=auditor --path=src/core/scorecard.ts --json`，exit 0）：operator ledger ok（7 条）、generic library ok（17 条）、项目台账（docs/engineering/ledger/经验台账.md）存在，合并 matches=[]——operator/项目/通用三源均无匹配（非"未检索"）；任务包未注入候选（brief "No candidates injected"），无采用/排除项。原始 JSON：`docs/engineering/evidence/PF-OBS-01B1-FIX-AUD/logs/lesson-suggest.json`。
- 新增：1 条通用提案，已脱敏写入 `docs/engineering/experience/GEN-PF-OBS-01B1-FIX-AUD.md`（表示孪生等价：归一化修复的正向独立检验；source=internal project (sanitized)，无项目/路径/模型名），仅提案、未入任何台账、未改 docs/kit；是否 promote 由启动包 owner/lead 裁决。详见「本次发现」。

## 本次发现

- 触发信号: 归一化修复后"规范输入仍绿+非规范反例转绿"两类用例均过，但多层消费同一值的系统仍可能残留表示泄漏或过度归一，绿灯组合无法区分"归一正确"与"恰好挡掉反例"
- 一句话结论: 验证归一化类修复应构造同一语义值、不同语法表示的孪生输入分别喂同一入口，断言输出除原始字节派生字段（内容哈希/快照 ID）外逐字段相等，并在修复前源码上红、修复后绿——表示泄漏与语义损失无需知道实现内部即可暴露
- 证据: 本审计 probe-f2 F2.8 孪生检查父源码红（信封 asOf/window 停留 +08:00、coverage=3 vs 卡分母 2）、修复后绿（除 snapshotId 外信封 deep-equal）；logs/red-probe-f2.log → logs/green-probe-f2.log，退出码 1→0
- 适用范围: 任何把非规范输入表示（时间偏移/枚举变体/编码/路径写法）归一为规范形式的修复或守卫的独立验证
- 失效条件: 孪生语义不等价（不同时刻/不同语义）时差异属预期；输出合法依赖原始字节的字段须显式豁免；输出含墙钟等非确定项时须先固定，否则检查无效
- 复核日期: 2027-06-04
