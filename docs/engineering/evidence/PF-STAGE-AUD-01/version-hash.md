# C2 版本与哈希传递 — PF-STAGE-AUD-01

对象基线 `c423749`（完整 OID 见 chain.md）。criteria 规范哈希口径 = `PF-CONTRACT-01-SCHEMA.md` §4 / 实现 `src/core/contract-seal.ts` `canonicalJson`（递归键升序、对象内无空白、数组保序、UTF-8），输入为**解析后的 criteria 数组**。复算命令形态（git 先落盘 /tmp 再交 node，退出码分别记录，无管道遮蔽）：

```
git show "<setup>:docs/engineering/tasks/<ID>.task.json" > /tmp/stage-aud-c2/tmp_pkg.json ; e=$?
node -e '<canon + sha256>'   ; NODE_EXIT=0（全部 7 次）
```

## 1. criteria 规范 JSON SHA-256（7 个 ≥6 要求）

| # | 对象 | 值 | 基线上同路径复算 | 漂移 |
|---|---|---|---|---|
| 1 | PF-CONTRACT-01.task.json @07f87e0 | 979ad5c723ca4bdf1d2259579f6ea029338726cd66251695b22272971692af87 | 101154e45456ac55cfd5881492a5aa067eb79f23148294e2b65b3dc9b23b98a1 | **有**（见 §5a） |
| 2 | PF-CHECK-01-FIX.task.json @b585cb8 | 3850986a5f63ae86142607c0a5faa891a325dda6545564943e97842e101e1398 | 同值 | 无 |
| 3 | PF-GATE-01B.task.json @f64d604 | 30c4b9c5b95d653dea7785c3601432df030b0731ef863de9f4ff3fcb7dd347e1 | 同值 | 无 |
| 4 | PF-CHECK-01.task.json @5c7d312 | 523ecf9f76f518a21b9bbbf8b1a8cdd3e03ad239e9d6f6a8ef2f5590a17aa323 | blob 0511de18…setup==base 同 | 无 |
| 5 | PF-GATE-01B-FIX.task.json @6c863dd | 76dc089cd8acadab45b0d31cf21610c5afe6856fe27b5f0b6e8cda0b3f801584 | blob aed6c269…同 | 无 |
| 6 | PF-CONTRACT-01-FIX.task.json @321c7e5 | 0347c2c1c15b1ac836292d1c3a9a933a3527f50b3d38a743dcaffd1becfcffa1 | 同值 | 无 |

## 2. gate.json / package.json 三对象比对（git rev-parse blob + show→文件 + shasum -a 256）

| 对象 | gate.json blob | gate.json sha256 | package.json blob | package.json sha256 |
|---|---|---|---|---|
| D=4ddff18 | 8ca8ff87529d3f15e27b7480fa17e216a33defb8 | 91f087a093ffc65f86cc8dc56a45d64ac265c56a027c575a8ab4efa6f829afe0 | 3542cf69e46ca8b2cbe2973fd52af83506b8cca4 | 34c543089b57cd8c622c0d0fc18d7db3b01aebb237a599f08d96515efc02c426 |
| D_FIX=6d7cc6d | 同上 8ca8ff87 | 同上 91f087a0 | 同上 3542cf69 | 同上 34c54308 |
| c423749 | 同上 8ca8ff87 | 同上 91f087a0 | 同上 3542cf69 | 同上 34c54308 |

（rev-parse/show exit 全 0；package manifest 与 gate.json 在全链未变——FIX 未借改 manifest 蒙混。）

## 3. GATE-01B 回执 8 条 evidence blob（声明 vs `git rev-parse 4ddff18:<path>` vs 基线）

8/8 声明=实际（exit 0）。基线：7 条 blob 不变；`docs/DESIGN.md` 声明 784dba86（@D 一致），基线已变为 68ebb17ffa11f2dc931819160f0ab4e6089c531b——后续主线文档演进，非回执谎报。反例 B 成立：用基线对象比对声明即可产生差异（该条即活例）。

## 4. 其余两项复算

- `交付-PF-GATE-01B-AUD.md:30` 声明 R 回执 blob `557290ca…`：`git rev-parse ca68843:docs/engineering/tasks/交付-PF-GATE-01B.md` → 557290cacc1fc780f0e33adc53a0fe178315450b（exit 0），基线上同值（exit 0）。一致。
- `src/core/check-provenance.ts`：@907f9ec → b6c579e2e9b9d03d29e5ca4f9af9ea30cecf34ac；@2e3cac8 → 2f21595acb5736b09550ad09019e025b1d4bd062（exit 均 0）。FIX 确实改动了来源判定实现（前后不同）。
- AUD 声称“D 证据树 16 文件”：`git ls-tree -r 4ddff18 docs/engineering/evidence/PF-GATE-01B/ | wc -l` → 16。一致。

