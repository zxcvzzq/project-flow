# C1 三包链与引用完整性 — PF-STAGE-AUD-01

执行时间：2026-12-07（qwen 执行席，本次会话）。对象基线：`c42374949acf5179d73b99852bd2ec620ef481fb`；工作树 HEAD：`10a72544df87561ba0644cb0613453bf1b570420`。

## 0. 开工核对（任务书 §1 四项）

```
git rev-parse HEAD                                    -> 10a72544df87561ba0644cb0613453bf1b570420 (exit 0)
git cat-file -t c42374949acf5179d73b99852bd2ec620ef481fb -> commit (exit 0)
git status --porcelain -uall                          -> 空（开工时干净，exit 0）
git merge-base --is-ancestor c423749 HEAD             -> exit 0（HEAD 是基线后代）
```

## 1. 取码方式

逐对象执行 `git cat-file -t <oid>` 与 `git merge-base --is-ancestor <oid> c423749`，退出码由命令替换后紧跟 `echo "exit=$?"` 取得，无管道覆盖（循环体形如 `t=$(git cat-file -t "$full"); ct=$?`）。以下 `cat/anc` 均为退出码。

## 2. 逐包链对象（全部 type=commit, cat=0, anc=0 即为主线祖先）

| 包 | 角色 | 完整 OID |
|---|---|---|
| PF-CONTRACT-01 | 产品交付 D | dcb2990559cf51ff9b41ab12c37324f4b593ec4a（feat(pf): verify dispatch contract seals…） |
| PF-CONTRACT-01 | 回执 R | df9446ecf844bcccdbc5b3936f9e0916d2662988（父=dcb2990，diff 仅 +交付-PF-CONTRACT-01.md 92 行） |
| PF-CONTRACT-01 | 审计 U | f06d4687184ee79e5c6547b7567b1f9df5d3172c；审计 base 983b67991f5f4c81d20ecd4b1bbeeb8f69a4ef82；setup 07f87e0dc548c2ba043f49736dec13f83b18770e |
| PF-CONTRACT-01-FIX | A(base) | 8536b8ab2862d7d177c17d0eddd4cdb774e20222（decide CHANGES_REQUESTED 提交；FIX 任务包文件在 321c7e59d18ac1a9a5a35989600e76c075314261 才出现——git show 8536b8a 下该路径 exit 128，属表列 setup 语义为 base 而非含包提交） |
| PF-CONTRACT-01-FIX | D | 692d90bca6214ac44b3d01e61a96b6328eb9fb1b；R | 91323546ebb46e10bed769ee0373d15281000ecb；U | 26a51cc4995e3e829ac1ce931745f81ebee80c1e；Ubase | 687b3e47fbf2df867f4aa2644822dbedd1ffcb28 |
| PF-CHECK-01 | setup | 5c7d3127f288110f6073771117db932a000651d9；D | 907f9ec29892046ba874f83509ac45f09a16aae2；R | 90e2a18eb84a80e2a882cc9581668cdbfd9c4bdb；审计包 U | 8c408965a717c29cd73fcfb385ffa0e352bb1c9b；审计证据机械提交 | 619b9de441a26fb054c00351e3eb7edcdf94c014 |
| PF-CHECK-01-FIX | A | b585cb81e87068336ebb904950748a3917f4c3c7；D | 2e3cac8b26b766f1afd39e48d02c44d7d4d00a39；回执链 f706bbc→90b65c5→最终 R | 59486ad223e74c6c5939e4b9ebf8fd6e9164a82c（三者均 cat=0, anc=0） |
| PF-GATE-01B | A | f64d604f199c19391e5c41e3f59bc24aa446bccd；D | 4ddff18fb9eda8c7a0c45442a59d9815c789f610；R | ca68843da1cb6bbae20fd74d8b16f25fc2609736；U | 151193a7ed5745aaeabb54d66f7e62a428e4f520；V | 3cd20f2b3c5b00de079561a295ff9e0a54dda992；裁决 fd41464005a94bfb184a61da89d0ad6d1f845367 |
| PF-GATE-01B-FIX | A_FIX | 6c863dd5791a71621b3365f28ead7b32b29428e9；D_FIX | 6d7cc6d448ce73882f8959c9187216d5dc38332d；送审 277fc61（cat=0）；R2 | 4a93fb2b4fd7b6d830550473fbc71eddfae6060d；R3 | 48d600aa8066bb1ea000863401cfd821c0f36f00；R4 | 6419e25c39fe68e112250feaedc21d24fe439824；U | 343d7ce0872a5875a33d41e0dd507c7cbb2d4560；V | f29a5282be5e907f794320b292a7089dfc0aebd7；合并 37ceb2925871fd9ba83e92568721b1e68e49e3c5 / fa0aee623bab2abd29077b7f845db898adfee1f3；接受 689fd9b |
| 恢复接入 | bf98d676156d830a80792e262cbbe787cada6c0e（合入 R=ca68843）；acbfd827b1627073bb5ac12a16f40d0adc8d1df9（合入 U、V） | 两者 cat=0, anc=0 |

