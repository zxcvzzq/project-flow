# PF-C2-EVIDENCE-SINK-01 — C1–C6 验证矩阵

- 任务：`PF-C2-EVIDENCE-SINK-01`；实施合同为任务书原文。本文只汇总本地合成夹具的实际执行结果。
- 证据时效：最终受测实现与测试字节上的定向运行（`builder-logs/10-final-01-directed.log`，exit 0，tests 20 / pass 20 / fail 0 / cancelled 0 / skipped 0 / todo 0）；同字节在 `umask 077` 下再跑 `10-final-02-directed-umask077.log`，同为 20/20。
- 证据读法：`test.ts` 指交付仓 `tests/completion-evidence-sink.test.ts`；`Lnnn` 是最终受测字节的行号。「T1–T20」对应下表完整测试名。运行日志位于仓外 `/private/tmp/pf-c2-evidence.ve8Mmy/builder-logs/`，不提交入库；「实测」列来自通过的断言读回，不把未测项写成已证。
- 环境与字节：Darwin arm64，Node v24.14.1；受测实现 9542 bytes / SHA-256 `0bff9bd20747bea633cb0392c51e97af2fd566447ab67060d73c0d92c9c0da28`；受测测试 72161 bytes / SHA-256 `f5e40d917a709a0565a2ca9bb39928ac24e1144f075b893cb1dc3df34c4d1bc1`。详见 [verification.md](verification.md) 的最终字节表与命令实录。
- 结论性质：仅 builder 自测，不是独立审计、gate、验收、正式 C2/C7 或发布。

## 测试索引

| 编号 | 完整测试名 | 起始行 |
| --- | --- | --- |
| T1 | C1 factory is the only runtime export and returns the synchronous rc.5-assignable sink | 637 |
| T2 | C1 cold first import has no filesystem side effects | 657 |
| T3 | C1/C6 no default path or environment unlock; only the constructed directory is written | 717 |
| T4 | C2 invalid record shapes fail closed without getters, toJSON, Proxy traps, or writes | 769 |
| T5 | C2 invalid field literals and non-string values fail closed without writes | 773 |
| T6 | C2 accepts frozen plain records in any key order with lowercase hex digests | 777 |
| T7 | C3 factory rejects missing, relative, aliased, symlinked, or non-0700 directories without side effects | 798 |
| T8 | C3 lazy exclusive creation writes only the fixed 0600 log and rejects unexpected appearance | 860 |
| T9 | C3 existing target attributes and identity are enforced at factory creation | 918 |
| T10 | C3 target replacement, disappearance, symlink, hard link, and mode or length drift are rejected without side effects | 974 |
| T11 | C3 empty files are accepted and only the last complete line is validated | 1092 |
| T12 | C3 bad tail bytes of every kind stop appends and remain untouched | 1115 |
| T13 | C4 writes one compact line with fixed key order and a single LF, synchronously visible | 1170 |
| T14 | C4 keeps duplicate observations and appends after reopening without truncation | 1201 |
| T15 | C4 a record is one Buffer writeSync, then one fsyncSync, then one closeSync before return | 1222 |
| T16 | C5 write, fsync, and close failures poison the instance without retry or rollback | 1305 |
| T17 | C5 short writes, zero writes, and creation-phase partial writes leave exact residuals and no retry | 1449 |
| T18 | C5 post-open identity, tail, and read failures close once without writing; open and creation failures leave declared residue | 1604 |
| T19 | C5 errors are constant, leak no paths or causes, and storage failure poisons only the affected instance | 1867 |
| T20 | C6 implementation and test depend only on Node built-ins and the module under test | 1898 |

## C1 — 默认关闭、同步工厂与可赋值签名

