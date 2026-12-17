# C3 写集、修复前后版本与影响面

## 冻结写集与实际 diff

任务包允许路径：

- `src/core/archive-inventory.ts`
- `scripts/archive-inventory.mjs`
- `tests/archive-inventory.test.ts`
- `docs/engineering/tasks/交付-PF-ARCHIVE-INVENTORY-01.md`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/**`

基线：`1a682b60a2e49841a7cb8d91f397b1dea0b154f6`（当前候选仓 detached HEAD 起点，与任务包 `repo.head` / `delivery.base` 一致）。

实现/测试提交（候选源提交，可定位）：

- commit `e4b0998625daea5b32e5a3fe52bf2b752ae2f5f4`（`feat(pf): rebuild read-only archive inventory candidate`）
- `git diff --name-status 1a682b60...e4b09986` 实际输出（原件 `raw/scope-d1-diff.txt`）：
  - `A scripts/archive-inventory.mjs`
  - `A src/core/archive-inventory.ts`
  - `A tests/archive-inventory.test.ts`
- `git diff --stat`：3 files changed, 3179 insertions(+)。

证据与回执提交（候选交付提交）：在本回执与 `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/**` 落盘后提交，位于 `e4b09986` 之后、仍以 `1a682b6` 为 base；实际最终路径由 `check-return --base=1a682b6...` 与回执 `## 变更文件` 机械核对（见 `raw/check-return.log` 与最终复跑输出）。未改 `.flow.json`、`gate.json`、`package.json`、`package-lock.json`、`models*.json`、`docs/kit/**`、任务包/任务书、计划、台账、`src/cli.ts`、已有测试/实现文件；未运行真实 gate/push/merge/发布，未删真实资源、未改权限、未写个人配置。

## 修复前后版本

- **历史丢失提交 `ab1b817` 在本仓库不可用**：`git cat-file -e ab1b817^{commit}` 退出 128（`fatal: Not a valid object name`，见 `raw/scope-d1-diff.txt`）；未从外部寻找、未执行任何历史命令。
- **Before（基线）**：`1a682b60a2e49841a7cb8d91f397b1dea0b154f6`， `git diff` 显示上述三文件均不存在（`A` 新增）；没有可回放的旧实现版本。
- **After（重建候选源）**：`e4b0998625daea5b32e5a3fe52bf2b752ae2f5f4`，新增只读盘点核心、用户 CLI 入口与正反例/守卫测试；随后提交包含本证据与回执。未声称恢复历史 SHA 或沿用旧审计。

## 影响面回归

- 定向测试：`TMPDIR=/tmp node --test tests/archive-inventory.test.ts` → exit 0；tests 4 / pass 4 / fail 0（`raw/targeted-tests.log`）。
- 类型检查：`npm run typecheck` → exit 0（`raw/typecheck.log`）。
- 全量套件真实尝试：`npm run check` → **exit 1**；tests 1218 / pass 1182 / fail 36（`raw/npm-check.log`）。新增的 4 个 `archive-inventory` 测试在完整套件中全部通过（日志第 42–45 行）；36 个失败均为环境相关既有测试（非本包文件）：
  - 沙箱默认 `TMPDIR=/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/builders/PF-ARCHIVE-INVENTORY-01/scratch`，而 `/Users/zhuzhaoqi` 自身是一个 Git 仓库（`git -C /Users/zhuzhaoqi rev-parse --show-toplevel` → `/Users/zhuzhaoqi`），导致依赖“genuine non-git scratch dir”的既有测试失败；将 `TMPDIR=/tmp` 后同一类测试通过（例如 `Q5 invalid --base...` exit 0，见 `raw/env-control.log`）。
  - 本包未修改任何既有源码/测试，diff 仅新增三个源/测试文件与证据/回执；完整套件全绿在本沙箱环境未取得，按要求保留失败状态并列为未验证。
- 未运行 `flow gate`、`git push`、合并、发布、正式审计/签署或任何真实资源删除/prune。
