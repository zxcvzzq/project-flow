---
title: 交付记录 · PF-C2-EVIDENCE-SINK-01 本地完成观察证据接收器
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: c2-evidence-sink-builder
last_verified: 2026-12-20
verified_against: 693e12b13e2d8bdee60843042953256d7dd1bd36
---

# PF-C2-EVIDENCE-SINK-01 交付回执（待复核）

## 一句话结果

在隔离交付副本新增默认关闭、未接线的本地同步三字段 JSONL 证据接收器 `createCompletionEvidenceSink(directory: string)` 及离线验证材料；六条必测全绿、D 已形成。它只追加受信调用方给出的合成三字段完成观察，并在单次写入、文件同步和关闭均成功返回后才返回；存在已披露的同步阻塞、单写者信任、故障残留与摘要访问边界，不构成接线、真实会话、独立审计、gate、验收或正式 C2/C7。

## 变更文件

- `src/core/completion-evidence-sink.ts`
- `tests/completion-evidence-sink.test.ts`
- `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/matrix.md`
- `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/verification.md`

## 逐条判据结论

- C1（通过，builder 自测；见 `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/matrix.md` T1–T3、T20）：唯一运行时入口是该显式工厂，返回的同步 `void` 回调可直接赋给独立手写的 rc.5 可返回 `void` 或 `Promise<void>` 的签名，无需强转；冷首次导入无业务 I/O，模块默认关闭且无旧入口、配置或 CLI/MCP/plugin 引用。限制：未改或实测 rc.5 适配器及真实调用者，只验证独立签名赋值与离线行为。
- C2（通过；见 matrix T4–T6）：只取三字段普通自有可枚举数据属性原始字符串，先识别并拒绝 Proxy，读取描述符而不触发 getter、toJSON 或转换钩子；逐字符模型/状态校验和 64 位小写十六进制摘要校验覆盖形状、类型、字面量与 Unicode/控制字符反例。空目录与已有合法日志上拒绝均零写入、字节不变，校验器与观察计数的有效记录对照也通过。限制：只认证格式，不认证摘要来源或内容真实性，摘要仍属可关联数据。
- C3（通过；见 matrix T7–T12）：工厂检查显式既存规范绝对目录为本 uid 的 0700 真实目录并绑定已有目标身份，缺失日志延迟到首个合法记录独占创建 0600 固定直属文件；打开前后核链接、普通文件、单硬链接、属主、模式、dev/ino、长度与末行，拒绝别名、链接链、目录/目标替换、消失、意外出现、模式/长度漂移、短读、断尾或乱码且不改外部哨兵。限制：只支持受信本地单写者，检查与使用之间仍有 TOCTOU、无锁且不逐级认证父路径。
- C4（通过；见 matrix T13–T15）：固定键序 UTF-8 紧凑 JSON 仅加一个 LF，完整行单 Buffer 对同一追加 fd 单次 `writeSync`，核全长后同步 `fsyncSync` 并成功 `closeSync` 才返回 `undefined`；真实文件独立期望字节、同步调用时立即可读、A/A/B 与重开后再 A 的 A/A/B/A 保序保留均通过，无去重。限制：同步 fsync 会阻塞事件循环，未测慢盘/延迟上界，调用成功不等于断电持久。
- C5（通过；见 matrix T16–T19）：打开、身份/尾部检查、短写、零写、写抛错、文件同步或关闭失败均同步抛出固定脱敏错误，保留实际残留，关闭已获 fd；不重试、不补齐、不删除、不回滚，存储故障后该实例永久同步停写。区分记录校验拒绝的零写入保证与 I/O 失败可能留下部分/完整字节；逐项断言调用次数、字节与后续拒写。限制：只证明用户态注入故障，不证明内核级/断电故障或自动恢复，完整新行也无法反推原 fsync 是否成功。
- C6（通过；见 matrix T1–T6、T13–T20 及 `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/verification.md` §6）：实现/测试仅用 Node 内置与自建离线夹具，无网络、模型、子进程、遥测、定时器、控制台或流程状态写入；固定日志外零写入，专用目录/同级外部哨兵前后字节、模式和清单一致，错误不回显值、路径、cause 或堆栈。限制：哨兵与静态导入闭包不是系统调用级证明，覆盖范围以实测平台为准。
- C7（通过至 builder 自测与待复核交付；见 `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/verification.md`）：隔离验证副本先真实模块缺失红，再以最小未完成实现取得真实行为红，随后完整实现按任务书顺序六条必测全绿；D 以 S 为唯一父仅新增前四件，另只新增本回执，日志/草稿/数据库均不入库。限制：F 产生后的 §5.6 终检结果不得在 D 回执预填；独立审计、gate、验收、签发与发布均未做。

