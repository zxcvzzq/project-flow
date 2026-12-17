---
title: 交付记录 · PF-ARCHIVE-INVENTORY-01
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: deveco-ds-flash
last_verified: 2026-12-18
verified_against: e4b0998625daea5b32e5a3fe52bf2b752ae2f5f4
---

# 交付记录：PF-ARCHIVE-INVENTORY-01 · 工作树清单与只读回收资格

## 一句话结果

在基线 `1a682b60a2e49841a7cb8d91f397b1dea0b154f6` 重建只读候选：`src/core/archive-inventory.ts` 从显式根盘点分支、worktree、合入关系、独有提交、未跟踪原件、在用会话与外部账本引用并分类 `keep / pending-archive / manual-review`；`scripts/archive-inventory.mjs` 为用户 CLI 入口，拒绝任何写/清理类参数；查询前后对 refs、index、worktree 状态做快照比对证明只读；不输出删除建议。正例、反例、路径逃逸与只读守卫测试 4/4 通过，类型检查 exit 0，全量套件真实结果为 36 个沙箱环境相关既有测试失败（未取得全绿，已保留原始日志并记为未验证）。

## 变更文件

- `src/core/archive-inventory.ts`
- `scripts/archive-inventory.mjs`
- `tests/archive-inventory.test.ts`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/positive.md`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/negative.md`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/scope.md`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/manifest.json`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/docs-check.json`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/env-control.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/guards.json`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/guards.stderr`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/negative.json`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/negative.stderr`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/npm-check.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/positive.json`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/positive.stderr`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/scope-d1-diff.txt`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/targeted-tests.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/typecheck.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/check-return.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/check-return.red.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/check-return.stderr`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 临时多 worktree 仓输出有独有提交、已合入、未跟踪原件及使用中的资源明细，关联对象 OID 和理由 | 达成（fixture 正例） | `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/positive.md`、`raw/positive.json`：root `.../repo`，`uniqueCommits[0].oid=17dacc7a7e60cb8609af818a548db0af185448e3`（subject `unique commit`，理由 `unique-commit-preserve`）；`mergedBranches` 含 `feature/merged` tip `a723bd40...`→`main@988e5ad...`；worktree 输出含 `wt-merged` `pending-archive`、`wt-active` `keep`（`in-use-session`，`activeSessionIds=[sess-active]`）、`wt-dirty` `manual-review`（`dirty-worktree`）；未跟踪原件 `.worktrees/wt-dirty/evidence.txt` size 19、sha256 `2f9e9a3c...`、blob OID `e73dda1b...`、理由 `untracked-original-preserve`；外部 ledger `L-wt-merged` 关联 artifact sha256 `2887510f...`、`usableExternalEvidence=true`；summary `total=16 keep=11 pending-archive=3 manual-review=2`。 |
| C2 无法确认使用者、缺外部证据、脏树、路径逃逸均不可建议删除；查询前后 refs、索引、工作树逐一相同 | 达成（fixture 反例与守卫） | `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/negative.md`、`raw/negative.json`、`raw/guards.json`、`raw/targeted-tests.log`：`archive/nouser`→`manual-review owner-unconfirmed`；`archive/noevidence` + `L-noevidence` 缺 artifact→`manual-review external-evidence-missing`、`usableExternalEvidence=false`、`artifactSha256=null`；`wt-dirty`→`manual-review dirty-worktree`，`wip/dirty`→`manual-review associated-worktree-dirty`，未跟踪 `evidence.txt` 仍 `keep` 保留；symlink `escape-link`→`manual-review path-escape` 且 `sha256=null`、`gitBlobOid=null`；ledger artifact `../../outside.txt` 与 session `../../outside.txt` 均 `manual-review path-escape`，`rejectedInputs` 记录逃逸且根外文件 SHA-256 前后同为 `80ab65d0...`；报告 `noDeletionRecommendation=true`、`guards.deletionRecommended=false`、`destructiveActions=[]`；查询前后 combined SHA-256 `9b1e...`（正例）/`f0c6...`（反例）各自相同，`readOnlyCheck.unchanged=true`，refs/worktree-list/index/worktree 共 10/12 个 check 全 `equal=true`，`diffs=[]`；写/清理参数 `--out/--write/--fix/--prune/--delete` 全部 exit 2 且不创建文件。 |
| C3 实际 diff 属于本包冻结写集；提交回执列 C1/C2 的命令、退出码、原件与未验证，提供可定位的修复前后版本和影响面回归 | 基本达成；全量绿色未取得（见未验证） | `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/scope.md`、`manifest.json`、`raw/scope-d1-diff.txt`、`raw/targeted-tests.log`、`raw/typecheck.log`、`raw/npm-check.log`、`raw/check-return.log`：base `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`；源提交 `e4b0998625daea5b32e5a3fe52bf2b752ae2f5f4` 实际 diff 仅 `A scripts/archive-inventory.mjs`、`A src/core/archive-inventory.ts`、`A tests/archive-inventory.test.ts`（3179 insertions）；历史 `ab1b817` 本地不可用（`git cat-file -e` exit 128），未声称恢复旧 SHA/旧审计；before=`1a682b6`（三文件不存在），after=`e4b0998` + 证据/回执提交；定向测试 4/4 pass、typecheck exit 0、doc check exit 0，全量 `npm run check` 实际 exit 1（1218 tests / 1182 pass / 36 fail，均为沙箱 `TMPDIR` 位于 `/Users/zhuzhaoqi` 这个 Git 仓导致 non-git 既有测试失败，新增 4 测试在完整日志中 pass）；manifest 逐项列相对路径、size、SHA-256、actor、时间、目标提交，manifest 自身排除原因已注明。 |

## 验证证据

### 基线与写集

```bash
git rev-parse 1a682b60a2e49841a7cb8d91f397b1dea0b154f6^{commit}
# exit 0 → 1a682b60a2e49841a7cb8d91f397b1dea0b154f6
git diff --name-status 1a682b6...e4b0998625daea5b32e5a3fe52bf2b752ae2f5f4
# exit 0 → A scripts/archive-inventory.mjs; A src/core/archive-inventory.ts; A tests/archive-inventory.test.ts
git cat-file -e 'ab1b817^{commit}'
# exit 128: fatal: Not a valid object name ab1b817^{commit}（原件 raw/scope-d1-diff.txt）
```

### 先红后绿（真实失败 → 修正后通过）

先红：首次回执把解释段落的行内路径/提交号也放进 `## 变更文件`，并用 `2>` 新建了未声明的 `check-return.stderr`；运行同一 check-return 得到真实失败（原件 `raw/check-return.red.log`）：

