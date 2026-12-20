---
title: "PF-E1-ORIGINALS-01 核对矩阵"
doc_type: evidence
status: READY_FOR_REVIEW
owner: e1-originals-builder
last_verified: 2026-12-20
verified_against: f49e0283c55bb368a1636fd18aed190731599167
---

# PF-E1-ORIGINALS-01 · 核对矩阵

本文件只记录合成向量的实测矩阵，供 lead 与另席复核，不是验收结论，也不声称已经证明真实原件。基线为 S `f49e0283c55bb368a1636fd18aed190731599167`；所有运行时数据来自 `tests/e1-originals.test.ts` 的本次真实执行及日志。

## 1. 先冻结的独立预期

- 冻结文件：`/private/tmp/pf-e1-originals.baHXYg/impl/logs/02-vectors.json`；生成时间 `2026-12-20T12:35:58.583Z`，先于行为首红和待测函数调用。原始日志 `02-freeze-vectors.log`，退出码 exit 0。
- 方法（冻结文件 `method`）：独立 `node:crypto` 对三份原始 UTF-8 字节算 SHA-256、实际字节长度；`canonicalPlanningPackageDigest` 独立算规划摘要，`canonicalAuthoringTaskBookDigest` 算包书联合摘要；对象键按固定顺序构造；生成时没有调用、导入或观察 `compareE1Originals`。
- 两组均为 `profile=astra-planning-v1`、`planVersion=1`；会话、任务、起草基线、正文均不同，正文含中文和块外同名诱饵行。预期对象只含任务书规定字段。

| 独立预期项 | A | B |
|---|---|---|
| `taskId` | `PF-E1-ORIGINALS-A` | `PF-E1-ORIGINALS-B` |
| 会话段 / `outputRef` | `session-alpha-7f3c` / `session-alpha-7f3c/PF-E1-ORIGINALS-A/v1` | `session-beta-91d2` / `session-beta-91d2/PF-E1-ORIGINALS-B/v1` |
| `head` | `ee2c67a2300b9a07b9e92901f11633e5393d32ef` | `0f7e207d0dd0c772c71493419e793700ceb44e55` |
| `tree` | `d2e62ce152d5faa3d2f2592ca4f08c6db18e414a` | `fb853a999cdeae8e8a28c40cbda71614d5043b9e` |
| task 字节 / SHA-256 | 696 / `f2f45bd87f2c1ed024326e3ab35169df7466fd0f61403a021bc7b8dc8676da09` | 686 / `a8d159ff7beed88adf346f6bdca1b43bf89e590d89969c2c9323b0be4f26c4fb` |
| book 字节 / SHA-256 | 837 / `38b1505acaf7043130582dc8703bffb950ccb43049b3997e5675031c957957fb` | 778 / `20decbb9b8fc7f839f1e061d5d4d3403867b49bd842eafc5438837e8e5237b4b` |
| note 字节 / SHA-256 | 97 / `90db33f6d7eda583e613c0e1b69267eb86a6ef1ba4a469b73eca7a708d9a769d` | 85 / `3de7516d6f500b1b2223207b2a361949ba551cbd70da7bfb953eaa74cd309411` |
| `planningSha256` | `ced4c6631d85f72083025b6f65e7adfe355b34ceaa1f9465ad7e58b30b9bd2e6` | `b1a875efa844e774c7c66ed5583ecef320eb6df8b30d1a05b7c67a69b4900782` |
| 包书联合摘要（现有算法计算值） | `2ba1d8ccc316d576ce45ccd03867878eb4507234b0db3290a5fbc344ef01bcc2` | `1dacad7969afe1e0c80f12a9b772d2b8f7d429efa206371242331683a3cbe1a4` |

两组的规划摘要都不等于联合摘要。该联合值只用于展示既有来源形态，不成为新函数的输入、声明来源或放行依据。

## 2. 结果合同与判读

所有 285 个测试逐例 `deepStrictEqual` 完整结果，不以字段片段代替。成功结果只能是：

```text
{ kind: 'material-match', materialOnly: true, jointVerified: false, releaseAuthorized: false }
```

拒绝结果只能是：

```text
{ kind: 'reject', reason: <下表首因>, materialOnly: true, jointVerified: false, releaseAuthorized: false }
```

`tests 285 / pass 285 / fail 0 / cancelled 0 / skipped 0 / todo 0`，退出码 exit 0（`05-green-tests.log`）。下面是按日志组名归类的实际覆盖；预期首因与实际首因在绿测中一致。