## 验证证据

- 基线：交付仓分支 `layout/pf-c2-evidence-sink-01-setup`，开始 HEAD=S=`88d7f2c0396aadd59597f57cde2b370249ee6514`，工作区除预置忽略的本地 `node_modules` 链接外干净，五个白名单目标均不存在；任务包原始 SHA-256=`106a837dccd53f904040499bc0cda4d1738580eaa837c98c5064a38498fb4e57`，任务书原始 SHA-256=`c055409a764cd1b02df156076eb03cf69f66b5326183b295591fd57282961ae3`，均未改。
- 首红（模块缺失）：仓外 `builder-logs/01-red-module-missing.log`，只有新增测试时 exit 1，tests 1 / pass 0 / fail 1，`Error [ERR_MODULE_NOT_FOUND]: Cannot find module .../src/core/completion-evidence-sink.ts`；只证明入口缺失。
- 行为红：`builder-logs/02-red-incomplete-behavior.log`，最小未完成实现仅导出 no-op 工厂，exit 1，tests 20 / pass 1 / fail 19；唯一通过的是冷导入零业务 I/O，其余真实行为断言红，例如期望创建/追加后读回却 `ENOENT ... completion-evidence.jsonl`，以及期望同步受控拒绝却未抛错。随后才实现完整模块转绿。
- 中途修订：`builder-logs/06-typecheck-initial-fail.log`、`10-final-04-typecheck-initial-fail.log`、`10-final-06-full-check-initial-fail.log` 显示修订前 TS2722/TS18048/TS2358/TS2345；修正为检查后绑定 `ownerUid: number` 并按实际同步返回值断言，未放宽行为判据或删弱故障注入。另修测试侧 fd 复用导致开放失败 close 计数、导入正则匹配自身字面量及计数辅助递归。`10-final-06-full-check-aborted-by-timeout.log` 是前台超时中断的部分记录，不充当通过证据；最终以受管后台作业完整重跑取退出码。
- 必测 1：在隔离验证副本 `node --test tests/completion-evidence-sink.test.ts`，exit 0，tests 20 / pass 20 / fail 0 / cancelled 0 / skipped 0 / todo 0（`builder-logs/10-final-01-directed.log`）。
- 必测 2：`(umask 077 && node --test tests/completion-evidence-sink.test.ts)`，exit 0，tests 20 / pass 20 / fail 0 / cancelled 0 / skipped 0 / todo 0（`builder-logs/10-final-02-directed-umask077.log`）。
- 必测 3：`node --test tests/role-session.test.ts tests/role-session-ledger.test.ts tests/role-session-resume-port.test.ts`，exit 0，三份既有回归合并 tests 20 / pass 20 / fail 0 / cancelled 0 / skipped 0 / todo 0（`builder-logs/10-final-03-role-session.log`）。
- 必测 4：`npm run typecheck`（`tsc --noEmit`），exit 0，无诊断错误（`builder-logs/10-final-04-typecheck.log`）。
- 必测 5：`npm run docs:check`，exit 0，`文档校验通过（启动包 v4.6，工具 0.1.0）。`（`builder-logs/10-final-05-docs-check.log`）。
- 必测 6：`npm run check`，exit 0，全量 tests 1540 / pass 1540 / fail 0 / cancelled 0 / skipped 0 / todo 0，`duration_ms 241354.973459`（`builder-logs/10-final-06-full-check.log`，另存 `.exit` 为 `0`；后台作业已收取 completed 后才记通过）。
- 重现环境：按任务书 §5.3 顺序在 `$ROOT/verify/repo`（从 S detached、已移除 origin、只同步同字节实现/测试两件 untracked、未提交）使用完全私有 HOME/FLOW_HOME/XDG/TMPDIR/npm cache/Git 配置环境运行；完整环境、命令和脱敏关键输出见 `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/verification.md` §2、§4。受测平台实测为 macOS APFS、Node v24.14.1、uid 501；自建夹具全部在私有 TMPDIR 下并在测试后清理。
- 原始字节指纹（D 四件，长度单位字节）：

