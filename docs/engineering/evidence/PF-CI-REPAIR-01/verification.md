---
title: PF-CI-REPAIR-01 验证证据（R1 返修）
doc_type: verification_evidence
status: READY_FOR_REVIEW
owner: Helium builder (agy CLI, R1 rework)
last_verified: 2026-12-19
---

# PF-CI-REPAIR-01 验证证据（R1 返修）

> 状态说明：首轮候选 `F=b2c4f70b9b5ea139d4e19a0c8a8d43cae19bca71`（内容提交 `D=d3023e9c7bdfcdb6be642753a3a4d08c35042379`）经 Grok 4.7 独立只读审计给出 **CHANGES_REQUESTED**（无 P0/P1，两项 P2：AUD-01 / AUD-02）。本文件为 R1 单点返修（仅关闭 AUD-01 / AUD-02）的当前验证证据，**待 lead 复核与独立复审（Grok 4.7）**；不是正式验收、gate、合入、发布或 E1 授权。

## 一、执行身份与隔离环境

- 执行席：唯一 builder（`Helium builder`，`agy CLI`，外层模型设置 `Gemini Helium (High)`）。
  - R1 首呼会话 ID：`66addb5d-9cbf-4501-8940-2b66eec9bb6d`（已完成全部 R1 先红再绿、分组、`typecheck`、`docs:check` 与 `verify/repo` 全量 `npm run check` 并留下原始日志；CLI 在后台 workflow 刚结束时提前退出，未写证据/提交/克隆/报告）。
  - R1 接续会话 ID：`1e8ceb0b-015d-403b-b8a8-35f03145bc40`（只读复核已有 R1 日志与补丁、撰写本证据与清单、提交 D2、执行 D2 干净克隆验证、撰写回执并提交 F2、执行 `check-return`、产出收尾报告；未重跑或覆盖已有效的 R1 测试日志）。
  - 上轮/历史首轮会话 ID：`226a0152-7eae-4fa5-82c8-8a5e2085faa3`（产出旧候选 `D`/`F`，原交付仓保留不改）。
- 执行通道：`run_command` 在本机沙箱报 `failed to create PTY: operation not permitted`，按签发授权统一通过 `run_workflow` 的 Python `subprocess.run` 同步执行命令、测试与本地 Git 操作。
- 隔离工作根 R：`/private/tmp/pf-ci-repair.2ittb1/rework-r1`。
  - 交付仓：`R/repo`（分支 `repair/pf-ci-repair-01-rework`，起始基线 `S=f08b1a53f00d38b1a5574c6e36484ebc538a1ece`，tree `4bc3fed228e81f865ad72f95bb413628f796ae20`，父 `I=ed11982f46e3ae92cb749dbf67a728ed01fcfa16`，无 remote）。
  - 验证仓：`R/verify/repo`（detached `S`，独立 `--no-local --no-hardlinks` clone，无 remote/alternates，独立复制 `node_modules` 采样 `nlink=1`）。
  - 隔离环境：`R/verify-env`（`HOME`、`FLOW_HOME`、`XDG_CACHE_HOME`、`XDG_CONFIG_HOME`、`XDG_DATA_HOME`、`npm_config_cache`、`TMPDIR` 全部隔离；`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=.../empty.gitconfig`、`GIT_TERMINAL_PROMPT=0`、`LANG=C.UTF-8`、`npm_config_offline=true`；清除 `PF_LAYOUT_*`、`PF_CI_BASE`、`NODE_OPTIONS`、`NO_COLOR`、`FORCE_COLOR`、`NODE_DISABLE_COLORS` 与所有 proxy 变量）。
- 运行时版本：`node v24.14.1`、`git version 2.34.0`、`npm 11.11.0`。

## 二、首轮审计处置与 R1 签发依据（历史背景）

- 外部 R1 签发：`/private/tmp/pf-ci-repair.2ittb1/rework-r1/ISSUANCE-PF-CI-REPAIR-01-R1.json`（`issuanceId=PF-CI-REPAIR-01-R1-v1-f08b1a53`，`issuedAt=2026-12-19T14:39:30Z`，`validUntil=2026-12-20T14:39:30Z`，`revocation.state=not-revoked`，sha256 `ef4ce1c0d8cb7fc7e61a9446ccd6b60c0d9f1bdafad4ce946aff73e0fa3d2d7b`；程序性签发，无密码学签名）。
- Grok 4.7 首轮独立只读审计：`/private/tmp/pf-ci-repair.2ittb1/grok-audit/PF-CI-REPAIR-01-AUD.unsigned.md`（21380 B，sha256 `11a64934b9a75a18bafc5864afc6d2ea444c7e0975d5bd067198511581722bd0`），结论 **CHANGES_REQUESTED**；C1–C5、C7–C9 满足，C6 部分满足；无 P0/P1，仅两项 P2：
  - **AUD-01（P2）**：`tests/fixed-layout-custody.test.ts:1043` 原调用 `runVPrimeVerifier(vp.id.path, FIXTURE_03.path, vp.expected)` 断言 `/cwd-mismatch|root-mismatch/`，因 `cwd !== expectedRoot` 先报 `cwd-mismatch`，`root-mismatch` 分支未被单独触发。
  - **AUD-02（P2）**：`tests/fixed-layout-custody.test.ts:1172-1174` 原在工作树删去来源不提交，断言 `/tracked-worktree-dirty|input-sha-mismatch/`，因工作树脏先报 `tracked-worktree-dirty`，输入检查分支未被单独触发。
