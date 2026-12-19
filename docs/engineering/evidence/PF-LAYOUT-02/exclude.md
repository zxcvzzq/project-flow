# C4 — 真实 Git info/exclude、双树验证与冲突拒绝

本文件是 builder 自检证据。实现位于 `src/core/fixed-layout-init.ts` 的 `planExcludeEdit`、`parseCheckIgnoreVerbose` 与 `initializeFixedLayout` 的排除预检/阶段；测试为 `tests/fixed-layout-init.test.ts` 的八个 C4 例。初版 F 的 attempt 25（29/29）和 attempt 29（1252/1252）exit 0（历史）；F1 未改排除逻辑或既有 C4 断言，最终 attempt 33 定向 33/33、attempt 36 全量 1256/1256 均 exit 0；早期行为红/修正见 attempts 1–6、30–36。

## 纯规划与真实 Git 正例

- `planExcludeEdit` 只识别精确整行 `/.pf/`；已有一次则 `none` 不改字节，重复规则、LF/CRLF 混用、裸 CR、非字符串及超过 64 KiB 拒绝。17 组追加预期覆盖空、无尾换行、CRLF、空白/注释行、注释里的假规则、`# no newline`、`/node_modules/`、近似规则等，均为原文前缀原样保留、只追加一次 `/.pf/` 与相应 EOL，并给正确行号；5 组已有规则确认零改字节。注释/普通行是否安全不由正则猜，保留后由真实 Git 预检判决。
- `parseCheckIgnoreVerbose` 只接受 `source:line:pattern<TAB>path` 形态；空输出为空列表，无分隔或缺少字段抛 `MALFORMED_GIT_OUTPUT`。
- 正例在 X 的真实主树与 linked 树夹具写入既有 exclude `# local rules\n*.log\n`、mode 0644；经真实 `git check-ignore -v --no-index`（两树）证实 `.pf/layout.json`、`.pf/probe` 命中同一实际 `commonDir/info/exclude`、第 3 行、模式 `/.pf/`，`.pf-old/probe`、`sub/.pf/probe` 无命中（exit 1, stdout 空）。两树正常 `git status --porcelain=v1 --untracked-files=all` 前后相等且无 `.pf`。
- 应用后的 exclude 是原字节加 `/.pf/\n`、模式仍 0644；`.pf` 为 0700 目录、`layout.json` 为 0600 非链接普通文件（nlink 1），linked 树无 `.pf`。全树快照仅三路径差异：`主 树/.git/info/exclude`、`主 树/.pf`、`主 树/.pf/layout.json`。再次初始化 `unchanged`，只 observe、零写、零差异；凭本次 change 回滚后恢复原字节/模式与完整基准（详见 `transaction.md`）。
- 缺少 exclude 的另一真实例：创建为 0600、字节恰 `/.pf/\n`、回滚后文件缺失且全树快照回到基准，不伪造旧文件保留。

## 预检拒绝、失败注入与缺证不发布

- 9 个冲突/不支持输入均 `EXCLUDE_CONFLICT` stage `exclude-preflight`，仅 observe、零写零差异：重复 `/.pf/`、混合 EOL、裸 CR、`.pf/`、`/.pf`、`*`、`**/.pf/`、`/.pf/**`、尾空格 `/ .pf/ `。
- 已存在状态矩阵：强制已提交与已暂存 `.pf` 各为 `PF_IS_TRACKED`/`git-boundary`；linked 树 `.pf` 为 `PF_IN_LINKED_CHECKOUT`；已有正确布局却无规则为 `EXISTING_LAYOUT_WITHOUT_EXCLUDE`；额外文件、只有空 `.pf` 为 `UNEXPECTED_PF_CONTENTS`；0644 叶或 0755 `.pf` 为 `UNSAFE_PERMISSIONS`；不一致布局为 `EXISTING_METADATA_MISMATCH`。全部拒绝且快照不变。
- Git 探测失败矩阵 6 例在真实适配器外的注入点模拟：check-ignore 超时/exit 2/无命中却输出→`GIT_FAILED` 或 `MALFORMED_GIT_OUTPUT`；无命中前已有忽略→`EXCLUDE_CONFLICT`；status 无哨兵→`STATUS_SENTINEL_MISSING`；status 显示 `.pf`→`STATUS_SHOWS_PF`。均拒绝于 observe 后预检、零写、快照相等。注入只模拟证据失败，正例始终是真 Git。
- 发布排除规则后的 `exclude:verify` 有 10 个坏证例：畸形 verbose、错误行号、错误模式、错误来源、指向另一路径、无命中、超时、`.pf-old` 被过匹配、未命中却输出、未命中的 exit 2。对应 `MALFORMED_GIT_OUTPUT`、`EXCLUDE_SOURCE_MISMATCH`、`EXCLUDE_NOT_EFFECTIVE`、`GIT_FAILED`、`EXCLUDE_OVERMATCH`；在布局创建前拒绝，逆序撤销临时/已发布 exclude，最终完整快照回基准、无 `.pf`；不发布 layout。另把观察的 mainResolved 改为错值，身份层以 `EXCLUDE_PATH_MISMATCH` 在零写前拒绝。

## 范围

Git 证据只由测试适配器的 `git` 子进程在隔离 X 的两棵真实树得到，隔离 `HOME` 配置、禁 system/global config、无 remote；核心自身不调用真实磁盘/Git。未验证 NFS/Windows 大小写语义、外部并发修改、全局 excludesFile 配置污染；Git `info/exclude` 是本片合同规定的唯一配置面。没有修改真实仓库 exclude，也没有迁移旧排除文件。

## F1 返修核对

F1 未改 `planExcludeEdit`/`parseCheckIgnoreVerbose`/排除步骤及其断言；新增的绑定别名拒绝发生在初始化 observe 之前（`:2425`），真实 C4 双树与八个原例仍在最终 attempt 33/36 全部通过。最终受测字节摘要见 manifest 与 verification F1 节。
