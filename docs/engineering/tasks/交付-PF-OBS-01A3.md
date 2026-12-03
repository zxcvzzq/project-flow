---
title: 交付-PF-OBS-01A3
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-session(pf-obs-01a3)
last_verified: 2026-12-04
verified_against: 6c27189
---

# 交付-PF-OBS-01A3 · PF 观测台 A3 · 文档有效性与版本定位

## 一句话结果

project-status.v1 每个项目新增 documents[]（五类 allowlist、按 (路径,版本) 出条目、16 字段全带 Fact/证据引用），freshness 三态由唯一纯函数 `decideDocumentFreshness` 判定并锁进固定 Git 夹具与黄金输出，latestReceipts/latestDecisions 增 verifiedCommit/verifiedBlob 各自绑定自己的版本；CLI 级 `npm run check` 704/704 绿、只读守卫实测通过；未动 MCP/A2、未 push、未跑正式 gate。

## 变更文件

- `src/core/project-status.ts`
- `src/commands/project-status.ts`
- `tests/project-status-core.test.ts`
- `tests/project-status.test.ts`
- `tests/fixtures/project-status/golden.json`
- `tests/fixtures/project-status/workspace/docs/engineering/plans/PLAN-REF.md`
- `tests/fixtures/project-status/workspace/docs/engineering/review/REVIEW-OLD.md`
- `tests/fixtures/project-status/workspace/docs/architecture/ARCH-NOTE.md`
- `tests/fixtures/project-status/workspace/docs/engineering/evidence/summary-case.json`
- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-OBS-01A3/M1.md`
- `docs/engineering/evidence/PF-OBS-01A3/M2.md`
- `docs/engineering/evidence/PF-OBS-01A3/M3.md`
- `docs/engineering/evidence/PF-OBS-01A3/M4.md`
- `docs/engineering/evidence/PF-OBS-01A3/M5.md`
- `docs/engineering/experience/GEN-PF-OBS-01A3.md`

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| M1 | 达成 | documents[] 五类、16 字段、Fact 派生值、cap/坏元数据降级为 diagnostics；红→绿对；`M1.md` |
| M2 | 达成 | 三态正反例锁定于 3 条纯函数单测 + 3 条 CLI git 夹具测试 + 黄金夹具；HEAD 前进/裁决提交负锁；`M2.md` |
| M3 | 达成 | 两 worktree 同路径双版本共存、各自 docCommit/docBlob；回执/裁决 locator 锚定段落与 token 行；verifiedCommit/verifiedBlob 分别绑定 d1d1/d2d2；`M3.md` |
| M4 | 达成 | digest/status/index 前后同；.env 000 哨兵/隐藏名/symlink 零打开零出现；非法根 exit 2 无栈（既有 O1）；坏项目隔离；`M4.md` |
| M5 | 达成 | typecheck 0；check 704≥691；docs:check 0；零 forbidden diff；check-return 见 M5.md 记录；`M5.md` |

## 验证证据

**先红后绿（同一检查，改动前红、实现后绿）**
- 红：`git archive HEAD` 源码 + 本批新测试 → `node --test tests/project-status-core.test.ts` exit 1（`SyntaxError: … does not provide an export named 'decideDocumentFreshness'`）；`node --test tests/project-status.test.ts` exit 1（17×✖，含 `AssertionError: unclosed front matter recorded as diagnostic`——行为性红，非仅链接错误）。
- 绿：实现后 `node --test tests/project-status-core.test.ts tests/project-status.test.ts` → tests 49 / pass 49 / fail 0，exit 0。
- 全量：`npm run check` → exit 0，`tests 704 / pass 704 / fail 0`（≥691）；`npm run typecheck` exit 0；`npm run docs:check` exit 0（"文档校验通过"）。
- 冻结面：`git diff --stat HEAD -- plugin/mcp-server.mjs tests/mcp-server.test.ts src/cli.ts` → 0 行。

**真实仓库投影（本 worktree，exit 0）**
- `flow project-status --root=<本仓库> --json`：132 条 documents；categories {tasks:89, review:33, plans:4, architecture:2, evidence:4}；freshness current 2 / expired 25 / unknown 105；diagnostics 含 `doc-frontmatter-invalid x1`（PF-EN-01 计划未闭合 front matter，如实记录）。
- 抽查判定真实：current=PF-OBS-01A3.task.json（repo.head 72bf928 为祖先且 allowed_paths 未再改）；expired 样本的声明范围确在验证 commit 后再变；55 条 unknown 的 verified_against 实为 `not-version-bound` 等不可解析串。
- 只读守卫：status 摘要、git 真实 index（worktree 路径）、文件树摘要三哈希前后相同（含 000 哨兵 mode 不变）。
- L-001：`--json` 与人类文本同源——`documents: 132 (current 2 / expired 25 / unknown 105)` 与 JSON 计数逐项一致（单测 `render: … (L-001)` 同锁）。

## 未验证

- 浅克隆仓库的缺对象场景仅由纯函数注入 facts 覆盖，未构造真实 shallow fixture（merge-base 在真浅克隆下的 exit 行为未实测）。
- 非 commit 引用形式的 verified_against（如 `HEAD`、tag 名、ref）按"不可解析→unknown"处理，未做引用展开（v1 只解析 4–40 位十六进制，DESIGN §5.20.1 已写明）。
- docs/kit 与目标项目的文档不参与扫描口径（本批 allowlist 固定五类），未在外部真实多项目工作区采样。
- MCP 宿主侧渲染未动本批（A2 边界）；A4 界面未做。
- 性能：本仓库 132 docs 全量投影 ~7s（每 doc ≤6 次只读 git spawn）；>600 路径 cap 触发未实测（构造成本高于收益，留 A4）。
- 打开次数未做系统调用级取证（macOS 无 strace/dtrace 权限），沿用 A1/A2 四重间接口径。

## 自决记录

- 判据未定义"无适用范围声明的 md 文档"的过期分支 → 定为 self-scope（文档自身 blob 即声明范围），并在 unknown 前加"自身 blob 在验证 commit 不存在→unknown"避免把后建文档误判 expired；影响：plans/review 的过期只可能来自 SUPERSEDED 或自身再编辑。
- `freshness` 的 Fact 恒为 state=known（value 取三态之一）：判定本身可复核，unknown 是结论不是缺数据；与 §二"unknown 值必为 null"的冲突以 DESIGN §5.20.1 显式记录。
- evidence 类别按 §二"已知结构与安全摘要"落地为完全不读内容（仅路径/绑定）；比"读取后脱敏"更保守，代价是其 freshness 恒 unknown。
- task 包 JSON 无 front matter：以 `repo.head` 作 verifiedAgainst、`allowed_paths` 作声明范围（否则任务包永不可判 current）；超出字面"无 front matter→unknown"，理由与影响见 DESIGN §5.20.1。
- 测试红→绿证据用 `git archive HEAD` 提取旧源码复现红，不动工作树、不用 stash（共享栈风险）。

## 需要决定

无

## 需要人工复核

- expired 的语义宽度：本实现下"任务包/历史回执在后续批次再改其声明范围文件"会长期显示 expired（如 A1/A2 包）——这是判据原意，但界面（A4）呈现方式需 lead 定夺。
- verified_against 是否要支持 ref/branch 解析（当前仅 hex）：需 lead 确认 v1 口径。
- freshness Fact.state 恒 known 的约定已写入 DESIGN §5.20.1，请独立审计确认不与 §二公共字段冲突。

## 经验系统交付检查

- 采纳 L-001：documents[] 同时进 CLI 文本与 JSON，新增 `render: … (L-001)` 一致性测试锁同一信封计数。
- 采纳 L-002：三态判定收敛到唯一纯函数 `decideDocumentFreshness`（接受 unknown），3 条正反单测锁"会红/不会红"；命令层与投影共享 `documentProbe` 单源提取。
- 检索记录：操作者台账未查（本会话为被派单 builder，任务书已含三源检索结论）；项目库命中 L-001/L-002（如上）；通用库命中随任务书注入，无额外拒绝项。
- 新增经验：1 条（见本次发现），通用提案已写 `docs/engineering/experience/GEN-PF-OBS-01A3.md`（脱敏改写，未动 docs/kit）。

## 本次发现

- 触发信号：只读哈希断言在完整套件红、隔离复现绿；对被测实现穷举 git 命令均未写索引。
- 一句话结论：断言代码自身跑的无锁 git status 会机会性刷新 stat cache 写索引，"被测调用必须是两次哈希快照之间唯一的 git 接触者"。
- 证据：M4 测试将 index 哈希读取移到被测调用之后、任何无锁 status 之前后，隔离与全量两种跑法均稳定绿；O5 M4 通过（tests 49/49）。
- 适用范围：任何用前后不变证明只读/幂等的测试；git 仓库场景需按 worktree 解析真实 index 路径。
- 失效条件：改用只读挂载或系统调用级取证，或 git 关闭机会性索引更新。
- 复核日期：2027-03-04
