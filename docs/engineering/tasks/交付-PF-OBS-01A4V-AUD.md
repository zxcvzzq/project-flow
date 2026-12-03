---
title: 交付-PF-OBS-01A4V-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (external-executor, cc-qwen4-max-ro)
last_verified: 2026-12-04
verified_against: 5c19ee6c4d26597adf3632a784e52c6502842b87
---

# 交付-PF-OBS-01A4V-AUD · 观测台静态预演独立审计

## 一句话结论

ACCEPTED：A1–A6 全部以独立复跑证实（29+17+22+20 项检查全过、10 截图与 24 摘要同 builder 逐字节/逐项一致、D2 check-return 0 errors）；无 P0/P1，2 项 P2 为簿记/微观观察，不构成返工。

## Review conclusion

ACCEPTED — 每条判据均有独立证据；未验证项为环境边界，不影响本批“单文件静态预演可离线消费冻结契约”的结论。

## 判据对照（Criterion coverage）

| 判据 | 版本和输入 | 期望 | 实际 | 命令与退出码 | 证据路径 |
|---|---|---|---|---|---|
| A1 | fixtures 10b1dc43… @1c9f12d | 逐字节复现、sha256、snapshotId 重算、六场景摘要/asOf、两次一致 | 全真（29/29 PASS） | generate×2=0、cmp×3=0、recompute.mjs=0 | docs/engineering/evidence/PF-OBS-01A4V-AUD/A1.md |
| A2 | validate 541f98b0… | 先红后绿、6 场景 342 facts、12 项 0 命中 | 红两组 exit1、恢复绿 exit0；342/12 证实 | validate 原位=0；沙箱红=1/绿=0；扫描=0 | …/A2.md |
| A3 | drive 75725196… + Chrome 157 | 22/22、10 图非空、仅 file://、保持/重开 | 22/22、2 事件全 file://、10 图与 builder 逐字节同 | drive(沙箱)=0 | …/A3.md |
| A4 | 五态 fixtures + 探针 | 可分辨、悬空声明式、错误局部化 | 17/17+20/20；目测 05/06/08 证实 | anomaly-checks=0、probe=0 | …/A4.md |
| A5 | 1209413→5c19ee6 | D1/D2 边界、全 allowed、check-return 0 errors、零改动/未 push/未 gate | 25/25 allowed；D2 克隆 0 errors/1 warning；其余证实 | whitelist=0、check-return 克隆=0 | …/A5.md |
| A6 | 回执 + 边界 | 列未验证与簿记差、给裁决 | 8 未验证 + 3 簿记差；建议 ACCEPTED | 见 A6 | …/A6.md |

## 独立命令与退出码

generate-fixtures×2=0；cmp×3=0；recompute.mjs=0；validate 原位=0；沙箱 validate 绿=0/红1=1/绿=0/红2=1/绿=0；12 模式扫描=0；drive(沙箱)=0；anomaly-checks=0；probe-baddoc=0；whitelist-check=0；shasum -c file-digests=0；check-return：克隆@5c19ee6=0（0 errors/1 warning）、克隆@1c9f12d=1（2 errors=setup 编排文件）、活@1c9f12d=1（19 errors=2 setup+17 审计文件）。

## 验证证据（先红后绿）

红1（沙箱内嵌 JSON 破坏）exit 1：`FAIL: preview.html: embedded JSON does not parse: Expected property name or '}' … SUMMARY: 1 error(s)`。
恢复后绿 exit 0：`PASS: 6 scenarios, 342 facts shape-checked, snapshotIds recomputed, embedded sync + byte reproducibility + self-containment verified`。
红2（沙箱 normal.snapshotId→0000000000000000）exit 1：`FAIL: scenario normal: snapshotId 0000000000000000 != recomputed 3d6dd6778a685fe8` + 逐字节复现 + 内嵌同值共 3 errors。
恢复后绿 exit 0：同 PASS。破坏/恢复仅在 /tmp 镜像，恢复 cmp=0，仓库零改动。

## Findings

