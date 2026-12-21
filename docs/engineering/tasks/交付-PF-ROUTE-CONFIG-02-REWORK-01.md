---
title: 交付 · PF-ROUTE-CONFIG-02-REWORK-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: b68c36eb723c56bf36fc47c862349560f3a321f7
---

# 交付回执 · PF-ROUTE-CONFIG-02-REWORK-01 路由数值首审返修

## 一句话结果

在 F1=`ceb6f69…` 内容上，仅把 `canonicalDecimalParts` 的 `/0+$/` 二次回溯改成单次反向索引扫描的线性去尾零（AUD-F1），A∨B 数值契约、导出、错误码、守卫与设施不变；末尾只追加一条 `RC02 RW01 C4` 最坏形状回归，先在未改生产代码上取得真实全文件 RED（exit 1，13 测 12 过 1 红，200000 零例 60745 ms），再改生产、同测连续两次 GREEN（13/13），并纠正英中说明（AUD-F5/F6/F1）；本回执只宣称可供独立复审，**不宣称 ACCEPTED**。

## 变更文件

- `dsh-pf-route-config/src/routing.js`
- `dsh-pf-route-config/test/routing.test.mjs`
- `dsh-pf-route-config/README.md`
- `dsh-pf-route-config/docs/DETAIL.md`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/checks.txt`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/manifest.json`
- `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01.md`

（共 7 件，恰为 allowed_paths；check-return 将回执自身从实际变更集合排除产生一条 CR-12 warning，交 lead 明示豁免。）

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS | 生产差异仅 `canonicalDecimalParts` 去尾零：单次 `while (sigEnd > firstNonZero && allDigits[sigEnd-1] === '0') sigEnd--` + 一次 `slice`，语义等价（19956 个随机词元零分歧），线性 O(n)，不再有 `/0+$/` 回溯；导出、错误码、严格 JSON、模型校验、服务只读链与设施全不变。README 补 `0.3` 仅 A 的说明（AUD-F6）与“无无条件墙钟保证、限定 O(n)/算术界”（AUD-F1）；DETAIL 改 `1152921504606846976` 为 B-only（AUD-F5）、补 `0.3` 与线性+上界说明。`node --test --test-name-pattern='^RC02 C1: ' …` exit 0（1/1）。见 `checks.txt` [C]。 |
| C2 | PASS | F1 测试前 23385 字节逐字节不变（head -c + cmp，sha `3590d384…`）；S→F1 仅两处旧例等长换字（偏移 12371/22992，各 0x30→0x31）与追加段（自 23385 起）已独立重算并连同三行 A-only/B-only/双否 RED 原始输出写入 `checks.txt` [A]；本轮只追加 `RC02 RW01 C4`，历史补证与本轮记录分列。独立 oracle、边界、±0、上下溢与长精确展开回归原样保留。`node --test --test-name-pattern='^RC02 C2: ' …` exit 0（1/1）。 |
| C3 | PASS | 原解析 → `previewRouteChange` → 最小 CST 编辑 → `parseModelsConfigStrict` 候选复验链未改；接受项逐字节保留原文、混合 EOL、前后哈希与无操作、拒绝不产生候选/令牌等原回归全部通过；`service.js:697-714` 以 `if (!preview.ok)` 门控签发静读属实，未改其他源码。`node --test --test-name-pattern='^RC02 C3: ' …` exit 0（1/1）。 |
| C4 | PASS | 末尾追加 `RC02 RW01 C4:`，严格解析 `1.` + 200000 个零 + `1`，断言 `ModelsRoutingError`/`LOSSY_INPUT` 且单次 <8000 ms；按规模 1000/10000/200000 分别计时并单独断言最坏例，不以平均值代替。F1 源真实 RED 60745 ms，修复后 1.878 ms，多规模 25k/50k/100k/200k/500k 实测呈线性；上界推导（dExp∈[-1074,308]、sigDigits≤1383）不变。`node --test --test-name-pattern='^RC02 RW01 C4: ' …` exit 0（1/1）。见 `checks.txt` [B][D]。 |
| C5 | PASS | 先在 F1 原核**只追加测试**取得全文件 RED（exit 1，12/1），之后才改生产，同核同测连续两次 GREEN（13/13）；原始双流、时序、历史补证、分组计数、插件全套 26/26、语法/typecheck/docs:check、范围与显式 S_rework 初终检齐备，`check-return` exit 0/errors 0/仅一条 CR-12 自列 warning。`checks.txt` → `manifest.json` → 本回执 → 外部终检无环（manifest 内不含自身与回执终版字节/摘要，回执记录 manifest 字节 7682 / SHA-256 `f7df7634213f3c842bd899f1a15d1bacdee57479bd3bbccefcdaa86134c2d65d`）；七件与 DOC-01 对账，C1–C5 与 AUD-F1–F6 逐项映射见 `checks.txt` [E][F] 与 `manifest.json`。 |

