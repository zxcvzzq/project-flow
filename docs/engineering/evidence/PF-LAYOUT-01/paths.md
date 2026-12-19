# PF-LAYOUT-01 / C2 — 纯生成、反向分类与往返

观察对象：`src/core/fixed-layout.ts` 的 `PATH_REGISTRY`、`generateLayoutPath`（第 2921 行）、`classifyLayoutPath`（第 2968 行）；测试 `tests/fixed-layout.test.ts` 的 C2 用例（第 288–386 行）。执行者 identity 同 `registry.md`。

## 纯函数边界

生成与分类只读取已冻结的内存登记表和传入参数：模块不导入 `node:fs`、`node:child_process` 或访问 `process.env`；这两条路径不调用 Git、不查看磁盘、不读环境。`locateLayoutWorkspace` 是唯一允许调用默认有界只读 Git 探针的导出函数。生成与分类返回冻结对象，输入参数不被改写。

## 全量往返（92/92）

测试对全部 92 条 resolvable 行逐一生成独立参数；按模板直接用字符串替换计算独立期望路径，不用实现辅助函数；断言生成路径逐字等于期望，id/root/template/kind/params 正确，重复生成 deepEqual，原参数对象序列化不变。对每个期望路径调用 `classifyLayoutPath(entry.root, expected)`，断言分类与生成一致，再用分类所得 id/params 重新生成，路径再次相同。目录模板以 `/` 结尾时 kind 为 directory，其余为 file。

## 12 个必测模板的实际期望值

| 模板 | 输入要点 | 生成并分类往返的路径 |
|---|---|---|
| task | taskId=PF-LAYOUT-01 | `docs/engineering/tasks/PF-LAYOUT-01.task.json` |
| book | 同上 | `docs/engineering/tasks/任务书-PF-LAYOUT-01.md` |
| receipt | 同上 | `docs/engineering/tasks/交付-PF-LAYOUT-01.md` |
| latest-gate | 无参 | `docs/engineering/evidence/gate-latest.json` |
| draft-task | session-1 / PF-LAYOUT-01 / n=2 | `.pf/authoring/drafts/session-1/PF-LAYOUT-01/v2/PF-LAYOUT-01.task.json` |
| issued-task | PF-LAYOUT-01 / n=3 | `.pf/authoring/issued/PF-LAYOUT-01/v3/PF-LAYOUT-01.task.json` |
| tree | r-1 / attempt=2 | `.pf/worktrees/r-1/2/` |
| attempt | r-1 / attempt=2 | `.pf/runs/r-1/attempts/2/manifest.json` |
| operation | operation-1 | `.pf/operations/operation-1/manifest.json` |
| review-pack | batch-1 / export-1 | `.pf/exports/batch-1/export-1/review.md` |
| runner | sample-project-0123456789abcdef | `runner-ledger/projects/sample-project-0123456789abcdef/docs/engineering/evidence/agent-runs.jsonl` |
| events | 64 位 a 的 projectKey | `projects/<a×64>/events.jsonl` |

重复任务编号（`PF-LAYOUT-01` 与 `pf_layout-01`）会区分同名模板的 session 输入；最大安全整数版本、闰日日期、中文文件名、16 位纯 key runner 和带点名 runner 均往返。

## 同名异根、静态优先、目录边界

- 四组错根被拒：根 W 的 task 路径、根 C 的 `.pf/layout.json`、根 H 的 worktree 路径、根 J 的 runner 路径；合法时同路径只在所属根分类成功。
- 静态优先：`docs/engineering/evidence/gate-latest.json` 分类为 `latest-gate`，`runs.jsonl` 为 `command-log`，`.pf/layout.json` 为 `layout`，`.pf/tmp/operations2/2/` 为静态 `tmp` 而非动态 `operation-tmp`。
- 目录边界：`tree` 的目录必须以 `/` 结尾，其下额外文件；`evidence/.../other.json`、`sub/manifest.json`；`operation-1/` 末尾斜线；`operations/2/extra.txt`；`plans/sub/a.md`；`docs/design/a.md/extra` 等超出模板全长的路径被拒为 unknown。`.pf/tmp/operations/2/` 正确分类为 `operation-tmp`。

## 实测命令与结果

- `node --test tests/fixed-layout.test.ts` → 退出 0；`logs/targeted-green-04.log`：8/8 pass，含 C2。
- 整个用例前后 `JSON.stringify(PATH_REGISTRY)` 相同；登记表只读约束见 C1。