```bash
node src/cli.ts check-return --task=/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/builders/PF-ARCHIVE-INVENTORY-01/input/PF-ARCHIVE-INVENTORY-01.task.json \
  --receipt=docs/engineering/tasks/交付-PF-ARCHIVE-INVENTORY-01.md \
  --base=1a682b60a2e49841a7cb8d91f397b1dea0b154f6 --repo=. \
  > docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/check-return.red.log \
  2> docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/check-return.stderr
# exit 1；errors=9 warnings=6（CR-04 越界/禁写路径与通配符、CR-06 缺先红后绿、CR-12 未声明 check-return.stderr）
```

后绿：把解释段落移出 `## 变更文件`、补列 `check-return.stderr`/`check-return.red.log`、加入本节真实先红后绿记录并放置 `manifest.json` 清单文件后重跑同一命令，得到 exit 0、errors=0、warnings=0（原件 `raw/check-return.log`；最终清单生成后与提交后再次复跑同样 exit 0，不覆盖已入清单的原始日志）。

### C1/C2 用户 CLI 实测（原件在 raw/）

```bash
TMPDIR=/tmp node docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs positive
# exit 0 → raw/positive.json；内层 CLI --json exit 0, stderr=""；human exit 0
TMPDIR=/tmp node docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs negative
# exit 0 → raw/negative.json；内层 CLI --json exit 0, stderr=""；stateIdentical=true, outsideUnchanged=true
TMPDIR=/tmp node docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs guards
# exit 0 → raw/guards.json；--out/--write/--fix/--prune/--delete 各 exit 2 usage，stderr="", stateIdentical=true
```

### 测试与回归

```bash
TMPDIR=/tmp node --test tests/archive-inventory.test.ts
# exit 0; tests 4 / pass 4 / fail 0（raw/targeted-tests.log）
npm run typecheck
# exit 0（raw/typecheck.log）
node src/cli.ts doc check --json
# exit 0; checked=7 errors=[]（raw/docs-check.json）
npm run check
# exit 1; tests 1218 / pass 1182 / fail 36; duration_ms 891788.873709（raw/npm-check.log）
# 新增 4 个 archive-inventory 测试在完整日志中全部通过（第 42–45 行）
# 36 个失败为既有环境相关测试；env-control.log 证明默认 TMPDIR 在 /Users/zhuzhaoqi（该目录自身是 Git 仓）
# 且同一 Q5 测试在 TMPDIR=/tmp 下 exit 0 / pass 1
```

### check-return 与最终候选

- 回执写完后执行 `node src/cli.ts check-return --task=.../input/PF-ARCHIVE-INVENTORY-01.task.json --receipt=docs/engineering/tasks/交付-PF-ARCHIVE-INVENTORY-01.md --base=1a682b60a2e49841a7cb8d91f397b1dea0b154f6 --repo=.`，实际输出见 `raw/check-return.log`（如退出码/错误以该原始日志与最终复跑为准，不在此伪造通过）。本 Builder 未运行正式 `flow gate`、未 audit/签署/设置正式状态。
- 最终候选提交为 `e4b0998625daea5b32e5a3fe52bf2b752ae2f5f4` 的本地后代提交（包含本回执、证据与 `manifest.json`）；不 push、不合并、不改权限、不删既有数据。

## 未验证