| 用例 | 刺激 | 预期 | 实测 | 测试名与证据定位 | 边界 |
| --- | --- | --- | --- | --- | --- |
| C1-1 导出面 | 导入模块命名空间，列 `Object.keys` 与工厂 `length` | 仅一个运行时导出工厂，签名为 `(directory: string)` | 键恰为 `["createCompletionEvidenceSink"]`；工厂 `length === 1`；断言通过 | T1；test.ts:637；10-final-01-directed.log | 只证实本模块导出面；不证明模块外无人接线。 |
| C1-2 同步签名可赋值 | 把 sink 赋给独立手写的 rc.5 可返回 `void` 或 `Promise<void>` 的调用签名类型，以及 `(record) => void` 类型；同步调用并立即读回 | 无需断言/强转即可赋值；同步返回 `undefined`，文件已同步可见 | 两次赋值通过编译；调用返回值为 `undefined`（`typeof === "undefined"`）；A、B 行立即读回；断言通过 | T1；test.ts:637；10-final-01-directed.log | 类型/行为级验证；没有调用真实 rc.5 适配器或真实会话。 |
| C1-3 冷导入零业务副作用 | 对导入包装 24 个 fs 函数；以裸说明符动态冷导入（带查询串），只排除加载器读模块源码本身 | 导入不读写目录、日志、环境或默认路径；不创建任何文件 | 排除加载器读模块文件后业务 fs 调用为空；断言通过 | T2；test.ts:657；10-final-01-directed.log | Node v24.14.1 进程内观测；不是模块加载器/供应链证明。 |
| C1-4 无默认路径或环境开关 | 设置 `FLOW_HOME`、`COMPLETION_EVIDENCE_SINK_DIR`、`PF_COMPLETION_EVIDENCE_SINK`、`DSH_COMPLETION_EVIDENCE_SINK` 指向哨兵目录；分别投非法记录与合法记录 | 环境不能解锁旁路写入或选择默认文件；只写工厂显式入参目录 | 哨兵目录/文件保持原样，只有显式目录收到合法记录；无 cwd 默认写入；断言通过 | T3；test.ts:717；10-final-01-directed.log | 只覆盖已设置的环境变量名；源码不读 `process.env` 的静态检查见 C6。 |


## C2 — 记录先验校验；拒绝零写入

| 用例 | 刺激 | 预期 | 实测 | 测试名与证据定位 | 边界 |
| --- | --- | --- | --- | --- | --- |
| C2-1 非普通对象形状 | null/undefined/number/bigint/boolean/string/symbol/function/Array/Date/Map；缺任一键；继承三键/仅继承 `rawSession`；null 原型；类实例；额外可枚举 `rawSession`；额外不可枚举字符串键或 Symbol 键；Symbol 代替 `completionStatus`；任一必需键不可枚举 | 全部拒绝为固定 Error；不触发 getter、`toJSON` 或 Proxy 陷阱；空目录不建文件，既有日志字节不变 | 每个形状均抛 `Completion evidence rejected: invalid record`；getter 调用计数 0、`toJSON` 调用 0、活动/撤销 Proxy 的陷阱调用 0；哨兵/路径/值未泄漏；空目录仍空、既有快照不变；断言通过 | T4；test.ts:769；10-final-01-directed.log | 记录须为普通自有可枚举数据属性（精确三键）；只证明本实现用 `Reflect` 描述符路径及测试列出的形状，不是对所有 JS 反射花招的形式化证明。 |
| C2-2 字段字面量非法 | `requestModel`/`completionStatus`：空串、空白、大小写变体、换行、NUL、非 ASCII；`nativeSessionDigest`：空串、空格、63/65 字符、大写、非十六进制、换行、NUL、`0x` 前缀、连字符、非 ASCII/全角等 | 全部拒绝为固定 Error，不写空目录也不改既有文件 | 逐例抛 `Completion evidence rejected: invalid record`，无路径/值泄漏；空目录无产物、既有字节快照不变；断言通过 | T5；test.ts:773；10-final-01-directed.log | 字面量和摘要格式严格校验，不接受规范化或宽松解码。 |
| C2-3 非字符串与强制转换陷阱 | 字符串以外的值（boxed String、数组、Buffer、number、null、undefined 等）及带 `toString`/`valueOf`/`Symbol.toPrimitive` 的陷阱对象 | 不调用强制转换方法；拒绝且零写入 | 抛固定 invalid record；陷阱不触发；零写入断言通过 | T5；test.ts:773；10-final-01-directed.log | 验证的是校验阶段不读取或转换；真实对象来自调用者，不能防止调用者自带恶意可执行代码。 |
| C2-4 合法记录标定 | 冻结的普通记录、三键打乱顺序、全零摘要、混合小写十六进制摘要 | 接受任意键插入顺序，严格规范化为固定键序；全零也是合法 64 位小写十六进制 | 均按规范行写入对应摘要；断言通过 | T6；test.ts:777；10-final-01-directed.log | 值为合成长度固定的摘要，不表示摘要绑定真实会话或内容。 |


