---
title: "交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02 · 双席返修二轮：fixed-layout C7 归档缓冲上限修复（F3）与最终树外置全量证明（F4）"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dual-seat-rework-02
last_verified: 2026-12-23
verified_against: ecd7fc991489bb5c038239d8ee83f00eb83bc52d
---

# 交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02

## 一句话结果

仅做 F3/F4 最小修复：`tests/fixed-layout.test.ts` C7 archive `maxBuffer` 64MiB→256MiB（断言/负例全保留），并按 S3b 扩权同步 `tests/fixed-layout-custody.test.ts:748` 冻结摘要为实测 `d6b24a…`；真实先红（fixed-layout exit1 9/8/1 ENOBUFS；custody exit1 27/25/2 摘要 drift）→后绿（fixed-layout 9/9 exit0、custody 27/27 exit0）、6 文件定向 148/148 exit0、typecheck/docs:check/task validate exit0；提交前快照与提交后最终树外置证明分离（D3 内不预称 post-commit 通过），交 READY_FOR_REVIEW 待独立复审，不称 ACCEPTED。

## 变更文件

- `tests/fixed-layout.test.ts`
- `tests/fixed-layout-custody.test.ts`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/BLOCKED-scope-custody-digest.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C1-baseline-commit-scope.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C2-f3-buffer-fix.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C3-red-green-and-targeted.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C4-f4-correction-and-history.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C5-postcommit-exclusive-full-check.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C6-scope-receipt-delivery.md`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/archive-size-s3.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/archive-size-s3.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/docs-check-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/docs-check-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/docs-check.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/docs-check.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/post-fix-green-custody.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/post-fix-green-custody.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/post-fix-green-fixed-layout-v2.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/post-fix-green-fixed-layout-v2.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/post-fix-green-fixed-layout.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/post-fix-green-fixed-layout.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/pre-fix-custody-red.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/pre-fix-custody-red.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/pre-fix-red-fixed-layout.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/pre-fix-red-fixed-layout.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-full-check-exclusive.process-sampling.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-full-check-exclusive.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-full-check-exclusive.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-full-check-final-pre-procs.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-full-check-final-pre-procs.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-full-check-final.process-sampling.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-full-check-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-full-check-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-pre-procs.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/precommit-pre-procs.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/receipt-helper-check-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/receipt-helper-check-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/targeted-6-files-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/targeted-6-files-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/targeted-6-files.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/targeted-6-files.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/task-validate-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/task-validate-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/task-validate.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/task-validate.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/typecheck-final.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/typecheck-final.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/typecheck.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/typecheck.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/archive-size-s3.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/docs-check-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/docs-check.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/post-fix-green-custody.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/post-fix-green-fixed-layout-v2.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/post-fix-green-fixed-layout.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/pre-fix-custody-red.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/pre-fix-red-fixed-layout.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/precommit-full-check-exclusive.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/precommit-full-check-final-pre-procs.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/precommit-full-check-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/precommit-pre-procs.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/receipt-helper-check-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/targeted-6-files-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/targeted-6-files.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/task-validate-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/task-validate.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/typecheck-final.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/typecheck.json`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/check-return-precommit.stderr.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/logs/check-return-precommit.stdout.log`
- `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/manifests/check-return-precommit.json`
- `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | 从新冻结 S3b=`ecd7fc991489bb5c038239d8ee83f00eb83bc52d`（父旧 S3=`5667bda...`，D2=`85be212...`、D0=`7ecb548...` 为祖先）施工；原分支 `pf-dual-seat-workflow-01` 仍指 D0、D2/D0/旧证据/main 未改；唯一交付提交 D3 父=S3b，提交后 clean；`C1-baseline-commit-scope.md`；旧 BLOCKED 记录保留 |
| C2 | 满足 | `tests/fixed-layout.test.ts:935-937` 仅 maxBuffer 64*1024*1024→256*1024*1024（+2 行注释），未删弱任何断言/slice/负例；`tests/fixed-layout-custody.test.ts:748` 仅同步 `MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']`=实测 `d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153`，校验强度不变；`C2-f3-buffer-fix.md` |
| C3 | 满足 | 真实红：pre-fix-red-fixed-layout exit1 9/8/1 4523ms ENOBUFS、pre-fix-custody-red exit1 27/25/2 1499ms 摘要 drift；真绿：post-fix-green-fixed-layout-v2 exit0 9/9 12646ms、post-fix-green-custody exit0 27/27 5383ms、targeted-6-files-final exit0 148/148 35268ms、typecheck-final exit0 811ms、docs-check-final exit0 164ms；旧 precommit-full-check-exclusive exit1 2503/2501/2 保留；`C3-red-green-and-targeted.md` |
| C4 | 满足 | `C4-f4-correction-and-history.md` 更正 F4：旧 full-check-exclusive-final（12:21:12Z–12:26:38Z exit0 2503/2503）早于 D2 提交 12:28:56Z，只是提交前快照；D2 最终树实测 exit1 2503/2502/1 C7 ENOBUFS archive 68,331,520 B，旧失败事实保留；本轮采用提交前快照入 D3 + 提交后外置证明，D3 提交时不预称 post-commit 通过 |
| C5 | 满足（D3 内仅记提交前快照；提交后外置验证待 lead/audit 核对） | 外置目录固定 `/Applications/My_everything/dsh/project-flow/.scratch/next-phase-20261222/rework-02-postcommit/`；D3 内 C5 只记 precommit-full-check-final 提交前快照（见 C5/验证证据），post-commit 结果由 D3 提交后独占实跑写入外置 manifest 并回报 lead；不在 D3 内预称 post-commit 已通过 |
| C6 | 满足 | 写集仅 allowed_paths 四项；`git diff --check S3b D3` exit0，无 src/旧证据/配置/依赖/符号链接/二进制；十节回执 READY_FOR_REVIEW；task validate exit0 errors[]；receipt-helper/check-return 实跑记录见验证证据与 `C6-scope-receipt-delivery.md` |

