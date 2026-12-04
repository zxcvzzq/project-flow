---
title: 交付-PF-EFF-04-FIX2
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 964313b
---

# 交付-PF-EFF-04-FIX2 · PF-EFF-04-FIX2 close the corrupt-clone-root fail-open

## 一句话结果 (One-line result)

`gitProjectRoot` 的 `not-repository` 护栏从“只看起始目录”扩为“与 git 自身一致的祖先链遍历”
（`findVisibleGitEntry`）：损坏/权限剥离的克隆根下从子目录发起 `flow run`/`flow runs` 现一律
`AgentRunsInputError` → exit 2，结构化错误同时点名项目路径、损坏祖先与底层 git 规范否定原文，
执行器零启动、仓内零台账、`$FLOW_HOME` 零分区；真·非 git 嵌套目录与健康 worktree 子目录行为不变；
C2 消息契约在共享分类器上完成 run/runs 逐字节一致（requireCommit 变体的早期通用报错为允许范围外
残留，已如实钉死并上报 lead）。targeted 先红（5 例中 3 红、3 例中 2 红）后绿（8/8），
typecheck 0，全量 963/963（=基线 955+新增 8），diff ⊆ allowed_paths，未 push、未 gate。

## 逐条判据结论 (Criteria matrix)

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 达成：子目录 + 祖先 `.git` 损坏/不可读（真实改名清空、真实 chmod 000、canonical-message shim 三形态）均抛 `AgentRunsInputError`；CLI `flow run`/`flow runs` exit 2、无堆栈、执行器未启动、仓内与 `$FLOW_HOME` 零写入；真非 git 嵌套目录仍 `inWorktree=true`、健康 worktree 子目录仍走外置分区（先红 3 例后绿 5/5+3/3） | `docs/engineering/evidence/PF-EFF-04-FIX2/C1.md` |
| C2 | 部分达成：交付契约块包（命中共享分类器的形态）下 `flow run` 与 `flow runs` 的结构化错误逐字段一致（code=input、path=项目目录、message 含损坏祖先与 git 原文、hint 非空），无任何 stderr 堆栈——红基线 exit 1 → 绿 exit 0。审计 F-02 原形（requireCommit/checkReturn=true）在 `resolveGitSha`（run.ts/delivery.ts，均在本任务 forbidden_paths）处更早失败、仍报通用 base 错误：fail-closed 成立但消息不含路径/底层错误，本范围内不可闭合，已用回归测试钉死现状并列为 lead 决定 | `docs/engineering/evidence/PF-EFF-04-FIX2/C2.md` |
| C3 | 达成：targeted 先红（agent-runs 5/2/3、run 3/1/2，EXIT=1）后绿（5/5、3/3，EXIT=0）；typecheck exit 0；全量 `node --test tests/*.test.ts` 963/963（≥955）、`npm run check` exit 0；产品文件仅 `src/core/agent-runs.ts`，diff ⊆ allowed_paths、forbidden 零命中；未 push、未 gate | `docs/engineering/evidence/PF-EFF-04-FIX2/C3.md` |

## 变更文件 (Changed files)

- `src/core/agent-runs.ts`
- `tests/agent-runs.test.ts`
- `tests/run.test.ts`
- `docs/engineering/evidence/PF-EFF-04-FIX2/C1.md`
- `docs/engineering/evidence/PF-EFF-04-FIX2/C2.md`
- `docs/engineering/evidence/PF-EFF-04-FIX2/C3.md`
- `docs/engineering/experience/GEN-PF-EFF-04-FIX2.md`
- `docs/engineering/tasks/交付-PF-EFF-04-FIX2.md`

## 验证证据 (Verification evidence)

命令 + 退出码 + 关键输出全文见三份证据文件；此处为判据要求的红绿对（先写测试、在冻结基
`964313b` 上跑红，后实现转绿）：

RED — 修复实现之前：

```
$ node --test --test-name-pattern="PF-EFF-04-FIX2" tests/agent-runs.test.ts
ℹ tests 5 / pass 2 / fail 3            EXIT=1
✖ PF-EFF-04-FIX2 C1: an emptied ancestor .git (real corruption) fails closed from a subdirectory, both readers
✖ PF-EFF-04-FIX2 C1: an unreadable ancestor .git (chmod 000) fails closed from a subdirectory
✖ PF-EFF-04-FIX2 C1: a fake git shim reproducing the canonical message fails closed while an ancestor .git is visible
$ node --test --test-name-pattern="PF-EFF-04-FIX2" tests/run.test.ts
ℹ tests 3 / pass 1 / fail 2            EXIT=1
✖ PF-EFF-04-FIX2 C1: flow run from a subdirectory of a corrupt clone root exits 2 …
  AssertionError [ERR_ASSERTION]: Missing expected exception (RunInputError).   ← 旧的子目录 fail-open
✖ PF-EFF-04-FIX2 C2: flow run and flow runs expose the identical structured error …
```