## 3. (a) 悬空引用

- `git cat-file -t 1874e23` → fatal, exit 128；`git rev-parse 1874e23` → exit 1。对象在本克隆中不存在。与 `审查-PF-GATE-01B-FIX-2026-12-06.md:31`（builder amend 前悬空回执，已由 R2/R3/R4 取代）一致。对照可达对象 `git cat-file -t 6419e25c39fe68e112250feaedc21d24fe439824` → commit, exit 0。检出路径能区分可达/不可达（反例 A 成立）。
- 除 1874e23 外，上表全部引用可解析、均为主线祖先。无新增悬空。

## 4. (b) 循环 / 冒充

回执 front matter `verified_against` 实测（grep 行号）：

| 回执 | verified_against | 指向 | 判定 |
|---|---|---|---|
| 交付-PF-CONTRACT-01.md:7 | dcb2990559… | 产品交付 D（其父即 D，R=df9446e 自身非指向） | 正确 |
| 交付-PF-CONTRACT-01-AUD.md:7 | df9446e | builder 回执提交（非 D） | 绑定风格差异，见发现 P2-2；无自指/无 base 指向/无环 |
| 交付-PF-CONTRACT-01-FIX.md:7 | 692d90b… | D | 正确 |
| 交付-PF-CONTRACT-01-FIX-AUD.md:7 | 9132354（7 位缩写） | builder 回执提交（非 D=692d90b） | 同 P2-2 |
| 交付-PF-CHECK-01.md:7 / -AUD.md:7 | 907f9ec | D | 正确 |
| 交付-PF-CHECK-01-FIX.md:7 | 2e3cac8 | D_FIX | 正确 |
| 交付-PF-GATE-01B.md:7 / -AUD.md:7 | 4ddff18 | D | 正确 |
| 交付-PF-GATE-01B-FIX.md:7 | 6d7cc6d | D_FIX | 正确 |
| 交付-PF-GATE-01B-FIX-AUD.md:7 | 6d7cc6d | D_FIX | 正确 |

全部 verified_against 对象均可解析且为所在提交祖先 → 引用图严格向后，无循环；交付哈希与回执哈希未互相冒充（df9446e≠dcb2990 等各自独立可解析）。

## 5. (c) 未绑定资产

- `~/.project-flow/seals/` 不存在（`ls` exit 1）；六个被审任务包 JSON 顶层 `dispatch_contract` 字段均缺失（node 解析实测 PRESENT/ABSENT 全 ABSENT；早前 grep 命中均为判据文字）。→ 封本资产无可复算对象，哈希链记 unverified（C2 同步登记）。
- 仓外 provenance manifest：仅 FIX 两包存在且可读（见 independence.md）；CHECK-01 原始（907f9ec）与 GATE-01B 原始（4ddff18）无 manifest 文件——原审计引用的仓外受控位置未在本机留存 → 记 unbound/unverified。
- 仓内受保护/探针资产（managed-bypass.mjs、regression-probe.sh、samples 等）在声明提交与基线均可达（见 evidence-reachability.md）。

## 6. 逐包裁决（原文措辞核对；本审计不复述为“通过”）

| 包 | 原始裁决 | FIX 后裁决 | 证据位置 |
|---|---|---|---|
| PF-CONTRACT-01 | **CHANGES_REQUESTED**（F1 managed 旁路封本） | FIX **ACCEPTED**，残留 R1–R6 | 审查-PF-CONTRACT-01-2026-12-05.md:4,:19；审查-PF-CONTRACT-01-FIX-2026-12-05.md:4 |
| PF-CHECK-01 | **CHANGES_REQUESTED**（F-01/F-02/F-03；同模型非盲） | FIX **ACCEPTED** | 审查-PF-CHECK-01-2026-12-06.md:4,:29-31,:35；审查-PF-CHECK-01-FIX-2026-12-06.md:4,:16 |
| PF-GATE-01B | **CHANGES_REQUESTED**（F-01 report 类型后拒；F-02 文档方向） | FIX **ACCEPTED**；全包最终 **ACCEPTED_WITH_LIMITATION**，C4 独立保管人双端见证仍保留为限制（由 FIX 不关闭） | 审查-PF-GATE-01B-2026-12-06.md:3,:17,:33,:40,:47；审查-PF-GATE-01B-FIX-2026-12-06.md:4,:14,:16 |

三包原始裁决均为 CHANGES_REQUESTED，本文件与回执均未将其写作通过。
