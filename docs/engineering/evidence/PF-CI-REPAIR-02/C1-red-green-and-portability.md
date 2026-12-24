# C1 — 先红后绿与跨版本 Git / 非本机节点路径兼容（含 Phase 2 custody 静态哈希同步）

- 任务：`PF-CI-REPAIR-02`（v2，role builder）
- 血缘：`S_CI=a561b5fcf509dc3b0b2b52840907a01df9f4ccf3` → Phase 1 候选 `a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83` → `S_CI_R1=33bb404c4c55351ec875d81d45cbb6e36f82bb20`（tree `200251f395c6bc98c8f4e68a3981f6a64b0a1394`）→ `D_CI`（见回执）
- 日志：Phase 1 原件在 `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/`；Phase 2 原件在 `docs/engineering/evidence/PF-CI-REPAIR-02/logs/`。

## Phase 1（a561b5fc → a21708f7）：Git ≥2.45 gitfile 文案与 hostedtoolcache 节点路径

### 先红（exit 1）

- 临时只撤 `src/core/fixed-layout.ts:3210` 的 `|| combined.includes('gitfile does not point to a valid repository')` 新分支与 `tests/role-view-wiring.test.ts` 的节点路径归一化；回退原件：`logs/phase1/C1-red-temporary-revert.diff`。
- 命令：`node --test tests/fixed-layout.test.ts tests/agent-runs.test.ts tests/role-view-wiring.test.ts`
- 真实结果：**exit 1**；`ℹ tests 57 / ℹ pass 55 / ℹ fail 2 / ℹ cancelled 0 / ℹ skipped 0`（`logs/phase1/C1-red-targeted.exitcode`、`logs/phase1/C1-red-targeted.log`）。
  - `C5 real failures and controllable probe doubles fail closed and name a stage and reason`：`actual: 'GIT_PROBE_FAILED'` vs `expected: 'NOT_A_REPOSITORY'`（probe double 注入 Git ≥2.45 的 `fatal: gitfile does not point to a valid repository: /tmp/.../.git`）。
  - `C5: hostedtoolcache node path reproduces the CI hash then normalizes to the baseline`：`actual: '5ad57265095f9816c0e433a693b0423b4ce8e957c3d321c7fdfdc4461c66ac72'` vs `expected: '0dbb9585854a16dcc621736b1463f61897d53879f095cdabcc3f9dd5a9cc76c4'`。
- 同组 `tests/agent-runs.test.ts` 的新版 Git fake-git shim 回归在旧逻辑下通过（`agent-runs.ts` 本就 fail-closed）；`tests/agent-runs.test.ts:479` 的正则已兼容新旧文案。

### 后绿（exit 0）

- 仅改 `src/core/fixed-layout.ts:3210` 新增该子串的 `NOT_A_REPOSITORY` 分类；`tests/role-view-wiring.test.ts` 先断言 rendered `process.execPath` 存在于 stdout，再按 `shellQuote` 规则精确归一化至 `/usr/local/bin/node`（`BASELINE_RUN_DRY_RUN_SHA256` 常量与 `explicit.stdout === base.stdout` 均原样保留）。
- 同一命令：**exit 0**；`ℹ tests 57 / ℹ pass 57 / ℹ fail 0 / ℹ cancelled 0 / ℹ skipped 0`（`logs/phase1/C1-green-targeted.exitcode`、`logs/phase1/C1-green-targeted.log`）。

## Phase 2（S_CI_R1 → D_CI）：custody 静态哈希同步

触发：Phase 1 的 7 文件改动令 `tests/fixed-layout-custody.test.ts` 的 2 条历史 SHA-256 校验失配；按 `CI-REPAIR-02-SCOPE-AMENDMENT.md` v2，仅扩权该测试文件做静态哈希同步。

### 先红（exit 1，S_CI_R1 上未同步 custody）

- 命令：`node --test tests/fixed-layout-custody.test.ts`
- 真实结果：**exit 1**；`ℹ tests 27 / ℹ pass 25 / ℹ fail 2 / ℹ cancelled 0 / ℹ skipped 0`（`logs/C1-custody-red.exitcode`、`logs/C1-custody-red.log`）。
  - `unchanged historical input mismatch for src/core/fixed-layout.ts`
  - `original sha256 drift: src/core/fixed-layout.ts`（actual `d6534bf6010664475ce718399a685d12976d1e8a0792c10cb3df7b2de6aa6c2e` vs expected `53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a`）

### 最小静态同步（仅 `tests/fixed-layout-custody.test.ts`，+7/−3）

- `HISTORICAL_TEST_SHA256` 新增 `'src/core/fixed-layout.ts'` 的历史值 `53540ad7...`（原两条历史值原样保留）；
- `MIGRATED_TEST_SHA256` 写入已审新值 `'src/core/fixed-layout.ts' = d6534bf6...`、更新 `'tests/fixed-layout.test.ts' = 55c8de45...`（`tests/fixed-layout-init.test.ts` 原值 `d6c8aab7...` 原样保留）；
- 第 1123 行新增 `assert.equal(m01.finalSourceDigests['src/core/fixed-layout.ts'], HISTORICAL_TEST_SHA256['src/core/fixed-layout.ts'])` 历史锚点断言；
- 未删除/跳过/弱化任何断言，未运行时动态计算哈希，未改历史任务包/清单。同步后 custody 测试文件 SHA-256=`2a28d2418fd86b2f87a0a7057cffd161e41305f820bb0d1476295bf8f9e19b33`。
- 实测源码 SHA-256：`src/core/fixed-layout.ts`=`d6534bf6010664475ce718399a685d12976d1e8a0792c10cb3df7b2de6aa6c2e`；`tests/fixed-layout.test.ts`=`55c8de458876fc2d0b8456b17bf8ca96de116382110b76c2aa9667e89b9f9612`。

### 后绿（exit 0）

- 命令：`node --test tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts tests/agent-runs.test.ts tests/role-view-wiring.test.ts`
- 真实结果：**exit 0**；`ℹ tests 84 / ℹ pass 84 / ℹ fail 0 / ℹ cancelled 0 / ℹ skipped 0`；`real 27.07`（`logs/C1-custody-green-targeted.exitcode`、`.log`、`.meta.txt`）。
- 7 项规划输入逐字节篡改（`input-sha-mismatch`）与省略（`input-missing`）负例原样保留并通过；历史锚点 `PF-LAYOUT-03.task.json` 与 `PF-LAYOUT-01/manifest.json` 零改动。

## 证据清单

- `logs/phase1/C1-red-targeted.{log,exitcode,meta.txt}`；`logs/phase1/C1-green-targeted.{log,exitcode,meta.txt}`；`logs/phase1/C1-red-temporary-revert.diff`
- `logs/C1-custody-red.{log,exitcode,meta.txt,ps.txt}`；`logs/C1-custody-green-targeted.{log,exitcode,meta.txt}`
