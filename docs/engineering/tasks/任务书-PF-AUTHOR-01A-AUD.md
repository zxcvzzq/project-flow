---
title: PF-AUTHOR-01A-AUD 独立审计任务书
doc_type: task
status: PREPARED
author: MiniMax M4 via CodeBuddy
owner: independent-auditor
reviewer: lead
risk: L2
plan_version: 1
verified_against: c5bf15897989602c8ae9e890906010ae7659a66d
authoring:
  seat: MiniMax M4 via CodeBuddy
  output_ref: 01a24bfa-780f-7eb5-9820-76860548a9a1/PF-AUTHOR-01A-AUD/v1
  content_sha256: df9ce8754e4802a9ac19c9ddbc0ddaddce191094c547d18f9f67b63be03f7713
  waiver:
    approval_ref: owner-msg-2026-12-06-m28950-m28954
    reason: Astra 额度至 2026-12-10 不可用；负责人 2026-12-06 授权在 Astra 恢复前用 MiniMax M4 试起草。
    substitute: MiniMax M4 via CodeBuddy
---

# PF-AUTHOR-01A-AUD 独立审计任务书

## 一、审计席与起草来源

**本任务包与本任务书由 MiniMax M4（经 CodeBuddy）起草，不是 Astra 起草。** Astra 额度到 2026-12-10 不可用；负责人于 2026-12-06 授权在 Astra 恢复前用 MiniMax M4 试起草与审核，仓库内落点为计划 57 §2.1、§2.3，负责人当日消息 ref 为 `owner-msg-2026-12-06-m28950-m28954`。因此本包带 waiver：

| 字段 | 值 |
|---|---|
| `authoring.seat` | `MiniMax M4 via CodeBuddy` |
| `authoring.waiver.substitute` | `MiniMax M4 via CodeBuddy`（与 seat 逐字相等） |
| `authoring.waiver.approval_ref` | `owner-msg-2026-12-06-m28950-m28954` |
| `authoring.output_ref` | `01a24bfa-780f-7eb5-9820-76860548a9a1/PF-AUTHOR-01A-AUD/v1`；首段取自起草会话 trace 的 `sessionId`，后两段等于包 `id` 与 `plan_version` |
| `authoring.content_sha256` | 见 front matter；由 lead 按 PF-AUTHOR-01A 记录的同一算法计算，正文不重复该值以避免自引用 |

`lead` 审核范围、路径、判据与依赖后签发；起草席不实现、不审计、不签发。

**审计执行席不得是本包起草席。** 审计席 primary 为 `grok-47-audit-exec`（Grok 4.7，执行器 `grok-exec`，workspace 沙箱，角色只读），fallback 为 `dsh-audit`（执行器 `dsh-audit`，角色只读）。两者在 `models.json` 中 `readOnly` 均为 `true`，满足 auditor 角色的只读门。**不得用 MiniMax M4 审计本包自己起草的任务包与任务书**；若实际执行席与起草席相同，审计结论无效，须报 `BLOCKED`。

审计席结论只能取 `ACCEPTED` / `CHANGES_REQUESTED` / `BLOCKED`，写在回执 `## 一句话结果` 首行。实现席不得改审计结论；裁决由 lead 作。

## 二、固定对象与基线

| 对象 | 固定值 | 用途 |
|---|---|---|
| 审计工作副本 | `/Applications/My_everything/dsh/project-flow-author-aud` | 固定在 c5bf158 的独立 worktree；产品路径只读，只写 allowed_paths |
| setup（基线） | `86355cf6047f263029885c90751f7a0d10668735` | 签发 setup，PF-AUTHOR-01A 任务包与任务书在此提交 |
| 实现 | `0a4b346b95e024d11869727b43b1ac0b404d5122` | 被审实现提交 |
| 回执 | `c5bf15897989602c8ae9e890906010ae7659a66d` | builder 回执提交；本审计包的 `repo.head` 与 `check-return --base` |
| 审计范围 | `86355cf..c5bf158` 的实际差异 | C5 范围核对的分母 |

被审范围（01A）：可选顶层 `authoring` 的解析与语义核验（`src/core/authoring.ts` 与共享解析器 `src/core/task-package.ts`），`brief` / `dispatch` / `run` 三入口在副作用之前调用同一断言，无 `authoring` 的旧包逐字不变。

**不在本审计范围（属 PF-AUTHOR-01B）**：原件导出核验、`content_sha256` 重算与比对、缺 `authoring` 的强制拒绝接入命令、来源在任务书/提示词/台账中的呈现。审计不得因 01A 未实现这些能力而判缺陷，也不得把 01A 通过核验解读为来源的密码学或身份证明。

