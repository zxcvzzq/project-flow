---
title: 交付记录 · PF-EXP-01-FIX
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dsh-deepseek
last_verified: 2026-12-06
verified_against: 7dedbe4
---

# 交付记录：PF-EXP-01-FIX

## 一句话结果

修复 F-01/F-02/F-03：空候选只在 note 含唯一字面串 `三源均无命中` 时显示 `检索无命中`，其余显示 `未注入候选`；同句 `采纳 L-001的做法` 可闭合；EXP-01/CR-11 只读精确 `## 本次发现`。typecheck、定向 207/207、全量 1177/1177、docs:check、npm run check 均 exit 0。

## 变更文件

- `src/core/brief.ts`
- `src/core/experience.ts`
- `src/core/receipt.ts`
- `tests/brief-core.test.ts`
- `tests/brief.test.ts`
- `tests/experience.test.ts`
- `tests/sections.test.ts`
- `tests/check-return-core.test.ts`
- `tests/check-return.test.ts`
- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-EXP-01-FIX/verification.md`
- `docs/engineering/tasks/交付-PF-EXP-01-FIX.md`

## 判据对照

| Criterion | Verdict | Evidence |
|---|---|---|
| C1（F-01 空候选） | MET | `src/core/brief.ts` 只在 note 含连续字面串 `三源均无命中` 且 rejected/added 为空时输出 `检索无命中`；其余空候选输出 `未注入候选`，rejected/added 明细逐项保留。C2/03、07、08 的 brief/dispatch Experience 段逐字节相同且重复运行一致；note 原文、候选顺序与字段、缺 note 的实际角色命令、省略 experience 的旧 `No hits` 字节均保留。见证据 §2。 |
| C2（F-02/F-03） | MET | `src/core/experience.ts` 去掉“后接汉字即拒绝”，同句 `采纳 L-001的做法` 闭合；前置脏词 `NULL-001`/`XL-001`、裸前缀 `L-`、动作与 ID 跨行仍不闭合。`src/core/receipt.ts` 的 `findReceiptSection` 对 `本次发现` 精确匹配；Findings 在前/在后、只有 Findings、只有带后缀标题均按缺节处理，缺节/空节 CR-11 exit 1，非空未闭合 exit 0 + EXP-01，已闭合 exit 0 无 EXP-01。见证据 §3。 |
| C3（回归与只读三源） | MET | `npm run typecheck` exit 0；定向 8 文件 207/207 exit 0；`npm test` 1177/1177 exit 0；`npm run docs:check` exit 0；`npm run check` 1177/1177 exit 0。同一输入对照 `7dedbe4` 基线：历史精确标题回执 findings/退出码相同，非精确标题按预期转 CR-11，省略 experience 的 brief 字节相同，`lesson add` 别名输出与条目相同。隔离三源在 suggest/brief/dispatch/check-return 前后清单与 sha256 完全一致。见证据 §4。 |
| C4（DESIGN 与真实落点） | MET | `docs/DESIGN.md` §8.2.1 的 Experience 表与发现节说明已写明唯一零命中标记、精确标题适用入口、`lesson add` 兼容边界。真实 diff 全部位于 `allowed_paths`，回执 `## 变更文件` 含 `docs/DESIGN.md`；`check-return --base=7dedbe4` 结果见下。 |

## 验证证据

### 先红后绿（同一检查）

把交付树的新测试原样复制到 `7dedbe4` 隔离 worktree 运行，先红（三组均 exit 1）：

```text
$ node --test tests/brief-core.test.ts   # baseline + delivered test
ℹ tests 20  ℹ pass 19  ℹ fail 1
✖ B0 experience: only the literal marker ...  expected /^未注入候选$/m
（基线把 note:"已查。" 渲染成 检索无命中）

$ node --test tests/experience.test.ts    # baseline + delivered test
ℹ tests 11  ℹ pass 10  ℹ fail 1
✖ hasExperienceClosure: ... - 采纳 L-001的做法。 false !== true

$ node --test tests/sections.test.ts      # baseline + delivered test
ℹ tests 4  ℹ pass 3  ℹ fail 1
✖ findReceiptSection ... 'Findings' !== '本次发现'
```

交付树同文件后绿（均 exit 0）：

```text
$ node --test tests/brief-core.test.ts   -> 20/20 pass, fail 0
$ node --test tests/experience.test.ts   -> 11/11 pass, fail 0
$ node --test tests/sections.test.ts     -> 4/4 pass, fail 0
```

### 完整命令

```text
$ npm run typecheck
EXIT: 0

$ node --test tests/brief-core.test.ts tests/brief.test.ts tests/experience.test.ts tests/sections.test.ts tests/check-return-core.test.ts tests/check-return.test.ts tests/lesson-core.test.ts tests/lesson.test.ts
ℹ tests 207  ℹ pass 207  ℹ fail 0
EXIT: 0

$ npm test
ℹ tests 1177  ℹ pass 1177  ℹ fail 0
EXIT: 0

$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
EXIT: 0

$ npm run check
ℹ tests 1177  ℹ pass 1177  ℹ fail 0
EXIT: 0
```

### C1 跨入口字节对照

