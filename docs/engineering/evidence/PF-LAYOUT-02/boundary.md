# C3 — 固定目标、逐件身份与边界拒绝

本文件是 builder 的自检证据，不是独立审计或接受结论。核心 `src/core/fixed-layout-init.ts` 的 `assertSafeRelativeName`、`assertFixedLayoutTarget`、`assertObservationIdentity` 与实际适配器 refuse 路径由 `tests/fixed-layout-init.test.ts` 的 C3 四例执行；最终 attempt 25（定向 29/29）和 attempt 29（全量 1252/1252）均退出 0。行为修复轨迹见 `attempts.jsonl` 的 attempts 1–6；最终证据以 24–29 的最终字节为准。

## 固定目标面

- `assertFixedLayoutTarget(root, relativePath)` 只接受 root 精确等于 `W`、relativePath 精确等于合同的 `.pf/layout.json`；先经安全相对名检查再经既有 `classifyLayoutPath` 分类，不接受等价写法或自行拼接。
- 测试列出 H/C/O、大小写变体、尾空格、空 root 与 `W/`，全部 `BOUNDARY_REFUSED`。路径别名 `.pf/./layout.json`、`.pf//layout.json`、点段、前导 `/`、反斜杠、盘符、尾斜杠、前后空白、近似前缀 `.pf-old/layout.json`、嵌套 `sub/.pf/layout.json`、NUL、U+0085、大小写、尾点和非 ASCII 文件名逐个拒绝。
- `assertSafeRelativeName` 拒绝非字符串、空串、大于 4096、首尾斜杠、空段、`.`/`..`、反斜杠、冒号、空白、NFC 不稳定的组合字符与非法路径。C0 的 U+0000–U+001F 共 32 个、U+007F 及 C1 的 U+0080–U+009F 全部 32 个码点逐点实测；每个 C1 错误原因含对应 `U+0080..U+009f`，且检查顺序在通用空白/NFC 之前（测试同时核对实现中该顺序）。
- 允许的普通相对名只用于只读旧引用/夹具，不等于授权写目标；唯一写目标仍由上述固定判定决定。

## 观察身份与预检后替换

- `assertObservationIdentity` 逐层核对本进程能力、已发绑定和观察：夹具 root/device/inode、workspaceId，主树/主树的子目录/链接树/链接子目录的 checkoutRoot、workspaceRoot、commonDir、gitDir、isLinked；无 origin；runner ledger 不在 worktree 且其 root 的 basename 等于 cloneKey；Git 解析的真实 info/exclude 两路径等于 `commonDir/info/exclude`。测试 20 个结构变异加 null 观察分别得到 `FIXTURE_IDENTITY_MISMATCH`、`WORKSPACE_ID_MISMATCH`、`WORKSPACE_BINDING_MISMATCH`、`ORIGIN_PRESENT`、`RUNNER_LEDGER_UNBOUND`、`CLONE_KEY_MISMATCH`、`EXCLUDE_PATH_MISMATCH`、`INVALID_OBSERVATION`。
- 真实临时主树与 linked 树夹具上：把 `.pf` 做成指向界外的链接、`layout.json` 做成链接或 FIFO，都在 observe 以 `BOUNDARY_REFUSED` 拒绝；把 `.pf/layout.json` 硬链接到夹具内另一份规范元数据，以 `UNEXPECTED_LINK_COUNT` 拒绝。适配器只 lstat/读取、没有写调用；完整树快照与界外哨兵不变。
- `C3: replacing the layout leaf after preflight...` 在 `readLayout` 返回后把叶替换为指向界外哨兵的符号链接。预检已过的发布步骤最终 `layout:final-check` 检出观察不复原，返回 `recovery_required`、`BOUNDARY_REFUSED`、stage `observe`，差异为 `post-failure observation failed`。没有调用 `removeLayout`/`removePfDirectory`/`restoreExclude`，链接仍保留供查，哨兵原字节不变；该例用 keep 标出现场，未强行清理。最终保留的 15 个夹具之一属于此恢复/拒绝场景。

## 真实装置与边界说明

所有路径都位于 `PF_LAYOUT_FIXTURE_PARENT=/private/tmp/pf-layout-02.gDbciC/fixtures` 下新建的 mode 0700 合成 X，含空格和中文目录名，两个真实 Git 树由 `git init`/`git worktree add` 建立。没有打开真实项目、旧引用、凭据或网络目标；`DiskLayoutIo` 只存在测试文件并显式注入，核心没有真实磁盘适配器。AUD-R01 原模块、CLI/MCP、E1 未改。对本机会话用户/系统级恶意并发、内核级重命名竞争、跨平台文件语义与真实项目路径的覆盖仍属未验证（见回执）。
