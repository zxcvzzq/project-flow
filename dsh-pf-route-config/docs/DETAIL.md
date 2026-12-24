# PF 任务面板（@local/dsh-pf-route-config）

本插件为仅在隔离环境使用的独立 DSH Web 插件包（要求 Node 24+ 与 DSH `0.3.0-rc.3`），用于在 Web 会话输入框上方（`conversation.input.dock`）的「PF 任务面板」中查看 `project-flow` 当前阶段进度，并查看、预览差异、明确确认保存与安全撤回模型路由配置。插件 ID `pf-route-config`、包名 `@local/dsh-pf-route-config`、槽位 `conversation.input.dock` 与 HTTP 前缀 `/pf-route-config` 保持不变；英文标题为 `PF Task Panel`。

## 1. 安装（Installation）

仅在全新私有 `HOME`、`DSH_HOME` 与独立 Web profile 中本地安装，禁止装入真实或 Desktop profile：

```bash
dsh plugin --profile <isolated-profile> add -w /abs/path/to/dsh-pf-route-config
```

安装包通过 `cordis.patch.yml` 插入独立 Host 插件 `pf-route-config`，并通过 `dsh.client`（`platform: web`）注册浏览器端 `conversation.input.dock` React 面板。

## 2. 配置与禁写边界（Configuration）

- **显式路径**：Host 仅从环境变量 `PF_ROUTE_MODELS_PATH` 解析目标 `models.json` 路径，绝不回退到 `~/.dsh`、仓库根目录或当前工作目录。
- **安全检查**：当 `PF_ROUTE_MODELS_PATH` 缺失、非绝对路径、不存在、为符号链接（symlink）、非常规文件、属主非当前 Host 用户、权限包含组/全局可写位（`mode & 0o022 !== 0`）、父目录含组/全局可写位/非同属主/符号链接（含非系统级祖先符号链接，不含 macOS `/tmp`、`/var` 系统根链接）、包含非法 UTF-8 字节序列（`MODELS_INVALID_UTF8`），或原文不满足 PF 严格校验与无损 JSON 约束时，系统进入**禁写**状态，拒绝预览令牌签发与任何写操作。（POSIX 权限检查不涵盖 OS ACL 或特权 root 写者。）

- **进度 Tab 显式环境变量**：进度 Tab 仅由 `PF_PROGRESS_PROJECT_DIR` 与 `PF_PROGRESS_CLI_ENTRY` 显式配置，绝不回退到 `cwd`、`~/.dsh` 或 `PF_ROUTE_MODELS_PATH` 所在目录。目录缺失返回 `PROGRESS_DIR_MISSING`，CLI 入口缺失返回 `PROGRESS_CLI_MISSING`；非绝对路径、符号链接（仅容忍 macOS root 属主的 `/tmp`、`/var` 系统链接）、非目录/非常规文件、属主非当前 Host 用户、目标或进度 CLI 的当前用户祖先目录含组/全局可写位、CLI basename 不匹配 `^cli\.(js|mjs|ts)$` 均返回 `PROGRESS_DIR_UNSAFE` / `PROGRESS_CLI_UNSAFE`（HTTP 503）。
- **只读进度调用边界**：Host 只通过异步 `execFile`（显式 `shell: false`、默认 timeout 10s、maxBuffer 2MB、封闭 7 键最小显式环境，含 `ELECTRON_RUN_AS_NODE=1` 与 `GIT_OPTIONAL_LOCKS=0`）调用公开命令 `node <PF_PROGRESS_CLI_ENTRY> progress --dir=<PF_PROGRESS_PROJECT_DIR> --review-scope=<plan|all> --review-limit=<n> --now=<ISO-8601> [--sched-state-dir=<dir>] --json`；不动态导入 project-flow 内部模块、不写盘、不注册任何工具。缺省 `reviewScope` 为 `plan`；可选 `PF_PROGRESS_SCHED_STATE_DIR` 须为当前 Host 用户属主、非符号链接、非组/全局可写的绝对目录，否则返回 503 `PROGRESS_SCHED_DIR_UNSAFE`。`GET /pf-route-config/progress` 沿用同源 owner + cookie + `x-pf-route-ui` 鉴权与 `reviewScope`/`reviewLimit`（1..20）校验，非 GET 返回 405 + `Allow: GET`；错误脱敏为 503/504/502 且不含绝对路径。`redactAbsolutePaths` 仅匹配绝对路径起点，`/Users/...` 与盘符路径脱敏为 `[path]`，而相对路径 `src/core/scheduler.ts` 不再被破坏为 `src[path]`。

