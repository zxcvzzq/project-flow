# C1 — 核准范围、外绑定与无副作用导入

这是 builder 的自检证据，不是独立审计、正式 gate 或接受结论。判据 C1 见任务书 §4；本文件对应 `docs/engineering/evidence/PF-LAYOUT-02/scope.md`。

## 已核准输入与写集

- 外部签发只读核对：`ISSUANCE-PF-LAYOUT-02.md` SHA-256 `bfbecf112f50f4ad7a536cde8d165eb33fb3defb268962c4e0848640fb76f816`；`ISSUANCE-PF-LAYOUT-02.json` SHA-256 `621df0947f2d7c99677d48d2f3835f219206c9e5c1a9d223b8df6c03c1248c84`。另读 `LEAD-REVIEW-02.md`、`SANDBOX-PROBE-02.md` 和仓外 v1 原件，未改这些只读文件。
- 施工仓为 `/private/tmp/pf-layout-02.gDbciC/repo`，分支 `layout/pf-layout-02-setup`；S=`a5d5733e8547f565785550a633964d882a3def80`，S 的父 I=`ef530433d8c5b1f76b9ad902b8813803d16472c7`。每个 shell 从外部签发字面量设置 `PF_LAYOUT_BASE=S`，开工时 `HEAD=S` 且 `HEAD^=I`。S 的 tree 为 `8e1cead43c8818efa8142a7f99c72accabdabebe`。
- S 相对 I 仅新增两个包书：`docs/engineering/tasks/PF-LAYOUT-02.task.json`（blob `3bde72d7c5e5d97156262828abbe68979197f6cf`，原始 SHA-256 `e585ca5cf8e0947ba52d998481ec28138aea9c32643d8edd8f2d8d6cf9591047`，14661 B）及 `docs/engineering/tasks/任务书-PF-LAYOUT-02.md`（blob `8b49dc055ae81b355244d9b8b1b958ab11e93853`，原始 SHA-256 `85466d217b23a2fe38d8db4320dd5e201024cb80a1f737cccb85edfa409da14a`，38737 B）。这两件与仓外 v1 原件逐字节摘要相同，原件为只读。
- S 中已接受的 01 模块 blob `b244baf8301dd1681abf246b4526ebeb1cae3cdb`、01 测试 blob `efed5e78015dacf6c195216ef9e5eddb9355b1a4` 保持不动；合同 `docs/engineering/plans/PF-FIXED-LAYOUT.md` 仍为已接受原字节。未触碰 AUD-R01 原模块、E1、CLI/MCP 或任何真实项目。
- 授权写集为 13 个新普通文件：核心与测试各一、回执一、证据目录的八份判据 Markdown、`attempts.jsonl`、`manifest.json`。实现只在 `src/core/fixed-layout-init.ts`；唯一写盘适配器只作为 `tests/fixed-layout-init.test.ts` 中的私有测试类 `DiskLayoutIo`，经显式 `LayoutInitIo` 注入，核心无真实磁盘写入口。

## 判据观察与定位

| C1 要求 | 实现/测试定位 | 实测观察 |
|---|---|---|
| 仓外绑定、I→S 两包书、原件与两个 blob | 本节上列事实；S 提交 `a5d5733e…` | `git diff-tree S` 仅 A 两包书；`HEAD^=I`、`HEAD=S`，包书与 v1 原件同摘要。 |
| 新进程导入无副作用、无现有入口接线 | `tests/fixed-layout-init.test.ts:851` | 在独立 Node 进程中 `import()` 核心，仅输出排序后的导出名，未创建文件；隔离子进程的 X 完整快照前后相等。静态检查 `package.json`、`src/cli.ts`、`plugin/mcp-server.mjs`、`plugin/observatory-detail.mjs` 未引用新模块，导出枚举无 default 或自动写入口。 |
| 缺凭据、错根、过期、撤销、伪造及重放在探测前拒绝 | 核心 `createFixtureAuthority` `src/core/fixed-layout-init.ts:244`、`assertAuthority:285`、`revokeFixtureAuthority:271`；测试 `tests/fixed-layout-init.test.ts:786`、`:820` | `CAPABILITY_REQUIRED`、`CAPABILITY_REVOKED`、`CAPABILITY_EXPIRED`、`CAPABILITY_ACTION_DENIED`、`CAPABILITY_ROOT_DENIED` 分别命中；只传本进程签发且未撤销/未过期的能力，跨 root/action 不可用。所有拒绝路径适配器 calls 为空、writeCalls 不变、X 快照无差异；测试仅用合成夹具值。 |

## 尝试绑定与边界

- 初版 F 的 authority/导入两例包含在历史最终定向运行 attempt 25（29/29）与完整 `npm run check` attempt 29（1252/1252；attempt 28 是同一旧最终字节的重复全量运行）；首次实施后行为红见 attempt 1，其 C2 例暴露了一条过强空 roots 断言，随后测试纠正，未放宽授权判定。F1 返修后的最终结果见下节。
- 所有测试只在显式 `PF_LAYOUT_FIXTURE_PARENT=/private/tmp/pf-layout-02.gDbciC/fixtures` 下新建 X；真实仓、真实用户 HOME/FLOW_HOME、凭据和网络均未作为输入或目标。签发不是密码签名，能力是进程内对象校验，不认证真实用户身份；本片未接线，因此不声称任何真实入口已受保护。
- 原始日志不另列文件，全部转义保存在本目录 `attempts.jsonl`；复算与最终绑定步骤见 `verification.md` 和回执。

## F1 返修：许可与范围未扩

- F1 只修改原授权的两份受测文件及原证据/回执；新增四个定向回归例，不新增源模块、不接 CLI/MCP。最终核心 SHA-256 `d9e39c061f94753f787a39db67a8756fc819c359f0b07c02834cbf998ba8c4ff`，测试 `b047936964ce30d14dcbeae297c0ca34daa08b47f9e34dec3a561f619d9bc6ea`。
- F1 先保存真实行为红 attempt 30（33 tests，29 pass，4 fail，exit 1；四个新边界断言在旧核心上失败），修核心后 attempt 31 typecheck exit 0，attempt 32 因旧静态顺序断言误命中新增 helper 的同名 NFC 表达式退出 1，改 helper 写法后 attempt 33 定向 33/33 exit 0；最终 attempt 34 typecheck exit 0、attempt 35 01 回归 9/9 exit 0、attempt 36 全量 1256/1256 exit 0（含 typecheck）。原始输出均内嵌在 attempts 30–36。
- 新例仍只在显式 B 下建 X、经私有测试适配器；无网络、真实凭据/项目或提权。C1 新进程导入与无现有入口接线断言未变并通过。