GREEN — 实现 `src/core/agent-runs.ts` 修复后，同一命令：

```
$ node --test --test-name-pattern="PF-EFF-04-FIX2" tests/agent-runs.test.ts
ℹ tests 5 / pass 5 / fail 0            EXIT=0
$ node --test --test-name-pattern="PF-EFF-04-FIX2" tests/run.test.ts
ℹ tests 3 / pass 3 / fail 0            EXIT=0
```

其余质量门：

```
$ npm run typecheck                    EXIT=0（tsc --noEmit 无输出）
$ node --test tests/*.test.ts          ℹ tests 963 / pass 963 / fail 0  EXIT=0
$ npm run check                        EXIT=0（后台复跑，与前台拆分一致）
```

真实 CLI 复现（/tmp 夹具，非 shim）：空 `.git` 克隆根与 `chmod 000` 克隆根下，从 `repo/sub`
运行 `flow runs`/`flow run` 均 exit 2，错误 message 同时含项目路径、损坏祖先与
`fatal: not a git repository (or any of the parent directories)` 原文；run 与 runs 的
`error` 体逐字节一致；stderr 无 `at ` 堆栈行；`repo/sub/docs` 不存在、`$FLOW_HOME` 零文件、
`runner-ledger/projects` 快照无新增。requireCommit 变体 exit 2、零执行器、零台账，但维持
`Cannot resolve delivery.base` 通用报错（残留，见 C2 证据与 `## 需要决定`）。

