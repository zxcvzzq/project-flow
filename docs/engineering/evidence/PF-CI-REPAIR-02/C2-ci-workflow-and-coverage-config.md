# C2 — CI workflow、覆盖率统计范围与 RUNBOOK 最小同步

- 比较基线：`S_CI=a561b5fcf509dc3b0b2b52840907a01df9f4ccf3`；三项改动均在 Phase 1 提交 `a21708f7`，`D_CI` 未再改它们。
- 原件：`logs/C2-phase1-config.diff.txt`（67 行 unified diff）、`logs/C2-static-checks.txt`。

## `.github/workflows/ci.yml`

- `on:` 保留 `push: branches: [main]` 与 `pull_request:`，新增 `workflow_dispatch:`；
- `jobs.check.runs-on: macos-latest`、`timeout-minutes: 30`；
- `actions/checkout@v4` 新增 `with: fetch-depth: 0`；
- 原样保留：`permissions: contents: read`、`concurrency`、`actions/setup-node@v4`（`node-version-file: .nvmrc`、`cache: npm`）、无 secrets、不跑 gate，以及 6 个 run 步骤顺序 `npm ci` → `npm run typecheck` → `npm run test:coverage` → `npm run docs:check` → `npm run deps:check` → `npm run build`。
- 文件 SHA-256：`e9e8fbcb4287f5e92476c02c8b7a289407ae849156da85884e67f530595e0d45`。

## `package.json`

- 仅 `scripts["test:coverage"]` 增加 `--test-coverage-include='src/**'`，现值为：

```text
node --test --experimental-test-coverage --test-coverage-include='src/**' --test-coverage-exclude='tests/**' --test-coverage-lines=88 --test-coverage-branches=68 --test-coverage-functions=94 tests/*.test.ts
```

- 阈值 `88/68/94` 与 `--test-coverage-exclude='tests/**'` 原样保留；未改版本号、其它脚本或依赖项。
- 无 `dependencies` 字段（0 生产依赖）；`hasDevDependencies=true`；`package-lock.json` 对 `S_CI` 零改动（`git diff --quiet` exit 0）。
- 文件 SHA-256：`2eb71b6b24078e1692c681d946c196f100d60ec61e12ff2e15d1557afa735b5a`。

## `docs/RUNBOOK.md`（第 7、9 节）

- 第 7 节：`test:coverage` 说明改为统计 `src/**`，补充“scripts 等 helper 与 `/tmp` 夹具不稀释 all files，88/68/94 阈值不变”的说明；
- 第 9 节：CI 说明同步 `macos-latest`、30 分钟超时、`fetch-depth: 0`、`workflow_dispatch` 与私仓 macOS 分钟 10× 计费提示；
- 未改其它章节；文件 SHA-256：`088414cb49aac617902390f8a5349732b65393ce5bda2ac7fcebb2bb31430cd5`。
- DOC-01：`docs/RUNBOOK.md` 已列入回执 `## 变更文件`，由 C5 的 `delivery check` 核验。

## 边界／不变项

- `git diff --quiet S_CI HEAD -- package-lock.json` → exit 0；
- `docs/DESIGN.md`、`docs/engineering/audit/evidence.json`、`.nvmrc`、`tsconfig.json`、`tsconfig.build.json` 对 `S_CI` 零 diff；
- `src/core/scheduler.ts`、`src/core/progress.ts`、`src/core/agent-runs.ts`、`src/core/role-session-ledger.ts`、`dsh-pf-route-config` 等禁改文件零 diff（见 `logs/C2-static-checks.txt`）。