| 组（日志原始前缀） | 数 | 覆盖分支、预期与实际首因 |
|---|---:|---|
| 固定向量独立核对、正例、边界与探针（无前缀） | 13 | 独立长度/摘要/规划/联合；A/B 原样成功；非零偏移只读有效区且不改变 backing；note 1 与 262144 成功、0 与 262145 得 SNAPSHOT、预期 note.bytes=262145 得 EXPECTED、合法长度但错误 task 内容得 TASK_RAW；非 UTF-8 note 仍按字节成功；1/128 安全段与重算一致的规划正例成功；匿名对象和干净 Proxy 预期不改写输入。另含访问器、抛错 Proxy、旧合成核和夹具锚点，见下。 |
| `EXPECTED` | 130 | 完整拒绝合同的首因 EXPECTED；缺 10 字段、额外自有键（含哨兵值）、null/undefined/数组/字符串根、继承代替自有；7 个坏 profile、8 个坏 taskId、7 个坏 planVersion、13 个坏 outputRef、6 个坏 head、6 个坏 tree、7 个坏 planningSha256；三件指纹各自坏 bytes（0、负数、小数、非安全整数、超上限、错型等）、坏 SHA、缺字段、额外哨兵字段、null/数组。坏预期时不读取 submitted。 |
| `SNAPSHOT` | 29 | 完整拒绝合同的首因 SNAPSHOT；A/B 每件 task/book/note 分别用 ArrayBuffer、Uint8ClampedArray、DataView、普通数组，拒绝非 Uint8Array；另拒绝 submitted 数组/null/继承字段、全部三视图共享 SharedArrayBuffer、note 的已 detach ArrayBuffer。 |
| `RAW` | 38 | A/B 每件 task/book/note 改一字节、去尾 LF、加尾 LF、预期字节数差一；交换 task/book 得 TASK_RAW；缺 note 或增提交字段得 SNAPSHOT。只改 note 等长换摘要仍得 NOTE_RAW；只改 book 正文仍得 BOOK_RAW（两者规划摘要均未变）；等义重排 JSON 虽有同语义仍得 TASK_RAW；A/B 跨组拼接得 TASK_RAW。 |
| `PRIORITY` | 9 | 多错并存时实际首因顺序：EXPECTED > 无效 submitted；SNAPSHOT > task 原始差异；SNAPSHOT（额外键）> TASK_RAW；TASK_RAW > BOOK_RAW；BOOK_RAW > NOTE_RAW；TASK_RAW > 无效 UTF-8 FORMAT；NOTE_RAW > 无效 UTF-8 FORMAT；FORMAT > IDENTITY；IDENTITY > PLANNING。 |
| `INNER FORMAT` | 29 | 外层原始指纹匹配后，预期与实际均为 FORMAT：task/book 非法 UTF-8、UTF-8 BOM、截断 JSON、根为数组、authoring 缺失/null/数组、普通/转义重复解码键；书 CRLF、NUL、失顶格 authoring、内联、带引号键、额外缩进子项、重复块、重复 seat、缺冒号空格、尾空白、带引号 seat 键、空值、字段乱序、错缩进、大写摘要、重复或缺失 content_sha256。 |
| `INNER IDENTITY` | 29 | 外层指纹匹配后，预期与实际均为 IDENTITY：包书 plan_version 0，包或书单边 2，错 task.id，包或书引用换安全会话/错形状，替代席 Writer（无 waiver 或有匹配 waiver 均拒），Astra 夹未用 waiver，authoring 空/缺 seat/额外哨兵，projection_profile 或 dispatch_contract 存在（即使值为 null 也拒），repo 缺/head 或 tree 错，书 verified_against 缺/重/错大小写/只错头，包书同时换自洽 head 但非预期值，书 plan_version 缺/重/前导零。 |
| `INNER PLANNING` | 8 | 外层指纹匹配、身份成立后，预期与实际均为 PLANNING：只包声明错、只书声明错、包书同改且与外部旧值不符、四值全错但复算不同、包书正确而外部 planningSha256 错、只改 task.notes 令复算/声明陈旧、notes 与书正文都改但声明陈旧、包书内部自洽重写而外部预期仍旧。 |

### 2.1 非前缀组中的特殊断言

