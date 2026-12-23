---
title: 独立只读审计回执 · PF-DOCK-PROGRESS-TAB-01-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor-dock-progress-tab-01
last_verified: 2026-12-24
verified_against: cbdbebb7139ed9a4af7acc4bb147189dc596278c
---

# PF-DOCK-PROGRESS-TAB-01-AUD 独立只读审计回执

## Review conclusion

ACCEPTED_WITH_LIMITATION — C1–C6 在离线 CLI/插件集成范围均有独立可复现证据；真实 DSH 0.3.0-rc.3 浏览器视觉/点击交互未验证；F1 路径安全窄豁免需 lead 确认；本结论不替代 gate、merge 或 push。

## 一句话结果

在 D=`cbdbebb7139ed9a4af7acc4bb147189dc596278c`（tree `181be4ca660eace3e9dcb864f6d71a413791953f`，唯一父 S=`35709be90fa08549eee84c9bb0ff76b7c1eb1732`）上独立复核通过：A1 只读进度服务/端点、双 Tab 客户端、5 套插件测试（64/64）、干净 D 树 OP-008 独占根仓 `npm run check`（2695/2695，exit 0）；独立 C2 复现脚本 83/83；未发现 P0/P1。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met | 绑定/血缘/干净树与静态红线全查：D HEAD/tree、唯一父 S、D 不在 main、protected diff 空、4 个既有 JS 零禁止 token、progress-service 仅 async execFile(`shell:false`)、无写盘/动态导入/cwd/ctx.tools。见 `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C1-binding-and-security.md` 与 `C1-binding-and-security.log`；设计字面祖先写位差异见 F1。 |
| C2 | met | 独立脚本（系统临时目录，真实 D progress-service/index + 真实 CLI 临时 git 仓）`passed=83 failed=0`：6/6、并行 ready、changes_requested、plan unknown、passRate partial/unknown、unadoptedAuditReceipts、无宿主机绝对路径；405+Allow:GET、400、401/403、10 个 503 负例（5 目录类 + 5 CLI 类）；并发合并 1 次；502/504 脱敏；含 .git 全树 SHA-256 前后相等。见 `C2-host-endpoint-repro.md` / `C2-host-endpoint-repro.log` / `C2-repro-script.mjs`。 |
| C3 | met | 逐行核对 client.diff：标题统一、默认 activeTab='routing'、挂载仅 loadState、进度首次进入/刷新/换 scope 才请求、无定时器/存储、折叠头仅在成功且 plan.state=known 追加、unknown/partial 不显示 0/0/0%、Escape 与内存 token 隔离、路由 handler 未改；locale/README/DETAIL 同步。见 `C3-client-tab-and-isolation.md`。 |
| C4 | met | 干净 D 树独立运行 5 份 `node --check`（均 exit 0）与 5 套 `node --test`：`tests 64 / pass 64 / fail 0`，PLUGIN_TEST_EXIT=0，跑后树 clean。见 `C4-plugin-regression.md` / `C4-plugin-regression.log`。 |
| C5 | met | builder 红→绿原件已入 D 树（红 exit 1 ERR_MODULE_NOT_FOUND，绿同命令 35/35 exit 0）；新测试 25/10/8 例均非空壳；独立 `npm run typecheck`、`npm run docs:check` exit 0；OP-008 pre/post matching=0，35 次 mid 全 FOREIGN_COUNT=0（OWN≤12）；独占 `/usr/bin/time -p npm run check` → 2695/2695，0 fail/cancelled/skipped/todo，exit 0，D 仍 clean。见 `C5-tests-and-exclusive-full-check.md` 与 `C5-*.log`。 |
| C6 | met | 独立 scope：33 个变更路径全在 builder allowed_paths，outsideAllowed=[]、forbiddenTouched=[]、无 symlink/二进制/新依赖；`git diff --check S D` exit 0；复跑 builder task validate/preflight/receipt check/delivery check/check-return 全 exit 0（仅 CR-12 回执路径 warning）；本审计 task validate/receipt check/check-return --base=S 见 `C6-scope-receipts-verdict.md`。 |

