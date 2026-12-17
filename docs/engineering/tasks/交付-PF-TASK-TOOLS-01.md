---
title: 交付记录 · PF-TASK-TOOLS-01
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-dsh-deepseek
last_verified: 2026-12-18
verified_against: 085539f490365d68a1cb3208656174a603f347e6
---

# 交付记录：PF-TASK-TOOLS-01 · task new 与 validate 的角色化合同

## 一句话结果

在本地隔离候选树新增公开 `flow task new` / `flow task validate`：复用既有 task-package parser 与 brief parser/renderer，按角色生成并校验最小任务包，解析真实 commit、显式绑定本角色回执与证据目录，对六类故障输入（acceptance、数组 experience、中间通配、坏 doc_impact、TBD、跨角色写路径）给出字段级修复示例并退出非零，且 `task validate` 只读不扩张写集；实现提交为 `085539f490365d68a1cb3208656174a603f347e6`。

## 变更文件

- `src/cli.ts`
- `src/commands/task.ts`
- `src/core/task-package.ts`
- `tests/task-tools.test.ts`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/positive.md`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/negative.md`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/manifest.json`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/raw/positive.log`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/raw/negative.log`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/raw/task-tools.test.log`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/raw/task-package-core.test.log`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/raw/typecheck.log`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/raw/npm-check-partial.log`
- `docs/engineering/evidence/PF-TASK-TOOLS-01/raw/check-return.log`

回执自身按本仓惯例不列入变更文件清单（check-return 的 CR-12 在比较时排除回执路径）。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | `src/commands/task.ts` 的 `createRoleTaskPackage`/`buildRoleTaskPackage` 与 `src/cli.ts` 的 `runTaskNew`/`runTaskValidate` 暴露公开 `task new`/`task validate`。实测为 builder 与 auditor 各生成一包并验证：`--commit=085539f490365d68a1cb3208656174a603f347e6 --dir=.`，两包 `validate` 均 exit 0，`repo.head`/`delivery.base` 解析为完整真实 OID；builder 含代码/测试权限（`read_only:false`、`requireCommit:true`、`checkReturn:true`），auditor 只读（`read_only:true`、仅本角色回执与证据、`forbidden_paths` 含 `src/**`/`tests/**`）。同一 `--out` 重跑 `task new` exit 2 且原文件字节不变（前后 SHA-256 均 `d10f7f5e...77599`）。原始命令/输出见 `positive.md`、`raw/positive.log`；测试见 `raw/task-tools.test.log`（T1/T2）。 |
| C2 | 满足 | `src/core/task-package.ts` 的 `validateTaskPackageRoleContract` 与 `diagnoseTaskPackageParseError`/`fixForTaskField` 复用共享 parser/brief 诊断字段并给修复示例；逐例实测 exit 1：acceptance→`field=acceptance`+`criteria` 示例；数组 experience→`field=experience` object 示例；中间通配 `src/*.ts`→`field=allowed_paths[2]`；坏 doc_impact（空 update/绝对路径/非对象）→`doc_impact.update`/`doc_impact.update[0]`/`doc_impact`；TBD（objective/repo.head）→`field=objective`/`repo.head`；跨角色写路径（builder 声明 `-AUD` 回执/证据、auditor 声明 builder 回执与 `src/cli.ts`）→`CROSS_ROLE_WRITE_PATH`/`ROLE_READ_ONLY_PATH`；写集扩张 `docs/engineering/**`→`WRITE_SET_EXPANSION`；伪造 commit→`INVALID_COMMIT`；`task new` 不存在 commit exit 2 不落盘。每例输入前后 SHA-256 相同、目录文件列表不变（validate 只读，不扩充/归一化写集）。详见 `negative.md`、`raw/negative.log`；测试 T3–T6。 |
| C3 | 满足（受环境/时间限制项见未验证） | `git diff --name-only 1a682b60a2e49841a7cb8d91f397b1dea0b154f6...HEAD` 实际变更只落本包冻结写集（`src/cli.ts`、`src/commands/task.ts`、`src/core/task-package.ts`、`tests/task-tools.test.ts`、`docs/engineering/evidence/PF-TASK-TOOLS-01/**`、本回执）；回执列 C1/C2 命令、退出码、原件路径与未验证；修复前后版本（故障包 exit 1 vs 修复/干净包 exit 0）与影响面回归见验证证据；证据清单 `manifest.json` 记录相对路径、大小、SHA-256、来源 actor、时间、目标提交 D，缺失项注明原因。 |

## 验证证据

**先红**：对故障输入运行 `node src/cli.ts task validate --task=<faulty.task.json> --dir=. --json`，实际 exit 1（13 例均 exit 1；例：acceptance 例输出 `FIELD_UNSUPPORTED field=acceptance` + `PARSE_ERROR field=criteria`，`src/*.ts` 例输出 `UNSUPPORTED_PATH_DECLARATION field=allowed_paths[2]`，跨角色回执例输出 `CROSS_ROLE_WRITE_PATH field=allowed_paths[2]`）；`task new` 指定不存在 commit 实际 exit 2 且 `output_created=false`。完整原始输出与副作用观察：`docs/engineering/evidence/PF-TASK-TOOLS-01/raw/negative.log`、`negative.md`。

**后绿**：对 `task new` 生成的干净 builder/auditor 包运行同一 `task validate` 命令，实际 exit 0，`ok:true`、`errors=[]`；`task new` 生成命令 exit 0 并写出 1611/1709 bytes 两个包；同名重跑 exit 2 保留原件。完整原始输出：`docs/engineering/evidence/PF-TASK-TOOLS-01/raw/positive.log`、`positive.md`。
修复前后可定位对象：故障输入文件与修复后包文件均在 `raw/negative.log` 中记录命令前后 SHA-256；实现版本 D=`085539f490365d68a1cb3208656174a603f347e6`（`git rev-parse HEAD`）。字段级修复示例直接来自实际 CLI 输出（如 `acceptance`→`"criteria": [{"id":"C1",...}]`、`allowed_paths[2]`→精确路径或本任务 evidence `/**`、跨角色→仅本任务回执+证据示例）。

**测试与类型检查（实际退出码）**：
- `npm run typecheck` → exit 0（`raw/typecheck.log`）。
- `node --test tests/task-tools.test.ts` → exit 0，`tests 7 / pass 7 / fail 0`（`raw/task-tools.test.log`）。
- `node --test tests/task-package-core.test.ts` → exit 0（`raw/task-package-core.test.log`）。
- 会话内定向相关回归 `node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/brief.test.ts tests/brief-core.test.ts tests/cli.test.ts` → exit 0，`tests 93 / pass 93 / fail 0`（命令实际执行；未单独落盘原始日志，受时间预算限制）。
- `npm run check`（typecheck + 全量 tests）：在软预算压力下中途终止，未得到完整最终退出码；原始输出 `docs/engineering/evidence/PF-TASK-TOOLS-01/raw/npm-check-partial.log` 第 298–299 行记载 9 项失败、58 项取消；第 306–422 行列出 9 个 `tests/agent-runs.test.ts` 失败条目。保留原始日志（包括原写的 10 项）；临时目录归因及完整全量回归均未验证。

**check-return 自检**：命令 `node src/cli.ts check-return --task=/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/builders/PF-TASK-TOOLS-01/input/PF-TASK-TOOLS-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-TOOLS-01.md --repo=. --base=1a682b60a2e49841a7cb8d91f397b1dea0b154f6`，实际输出与退出码见 `raw/check-return.log`（exit 0，errors=0）。

### 回执修订：B1-FIX-01

- F01：`repo.head` 和 `delivery.base` 均由共享合同检查大小写混合的占位符；命令仅在该字段已有占位符错误时跳过 Git 校验。普通错误引用报告具体字段，有效引用返回完整提交 OID。
- F02：合法 `criteria` 搭配单一旧字段，只为该旧字段返回一次 `FIELD_UNSUPPORTED`；缺 `criteria` 时另报必填错误。保留原生成包和读路径兼容。
- F03：修正历史失败计数，原日志字节未修改。旧表述可按直接父提交 `cc25c98072a16516e77b18bfb089c1377180026b` 的原回执回放。
- 本轮证据独立保存，Builder 先红后绿对照不计独审；59 项原独审重放、全量回归及历史临时目录归因仍待验证。

## 未验证

- 独立审计/AST 审核与正式 gate、签批、发布均未执行（本席是 builder，不设置正式状态，不运行 gate/audit/push/merge）。
- `npm run check` 全量套件未完成（历史日志显示 9 项失败、58 项取消；临时目录归因未验证）；需在 `TMPDIR` 为真正非 git 目录的宿主重跑全量并记录最终退出码。补全人：lead/独立审计。
- 生成包对既有 `brief` 的兼容仅在 T1 定向验证（exit 0），未纳入全量回归日志。
- 历史 SHA `c435a7b` 在本仓库不存在（`git cat-file -t c435a7b` exit 128），未恢复、未声称恢复；此前未签复检记录未作为证据使用；无历史审计结论可适用。
- 未验证 `task new`/`task validate` 在非 macOS/不同 Node minor 版本、真实外部 auditor 会话、以及隐藏边界（超大文件/并发写同名）下的表现；并发覆盖由 `wx` 独占创建实现，未做并发压力测试。

## 自决记录

- 接口采用 `task new --id --role --commit [--dir --out --allowed ...]` 与 `task validate --task [--dir --role]`，并支持 `--head` 作为 `--commit` 别名；理由：冻结合同只命名命令未冻结 flag，沿用仓内 `brief`/`check-return` 的 `--task/--out/--dir/--json` 习惯并显式传 commit；影响：后续如需统一 flag 名可保持别名兼容。
- `task new` 不提供 `--force`，以 `wx` 独占创建保证同名重跑保留原件；理由：C1 明确要求保留原件；影响：替换旧包需人工移除或换路径。
- 校验失败退出码取 1（报告对象，与 doc check/check-return findings 一致），读/用参错误取 2；理由：验证发现不是工具崩溃；影响：调用方按非零即可判定失败。
- 依赖证据：`raw/npm-check-partial.log` 保留中止时输出；基线环境归因待复核，未把未完成全量测试写成通过。
- 未改 `docs/DESIGN.md`/README（写集外）；新增命令帮助已写入 `src/cli.ts` 的 `USAGE`。

## 需要人工复核

- 全量 `npm run check` 需在非 home-git 的 `TMPDIR` 环境重跑并补日志（验证 9 项失败及 58 项取消的影响，不能预设临时目录归因）。
- `task new`/`validate` 的 flag 命名与退出码（validate=1 findings、new=2 conflict/input）是否符合后续批次约定，请 lead/Dot 复核。
- 若独立审计认为应把 `--repo` 等别名或 `task validate --json` 字段加入正式合同，需下一轮新包决定；本包未扩写集外的既有合同文档。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受将全量 `npm run check` 未完成（原始失败归因待证 + 时间盒）登记为未验证，并在非 home-git 的 `TMPDIR` 下补跑全量，而不是退回本包？
- options: (A) 接受本候选并按补跑清单重跑全量后交 Sol；(B) 退回补齐全量日志后再送审；(C) 要求扩展 `task new/validate` flag 合同（需另开包）。
- recommendation: A——本包 C1/C2 已有可复算正反例、T1–T7 与相关 93 例通过，未验证项与原始失败记录已列明；全量补跑可独立完成且不改变实现。
- consequence: 选 B 会消耗一次退修/测试预算；选 C 会扩大本包冻结范围；选 A 则独立审计需在自身隔离环境重跑全量与反例。

## 经验系统交付检查

- 采纳候选 `LESSON-GEN-012`（验收判据可见证据）：本回执与 `positive.md`/`negative.md` 为 C1/C2 保留实际命令、退出码、字段级输出、输入前后 SHA-256 与目录副作用观察，证据路径均可定位；未采信口头通过声明。
- 未采用 `OP-005`/`OP-006`：依任务包冻结理由，本片优先采用仓内快照条目；未额外注入泛标签命中。
- 新增经验：无新增（本次发现写 `无新增`）。

## 本次发现

无新增
