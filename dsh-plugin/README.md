# dsh-project-flow（本地 DSH 页面插件）

DSH Next 里的「Project Flow」页：版本、doctor 检查、gate 适用性、HEAD/工作区、交接 Markdown。

入口（当前 DSH 0.2.1 线真实槽位）：

- 插件详情页「说明」下方（`plugins.bundle.config`）
- 插件行「>」子页（`plugins.row.config`）
- 设置 → 插件 → Project Flow（`settings.plugin.item`）
- 聊天输入框上方（`conversation.composer.dock/bar`）

## 组成

- `lib/index.js`（host）：注册 `/api/project-flow/status` 与 `/api/project-flow/handoff`，只读调用项目里的 `src/cli.ts`。
- `client.js`（web）：在 `settings.kit.item` / `settings.plugin.item` 槽位注册「Project Flow」页。
- `cordis.patch.yml`：空 patch；插件行由 profile 的 `cordis.patch.yml` 提供，避免重复 id。

## 安装（本地）

1. 把本目录复制到 `~/.dsh/profiles/desktop/node_modules/dsh-project-flow`。
2. 在 `~/.dsh/profiles/desktop/package.json` 的 `dsh.profile.bundles` 加入 `dsh-project-flow`（依赖可写 `file:/ABS/project-flow/dsh-plugin`）。
3. 在 `~/.dsh/profiles/desktop/cordis.patch.yml` 加：
   ```yaml
   - insert:
       - id: project-flow
         name: dsh-project-flow
         config:
           projectPath: /ABS/project-flow
   ```
4. 重启 DSH（bundle 列表在启动时读取）；打开设置 → 插件配置 → Project Flow。

## 验证

```bash
node --check dsh-plugin/lib/index.js
node --check dsh-plugin/client.js
```

Host 日志出现 `[dsh-project-flow] routes ready: <projectPath>` 表示 host 已挂。
页面只读：不跑 gate/evidence/lesson add，不写任何文件。
