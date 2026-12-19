---
title: PF-CI-REPAIR-01 交付记录（R1 返修）
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: Helium builder (agy CLI, R1 sessions 66addb5d-9cbf-4501-8940-2b66eec9bb6d / 1e8ceb0b-015d-403b-b8a8-35f03145bc40)
last_verified: 2026-12-19
verified_against: 4a1a6b8bc9e9ffa70ec8a5c9046d9fbcf1060d93
---

## 一句话结果

已针对首轮 Grok 4.7 独立只读审计（**CHANGES_REQUESTED**，无 P0/P1，两项 P2：AUD-01/AUD-02）在隔离返修分支 `repair/pf-ci-repair-01-rework` 完成单点返修（仅改 `tests/fixed-layout-custody.test.ts`，其余五份受测文件与旧 F 逐字节相同），并提交内容提交 `D2=4a1a6b8bc9e9ffa70ec8a5c9046d9fbcf1060d93`（单父 `S=f08b1a53f00d38b1a5574c6e36484ebc538a1ece`）；D2 的全新离线干净克隆执行 `npm run check` 通过（1493/1493，0 fail/cancelled/skipped/todo，stderr 空），现提交 F2 回执供 lead 复核与 Grok 4.7 独立复审，不构成正式验收、gate、合入、发布或 E1 授权。

## 变更文件

- `src/core/archive-restore.ts`
- `tests/archive-restore.test.ts`
- `tests/fixed-layout.test.ts`
- `tests/fixed-layout-init.test.ts`
- `tests/fixed-layout-custody.test.ts`
- `tests/managed-job-cli.test.ts`
- `docs/engineering/evidence/PF-CI-REPAIR-01/verification.md`
- `docs/engineering/evidence/PF-CI-REPAIR-01/manifest.json`
- `docs/engineering/tasks/交付-PF-CI-REPAIR-01.md`

## 逐条判据结论

- **C1**：通过。开工前核对 R1 外部签发 `PF-CI-REPAIR-01-R1-v1-f08b1a53`（sha256 `ef4ce1c0d8cb7fc7e61a9446ccd6b60c0d9f1bdafad4ce946aff73e0fa3d2d7b`，未撤销、有效期内；程序性签发、无密码学签名）、`S=f08b1a53f00d38b1a5574c6e36484ebc538a1ece`（tree `4bc3fed228e81f865ad72f95bb413628f796ae20`，父 `I=ed11982f46e3ae92cb749dbf67a728ed01fcfa16`）、包书与 `originals/` 原字节一致，且原交付仓旧 F `b2c4f70b9b5ea139d4e19a0c8a8d43cae19bca71` 保持只读洁净未改。历史 03 原件复算由上轮日志保留，见 `verification.md`。
- **C2**：通过。保留上轮未改 S 五组首败日志作为历史证据（不冒充本轮）：`02-red-plain-npm-run-check`（1459/1445/14）、`02-red-archive-restore-alias`（13 fail）、`02-red-fixed-layout-group`（37/13 fail）、`02-red-managed-job-cli`（25/1 fail）、`03-red-archive-alias-new-test`（1 fail）；并保留本轮 R1 针对 AUD-01/AUD-02 的先红再绿日志（`01-red-custody-aud01-aud02`，exit 1，27 tests / 25 pass / 2 fail）。
- **C3**：通过。`src/core/archive-restore.ts`（sha256 `c38df0b2…`）与 `tests/archive-restore.test.ts`（sha256 `c3e25b51…`）与旧 F 逐字节相同；本轮归档组 `03-group-archive` 复跑 25/25 通过（exit 0，stderr 空）。
- **C4**：通过。`tests/fixed-layout.test.ts`（sha256 `5c3d5e37…`）与旧 F 逐字节相同；本轮合并布局组 `03-group-layouts` 复跑 70/70 通过（exit 0，stderr 空）。
- **C5**：通过。`tests/fixed-layout-init.test.ts`（sha256 `d6c8aab7…`）与旧 F 逐字节相同，03 私有根守卫与清理顺序保持不变；本轮合并布局组 `03-group-layouts` 复跑 70/70 通过（exit 0，stderr 空）。
- **C6**：返修完成，待独立复审。首轮候选 F 经 Grok 4.7 独立审计判定 C6 **部分满足**并开出两项 P2（AUD-01/AUD-02，指明上轮回执中“C6 通过/遮蔽已修复”的表述不成立，两处或正则仍被前置分支掩盖）。本轮 R1 仅修改 `tests/fixed-layout-custody.test.ts`（最终 182205 B，sha256 `ae55519a33caaa46f9b8793ebc02e7a6bd8c5a08cce401d21ca5ff91e3700425`）：
  1. 在 `VPRIME_VERIFIER_SCRIPT`（`:1005`）中对输入读取显式区分 `ENOENT`（`input-missing:<name>`）与 `EACCES`/`EPERM`（`input-unreadable:<name>`），其它错误原样抛出不吞，改字节仍检查 `input-sha-mismatch:<name>`。
  2. AUD-01（`:1043`）：保留 `:1042` 专用 `cwd-mismatch` 负例，将 `:1043` 改为 `runVPrimeVerifier(FIXTURE_03.path, FIXTURE_03.path, vp.expected)` 并仅断言 `/root-mismatch/`。
  3. AUD-02（`:1172-1197`）：保留七项换字节 `input-sha-mismatch:<name>` 断言；在 `inp-omit` 副本上重建干净 `J″→S″`（省略输入 0 并同步更新 `parentCommit`/`parentTree`/`setupCommit`/`setupTree`）并仅断言 `input-missing:<name>`。
  先红 `01-red-custody-aud01-aud02`（exit 1，25/27 pass，AUD-01 实报 `cwd-mismatch`，AUD-02 实报 `tracked-worktree-dirty`），修复后 `02-green-custody`（exit 0，27/27 pass，stderr 空）。无真实签发效力声明不变。