## 三、不得修改产品

- 只写 `allowed_paths`：本任务包、本任务书、`docs/engineering/evidence/PF-AUTHOR-01A-AUD/**`、`docs/engineering/tasks/交付-PF-AUTHOR-01A-AUD.md`、`docs/engineering/experience/GEN-PF-AUTHOR-01A-AUD.md`。
- `src/**`、`tests/**`、`docs/DESIGN.md`、`gate.json`、`package.json`、`package-lock.json`、`src/cli.ts`、`models.json`、`models.example.json`、`docs/kit/**`、`docs/engineering/plans/**`、`docs/engineering/ledger/**`、`docs/engineering/review/**`、`docs/engineering/tasks/PF-AUTHOR-01A.task.json`、`docs/engineering/tasks/任务书-PF-AUTHOR-01A.md`、`docs/engineering/tasks/交付-PF-AUTHOR-01A.md`、`docs/engineering/evidence/PF-AUTHOR-01A/**`、`docs/engineering/experience/GEN-PF-AUTHOR-01A.md` 一律只读。
- 不得修改、删除、跳过或弱化既有测试；不得改写历史任务包、回执、裁决或运行记录；不得伪造 `agent-runs.jsonl` / `quota.jsonl` 台账行。
- **不得运行 `flow gate`，不得 push，不得触碰生产环境。** 本批不需要 gate。
- 不得代 lead 作最终验收裁决，不得替 builder 补证据或改 builder 回执结论。

## 四、独立执行要求

**不得只读回执。** builder 回执（`交付-PF-AUTHOR-01A.md`）与 builder 自测日志（`docs/engineering/evidence/PF-AUTHOR-01A/**`）只能作为对照，不能作为本审计的证据。每条结论必须能追到本次实际执行的命令、实际退出码与原件位置。

**独立反例矩阵（C1）**：至少 12 个坏例 + 3 个干净例，逐例记录输入、命令、实际退出码与错误点名的字段。坏例至少覆盖：

1. `authoring` 非对象（数组 / null / 字符串）
2. `seat` 非 Astra 且无 `waiver`
3. `seat` 非 Astra 且 `waiver.substitute` 不等于 `seat`
4. `waiver` 缺 `approval_ref` / `reason` / `substitute` 任一
5. `waiver` 字段类型错（非字符串 / 空串）
6. `output_ref` 段数不为三
7. `output_ref` 含 `..` 段
8. `output_ref` 为绝对路径或含 NUL
9. `output_ref` 第二段不等于任务包 `id`
10. `output_ref` 第三段不等于 `v<plan_version>`
11. 任务包缺 `plan_version`（或该值非正整数）
12. `content_sha256` 非 64 位小写十六进制（大写、长度不对、含非十六进制字符）
13. 坏 `authoring` 与其它输入错误（非法 `experience`、非法路径声明）叠加时的先后顺序
14. `requireDeclaration=true` 时缺 `authoring` 被拒绝（纯函数层）

干净例至少覆盖：Astra 无 waiver；非 Astra 加完整 waiver 且 `substitute` 逐字等于 `seat`；Astra 附带未使用 waiver。

**三入口副作用边界（C2）**：brief 不渲染、不写 `--out`；dispatch 不生成 prompt、不新建也不改写 `--out`（已存在哨兵文件字节不变）；run 不解析候选、不启动执行器（假执行器调用计数为 0）、不写 `agent-runs.jsonl` 与 `quota.jsonl`（行数与字节不变）。失败须抛各命令既有输入错误类型、CLI 退出码 2、消息点名任务与字段、无堆栈；直接函数调用、CLI 与 `--dry-run` 行为一致。

**旧包逐字不变（C3）**：取不含 `authoring` 的既有夹具（如 `tests/fixtures/task-package/flat/task.json`、`tests/fixtures/task-package/legacy/task.json`，以及任一真实历史任务包），在 `86355cf` 与 `c5bf158` 两个版本上分别运行 `brief` 与 `dispatch`，逐字节比较 stdout 与 stderr（含警告行）与退出码。**本批不允许任何差异**；出现任何字节或退出码差异必须逐处定位并写入结论。

**质量门（C4）**：必须自己跑，不得引用 builder 日志。记录命令、工作目录、退出码、测试文件数与通过/失败/跳过分母，以及首次失败输出（如有）。

