# 启动包只读快照

> 本目录是启动包的**逐字节快照**，不是规则源。
> 规则改在源仓库，改完整体重同步；**不要在此目录编辑任何文件**。

| | |
|---|---|
| 源 | `/Applications/My_everything/dsh/多Agent动态并行工程启动包` |
| 版本 | v4.5（内容含**度量基准 v1.1**；见 `版本说明.md`、`07-基准/修订记录-v1.1-2026-10-24.md`） |
| git | `9c7d0d5`（`git describe`：`v4.4-2026-10-24-6-g9c7d0d5`），复制时工作区干净 |
| 复制时间 | 2026-10-25 07:33 CST |
| 文件数 | 82 |
| 体积 | 508 KB |
| 未复制 | `.git/`、`.DS_Store`、`__pycache__/`、`*.pyc`、`node_modules/`、`.codegraph/` |
| 校验 | 在本目录执行 `shasum -a 256 -c SNAPSHOT.sha256` |

## 怎么用

- **读规则**：`00-核心规范/`（六条红线 R1—R6、协作铁律、风险分级）
- **取模板**：`01-模板/`、`02-工程模板/`
- **查尺子**：`07-基准/`（审计清单、质量标准、权重与锚点）
- **查经验**：`06-通用经验/`
- **跑包自检**：`03-脚本/check-package.py`
  ⚠️ `03-脚本/check-all.sh` 是启动包的**参考**闸门，不是本项目的闸门；本项目自己的闸门以后另建。
- `04-示例/`、`05-知识库示例/` 只是格式样例（**EXAMPLE_ONLY**），不得当项目事实引用。
- `08-角色卡/`：审计员、施工员、复核员、运维员四张（`brief` 按 `role` 读取）。

## 与 `.flow.json` 的关系

`.flow.json` 的 `kit.path` 指向**源仓库**，不指向本目录——权威只有一份。
本目录用于：离线阅读、子 agent 不越过仓库取规则、文档讨论时贴路径。

## 更新快照

1. 在源仓库确认版本与 commit（`git log -1`、`git status` 必须干净）；
2. 用同样的排除项整体覆盖本目录：
   ```bash
   rsync -a --exclude='.git' --exclude='.DS_Store' --exclude='__pycache__' \
     --exclude='*.pyc' --exclude='node_modules' --exclude='.codegraph' \
     <源目录>/ docs/kit/
   ```
3. 重新生成校验清单：
   ```bash
   cd docs/kit
   find . -type f ! -name 'SNAPSHOT.sha256' ! -name 'SNAPSHOT.md' -print0 \
     | LC_ALL=C sort -z | xargs -0 shasum -a 256 > SNAPSHOT.sha256
   ```
4. 更新本文件的版本 / commit / 复制时间 / 文件数；
5. 在 `docs/DESIGN.md` 的变更记录里记一笔。