## 变更文件

- `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-AUD.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C1-binding-and-security.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C1-binding-and-security.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C1-commands.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C1-working-checks.sh`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C2-host-endpoint-repro.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C2-host-endpoint-repro.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C2-repro-script.mjs`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C3-client-tab-and-isolation.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C4-plugin-regression.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C4-plugin-regression.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-full-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-op008-driver.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-op008-ps-mid.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-op008-ps-post.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-op008-ps-pre.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-tests-and-exclusive-full-check.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C5-typecheck-docs.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C6-builder-checks.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C6-scope-check.log`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C6-scope-receipts-verdict.md`
- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C6-aud-self-checks.log`

## 验证证据

- 先红（builder 原件落 D 树，独立核对）：红命令 `node --test dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs` → `EXIT_CODE=1`（`ERR_MODULE_NOT_FOUND` + endpoint 断言失败，原文记作 exit 1）；后绿：同命令实现后 → `tests 35 / pass 35 / fail 0`，`EXIT_CODE=0`（原文记作 exit 0；`red-pre-implementation.log` 20:53:23Z → `green-post-implementation.log` 20:57:34Z）。
- 独立插件：5 × `node --check` exit 0；5 套测试 64/64 exit 0；tree 保持 clean（C4 日志）。
- 独立 C2：`C2_AUDIT_RESULT passed=83 failed=0 total=83`，exit 0；临时仓含 .git 全树 SHA-256 `7fa6dc56…e51ebc` 前后相同。
- OP-008：pre matching=0 / post matching=0；35 次 mid 全 FOREIGN_COUNT=0；`/usr/bin/time -p npm run check`：`tests 2695 pass 2695 fail 0 cancelled 0 skipped 0 todo 0`，`duration_ms 522668.21525`，`real 523.85`，`EXIT_CODE=0`，跑后 `git status` 空。
- 机械：builder 的 task validate/preflight/receipt check/delivery check/check-return 全 exit 0（唯一 CR-12 warning 为回执路径被 check 排除）；本审计自身三项自检结果见 C6 证据文件（最终重跑 exit 0）。

## Findings

- F1（P2，合同偏差/需 lead 确认）位置 `dsh-pf-route-config/src/progress-service.js`（D 树第 63 行），对照 `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md:88`。事实：CLI 祖先可写位检查只在 `st.uid === uid` 时拒绝，root 属主 0775 的 `/Applications` 被放行；任务书 C1/C2 列出的负例全部通过，README/DETAIL 已按缩窄规则描述，builder 自决 D-1 已披露。影响：设计字面条款未实现；对当前用户属主祖先、目标文件/目录属主与写位、非系统符号链接的防护仍在；残余风险是其他 admin 组本地用户可改 `/Applications` 下的目录名；若按字面执行则真实仓库与系统临时目录的 CLI 集成均无法成立。建议：lead 明确接受该窄豁免并记录，或改设计条款文字；不接受则需重做路径校验/集成方式。
- F2（P2，设计正则边界）位置 `dsh-pf-route-config/src/progress-service.js`（D 树第 149–157 行）。事实：合同规定的 `/(?:\/[A-Za-z0-9._-]+)+/g` 只对 ASCII 路径段生效，含空格或非 ASCII 的绝对路径可能只被部分替换；本次临时仓/真实路径均为 ASCII，未观察到泄漏。影响：极端路径下错误/诊断文本可能保留部分宿主机路径。建议：作为设计级残余限制记录，后续可扩展脱敏模式；不影响本次判据。
- F3（P2，builder 证据表述）位置 D 树 `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/C5-scope-and-delivery.md` 第 29 行。事实：写 delivery-check `warnings []`，实际 `C5-delivery-check.log` 外层 warnings 含 CR-12 回执路径 warning；本审计在干净 D 复跑为 errors=0、exit 0、同一 warning。影响：仅证据叙述不精确，不影响机械结果或判据。建议：lead 知悉即可，审计不改 builder 证据。
- P0/P1：无。