- **C7**：通过。`tests/managed-job-cli.test.ts`（sha256 `b7220848…`）与旧 F 逐字节相同；本轮管理组 `03-group-managed` 复跑 59/59 通过（exit 0，stderr 空）。
- **C8**：通过。隔离环境无 `PF_LAYOUT_*`、无共享配置与旧夹具依赖，未删减/跳过/放宽任何测试或修改脚本：`verify/repo` 全量 `03-full-npm-run-check`（1493/1493，exit 0，stderr 空，`duration_ms` 189697.295042）、`03-typecheck`（exit 0，stderr 空）、`03-docs-check`（exit 0，stderr 空）。D2 独立干净克隆（`R/builder-work/clean-clone-d2`，`--no-local --no-hardlinks`，无 remote/alternates，复制独立 `node_modules` 共检查 725 个普通文件、0 硬链接）执行 `npm run check`（`05-clean-npm-run-check`）exit 0，**1493/1493 pass、0 fail/cancelled/skipped/todo、stderr 空**（`duration_ms` 196338.122208，wall 198.899s）；`05-clean-docs-check` exit 0、stderr 空；工作区洁净且 `git diff --check` exit 0。
- **C9**：通过（待 F2 后终检日志）。`docs/engineering/evidence/PF-CI-REPAIR-01/manifest.json`（1602 B，sha256 `c90727c3ed8ff4a000d207140a8a2a4418cf2f346f4bc94c8b371169ae107425`）恰含 6 个受测文件与 `verification.md`（排除自身与本回执），`04-manifest-verify` 与任务包 `self_check` #13（`04-selfcheck-13-manifest`）均 exit 0，8 组负例（漏项/多项/重复/改字节/穿越/绝对越界/符号链接/证据目录额外文件）全部拒绝（`04-manifest-negatives` exit 0）。`S..D2` 恰 6 M + 2 A、`git diff --check S D2` exit 0；`D2..F2` 仅新增本回执，`verified_against` 为 D2 全值 `4a1a6b8bc9e9ffa70ec8a5c9046d9fbcf1060d93`。F2 提交后显式 `--base=S` 的 `check-return` 终检结果由仓外 `R/builder-logs/05-check-return.*` 承载。

## 验证证据

原始 R1 日志均位于仓外 `/private/tmp/pf-ci-repair.2ittb1/rework-r1/builder-logs/`：

