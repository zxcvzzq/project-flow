# project-flow

把**启动包**的规则落到**具体项目**里的命令行工具。

- **启动包**（`../多Agent动态并行工程启动包`）：政策与基准——红线、模板、审计清单、质量标准。
- **本工具**：执行层——铺骨架、生成索引、校验回执、算分、编排门禁。
- **未来插件**：交付形态——把同一批命令暴露成 DSH 工具/卡片。

一句话：**政策在启动包，执法在这里，交付在插件。**

> 规则源：启动包仓库（`.flow.json` 记路径与版本）；仓库内 [`docs/kit/`](docs/kit/SNAPSHOT.md) 是**只读快照**，改规则去源仓库。
> 本项目自己的工程文档：`docs/engineering/`（任务单、证据、台账）。

> 当前设计与全部决议：[`docs/DESIGN.md`](docs/DESIGN.md)（唯一设计入口）。
> 旧草稿（MRD/PRD/CAPABILITIES/DECISIONS/SCHEMA/REUSE）已于 2026-10-24 合并进该文档。

## 现在能跑

```bash
# 铺项目骨架（记录启动包版本；不覆盖已有文件）
node src/cli.ts scaffold <目标目录> --name=<项目名> [--kit=<启动包路径>] [--force]

# 生成「文件 + 标题」索引
node src/cli.ts index <目录>                       # 打印
node src/cli.ts index <目录> --out=index.md --write  # 写回
node src/cli.ts index <目录> --out=index.md --check  # 不一致退出 1
```

技术栈：Node 24 直接跑 `.ts`，**零运行时依赖**，无构建；测试用 `node:test`。

## 状态

- ✅ `scaffold`、`index`（5 条测试）
- ⏳ 下一步（顺序待拍板）：补地基（类型检查、CLI 契约）→ `check-return` / `brief`
- 顺序与待拍板项见设计文档 §12

## 已知问题（待修）

- `index <目录> --check` 不带 `--out` 时**静默通过**（退出 0）；
- `--kit <路径>` 的空格写法会被忽略（目前只认 `--kit=<路径>`），工具会静默回落默认启动包；
- 没有类型检查、没有 Git 仓库。

## 测试

```bash
node --test tests/*.test.ts
```