**范围与红线（C5）**：核对 `86355cf..c5bf158` 实际差异仅落在 PF-AUTHOR-01A 允许路径内；未改 gate / package / cli / models / 任务包 / 计划 / 台账；未弱化或删除既有测试；未声称 01A 已核原件或已重算摘要。

**回执与可复核性（C6）**：回执十节写全，front matter 六字段齐备；证据可复现且命令含退出码；`check-return --base=c5bf158` 退出 0。

## 五、干净临时工作副本与隔离方案

所有复跑在临时目录的干净副本中进行，**不得在本仓库工作树内运行任何会产生写入的命令**。

```bash
set -euo pipefail
MAIN=/Applications/My_everything/dsh/project-flow-author-aud
SETUP=86355cf6047f263029885c90751f7a0d10668735
IMPL=0a4b346b95e024d11869727b43b1ac0b404d5122
DELIVERY=c5bf15897989602c8ae9e890906010ae7659a66d

W=$(mktemp -d /tmp/pf-author-01a-aud.XXXXXXXX)
export TMPDIR="$W/tmp" FLOW_HOME="$W/flow-home"
unset FLOW_RUN_ID
mkdir -p "$TMPDIR" "$FLOW_HOME" "$W/fixtures" "$W/raw"

# 基线副本与交付副本各一份；--no-local 保证对象独立，--no-checkout 后按固定 SHA 检出
for pair in "base:$SETUP" "delivery:$DELIVERY"; do
  name=${pair%%:*}; sha=${pair#*:}
  git clone --quiet --no-local --no-checkout "$MAIN" "$W/$name"
  git -C "$W/$name" checkout --quiet --detach "$sha"
  test "$(git -C "$W/$name" rev-parse HEAD)" = "$sha"
done
```

**node_modules 接入方式（符号链接）**：副本不复制依赖，直接把主仓 `node_modules` 符号链接进副本，并在该副本自己的 `.git/info/exclude` 中排除该链接，使 `git status --porcelain -uall` 保持为空（主仓 `.gitignore` 的 `node_modules/` 只匹配目录，符号链接需单独排除）：

```bash
for name in base delivery; do
  ln -s "$MAIN/node_modules" "$W/$name/node_modules"
  printf '/node_modules\n' >> "$W/$name/.git/info/exclude"
  test -z "$(git -C "$W/$name" status --porcelain -uall)"
  ( cd "$W/$name" && ./node_modules/.bin/tsc -v )
done
```

链接只读使用：不得在副本内执行 `npm install` / `npm ci` / `npm update`，不得改 `package.json` 或 `package-lock.json`；`cmp "$W/delivery/package-lock.json" "$MAIN/package-lock.json"` 必须一致。副本内运行产生的临时文件必须落在 `$TMPDIR` 或 `$W` 下；运行结束后再次确认两副本 `git status --porcelain -uall` 为空，并确认主仓 `git -C "$MAIN" status --porcelain -uall` 与审计开始前一致。

**台账隔离**：`FLOW_HOME` 指向 `$W/flow-home`，`run` 的 quota 台账与操作者经验库因此不落到本仓库；C2 的 `run` 取证必须在副本或临时 `--dir` 下进行，并在证据中记录实际 `FLOW_HOME` 路径与主仓 `docs/engineering/evidence/agent-runs.jsonl`、`quota.jsonl` 审计前后字节一致（SHA-256 前后比对）。

## 六、执行顺序

```bash
cd "$W/delivery"
{ node -v; npm -v; ./node_modules/.bin/tsc -v; git --version; uname -sm; } > "$W/raw/versions.txt"

# C1：独立反例矩阵（每例记录 argv、stdout、stderr、退出码）
#   夹具写入 "$W/fixtures"，命令与原件位置记入 negative-matrix.md
# C2：三入口副作用取证（before/after 快照、哨兵字节、假执行器计数、台账行数）
# C3：两个版本上对同一无 authoring 夹具跑 brief 与 dispatch，cmp stdout/stderr
# C4：质量门
npm run typecheck
node --test tests/authoring.test.ts
node --test tests/task-package-core.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts
npm run check
npm run docs:check
git diff --check "$SETUP" "$DELIVERY"
# C5：范围与测试增删核对
git -c core.quotePath=false diff --name-status "$SETUP" "$DELIVERY"
git -c core.quotePath=false diff --stat "$SETUP" "$DELIVERY" -- tests/
```