| 仓内相对路径 | 长度 | 原始 SHA-256 |
| --- | ---: | --- |
| `src/core/completion-evidence-sink.ts` | 9542 | `0bff9bd20747bea633cb0392c51e97af2fd566447ab67060d73c0d92c9c0da28` |
| `tests/completion-evidence-sink.test.ts` | 72161 | `f5e40d917a709a0565a2ca9bb39928ac24e1144f075b893cb1dc3df34c4d1bc1` |
| `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/matrix.md` | 23646 | `f855cf3818c62f58427ace8c448eb26c34c160cced83d75b1fdd14a075f64075` |
| `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/verification.md` | 13841 | `f32a6ca9f69f9609d71b53dc39a887d6073e4cd9ab7496d2db1cb3742eccfc74` |

- 受测一致性与提交：交付侧与验证副本的实现、测试两件长度和 SHA-256 相同且 `cmp` 逐字节一致；实现/测试在最终六条运行前冻结，文档不改受测源码。实际 D=`693e12b13e2d8bdee60843042953256d7dd1bd36`，其唯一父为 S，tree=`9c84350a0e8c5c18223bc356d108d3aced614b62`，恰四个 A（上述四件），受测字节与 D 的四件相同。回执作为 D 后单独新增文件形成 F；F、其后 §5.6 自查及独审结果待实际执行后由仓外日志和 lead 复验，不预填于本回执。

## 未验证

- 必测缺口：无，任务书 §5.3 六条最终命令均 exit 0 且全绿；但这只是 builder 自测，不是独立复演。
- 同步阻塞与接线（范围外）：未测真实事件循环尾延迟/SLO、吞吐或慢盘，不提供异步/队列/后台交接；未修改 rc.5 适配器，未调用 PF/DSH 入口，未做真实会话、真实模型或正式 C2/C7。
- 并发与路径信任（范围外）：无跨进程/多实例锁、租约或串行协调；不证明抵御有权限的并发/恶意进程、同 inode 原位篡改、同 uid/root 对手，不认证祖先路径、ACL/xattr；检查与使用间 TOCTOU 仍存在。
- 持久性、I/O 与残留（范围外）：未做掉电/崩溃恢复、父目录 fsync、真实 ENOSPC/EIO/磁盘满/文件系统损坏或内核级故障注入；只在用户态把同步 fs 调用替换为受控失败。失败可能留下完整新行、前缀残行或空文件，未做自动清理/人工对账工具，现有完整行不能证明上次 fsync 成功，成功也不等于卷保证持久。
- 摘要与访问（范围外）：只校验固定域和格式，不验真实内容、来源、HMAC/签名/密钥；无篡改检测、去重、幂等、顺序或唯一 turn/attempt 标识；目录 0700/文件 0600 仅本 uid 隔离，可关联摘要仍需访问控制；合成摘要不证明真实模型完成或交易/审计效力。
- 平台与其他环境（范围外）：仅 Darwin arm64 macOS 27.2.1/APFS/Node v24.14.1/uid 501 实测；未测 Linux/Windows/其他 Node、网络/FUSE 文件系统、另一 uid 所有者负例、ACL/xattr、大文件或异常 umask。
- 程序性与后续（范围外）：无独立审计、人工裁决、gate、验收、签发、发布、推送/合入；F 尚未在撰写本回执时产生，§5.6 终检、F OID/tree 与实际回执指纹由后续仓外自查保存并交由 lead 复核，本回执不声称通过。

