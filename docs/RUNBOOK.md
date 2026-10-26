# RUNBOOK · project-flow

> 适用：本仓库的本地 CLI（Node ≥ 24）。不是生产服务，没有常驻进程、账号、数据库。
> 命令默认在仓库根执行；`flow` = `node src/cli.ts`。

## 0. 先看状态

```bash
node src/cli.ts doctor --json          # 配置/启动包/目录/gate 新鲜度（D7）
node src/cli.ts auto status --json     # 当前任务走到哪一步
node src/cli.ts log --limit=5          # 最近 5 次运行（gate 等）
node src/cli.ts gate --dry-run         # 只预览门禁步骤：不执行、不写报告/台账
```

- `doctor` 退出 0 = 无 fail；1 = 有 fail；2 = 用法/读取错误。
- `auto status` 的 `next` 是下一步；`gate` 需要人工确认。
- 有未验证项时报告标“暂定”，不要把暂定当结论。

## 1. 安装 / 构建 / 版本

```bash
npm ci                 # 按 lockfile 安装（CI 同款）
npm run build          # tsc → dist/，并写 dist/build-info.json
npm run check          # typecheck + 全部测试
node src/cli.ts version --json   # 版本 + build（commit/dirty/builtAt/node）
```

- 版本只有一个来源：`src/version.ts`；`package.json` 必须一致，`npm run docs:check` 会拦。
- `dist/` 不入库；发布/安装态靠 `prepack` 构建 + `build-info` 追溯。
- 升级：改版本 → `npm run check` → `npm run build` → 需要时打 tag；回滚：切回上一个 tag → `npm ci` → `npm run build`，用 `version --json` 的 `build.commit` 核对。

## 2. gate 失败 / 超时 / 过期

```bash
node src/cli.ts gate --dry-run          # 先预览将执行的步骤/命令/超时（只读，不执行）
node src/cli.ts gate --dry-run --json   # 机器读：dryRun=true + configPath/reportPath/steps
node src/cli.ts gate --json             # 人工确认后再执行（会写报告 + runs.jsonl）
node -e 'const r=require("./docs/engineering/evidence/gate-latest.json"); for (const s of r.steps) console.log(s.id, s.status, s.exitCode, s.stderrTail)'
```

- `--dry-run` 只预览：不执行命令、不写 `gate-latest.json`、不追加 `runs.jsonl`；非法配置同样退出 2，不因预览放宽。退出 0 只表示“预览成功”，不是门禁通过。
- 失败即停，后续步骤记 `skipped`；先看 `stderrTail` 的具体错误，不要先归因“偶发”。
- 单步超时由 `gate.json` 的 `timeoutMs` 控制（默认 120000ms）；超时会终止子进程并记 failed。
- 报告是“最新快照”，历史在 `runs.jsonl`；`doctor` D7 会在报告与当前 HEAD/工作区不一致时 warn。
- 报告过期：重跑 gate；不要手改 `gate-latest.json`。
- gate 命令来自 `gate.json`，视为受信配置；改配置要在评审里说明。

## 3. 锁卡住

锁文件：`<台账>.lock`、`docs/engineering/evidence/index.json.lock`、`runs.jsonl.lock`。

- 默认等待 2s；被活进程占用时 exit 2，提示里有锁路径。
- 先确认没有其他 `flow` 进程：`ps aux | grep 'src/cli.ts'`。
- 确认后可加 `--break-lock` 删除陈旧锁：

```bash
node src/cli.ts evidence add ... --break-lock
node src/cli.ts lesson add ... --break-lock
```

- 锁超过 10 分钟或被同机已退出进程持有，视为陈旧；不确认时不要手删活锁。
- 不想等待可加 `--no-wait`（立即失败）。

## 4. 证据索引损坏 / 不一致

```bash
node src/cli.ts evidence verify
node src/cli.ts evidence verify --fix
```

- `verify` 检查：索引条目 ↔ 文件存在、大小、sha256；孤儿文件；不删文件。
- `--fix` 只做两件事：丢弃“索引有、文件没了”的条目；把 `<topic>-<date>.<ext>` 的孤儿补登（source 记 `(recovered)`）。
- **哈希/大小不一致不会自动洗白**：保留条目并继续 exit 1，先查是文件被改还是索引被改；必要时从 `.backups/` 恢复。
- 索引写入是临时文件 + rename；`--force` 覆盖旧文件前先备份，索引失败会恢复旧文件。