## 3. 入口与作用范围（Entry & Scope）

- **界面入口**：位于 Web 会话页输入框上方的 `conversation.input.dock` 折叠条，标题「PF 任务面板」（en: PF Task Panel），展开后为 WAI-ARIA 双 Tab（`role=tablist/tab/tabpanel`）：**「进度」Tab 在前且默认选中**，只读展示 `flow progress --json` 的当前阶段脱敏投影（等高双列 KPI：阶段完成度与审核通过率；紧凑语义状态药丸条；当前/并行下一项/后续任务（含 `agent_runs`/手工开工/调度租约运行来源标签与开始时间）；最近 5 条未采纳审计回执与最近 5 条审核单，含角色、语义状态药丸、可证明日期或「时间未知」、总计提示与去除源码路径括号的 `displayTitle`），对 `unknown`/`partial` 如实显示「未知」而非 `0/0` 或 `0%`；第二 Tab「路由配置」可选择目标 profile/role、切换模式（`fixed` / `adaptive` / `weighted`）与调整候选模型顺序，在不可写或加载失败时可点击刷新重试。面板**默认且唯一**使用当前阶段 `reviewScope=plan`，已彻底删除审核范围下拉及任何历史范围切换入口，永远只请求 `/progress?reviewScope=plan&reviewLimit=5`；`plan.state === 'unknown'` 时显示未知、原因与候选计划，绝不回退历史。挂载时并行、非阻塞触发路由状态加载与进度加载，进度失败不阻塞路由 Tab、不覆盖路由摘要；折叠头在进度成功且 `plan.state === 'known'` 时优先显示 `X/Y` 与「运行中 N」药丸，其后显示路由摘要。零轮询、零浏览器存储；切换 Tab 不触发预览/保存/撤回，也不泄露内存令牌；`Escape` 在进度 Tab 仅收起面板。全部样式集中于 `.pf-rc-root` 上的 `--pf-*` Design Tokens（4 级字号 + tabular-nums、4px 间距网格、5 语义色系、DSH 深浅色 `--dsw-*` 回退、焦点/悬停/禁用态）。
- **修改范围与无损保留**：采用 CST 最小原文区间编辑，仅修改目标 profile 的 `prefer`、`adaptive`、`strategy` 三个字段及其必要分隔；目标 profile 之外的所有字节，以及目标 profile 内所有非目标字段及其周围缩进、空行、行尾空白、逗号间距、逐行 EOL、`roles`/`retry`、字符串转义、键序（含整数样式键）与无损数值均逐字节原样保留；对不可保真的格式化、重复键、危险键或未配对代理项在签发预览令牌前 fail-closed 拒绝。

- **可信运行中信号与显式开工登记**：`flow progress` 严格只读地合并仓内与 PF-EFF-04 外部 `agent-runs.jsonl`、`$FLOW_HOME/active-runs/<projectKey>.jsonl` 显式标记与可选 `--sched-state-dir` 下的 `claims/*.claim.json`；任务投影增补 `activeRunSource`（`agent_runs` / `active_marker` / `sched_claim`）、`activeRunStartedAt`、`activeRunSessionRef`；收到回执或审查单自动退出 `in_progress`，显式 `--now` 过期时降级并输出诊断 `active_run_expired` / `sched_claim_expired`。显式登记由 `flow task active start --task=<ID> --role=<builder|auditor|reviewer|ops> --runner=<dsh-subagent|manual|external> --session=<ref> [--ttl-minutes=<1..480>] [--force]`、`flow task active stop --task=<ID> [--reason=<delivered|aborted|superseded|failed>]` 与只读 `flow task active list` 完成；`start` 强制校验 `<ID>.task.json` 存在、非空 `--session`、TTL 默认 120 上限 480 分钟，使用 `withLock` + 原子写盘写入 `$FLOW_HOME/active-runs/`，绝不写 `agent-runs.jsonl`、绝不污染 git 工作树。未采纳审计回执按规则 A（直接已裁决 `审查-*.md`）、B（已裁决 review 目录文档正文显式引用审计回执/任务 ID）、C（审计任务全部被审目标均已有 lead 接受裁决）严格核实，单方审计 `ACCEPTED` 不视为已采纳。