## 验证证据

### 1. 真实 RED → GREEN（同一全文件命令，先红后改生产）

**RED（F1 源 + 仅追加测试，生产代码未改）**
- Command: `node --test dsh-pf-route-config/test/routing.test.mjs`
- Exit code: `1`
- Raw stdout: `ℹ tests 13` / `ℹ pass 12` / `ℹ fail 1`；旧八组 8/8、RC02 C1–C4 全绿；唯一失败 `✖ RC02 RW01 C4 … (60894.743ms)`。
- Key output: `AssertionError [ERR_ASSERTION]: scale 200000 parse took 60745.0 ms (must be < 8000 ms)`，定位 `dsh-pf-route-config/test/routing.test.mjs:876`；语义断言 `LOSSY_INPUT` 已通过，仅耗时失败。
- Raw stderr: `(0 bytes)`。

**GREEN Run 1（同一命令，线性去尾零后）**
- Command: `node --test dsh-pf-route-config/test/routing.test.mjs`
- Exit code: `0`
- Raw stdout: `✔ RC02 RW01 C4 … (1.834ms)`；`ℹ tests 13 / ℹ pass 13 / ℹ fail 0`。Raw stderr: `(0 bytes)`。

**GREEN Run 2（同命令连续复跑）**
- Exit code: `0`；`ℹ tests 13 / ℹ pass 13 / ℹ fail 0`。Raw stderr: `(0 bytes)`。
- 完整原始双流见 `docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/checks.txt` [B1]–[B3]。

### 2. 分组与全量

| Command | Exit | Result |
|---|---|---|
| `node --test --test-name-pattern='^RC02 C1: ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test --test-name-pattern='^RC02 C2: ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test --test-name-pattern='^RC02 C3: ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test --test-name-pattern='^RC02 C4: ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test --test-name-pattern='^RC02 RW01 C4: ' dsh-pf-route-config/test/routing.test.mjs` | 0 | 1 pass / 0 fail |
| `node --test dsh-pf-route-config/test/routing.test.mjs` | 0 | 13 pass / 0 fail |
| `node --test dsh-pf-route-config/test/*.test.mjs` | 0 | 26 pass / 0 fail（routing 13 + service 8 + bundle 5） |
| `node --check dsh-pf-route-config/src/routing.js` | 0 | 语法通过 |
| `npm run typecheck` | 0 | `tsc --noEmit` 通过 |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |

### 3. 范围、指纹与回执自检

- 初检：`git rev-parse HEAD` == `b68c36eb723c56bf36fc47c862349560f3a321f7`（S_rework），工作树干净；`git diff --check b68c36e…` exit 0；`git -c core.quotePath=false diff --name-status --no-renames b68c36e…` 仅四件既有文件修改，三新件在 porcelain 状态；`git diff --cached --exit-code b68c36e…` exit 0；porcelain 恰七件交付 + 忽略的 `node_modules`。
- Manifest: `docs/engineering/evidence/PF-ROUTE-CONFIG-02-REWORK-01/manifest.json` — bytes `7682`，SHA-256 `f7df7634213f3c842bd899f1a15d1bacdee57479bd3bbccefcdaa86134c2d65d`；五件受限文件的 bytes/sha256/chain 全部可复算；manifest 自身与回执仅给外部核验位置，无环。
- `flow check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-02-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-02-REWORK-01.md --base=b68c36eb723c56bf36fc47c862349560f3a321f7 --json` → exit 0（`ok:true`、`errors:0`、`warnings:1`，唯一 CR-12 自列 warning），stderr 0 字节；DOC-01 三项 `doc_impact.update` 均在 `## 变更文件`。

### 4. AUD-F1–F6 映射