- **全量绿色未取得**：`npm run check` 在沙箱实际 exit 1（36 个既有测试失败，原因与 `TMPDIR` 位于 `/Users/zhuzhaoqi` Git 仓有关，已由 `raw/env-control.log` 对照验证；本包仅新增文件，未改既有源码/测试）。在干净 `TMPDIR=/tmp` 下全量 1218 测试未重新跑完（单次耗时约 15 分钟），补全条件：审查/CI 环境用仓外临时目录重跑 `npm run check`。
- **历史丢失实现 `ab1b817` 不可用**：本地 `git cat-file` exit 128；无法提供与丢失版本的逐行 diff 或历史修复前后对照，仅提供 baseline `1a682b6` 与重建候选 `e4b0998`；未声称恢复历史 SHA，旧审计不适用。
- **外部在用会话/外部账本来源未接真实系统**：只读取显式传入且位于显式根内的 JSON 证据夹具（`--sessions`/`--ledger`）；未扫描真实进程/会话、未读取个人配置/凭据/其他项目、未接外部系统；真实生产会话/账本格式的映射与证明待人工/后续合同确认。
- **未执行任何回收/归档/删除动作**：本包只读盘点；`pending-archive` 仅是保守分类，不代表已批准归档或可删除；真实归档/清理需另行授权与人工复核。
- **平台与独立验收未覆盖**：只在 macOS arm64 + Node v24.14.1 运行；Windows/Linux 路径/权限未测；未做独立审计、正式 gate、签署或发布。

## 自决记录

- 将“无法确认使用者/缺外部证据/脏树/路径逃逸”统一降级为 `manual-review`，未跟踪原件保留为 `keep`，只读盘点不输出删除建议；理由：贯彻 C2 与 LESSON-GEN-009 的破坏性操作环境闸门，避免把盘点结果误当清理授权。
- 外部 session/ledger 输入采用显式夹具 JSON 并在读取前做显式根白名单、拒绝 symlink 与路径逃逸；理由：用户要求不读个人配置/凭据/其他项目，且 C2 要求路径逃逸不可建议删除。
- 未新增 CLI 子命令（写集不含 `src/cli.ts`），以 `scripts/archive-inventory.mjs` 作为用户入口；理由：严格保持冻结写集。
- 全量套件环境失败保留原始日志并在回执/证据明确列为未验证，未以过滤或改写方式掩盖；理由：builder 不得伪造通过。

## 需要人工复核

- Dot/独立审计复核 C1–C3 与 `manifest.json`、`raw/positive.json`/`raw/negative.json` 原件哈希；确认是否接受该只读盘点/分类口径进入独立审计。
- 全量回归需在干净 `TMPDIR=/tmp`（或 CI 仓外临时目录）重跑确认；当前 36 个失败为既有环境相关测试，需审查/负责人确认归因。
- 外部 session/ledger 证据格式与真实运行环境对接方式；`pending-archive` 仅候选，不代表批准归档或删除。
- 历史 `ab1b817` 不可用导致无旧实现对照；是否需要在后续维护者处补充历史来源核对。
- 请勿把本回执当作正式审计/签署/gate/发布结果；本包未执行这些动作。

## 派单预算

- 来源 package：`estimate.primary=deveco-ds-flash`，`minutes=25` + `extensionMinutes=5`，`delivery.requireCommit=true`，`base=1a682b60a2e49841a7cb8d91f397b1dea0b154f6`。
- 本次为单 builder 初交（未切换 fallback、未申请延期、未使用真实 gate/push）；续修/复验预算未使用。实际墙钟与模型分钟未写入 `agent-runs.jsonl`（本会话为子会话初交，未产生外部 runner 台账行），具体墙钟不在此虚报。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受 PF-ARCHIVE-INVENTORY-01 本地候选进入独立审计，并以干净仓外 TMPDIR 复跑全量回归作为验收补证？
- options: (A) 接受本地候选并交独立审计/在干净 TMPDIR 复跑全量；(B) 退回补充真实外部会话/账本来源接入或重做全量绿色后再审；(C) 仅保留基线事实并重开范围。
- recommendation: A——C1/C2 已有可复现正反例原件、只读前后快照与路径逃逸守卫；C3 写集严格落在冻结路径、manifest/回执齐全；唯一未闭合是全量套件的沙箱环境失败，可在干净 TMPDIR 复核补证，无需改动实现。
- consequence: 选 B/C 会增加一轮返工或重开，影响首波候选交付节奏；选 A 后仍需独立 Sol 审计与人工终裁，本 builder 不自行判定正式状态。

## 经验系统交付检查

- Adopted: LESSON-GEN-009（破坏性操作环境闸门）——用于本包只读守卫：不删除/不 prune/不写真实资源，默认拒绝显式根外与 symlink 路径，查询前后 refs/index/worktree 快照比对，写/清理类 CLI 参数 exit 2 无副作用。
- Not adopted: 无（任务包 `experience.rejected` 为空；仅候选 LESSON-GEN-009 已采用）。
- New: 无新增经验/知识/规则（见 `## 本次发现`）。

## 本次发现

无新增