### 3.1 数值无损接受域（JSON Number Acceptance）

- **并集判定**：有限非零 JSON 数原文经“不做浮点舍入”的十进制规范化后，满足下列任一分支即接受并原样保留：
  - **分支 A（规范最短往返）**：规范化原文与 `String(Number(原文))` 的规范化十进制表示（有效数字串与十进制阶）相同，例如 `1.0`、`1e2`、`1.5`、`0.3`、`1e300`、`5e-324`、`9007199254740992.0`、`9007199254740993000000000000000000000000.0`。分支 A 只是最短往返判定，**不保证十进制实值精确**：`0.3` 按 A 接受，但其 binary64 实值是 `0.299999999999999988897769753748434595763683319091796875`（后者按 B 接受）。
  - **分支 B（binary64 精确实值）**：原文十进制数学值与实际 binary64 实值精确相等，例如 `1152921504606846976`（`String(2^60)` 为 `1152921504606847000`，故仅 B 成立）、`0.299999999999999988897769753748434595763683319091796875`、`1.0000000000000002220446049250313080847263336181640625`、`9007199254740993057810092162800527867904` 以及正规/次正规边界与最大有限值的长精确十进制展开。
- **零与符号**：零接受且保留符号，`-0`、`-0e5`、`0e5`、`0.0e10` 均视为无损；非零原文下溢到零（如 `1e-400`）仍拒绝。
- **拒绝域**：非有限数（如 `1e400`）、非零下溢到零、以及 A/B 双否的原文（如 `1.0000000000000001`、`9007199254740993`、`9007199254740993000000000000000000000001.0`）一律 `LOSSY_INPUT`；非法语法仍为 `INVALID_JSON`。
- **旧反例的变化**：旧版从严拒绝的 `9007199254740993000000000000000000000000.0` 修复后按分支 A（最短往返）接受；其数学实值与该 binary64 的精确实值不同，故不能笼统称其“必然丢精度”，只能说两分支判定不同。仅个位改为 `…0001.0` 后 A/B 双否，仍为 `LOSSY_INPUT`。
- **原文与剩余限制**：接受只做判定，从不重写原文；精确分支使用 BigInt 有理数精确比较，无容差、无按值/键/写法特判。上界由 binary64 格式推出（十进制阶 `-1074 <= dExp <= 308`、有效数字不超过 1383 位），在 `BigInt()` 与幂运算之前拦截，不漏合法 A/B 分支。原文规范化（首尾零处理）对词元长度呈 **O(n)**——去尾零采用单次反向索引扫描，不再使用会二次回溯的 `/0+$/`；因此“长零后接非零”等最坏形状不会触发灾难性回溯。此处只声明线性复杂度与算术上界，**不对任意大输入作无条件墙钟时间保证**；实测多规模数据见本任务 `checks.txt`。
- **只读约束**：所有以 `auditor` / `reviewer` 开头的 profile 或 role 名称（不区分大小写，即 `auditor*` / `reviewer*`）及其映射目标的全链候选模型必须全部使用 `readOnly === true` 的 executor。
- **生效边界**：路由写入仅影响后续新建派单，不干扰运行中任务；进度 Tab 为严格只读，只调用公开 `flow progress --json` 且无任何写操作；不修改 PF CLI、MCP、路由算法或 Desktop 客户端；不注册模型/代理工具或 MCP 端点，无任何写入口、工具或确认令牌。

## 4. 安全保存、并发边界与撤回（Preview / Confirm / Rollback）

