---
title: 验证证据 · PF-EXP-01-FIX 经验空候选与发现节判定
doc_type: evidence
status: READY
owner: builder-dsh-deepseek
last_verified: 2026-12-06
verified_against: 7dedbe4
---

# 验证证据：PF-EXP-01-FIX

- 基线：`7dedbe4`（PF-EXP-01-FIX 的 setup commit：任务包 + 任务书）。
- 环境：macOS 27.2.1 arm64，Node `v24.14.1`，仓库 `/Applications/My_everything/dsh/project-flow`。
- 范围：只改 `allowed_paths`；独立审计复验由 lead 另派，不由本证据自证通过。

## 1. 先红后绿（同一检查，基线红、交付绿）

把交付树的三个新增/收紧测试原样复制到 `7dedbe4` 的隔离 worktree（`/tmp/pf-exp01-fix-base`）运行，证明测试能先红；再在交付树运行同文件，证明后绿。

### 1.1 先红（基线 `7dedbe4` + 新测试，三组均 exit 1）

```text
$ node --test tests/brief-core.test.ts        # baseline + delivered test file
ℹ tests 20
ℹ pass 19
ℹ fail 1
✖ B0 experience: only the literal marker "三源均无命中" renders "检索无命中"; every other empty-candidate state renders "未注入候选"
  AssertionError [ERR_ASSERTION]: The input did not match the regular expression /^未注入候选$/m.
  （基线对 note:"已查。" 渲染成 检索无命中）

$ node --test tests/experience.test.ts        # baseline + delivered test file
ℹ tests 11
ℹ pass 10
ℹ fail 1
✖ hasExperienceClosure: a same-line disposition accepts an ID followed by Han text (F-02)
  AssertionError [ERR_ASSERTION]: - 采纳 L-001的做法。
  false !== true

$ node --test tests/sections.test.ts          # baseline + delivered test file
ℹ tests 4
ℹ pass 3
ℹ fail 1
✖ findReceiptSection keeps generic aliases but exact-matches 本次发现 (F-03)
  AssertionError [ERR_ASSERTION]: 'Findings' !== '本次发现'
```

三组失败都对应 F-01/F-02/F-03 的修复点，不是环境或夹具问题。

### 1.2 后绿（交付树，同文件均 exit 0）

```text
$ node --test tests/brief-core.test.ts
ℹ tests 20
ℹ pass 20
ℹ fail 0

$ node --test tests/experience.test.ts
ℹ tests 11
ℹ pass 11
ℹ fail 0

$ node --test tests/sections.test.ts
ℹ tests 4
ℹ pass 4
ℹ fail 0
```

## 2. C1：F-01 空候选渲染（brief 与 dispatch 同源）

探针使用真实 CLI，将同一任务包的 `experience` 替换为三组输入，`brief` 与 `dispatch --executor=codex` 各跑两次，按 `^## Experience$` 到下一个 `^## ` 切段后比较字节。

```text
$ node /tmp/pf-exp01-fix/c1.mjs /Applications/My_everything/dsh/project-flow /tmp/pf-exp01-fix
{
  "cases": {
    "03-zero-hit":      { "briefRepeatEqual": true, "dispatchRepeatEqual": true, "crossEntryEqual": true },
    "07-ambiguous":     { "briefRepeatEqual": true, "dispatchRepeatEqual": true, "crossEntryEqual": true },
    "08-unreadable":    { "briefRepeatEqual": true, "dispatchRepeatEqual": true, "crossEntryEqual": true },
    "04-two-candidates":{ "briefRepeatEqual": true, "dispatchRepeatEqual": true, "crossEntryEqual": true }
  },
  "missingNote": { "hasMarker": true, "actualRoleCommand": true },
  "omitted": { "legacyBytes": true }
}
```

实际 Experience 段（brief 与 dispatch 相同）：

```text
# 03 note 明确零命中（唯一标记「三源均无命中」）
## Experience

### Search record

已执行三源检索：operator/project/kit 均无命中（三源均无命中）。

检索无命中

# 07 note 含义不明（audit C2/07 的可复现输入）
## Experience

### Search record

已查。

未注入候选

# 08 来源不可读只写在 note（audit C2/08）
## Experience

### Search record

已查三源，其中 kit 来源不可读，其余未确认。

未注入候选
```