每条命令的退出码必须落盘（如 `printf '%s\n' "$?" > "$W/raw/<name>.exit"`），原始输出留在 `$W/raw/`；归档进 `docs/engineering/evidence/PF-AUTHOR-01A-AUD/` 时保留解压后的字节与 SHA-256。

## 七、时间上限与续跑

`estimate.minutes=60`、`extensionMinutes=30`。执行器单次上限为 30 分钟：`models.json` 中 `grok-exec` 与 `dsh-audit` 的 `timeoutMs` 均为 `1800000`。因此：

- 60 分钟预算必须可分段；已有部分成果时**恢复同一会话**（记录 session id 与恢复次数），不得超时后从头重跑。
- 扩展 30 分钟仅用于首次失败后的复跑，不得用于扩大范围。
- 配额信号（429 / limit 等）才换下一个候选；登录/密钥问题立即停止并先修登录；其它失败停止并如实登记。

## 八、交件与收口

证据写入 `docs/engineering/evidence/PF-AUTHOR-01A-AUD/`：`negative-matrix.md`、`shared-assertion.md`、`side-effects.md`、`isolation.md`、`legacy-bytes.md`、`quality.md`、`scope.md`、`check-return.log` 与 `raw/`。

回执 `docs/engineering/tasks/交付-PF-AUTHOR-01A-AUD.md` 按 `output_schema.sections` 十节写全：`一句话结果`（首行为 `ACCEPTED` / `CHANGES_REQUESTED` / `BLOCKED` + 一行理由）、`变更文件`（逐行反引号仓库相对路径，且必须落在本包 `allowed_paths` 内）、`逐条判据结论`（C1–C6 分别给证据位置）、`验证证据`（命令 + 退出码 + 关键输出）、`未验证`（如实登记，不得把未执行写成已排除）、`自决记录`、`需要人工复核`、`经验系统交付检查`、`本次发现`（六字段 `- field: value`，无新增写“无新增”）、`需要决定`（无事项写“无”）。front matter 六字段 `title` / `doc_type` / `status` / `owner` / `last_verified` / `verified_against` 齐备，`owner` 填实际审计席且与 `reviewer: lead` 不同。

有通用经验时另交 `docs/engineering/experience/GEN-PF-AUTHOR-01A-AUD.md` 脱敏提案（提案性质，不得改 `docs/kit`）；无新增写“无新增”。

最终核验（在本审计交付提交上运行）：

```bash
node src/cli.ts check-return \
  --task=docs/engineering/tasks/PF-AUTHOR-01A-AUD.task.json \
  --receipt=docs/engineering/tasks/交付-PF-AUTHOR-01A-AUD.md \
  --base=c5bf15897989602c8ae9e890906010ae7659a66d
```

要求退出码 0。任何缺项、跳过、断言失败、夹具异常或与 builder 自报不一致之处，均写入结论；不得因“跑不起来”放行，跑不起来时写 `## 未验证` 且结论至少 `CHANGES_REQUESTED`。

## 九、Experience

三源检索已执行 `node src/cli.ts lesson suggest --include-kit --role=auditor --limit=3 --json`，返回 `entries=[]`；同一命令另以 `--path=src/core/authoring.ts` 与 `--tag=审计` 各跑一次，`entries` 仍为空；不带 `--include-kit` 再跑一次仍为空。JSON 报告 `operator state=ok`（7 条，`/Users/zhuzhaoqi/.project-flow/experience/ledger.md`）、`kit state=ok`（17 条）；项目台账 `docs/engineering/ledger/经验台账.md` 存在且可读（含 L-001、L-002），命令未单独回报项目台账状态字段。operator ledger: no match; project ledger: no match; generic library: no match。未注入候选。

审计席在回执 `## 经验系统交付检查` 写明采用 / 未采用（理由）/ 新增；`## 本次发现` 有新增时按触发信号、一句话结论、证据、适用范围、失效条件、复核日期写六行 `- field: value`，无新增写“无新增”。

## 十、未验证与待决

- `authoring.content_sha256` 由 lead 用与 PF-AUTHOR-01A 相同的算法计算并回填；尚未由 01B 实现独立重算，不构成来源的密码学证明。
- 审计执行席尚未由 lead 最终确认；若最终执行席与本包起草席相同，本包须重写或由负责人另行授权。
- `authoring.waiver.approval_ref` 引用的是负责人对话消息 ref 与计划 57 提交，不是独立审批系统记录；如需更强证明，由负责人在仓库内补一条批准记录。
- 本审计不核验起草来源原件与内容摘要（属 PF-AUTHOR-01B），因此不能对“起草来源真实”给出结论。
