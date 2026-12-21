---
title: 交付 · PF-ROUTE-CONFIG-02
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: b084d8ef845f7ad4f682e43319d21235555bff24
---

# 交付回执 · PF-ROUTE-CONFIG-02 路由预览中 JSON 数值的无损判定与原文保留

## 一句话结果

在隔离 setup 基点 `S=b084d8ef845f7ad4f682e43319d21235555bff24` 上，把 `routing.js` 的数值判定从“旧窄集合”换成“规范化最短往返（A）∨ binary64 精确实值（B）”的并集，以有界 BigInt 有理数精确比较实现，放行旧版误拒的 `9007199254740993000000000000000000000000.0`（仅 A）与 `9007199254740993057810092162800527867904`（仅 B）并逐字保留，仍拒末位 1 的 `…0001.0`（A/B 双否）；新增 4 组 RC02 回归，冻结源码 RED（3 红 / 1 绿，exit 1）→ 同测连续两次 GREEN（4/4，exit 0），12/12 全测与 25/25 插件全套通过，**仅为未提交、未 gate、未推送的隔离技术候选，不宣称 ACCEPTED**。

## 变更文件

- `dsh-pf-route-config/src/routing.js`
- `dsh-pf-route-config/test/routing.test.mjs`
- `dsh-pf-route-config/README.md`
- `dsh-pf-route-config/docs/DETAIL.md`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-02/checks.txt`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-02/manifest.json`
- `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md`

（共 7 件，恰为 allowed_paths；check-return 将回执自身从实际变更集合排除，自列一条 CR-12 warning，交 lead 明示豁免。）

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS | 生产仅改 `readNumberNode` 的数值判定与诊断：删去旧的 21 位截断与 `MAX_SAFE_INT_BIG` 特判，改为 A∨B；导出、`parseModelsConfigStrict` 严格 JSON、模型校验、只读链、危险键/重复键/代理项/非法语法原错误码全部保持，无新增 I/O（仅 `node:crypto`，静态断言）。README/DETAIL 同步并集、A/B 例、负零、拒绝域、逐字保留与剩余限制，并明确 `9007199254740993000000000000000000000000.0` 按 A 接受、其数学实值不同于精确 binary64 值、不能笼统称“必然丢精度”。`node --test --test-name-pattern='^RC02 C1 ' …` exit 0（1/1）。见 `checks.txt`。 |
| C2 | PASS | 合法数须有限、零保符号、非零下溢到零拒绝；其余 A∨B 接受，域外一律 `LOSSY_INPUT`、非法语法仍 `INVALID_JSON`，无容差/特判。按裁决 01 仅等长替换旧测第 258、491 行输入为 `…0001.0`（仅改个位），保留全部断言。新增三行独立对照：旧 42 字符仅 A、`…5786…7904` 仅 B 均接受并原样保留、末位 1 双否拒绝。测试内置独立 BigInt 有理数 oracle，核 2^60/2^64/2^100、长展开、正规/次正规边界、最大有限、同舍入邻值、正负与上下溢。`node --test --test-name-pattern='^RC02 C2 ' …` exit 0（1/1）。见 `checks.txt`。 |
| C3 | PASS | 合成原文经 `parseStrictJsonWithCst` → `previewRouteChange` → 最小 CST 编辑 → `parseModelsConfigStrict` 候选复验；三行对照检查解析与预览，对接受项及目标内外新数字比对整份 `nextText`、UTF-8 往返、`beforeHash`/`afterHash` 与 diff，含混合 EOL、插/删/改与无操作。拒绝发生在签发前（`ok:false`、无 `nextText`/`afterHash`）。静核 `service.js:697-714` 以 `if (!preview.ok)` 门控令牌签发。`node --test --test-name-pattern='^RC02 C3 ' …` exit 0（1/1）。见 `checks.txt`。 |
| C4 | PASS | 证明上界：有限 binary64 有 `sig<2^53`、`-1074<=binExp<=971`，故有效十进制须 `-1074<=dExp<=308`、`sigDigits<=1383`；测试用独立 oracle 对边界值与 300 个确定性样本核验该上界不漏 A/B，禁止按原串长度截断。50 万位、20 万位、极端指数、长零抵消、畸形 JSON 均在时限内正确返回或原码拒绝，无挂起/崩溃/无界幂/灾难性回溯。`node --test --test-name-pattern='^RC02 C4 ' …` exit 0（1/1）。见 `checks.txt`。 |
| C5 | PASS | 先核 S 原八组 8/8；逐项披露两处等长替换并核旧前缀/追加段；S 源上冻结测试真实 RED（3 红/1 绿，exit 1）→ 同测连续两次 GREEN（4/4，exit 0）；全测 12/12、插件全套 25/25、`node --check`、typecheck、docs:check、写集与 `git diff --check` 均零错误；显式 S 的 `check-return` 零错误、仅 CR-12 自列一条 warning。原始双流、退出码、重放步骤、DOC-01、十节回执与七件无环指纹链见 `manifest.json` 与 `checks.txt`。 |