- 唯一零命中标记：只有 note 含连续字面串 `三源均无命中` 且三数组为空/省略时输出 `检索无命中`；`已查。` 与不可读来源都输出 `未注入候选`，不再从空列表推断无命中。
- rejected/added 而无候选：`tests/brief-core.test.ts` 断言输出 `未注入候选` 且 `### Rejected`/`### Added` 明细逐项保留；note 含标记但 rejected 非空时仍为 `未注入候选`。
- 候选顺序与字段：04 用例按输入顺序输出 `L-002`、`L-001`，Rule/Why/Evidence 原样。
- 缺 note 的实际角色命令：`no-experience.json`（role=auditor）输出 `未记录经验检索` 与 `flow lesson suggest --include-kit --role=auditor --limit=3 --json`。
- 省略 experience 的旧输出：`## Experience\n\nNo hits`（`legacyBytes: true`）。
- 同入口重复输出：brief 两次、dispatch 两次切段逐字节相等（上表全 true）。
- 该矩阵另有自动化回归：`tests/brief.test.ts` 的 `PF-EXP-01-FIX C1: empty-candidate cases 03/07/08 ...`；`tests/brief-core.test.ts` 的 `B0 experience: only the literal marker ...`。

## 3. C2：F-02 同句闭合与 F-03 精确标题

### 3.1 F-02：`采纳 L-001的做法` 闭合，前置脏词/裸前缀/跨行不闭合

```text
$ node --test tests/experience.test.ts
ℹ tests 11
ℹ pass 11
ℹ fail 0
```

覆盖：

- 闭合：`- 采纳 L-001的做法。`、`- 未采纳 L-002的提议：理由。`、`- 采纳 L-001：...`。
- 不闭合：`- 采纳 NULL-001：...`（前置脏词）、`- 采纳 XL-001：...`、`- 采纳 L-：...`（裸前缀）、`- 采纳：...\nL-001` 与 `- 采纳：...\n\n- L-001`（动作与 ID 跨行）。

实现只保留前置 `(?:^|[^A-Za-z0-9_-])` 边界，去掉了“后接汉字即拒绝”的判断（`src/core/experience.ts`）。

### 3.2 F-03：EXP-01/CR-11 只认精确 `## 本次发现`

真实 CLI（good fixture），按回执结构逐例核对退出码、CR-11 与 stderr EXP-01：

```text
$ node /tmp/pf-exp01-fix/c2.mjs
{
  "missing-exact-findings-only":      { "status": 1, "rules": ["CR-11"], "messages": ["Missing ## 本次发现 section"], "exp01": false },
  "suffixed-only":                    { "status": 1, "rules": ["CR-11"], "messages": ["Missing ## 本次发现 section"], "exp01": false },
  "empty-exact":                      { "status": 1, "rules": ["CR-11"], "messages": ["## 本次发现 section is empty"], "exp01": true },
  "findings-before-empty-exact":      { "status": 1, "rules": ["CR-11"], "messages": ["## 本次发现 section is empty"], "exp01": true },
  "findings-after-empty-exact":       { "status": 1, "rules": ["CR-11"], "messages": ["## 本次发现 section is empty"], "exp01": true },
  "unclosed-exact":                   { "status": 0, "rules": [], "exp01": true },
  "closed-glued-id":                  { "status": 0, "rules": [], "exp01": false }
}
```

- 只有 `## Findings` 或只有带后缀的 `## 本次发现与建议`：按缺节处理，CR-11 exit 1；没有精确节时 EXP-01 不告警。
- `Findings` 在精确空节之前或之后：都不能代答，CR-11 报空节，exit 1。
- 精确标题非空但未闭合：CR-11 通过、exit 0，stderr 有 EXP-01 告警，findings/summary 不变。
- 精确标题用 `- 采纳 L-001的做法。` 闭合：exit 0，无 CR-11、无 EXP-01。
- 保留通用别名：`tests/sections.test.ts` 断言 `findSection(..., '本次发现')` 仍返回 `Findings`，其他关键字仍走别名；`lesson add` 直接调用 `findSection`，别名行为未变（见 §4.2）。

## 4. C3：全量回归、基线与只读三源

### 4.1 命令与退出码

```text
$ npm run typecheck
> tsc --noEmit
EXIT: 0

$ node --test tests/brief-core.test.ts tests/brief.test.ts tests/experience.test.ts tests/sections.test.ts tests/check-return-core.test.ts tests/check-return.test.ts tests/lesson-core.test.ts tests/lesson.test.ts
ℹ tests 207
ℹ pass 207
ℹ fail 0
EXIT: 0

$ npm test
ℹ tests 1177
ℹ pass 1177
ℹ fail 0
EXIT: 0

$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
EXIT: 0

$ npm run check
ℹ tests 1177
ℹ pass 1177
ℹ fail 0
EXIT: 0
```