## C3 — 目录、文件与尾部守卫；既有字节不被修复

| 用例 | 刺激 | 预期 | 实测 | 测试名与证据定位 | 边界 |
| --- | --- | --- | --- | --- | --- |
| C3-1 非法目录入参 | 空串、`.`、相对路径、非字符串（42/null/undefined/{}/[]）、NUL、尾斜杠、内部 `.`/`..`/重复斜杠别名、不存在目录、符号链接目录、普通文件、权限 0755/0750/0770（回读确认） | 全部拒绝为固定目录 Error，不创建缺失目录，不改容器清单、哨兵或既有文件 | 逐例抛 `Completion evidence rejected: invalid directory`（大小写/别名/权限例同理）；夹具容器清单与字节不变；不存在的路径未创建；断言通过 | T7；test.ts:798；10-final-01-directed.log | 只测调用者 uid、本机 POSIX 模式位与 realpath 等值；没有跨 uid 负例、ACL/xattr、非 POSIX 文件系统或祖先目录逐层属主检查。 |
| C3-2 懒创建与独占 | 有效 0700 目录上只造工厂；投非法记录；再投首条合法记录（同目录另有兄弟哨兵/外部哨兵） | 工厂与非法记录不创建日志；首个合法记录只新建直属 `completion-evidence.jsonl`，权限 0600、nlink 1、属主当前 uid | 工厂后目录为空；非法记录后仍为空；合法写入后唯一新文件为固定日志，`0600`、nlink 1、uid=process.getuid()、目录仍 0700；兄弟/外部哨兵不变；断言通过 | T8；test.ts:860；10-final-01-directed.log | 目录/文件权限只核模式位与 uid；没有用其他 uid 的负例。 |
| C3-3 先出现但不合法的目标 | 在首次写入前让固定日志路径先出现（非本工厂创建的情形）；另证新实例可接管已经合格的既有日志再追加 | 未由本工厂创建的目标不被静默采纳；存在且属性合格的目标允许新工厂采用 | 预先出现的目标被拒且未采纳；构造器面对合格既有日志可追加；断言通过 | T8；test.ts:860；10-final-01-directed.log | 「独占」只约束本次 O_EXCL 新建；既有文件由实例显式绑定并在每次追加复核。 |
| C3-4 既有目标的属性 | 预先创建空目标并追加；既有日志 chmod 0644/0400/0700（回读）；目标为符号链接、目录或 nlink 2 硬链接 | 仅接受 0600、单链接、本 uid 的普通文件；其余在工厂阶段拒绝且既有字节不变 | 空日志成功追加；坏模式/符号链接/目录/硬链接均抛固定拒绝；原字节未改；断言通过 | T9；test.ts:918；10-final-01-directed.log | 没有注入其他 uid 的文件、ACL、extended attributes、setuid/setgid/sticky 位或稀疏文件。 |
| C3-5 替换/链接/模式/长度漂移 | 工厂后分别：换为同字节的新 inode；换成指向外部哨兵的符号链接；目标消失；多建硬链接；目标 chmod 0644；目录 chmod 0755；目录被新目录替换（旧目录移开并另建 0700+合法日志）；目录换成符号链接；追加制造长度漂移；截断一半 | 每个实例操作被拒（固定脱敏 Error）；原文件及替换目标字节、模式不被修复或回滚 | 所有漂移例均拒绝；原路径、替换目标、移走的旧文件或外部哨兵字节保持；拒绝后的实例均不可再写；断言通过 | T10；test.ts:974；10-final-01-directed.log | 检查点是离散的 lstat/fstat/realpath；不是对并发恶意进程的原子隔离，TOCTOU 窗口的尽力缓解见 C5-9。 |
| C3-6 空文件与只认尾行 | 绑定空目标；另有一日志前一行是完整垃圾行、最后一行是合法规范行 | 空文件可写；非空只要求尾部最后一整行是规范行；不认证更早历史行 | 空文件接受并正确追加；垃圾首行+合法末行的文件被接受并在末尾追加；断言通过 | T11；test.ts:1092；10-final-01-directed.log | 仅尾部校验：更早行可被篡改或不是本模块产生，本模块不检测、不清洗。 |
| C3-7 各种坏尾字节 | 13 类坏尾：部分字节、截断、去 LF、LF→空格（同长）、多一字节、多一 LF、大写摘要、错误 status、错误 model、键序调换、垃圾+LF、无效 UTF-8+LF、合法行后再跟坏行 | 拒绝写入，原字节不变；实例转为永久停写 | 逐例拒绝并对完整字节快照零差异；同实例再次调用被拒且字节仍不变；断言通过 | T12；test.ts:1115；10-final-01-directed.log | 用合成尾字节覆盖规范行等价与十六进制校验；不证明对现实磁盘损坏的恢复力（也不做修复）。 |


