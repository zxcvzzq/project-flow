# PF-AUTHOR-01A-AUD 范围与声明

比对范围：`86355cf6047f263029885c90751f7a0d10668735..c5bf15897989602c8ae9e890906010ae7659a66d`。中间提交为 `0a4b346b95e024d11869727b43b1ac0b404d5122`（实现）与 `c5bf15897989602c8ae9e890906010ae7659a66d`（builder 回执）。主仓在审计时的 HEAD `e28cb94` 只新增本审计任务包与任务书，不计入 01A 产品差异。

## git diff --name-status

22 个路径，全部落在 PF-AUTHOR-01A 的 `allowed_paths` 内：

| 状态 | 路径 | 允许项 |
|---|---|---|
| M | `docs/DESIGN.md` | 精确路径 |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/check-return.log` | `docs/engineering/evidence/PF-AUTHOR-01A/**` |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/docs-check.log` | 同上 |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/legacy-diff.md` | 同上 |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/negative-matrix.md` | 同上 |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/npm-check.log` | 同上 |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/red-before-green.green.log` | 同上 |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/red-before-green.red.log` | 同上 |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/targeted-tests.log` | 同上 |
| A | `docs/engineering/evidence/PF-AUTHOR-01A/typecheck.log` | 同上 |
| A | `docs/engineering/tasks/交付-PF-AUTHOR-01A.md` | 精确路径 |
| M | `src/commands/brief.ts` | 精确路径 |
| M | `src/commands/dispatch.ts` | 精确路径 |
| M | `src/commands/run.ts` | 精确路径 |
| A | `src/core/authoring.ts` | 精确路径 |
| M | `src/core/brief.ts` | 精确路径 |
| M | `src/core/task-package.ts` | 精确路径 |
| A | `tests/authoring.test.ts` | 精确路径 |
| M | `tests/brief.test.ts` | 精确路径 |
| M | `tests/dispatch.test.ts` | 精确路径 |
| M | `tests/run.test.ts` | 精确路径 |
| M | `tests/task-package-core.test.ts` | 精确路径 |

对 forbidden 集合（`gate.json`、`package.json`、`package-lock.json`、`src/cli.ts`、`models.json`、`models.example.json`、`plugin/mcp-server.mjs`、`docs/kit`、`docs/engineering/plans`、`docs/engineering/ledger`、`docs/engineering/tasks/PF-AUTHOR-01A.task.json`、`docs/engineering/tasks/任务书-PF-AUTHOR-01A.md`、`docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/quota.jsonl`，以及任务包列出的 `src/core/models.ts`、`src/core/contract-seal.ts`、`src/core/rules.ts`、`src/commands/check-return.ts`、`src/commands/gate.ts`、`src/commands/auto.ts`）执行 `git diff --name-only <这些路径>`，输出为空。

`src/cli.ts` 无差异，因此没有新增 CLI 命令或参数。`docs/engineering/experience/GEN-PF-AUTHOR-01A.md` 在允许集内但本范围没有该文件。

## 测试增删

`git diff --numstat` 对 `tests/`：

```text
224  0  tests/authoring.test.ts
65   0  tests/brief.test.ts
77   0  tests/dispatch.test.ts
111  0  tests/run.test.ts
48   0  tests/task-package-core.test.ts
```

只有新增行，没有删除行，没有删除文件。新增行检索 `.skip`、`.only`、`test.todo`、`it.skip`、`describe.skip` 无命中。没有看到删除断言或把既有测试改成跳过。

## 声明

`docs/DESIGN.md:942` 起的 §6.2.2 写明 01A 只核形状与包内一致性。`docs/DESIGN.md:965` 原文包括：does not read any exported original, does not recompute or compare `content_sha256`；原件核验、摘要重算与强制拒绝属 PF-AUTHOR-01B。

`docs/engineering/tasks/交付-PF-AUTHOR-01A.md` 的一句话结果写「不核原件、不重算摘要、不强制缺来源包（属 PF-AUTHOR-01B）」。同回执未验证节写「不读取任何原件导出、不重算或比对 content_sha256」。检索该范围新增行，没有「01A 已核验原件」或「已重算内容摘要」的肯定声明。

本审计自己用 G01 观察了形状通过与文件哈希不相等，没有把该观察说成产品已重算摘要。
