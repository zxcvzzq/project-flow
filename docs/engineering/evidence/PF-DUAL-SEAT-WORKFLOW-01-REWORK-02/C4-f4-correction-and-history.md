# C4 F4 历史更正与旧证据保全

## F4 更正（诚实口径）

1. REWORK-01 的 `manifests/full-check-exclusive-final.json`（D2 内旧证据，未删改）：started `2026-12-23T12:21:12.632Z`，按审计记录的结束时间约 `12:26:38Z`，exit 0，2503 tests / 2503 pass / 0 fail；而 D2 提交 `85be21205762f76eb71fdd2bffac849f0b568ff2` 的提交时间为 `2026-12-23T20:28:56+08:00` = **`2026-12-23T12:28:56Z`**，晚于该全量运行约 2 分 18 秒。故该记录只是**提交前工作树快照**，不能作为 D2 最终提交树的全量绿证；旧回执中把该“final”当最终树证据的表述不成立，本轮明确更正。
2. 诚实保留 D2 最终提交树实测失败：独立复审在 D2 clean worktree 上独占 `npm run check` 得到 **exit 1，2503 tests / 2502 pass / 1 fail**，唯一失败 `tests/fixed-layout.test.ts:824` C7 `spawnSync git ENOBUFS`（archive 实测 D2=`68,331,520 B` > 64MiB=`67,108,864 B`，`:935-937` maxBuffer 64MiB；审计 raw 日志与 manifest 在 main 的 REWORK-01-AUD 证据中只读引用，不复制/不改）。
3. 本轮改用可分离口径：**提交 D3 前**只记录真实提交前验证快照（含修复后 fixed-layout/custody 绿、6 文件定向、静态检查、独占全量 pre-commit 快照），**提交 D3 后**在不改动任何受跟踪文件前提下，于 D3 clean worktree 独占实跑最终树 `npm run check` 等，并把 post-commit manifest/日志/采样写入仓库外忽略目录 `/Applications/My_everything/dsh/project-flow/.scratch/next-phase-20261222/rework-02-postcommit/`；D3 内回执与 C5 证据在提交时只声明该外置目录与“待提交后外置运行”，**不预称 post-commit 已通过**。最终 post-commit 真实结果由最终消息回报 lead，并由独立复审读取外置 manifest 核对。

## 旧证据与新证据边界

- 未删改 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**`、`docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md`、`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/**`（main 只读）、D2/D0/S3/S3b 历史提交或任何旧 manifest；本轮新证据只在 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**`。
- 本轮旧失败真红日志保留：`pre-fix-red-fixed-layout`（exit1，9/8/1，ENOBUFS）、`pre-fix-custody-red`（exit1，27/25/2，旧摘要 drift）、`precommit-full-check-exclusive`（exit1，2503/2501/2，原合同范围下 custody 2 fail）；未改名/隐藏为 green。
- 本更正只在新证据与回执声明，不修改旧记录正文；历史事实以旧 commit（D2/S2/D0）和 main 的 AUD 证据为准。