## C4 — 规范行、重复保留、单次写/同步/关闭顺序

| 用例 | 刺激 | 预期 | 实测 | 测试名与证据定位 | 边界 |
| --- | --- | --- | --- | --- | --- |
| C4-1 规范行与固定键序 | 传入合成合法记录，读回实际日志文本并解析 | 紧凑 JSON，键序 `requestModel`、`nativeSessionDigest`、`completionStatus`；仅末尾一个 LF；无 CR/BOM；同步返回后立即可读 | 读回等于预期规范行；173 bytes；恰一个末尾 LF 且无 CR/BOM；`JSON.parse` 后键序一致且 `JSON.stringify(parsed)+"\n"` 等于原文；返回 `undefined`；立即读回成功；断言通过 | T13；test.ts:1170；10-final-01-directed.log | 受测规范行固定 173 bytes；只证列顺序和文本字节，不表示行是对真实完成事件的证明。 |
| C4-2 重复观察与重开追加 | 同实例投 A、A、B；新实例绑定同一目录再投 A。读回切分换行 | 不去重、不截断，每次观察一行，重开只在尾部追加 | 实际为 A、A、B、A；同一目标 inode；模式 0600、nlink 1；按行切分 5 段且末段为空；断言通过 | T14；test.ts:1201；10-final-01-directed.log | 无幂等键、序号、去重或并发排序保证；重复是设计行为。 |
| C4-3 调用顺序与参数形态 | 逐目标 fd 包装记录 writeSync/fsyncSync/closeSync；两次追加观察事件与参数/返回值 | 先一次整行 Buffer 写（offset 0、length 173、position null）且写满，再一次 fsync，再一次 close，之后才返回 | 每次追加事件序列 `["write","fsync","close"]`；write 调用 1 次、结果 173；fsync 1 次、close 1 次；断言通过 | T15；test.ts:1222；10-final-01-directed.log | 用户态调用顺序与计数；没有测实际存储延迟、掉电持久性，也未改变同步阻塞语义。 |


## C5 — 故障脱敏、不同步重试/补写/回滚、实例毒化与残留

