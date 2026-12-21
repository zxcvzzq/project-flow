# PF 模型路由配置（@local/dsh-pf-route-config）

本插件为仅在隔离环境使用的独立 DSH Web 插件包（要求 Node 24+ 与 DSH `0.3.0-rc.3`），用于在 Web 会话输入框上方（`conversation.input.dock`）查看 `project-flow` 模型路由、预览变更差异、明确确认保存并安全撤回最近一次写入。

## 1. 安装（Installation）

仅在全新私有 `HOME`、`DSH_HOME` 与独立 Web profile 中本地安装，禁止装入真实或 Desktop profile：

```bash
dsh plugin --profile <isolated-profile> add -w /abs/path/to/dsh-pf-route-config
```

安装包通过 `cordis.patch.yml` 插入独立 Host 插件 `pf-route-config`，并通过 `dsh.client`（`platform: web`）注册浏览器端 `conversation.input.dock` React 面板。

## 2. 配置与禁写边界（Configuration）

- **显式路径**：Host 仅从环境变量 `PF_ROUTE_MODELS_PATH` 解析目标 `models.json` 路径，绝不回退到 `~/.dsh`、仓库根目录或当前工作目录。
- **安全检查**：当 `PF_ROUTE_MODELS_PATH` 缺失、非绝对路径、不存在、为符号链接（symlink）、非常规文件、属主非当前 Host 用户、权限包含组/全局可写位（`mode & 0o022 !== 0`）、父目录含组/全局可写位/非同属主/符号链接（含非系统级祖先符号链接，不含 macOS `/tmp`、`/var` 系统根链接），或原文不满足 PF 严格校验与无损 JSON 约束时，系统进入**禁写**状态，拒绝预览令牌签发与任何写操作。（POSIX 权限检查不涵盖 OS ACL 或特权 root 写者。）

## 3. 入口与作用范围（Entry & Scope）

- **界面入口**：位于 Web 会话页输入框上方的 `conversation.input.dock` 折叠条；展开后可选择目标 profile/role、切换模式（`fixed` / `adaptive` / `weighted`）与调整候选模型顺序；在不可写或加载失败时可直接点击刷新重试。
- **修改范围与无损保留**：采用文本区间精确替换，仅修改目标 profile 的 `prefer`、`adaptive`、`strategy` 三个字段；其余字节、单行/缩进格式、字符串转义、扩展字段、`roles`/`retry` 及键序（含整数样式键）均原样保留；对 IEEE-754 会丢精度的数值、重复键或未配对代理项直接以 `LOSSY_INPUT` 拒绝。
- **只读约束**：所有以 `auditor` / `reviewer` 开头的 profile 或 role 名称（不区分大小写，即 `auditor*` / `reviewer*`）及其映射目标的全链候选模型必须全部使用 `readOnly === true` 的 executor。
- **生效边界**：仅影响后续新建派单，不干扰运行中任务；不修改 PF CLI、MCP、路由算法或 Desktop 客户端；模型与代理无任何写入口、工具或确认令牌。

## 4. 安全保存、并发边界与撤回（Preview / Confirm / Rollback）

1. **只读预览与严格取消**：点击预览仅在内存计算差异并签发绑定当前已鉴权活跃同源浏览器调用者、严格 `[0, 120000)` ms 有效期（恰 `120000` ms 即过期）的一次性随机令牌（Host 仅存 SHA-256 摘要，过期已消费摘要定期清理有界，UI 仅暂存于瞬时 JS 内存）。点击取消（含预览取消 `/cancel` 与回滚取消 `/rollback-cancel`）需由 Host 确认作废后才显示已取消；发生网络或服务端失败时立即清除过期确认框并提示刷新重试。
2. **互斥锁、冲突检查与残余窗口说明**：确认保存与撤回均获取同目录独占协作锁文件（`.models.json.pf-route-lock`，`O_EXCL` `0o600`），在锁内与 `rename(2)` 前再次校验目标文件 SHA-256，生成 `0o600` 原字节备份后写同目录临时文件并 `fsync`、`rename`、回读校验。**残余 OS 边界说明**：在 POSIX/macOS 上，对于不遵守协作锁的外部进程，在 `rename(2)` 前最终 SHA-256 复核与 `rename(2)` 系统调用之间的极短内核窗口内，平台无法提供无条件 CAS 原子拒绝；若替换后回读发现外部合法写入，插件会保留外部字节与备份并返回 `POST_WRITE_EXTERNAL_CONFLICT`（不盲覆盖）；若发现目标损坏且仅在核验恢复写回后 SHA-256 与 `baseSha256` 一致时才报 `POST_WRITE_RESTORED`，否则报 `POST_WRITE_RECOVERY_FAILED`；若 `rename` 已落盘后发生异常则保留备份并登记 `lastWrite` 返回 `WRITE_COMMITTED_UNVERIFIED`。
3. **单步显式撤回与备份保留策略**：仅支持撤回当前进程最近一次写入（`lastWrite`），撤回需再次预览并确认，核对当前文件与备份摘要一致后原子恢复并清理本次备份；同一进程随后再次成功保存时，将自动清理已被覆盖的旧一次写入备份，仅保留当前最新写入对应的单一 `0o600` 备份。不支持跨进程重启后一键撤回；重启后旧备份保留在磁盘供人工恢复。

## 5. 停用与恢复（Disable & Restore）

- **停用**：在隔离 profile 中禁用 `pf-route-config`（`dsh plugin --profile <isolated-profile> disable pf-route-config` 或在 profile patch 中设 `disabled: true`）并重启隔离 Host。
- **卸载清场**：运行 `dsh plugin --profile <isolated-profile> remove -w @local/dsh-pf-route-config` 移除依赖与 bundle 声明；如需清理重启后遗留的备份，可核对哈希后删除同目录 `.pf-route-backup-*` 文件。
- **文件恢复**：若进程已重启无法使用面板一键撤回，可将最近一次写入前生成的 `0o600` `.pf-route-backup-*` 原字节备份覆盖回目标 `models.json`。