## 验证证据

### 1. RED → GREEN（真实行为级，同一冻结命令）

- **RED（在未改动的 S 源码上运行新增 RC02 测试）**
  - Command: `node --test --test-name-pattern='^RC02 ' dsh-pf-route-config/test/routing.test.mjs`
  - Exit code: `1`
  - Raw stdout: `ℹ tests 4` / `ℹ pass 1` / `ℹ fail 3`；`✖ RC02 C1`、`✖ RC02 C2`、`✖ RC02 C3` 行为性失败（旧源码对新增精确原文抛 `LOSSY_INPUT`），`✔ RC02 C4`（资源安全判定改前改后均成立）。stderr 0 字节。
  - Key output: `AssertionError: Missing expected exception: expected LOSSY_INPUT for 9007199254740993000000000000000000000000.0`（C1 同型失败由 `parseModelsConfigStrict` 抛 `LOSSY_INPUT` 触发）。
- **GREEN Run 1（同一命令，修复后）**: `exit 0`，`ℹ tests 4 / ℹ pass 4 / ℹ fail 0`，C1/C2/C3/C4 全绿。
- **GREEN Run 2（同一命令连续复跑）**: `exit 0`，`ℹ tests 4 / ℹ pass 4 / ℹ fail 0`。
- 原始 stdout/stderr 双流与完整文本见 `docs/engineering/evidence/PF-ROUTE-CONFIG-02/checks.txt`。

### 2. 分组计数与全量

| Command | Exit | Result |
|---|---|---|
| `node --test --test-name-pattern='^RC02 C1 ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test --test-name-pattern='^RC02 C2 ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test --test-name-pattern='^RC02 C3 ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test --test-name-pattern='^RC02 C4 ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test dsh-pf-route-config/test/routing.test.mjs` | 0 | 12 pass / 0 fail（S 原八组 8/8 + RC02 4/4） |
| `node --test dsh-pf-route-config/test/*.test.mjs` | 0 | 25 pass / 0 fail（插件全套：routing 12 + service 8 + bundle 5） |
| `node --check dsh-pf-route-config/src/routing.js` | 0 | 语法通过 |
| `npm run typecheck` | 0 | `tsc --noEmit` 通过 |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |

### 3. 范围、卫生与回执自检

- `git rev-parse HEAD` → `b084d8ef845f7ad4f682e43319d21235555bff24`（= S）。
- `git diff --check b084d8e…` → exit 0；`git -c core.quotePath=false diff --name-status --no-renames b084d8e…` 仅列本回执七件；`git diff --cached --exit-code b084d8e…` → exit 0；`git status --porcelain` 仅显示本回执七件与忽略的 `node_modules`。
- `flow check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-02.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02.md --base=b084d8ef845f7ad4f682e43319d21235555bff24 --json` → exit 0（`ok:true`、`errors:0`、`warnings:1`，唯一 CR-12 warning 因回执自列；DOC-01 五个 `doc_impact.update` 路径均在 `## 变更文件`）。结果详见 `checks.txt`。

