---
title: 交付记录 · PF-EFF-06-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (dsh-audit)
last_verified: 2026-12-04
verified_against: 8b08348db09bc5dc5903e2f4e629116b1e47c7e0
---

# 交付记录：PF-EFF-06-AUD · PF-EFF-06 独立审计（scope / 外置台账 / 回执封固）

## Review conclusion

ACCEPTED — C1–C4 的实质行为全部独立复现（三入口 exit 2 且 git 调用为 0、project-status/scorecard 默认并入外置 runner-ledger 分区、FACT-02 双哈希逐字匹配、typecheck 0 / 全量 1032/1032、新回归在基线真实转红），未发现遗留的私有匹配器、env-only 扫描或未封固回执路径；三项 P2（scorecard 的 no-FLOW_SCORECARD_ROOTS 字面不可满足、审计 freeze 提交使 PF-EFF-06 回执在 8b08348 变 stale、帮助文本因任务包路径错误仍指旧 in-worktree 台账）记录在 Findings / 需要人工复核，不影响本批结论。

## One-line result

独立复证 PF-EFF-06 的接线成立：run/dispatch/check-return 在首个 git 调用前以 exit 2 逐字点名 `tool*.ts` 与 `sql/*_validation_trials.sql`（fake-git 日志 0 行、无 --out、分区为空）；无 FLOW_HOME 时 project-status/scorecard 均并入当前 clone 的外置分区（重叠折叠 1 次、同键异内容保留/冲突 1）；FACT-02 在工作区删段与 stale 两种情况下 exit 1，且消息中的两个 40-hex 与独立 `git hash-object` / `git rev-parse HEAD:<path>` 完全一致；typecheck 0、套件 1032/1032、目标测试 184/184。仍有三项 P2 供 lead 裁决（见 Findings / 需要人工复核）。

## Criteria matrix

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met — fake-git 记录 0 行时，`check-return` / `dispatch` / `run` 三条命令在含中间通配与畸形声明的任务包上均 exit 2，逐字包含 `allowed_paths: \`tool*.ts\`` 与 `forbidden_paths: \`sql/*_validation_trials.sql\``；`--out` 未生成；run 未创建分区。基线 5c1558f 同一夹具：check-return exit 1 且发生 5 次 git 调用，dispatch exit 0 写出 10916 字节 prompt，run exit 0。`src/**/*.ts` 中除 `src/core/glob.ts` 外无 `pathMatches` / `globToRegExp` / endsWith 通配实现；注入一个 `pathMatches` clone 后 `tests/glob.test.ts` exit 1（fail 1），移除后 exit 0（15 pass）。 | 本回执 §验证证据 C1；`src/core/glob.ts:92-139`；`src/commands/{run,dispatch,check-return}.ts` 对应 preflight |
| C2 | met（默认扫描行为）— 在 `HOME=/tmp/...`、无 FLOW_HOME、无 FLOW_SCORECARD_ROOTS 的进程里，预置外置分区的 `r-external`、字节相同重叠 `r-both`、同键异内容 `r-diverged`：project-status exit 0，runIds 恰为 `[r-both, r-diverged, r-external, r-legacy]`，诊断 `run-duplicate-dropped=1`、`run-key-conflict=1`；scorecard（host 注入授权根、无 FLOW_HOME）exit 0，`E-run-r-external` 可见且 `E-run-r-both` 只出现一次。fake executor 单测 1 pass，断言 worktree 内无 agent-runs/quota 且分区行可读。外置路径与 clone key 见 §验证证据 C4。literal “no FLOW_SCORECARD_ROOTS” 见 AUD-01。 | 本回执 §验证证据 C2；`src/commands/project-status.ts:419-472`；`src/commands/scorecard.ts:593-630` |
| C3 | met — clean clone（6b2046a）上 PF-EFF-06 回执 `check-return --base=5c1558f` exit 0 / errors=0 / warnings=1（仅回执载体自指的 CR-12 warning）；工作区删除 `交付事实` 段后 exit 1，FACT-02 同时给出 working `e94f5498e60e125e895965a9f822d1f2133ea2a6` 与 committed `c36361efda3b398fba937fe746712e89ba963c9f`；stale 工作区 exit 1，给出 working `cbf7e70d886f3f592f8f8584da95686216068aa0` 与同一 committed blob；两个 working hash 与独立 `git hash-object` 一致，committed 值与 `git rev-parse HEAD:<path>` 一致。命令层无本地 sealing/事实解析定义，`extractDeliveryFacts` 全仓仅 `src/core/receipt.ts:533` 一处。 | 本回执 §验证证据 C3；`src/core/receipt.ts:600-670`；`src/commands/check-return.ts:425-435,468-524` |
| C4 | met — `npm run typecheck` exit 0；`npm test` exit 0：tests 1032 / pass 1032 / fail 0；目标六文件 184/184 exit 0；基线 5c1558f（`git archive` 树 + 新测试文件）逐文件复现红：glob file-level 1 fail、run 49/1、check-return 40/1、project-status 31/2、scorecard 0/2、check-return-core 原文件 29/14（`extractDeliveryFacts is not defined`）。5c1558f..6b2046a 共 18 条路径全部在 PF-EFF-06 allowed_paths 内、forbidden 0 命中、`src/cli.ts` 未被改动；无 gate 报告，HEAD 301 个提交不在 origin/main（本地视角，无法证明“从未 push”）。 | 本回执 §验证证据 C4；`docs/engineering/tasks/PF-EFF-06.task.json` allowed/forbidden |

