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
node src/cli.ts scaffold <目标目录> --name=<项目名> [--kit <启动包路径>] [--force]

# 生成「文件 + 标题」索引
node src/cli.ts index <目录>                       # 打印
node src/cli.ts index <目录> --out=index.md --write  # 写回
node src/cli.ts index <目录> --out=index.md --check  # 不一致退出 1

# 校验交付记录（只查形式；--json 给机器读）
node src/cli.ts check-return --task=<任务包.json> --receipt=<交付.md> [--repo=<目录>] [--json]
```

技术栈：Node **≥24** 直接跑 `.ts`，**零运行时依赖**，无构建；测试用 `node:test`。
开发依赖只有 `typescript` 与 `@types/node`。`npm run check` = 类型检查 + 全部测试。

## 状态

- ✅ `scaffold`、`index`、`check-return` v0.1（52 条测试）
- ✅ P0-a 地基（2026-10-24）：类型检查（`tsc --noEmit`）、CLI 参数解析、两个静默 bug、CLI 命令级测试
- ✅ P0-b `check-return` v0.1（2026-10-24）：8 条形式检查；CR-03/CR-10 留人抽样
- ⏳ 下一步：`brief`（前置启动包 V4.5 角色卡）/ `doctor` / `score`

## 已修复（2026-10-24）

- `index <目录> --check` 不带 `--out` 不再静默通过——退出 2 并指出缺什么；
- `--kit <路径>` 的空格写法生效；非法路径不再静默回落默认启动包；
- 已接入 `tsc --noEmit`，CLI 非法参数统一退出 2 且不打印堆栈。

## 测试

```bash
npm run check                    # 类型检查 + 全部测试
node --test tests/*.test.ts      # 只跑测试
```