## 未验证

1. **真实 DSH Host / 浏览器 UI / 真实 C4**：按任务 Non-goals 与红线，未安装真实 DSH、未启动宿主或 Playwright、未接触真实 `models.json`、profile、凭据或网络；本次仅纯 `routing.js` 数值判定改动，故未重跑 E1、旧 R2 交付或真实 C4。
2. **跨环境/跨 Node 版本**：仅在 `darwin arm64` / `node v24.14.1` 上验证；未在其他 OS 或 Node 版本复跑。
3. **提交 / gate / 推送 / 签发**：按要求全部未执行；仓库保留未提交变更，交 lead 处置。
4. **全仓 `npm test`**：按红线未执行（仅插件全套 `dsh-pf-route-config/test/*.test.mjs`）。以上均为诚实未验证项，`status: READY_FOR_REVIEW` 不代表已验收。

## 自决记录

- **判定式收敛为 A∨B**：A 用“无舍入规范化十进制”比较原文与 `String(Number(t))`，B 用 BigInt 有理数精确比较原文与实际 binary64 实值；删去旧的 21 位截断和 `MAX_SAFE_INT_BIG` 特判，杜绝按值/按写法特判。
- **有界上界而非按串长截断**：由 binary64 格式推出 `-1074<=dExp<=308` 与 `sigDigits<=1383`，在 `BigInt()` 之前拦截恶意长串；上界不漏任何合法 A/B 分支，且不引入容差。
- **诊断措辞校正**：拒绝消息改为“neither a canonical IEEE-754 round-trip nor an exact binary64 value”，不再对被接受或仅域外的数笼统声称“丢精度”。
- **两处等长替换**：严格按裁决 01 仅把 `routing.test.mjs` 第 258、491 行输入个位由 `…0000.0` 改为 `…0001.0`，不改断言/异常码，其余旧字节不动；新增内容仅末尾追加。
- **独立 oracle 写入测试**：测试内自写 BigInt 有理数参考实现，不导入生产代码，确保 A/B 判定可被独立复核。

## 需要人工复核

1. 审阅七件交付文件，重点审核上界推导、`A∨B` 判定式、诊断措辞、两处等长替换的字节级差异及双语文档承诺是否与实现一致。
2. 按 `checks.txt` 重放 RED/GREEN 双流、分组计数与 `check-return`，明示豁免唯一 CR-12 自列 warning。
3. 依 `manifest.json` 复核七件无环指纹链；由 lead 与独立审计员决定验收，本片未提交、未 gate、未推送。

## 需要决定

无

## 经验系统交付检查

1. **命中采纳**：
   - `OP-006`（operator; 回执 / 文档影响）：采纳。`doc_impact.update` 五项与 `## 变更文件` 七件、`manifest.json` 逐项交叉核对，声明与实物一致；缺失声明仅提醒的规则未放宽。
   - `L-002`（project; 回执 / 纯函数）：采纳。把判定收敛为接受 unknown 域的纯函数 A∨B，并以正反用例（旧 42 字符接受、`…5786…7904` 接受、末位 1 拒绝、普通非数值反例）同时锁住 RED/GREEN。
2. **拒绝项**：`OP-001`（外部共享状态/读路径零副作用/外发脱敏，本片无新增外发面）、`L-001`（本片复用解析自身数值合同，不新增跨 CLI experience 判定）——均与任务包 `rejected` 一致。
3. **新增经验**：无新增（未新建 `GEN-*` 文件，未写 operator/project 经验账本，未改 `docs/kit`）。

## 本次发现

无新增