- AUD-F1：`checks.txt` [B][D]（真实 RED 60745 ms → 修复 1.878 ms，多规模与等价性）+ 两文措辞改为 O(n)/算术界声明、撤回无条件及时返回。
- AUD-F2：`checks.txt` [A1]–[A3] 历史 RED 三例原始输出、两处替换旧/新值/偏移/前缀摘要、追加起点与字节。
- AUD-F3：`manifest.json` 对自身与回执只给外部核验位置；本回执记录 manifest bytes/SHA-256；files[] 含动作/用途、H/S/F1 基线与三新件“原不存在”声明。
- AUD-F4：`checks.txt` [B0][B1] 记录“先追加测试 → 全文件 RED → 才改生产”的真实时序，历史 [A4] 如实披露原次序差异。
- AUD-F5：DETAIL 将 `1152921504606846976` 移入 B-only 并注明 `String(2^60)=1152921504606847000`。
- AUD-F6：README 明示 `0.3` 按 A 接受、实值按 B 表示，A 不保证十进制实值精确。

## 未验证

1. 真实 DSH 宿主、浏览器 UI、真实 C4、多 OS / 多 Node 版本矩阵：按任务 Non-goals 排除，未执行。
2. 提交、gate、推送、签发与自验收：按要求未执行；仓库保留未提交变更交 lead 处置。
3. 全仓 `npm test`：按红线未执行（仅插件全套 26/26）。
4. AUD-F7（runner `receiptVia=stdout` 覆盖回执的编排设施缺陷）：按 Non-goals 不属 builder 修复范围，未改动，交 lead/基础设施处理。
5. 历史 F1 RED 的真实“先红后改”次序：原会话历史无法追认，本轮以 [B] 的真实时序补证并如实区分历史补证，不改写历史记录。
以上为诚实未验证项，`status: READY_FOR_REVIEW` 不代表已验收。

## 自决记录

- **只做线性去尾零**：保留 `exp10` 计算式不变，`sigEnd` 反向扫描到 `firstNonZero` 为止，单次 `slice`，避免 `while(s.endsWith('0')) s=s.slice(0,-1)` 式的二次复制；不触碰 A∨B、上界、诊断或任何数值特判。
- **RED 先于生产编辑**：先在 F1 源上只追加测试并跑全文件命令，确认唯一行为性 RED（耗时）后才改生产；不使用临时换源或伪造失败。
- **最坏例单独计时**：`RC02 RW01 C4` 对 1000/10000/200000 分别计时并单独断言最坏例，不以平均值代替；另在证据中给出 25k–500k 多规模实测。
- **文档只作事实修正**：移动 `1152921504606846976` 到 B 例、补 `0.3` 的 A-only 含义、撤回无条件墙钟保证并限定 O(n) 与算术界，不扩大数值域承诺。
- **封存无环**：manifest 不内嵌自身/回执终版摘要，改由回执记录 manifest 指纹；历史证据只读引用，不写入本轮记录。

## 需要人工复核

1. 审阅七件交付文件，重点核对去尾零一行改动、F1 前缀逐字节不变、两处替换偏移与追加段、三处文档修正及双语一致性。
2. 按 `checks.txt` 重放 RED/GREEN 双流、多规模计时与 `check-return`；明示豁免唯一 CR-12 自列 warning。
3. 依 `manifest.json` 复核五件受限文件指纹链与外部终检位置；由原 auditor 同一原生会话独立复审、lead 裁定，本片未提交、未 gate、未推送。
4. AUD-F7 编排设施问题与历史次序差异的交代由 lead 处置。

## 需要决定

无

## 经验系统交付检查

- **命中采纳**：`OP-006`（operator；证据/回执）。将 `doc_impact.update`、回执 `## 变更文件` 七行、`manifest.json` files[]、git 差异与实际 blob 逐路径交叉核对；结果路径集合一致、无越界，并据此落实 AUD-F3 的封存修正（manifest 不自填终版摘要、回执记录 manifest 指纹）。
- **拒绝项**：`OP-002`（新增非阻断 warning 的 stderr 消费者，本返修不新增 warning）；`L-002`（共享纯函数/lesson add warning 收敛，本次不改共享路径）——与任务包 `rejected` 一致。
- **新增经验**：无新增（未新建 `GEN-*` 文件，未写经验账本或 kit）。

## 本次发现

无新增