- Lead 处置：`/private/tmp/pf-ci-repair.2ittb1/lead/LEAD-AUDIT-DISPOSITION-CI.md`（2262 B，sha256 `52e57f65eaf7eef76abf8ad5eb182ac1d39159f2a08d27b5e7963dd76d380ee9`），要求不改产品 `src/`、不改写旧 `F`、仅单点关闭 AUD-01/AUD-02 后复审。
- 旧候选保留不改：原交付仓 `/private/tmp/pf-ci-repair.2ittb1/repo` HEAD 仍为 `F=b2c4f70b9b5ea139d4e19a0c8a8d43cae19bca71` 且工作树洁净。
- 包书原字节核对（`R/repo` 与 `/private/tmp/pf-ci-repair.2ittb1/originals/` 逐字节一致）：
  - `docs/engineering/tasks/PF-CI-REPAIR-01.task.json`：28626 B，sha256 `2797a1792a2b121a79eb4bcc99b693b0bcf3207bd01e73ea923d4e6cc3f57dc9`。
  - `docs/engineering/tasks/任务书-PF-CI-REPAIR-01.md`：21482 B，sha256 `19689dff779e456364c6238661b29492f2984a66c0b041c7ae85bf897041df6c`。

## 三、上轮历史基线与首轮修复摘要（标为历史，不冒充本轮）

> 以下条目引自上轮 `/private/tmp/pf-ci-repair.2ittb1/builder-logs/` 与首轮审计报告，仅为前置历史参考，不得当作本轮 R1 复跑日志：

- 历史 I（`12-plain-npm-run-check.stdout`）：1459 tests / 1432 pass / 27 fail，exit 1（当时 `TMPDIR` 含符号链接别名，归档 13 例并入失败）。
- 上轮未改 S 验证副本首败（`02-red-plain-npm-run-check.stdout`）：1459 tests / 1445 pass / 14 fail，exit 1（03 11 例、02 文件装载失败 1 例、01 C7 1 例、M1 1 例）；定向首败 `02-red-archive-restore-alias`（13 fail）、`02-red-fixed-layout-group`（37 tests / 13 fail）、`02-red-managed-job-cli`（25 tests / 1 fail）、`03-red-archive-alias-new-test`（1 fail）。
- 上轮 `04-green-fixed-layout-03`（25/27 pass，exit 1）曾修掉 `index-dirty` 与 `inp-0..6` 的 `added-paths-mismatch` 两处遮蔽，但未触及 `:1043` 与 `:1172-1174`；后者由 Grok 4.7 首审作为 AUD-01/AUD-02 检出，因此上轮回执中“C6 通过 / 遮蔽已修复”的笼统表述不成立，现由本 R1 证据更正。
- 本轮未修改其余 5 个受测文件；它们与旧 F 逐字节相同（见第六节）。

## 四、R1 单点修复（仅 `tests/fixed-layout-custody.test.ts`）

对比旧 F（补丁记录：`R/builder-logs/02-diff-custody-vs-old-f.patch`，4443 B，sha256 `8c14271781c6c6a7c26f5c604b769000a8b1205f30deb38003857f6a99891d2a`），仅 3 处 hunk，未删减/跳过/放宽任何既有断言：