## 验证证据

- C3 红→绿：`node --test tests/fixed-layout.test.ts` 在未修 S3 上 exit 1（tests 9/pass 8/fail 1，C7 :935 `spawnSync git ENOBUFS`，S3 archive 68,464,640 B > 64MiB）；修复后 `post-fix-green-fixed-layout-v2` exit 0（9/9/0 fail，12646ms）。`pre-fix-custody-red`（旧摘要）exit 1（27/25/2，:917/:1132 drift）→`post-fix-green-custody` exit 0（27/27，5383ms）；`shasum -a 256 tests/fixed-layout.test.ts`=`d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153`。
- 定向 6 文件：`node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts` → exit 0，tests 148/pass 148/fail 0/cancelled 0/skipped 0/todo 0，duration 35268ms。
- `npm run typecheck` → exit 0（811ms）；`npm run docs:check` → exit 0（164ms，启动包 v4.6/工具 0.1.0）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --json` → exit 0，`ok:true`，`errors:[]`，`warnings:[]`（214ms）。
- 提交前独占全量快照 `precommit-full-check-final`：`npm run check` → **exit 0**，tests 2503/pass 2503/fail 0/cancelled 0/skipped 0/todo 0，duration 350027ms；前置采样 0 并发 PF check、运行中采样 1460 行仅本任务进程；stdout 308663 B sha256 `5e53b2bab4fad01810a4ba65006a74d76e7568377f201162fe989ca045907809`。**仅为提交前快照，不当作提交后最终树绿证**；原合同范围下 `precommit-full-check-exclusive` exit1（2503/2501/2）保留。
- `receipt-helper check`：`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md --json` → **exit 0**，`ok:true`、`findings:[]`（90ms，机械 preflight；`manifests/receipt-helper-check-final.json`，stdout sha256 `b96b2a90ad9b21d804e343333cad86b3a694ba049ac1f44783f5665861354b06`）。
- `check-return --base=ecd7fc991489bb5c038239d8ee83f00eb83bc52d`（S3b）：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md --base=ecd7fc991489bb5c038239d8ee83f00eb83bc52d --json` → **exit 0**，`ok:true`，`errors:0`，`warnings:1`；唯一 warning 为 CR-12 “declared in ## 变更文件 but not actually changed: 交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md”（check-return 的 readActualChangedPaths 规则本身把 receipt 从 actual diff 排除，自列回执会触发该 warning，非 error，按任务书如实记录）；manifest `manifests/check-return-precommit.json`，原始 stdout/stderr `logs/check-return-precommit.*.log`；在 receipt 更新并声明其日志后同 id 重跑覆盖为最终记录（exit0/errors0/warnings1；日志 bytes/sha256 以最终 manifest 为准）。
- 提交后最终树：由 lead 指示在 D3 clean tree 上独占实跑 `npm run check` 并写入仓库外忽略路径 `.scratch/next-phase-20261222/rework-02-postcommit/manifest.json`；本回执在提交时不预称其结果。
- 每命令真实 argv/cwd/exit/计数/duration/日志路径与 sha256 见 `C3-red-green-and-targeted.md`、`manifests/*.json` 与 `logs/`。