1. **R1 先红再绿与 `verify/repo` 验证**（由 R1 首呼 `66addb5d-9cbf-4501-8940-2b66eec9bb6d` 完成，接续只读核对，未覆盖或重跑）：
   - `01-red-custody-aud01-aud02.stdout`：exit **1**，27 tests / 25 pass / **2 fail**（`duration_ms` 3646.646458），stderr 0 B，sha256 `1d53bc16e331fcdfcad58714fab03ccd3fd91cdcb5e18da56e0ced3e27c3810d`（AUD-01 实报 `cwd-mismatch`，AUD-02 实报 `tracked-worktree-dirty`）。
   - `02-diff-custody-vs-old-f.patch`：4443 B，sha256 `8c14271781c6c6a7c26f5c604b769000a8b1205f30deb38003857f6a99891d2a`（相对旧 F 仅 3 hunk）。
   - `02-green-custody.stdout`：exit **0**，27/27 pass（`duration_ms` 4818.534625），stderr 0 B，sha256 `f87f82ea96054288849feb484defedb13831182339f868f3d94b770e66255f62`。
   - `03-no-pf-env.stdout`：exit **0**，stderr 0 B。
   - `03-group-archive.stdout`：exit **0**，25/25 pass（`duration_ms` 33616.36125），stderr 0 B，sha256 `229ff7784e1e632829142ec2dec76695130640f3134ea6421bd05c7c528587c4`。
   - `03-group-layouts.stdout`：exit **0**，70/70 pass（`duration_ms` 62746.977708），stderr 0 B，sha256 `d276359cf4c602b0d88dec7f5aa067646637410f55c5c4b54d4418c60c2afa28`。
   - `03-group-managed.stdout`：exit **0**，59/59 pass（`duration_ms` 25088.443125），stderr 0 B，sha256 `c99f7046a3d2bae496d546d8ac8f3d6844aa879c3d35ec5c243fb34ccc2021cd`。
   - `03-typecheck.stdout`：exit **0**，stderr 0 B，sha256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`。
   - `03-docs-check.stdout`：exit **0**，stderr 0 B，sha256 `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880`。
   - `03-full-npm-run-check.stdout`：exit **0**，**1493/1493 pass**，0 fail/cancelled/skipped/todo（`duration_ms` 189697.295042），stderr 0 B，sha256 `2bbb0963879fe6486bb7bab2afd70fcad1974d8d02562847ec8d952390cef55b`。
   - `03-v-diff-check.stdout` / `03-v-status.stdout`：均 exit **0**，stderr 0 B；`verify/repo` 仅六个受测文件 `M`、无 untracked。
2. **清单与 D2 提交**（由接续会话 `1e8ceb0b-015d-403b-b8a8-35f03145bc40` 完成）：
   - `docs/engineering/evidence/PF-CI-REPAIR-01/verification.md`：14380 B，sha256 `56cba901ecb2d4ac773572492a82068708b5717433c4fda374f38a6afed077bc`。
   - `docs/engineering/evidence/PF-CI-REPAIR-01/manifest.json`：1602 B，sha256 `c90727c3ed8ff4a000d207140a8a2a4418cf2f346f4bc94c8b371169ae107425`。
   - `04-manifest-verify.stdout`：exit **0**，sha256 `7f6eadf44c4bbc062f9cffada2d5ad75b3277e9fa8c38796299a54a52d671ed5`。
   - `04-selfcheck-13-manifest.stdout`：exit **0**，stderr 0 B。
   - `04-manifest-negatives.stdout`：exit **0**，positive=0，8 负例全部拒绝，sha256 `942fb2f4b01a93e167bef11697d457a475268f2a2706e8ff2e0f52e398558864`。
   - `D2`：`4a1a6b8bc9e9ffa70ec8a5c9046d9fbcf1060d93`（tree `dc2ea15c6da2f76176275b7c0c4bbdb017b2e6a0`，单父 `S=f08b1a53f00d38b1a5574c6e36484ebc538a1ece`）；`04-d2-commit.meta.json`。
3. **D2 干净克隆验证**（`R/builder-work/clean-clone-d2`，离线无 remote/alternates，独立 `cp -R` `node_modules` 共 725 个普通文件 `nlink=1`）：
   - `05-clean-clone-create` / `05-clean-remote-rm` / `05-clean-checkout-d2` / `05-clean-no-pf-env`：均 exit **0**。
   - `05-clean-npm-run-check.stdout`：exit **0**，**1493/1493 pass**，0 fail/cancelled/skipped/todo（`duration_ms` 196338.122208，wall 198.899s），stderr 0 B，sha256 `676213b352469ef87560f384b2cd3be79954f21e83528357ec3b4d36af3ede24`。
   - `05-clean-docs-check.stdout`：exit **0**，stderr 0 B，sha256 `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880`。
   - `05-clean-git-status` / `05-clean-git-diff-check`：均 exit **0**，工作区洁净；`new_pf_tmp_residue` 为 `[]`。
   - 汇总记录：`05-clean-summary.json`。
4. **上轮历史证据（只读引用，不冒充本轮）**：
   - 首轮 Grok 4.7 审计报告：`/private/tmp/pf-ci-repair.2ittb1/grok-audit/PF-CI-REPAIR-01-AUD.unsigned.md`（sha256 `11a64934b9a75a18bafc5864afc6d2ea444c7e0975d5bd067198511581722bd0`，CHANGES_REQUESTED）。
   - Lead 处置：`/private/tmp/pf-ci-repair.2ittb1/lead/LEAD-AUDIT-DISPOSITION-CI.md`（sha256 `52e57f65eaf7eef76abf8ad5eb182ac1d39159f2a08d27b5e7963dd76d380ee9`）。
   - 原首轮候选 F：`b2c4f70b9b5ea139d4e19a0c8a8d43cae19bca71`（保留在原交付仓 `/private/tmp/pf-ci-repair.2ittb1/repo` 未改）。

## 未验证

- 独立复审（Grok 4.7）与 lead 正式裁决尚未执行，不由本 builder 代理或预判。
- F2 提交后显式 `--base=S` 的 `check-return` 终检结果保存在仓外 `R/builder-logs/05-check-return.*`，未回填至已提交回执。
- `VPRIME_VERIFIER_SCRIPT` 新增的 `input-unreadable:`（`EACCES`/`EPERM`）分支未另建独立权限拒绝夹具用例（AUD-02 目标漏件分支 `input-missing:` 已独立先红再绿覆盖）。
- 外部 R1 签发 JSON 明确无密码学签名，仅为程序性签发，原件与交付仓同处 `/private/tmp` 隔离尝试下。
- 本机外层沙箱禁用 PTY（`run_command` 失败），所有命令经由 `run_workflow` Python `subprocess.run` 执行；未在带交互 PTY 终端的外部环境或其他 OS / Node 版本复跑。
- `R/verify-env/tmp` 存在 770 个既有测试套件残留目录（`flow-cr`、`flow-gate`、`flow-lesson`、`flow-run`、`pf-c2` 等前缀），`pf-layout`/`pf-archive` 前缀残留为 `[]`。

## 自决记录

- R1 首呼会话 `66addb5d-9cbf-4501-8940-2b66eec9bb6d` 在后台 workflow 刚结束时因单轮退出而未完成写证据/提交/克隆/报告；接续会话 `1e8ceb0b-015d-403b-b8a8-35f03145bc40` 按要求只读复核已有有效 R1 日志并保留原件，未重跑或覆盖已有日志，并补完后续所有步骤。
- R1 修复严格限定在 `tests/fixed-layout-custody.test.ts` 的 3 处 hunk，未触及产品 `src/` 或其余五份受测文件，未删除/跳过/放宽任何断言。
- 为使 D2 干净克隆验证结论先于回执落地，先提交 D2 并完成 `clean-clone-d2` 全量验证，再写本回执并提交 F2。

## 需要人工复核

- Grok 4.7 复审需核对 `02-diff-custody-vs-old-f.patch` 确认 AUD-01 与 AUD-02 均已独立命中目标分支（无前置分支掩盖）且未放宽其它断言。
- 复审需核对 `01-red-custody-aud01-aud02.stdout` 确认两处先红分别为 `cwd-mismatch` 与 `tracked-worktree-dirty`，以及 `02-green-custody.stdout` 为 27/27 pass。
- 复审需核对其余五份受测文件与旧 F 逐字节一致、`S..D2` 恰 6 M + 2 A、`D2..F2` 恰 1 A 回执、以及 `manifest.json` 7 项与 8 负例。
- 复审需核对原交付仓、原 verify、grok-audit、originals、旧 builder-logs 与主仓均未被改动。

## 经验系统交付检查

- 三源检索结论沿用任务包与 lead 提供的检索记录：合并 `entries=[]`；`operator.state=ok`（库条数 7，无命中）；`project` 无命中；`kit.state=unavailable`（`06-通用经验` 目录不存在，未能检索）。
- 本次任务包无注入候选经验项，故无采纳或拒绝项。
- 新增经验：无新增。

## 本次发现

- AUD-01（P2，已在本 R1 返修中关闭，待复审）：`tests/fixed-layout-custody.test.ts:1043` 原或正则被前置 `cwd-mismatch` 掩盖，已改为同一非 `V′` 目录作 `cwd`/`expectedRoot` 并只断言 `/root-mismatch/`。
- AUD-02（P2，已在本 R1 返修中关闭，待复审）：`tests/fixed-layout-custody.test.ts:1172-1174` 原或正则被前置 `tracked-worktree-dirty` 掩盖，已构造干净 `J″→S″` 漏来源提交并显式检出 `input-missing:<name>`。

## 需要决定

- needs: lead
- blocking: false
- question: PF-CI-REPAIR-01 R1 返修已完成 D2/F2 提交、`clean-clone-d2` 全量验证与 `manifest.json` 校验，是否复核后派发 Grok 4.7 独立复审？
- options: 复核后派发 Grok 4.7 独立复审；退回补充证据
- recommendation: 复核本回执及仓外 R1 日志后派发 Grok 4.7 独立只读复审，复审结论由 Grok 与 lead 另行裁决。
- consequence: 未经独立复审与 lead 裁决前，本分支保持隔离候选状态，不执行 gate、合入、发布或 E1 开工。
