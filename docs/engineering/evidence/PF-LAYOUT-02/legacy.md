# C6 — 独立绑定的六类合成旧引用只读核对

本文件是 builder 自检证据。核心为 `src/core/fixed-layout-init.ts` 的 `readLegacyReference`、`assertSafeRelativeName` 和只读端口；初版 `tests/fixed-layout-init.test.ts:2083–2286` 三个 C6 例（历史）；初版 F attempt 25 定向 29/29、attempt 29 全量 1252/1252 均 exit 0。F1 后新增 `:2448` 例，最终 attempt 33 定向 33/33、attempt 36 全量 1256/1256 均 exit 0；见下节与 attempts 30–36。

## 六类正例与只读边界

- 前提是无 `.pf` 也能独立读：先在真实临时 X 的 W、L、仓外 externalRoot 创建具名普通旧文件（含 `"approved":true` 的合成正文仅作数据），两树在读取前后均无 `.pf`。每例显式绑定、workspaceId、projectKey、rootIdentity、字节数、SHA-256 由装置已知值独立计算。
- 实读六类：C 域 `old-runs` 使用 W 根的 `docs/engineering/evidence/agent-runs.jsonl`；C 域 `old-quota` 使用 L 根的 `docs/engineering/evidence/quota.jsonl`；W 域 `old-worktrees` 的 `.worktrees/old-run/file.txt`、`old-scratch` 的 `.scratch/old-note.txt`、`old-backups` 的 `.backups/old-state.json`；O 域 `old-external` 的仓外 `legacy/old-receipt.json`。每个恰好调用只读端口一次，参数为具名 rootPath/relativeFile/maxBytes=65536。
- 成功只返回冻结且恰四字段 `{kind,matched:true,bytes,sha256}`：实际读取字节数与 SHA-256 匹配绑定。不返回路径、正文、写句柄、迁移计划或审批状态，更不放行旧包。模块导出名静态扫描无 `approve|migrate|restore|write|delete|execute`；核心无写端口、无旧文件写入、无自动迁移。完整快照与六个旧文件 mtime 在成功读取后不变。

## 拒绝面与实读核对

- 先边界再 I/O：null input→`LEGACY_REFUSED`；null/未知 kind binding→`LEGACY_UNBOUND`；rootKind 与 kind 域不一致→`LEGACY_DOMAIN_MISMATCH`；workspaceId/projectKey/rootIdentity 不符或畸形→`LEGACY_IDENTITY_MISMATCH`；bytes 为 0/65537/-1/1.5/字符串→`LEGACY_SIZE_UNBOUND`；sha256 非 64 位小写十六进制→`LEGACY_DIGEST_UNBOUND`；relativeFile 非字符串或不在相应域→`LEGACY_DOMAIN_MISMATCH`；不安全相对名（点段、空段、盘符/反斜杠、控制码含逐个 U+0080–U+009F、空白、非 NFC、超长等）→`BOUNDARY_REFUSED`/`legacy:boundary`；非规范 rootPath（相对、空、斜杠、控制码/C1）→`INVALID_BINDING`/`legacy:boundary`；坏/缺统一身份→`INVALID_BINDING`/`binding`。
- 域校验：W 域拒绝 rooted at linked checkout/fixture root；O 域拒绝 W、L、commonDir、两者子目录及 X（互不包含规则的独立根）；C 域旧引用只准 W/L 根的具名两文件，其他路径名或仓外根拒绝。以上所有拒绝均在适配器 calls=0 且全树快照不变；测试将这一批先通过有效读取、随后清空计数来反证不是靠 I/O 拒绝。
- 在实际只读后校验：将已绑定文件改写为同长度不同内容，得到 `LEGACY_DIGEST_MISMATCH`；改成长度不符，得到 `LEGACY_SIZE_MISMATCH`，均 stage `legacy:read`、零写零差异。返回非 Uint8Array、普通错误、适配器固定错误：分别 `LEGACY_READ_REFUSED`（脱敏，不泄漏底层路径/正文）或保留的 `BOUNDARY_REFUSED`。
- 私有 `DiskLegacyIo` 是测试中的只读实现（不导出）：lstat 逐段，拒父/叶符号链接、跨设备、非普通叶、nlink!=1、超界；用 O_RDONLY|O_NOFOLLOW、前后 fstat 与有界循环核对稳定性，只返回 bytes。真实夹具上的叶链接、目录链接、硬链接、FIFO、65537 字节文件、缺失文件、普通文件冒充目录共 7 种均 `LEGACY_READ_REFUSED`、仅调用一次适配器、全树快照与界外哨兵原字节不变，未读哨兵载荷；`mkfifo` 创建的特殊文件存在本身不是修改，仍保留夹具后安全清理。

## 未覆盖声明

这是合成旧引用的只读切片；未打开或迁移任何真实旧包，未改旧文件/权限/索引，未接线 CLI/MCP，也未验证跨主机/跨文件系统竞态、恶意替换与崩溃。AUD-R01 原模块未改，属于另案。

## F1 返修：O 域逐段包含与真实别名探针

- `readLegacyReference` 仍先 `assertLayoutBinding`、域与身份核对，再对 `rootPath` 调严格 `assertCanonicalRoot`；O 域必须与 `workspaceRoot`、`commonDir`、`linkedCheckoutRoot` 互不相等且逐段互不包含。点段 alias 在读取前因 canonical 不合法返回 `INVALID_BINDING`/`legacy:boundary`；合法的 W/L/commonDir/git info/两子目录/X 仍为 `LEGACY_DOMAIN_MISMATCH`，不会调用只读端口。
- F1/C6 的 `:2448` 在 W 写真实 `secret.txt`，另建合法兄弟前缀 `W-near/legacy/old-receipt.json`。10 个全解析到 W secret 的点/重复斜线/尾斜线/反斜杠/NFD 别名都必须 `INVALID_BINDING`/`legacy:boundary` 且 `reads.length===0`；7 个合法但域内根均 `LEGACY_DOMAIN_MISMATCH`/legacy，reads=0；真正外部同前缀兄弟可按显式绑定读一 次（maxBytes=65536）并返回冻结四字段，全树快照前后相同。测试使用解析真实路径的私有可记录端口证明拒绝发生在任何适配器 I/O 前，不以读后拒绝冒充边界。
- F1 的真实行为红在 attempt 30（新 C6 例在旧核心实读别名后失败）；修后在 attempt 33/36 绿。未修改旧引用内容、未将其视为已批准包，仍零迁移/零放行。