## 派单预算

- Effective 60 分钟，extension 30 分钟（source=package，confidence=high）；basis 为只读审计 Host/Client、独立复现、全测与全量 check。
- Primary role/profile default；fallback none；agent/model/effort unknown；calls/tokens unknown；requireCommit=false；checkReturn=true；delivery.base=HEAD 由 lead 补充绑定为 `35709be90fa08549eee84c9bb0ff76b7c1eb1732`。
- 实际会话时钟约 22 分钟（2026-12-24 05:09→05:31 +08:00），未超预算。

## 未验证

- 未在真实 DSH `0.3.0-rc.3` 浏览器宿主隔离 profile 安装并实测：双 Tab 视觉/明暗主题、真实点击、键盘/Escape、折叠头渲染、错误态不阻塞路由——需 lead 在隔离 profile 人工联调；本结论仅限离线 CLI/插件集成，不声称真实 UI 已验。
- 仅在 macOS / Node v24.14.1 / npm 实测；Windows/Linux 与其他 Node 版本未验证。
- POSIX mode/uid/符号链接检查不覆盖 OS ACL、root 或其他管理员组写者；F1/F2 的残余边界需 lead 接受或后续处理。
- gate、merge、push 未执行（审计只读且无此权限），由 lead 在采纳后按流程完成。

## 自决记录

- C1/C2 以任务书列出的可观测判据判 met，同时把设计字面“祖先 group/world 可写”窄豁免记为 F1 P2，不替 lead 作合同变更决定。
- 审计证据/回执只写入 AUD allowed 路径（main 根工作树）；D 工作树只读，所有临时 fixture/脚本在系统临时目录或 AUD 证据目录；未改实现、旧证据、任务包或 builder 回执。
- 未运行真实模型/网络/新依赖/凭据；未 commit/push/gate/merge/main；全量 check 按 OP-008 独占并做 pre/mid/post 采样。

## 需要人工复核

- 请 lead 确认 F1（root 属主系统祖先写位豁免）是否满足合同/安全意图，并按需修订设计文档措辞；若不接受，需另行改校验与真实 CLI 集成方式。
- 请 lead 在隔离 profile 联调真实 DSH 0.3.0-rc.3 的双 Tab 视觉、点击、Escape 与进度错误态不阻塞路由 Tab。
- 请 lead 决定是否后续加强 F2 的路径脱敏正则；F3 为证据表述 minor，不影响结论。
- 请在采纳后由 lead 执行 gate、合入 main、push；本审计不替代这些步骤。

## 经验系统交付检查

- 采纳 OP-008：先 pre 采样，独占全量 check 期间 35 次 mid（FOREIGN_COUNT=0），post 采样，真实 exit 0。
- 采纳 OP-002：确认未新增 CLI warning/改变退出码，Host 将 stderr 错误脱敏截断，既有 `/state` 路由与提示不受影响。
- 采纳 L-001：Host 仅消费公开 `flow progress --json` 的脱敏投影，并以独立临时仓真实 CLI 对照其口径，未另写进度推导。
- 拒绝 OP-003（无 git hooks）、OP-006（未改 doc_impact 字段设计）、OP-009（无封存锁/清单）、OP-012（无运行预算闸）；kit.state=unavailable（通用库目录缺失，未检索，不称无匹配）。
- 新增：无新增。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

- 独立只读 auditor；与 builder 无同一会话协作，未参与实现；未读取/复用 builder 的私有说明替代实测。
- 只读命令与独立脚本均由本审计新写并执行；C1/C2/C4/C5/C6 的关键数值来自本审计自己的日志，builder 原件仅作为被审对象核对。
- 未修改 D 或任何 forbidden 路径；未写 gate 结论/审计分数；未 commit/push/merge/main；未调用真实模型、网络、新依赖或凭据。
