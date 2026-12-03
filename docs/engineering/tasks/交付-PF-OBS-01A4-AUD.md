---
title: 交付-PF-OBS-01A4-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (claude-ro / qwen4-max)
last_verified: 2026-12-04
verified_against: 33eb4226508c84ee6afbf7ceaecb96826d60e6a4
---

# 交付-PF-OBS-01A4-AUD · 真实 GenUI 与详情入口 · 独立审计

## Review conclusion

CHANGES_REQUESTED — 契约面/质量门/边界/M4 BLOCKED 真实性全部独立复现成立（722/722、check-return 0 errors、31+31 审计断言全绿），但审计自建探针证实 1 项 P1：详情适配器 out-of-index 历史定位分支未过 policyGate，evidence 当前/历史正文与敏感名历史正文可被 exit 0 返回，违背 M3"evidence 恒仅元数据/敏感仅元数据"的冻结契约面；需窄 FIX 包修复并补回归。裁决权在 lead。

## 一句话结果

独立重开输入（自写 aud-mcp/aud-negative/aud-host 三驱动，不复用 builder 脚本）复验 PF-OBS-01A4：A1 契约面 31/31、A5 枚举负例 31/31、A3 全量 722/722 与 D2 克隆 check-return 0 errors、A4 边界干净（声明集=实际集 33 文件）、A2 宿主事实逐项重推一致且 M4 BLOCKED 真实；另发现 F-01（P1，策略旁路，三探针可复现）与 5 项 P3（引用数字、宿主措辞、判据枚举、计数滞后、越界游标观察项），建议 CHANGES_REQUESTED，M4 维持 BLOCKED。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01A4-AUD.md`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/A1.md`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/A2.md`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/A3.md`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/A4.md`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/A5.md`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/A6.md`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/aud-mcp.mjs`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/aud-negative.mjs`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/aud-host.mjs`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/red-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/red-check-return-stub.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/green-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/builder-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/builder-check-return-d2clone.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/green-check-full.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/green-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/green-mcp-focused.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/docs-check.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/aud-mcp-run.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/aud-mcp-transcript.json`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/aud-negative-run.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/aud-negative-transcript.json`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/aud-host-run.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/aud-host-inventory.txt`
- `docs/engineering/evidence/PF-OBS-01A4-AUD/raw/A4-boundary.txt`
- `docs/engineering/experience/GEN-PF-OBS-01A4-AUD.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| A1 | AUD 树 HEAD 33eb422（含 D1 1ca70a8/D2 032f100）；纯 node stdio，无宿主 | 惰性/分页游标/未知 hash/越界路径独立复验，与 D2 一致 | 达成：31/31 PASS；marker 法证启动零加载、首调恰 1 spawn；双入口逐字节深相等；oldrev 三元组与 D2 逐字一致（commit 6c27189b…）；信封键集=D2；snapshotId 差异由树内容差解释（DESIGN revision/bodyBytes 不变量逐字一致） | `aud-mcp.mjs` exit 0 | A1.md、raw/aud-mcp-run.txt、raw/aud-mcp-transcript.json |
| A2 | 已安装 DSH NEXT.app（只读 plutil+asar）；~/.dsh 仅路径提取 | 版本/扩展点事实核对，M4 BLOCKED 真实；不启动/不登录/不改配置/不触云 | 达成：2.0.24-next、29018 条目、action-cards 注册原句、plugin-detail=无状态 bundle 说明书库、活动配置指向主检出——逐项与 D2 一致；DETAIL.md 措辞 0 命中记 P3（F-03），实质结论不变 | `aud-host.mjs` exit 0 | A2.md、raw/aud-host-inventory.txt、raw/aud-host-run.txt |
| A3 | D2 快照（干净克隆 /tmp/aud-a4-d2-7140 @032f100）+ AUD 树 | 定向、722/722、docs:check、check-return base a6046f3 0 errors，warnings 单列 | 达成：10/10+6/6；722/722（83.3s，首跑无抖动，无需双日志）；docs:check 0；D2 克隆 check-return errors=0/warnings=1（结构性回执自声明提示，与 builder 记录同形）；AUD 树直跑的 4 CR-12 errors 为基线范围污染，非 builder 缺陷 | 各命令 exit 0（克隆 check-return exit 0） | A3.md、raw/green-*.txt、raw/docs-check.txt、raw/builder-check-return-d2clone.txt、raw/builder-check-return.txt |
| A4 | git diff a6046f3..1ca70a8..032f100..33eb422 | D1/D2 边界、无 src/**、无 forbidden、无宿主安装 | 实质达成：D1=9 文件⊆builder allowed_paths，D2=24 仅证据/回执/GEN，src diff 空，forbidden grep 无匹配，声明集=实际集（33）；契约 blob sha 与 M5 逐字一致；D2 零代码漂移。AUD 判据 D1 枚举漏列 mcp-server.mjs/README/DESIGN（builder 白名单内）→措辞差 F-04 交 lead | diff/grep/shasum 见日志 | A4.md、raw/A4-boundary.txt |
| A5 | /tmp 自建 git 夹具 + AUD 树 CLI/MCP | 伪造/篡改/越界/未知 hash/根越界/参数超集逐项拒绝证据 | 枚举类全部达成（31/31：not_indexed/docid_mismatch/locator_mismatch/revision_unlocatable/symlink 文件+目录不索引/超大 not_readable/13 例 exit 2 无栈/游标畸形/负 offset/跨快照/limit=0/-32602 超集与遍历）；**另证实枚举外 P1 旁路**：evidence 当前/历史正文、敏感名历史正文经 out-of-index 分支 exit 0 返回（F-01） | `aud-negative.mjs` exit 0（契约断言）；探针 OBSERVE 如实记录 | A5.md、raw/aud-negative-run.txt、raw/aud-negative-transcript.json |
| A6 | 全部审计输出 | P0–P3 分级、已验证/未验证分列、M4 解除条件与不得宣称面 | 达成：F-01 P1（CONFIRMED）+F-02…F-06 P3，无 P0/P2；未验证单列；M4 维持 BLOCKED，解除条件三条与不得宣称面写明 | 见 A6.md | A6.md |

## 验证证据

### 先红后绿（本回执自检，同一命令）

红（回执仅草稿、缺判据/章节/声明时）：
`node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01A4-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-OBS-01A4-AUD.md --base=33eb422 --json` → **exit 1**：

```
{"schemaVersion":1,"ok":false,"summary":{"errors":38,"warnings":0},"findings":[{"rule":"CR-02","severity":"error","message":"criterion A1 does not appear in the receipt body",…
```

（全文 raw/red-check-return-stub.txt；另有回执不存在时的输入契约对照 raw/red-check-return.txt → exit 2 `receipt not found.`，无栈。）

绿（本完整回执落盘后，同一命令）→ **exit 0，errors=0**，warnings 单列于 raw/green-check-return.txt
（预期仅 CR-12 结构性提示：回执自声明而实际集按设计排除回执；首跑若含 green-check-return.txt
"声明未变更"提示，落盘后复跑消除，与 builder M5 记录同法）。

### 质量门与契约复验（全部实跑）

- `node --test tests/observatory-detail.test.ts` → exit 0（10/10）；
  `node --test --test-name-pattern='flow_document_body' tests/mcp-server.test.ts` → exit 0（6/6）。
- `npm run check` → exit 0（**tests 722 / pass 722 / fail 0**，raw/green-check-full.txt）。
- `npm run docs:check` → exit 0（启动包 v4.6，工具 0.1.0）。
- D2 干净克隆 check-return（base=a6046f3）→ exit 0，errors=0/warnings=1。
- `aud-mcp.mjs` → exit 0（31/31）；`aud-negative.mjs` → exit 0（契约 31/31，探针 4 条 OBSERVE）；
  `aud-host.mjs` → exit 0。
- 不变量精确复现：oldRevision `fd09f700…cc2a5`、oldDocId `doc-015221fec2`、定位 commit
  `6c27189b23ea9cc4979287a6f0a4af571376f92a`、DESIGN revision `57fd1930…1096`、bodyBytes 151671、
  契约 blob `4b5c2b8d…`/`21955f07…` —— 均与 D2 原始记录逐字一致。
- 环境：macOS（Darwin 27.2.0）、Node v24.14.1；快照口径：本树 snapshotId=3b3a9764ffe5519b
  （与 D2 84a41873d3a281fd 不同属预期：AUD setup+本审计证据被索引；对照用不变量而非快照值）。

## 未验证

1. 宿主 GUI 全链路（M4 BLOCKED 面）：启用/断开/禁用、聊天冷启动实机、点卡片→独立页→返回筛选、
   截图/录屏与响应对照——需 lead 授权宿主窗口（见需要决定），本审计无权拆除。
2. 宿主真实登录态本身：只读路径提取证实活动配置指向主检出；凭据面未读，builder 的登录态陈述未独立复核。
3. F-01 在真实宿主 MCP 客户端内的可达性：冻结宿主不可启动，探针为直连 stdio/CLI 等价面（同一适配器代码路径）。
4. 10× 规模仓库的 120s MCP 超时边界、跨浏览器/跨平台呈现与像素级回归（builder 已列，维持未验证）。
5. 本回执 green-check-return 的最终复跑在回执落盘后执行（raw/green-check-return.txt 含首跑+复跑两段，同 builder M5 法）。

## 自决记录

- 预工作自检：范围/权限=只读审计，仅写本包 allowed_paths（回执/证据/GEN），产品代码零写入；
  事务/副作用=无 commit/push/gate，夹具全在 /tmp 用后销毁，宿主只读不启动；幂等/并发=驱动可重跑
  （快照随证据落盘漂移已用不变量对照消解），与 npm check 后台并行无文件冲突；拒绝路径=全部负例
  实测 exit 码+错误码+无栈；红线=未触 8787/8812/云端/凭据，未改台账/冻结契约，未 push。
- builder check-return 复验改用 D2 干净克隆：AUD 树直跑会把 AUD setup+审计证据计入实际变更
  （4 条 CR-12 error，raw/builder-check-return.txt 保留为方法学反例）；克隆法与上一轮 A3-FIX 独审一致。
- 不复跑 builder host-inventory.mjs/live-mcp.mjs：前者会覆写 builder 证据（越本包 allowed_paths），
  后者违背 LESSON-GEN-003 独立重开输入；改为自写三驱动独立重推。
- 变更文件列出回执+全部审计证据/脚本/GEN（27 路径，均 ∈ allowed_paths）：派单硬检查 #9"只列回执"
  与 CR-12（未声明实际变更=error）及判据证据文件要求冲突；沿上一轮 A4V-AUD 先例声明全部实际写入，
  偏差留 lead 复核（产品文件零改动，#9 的实质意图满足）。
- 探索性探针与契约断言分离：探针只 OBSERVE 不改退出码，避免"矩阵全绿"掩盖 F-01；
  探针夹具为 /tmp 临时授权根，未用真实项目数据。
- requireCommit=true 与审计员"不 commit"边界冲突：按红线"原始审计证据由 lead 原样封包"，
  本会话不 commit，由 lead 封包提交。
- A4 判据枚举差按"builder 包白名单口径"判定实质达成，措辞差单列 F-04 交 lead，不擅自改判据。

## 需要人工复核

- F-01（P1）裁决与 FIX 包范围：out-of-index 分支补 policyGate + 三探针收编回归；修复前
  "evidence 恒仅元数据/敏感仅元数据"不得写为已验收绝对面。审计员不能代改代码。
- F-04：本 AUD 判据 A4 的 D1 枚举与 builder allowed_paths 不一致（漏列 mcp-server.mjs/README/DESIGN），
  请 lead 澄清措辞，避免后续审计误判越界。
- F-05：AGENTS.md/plugin/README.md 工具计数 15→16 同步的当值写者与 SHA（builder 已登记，仍开放）。
- 硬检查 #9 与 CR-12 的冲突处理（见自决记录）：本回执按先例声明全部证据文件，请 lead 确认口径。
- 利益冲突声明：本审计会话未参与 PF-OBS-01A4 实现；执行槽 auditor-strong（claude-ro / qwen4-max），
  与 builder（cc-qwen38-flash / qwen3.8-flash）模型与会话均不同。subagent 执行，无 agent-runs.jsonl
  台账行（按 AGENTS.md 记于回执，不伪造台账）。
- M4 BLOCKED 解除路径沿用 builder 需要决定（宿主窗口/bundle 授权/v1 形态三选项），审计确认其真实，
  不代 lead 裁决。

## 需要决定

- needs: lead
- blocking: true
- question: F-01（P1，out-of-index 分支绕过 evidence/敏感名/类型准入策略，三探针 exit 0 返回正文）如何处置后再接收 PF-OBS-01A4？
- options: ①开窄 FIX 包：else 分支 locateInHistory 前对重建 doc 施加同一 policyGate，收编 A5 三探针为回归测试，修后独审复核增量；②带例外接收：更正 M3 绝对化陈述并登记例外（不推荐——违背冻结契约"正文永不返回"面）；③回滚 flow_document_body 注册（过度——其余契约面全部成立）。
- recommendation: ①；修复面窄（单分支补门+三用例），不动冻结契约、宿主与 src/**。
- consequence: 选①前 A4 的 M3 验收面保持 CHANGES_REQUESTED，不得宣称"evidence 恒仅元数据/敏感仅元数据"为绝对面；选②需 lead 书面例外并承担契约面缩水；选③损失已验证的 16 工具契约面。

## 经验系统交付检查

- 采纳 LESSON-GEN-003（hit: kit/06-通用经验；"独立重开输入，不依赖成功摘要"）：自写三驱动
  （aud-mcp/aud-negative/aud-host）而非复用 builder 脚本；oldrev 三元组从 git 独立重算；
  宿主清单独立重推；check-return 用干净克隆重放。采纳结果：核心数字全部精确复现，
  并发现摘要式复核会漏掉的 1 项 P1 旁路与 2 处引用瑕疵（F-02/F-03）——独立重开输入直接产生审计价值。
- 新增：1 条（见本次发现，六字段行式）；通用候选已脱敏写入
  `docs/engineering/experience/GEN-PF-OBS-01A4-AUD.md`（SRC-002，提案，未动 docs/kit，
  promote 由启动包 owner 决定）。无其他新增。

## 本次发现

- 触发信号：索引门控读接口的主路径对某类文档明确拒绝（仅元数据/敏感名），但存在"调用方自带 (路径, 版本哈希) 公式→历史源定位"的回退分支，且策略函数只在索引命中分支调用。
- 一句话结论：凡能返回内容的回退/历史定位分支，必须在返回前对重建对象复跑主路径同一套准入策略（类别/类型/敏感名门），并把"主路径被拒类别×回退输入形状"做成负例回归；只门控索引命中等于给同一内容开无策略旁路。
- 证据：内部审计（已脱敏）：只读详情适配器对索引内证据类/敏感名文档 exit 1 正确拒绝；同一文档改走 (relPath, revision) 历史定位分支后 exit 0 返回完整正文；三个独立临时 git 夹具探针复现（证据类当前版/证据类历史版/敏感名历史版），对照组同命令形状均正确拒绝（raw/aud-negative-run.txt）。
- 适用范围：任何索引门控+历史/回退解析的读 API（git 历史定位、版本化文档服务、缓存回源、归档检索）；无回退分支的纯索引接口不适用。
- 失效条件：回退分支与主路径重构为共用单一策略 choke point（结构性保证）且回归覆盖回退面全部策略类别后，降级为评审提示。
- 复核日期：2027-03-04

## 独立反例

1. **策略旁路（F-01，P1）**：同一 evidence 文档——索引 docId 直取 → exit 1 `evidence_metadata_only`（N3）；
   改用当前内容 sha 作 revision 的公式 docId → **exit 0 正文完整返回**（P-EV-CURRENT）；
   历史版同样返回（P-EV-OLD）；敏感名 token-plan.md 当前版 exit 1 `sensitive_path`（N4），
   历史版 **exit 0 含 SECRET-TOKEN-BODY-V1 正文返回**（P-TOK-OLD）。拒绝与旁路同夹具同命令形状，
   差异仅在输入路径——证实旁路属实现分支遗漏而非夹具假象。
2. **引用数字反例（F-02）**：回执/M2 写 body 155,036 bytes；D2 自己的 transcript 记 151671，
   审计独立实测 151671（revision sha 逐字一致）——155,036 无原始出处。
3. **宿主措辞反例（F-03）**：两宿主包全文件检索 `DETAIL.md` 0 命中；实际机制
   "locale meta.detail file, otherwise README"（plugin-manager README 独立提取）。
4. **基线范围污染反例（方法学）**：AUD 树直跑 builder check-return（base=a6046f3）→ exit 1、
   4 条 CR-12 error（AUD setup+审计证据被计入）；D2 干净克隆同参数 → exit 0、errors=0。
   证明"check-return 失败"不等于"builder 交付缺陷"，基线范围必须先对齐。

## 发现分级与建议

| ID | 级别 | 状态 | 定位 | 事实/影响 | 建议 |
|---|---|---|---|---|---|
| F-01 | P1 | 已验证 CONFIRMED | plugin/observatory-detail.mjs:381-432（门 :312-320 唯一调用 :351） | out-of-index 分支无 policyGate：evidence 当前/历史正文、敏感名历史正文 exit 0 返回；M3 绝对化陈述不成立；授权根内只读越策略，无写入/无根外逃逸 | FIX 包补门+三探针回归；修前不得宣称该绝对面（见需要决定） |
| F-02 | P3 | 已验证 | 交付-PF-OBS-01A4.md 验证证据节、M2.md | 155,036 bytes 引用无出处（原始=151671，独立复现） | FIX 回执更正引用 |
| F-03 | P3 | 已验证 | raw/host-extension-points.md、M4.md | "meta.detail→DETAIL.md" 字符串 0 命中；实质结论不变 | 更正措辞 |
| F-04 | P3 | 已验证 | 本包 criteria.A4 vs builder allowed_paths | D1 枚举漏列 3 个白名单内文件；builder 无越界 | lead 澄清判据措辞 |
| F-05 | P3 | 已验证（builder 已自报） | AGENTS.md:138、plugin/README.md:1 | 计数 15+4 滞后于实际 16+4 | 注册写者按 56 号计划同步 |
| F-06 | P3 | 已验证（观察项） | src/commands/project-status.ts:812 | 越界 offset 游标→exit 0 空页（负 offset 拒绝）；快照绑定只读，无越权 | 后续批澄清越界页语义 |

无 P0/P2。已验证/未验证分列见 A6.md；M4 维持 BLOCKED：解除条件=①授权宿主页测窗口
（启用/断开/禁用+冷启动+返回筛选+截图/录屏）②独立页面形态需另批 bundle 安装授权
③窗口内新 SHA 重跑双入口烟测；不得宣称=宿主 UI 已验收/独立详情页已实机/像素级回归通过/
M4 已解除，及 F-01 修复前的 evidence/敏感绝对面。

**建议裁决：CHANGES_REQUESTED**（F-01 需窄修复；其余机器面全部独立复现成立，修复后建议按增量复核转 ACCEPTED）。裁决权 lead。