1. **`VPRIME_VERIFIER_SCRIPT`（`:1005`）**：读取七项输入文件时捕获文件系统错误，`ENOENT` 报 `assert.fail('input-missing:' + row.name)`，`EACCES`/`EPERM` 报 `assert.fail('input-unreadable:' + row.name)`，其余错误原样 `throw err` 不吞；正常读取后仍校验 `input-sha-mismatch:<name>`。
2. **AUD-01（`:1043`）**：保留 `:1042` 的专用 `cwd-mismatch` 负例（`runVPrimeVerifier(FIXTURE_03.path, vp.id.path, vp.expected)` -> `/cwd-mismatch/`）；将 `:1043` 改为 `runVPrimeVerifier(FIXTURE_03.path, FIXTURE_03.path, vp.expected)`，让 `cwd` 与 `expectedRoot` 同为非 `V′` 目录 `FIXTURE_03.path` 而 `expected.root` 仍为 `vp.id.path`，只断言 `/root-mismatch/`。
3. **AUD-02（`:1172-1197`）**：保持七项换字节的干净 `J″→S″` 循环仍分别匹配 `input-sha-mismatch:<name>`；将 `inp-omit` 改为在克隆副本上 `git reset --hard vp.expected.parentCommit`、`git rm -- <omittedRow.name>`、`git commit --amend` 生成干净 `J″`，再写入历史 03 包书原字节并提交为干净 `S″`，更新 `parentCommit`、`parentTree`、`setupCommit`、`setupTree` 后调用 `runVPrimeVerifier(omitted.id.path, omitted.id.path, ...)`，断言 `omitRes.ok === false` 且仅匹配 `input-missing:<omittedRow.name>`。

## 五、R1 先红再绿与 `verify/repo` 最终验证

全部运行均在 `R/verify/repo`（detached `S`，仅六个受测文件 `M`）与隔离 env（无 `PF_LAYOUT_*`）下执行；原始日志在 `R/builder-logs/`：

### 先红（未改场景/验证器，仅将两处旧宽泛断言收窄）

- `01-red-custody-aud01-aud02`：`node --test tests/fixed-layout-custody.test.ts`，exit **1**，3.692s，stderr 0 B，27 tests / 25 pass / **2 fail** / 0 cancelled / 0 skipped / 0 todo（`duration_ms` 3646.646458）：
  - `:1043` 期望 `/root-mismatch/`，实际报错 `AssertionError [ERR_ASSERTION]: cwd-mismatch`（证实现有调用被前置 `cwd-mismatch` 分支掩盖）。
  - `:1174` 期望 `/input-missing:/`，实际报错 `AssertionError [ERR_ASSERTION]: tracked-worktree-dirty`（`D\tdocs/engineering/plans/PF-FIXED-LAYOUT.md`，证实现有用例被前置 `tracked-worktree-dirty` 分支掩盖）。

### 再绿（应用第四节修复后，custody 文件最终 sha `ae55519a…`）

- `02-green-custody`：`node --test tests/fixed-layout-custody.test.ts`，exit **0**，4.864s，stderr 0 B，27 tests / 27 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo（`duration_ms` 4818.534625）。
- `03-no-pf-env`：断言环境无 `PF_LAYOUT_*`，exit **0**，stderr 0 B。
- `03-group-archive`：`node --test tests/archive-restore.test.ts tests/archive-inventory.test.ts`，exit **0**，33.651s，stderr 0 B，**25/25 pass**（0 fail/cancelled/skipped/todo，`duration_ms` 33616.36125）。
- `03-group-layouts`：`node --test tests/fixed-layout.test.ts tests/fixed-layout-init.test.ts tests/fixed-layout-custody.test.ts`，exit **0**，62.788s，stderr 0 B，**70/70 pass**（0 fail/cancelled/skipped/todo，`duration_ms` 62746.977708）。
- `03-group-managed`：`node --test tests/managed-job-cli.test.ts tests/attempt-observation.test.ts tests/job-journal.test.ts`，exit **0**，25.127s，stderr 0 B，**59/59 pass**（0 fail/cancelled/skipped/todo，`duration_ms` 25088.443125）。
- `03-typecheck`：`npm run typecheck`，exit **0**，3.139s，stderr 0 B。
- `03-docs-check`：`npm run docs:check`，exit **0**，0.147s，stderr 0 B，`文档校验通过（启动包 v4.6，工具 0.1.0）。`。
- `03-full-npm-run-check`：`npm run check`，exit **0**，190.354s，stderr 0 B，**1493 tests / 1493 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo**（`duration_ms` 189697.295042）。
- `03-v-diff-check`：`git diff --check`，exit **0**，stderr 0 B。
- `03-v-status`：`git status --porcelain=v1 --untracked-files=all`，exit **0**，stderr 0 B，仅六个受测文件 `M`、无 untracked。

## 六、受测 6 文件最终指纹（D2 字节）