- 访问器用例：有 getter 的预期以 EXPECTED 拒绝，计数证明 getter 未被调用；预期失败时 `submitted` 代理完全未被碰触。
- 抛错 Proxy：读取预期或提交时的陷阱抛错被收束为带合同字段的 `reject`，没有异常逃出。
- 干净 Proxy：只经自有属性描述符捕获，正常返回完整 `material-match`，未触发 get trap。
- 旧合成核：对结构有效的 `synthetic-only` 目录和真实 `checkSyntheticAuthoringSource`，两件规划正例都真实到达既有联合摘要比较并返回 `refused` / `reason: digest-mismatch` / `releaseAuthorized: false`；不是缺少目录提前拒绝。新函数返回的 `jointVerified:false` 和既有核的拒绝方向一致，并非以规划摘要冒充联合验证。
- 重复输入：常规用例由 `runCase` 逐例核对完整结果并比较预期、提交与 backing 的调用前后 SHA-256（重复调用结果一致，输入未改写）；访问器、Proxy、匿名预期及既有合成核等特殊探针用各自的显式断言核对完整结果，不冒用 `runCase`。

## 3. 先红后绿证迹

1. 冻结源码快照 `03-red-source.snapshot.ts`：缺少 NOTE_RAW 比较的单增量（其余链完整，不是缺模块/编译错/桩），14366 字节，SHA-256 `cd56c940afba6f3d241ab053e5467ba1f5f01d90245e2f2b81802cbe283b8964`。
2. **先红**：`04-red-tests.log` exit 1，`tests 285 / pass 273 / fail 12 / cancelled 0 / skipped 0 / todo 0`。其中 10 项是真实行为红：等长换 note、note 两向尾 LF、预期字节差一、只改 note 正文和优先级等，实际返回 `material-match`（或越过 NOTE_RAW 落到 FORMAT）而预期为完整拒绝 `NOTE_RAW`。另 2 项是测试夹具自身错误（书正文诱饵误用 A 的硬编码、边界夹具误改预期 task 指纹），原日志保留，不当作行为红。修正夹具未改实现后见下一步。
3. **仍先红**：`04b-red-tests.log` exit 1，`tests 285 / pass 275 / fail 10 / cancelled 0 / skipped 0 / todo 0`。10 项全为 NOTE_RAW；例如 RAW A 改 note 一字节的断言实际 `{kind:"material-match",materialOnly:true,jointVerified:false,releaseAuthorized:false}`，预期 `{kind:"reject",reason:"NOTE_RAW",...}`；优先级用例实际 FORMAT 而预期 NOTE_RAW。日志保留断言差异。
4. **后绿**：只在 `src/core/e1-originals.ts` 加入实际 note 字节数和 SHA-256 比较（`04c-red-to-green.diff` 仅这一段改动），同一测试 `05-green-tests.log` exit 0，`tests 285 / pass 285 / fail 0 / cancelled 0 / skipped 0 / todo 0`。源码最终 SHA-256 `88132ee794534e20f02ea837a752b86a40155fcb4162129b01c2185fb62c4dd3`；测试最终 SHA-256 `9d0ae487f1b220afac5fa166118a9de3ab401b318d43e8dfbe8682d07c617b13`。

## 4. 纯度证据、范围与局限

- 最终静态审查 `11-c4-static.log` exit 0：逐文件审查与只读 Node 文本/静态扫描（不是 TypeScript AST 分析）。`src/core/e1-originals.ts` 只有 `node:crypto`、`./authoring.ts`、`./authoring-source-evidence.ts` 三个静态来源；后两者闭包只再依赖 `node:crypto` 与 `./authoring.ts`，无动态 import/require。闭包三件共 37219 字节、903 行。入口只出现一个导出函数（第 367 行）。
- 静态禁止标识扫描的最终可执行命中为空；依赖里既有的 `Buffer.byteLength` 仅用于纯内存限长（102、177 行），第 221 行 `process` 只在注释中。扫描早先两次失败记录（TypeScript 包只有版本入口；初版禁词过宽误报既有 Buffer/注释）都保留，未覆盖成通过。
- `git grep -n -E 'e1-originals|compareE1Originals' HEAD -- src plugin scripts package.json` 在基线提交无匹配；新入口只新增、未接到旧入口、CLI、MCP、help、配置、依赖或任何动作句柄。未证运行时隔离的绝对性：静态审查和合成测试不能证明所有引擎/优化路径或真实运行中绝无副作用，也没有系统调用跟踪；结论限于这份源码闭包与实际测试。
- 未读取真实原件、未判断清单签发/负责人/撤销/验签、未实现通用 YAML、未生成正式材料或资格。双重替换清单与三件仍可能相符。任何未列明输入、运行时或真实数据上的保证都未验证，留待另席复演与 lead 评定。