## 未验证

- 提交后 D3 最终树独占全量 `npm run check` 与 fixed-layout/custody 复跑尚未在 D3 提交时执行（按可分离口径外置到 `.scratch/next-phase-20261222/rework-02-postcommit/`，由 lead/复审读取最终 manifest；本回执不预称通过）。
- 真实模型、网络、宿主、OS 沙箱、身份签名、多用户并发与 `flow run --managed` 独立路径仍未验证（本包不触及这些范围）。
- 未做独立审计/gate/merge/push；只交 READY_FOR_REVIEW，独立复审由 lead 派 `PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD`。

## 自决记录

- 决策：只把 `tests/fixed-layout.test.ts` C7 archive `maxBuffer` 提到 256MiB（>=256MiB 合同），保留所有断言/负例/字节级比对；不改 `cat-file --batch` 128MiB（当前未触顶）。理由：最小安全修复、避免绕开 archive 输出语义。影响：C7 在更大归档下不再 ENOBUFS，验证强度不变。
- 决策：`tests/fixed-layout-custody.test.ts` 仅同步 :748 一个静态摘要常量（不动态刷新、不改 HISTORICAL 常量或其它断言）。理由：S3b 扩权明确仅允许 :748；保持摘要冻结校验强度。影响：:917/:1132 摘要校验继续按新字节真实比对。
- 决策：原合同无法改 custody 时立即停报 BLOCKED 并保留全部失败日志/证据；获 S3b 扩权后继续而不丢弃旧修改或旧失败记录。理由：红线要求不擅自扩写、不隐藏失败历史。影响：`BLOCKED-scope-custody-digest.md` 与 `precommit-full-check-exclusive` 旧失败保留，C2/C4 说明已解决。
- 决策：采用提交前快照入 D3 + 提交后最终树验证外置的可分离口径，D3 内不预称 post-commit 通过。理由：任务 C5/F4 要求最终提交树验证不可自指且必须诚实。影响：最终验证结果以仓库外 manifest 为准并回报 lead。
- 决策：日志规范化仅去行尾空白与末尾空行并同步 manifest bytes/sha256，保留所有失败/红态内容与语义文件名。理由：git diff --check 0 且 F2 元数据自洽。影响：可复跑、可对账，无内容删除。

## 需要人工复核

- 请 lead/独立 auditor 重点复核：`tests/fixed-layout.test.ts` 仅 C7 buffer 修改且全部断言/负例不变；`tests/fixed-layout-custody.test.ts:748` 仅一个摘要常量更新且等于最终测试 sha256；`git diff S3b D3` 写集最小；C4 对 F4 的更正是否诚实、是否区分提交前快照与提交后外置证明。
- 请裁决/核对外置 post-commit 最终树证明（`.scratch/next-phase-20261222/rework-02-postcommit/manifest.json` 等），确认 D3 clean 树上独占全量真实 exit0 且无并发；本回执本身不预称该结果。
- 未验证：真实模型/网络/宿主/OS 沙箱/身份签名/多用户并发/`flow run --managed` 独立路径。

## 需要决定

无

## 经验系统交付检查

- 任务书检索记录：operator.state=ok（entries=12），kit.state=unavailable（通用目录不存在，未检索，不称无匹配）；测试/门禁/证据 tag 命中 OP-003/006/008/009/012 与 L-001。
- 采纳 OP-008：全量门禁独占并采样进程，区分提交前快照与提交后最终树外置证明；旧失败/中断/并发核对记录保留。采纳 L-001：同一契约在 fixed-layout 单跑、custody 摘要回归、6 个 F1/路由定向与全量 check 多入口一致验证。
- 拒绝 OP-003（不改 linked worktree hooks）、OP-006（不改 doc_impact 合同/无文档更新）、OP-009（不涉及临时锁/封存实现）、OP-012（不涉及预算 reserve/begin）。
- 新增经验：无新增（未写 GEN-*；不写 docs/kit/经验台账）。`## 本次发现` 写无新增。

## 本次发现

无新增