## 变更文件

- `docs/engineering/tasks/交付-PF-EFF-06-AUD.md`

## 验证证据

### C1 — 三入口 preflight（先红 → 后绿，fake-git 计数）

先红（基线 5c1558f，同一任务包/回执夹具，`PATH` 前置记录 git 调用的 wrapper）：

```console
$ node src/cli.ts check-return --task=fixture/bad.task.json --receipt=fixture/receipt.md \
    --repo=/tmp/pf-eff06-aud/repo --base=<repo HEAD>
exit 1   # errors=7；未拒绝 tool*.ts
$ wc -l git-calls.log → 5   # rev-parse / diff --name-only / status --porcelain 已跑
$ node src/cli.ts dispatch --task=fixture/bad.task.json --out=.../out-prompt-baseline.md
exit 0   # out-prompt-baseline.md 10916 bytes
$ node src/cli.ts run --task=fixture/bad.task.json --models=<repo>/models.json --dry-run --dir=<repo>
exit 0   # 打印候选顺序
```

后绿（6b2046a，同一夹具，`PATH` 前置同一 wrapper）：

```console
$ node src/cli.ts check-return --task=fixture/bad.task.json --receipt=fixture/receipt.md \
    --repo=/tmp/pf-eff06-aud/repo --base=<repo HEAD>
exit 2
check-return: Unsupported path declaration(s) — allowed_paths: `tool*.ts`, forbidden_paths:
`sql/*_validation_trials.sql`. ... the command stopped before any git or executor call.
$ node src/cli.ts dispatch --task=fixture/bad.task.json --out=/tmp/pf-eff06-aud/fixture/out-prompt.md
exit 2
$ ls out-prompt.md → No such file or directory
$ node src/cli.ts run --task=fixture/bad.task.json --models=<repo>/models.json --dry-run --dir=<repo>
exit 2   # 同上逐字点名两个声明
$ wc -l git-calls.log → 0
$ ls ~/.project-flow/runner-ledger/projects → 空（未创建分区）
```

static pin 注入实验（临时 clone，未改审计对象仓库）：

```console
$ cat > src/commands/legacy-path-clone.ts   # export function pathMatches(...)
$ node --test tests/glob.test.ts
exit 1   # fail 1: "src/commands/legacy-path-clone.ts re-implements path-declaration matching"
$ rm src/commands/legacy-path-clone.ts && node --test tests/glob.test.ts
exit 0   # pass 15 / fail 0
```

### C2 — 默认外置分区（无 FLOW_HOME）

project-status（`HOME=/tmp/pf-eff06-aud/ps/home`，`env -u FLOW_HOME -u FLOW_SCORECARD_ROOTS`）：

```console
$ node src/cli.ts project-status --root=/tmp/pf-eff06-aud/ps --json
exit 0
runs.state=partial  runIds=[r-both,r-diverged,r-external,r-legacy]
diagnostics: run-duplicate-dropped count=1; run-key-conflict count=1
```

scorecard（同一临时 home，无 FLOW_HOME）：

```console
$ env -u FLOW_HOME -u FLOW_SCORECARD_ROOTS node src/cli.ts scorecard --json
exit 2
{"error":{"message":"no authorized roots injected (FLOW_SCORECARD_ROOTS is unset); scorecard never defaults to the current directory"}}
$ env -u FLOW_HOME FLOW_SCORECARD_ROOTS=g=/tmp/pf-eff06-aud/ps/proj node src/cli.ts scorecard --root=g --json
exit 0
E-run ids: [E-run-r-both, E-run-r-diverged, E-run-r-diverged, E-run-r-external, E-run-r-legacy]
```

fake executor 零 worktree 写入：

```console
$ node --test --test-name-pattern="PF-EFF-06 C2: a delivered flow run" tests/run.test.ts
✔ PF-EFF-06 C2: a delivered flow run writes zero in-worktree agent-runs/quota files
ℹ tests 1  ℹ pass 1  ℹ fail 0
```

### C3 — FACT-02 双哈希与单解析器

clean / section-removal / stale（clone 固定在交付 HEAD 6b2046a；只改临时 clone 的工作区）：

```console
$ node src/cli.ts check-return --task=... --receipt=交付-PF-EFF-06.md --base=5c1558f --json
exit 0   # ok=true summary={"errors":0,"warnings":1}（CR-12 回执载体自指）
$ # 删除 交付事实 段
$ node src/cli.ts check-return ... → exit 1
FACT-02 section-removal bypass: ... hashes to e94f5498e60e125e895965a9f822d1f2133ea2a6 ...
  but the committed receipt blob c36361efda3b398fba937fe746712e89ba963c9f at HEAD seals delivery facts
$ git hash-object -t blob -- 交付-PF-EFF-06.md            → e94f5498e60e125e895965a9f822d1f2133ea2a6
$ git rev-parse HEAD:docs/engineering/tasks/交付-PF-EFF-06.md → c36361efda3b398fba937fe746712e89ba963c9f
$ # 追加一段工作区编辑（保留事实段）
$ node src/cli.ts check-return ... → exit 1
FACT-02 stale receipt: the working-tree copy hashes to cbf7e70d886f3f592f8f8584da95686216068aa0
  but the committed receipt blob is c36361efda3b398fba937fe746712e89ba963c9f
$ git hash-object -t blob -- 交付-PF-EFF-06.md → cbf7e70d886f3f592f8f8584da95686216068aa0
```

单解析器静态事实：

```console
$ grep -nE "function (workingBlobSha|committedBlobSha|resolveCommitSha|gitIsAncestor|readCommittedCopy)|const COMMIT_HEX" src/commands/check-return.ts
NONE
$ grep -rn "function extractDeliveryFacts\|const extractDeliveryFacts" src/
src/core/receipt.ts:533:export function extractDeliveryFacts(receipt: Receipt): DeliveryFacts {
```

### C4 — 质量门与红基线

```console
$ npm run typecheck
exit 0
$ npm test
ℹ tests 1032  ℹ pass 1032  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0
exit 0
$ node --test tests/glob.test.ts tests/run.test.ts tests/check-return.test.ts \
    tests/project-status.test.ts tests/scorecard.test.ts tests/check-return-core.test.ts
ℹ tests 184  ℹ pass 184  ℹ fail 0
exit 0
```

基线红（`git archive 5c1558f` 到 /tmp，叠加交付版测试文件；未使用 worktree add，未改对象仓库 .git）：

```console
glob.test.ts           exit 1  1 fail  SyntaxError: no export unsupportedPathDeclarationsMessage
run.test.ts            exit 1  49 pass / 1 fail  (C1 preflight)
check-return.test.ts   exit 1  40 pass / 1 fail  (C1 preflight)
project-status.test.ts exit 1  31 pass / 2 fail  (external partition)
scorecard.test.ts      exit 1   0 pass / 2 fail  (external row invisible)
check-return-core.test.ts（5c1558f 原文件） exit 1  29 pass / 14 fail  ReferenceError: extractDeliveryFacts is not defined
```

范围与外部台账：

```console
$ git -c core.quotepath=false diff --name-only 5c1558f..6b2046a | wc -l → 18
# 全部落在 PF-EFF-06 allowed_paths；forbidden grep → exit 1（无命中）；src/cli.ts 未改
$ node -e runnerLedgerPaths(process.cwd())
agentRuns: /Users/zhuzhaoqi/.project-flow/runner-ledger/projects/project-flow-618be4ea66ffff2f/docs/engineering/evidence/agent-runs.jsonl
inWorktree: false
clone key: project-flow-618be4ea66ffff2f
# sha256("runner-ledger\0/Applications/My_everything/dsh/project-flow")[:16] = 618be4ea66ffff2f
# 该分区目录当前存在但 0 行（本 clone 没有真实 flow run 写入）
```

### 本回执 self-check

```console
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-06-AUD.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-06-AUD.md --base=HEAD
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-06-AUD.md`
errors=0 warnings=1
exit 0
```

## 本次发现

无新增

## Findings

- AUD-01 | P2 | `src/commands/scorecard.ts:167`；`docs/engineering/tasks/交付-PF-EFF-06.md:14,21` | Fact: 无 `FLOW_SCORECARD_ROOTS` 时 scorecard 按设计 exit 2（“no authorized roots injected … never defaults to the current directory”），builder 的 scorecard 测试也必须注入该 env 才能授权根；但交付回执 C2 写“project-status 与 scorecard 的默认扫描无需任何环境变量”，且判据 C2 字面要求“no FLOW_SCORECARD_ROOTS”。独立验证：注入授权根、去掉 FLOW_HOME 后外置分区行确实进入 scorecard（exit 0，`E-run-r-external` 可见），project-status 完全无 env 也可见。 | Impact: 行为符合“默认不再依赖 FLOW_HOME”的实质目标，但“无需任何环境变量”的表述过宽；判据字面条款与 scorecard 的 root-authorization 设计冲突。 | Recommendation: lead 在批次记录中把 C2 解释为“外置分区扫描不依赖 FLOW_HOME/额外 env，root 授权仍必需”，并让 builder 修正回执措辞；若坚持字面无 env，需要另开设计变更，不能由本实现满足。
- AUD-02 | P2 | `docs/engineering/tasks/PF-EFF-06-AUD.task.json:9`（repo.head 6b2046a）与审计启动 HEAD 8b08348 | Fact: 审计 freeze 提交 `8b08348` 在 PF-EFF-06 的 facts.head `b205184` 之后新增了 `PF-EFF-06-AUD.task.json` 与 `任务书-PF-EFF-06-AUD.md`；因此在当前 HEAD 上运行 PF-EFF-06 回执的 check-return 得到 exit 1 / errors=4（CR-12×2、FACT-03“2 committed path(s) changed after it”、FACT-04 changedCount 17 vs 19）。在同一回执的交付 HEAD 6b2046a 上是 exit 0 / errors=0 / warnings=1（已独立复跑）。 | Impact: 回执“主会话终验应 exit 0”只对 6b2046a 成立；若主会话在审计 freeze 后的 HEAD 直接复跑会看到 FACT 变红，属于编排提交推进 HEAD 的已知 stale，不是实现回归。 | Recommendation: 主会话在 6b2046a 复跑并记录，或在审计/批次收尾时重新封固 PF-EFF-06 回执（receipt-only re-seal + 更新 facts.head/verified_against），不要把它误判为产品缺陷。
- AUD-03 | P2 | `docs/engineering/tasks/PF-EFF-06.task.json` allowed_paths 含不存在的 `src/commands/cli.ts`；`src/cli.ts:101,350,371,440,448` 仍写 in-worktree `docs/engineering/evidence/agent-runs.jsonl` | Fact: 真实 CLI 在 `src/cli.ts`，任务包允许路径写错；builder 已按要求回退越界改动，`flow help` 仍把 run ledger 描述为 worktree 内路径，与 PF-EFF-04/06 的外置分区不一致。 | Impact: 文档/帮助仍误导用户去 worktree 找 runner ledger；这是任务包路径错误导致的 scope 缺口，不是 builder 越界。 | Recommendation: lead 修正任务包 allowed_paths（或另开 follow-up），由 builder 更新 `flow help`；本批不把它算作 C1–C4 回归。

## 未验证

- scorecard 的判据字面“no FLOW_SCORECARD_ROOTS”未通过：该命令无授权根时 exit 2（设计如此，永不默认 cwd）；本审计证明的是“注入授权根、无 FLOW_HOME 时外置分区行可见”。AUD-01 / 需要人工复核第 1 条。
- 本 clone 的真实外置分区当前 0 行（目录存在、无 agent-runs/quota 文件）；“fake executor 运行后分区行可读、worktree 零写入”由 `tests/run.test.ts` 的临时 git 仓/fake executor 复现（单测 1 pass），不是在本 clone 上跑真实执行器。C2 的“partition rows readable”因此是夹具级证据。
- 基线 typecheck 的“24 errors”未独立复跑（基线树没有 node_modules/TypeScript）；已独立复跑的是交付树 `npm run typecheck` exit 0。
- “未 push”无法从本地状态完全证明：只确认本地无 gate 报告、HEAD 有 301 个提交不在 origin/main；不排除向其他远端/分支 push。由 lead 用远端审计确认。
- `glob.test.ts` 的静态 pin 针对已知 token/名字（`pathMatches`、`globToRegExp`、matcher 函数名、endsWith/split 形式）；改名换形的语义克隆不会被该 pin 捕获。已用 `pathMatches` clone 证明“重引入即红”，但覆盖范围是命名级。
- 本回执为未提交的工作区文件，未带交付事实块，FACT 层不会运行；提交后的 committed-blob 密封由主会话在 receipts 提交后复跑确认。
- 仅 macOS（Darwin, Node v24.14.1, git 2.34.0）验证；Linux/Windows 与非 ASCII 路径行为未复验。
- PF-EFF-06 回执在审计 HEAD 8b08348 上已被 FACT-03/04 判 stale（AUD-02），未在 8b08348 上重新封固（read-only 审计不改回执）。

## 自决记录

- Base 选择：审计任务包 `delivery.base=HEAD`，实际启动 HEAD 为 `8b08348`（audit freeze）；自检用 `--base=HEAD`，因此只有本回执进入 scope。PF-EFF-06 交付本身在 `6b2046a` 复核（其回执 facts.head=b205184、facts.base=5c1558f），两者分开记录。
- 证据载体：dispatch 硬检查第 9 条要求只读审计的 `## 变更文件` 只列回执自身；本回执因此不创建 `docs/engineering/evidence/PF-EFF-06-AUD/C1..C4.md`，C1–C4 全部命令、退出码、哈希与反例直接内联在本回执；任务书的 evidence 路径仅作为判据标签，未落文件。若主会话要求独立 evidence 文件，需要显式覆盖该硬检查后再补。
- 基线重建用 `git archive 5c1558f | tar -x` 到 /tmp，而不是 `git worktree add`，避免改动对象仓库 `.git/worktrees`；所有 section-removal/stale/注入实验只在临时 clone 或 /tmp 夹具中进行。
- 未修改任何 src/tests/task package/receipt（被审对象）；未 commit、未 push、未 gate；仓库唯一写入是本回执。
- 结论选择 ACCEPTED：C1–C4 的实质可观察行为均有独立证据；AUD-01/02/03 是 P2 的措辞/编排/文档问题，不构成实现回归；literal 判据冲突交由 lead 裁决而不是由审计自行改写判据。

## 需要人工复核

- AUD-01：判据 C2 的“no FLOW_SCORECARD_ROOTS”与 scorecard“永不默认 cwd、必须 host 注入授权根”的设计冲突。请 lead 决定是修订判据措辞/批次口径（推荐：外置分区扫描不依赖 FLOW_HOME，授权 env 仍必需），还是另立设计变更。
- AUD-02：审计 freeze 提交 8b08348 使 PF-EFF-06 回执在当前 HEAD 变 stale（FACT-03/04、CR-12×2）。请在 6b2046a 上复跑，或在批次收尾时重新封固该回执；不要把编排提交的漂移记成 builder 缺陷。
- AUD-03：PF-EFF-06 任务包 allowed_paths 的 `src/commands/cli.ts` 不存在，导致 `flow help` 仍指 in-worktree runner ledger。请修任务包/另开 follow-up，再让 builder 更新帮助文本；本批以范围边界优先。
- 硬检查第 9 条与“每判据一个 evidence 文件”的任务书写法冲突：本回执按第 9 条只列回执自身并内联证据；若主会话要求单独 evidence 文件，请显式覆盖该条并说明。
- Commit / gate / push / evidence add / 批次验收记录属于主会话；本审计未执行，也不替主会话写 gate 结论。

## 经验系统交付检查

- 任务书 `## Experience`: No hits（三源检索无命中：operator ledger: no match；project ledger: no match；generic library: no match）。
- adopted：无候选可采纳；rejected：无。
- New：无新增经验/知识/规则。AUD-01/02/03 是本批编排/措辞问题，已记录为 review items，不作为通用经验提案。

## 需要决定

无