- P2-1：AUD 任务包 required_reading 指向不存在的 docs/engineering/review/审查-PF-ROUTING-02C0-2026-12-04.md；已以同系列 审查-PF-OBS-01A2-2026-12-04.md 作独立性参照。建议 lead 修指针。
- P2-2：preview.html render() 返回摘要后 detail-root 留 display:none 隐藏详情面板（DOM 残留、不可见、无功能影响；探针分根快照证实无可见污染）。可选清理，不需返工。
- 无 P0/P1。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01A4V-AUD.md`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/A1.md`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/A2.md`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/A3.md`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/A4.md`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/A5.md`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/A6.md`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/recompute.mjs`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/anomaly-checks.mjs`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/probe-baddoc.mjs`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/probe-stdout.txt`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/drive-stdout.txt`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/walkthrough-result.json`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/network-requests.jsonl`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-01-summary-normal.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-02-filter-b1.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-03-detail-budget.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-04-back-retained.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-05-known-zero.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-06-unknown.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-07-partial-budget.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-08-baddoc-ghost-modal.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-09-entry-unavailable.png`
- `docs/engineering/evidence/PF-OBS-01A4V-AUD/screenshots/shot-10-reopen-hash.png`
- `docs/engineering/experience/GEN-PF-OBS-01A4V-AUD.md`

## 未验证（未验证项）

物理断网、真机鼠标/键盘/焦点、真实宿主渲染（A4-J）、跨浏览器/跨平台、像素级视觉回归、最终提交哈希自证（红线 4）、真实远端 push 状态（禁外网仅本地 refs）、npm run check 的 typecheck 分量（本 worktree 无 node_modules）。逐项理由与完成责任人见 A6.md；由 lead/A4-J 补齐，不影响本批结论。

## 自决记录

- 镜像子树到 /tmp 跑未改字节脚本：化解“drive/validate 写回 01A4V 证据（forbidden）”与“独立复跑”冲突；先对齐镜像 sha256 证同脚本同输入。
- 红测破坏仅在镜像、cp+cmp 恢复；仓库零改动。
- 探针首版误计隐藏残留致 2 FAIL；改分根快照后全过；残留如实记 P2-2，不隐瞒反例。
- 一次中间 check-return 跑因 HEAD 标签未核实作废；归因以 rev-parse 核实后的克隆跑为准。
- 未 commit（auditor 只读边界优先于 brief requireCommit）；回执/证据留 lead 封存（先例 A2 由 lead 记 audit_receipt_commit）。
- 派单硬检查 #9“变更文件只列回执”与本包判据要求 A1–A6 证据文件冲突；按任务包 allowed_paths 与 CR-12 声明全部实际写入（含证据与 GEN），留 lead 复核。

## 需要人工复核

- lead：按固定 SHA 封存 D1/D2 终态校验并 commit 本审计回执/证据（requireCommit）；builder verified_against=setup 系红线 4 约定，非缺陷。
- lead：在含依赖主工作树跑完整 npm run check（typecheck 分量本 worktree 缺）。
- lead：裁决 P2-1 指针修复、P2-2 可选清理；确认硬检查 #9 与判据冲突的处理。
- lead/A4-J：是否要求物理断网/真机鼠标复验（drive.mjs 可直接复跑）。

## 需要决定

无

## 经验系统交付检查

- 采纳 LESSON-GEN-003：全部结论以自跑/重算/探针为凭，未把 builder 的 validate/drive 输出当独立证据；截图/摘要与 builder 逐项比对仅作佐证。
- 新增：1 条通用经验（镜像子树只读复跑），六字段见 ## 本次发现；脱敏提案 docs/engineering/experience/GEN-PF-OBS-01A4V-AUD.md，未改 docs/kit。

## 本次发现

- 触发信号：只读独立审计需复跑“输出路径由脚本自身位置推导、会写回被审证据目录”的校验/走查脚本，而该目录在审计 forbidden 清单内
- 一句话结论：把脚本依赖的最小子树按原相对路径镜像到仓库外并运行未改字节的脚本，输出即天然落在仓库外；先对齐镜像与仓库 sha256 证同脚本同输入，破坏性红测也只在镜像内做
- 证据：内部项目（脱敏）校验器红 exit 1/恢复绿 exit 0、走查 22/22 且截图与实现者逐字节相同、仓库全程零改动
- 适用范围：任何验证产物写路径与脚本位置耦合的只读独立复核（静态页面/夹具生成器/离线走查）
- 失效条件：脚本输出路径可由参数/环境变量指定时优先官方参数；或脚本依赖镜像内无法等价重建的仓库 git 元数据
- 复核日期：2027-03-04
