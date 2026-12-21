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
- **安全检查**：当 `PF_ROUTE_MODELS_PATH` 缺失、非绝对路径、不存在、为符号链接（symlink）、非常规文件、权限包含组/全局可写位（`mode & 0o022 !== 0`）或原文不满足 PF 严格校验时，系统进入**禁写**状态，拒绝预览令牌签发与任何写操作。

## 3. 入口与作用范围（Entry & Scope）

- **界面入口**：位于 Web 会话页输入框上方的 `conversation.input.dock` 折叠条；展开后可选择目标 profile/role、切换模式（`fixed` / `adaptive` / `weighted`）与调整候选模型顺序。
- **修改范围**：仅修改目标 profile 的 `prefer`、`adaptive`、`strategy` 三个字段；其余 profile、模型、执行器、`retry`、`roles`、扩展字段与键序语义完整保留。
- **只读约束**：`auditor*`、`reviewer*` 及 `roles` 中所有 `auditor*`/`reviewer*` 映射目标的全链候选模型必须全部使用 `readOnly === true` 的 executor。
- **生效边界**：仅影响后续新建派单，不干扰运行中任务；不修改 PF CLI、MCP、路由算法或 Desktop 客户端；模型与代理无任何写入口、工具或确认令牌。

## 4. 安全保存与撤回（Preview / Confirm / Rollback）

1. **只读预览与取消**：点击预览仅在内存计算差异并签发绑定当前已鉴权活跃同源浏览器调用者的 120 秒一次性随机令牌（Host 仅存 SHA-256 摘要，UI 仅暂存于瞬时 JS 内存）。点击取消即作废令牌，零磁盘写入。
2. **明确确认与原子替换**：确认保存时在互斥锁内复核原文件 SHA-256，生成 `0o600` 原字节备份文件，写入同目录临时文件并 `fsync`、`rename`、回读校验；若校验失败且检测到损坏则自动恢复原字节，若检测到外部冲突则立即停写。
3. **显式撤回**：撤回需再次预览并确认，核对当前文件与最近一次写入及备份摘要一致后原子恢复，双向防重放并防覆盖后来外部写入；不支持跨进程重启后一键撤回。

## 5. 停用与恢复（Disable & Restore）

- **停用**：在隔离 profile 中禁用 `pf-route-config`（`dsh plugin --profile <isolated-profile> disable pf-route-config` 或在 profile patch 中设 `disabled: true`）并重启隔离 Host。
- **卸载清场**：运行 `dsh plugin --profile <isolated-profile> remove -w @local/dsh-pf-route-config` 移除依赖与 bundle 声明；如需清理孤立备份，可核对哈希后删除同目录 `.pf-route-backup-*` 文件。
- **文件恢复**：若进程已重启无法使用面板一键撤回，可将最近一次写入前生成的 `0o600` `.pf-route-backup-*` 原字节备份覆盖回目标 `models.json`。