1. **只读预览与严格取消**：点击预览仅在内存计算差异并签发绑定当前已鉴权活跃同源浏览器调用者、严格 `[0, 120000)` ms 有效期（恰 `120000` ms 即过期）的一次性随机令牌（Host 仅存 SHA-256 摘要，过期已消费摘要定期清理有界，UI 仅暂存于瞬时 JS 内存）。点击取消（含预览取消 `/cancel` 与回滚取消 `/rollback-cancel`）需由 Host 确认作废后才显示已取消；若 Host 返回 `404`/`410`（令牌已不存在或到期）则清框清内存引用，若发生 5xx/网络等瞬态失败则隐藏确认保存/撤回按钮并将令牌仅保留在 JS 内存（不落 DOM/storage/日志）以支持直接点击**重试取消**（或选择关闭提示等待 120s TTL 到期）。
2. **互斥锁、陈旧锁界定与残余窗口说明**：确认保存与撤回均获取同目录独占协作锁文件（`.models.json.pf-route-lock`，`O_EXCL` `0o600`），在锁内与 `rename(2)` 前再次校验目标文件 SHA-256，生成 `0o600` 原字节备份后写同目录临时文件并 `fsync`、`rename`、回读校验。仅当锁文件同属主、格式合法、存在 `acquiredAt` 且已超过 `300,000` ms 且操作系统 `kill(pid, 0)` 返回 `ESRCH`（进程已不存在）时允许单次有界接管并记入 `STALE_LOCK_RECLAIMED` 审计；存活 PID、异主、未满 300s 或损坏锁绝不自动删除，且释放失败会记录 `LOCK_RELEASE_FAILED` 与 `lockWarning`/`lockStatus` 供人工核查并手动清理遗留 `.models.json.pf-route-lock`。**残余 OS 边界说明**：在 POSIX/macOS 上，陈旧锁检测与 `unlink` 之间及对不遵守协作锁的外部进程在 `rename(2)` 前最终 SHA-256 复核与 `rename(2)` 系统调用之间的极短内核窗口内，平台无法提供无条件 CAS 原子拒绝；若替换后回读发现外部合法写入，插件会保留外部字节与备份并返回 `POST_WRITE_EXTERNAL_CONFLICT`（不盲覆盖）；若发现目标损坏且仅在核验恢复写回后 SHA-256 与 `baseSha256` 一致时才报 `POST_WRITE_RESTORED`，否则报 `POST_WRITE_RECOVERY_FAILED`；若 `rename` 已落盘后发生异常则保留备份并登记 `lastWrite` 返回 `WRITE_COMMITTED_UNVERIFIED`。
3. **单步显式撤回与备份保留策略**：仅支持撤回当前进程最近一次写入（`lastWrite`），撤回需再次预览并确认，核对当前文件与备份摘要一致后原子恢复并清理本次备份；同一进程随后再次成功保存时，将核验摘要后清理已被覆盖的旧一次写入备份及此前冲突失败（`POST_WRITE_EXTERNAL_CONFLICT` / `POST_WRITE_RECOVERY_FAILED`）在本进程登记的遗留备份（若清理失败会记入 `BACKUP_CLEANUP_FAILED` 审计）。处于冲突未决状态或 Host 重启后，磁盘上可能仍保留 `0600` `.pf-route-backup-*` 供人工恢复或核对哈希后手动清理。

## 5. 停用与恢复（Disable & Restore）

- **停用**：在隔离 profile 中禁用 `pf-route-config`（`dsh plugin --profile <isolated-profile> disable pf-route-config` 或在 profile patch 中设 `disabled: true`）并重启隔离 Host。停用后进度与路由配置两个 Tab 一并移除；进度 Tab 无任何持久状态或写盘产物，无需清理。重新启用即恢复双 Tab，进度 Tab 在前且默认选中，并在挂载时并行加载。
- **卸载清场**：运行 `dsh plugin --profile <isolated-profile> remove -w @local/dsh-pf-route-config` 移除依赖与 bundle 声明；如需清理重启后遗留的备份，可核对哈希后删除同目录 `.pf-route-backup-*` 文件。
- **文件恢复**：若进程已重启无法使用面板一键撤回，可将最近一次写入前生成的 `0o600` `.pf-route-backup-*` 原字节备份覆盖回目标 `models.json`。