```text
$ node /tmp/pf-exp01-fix/c1.mjs <repo> /tmp/pf-exp01-fix
03-zero-hit:   briefRepeatEqual=true dispatchRepeatEqual=true crossEntryEqual=true
07-ambiguous:  briefRepeatEqual=true dispatchRepeatEqual=true crossEntryEqual=true
08-unreadable: briefRepeatEqual=true dispatchRepeatEqual=true crossEntryEqual=true
missingNote: hasMarker=true actualRoleCommand=true
omitted: legacyBytes=true
```

03 渲染 `检索无命中`；07（`已查。`）与 08（`kit 来源不可读`）渲染 `未注入候选`；三组 brief/dispatch Experience 段逐字节相同。证据 §2 有完整段文本与候选顺序/字段核对。

### C2 精确标题真实 CLI

```text
$ node /tmp/pf-exp01-fix/c2.mjs
Findings only:                  exit 1, CR-11 "Missing ## 本次发现 section", no EXP-01
suffixed title only:            exit 1, CR-11 "Missing ## 本次发现 section", no EXP-01
empty exact:                    exit 1, CR-11 "## 本次发现 section is empty", EXP-01
Findings before empty exact:    exit 1, CR-11 "## 本次发现 section is empty", EXP-01
Findings after empty exact:     exit 1, CR-11 "## 本次发现 section is empty", EXP-01
unclosed exact:                 exit 0, no CR-11, EXP-01
- 采纳 L-001的做法。          exit 0, no CR-11, no EXP-01
```

### 基线与只读三源

```text
$ node /tmp/pf-exp01-fix/c3.mjs
historicalExact: sameStatus=true sameRules=true
nonExactTitle:   base exit 0 -> delivery exit 1 (CR-11), expectedAffected=true
omittedExperience: byteIdentical=true legacyBytes=true
lessonAddAlias:  sameOutput=true sameEntry=true

$ # isolated three sources, suggest/brief/dispatch/check-return all exit 0
diff sources-before.sha256 sources-after.sha256 -> IDENTICAL
diff sources-before.list   sources-after.list   -> IDENTICAL
```

### 真实 check-return

```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EXP-01-FIX.task.json --receipt=docs/engineering/tasks/交付-PF-EXP-01-FIX.md --base=7dedbe4 --json
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":1},"findings":[
  {"rule":"CR-12","severity":"warning","message":"declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EXP-01-FIX.md`","hint":"Remove that path from ## 变更文件, or confirm whether --base points at the intended starting point","path":"docs/engineering/tasks/交付-PF-EXP-01-FIX.md","line":29}
]}
EXIT: 0
```

`errors=0`；唯一 warning 是 CR-12 对“回执载体自身被 diff 排除”的预期提示（回执必须声明自身为变更文件，而 `--base` diff 按设计排除回执路径）。基线与历史审计同型。

## 未验证

- 未在 Windows/Linux 实机运行；本机 macOS 27.2.1 arm64 + Node v24.14.1，路径分隔符/终端差异未覆盖。
- 独立审计未由本包执行；按任务书由 lead 另派 auditor 复验 C2/03、07、08、F-02/F-03 反例与全量回归。
- 未执行正式 `gate`、push 或发布（任务边界禁止）。

## 自决记录

- 决策：把 `rejected/added` 无候选的状态行从旧的 `有命中但未注入（未注入候选）` 统一为精确的 `未注入候选`。原因：C1 冻结判据逐字要求该状态“显示「未注入候选」并逐项保留明细”；旧文案只在子串层面满足，容易被逐字核对判失败。影响：`tests/brief-core.test.ts` 与 DESIGN 表同步改；Rejected/Added 明细未变。
- 决策：F-03 落在 `src/core/receipt.ts` 的 `findReceiptSection`，只对 `本次发现` 精确匹配。原因：`src/core/sections.ts`、`src/core/rules.ts` 均在 `forbidden_paths`，且 `rules.ts` 与 `check-return.ts` 都经 `findReceiptSection`；改这一处即可同时覆盖 CR-11 与 EXP-01。影响：`findSection` 的通用别名与 `lesson add` 行为完全不动。
- 决策：把旧测试 `- 采纳 L-001脏词：...` 从“不闭合”移到“闭合”。原因：F-02 明确只保留前置边界，不再因 ID 后接汉字拒绝；该旧断言与冻结口径冲突。影响：`tests/check-return.test.ts` 与 DESIGN 的边界示例同步改。

## 需要人工复核

无。独立复验与最终裁决由 lead 另派 auditor 执行，不属本回执自证范围。

## 经验系统交付检查

- 采纳：L-001（项目库）——跨入口复用判定时先用同一份输入锁定一致性。本次对同一任务包的 brief/dispatch Experience 段做逐字节对照，并对同一回执同时核对 CR-11 与 EXP-01 读到的章节。
- 未采纳：无（本次检索只命中 L-001，已采纳）。
- 新增：无新增。

## 本次发现

无新增。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: medium
- Primary: dsh-deepseek
- requireCommit: true
- checkReturn: true
- delivery.base: 7dedbe4

## 需要决定

无