## 5. 三个必答问题

**(a) 是否存在用后一版哈希覆盖前一版？** 未发现冒充性覆盖。唯一跨版本漂移是 PF-CONTRACT-01 任务包自身：`git diff 07f87e0..c423749 -- docs/engineering/tasks/PF-CONTRACT-01.task.json` 显示客观上从首轮文本改为二轮文本（repo.head 5ca7420→07f87e0、objective 追加“首轮 codex-sol 部分实现…首轮回执必须重写”、C1/C2 判据扩写投影哈希、executor grok→codex），编辑历史为独立提交（d272940/4e6e97b/e79738d/de7deaf/cf220c4，`git log --follow`），且 SCHEMA-DECISION 文档被加入 required_reading。属**留痕的判据再基线**，非静默覆盖；但任何按 setup 对象封存的哈希（如以 979ad5c7 封本）与本文件现状必然不一致，重算必须固定对象——登记为发现 P2-1。其余五包 criteria 哈希 setup==基线，无覆盖。

**(b) 是否存在用回执哈希代替交付哈希？** builder 回执一律绑定 D/D_FIX（见 chain.md 表）。两处例外是**审计回执**绑定 builder 回执提交（CONTRACT-01-AUD→df9446e、CONTRACT-01-FIX-AUD→9132354，后者还是 7 位缩写），而 CHECK/GATE 两线审计回执绑定 D。两风格并存、无自指无环、无哈希冒充；记 P2-2 供 lead 统一口径。

**(c) 是否存在用 lead 的机械提交掩盖缺口？** 逐一 `git show --stat --format=` + `--diff-filter=M`：
- 26a51cc（lead）：12 文件 +1581 行全为新增（FIX-AUD 回执与 probe.mjs 等），modified=NONE。
- 619b9de（PF Lead）：169 文件 +7553 全新增，modified=NONE。
- 151193a / 343d7ce（lead）：各仅 +2 文件（审计任务包+任务书），modified=NONE。
- 3cd20f2 / f29a528（lead）：+60/+48 文件全新增，modified=NONE。
结论：机械提交是 lead 代录审计产物的**纯新增**提交，未改写任何既有证据字节；其风险不在篡改而在“作者非审计席本人 + GATE 线 CLI 台账 0 行”（见 independence.md），缺口未被掩盖——各裁决/回执本就自行记载了这些限制并移交 lead。无掩盖性发现，登记为事实。

## 6. 版本传递表

| 包 | plan_version @setup | check_contract.planVersion | 回执 检查结果 schemaVersion/planVersion/objectVersion | objectVersion==D? |
|---|---|---|---|---|
| PF-CONTRACT-01 | 57 | 无此机制 | 无该块（先于 CHECK-01 合同） | — |
| PF-CONTRACT-01-FIX | 未定义字段 | 无 | 无该块 | — |
| PF-CHECK-01 | 1 | 1 | 1 / 1 / 907f9ec | ✅ |
| PF-CHECK-01-FIX | 1 | 1 | 1 / 1 / 2e3cac8 | ✅ |
| PF-GATE-01B | 2 | 2 | 1 / 2 / 4ddff18 | ✅ |
| PF-GATE-01B-FIX | 1 | 1 | 1 / 1 / 6d7cc6d | ✅ |

schema_version：六个任务包顶层均无 `schema_version` 字段（实测 ABSENT），`schemaVersion:1` 仅出现在回执 检查结果 JSON 与 check-return binding 报告中。GATE-01B(2)→GATE-01B-FIX(1) 是**新包 id 的新序列**，不构成同一包 plan_version 回退；CONTRACT-01 时代的 57 是计划编号语义，与 CHECK-01 合同后的每包版本语义不同——记录为口径差异（P2），非判据违反。

## 7. 封本哈希链

`~/.project-flow/seals` 不存在（ls exit 1）、六包顶层均无 dispatch_contract（§5 前置观察）→ 按判据口径：封本哈希链整体记 **unverified**，不推断为已验证；CONTRACT-01 时代 seal 的 criteria_sha256 值在本环境无文件可取。