| 用例 | 刺激 | 预期 | 实测 | 测试名与证据定位 | 边界 |
| --- | --- | --- | --- | --- | --- |
| C5-1 fsync 抛错 | 已有合法日志；包装 fsyncSync 使其抛哨兵错；随后恢复再做合法调用 | 拒绝且错误脱敏；不重试/不截断/不回滚；该实例永久停写 | 包装使整行已落文件；首调拒绝；write 1、fsync 1、close 1；日志含完整新行；下一合法调用抛 `Completion evidence rejected: storage stopped after failure`，write/fsync/close 调用不增、字节不变；断言通过 | T16；test.ts:1305；10-final-01-directed.log | 用户态注入，非内核 EIO/掉电；完整行或部分行都可能作为残留保留，语义是停写不修复。 |
| C5-2 close 抛错（真实关闭后） | 包装 closeSync：先实际关闭 fd 再抛哨兵错；随后恢复再做合法调用 | 错误脱敏、实例停写、不补写、不因 close 报告错误而回滚已落内容 | 首调拒绝；write 1、fsync 1、close 1；完整新行保留；fd 已关闭；下一合法调用不产生新调用/字节；断言通过 | T16；test.ts:1305；10-final-01-directed.log | 模拟 close 已生效却报错这一种形态；不覆盖每个 close errno 或内核行为。 |
| C5-3 write 抛错（落盘前） | 包装 writeSync 在该目标 fd 上抛哨兵错；读回字节并探测 fd 是否已关闭；随后恢复重调 | 拒绝、无 fsync、尝试一次关闭、字节保持旧值、实例停写 | 首调拒绝；write 1、fsync 0、close 1；字节等于原快照；`fstatSync(fd)` 报 EBADF；下一合法调用无新 fs 调用；断言通过 | T16；test.ts:1305；10-final-01-directed.log | 仅测写入前抛错；部分写入的残留见 C5-4/C5-5。 |
| C5-4 既有文件的短写 | 包装 writeSync 使真实只写 17 字节前缀后返回 17（!=173）；恢复后同实例重调；新实例绑定同一坏尾文件 | 拒绝、无 fsync、关闭一次、实例停写；残留不被修复；新实例也拒绝坏尾且不改字节 | 首调拒绝；写调用 1、fsync 0、close 1；旧字节后留下 17 字节规范行前缀；下一合法调用无新调用/字节；新实例拒绝且字节快照不变；断言通过 | T17；test.ts:1449；10-final-01-directed.log | 部分行残留是已披露的 I/O 失败残留；没有人工修复路径，清理必须由外部按流程判断。 |
| C5-5 懒创建阶段的短写 | 空目录首写；writeSync 真实写 11 字节前缀后返回 11；恢复后新实例重试 | 拒绝、无 fsync、关闭一次、实例停写；目录仅留 0600 残余日志，新实例拒绝坏尾且不改它 | 首调拒绝；write 1、fsync 0、close 1；仅新增 `completion-evidence.jsonl`（0600，11 字节前缀）；新实例拒绝且内容仍为残留；断言通过 | T17；test.ts:1449；10-final-01-directed.log | 失败创建会留下文件而不是自动删除/回滚；权限 0600，但残留可被诊断读取。 |
| C5-6 零写入返回 | 包装既有目标 fd 的 writeSync 返回 0（不落新字节）；随后恢复合法重调 | 视为失败、无 fsync、关闭一次、实例停写、旧字节不变 | 首调拒绝；write 1、fsync 0、close 1；字节等于旧快照；下一合法调用无新调用/字节；断言通过 | T17；test.ts:1449；10-final-01-directed.log | 异常用户态包装；不证明 Node 在其他版本对零写入返回的所有行为。 |
| C5-7 追加前已有坏尾 | 绑定前既有文件尾行非法；调用 sink；随后恢复重调 | 不写、不 fsync、关闭 fd 一次、拒绝并毒化 | 首调拒绝；write 0、fsync 0、close 1；字节快照不变；fd 已关闭；再次调用仍拒绝且不增调用；断言通过 | T18；test.ts:1604；10-final-01-directed.log | 工厂能先绑定，但首次追加时尾校验拒绝；没有自动截断/修复。 |
| C5-8 读尾短读 | 包装 readSync 对目标 fd 仅返回 7 字节；随后恢复重调 | 短读视为失败；不写、不 fsync、关闭一次、毒化；尾字节不变 | 首调拒绝；read 1、write 0、fsync 0、close 1；字节快照不变；fd 已关闭；再次调用仍拒绝；断言通过 | T18；test.ts:1604；10-final-01-directed.log | 仅注入 7 字节短读返回；其他读取错误（EIO、权限、并发修改）未逐项注入，按同一 catch/停写路径处理但非穷举实测。 |
| C5-9 打开后 lstat 与使用前换目标 | 包装 lstatSync：它在目标路径上返回旧文件观察后，立即把旧目标重命名为 `moved.jsonl` 并在原路径放一个同字节合法新文件；随后 sink 继续 | 后续 fstat 身份校验发现 dev/ino 不一致，拒绝且不写不 fsync，仅关闭已打开 fd；替换目标不被修复 | 注入实际发生（`swapped === true`）；首调拒绝；write 0、fsync 0、close 1；原路径目标与 moved 均为原合法字节、目标 0600；fstat 确认 fd 已关闭；断言通过 | T18；test.ts:1604；10-final-01-directed.log | 覆盖一个离散的换目标窗口；不意味着对任意并发攻击或所有 TOCTOU 时序是原子防护，见 verification 未验证。 |
| C5-10 创建后 fstat 失败；既有目标 open 失败 | （a）空目录懒创建时包装 fstatSync 抛一次错，恢复后新实例再写 B；（b）既有目标使 openSync 抛一次错，再恢复重调 | （a）拒绝、实例停写、不写不 fsync、关闭一次、留下 0 字节 0600 残余；新实例可在合格残余上写 B。（b）不打日志、不产生需关闭的 fd、属性/字节不变、实例停写 | （a）首调拒绝；write 0、fsync 0、close 1；残余日志 0 字节、0600、fd 已关闭；下一调不增调用；恢复后新实例写入 B 成功。（b）首调/次调均拒绝；openFaults=1、closeCalls=0；原字节不变；断言通过 | T18；test.ts:1604；10-final-01-directed.log | （a）是创建阶段残留的实际例示；（b）open 失败无 fd；未穷举 open 的其他错误阶段/权限 errno。 |
| C5-11 错因脱敏与实例隔离 | 两个实例分别绑定好/坏目录并各写 A；把坏目录 chmod 0755（回读确认），坏实例再写 B 触发存储校验拒绝；之后把坏目录 chmod 0700（回读确认）重试坏实例；同时好实例交替写 B、A | 报错不含目录/路径/原因；失败实例不可因环境恢复而复活；好实例仍能独立写 | 坏实例首错消息恰为 `Completion evidence rejected: storage failure`；`Object.prototype.hasOwnProperty.call(error,"cause")===false`；消息不含哨兵/root/坏目录/坏日志文本；坏日志字节不变；恢复权限后同实例抛 `Completion evidence rejected: storage stopped after failure` 且不写；好实例依次写 B、A 成功；断言通过 | T19；test.ts:1867；10-final-01-directed.log | 只断言 `message` 和自有 `cause`，不把未检查的 stack/原型属性声称为无泄漏；不覆盖进程级 fs 崩溃导致全部实例失败的场景（毒化是每实例闭包状态）。 |