## 自决记录

- 决定：工厂时即核目录并绑定已有目标身份，日志缺失则延迟至首个合法记录才独占创建 / 理由：任务书 C3 允许该方式并要求拒绝坏目录/既有目标且不提前建文件 / 影响：工厂阶段即可受控拒绝，空目录或仅投非法记录后没有新日志。
- 决定：用手工原型/自有键/描述符原始值校验重建三字段，不以序列化、展开、类型转换或属性读取代理 / 理由：满足 C2 读取任意属性前零副作用、不触发陷阱和只接受原始字符串 / 影响：拒绝更严格、接受冻结和任意键序的合法普通对象，钩子与陷阱计数为零。
- 决定：一次同步调用内固定 `writeSync`→核全长→`fsyncSync`→一次 `closeSync`，不设异步化、队列、去重或自动恢复 / 理由：任务书 C1/C4/C5 明确要求同步 callback、重复保留与故障后停写 / 影响：会阻塞调用者且不可直接上线；失败留给人工核对，不重试/修补/删除。
- 决定：零写入保证只限记录校验拒绝，I/O 出错按实际写入进度保留可能的部分或完整残留并永久停用该实例 / 理由：合同区分校验拒绝与 I/O 不确定性且禁止回滚重试 / 影响：需要外部持久性及对账策略；新建实例不能把坏尾当作可恢复。
- 决定：故障注入只在测试进程包装 `node:fs` 默认导出并用 `syncBuiltinESMExports` 传播，`finally` 复原，不给产品加钩子/调试开关 / 理由：C5/C6 允许受控测试替换且产品只保留标准同步逻辑 / 影响：只证明列出的用户态故障行为，不证明内核/断电保证。

## 需要人工复核

- 单写者与路径信任：复核“受信调用者拥有独占 0700 目录、外部串行单写者”前提，以及本 uid/root 对手、祖先路径/ACL、TOCTOU、并发和同 inode 原位改写的剩余风险是否可接受。
- 故障残留与持久性：复核 fsync/close 失败后完整行可见、短写前缀或空文件残留的人工核对/保留策略，以及仅凭同步系统调用成功不能承诺掉电持久、目录项同步或自动恢复的边界。
- 同步阻塞：复核同步 `fsyncSync`（及写/关闭）阻塞调用者事件循环是已披露的合同边界；本模块默认关闭且未接线，不适用于 rc.5 未来的非阻塞要求，接线与丢失处置须另案决定。
- 敏感性与访问：复核摘要即使仅格式校验仍可关联、同 uid/更高权限可读改，是否要求 HMAC/签名、权限加固或保留策略；还需确认重复观察不去重、仅尾部校验与无顺序/幂等保证满足后续用途。
- 平台与程序性：仅在实测 macOS/APFS/Node v24.14.1/uid 501 范围声明；F 后 §5.6 自查、独立审计、人工复核、gate/验收及任何真实接入/发布均待 lead 安排，本回执与自测不代替这些决定。

## 经验系统交付检查

- 检索状态：按 lead 提供的 `experience.note` 三源查询，operator `state=ok`、`entries=7` 为库中条目数且候选为空；project 无候选；kit `state=unavailable`、目录不存在、未检索（不记为无命中）；未注入候选。
- adopted：无候选，未采用；未采用及理由：没有候选，也无既有候选被弃用。
- new：无新增；没有可交付的新经验、GEN 文件、经验编号、入账或晋升。
- 失败尝试与修订：首红、行为红、修订前 typecheck 和测试侧测量修订均如实记录在 `docs/engineering/evidence/PF-C2-EVIDENCE-SINK-01/verification.md` §3，未包装成已入账经验，也未改 `docs/kit` 或账本。
- 自动化固化与账本状态：无；未执行 `lesson add`/`lesson promote` 或写任何经验账本，后续入账/固化只由 lead 按其程序判断处理。

## 本次发现

无新增

## 需要决定

无