（`npm test` 的 1177 与 `npm run check` 日志中的 1177 一致；`npm run check` = typecheck + npm test。）

### 4.2 基线与交付对照（同一输入）

```text
$ node /tmp/pf-exp01-fix/c3.mjs
{
  "historicalExact": {
    "base":     { "status": 0, "ok": true, "summary": { "errors": 0, "warnings": 0 }, "rules": [] },
    "delivery": { "status": 0, "ok": true, "summary": { "errors": 0, "warnings": 0 }, "rules": [] },
    "sameStatus": true,
    "sameRules": true
  },
  "nonExactTitle": {
    "base":     { "status": 0, "ok": true, "rules": [] },
    "delivery": { "status": 1, "ok": false, "rules": ["CR-11"] },
    "expectedAffected": true
  },
  "omittedExperience": {
    "baseStatus": 0,
    "deliveryStatus": 0,
    "byteIdentical": true,
    "legacyBytes": true
  },
  "lessonAddAlias": {
    "baseStatus": 0,
    "deliveryStatus": 0,
    "sameOutput": true,
    "sameEntry": true
  }
}
```

- 历史精确标题回执（`tests/fixtures/check-return/good/receipt.md`）：基线与交付 exit 0、errors=0、findings 相同。
- 预期受影响的非精确标题回执（同回执仅把 `## 本次发现` 改为 `## Findings`）：基线 exit 0；交付 exit 1 且仅 CR-11，符合 F-03 的冻结口径。
- 省略 experience 的旧包：基线与交付 brief 全 stdout 逐字节相同，旧 `No hits` 字节保留。
- `lesson add` 别名兼容：同一 `## Findings` 回执在基线与交付都 exit 0，stdout 相同，写出的 `L-001` 条目正文与 content hash 相同。

### 4.3 只读三源前后清单与哈希（隔离夹具）

在 `/tmp/pf-exp01-fix/sources` 复制三源（项目库、kit `06-通用经验/README.md`、operator 库），用临时 `.flow.json` 指向该 kit，依次运行 `lesson suggest --include-kit`、`brief`、`dispatch`、`check-return`，四条命令均 exit 0；三源文件列表与 sha256 前后完全相同：

```text
suggest:0
brief:0
dispatch:0
check-return:0

# before / after（diff 为空）
ab7696d9a5747b195748f10be77aadaae15e2c56eaf061dee4c6ca4a1bf136f7  .../docs/engineering/ledger/经验台账.md
e3fc59d3774e3a96b088aa2607c087ce80e995f2338cf65f3ab4ed7f15935579  .../06-通用经验/README.md
acc7e69cc04cd2dccb0063b98b7a3fa7dc3131b38365bf2f3d2d6f5839579756  .../experience/ledger.md

$ diff sources-before.sha256 sources-after.sha256  -> IDENTICAL
$ diff sources-before.list   sources-after.list    -> IDENTICAL
```

没有自动写回、没有新增条目、没有自动晋升。

## 5. C4：DESIGN 与真实落点

`docs/DESIGN.md` 的 §8.2.1 Experience 表已改为：

- 唯一零命中标记为连续字面串 `三源均无命中`；其余空候选（含义不明/来源不可读）为 `未注入候选`。
- rejected/added 而无候选同样为 `未注入候选`，并保留逐项明细。
- EXP-01/CR-11 只读精确二级标题 `## 本次发现`；`Findings` 别名与带后缀标题不能代答；其他回执章节别名与 `lesson add` 的 `findSection` 行为保持不变。
- F-02 的边界写明：同句 ID 后接汉字可闭合，前置脏词/裸前缀/跨行不闭合。

真实 diff 全部位于 `allowed_paths`（见回执 `## 变更文件` 与 `git diff --name-status 7dedbe4`）；回执声明包含 `docs/DESIGN.md`。真实 `check-return --base=7dedbe4` 的最终结果见回执 `## 验证证据`。

## 6. 未验证

- 未在 Windows/Linux 实机运行；本机为 macOS 27.2.1 arm64 + Node v24.14.1。路径分隔符/终端差异未覆盖。
- 独立审计未由本包执行；按任务书由 lead 另派 auditor 复验 C2/03、07、08、F-02/F-03 反例与全量回归。
- 未执行正式 `gate`、push 或发布（任务边界禁止）。