## C6 — 离线、仅 Node 内置与自测闭包

| 用例 | 刺激 | 预期 | 实测 | 测试名与证据定位 | 边界 |
| --- | --- | --- | --- | --- | --- |
| C6-1 实现导入闭包 | 读取最终实现源文本，提取静态 `from` 说明符并去重 | 仅 Node 内置模块，无第三方/网络/模型/外部命令依赖 | 说明符恰为 `["node:fs","node:path","node:util/types"]`；断言通过 | T20；test.ts:1898；10-final-01-directed.log | 源码级导入清单检查；不证明 Node 内置内部行为/版本供应链。 |
| C6-2 测试导入闭包 | 读取最终测试源文本，提取导入说明符 | 仅允许的 Node 内置（assert/strict、fs、module、os、path、test、url）及待测模块本身 | 每个说明符都在允许表内，实际使用前述 7 个内置与 `../src/core/completion-evidence-sink.ts`；断言通过 | T20；test.ts:1898；10-final-01-directed.log | 静态词法检查加实际离线运行；未扫描传递依赖源码（预置 `node_modules` 只读且未新装）。 |
| C6-3 禁止联网/控制台/计时器等外部手段 | 检查实现与测试源文本是否含 http/https/net/tls/dns/dgram/child_process/worker_threads/timers、控制台输出调用、定时器或网络 fetch 形态；实现还须无 `process.env`、`Math.random` | 这些外部/非确定手段在受测两件中不出现 | 禁词表逐项断言不出现，且实现无 `process.env`/`Math.random`；断言通过 | T20；test.ts:1898；10-final-01-directed.log | 词法/子串检查不是完整污点分析或沙箱证明；隔离事实另见 verification 的私有环境与未做项。 |

## 仅属于披露而非测试已证的边界

- 同步阻塞、单写者信任、目录/文件离散检查的 TOCTOU、父目录 fsync、硬件/掉电持久性、跨平台与不同 uid 负例、真实模型或会话的真实性、清理/修复残留、独立审计与 gate 均未由上述测试证明；详见 [verification.md](verification.md) 的「未验证与不做项」。
- 失败对照日志（模块缺失红、行为红、中途 typecheck 红、前台超时被取消的未完成运行）只作过程证据，绝不当作 green；green 只取最终受测字节上的完整退出码 0 记录。