## 5. 备份 / 恢复

```bash
npm run backup          # .backups/：git bundle + 工作区 tar + manifest
npm run restore:drill   # 临时目录恢复 + doctor + audit check
```

- 备份包含：所有 refs 的 bundle、已修改/未跟踪文件、`runs.jsonl`；不修改工作区。
- 恢复演练会验证 HEAD 与 manifest 一致，并跑 `doctor --fix`（补 git 不跟踪的空目录）、`doctor`、`audit check`。
- 演练日志在 `docs/engineering/evidence/restore-drill-*.log`。
- 口径：**备份恢复不回来 = 没有备份**；至少每月/每次发布前演练一次，记录耗时（RTO）。
- 失败时临时目录会保留，日志里有路径；不要直接覆盖当前工作区。

## 6. 运行台账

```bash
node src/cli.ts log --stats --json
node src/cli.ts log --since=2026-10-26 --actor=alice
node src/cli.ts log prune --keep=500
```

- `runs.jsonl` 是 append-only；默认保留最近 500 条（prune 手动）。
- 记录字段：runId、时间、命令、actor、CI、HEAD、工作区哈希、配置哈希、步骤/退出码/耗时。
- 本地单用户无法防篡改；靠 append-only 约定 + 文件在 git 历史里 + 只读查询。不要在台账里写密钥/客户数据。

## 7. 测试与覆盖率

```bash
npm run test:coverage   # Node 原生覆盖率；阈值 行 88 / 分支 68 / 函数 94（CI 跳过 macOS 用例，留余量）
npm run docs:check      # 启动包版本、package/version.ts 一致
npm run deps:check      # npm audit（high/critical 阻断）+ outdated 报告
```

- 覆盖率阈值当前略低于基线（89/71/95），用于防回退，不追求数字。
- 测试失败先读具体断言；不要用 `--test-name-pattern` 把红用例筛掉当绿。
- 新增“不存在/边界”用例时，先用确定存在的输入确认路径真的通到业务逻辑（防假绿）。

## 8. 审计重跑

```bash
node src/cli.ts audit check --strict
node src/cli.ts audit brief --missing      # 只列缺失/未验证，含清单原文
node src/cli.ts audit mark --id=G1 --na="无登录面" --review-by=2027-04-26
node src/cli.ts audit mark --id=I1 --score=3 --evidence="纯函数派生；tests/auto.test.ts"
node src/cli.ts audit score --json
node src/cli.ts audit status --json        # 报告 HEAD 是否漂移 + 建议复核日
```

- 审计判断仍由人/模型完成；工具只固定 187 分母、证据格式与评分。
- `audit mark` 只写单条证据：na / unverified / score 三选一；N/A 必须写理由与复核日，不能用来跳过没做的活。
- 重新评分前先更新 `docs/engineering/audit/evidence.json` 并跑 `--strict`；有缺失时报告保持暂定。
- 报告与当前代码不一致时，更新 `verified_against` 再重跑。

## 9. CI / 发布

```bash
npm ci && npm run typecheck && npm run test:coverage && npm run docs:check && npm run deps:check && npm run build
```

- CI：`.github/workflows/ci.yml`（push main + PR）；只读权限、不跑 gate、不注入密钥。
- 分支保护需要在 GitHub 设置里人工开启（代码里不做）。
- 不 push、不提交 `dist/`、不在 CI 里跑 `gate`（PR 可改 `gate.json`）。

## 10. 时间与路径

- `ranAt` / 台账 `ts`：ISO-8601 UTC；跨机器比较以它为准。
- `date`（证据文件名）：本机时区 `YYYY-MM-DD`，只用于命名，不用于跨节点排序。
- 所有相对路径以 `--dir` 或 `--cwd` 解析；索引/报告/台账都在 `docs/engineering/` 下。
- 从 worktree 并行开发时不要用 `git stash`（仓库级共享 refs）；用独立 worktree 或临时目录。

## 11. 升级 / 回滚检查表

- [ ] `npm run check` 绿，`npm run test:coverage` 过阈值
- [ ] `npm run docs:check` 绿（版本三处一致）
- [ ] `npm run deps:check` 无 high/critical
- [ ] `npm run build` 且 `version --json` 有 commit
- [ ] `npm run backup` + `npm run restore:drill` PASS
- [ ] `doctor --json` D7 为 ok 或无过期警告
- [ ] 失败时保留日志与临时目录路径，写进任务回执“未验证/本次发现”