| 路径 | bytes | sha256 | 与旧 F 关系 |
|---|---:|---|---|
| `src/core/archive-restore.ts` | 68095 | `c38df0b2da61ceb1f07d80b9dfcb71d06cccf006f00531dd2091b5406ef9bdc5` | 逐字节相同 |
| `tests/archive-restore.test.ts` | 54688 | `c3e25b510248eb0da101e0f701f337221d36a2321c688e6de737a0ee5b3ca8e9` | 逐字节相同 |
| `tests/fixed-layout.test.ts` | 57319 | `5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898` | 逐字节相同 |
| `tests/fixed-layout-init.test.ts` | 138344 | `d6c8aab7520778dcafb80ed81d69d9a1d82823ba1a07bbe3b87090affcbc3365` | 逐字节相同 |
| `tests/fixed-layout-custody.test.ts` | 182205 | `ae55519a33caaa46f9b8793ebc02e7a6bd8c5a08cce401d21ca5ff91e3700425` | R1 修复（关闭 AUD-01/02） |
| `tests/managed-job-cli.test.ts` | 60976 | `b7220848da114fb77997d78dd8782582ec3a0e833ca73b68fad84be496ca541c` | 逐字节相同 |

（与 `R/verify/repo` 复核结果 6/6 逐字节一致。）

## 七、仓外 R1 原始日志（`/private/tmp/pf-ci-repair.2ittb1/rework-r1/builder-logs/`）

仓内证据目录仅保留本文件与 `manifest.json`；本轮原始日志全部存放在仓外：

| 日志 | exit | stdout bytes | stdout sha256 | stderr bytes |
|---|---:|---:|---|---:|
| `01-red-custody-aud01-aud02.stdout` | 1 | 51682 | `1d53bc16e331fcdfcad58714fab03ccd3fd91cdcb5e18da56e0ced3e27c3810d` | 0 |
| `02-diff-custody-vs-old-f.patch` | - | 4443 | `8c14271781c6c6a7c26f5c604b769000a8b1205f30deb38003857f6a99891d2a` | - |
| `02-green-custody.stdout` | 0 | 45335 | `f87f82ea96054288849feb484defedb13831182339f868f3d94b770e66255f62` | 0 |
| `03-no-pf-env.stdout` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | 0 |
| `03-group-archive.stdout` | 0 | 3369 | `229ff7784e1e632829142ec2dec76695130640f3134ea6421bd05c7c528587c4` | 0 |
| `03-group-layouts.stdout` | 0 | 50395 | `d276359cf4c602b0d88dec7f5aa067646637410f55c5c4b54d4418c60c2afa28` | 0 |
| `03-group-managed.stdout` | 0 | 6373 | `c99f7046a3d2bae496d546d8ac8f3d6844aa879c3d35ec5c243fb34ccc2021cd` | 0 |
| `03-typecheck.stdout` | 0 | 48 | `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024` | 0 |
| `03-docs-check.stdout` | 0 | 121 | `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880` | 0 |
| `03-full-npm-run-check.stdout` | 0 | 213645 | `2bbb0963879fe6486bb7bab2afd70fcad1974d8d02562847ec8d952390cef55b` | 0 |
| `03-v-diff-check.stdout` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | 0 |
| `03-v-status.stdout` | 0 | 200 | `8b6c55a7a66eadc6bb7d3cb07f58b078deee2382905a6c44cb1f6d6032e12ce9` | 0 |

## 八、后置产物说明、未验证与残余

- 本文件冻结于 D2 提交之前，不含未来 D2/F2 OID 与 `manifest.json` 自身哈希（避免循环依赖）。`manifest.json` 自身 sha256、8 类清单负例校验输出、D2 干净克隆（`R/builder-work/clean-clone-d2`）全量 `npm run check` 与 `docs:check`、以及 F2 上 `check-return --base=S --json` 结果，均由仓外日志、`R/builder-work/REWORK-REPORT.md` 与 F2 回执 `交付-PF-CI-REPAIR-01.md` 如实承载。
- 临时目录残余披露：`R/verify-env/tmp` 共有 770 个既有测试套件残留目录（主要前缀 `flow-cr` 135、`flow-gate` 78、`flow-lesson` 66、`flow-run` 60、`pf-c2` 49、`flow-doctor` 48、`flow-brief` 35、`flow-env` 24），`pf-layout`/`pf-archive` 前缀残留为 `[]`。
- 独立复审（Grok 4.7）与 lead 正式裁决尚未执行；本证据不构成正式验收、gate、合入或发布。
- 外部签发 JSON 明确无密码学签名，仅为程序性签发，原件与交付仓同处 `/private/tmp` 隔离尝试下。
- 本轮未在带交互 PTY 终端的外部环境或其他 OS / Node 版本上复跑。
- R1 `input-unreadable:` 分支已在 `VPRIME_VERIFIER_SCRIPT` 中为 `EACCES`/`EPERM` 显式编写，但未在独立用例中构造权限拒绝夹具（AUD-02 要求的漏件分支 `input-missing:` 已由干净 `J″→S″` 独立覆盖并实测先红再绿）。