check-return（对 setup 基 `964313b`）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-04-FIX2.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-04-FIX2.md --base=964313b --json
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":1},
 "findings":[{"rule":"CR-12","severity":"warning","message":"declared in ## 变更文件 but not
 actually changed: `docs/engineering/tasks/交付-PF-EFF-04-FIX2.md`", …}]}
EXIT=0  ok=true  errors=0
```

两条非阻断告警：CR-12 对回执自身路径的 warning 是 check-return 有意排除回执文件的既有行为
（同 PF-EFF-04-FIX-AUD C3.md 记录的链）；stderr 上 “task package has no experience record” 指向
任务包缺 `experience` 块，任务包在 forbidden_paths，属主会话补记，不由施工方修改。

## 未验证 (Unverified)

- 真实跨 uid 的 `safe.directory` 属主拒绝未直接复现（无第二 uid）；canonical-message shim 与
  真实破坏（改名清空 / chmod 000）走同一分类分支，但真实属主场景仍需在不一致环境补验。
- 仅本机 macOS 27.2.1/APFS + git 2.34.0 + Node 24.14.1；更老 git 版本、Linux/CI/Windows、
  非英文 locale（探测已钉 `LC_ALL=C`）下 canonical 措辞与祖先遍历表现未测。
- 以 root 或特权账户运行时 chmod 000 用例不构成权限障碍，该形态在提权环境未验证。
- `flow run --managed`（managed-job 路径）与 model-feedback/project-status 等其他分类器消费方
  在损坏祖先场景的端到端未单独入测；仅按“同一 `runnerLedgerPaths` 入口”推断继承本修复。
- 深链接/符号链接祖先（`.git` 指向卷外、跨挂载点、网络盘）未做边界用例；bare 仓库与
  submodule 根沿用上一批未验证清单。
- C2 残留变体的“修复后消息形态”无从验证（本任务范围内不修复它），仅钉死了现状回归。

## 自决记录 (Self-decisions)

- 护栏从“仅起始目录”改为“祖先链遍历（起点→文件系统根）”：理由是 git 的否定本身就是整链
  搜索的结果，护栏范围必须与探测一致才能闭合 F-01；影响：链上任一层出现损坏/不可读 `.git`
  的目录一律 exit 2，真·干净链不受影响（非 git 嵌套回归用例保绿）。
- 链上 `.git` 状态读不到时按“可见”处理：理由是“无法排除损坏”即歧义，符合 fail-closed 基调；
  影响：权限受限的祖先目录也会触发损坏报错而非静默回退。
- `not-repository` 探测结果保留底层 git 首行原文（`GitProbeOutcome` 扩展 `reason`）并拼入错误
  message：理由是 C2 要求结构化错误携带底层 git 错误且 run/runs 共用同一来源天然逐字节一致；
  影响：仅错误文案变长，探测行为不变。
- C2 的消息契约在“交付块已声明、base 门控标志为 false（命中共享分类器）”的契约包形态上闭合，
  requireCommit/checkReturn=true 的 F-02 原形不在本范围强行模拟：理由是该路径先走
  `resolveGitSha`（forbidden 文件），用 shim 伪造“--verify 成功而 --git-common-dir 否定”会制造
  真实 git 不存在的状态、构成假证据；影响：残留以回归测试 + 证据 + lead 决定如实记录，不自判闭合。
- 复现三形态并用（真实改名清空、真实 chmod 000、fake shim）并在证据中分别标注：理由是任务
  self_check 要求如实声明复现手段；影响：结论不依赖单一夹具形态。
- 按任务书 Delivery 本地一次提交（实现+测试+证据+GEN+回执），不 push、不 gate：影响：requireCommit
  的 blob 匹配由主会话复验。

## 需要人工复核 (Human review required)

- C2 的“部分达成”定性请 lead 裁决：允许范围外残留（requireCommit 变体通用报错）是接受为已知
  限制并派后续任务，还是影响本任务判收（fail-closed 与零写入在该变体同样成立，仅诊断性欠缺）。
- 行为收紧确认：祖先链上存在损坏 `.git`（例如用户 home 目录的点仓库半损坏）时，其下任何“看似
  scratch”的目录现在都会 exit 2 而非静默走仓内台账；这是有意偏向 fail-closed，若 lead 认为应
  降级为 warning + 外置分区，需要显式改契约而非本实现。
- `docs/engineering/experience/GEN-PF-EFF-04-FIX2.md` 为通用提案，是否 promote 由启动包维护者
  决定；本任务未改 `docs/kit`。
- 判收与审计结论归主会话；本回执不自述“已通过独立评审”。

## 经验系统交付检查 (Experience delivery check)

- 采纳：无——任务书 `## Experience` 为 “No hits”（三源检索：operator 台账无匹配、项目台账无
  匹配、通用库无匹配，记录于任务包/任务书），无注入项可采纳。
- 未采纳：无注入项，故无从拒绝。
- 新增：一条通用候选（护栏作用域须与探测遍历范围一致），六字段见 `## 本次发现`，脱敏文档见
  `docs/engineering/experience/GEN-PF-EFF-04-FIX2.md`（仅提案，未改 `docs/kit`）。与上一批
  GEN-PF-EFF-04-FIX（三态分类）互补不重复：本条针对“确证否定分支的护栏范围完备性”。

## 本次发现 (Findings)

- 触发信号：子进程探测沿祖先/作用域链返回规范否定，回退护栏却只断言起始目录无特征条目。
- 一句话结论：回退护栏的检查范围必须与探测自身的遍历范围一致（起点到根逐层验证），链上任一层特征条目存在或不可读都判为歧义并 fail-closed，错误同时带项目路径、命中祖先与底层工具原文。
- 证据：同夹具红绿对——修复前子目录形态读写命令 exit 0 且仓内两台账落盘、修复后 exit 2 零写入；真实改名清空、真实 chmod 000、fake shim 三形态同果（先红 3 例 exit 1，后绿 8/8 exit 0）。
- 适用范围：以外部探测结果选择“隔离位置 vs 就地回退”的 CLI/构建器/代理运行时，monorepo 或包管理布局下命令常自子目录发起的场景。
- 失效条件：探测返回结构化定位信息可直接区分“链上无目标”与“目标损坏”，或回退分支不写受保护状态、走错无害。
- 复核日期：2027-06-01。

## 需要决定 (Decisions required)

- needs: lead
- blocking: false
- question: C2 残留——requireCommit/checkReturn=true 契约包在损坏根下先经 `resolveGitSha`
  （src/commands/run.ts、src/core/delivery.ts，均在本任务 forbidden_paths），结构化报错不含项目
  路径与底层 git 错误——是否派后续任务让该失败走同一三态分类并附 dir 与 stderr 首行？
- options: A 后续任务改 run.ts/delivery.ts 接入同一分类（小改动，AgentRunsInputError→exit 2
  映射通道已存在）；B 接受现状（fail-closed 与零写入成立），仅记为可诊断性改进项。
- recommendation: A。
- consequence: 选 B 则审计 F-02 只能按“部分闭合”结案，真实契约包用户需读 stderr 才能看到
  底层 git 原因；选 A 前不得为凑齐 parity 而伪造“--verify 成功”的不可能夹具。
