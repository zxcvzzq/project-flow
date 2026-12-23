# C1 基线、范围与提交

- 任务：PF-DUAL-SEAT-WORKFLOW-01-REWORK-01（只修原审计 F1 P1 与 F2 P2）。
- 施工 worktree：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01-rework-01`；分支 `pf-dual-seat-workflow-01-rework-01`。
- 原冻结基线 S_rework=`78170af155bedc475b1affae1f5b72a9bedfc6c9`（父 D0=`7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`，祖父 S0=`ab1b87087837b06501fe323f6a2ffdcd9870467a`）；原分支 `pf-dual-seat-workflow-01` 仍指向 D0，未改写；`main` 只读，未改；未 push/gate/merge。
- lead 已批准并提交的修订 `f233a63b97f459f856d7cd24c381c8dd1f881b1d`（main）：把 `tests/model-routing.test.ts`、`tests/routing-shadow.test.ts` 加入 REWORK allowed_paths，并允许按新只读契约最小更新旧 writable auditor/reviewer fixture/断言、要求全量 `npm run check` 最终真实 exit 0。
- 新 setup 父提交 S2=`10991526f9bf0a04fc0051edaabe3e00877e31fb`：父提交为原 `78170af`，提交内容 = 原 S_rework + f233a63 的四个任务/任务书文件（REWORK-01 与 REWORK-01-AUD 两个 task.json 与两个任务书）；未改 D0/原分支。
- 最终 D2：S2 的直接子提交（`git rev-parse HEAD`；单提交、D0 后代、不改写 D0），包含实现、两个旧测试的最小 fixture 更新、证据与回执；完整 SHA 由交付回报给出（提交 SHA 不写入其自身内容）。
- 原 `docs/engineering/review/审查-PF-DUAL-SEAT-WORKFLOW-01-AUD-2026-12-23.md` F1/F2、原回执/证据 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C2-isolation-handoff.md`、原功能合同 `docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json` 与旧 `green-after.txt` 均只读未改。

## 范围

- `src/commands/run.ts`：仅在共享 `runTask` 最终候选解析点新增 review-role 全候选只读守卫（C2）。
- `tests/dual-seat.test.ts`、`tests/run.test.ts`：追加 REWORK-01 C4 测试块，不改旧断言强度。
- `tests/model-routing.test.ts`、`tests/routing-shadow.test.ts`：按批准范围只给旧 project fixture 的 `executors.fake` 增加 `readOnly: true`（两处），未改/删/弱化任何断言；逐处说明见 C4。
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**` 与交付回执：新增/更新本任务证据；不改旧 D0 证据、旧任务/评审/账本/计划/配置。
- 未改 `src/commands/dual-seat.ts`、`dispatch.ts`、`check-return.ts`、`src/cli.ts`、`src/core/**`、`src/tools/**`、`plugin/**`、`skills/**`；未新增依赖/符号链接/二进制。
