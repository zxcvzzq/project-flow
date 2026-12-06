# PF-AUTHOR-01A-AUD 三入口副作用

工作目录：`/tmp/pf-author-01a-aud.JhAa8sBx/delivery`（`c5bf158`）。坏包是 `raw/fixtures/side-bad-seat.json`：`id=AUD-MATRIX`，seat `nobody`，无 waiver，并带 `estimate.primary=ghost`（若候选解析发生，后续会报未知 primary）。哨兵正文固定为 `SENTINEL-BYTES-v1\n`，SHA-256 `c916f0d1d3e50b3a17b8050566ec6c80c752bbcc3eccf8ea63dc1fe218626b18`。原件在 `raw/side/`。

直接函数与 CLI 的产品消息相同：`Task package "AUD-MATRIX" field authoring.seat must be "Astra" or be covered by authoring.waiver.substitute (got "nobody").` 正文不出现 `ghost`。stderr 无应用堆栈。

观察到的 hint 是通用任务包 hint（`Fix the --task file to follow the flat top-level task package model...`），不是 `src/commands/brief.ts:276`、`src/commands/dispatch.ts:381`、`src/commands/run.ts:474` 里那句 authoring 专用 hint。原因：解析器先把 `AuthoringError` 包成 `TaskPackageError`，入口在专用 catch 之前就按既有输入错误返回。专用 hint 这次没有出现。退出码、错误类型、字段名和下面的字节结果仍然成立。该事实记为回执 F1（P2），不推翻本页的副作用结论。

## brief

- 直接调用 `generateBrief({ taskPath, outPath:<新路径>, force:true })` 抛 `BriefInputError`，字段 `authoring.seat`。新路径的父目录未创建。
- CLI `node src/cli.ts brief --task=<坏包> --out=<不存在的 out.md>` 退出码 2，stdout 为空，out 文件不存在。
- CLI 对已存在哨兵 `--out` 退出码 2，哨兵 SHA-256 前后相同，正文仍为 `SENTINEL-BYTES-v1\n`。
- CLI `brief --dry-run` 退出码 2，但正文是 `Unknown option '--dry-run'`。brief 没有该旗标（`src/cli.ts` 不在本批差异里）。这不是 authoring 路径。authoring 失败的对照是直接函数与无 `--dry-run` 的 CLI。

## dispatch

- 直接调用 `buildDispatchPrompt({ taskPath, outPath:<新路径>, force:true })` 抛 `DispatchInputError`，字段 `authoring.seat`。新文件未创建，stdout 概念上无提示词（函数抛出）。
- CLI 新建 `--out`：退出码 2，stdout 为空，文件不存在。
- CLI 已存在哨兵：退出码 2，哨兵 SHA-256 不变。
- CLI `dispatch --dry-run` 同样是 `Unknown option '--dry-run'`，退出码 2。dispatch 没有该旗标。

## run

假执行器是 `node -e`，被调用时向 `/tmp/pf-author-01a-aud.JhAa8sBx/side/executor-calls.txt` 追加 `called`。`models.json` 在 `/tmp/pf-author-01a-aud.JhAa8sBx/side/run-project/`，不是本仓库。

- 直接 `runTask({ dryRun:false, profile:probe })` 抛 `RunInputError`，字段 `authoring.seat`。
- CLI `node src/cli.ts run --task=... --models=... --profile=probe --dir=<run-project>` 退出码 2，stdout 为空，消息同上，无堆栈。
- 直接 `runTask({ dryRun:true })` 与 CLI `--dry-run` 同样抛/打印 `authoring.seat`，CLI 退出码 2。三条路径的字段句子一致。
- 三次之后标记文件仍不存在（调用计数 0）。`run-project` 下只有 `models.json` 与 `task.json`，没有 `docs/engineering/evidence/agent-runs.jsonl` 或 `quota.jsonl`。`FLOW_HOME` 下没有任何文件。

## 正对照（说明标记机制有效）

另用合法 Astra 声明的包 `AUD-POS`，同一假执行器：

- `--dry-run` 退出码 0，当时尚未写标记。
- 随后非 dry-run 退出码 1，stdout 含 `fake0 / bead0 → failed: Receipt is missing or empty.` 标记文件内容为单行 `called`。假执行器被调用了一次，因此上面的 0 次不是标记写坏。
- 这次正对照的台账只出现在 `/tmp/pf-author-01a-aud.JhAa8sBx/side/run-positive/docs/engineering/evidence/`（agent-runs 450 字节、quota 332 字节）。本仓库两份台账哈希不变，见 `isolation.md`。
