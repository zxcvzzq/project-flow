---
title: "PF-ROUTE-CONFIG-01 · DSH Web 模型路由配置面板与安全保存（仅隔离）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 2
last_verified: 2026-12-21
verified_against: 42f38c527f0478f63057d18f78b3bfbbf3ecdc44
authoring:
  seat: Astra
  output_ref: pf-route-panel-slice.sFx0nY/PF-ROUTE-CONFIG-01/v2
  content_sha256: 9f40ead74873831759f2e16c18b8b6a4bd86d650e824e6ec142e1bb3e58c46fa
---

# PF-ROUTE-CONFIG-01 · DSH Web 模型路由配置面板与安全保存（仅隔离）

**待 lead 审签。** v2 为 prepared 作者稿。日期和 verified_against 仅标识起草所据的仓库快照。尚无签发、安装、启用或产品验收结论。下列操作仅供另获授权的 builder 在隔离副本执行。

## 目标与权限

交付独立 DSH Web 插件，让用户在会话输入框上方选择 PF 路由、预览差异、取消或明确确认保存，并能安全撤回最近一次写入。施工和验收仅操作隔离合成副本。

来源为 m19774 和 lead 的独立切片决定。GenUI action 会成为模型消息，不能承担保存授权。产品入口采用 DSH 原生 React Client 和 Host。正式 dependencies 为空，旧静态面板、独立 CLI 和 E1 都不作为前件。

待 lead 审签，禁止直接派发。lead 须明确本片对 AGENTS.md 中 MCP + skill 限制的单项例外，完成三源经验注入与包书复核、复算，核可用执行器与隔离边界，冻结 setup 提交 S、树和包书原件摘要后另行授权。变更须重新核版、审签。无有效 S、授权或隔离即停。真实安装另待用户明确确认。

`/private/tmp/pf-route-panel-slice.sFx0nY/prep/repo` 是只读准备仓，M 为 `42f38c527f0478f63057d18f78b3bfbbf3ecdc44`，tree 为 `2da00fe0a6cf01f2e06b6b74aa317869ca4d7458`。S 须含最终任务包与任务书。单一 builder 收到完整 `SETUP_OID`、预期树、包书字节摘要、私有环境和期限后，先在施工副本根核 `node --version`、`git rev-parse --show-toplevel`、`git rev-parse HEAD`、`git rev-parse 'HEAD^{tree}'`、`git status --porcelain=v1 -uall`。要求 Node 24、根和树吻合、HEAD=S、干净，在任何施工写入前同时留存 C5 的忽略与未跟踪清单，逐件检查预定路径不存在（含忽略文件、断链及父目录链接）。禁止从当前 HEAD 反填 S。核对授权未撤销、包书原件与联合摘要，先读两件全文。

## 必读材料

在 S 核对包内 required_reading 的 SHA-256 后阅读以下文件。

- `AGENTS.md`　角色、setup、经验和 DSH 集成硬规则
- `skills/project-flow-builder/SKILL.md`　施工边界、回执、自检
- `src/core/models.ts`　parseModelsConfig、resolveRoleProfile、ModelProfile
- `models.example.json`　只读对照别名、七个 profile 与 executor 结构，不复制为夹具
- `src/commands/run.ts`　冻结主选与备用、只读约束及 adaptive 选择
- `src/core/rules.ts`　CR-04、06、07、09、11、12 及 DOC-01
- `src/commands/check-return.ts`　实际变化、未跟踪文件和回执自身的处理
- `package.json`　Node 与回归脚本

本地参考根为 `/Applications/DSH NEXT.app/Contents/Resources/app.asar.unpacked/node_modules/@deepseek-ai/dsh-agent-preset/skills/dsh-doc`。只读 `references/` 中 plugin-development、host-plugin、ui-plugin、user-actions、practices、configuration、verification、dsh-version、artwork、plugin-details 和 `templates/decoration/`。以安装介质 `app.asar/node_modules/@deepseek-ai/` 下同版包的 README 与源码复核下文接口。必要的实时检查限新建隔离 profile，绝不检查当前用户 profile。源码可读不代表服务已挂载。

## 角色与写集

仅新增以下 18 个普通文件。前 11 件随产品分发，随后 4 件用于独立测试，最后 3 件是本片证据和未来 builder 回执。包内 forbidden_paths 逐项生效，未列入 allowed_paths 的路径一律禁写。

1. `dsh-pf-route-config/package.json`
2. `dsh-pf-route-config/cordis.patch.yml`
3. `dsh-pf-route-config/index.js`
4. `dsh-pf-route-config/client.js`
5. `dsh-pf-route-config/locale/en.json`
6. `dsh-pf-route-config/locale/zh.json`
7. `dsh-pf-route-config/icon.svg`
8. `dsh-pf-route-config/docs/DETAIL.md`
9. `dsh-pf-route-config/README.md`
10. `dsh-pf-route-config/src/routing.js`
11. `dsh-pf-route-config/src/service.js`
12. `dsh-pf-route-config/test/bundle.test.mjs`
13. `dsh-pf-route-config/test/routing.test.mjs`
14. `dsh-pf-route-config/test/service.test.mjs`
15. `dsh-pf-route-config/test/fixtures/routes.json`
16. `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt`
17. `docs/engineering/evidence/PF-ROUTE-CONFIG-01/manifest.json`
18. `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md`

- 仓内仅准新增白名单文件。禁止改动任何既有文件、依赖与锁文件、主仓、准备仓、lead 材料、真实或共享配置及 profile。禁提交、gate、push、代签、派生代理或改包书。
- 仓外只准在获签私有临时域运行隔离测试。禁公网、非回环监听、联网探针、真实凭据、发聊天消息、供应商调用、生产或交易操作。除已授权施工执行器推理外零新增付费路由实验。
- 禁止浏览器直写、模型代确认、匿名写接口、执行配置命令、旧原型依赖和泄密。权限不明即关写。重名、基线漂移、越界、授权失效或硬限到达立即停报，保留现场。
- 不恢复旧页面插件，不修改 PF CLI、MCP、路由算法、任务级冻结链、运行中任务或 E1。无真实模型可用性、额度或费用实验。
- 不发布、不装入真实 profile、不默认启用，不承诺 Desktop 的 file/IPC 入口或跨进程重启后一键撤回。

隔离运行产生的 fixture 副本、锁、临时文件、备份、缓存、profile 和浏览器状态只留在获签的仓外临时域。不得向仓内另放截图、日志、依赖、辅助脚本或隐藏文件。回退整个候选由 lead 弃用隔离副本，保全失败证据。

## 派单预算

明确 Hydrogen-high 主选。Helium-high 仅作 lead 另核别名和授权的备用，未核前不填自动 fallback。真实 Host、页面和故障注入均计时。30 分钟软限，仅有可核恢复进展时加 5 分钟一次，余时只清场、自检与回执，累计 40 分钟硬停，切换和恢复不重置。包内 `estimate.primary=agy-hydrogen-high` 必须在获授权的执行环境唯一解析为预期 builder。仅明确额度失败才考虑备用，鉴权或其它错误停报。不得为切换改共享 models.json。恢复沿用原会话并记次数。授权更早截止从早，超限保留现状。交付为 `requireCommit=false`、`checkReturn=true`，不设虚构的 S。无提交且 HEAD 始终等于 S，最终显式传完整 S。

## Acceptance criteria

五项均为必需。各节首段与 JSON 的 statement 一致，后续协议、反例和取证步骤同属判据。每项写实际观察、命令或页面动作、预期、实得、结论和证据位置。先按 C5 建立首红。未满足任一强制条件不得给全通过。

### C1　自包含 bundle 与配置

在独立副本新增可直接本地安装的 @local/dsh-pf-route-config。Node 24、DSH 0.3.0-rc.3，bundle patch 插入独立 Host，web Client 与导出、资源、中英元数据齐全。仅 Host 从显式 PF_ROUTE_MODELS_PATH 解析现有 models.json，缺失或不安全即禁写。README 和 DETAIL 写清安装、配置、入口、作用范围、停用与恢复。node --test dsh-pf-route-config/test/bundle.test.mjs 须 exit 0 并核语法、文件闭包及无外部原型、CLI 或新增依赖。实际加载另按 C4 取证。

- 包名与 patch 的 name、Client 的 loader id 完全相同。ESM、private、有效版本，`engines.node` 为 `>=24`，`engines.dsh` 锁 `0.3.0-rc.3`。`dsh.bundle.patch="./cordis.patch.yml"`，用 insert 新增唯一行 `pf-route-config`，不覆盖宿主行。`dsh.client` 指定 `platform="web"`、`immediately=true`、`inject=["@deepseek-ai/dsh-client-ui-conversation"]`。exports 的 `.`、`./client`、`./locale/*.json`、`./icon` 分别连到 index、client、同名 locale 和 icon.svg。files 含所有运行模块、patch、locale、icon 和两份文档。无安装脚本、构建步骤或新依赖。
- Host 采用命名导出 `apply(ctx, config)`，在 `ctx.inject(['webServer','deviceHub'], scope => …)` 内以 scope.effect 持有路由的 disposer，卸载或服务消失即撤销注册、失效内存凭据并停止新写。只用 Node 内置模块和包内相对导入。Client 经 `window.__ModuleLoader__.load` 的惰性 factory 取 `require('react')`，使用 slots、locale。禁止额外 React、CDN、跨包源码导入、iframe、挂载第二个根或修改外部 DOM。
- 用启动 Host 前显式设置的进程配置 `PF_ROUTE_MODELS_PATH` 作为唯一文件来源。必须是本机绝对规范路径、末段恰为 `models.json`，存在且为本用户单链接普通文件，父目录可信且可写。对目标及父链拒符号链接、穿越和替换，锁内再次核实 realpath、文件身份与权限，读时防跟链。逐测未配置、相对路径、非目标文件、缺失、父链或末端软链接、硬链接和权限不足，分别给安全码和修复提示，断言无文件副作用，不自动创建、不搜 cwd、HOME、profile 或主仓。换路径须重启隔离 Host。此处编辑的是指定 PF 文件，禁止直接读改活动 profile 的 package 或 patch。无插件设置保存功能。
- README 给出 C4 实际安装步骤、环境变量示例、如何进入已有会话、排序和三模式含义、撤回限制、停用和从插件管理器移除。提醒目录安装可能为链接，安装影响整个所选 profile，停用不撤销 PF 文件改动，任务级冻结链优先。DETAIL 作为随包运维说明，写错误码、备份权限与人工恢复、外部竞争、重新加载限制。两种 locale 均设 meta.title、meta.description，面板词典以 client.js 内嵌中英映射配合 ctx.locale.register 和 ctx.locale.bind 使用，注册随 effect 清理。无独立预览图，不声明 meta.detail，插件详情使用 README 回退。原创自包含 SVG ≤256 KiB，无脚本、外链和事件。
- 对 index.js、client.js、src 下两件逐件 `node --check`，断言 manifest、patch、导出、实际文件、语言键、图标及资源闭包一致。将分发件独立复制到私有域，再从该处导入 Host 与服务，证实没有仓外源码或原型依赖。隔离链路不可用时仍需做静态和独立模块检查，明确实际加载缺口。

### C2　纯路由与拒绝规则

node --test dsh-pf-route-config/test/routing.test.mjs 须 exit 0。纯函数按 PF parseModelsConfig 或等价全量规则校验原文和候选，逐测 builder、builder-strong、auditor、auditor-strong、reviewer、ops、planner 及 fixed/adaptive/weighted 转换。拒非法结构、危险键、非自有或未知引用、空白或重复别名、错误模式及越权角色。所有 auditor*/reviewer* 名称和这些角色映射的目标全链仅可用 readOnly===true 的 executor。只改目标 prefer/adaptive/strategy，以独立深比较证明其它值、扩展字段与顺序语义保留，拒绝无损性不明的输入。

固定导出 `inspectRoutes(text)` 与 `planRoute(text, change)`。输入 text 为严格 UTF-8 解码后的原始 JSON 字符串，change 恰为 `{profile,prefer,mode}`。成功前者给 `{ok:true,profiles,aliases}`，仅含七行的名称、可用性、当前有序别名、模式和候选别名的只读标记。缺少某核心项时标缺失禁选，不补建。后者给 `{ok:true,profile,before,after,nextText}`，before/after 仅含 prefer 与 mode，nextText 仅供 Host 内部。失败统一 `{ok:false,code}`，无候选结果、不抛至外层。不得执行 command、触发 IO、读环境或修改入参。

| mode | adaptive | strategy | 面板说明 |
|---|---|---|---|
| fixed | false | 删除 | 按 prefer 固定顺序 |
| adaptive | true | 删除 | 允许自适应排序 |
| weighted | true | weighted | 自适应加权首选，不编辑权重 |

原值 adaptive 缺省视作 fixed。按表逐测九种转换，同模式用改序测试。相同语义和顺序给 NO_CHANGE，禁发写凭据。只替换这三个自有字段，保留其它 profile、roles、retry、模型、执行器、备注、扩展及数组顺序。原始对象保留，禁止将 PF 解析投影或默认值写回。规范化为两空格缩进、末尾 LF，写前提示可能重排空白。用非规范原文和嵌套扩展比较去除三字段后的全树，再独立核三字段、重新解析和原始入参。不得静默丢失重复 JSON 键、精度或非法编码，无法无损处理则拒绝。

1. 完整校验 schemaVersion=1，非空 executors/models/profiles，command 非空字符串数组，promptVia、receiptVia 与占位符互斥、timeoutMs、agent、readOnly、model、tier、adaptive、strategy、roles、retry 等按 M 规则。每个引用限自有已声明键。验证全量旧值与新值，含未编辑和非核心 profile。对照 PF 的正反向量，明确附加拒绝。禁止把运行时 PF 仓库作为依赖。
2. change 只收普通数据对象、稠密数组、精确枚举，无补值或强转。逐测 null、错类型、稀疏、访问器、继承补值、多字段、危险键 __proto__/constructor/prototype、无效 JSON、空表、未知 profile、未知 executor、非法 retry、错误策略组合。prefer 为有序非空数组，每项为无首尾空白的非空已知别名且唯一。空项、重复、未知、隐藏坏项一律拒绝。
3. 以不区分大小写的 auditor 或 reviewer 前缀识别受限 profile 及 roles 的角色键，映射目标即使叫 builder 也受限。逐个检查所有候选，含末位备用和非核心后缀。只有 executor.readOnly 严格为 true 才可用，缺省、false、字符串、别名伪装均拒绝。测合法受限组、首位合法末位可写、隐式同名、显式映射和正常非受限写执行器。只校验声明，不能据此保证外部命令实际沙箱。
4. 合成夹具含七项、额外 profile、至少两只读别名和一可写别名、合成不可执行命令、混合大小写的受限角色前缀用例及未知嵌套字段。固定例以 builder 的 [roA,writeB] fixed 改为 [writeB,roA] weighted，验证上述表与保留项。auditor 的 [roA,writeB] 必拒。逐个负例断言固定码，如 INVALID_CONFIG、INVALID_CHANGE、UNKNOWN_ALIAS、READ_ONLY_REQUIRED，并核零写、无泄漏。

### C3　Host 授权、原子替换与撤回

node --test dsh-pf-route-config/test/service.test.mjs 须 exit 0。唯一 Host 服务仅经已鉴权且活跃的同源 Web 用户面板申请写权限，模型无写入口、无令牌。实测无写预览和取消、绑定与一次消费、120 秒到期、跨调用者拒绝、并发单胜、锁内复核 SHA-256、0600 原字节备份及同目录临时文件、fsync/rename/回读。故障注入证明替换前不改、替换后校验失败安全恢复或冲突停写。显式回滚须再确认并核本次写入和备份，两方向防重放、防覆盖后来写入，审计与错误无泄漏。

#### 接口和信任边界

选用现有 DSH Web 传输。依据 `dsh-host-webserver/src/index.ts` 的 WebRoute、register、getOrigin，`dsh-client-connection/README.md` 的 admission 和 `dsh-device-hub/src/index.ts` 的 lookup、hasPresence。由 `scope.webServer.register` 注册一条 `kind="exact"`、`path="/pf-route-config/v1"`、`auth="required"` 的 handler(req,res,peer)，只接受同源 POST JSON。禁用 resource 处理 POST，不开第二个端口。Client 用同源相对 URL、浏览器同源凭据、no-store、禁止重定向。不向 URL、聊天、命令事件或持久存储放凭据。

- 限 WebServer.host 为 127.0.0.1 和本机回环连接。Host 与 Origin 必须匹配 getOrigin() 的实际 authority 和 origin，要求 Sec-Fetch-Site 为 same-origin，拒跨域、缺头、额外查询、非 JSON 和超 16 KiB 请求，不开放 CORS。只信 DSH 传入的有效 peer，要求 principal.kind 为 owner、interactions 为 answer、signal 未中止、deviceHub.lookup(peer) 有绑定且 hasPresence(peer) 为真。锁内提交前再核。未就绪拒绝，不能用自报身份、Origin、isTrusted 或布尔 confirm 单独授权。禁止按用户输入选择文件、备份或函数。用独立于网络的 handler 级用例逐测上述准入条件和非法请求体，断言拒绝时未调用提交逻辑。
- `src/service.js` 导出 `createRouteService({modelsPath,now,io})`，modelsPath 仅由 Host 提供，now 为毫秒单调时钟，io 为文件操作适配器，后二者可省略用生产默认值，仅模块测试注入。返回 `handle(actor,request)` 与 `dispose()`。actor 由 Host 在通过上述检查后构造，含实际 peer 和可复核其活性的闭包。HTTP 层只做准入、限长、精确解码及结果投影。服务按下表分派，每种操作一份逻辑，禁止任意方法调用。未预期异常转稳定安全码，成功返回 200，未授权或不可信返回 401/403，格式错误 400，锁、过期或冲突 409，IO 失败 500，未就绪 503。HTTP 非成功、超时、断连或非预期响应不得呈现为成功。
- 每个面板挂载时在内存创建随机 128 位 panelId（32 位小写 hex），切会话重建。请求仅含 op、panelId 和下表增列的键，禁止多余字段。响应仅为 `{ok:true,...}` 或 `{ok:false,code}`，禁止完整配置、命令、备注、绝对路径、密钥、堆栈和原始异常。所有响应 no-store。只在授权的预览响应中返回相应短期 token。令牌不进 DOM、日志或证据。

| op | 增补参数 | 成功结果和副作用 |
|---|---|---|
| status | 无 | profiles、aliases、可撤回时的 changeId。仅读 |
| preview | change | profile、before、after、baseHash、nextHash、token、ttlMs。只缓存本次候选 |
| cancel | token | cancelled=true。注销预览或撤回确认，零磁盘写入 |
| apply | token | 仅消费保存预览。回读成功后给 changeId、hash |
| previewRollback | changeId | 校验本次记录和备份，给反向差异、baseHash、nextHash、新 token、ttlMs，零磁盘写入 |
| rollback | token | 仅消费撤回预览。返回 restored=true、hash，注销可撤回记录 |

不注册任何模型工具、MCP、通用命令或可被代理调用的写服务。只读 status 和 preview 也仅供面板，禁止将带 token 的预览复用于模型。检查注册表与对外导出，核工具面不存在发令牌、授权、应用或回滚途径。模拟无身份、API peer 无浏览器 presence、非 owner、已撤销、伪造来源、跨 panel 和错操作，均不得写。可信边界是受信 DSH Host 和同源 Web 客户端。浏览器 presence 不能单独证明物理点击，无法防被接管的已认证同源页面。不得宣称能鉴别人类或抵御恶意宿主插件。若隔离组成无法区分普通调用者与允许的浏览器，禁写并记录阻断。

#### 事务与强制反例

1. Host 以安全随机源生成 32 字节不透明 token。令牌只留内存摘要，同时绑定 peer、panelId、规范文件身份、操作、差异、候选字节、原文和候选 SHA-256、到期时刻。每面板最多一个未决预览，新预览替换旧预览。有效区间为签发起 [0,120000) ms，取消、过期、失去身份、卸载或重启后失效。对合法持有者，第一次提交尝试在任何异步写步骤前原子取走令牌，失败也须重预览。锁内再检查期限。测 119999 与 120000、取消、错误种类、篡参、同令牌双击、串面板和失败后重放。失效或重放返回 TOKEN_INVALID，能判定到期则 TOKEN_EXPIRED。主动清理过期项并限制未决记录总量。
2. 对规范路径用同目录独占锁文件（wx，0600，空内容或随机占位），进程内外共用。占用即 BUSY，不抢锁，不按时间删除别人的锁。锁内重新读取原始字节、校验身份及 SHA-256，相同语义但空白已改也返回 STALE。重做 C2 校验和候选摘要核对。提交前最后一次核身份、原 hash 和授权。实测双实例同文件并发、不同令牌同基线、预设锁、独立路径及预览后外改。断言至多一胜，另一方 BUSY 或 STALE，重放不得新增备份。
3. 在可信同目录随机独占创建 0600 备份与临时文件。先写完整原字节备份、fsync、关闭、核摘要并同步目录，再写候选、fsync、关闭、原子 rename 到目标、同步目录、回读核字节摘要与解析。目标替换后 0600。finally 仅清理由本人创建且身份仍匹配的临时文件及锁，绝不删他人占位。保留最近写入的可核备份，记录保留和人工清理规则。测试核 mode、原字节、操作顺序和残留。审计限操作、摘要、目标 profile、结果码与时间，不记配置、路径、命令、凭据或原始请求。
4. 分别在备份、临时写、同步、rename 前及 rename 后的目录同步、回读和解析处注入故障。替换前失败要求原文件逐字节不变。替换后失败先独立确认目标仍是本次候选且备份完整，走相同临时写、同步、替换、回读流程恢复原字节，返回失败码 RESTORED_AFTER_FAILURE，禁止报保存成功。若目标已变、无法确认归属或恢复失败，禁止盲写，保留备份并报 RECOVERY_REQUIRED，禁后续写并转人工。分别测可恢复、后来者改写及恢复本身失败。
5. 最近一次成功记录由 Host 按路径保留本进程内的 changeId、发起 peer、前后 hash、写入文件身份与备份定位。changeId 为随机记录标识，本身无写权限。撤回预览和确认均核同一 peer、最新记录、目标身份和写后 SHA-256、备份原 hash。换令牌再确认，锁内执行同等保护和失败恢复。撤回替换前还需暂存当前写后原字节以供撤回失败时恢复，不能破坏初始备份。实测回滚后与最初字节全等，拒绝旧记录、二次回滚、伪造 id、备份损坏、外部编辑或替换及重启后的请求。仅合作写者遵守此锁，最后比对至 rename 仍有外部竞态，普通 rename 不提供跨写者 CAS。提示用户关闭其它编辑器并独占操作，禁止宣称消除崩溃和外写风险。

### C4　真实隔离 Web 闭环与体验

仅在全新私有 HOME、DSH_HOME、独立 web profile、loopback 和合成副本上按任务书 C4 实装实测。记录 application、warnings、真实会话 conversation.input.dock 的 React 面板、Host 结果与独立文件摘要。须见预览、取消零写、再次预览后明确确认、重放拒绝、显式回滚字节复原，核中英、明暗、键盘、风险反馈、宿主无崩溃及卸载清场。留脱敏实页证据和日志。无宿主、可信接口、页面控制或缺环节即标 BLOCKED 或 DONE_WITH_UNVERIFIED，C4 不得通过，禁用静态 spec、模拟页或单测替代。

**准备。** 由 lead 给出此前不存在的仓外运行根 R、绝对路径的同版启动器、可控的隔离 Web 页面及离线运行条件。按白名单清空继承环境，令 HOME、TMPDIR、DSH_HOME、DSH_AGENTS_HOME、FLOW_HOME、缓存及工作目录分别位于 R 下的新私有目录，清除继承的 profile、密钥、代理、模型和供应商配置。不要复制个人目录或查找登录令牌。仅允许 loopback，禁止外发、接入既有用户会话、模型调用或聊天提交。无安全隔离条件即停该步骤。下面的 DSH_BIN 是经核实的同版 CLI 可执行文件。若用本地 ASAR，则将命令首项换为 `env ELECTRON_RUN_AS_NODE=1 "$ELECTRON_BIN" "$DSH_CLI_JS"`，并将脚本中 DSH_BIN 的必填检查相应换成两个变量的检查，DSH_CLI_JS 为该安装的 `@deepseek-ai/dsh/lib/bin.js`。只在独立测试进程设置环境，不改系统或用户环境。

```sh
# B 已指向独立复制的分发目录，SOURCE 指向获签施工副本根
set -eu
: "${R:?}" "${B:?}" "${SOURCE:?}" "${DSH_BIN:?}"
umask 077
mkdir "$R/target"
cp "$SOURCE/dsh-pf-route-config/test/fixtures/routes.json" "$R/target/models.json"
export PF_ROUTE_MODELS_PATH="$R/target/models.json"
"$DSH_BIN" --profile pf-route-config-01 --from-default-profile web --no-open --host 127.0.0.1 --port 0
```

确认目标和 profile 均此前不存在才执行，检查运行根与 cwd。仅首次使用 `--from-default-profile web`，它会替换同名 profile。重启必须去掉该参数。按私有宿主就绪结果进入其受控页面。禁止把带认证信息的 URL 或 cookie 抄入记录。核 PID、绑定地址与端口，等待就绪最多 60 秒，未就绪先清场并报告。通过该隔离实例的 **Plugins → Add plugin** 选择 B 的绝对目录，或使用明确绑定到该实例的 `plugin_manager`，参数为 `action=install_bundle`、`target=B 的实际绝对路径`。不得使用当前连接的真实实例、手写 profile、在 profile 跑包管理器或批准构建脚本。仅离线可完成时继续。

**观察。** 记录实际安装结果、application 与 warnings 或管理面板对应原文、版本、包行、启用态及失败原因。failed、overridden、pending、restart-required、already-installed 分别处理，不能推断已加载。若要求重启，仅在同一隔离域按原配置重启再查。进入不发消息的新空会话，核实际生效、注册和宿主控制台，若没有无消息可用的会话就报阻断。若有隔离 Inspect，核 Client Slots.listSubTree 及对应 props。对照 `dsh-client-ui-conversation/src/client/apply.ts` 和 `contract/slots.ts`，采用 `ctx.slots.inject('conversation.input.dock', …)` 内 `ctx.slots.register({name:'conversation.input.dock',id:'pf-route-config',order:5}, Panel)`，session 范围、列表、输入卡片上方，内联展开。此处区别于装饰模板的 composer 下方槽位。

**实页动作与读数。** 每步用真实控件及浏览器可访问树或页面截图，并附独立磁盘读数和 Host 脱敏结果。用 `shasum -a 256 "$PF_ROUTE_MODELS_PATH"` 核每一步的 H，用 `cmp "$SOURCE/dsh-pf-route-config/test/fixtures/routes.json" "$PF_ROUTE_MODELS_PATH"` 核同异，记录退出码和摘要，不抄配置。将脱敏页面快照直接存进 checks.txt，含实际角色、控件名称、值、禁用态、可见反馈及操作顺序。若改用截图，将脱敏原图字节以内联 base64 及摘要存入同一证据文件。禁另加仓内截图路径。

| 步骤 | 必须观察到 |
|---|---|
| 进入“模型路由” | 七项选择、当前模式和顺序、受限提示。切换、增删和键盘上移下移只改草稿，初始 H0 |
| 预览 C2 固定例 | 显示前后 profile、模式、完整有序别名、格式重排和路径作用范围提示。H0，未创建备份。改草稿使旧确认失效 |
| 取消 | 回到未提交态，H0，cmp=0，无备份。取消后的旧确认不可用 |
| 再预览并点击“确认应用” | 仅此点击提交，等待中禁重复。成功 H1 等于 nextHash 且异于 H0，cmp=1，重新读取显示新值，只有一次有效写入 |
| 拒绝重复 | 页面双击只产生一次成功。另在同一隔离浏览器测试控制内，对已消费请求只在内存重放一次，Host 明确拒绝，仍为 H1，备份计数不增。不得为测试加入生产后门、输出 token 或另发新写授权 |
| “撤回上次更改” | 预览反向差异，可取消且 H1 不变。重新预览并明确点击“确认撤回”，回读 H0、cmp=0，刷新仍见原值，重复撤回不可用 |
| 退出 | 检查停用和卸载后路由、控件与监听释放，宿主及输入区仍正常。还原测试状态，终止自有进程，记录 PID、退出、端口关闭和残留 |

面板只在用户显式激活相应按钮时提交，校验可信事件，键盘等价。挂载、effect、回车发送、刷新、超时和收到旧响应均不得触发保存或自动重试。状态不明先重读，提示冲突、过期、备份恢复或人工处理。切换会话或卸载清除本地预览并尽力撤销，忽略过时响应。沿用 ctx.locale、--dsw-alias-* 主题、明确标签、可见焦点、键盘顺序、Escape 取消、状态播报和错误反馈。自查入口可发现、明暗、窄屏不遮输入、双语元数据与图标、主流程和风险提示。记录实际观察与修正后复查，不启动其他代理。

若 WebServer、Device Hub、受信面板通路、离线安装或浏览器控制不可用，停止缺失环节，保留安全可复用的纯逻辑、服务和已完成的检查。给出最后真实观察、阻断码、未跑步骤和影响。不得启用匿名后备、直写、模拟 DOM、静态图或另起个人浏览器补证。明确区分未接线、已装未生效、已加载未实测和真实闭环。

### C5　证据、差异与交付

node --test dsh-pf-route-config/test/*.test.mjs 记录真实先红、同命令后绿和复跑。npm run typecheck、npm test、npm run docs:check 逐项实录。按 S 核仅 18 件新增、四项 doc_impact、证据索引与 SHA-256、零越界及十节回执。运行 node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md --base="$SETUP_OID" --json，要求 exit 0、无错误，回执自列 CR-12 警告原样交 lead 裁定。红项、跳过、缺证或未验必须逐项披露，不得以表单通过替代产品验收。

**先红，后绿。** 先写独立期望和最小可导入接口，跑下列定向总命令。至少捕获一项真实业务断言失败，例如可写备用被错误接受。保留测试名、期望、实得、命令、运行顺序和退出码。缺模块、语法错误、强制失败和篡改正确实现不算首红。补实现后同命令跑两次，均须 exit 0、非零用例、无跳过和待办，再逐文件核数。保留中间失败，缺红据实标缺，不倒造。全部命令在施工副本根运行，逐条取退出码，不因前一条失败吞掉其余安全检查。

```sh
node --test dsh-pf-route-config/test/*.test.mjs
node --test dsh-pf-route-config/test/bundle.test.mjs
node --test dsh-pf-route-config/test/routing.test.mjs
node --test dsh-pf-route-config/test/service.test.mjs
npm run typecheck
npm test
npm run docs:check
```

全量 npm test 对应 tests/*.test.ts。typecheck 和全量测试不能替代新增 JS 定向测试，docs:check 仅查版本等不变量。使用已有只读依赖和临时缓存。缺依赖、运行域不允许某项或命令可能越界时不安装、不扩权，记录缺口。自动检查、隔离安装与实页动作各自给结论。

1. checks.txt 按 C1–C5 标记证据段。记 S 和树、版本、相对工作根、起止时间、实际命令、退出码、红绿原始断言与汇总、负例、Host 状态、页面快照、磁盘读数、UX 自查、清场和失败。原始输出先脱敏并标出删减类型，禁止输出配置原文、路径隐私、token、凭据、聊天或真实会话。以合成敏感哨兵核响应、审计、错误、控制台及证据无泄漏。核仅回环、未提交消息、无供应商操作、无真实 profile 读写，说明观察边界。
2. manifest.json 记 task、S、树、环境版本、每项结论与 checks.txt 行段、未验、doc_impact 和实际路径用途。按允许列表核齐 15 件产品和测试文件及 checks.txt 的字节数与 SHA-256，逐件以 `wc -c` 与 `shasum -a 256` 复算。manifest 自身和回执只列路径，manifest 摘要进回执。后续差异、最终 check-return 原件由隔离外层捕获，不回填上游文件。上游变动即重算下游。若中止，列实有及缺失，不得虚列文件。
3. 回执写好后按下列命令核验。HEAD 仍须等于完整 S。以 diff、status、未跟踪和忽略项前后清单并集比对，只能出现 18 件指定新增，任何删除、改名、既有文件变化、额外暂存或隐藏写入均须报错。检查临时域边界、进程残留与所有审计输出。缺件时如实给不通过，禁止为消除报错修改 setup 或扩大白名单。

```sh
git rev-parse HEAD
git -c core.quotePath=false diff --name-status "$SETUP_OID" --
git -c core.quotePath=false status --porcelain=v1 -uall
git -c core.quotePath=false ls-files --others --exclude-standard
git -c core.quotePath=false ls-files --others --ignored --exclude-standard
node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTE-CONFIG-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md --base="$SETUP_OID" --json
```

回执逐项写实后再查最终版。当前规则从 actual 集排除回执自身，完整自列时可能仅余该路径的一条 CR-12 warning，照录原文、级别与退出码，交 lead 裁定，不删项消警。DOC-01 只比对声明和回执，不能取代真实差异。任一额外警告、非零退出或证据不一致均须保留并报告。check-return 不构成独审、gate 或安装授权。

## Document impact

- `dsh-pf-route-config/README.md`
- `dsh-pf-route-config/docs/DETAIL.md`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-01/checks.txt`
- `docs/engineering/evidence/PF-ROUTE-CONFIG-01/manifest.json`

同步用户安装说明、配置与恢复细则、检查原始记录和证据清单。四项逐一对照实际新增与回执。回执自身单列，包书属 setup，既有仓库文档不改。

## Experience

### Search record

2026-12-21 08:06 CST，lead 在只读隔离准备仓 ROOT/prep/repo（M=42f38c527f0478f63057d18f78b3bfbbf3ecdc44）完成三源只读 lookup，完整 stdout/stderr 与退出码见 ROOT/lead/lessons-builder-*.json/stderr，均 exit 0。主查 --role=builder --limit=20 --json JSON sha256 fdea7fb1377fd2c3ec6478d0cae47b4dc9d0e007c248521fa18b0a75e895c81f：operator state=ok 共 7 条，project 无命中，kit state=unavailable（通用经验目录不存在），未检索，不能写成无匹配。补查 --tag=配置 --tag=回执 JSON sha256 27b9fd535a240f1b9cd81f82857d4ec7a1a9da5ea2d7de7f56f26c1589787853，命中 OP-006(operator; tag 回执) 与 L-002(project; tag 回执)；第三查 --tag=配置 --tag=测试 --tag=权限 JSON 与主查同摘要且零命中。两条命中选择性注入，无拒绝项；lead 只在作者副本注入，Astra 原件未改，无新增 accepted 经验，不写账本，不改变作者归属。

### Selected experience

- **OP-006（operator，命中标签“回执”）**：把 doc_impact.update 四项、实际 S 后新增、回执逐行路径和 manifest 对账，防止漏列、虚报或把 setup 与仓外运行物算作施工。
- **L-002（project，命中标签“回执”）**：采用 unknown/fail-closed 与正反测试锁住会红/不会红；本片不改 PF 共享判据或 warning，不声称该插件已接共享纯函数。

### Rejected

无。本次仅命中 OP-006 与 L-002，两条均按各自边界选择性采纳；kit 不可用仅为未检索，不是无匹配。

由 lead 在派单提示中提醒交回采用、未采用理由与新增情况；未来 builder 逐项写 adopted（ID、来源、做法、结果与证据）、not adopted（ID 与理由）、new（新增或明确无新增）。新增经验仅作提案，六字段原样使用下列格式，不增 GEN 文件、不写账本、不改 docs/kit。

- 触发信号: …
- 一句话结论: …
- 证据: …
- 适用范围: …
- 失效条件: …
- 复核日期: …

## 回执要求

仅未来 builder 写 `docs/engineering/tasks/交付-PF-ROUTE-CONFIG-01.md`。front matter 有非空 title、doc_type、status、owner（builder）、last_verified（实查日期）、verified_against（完整 S）。阻断用 BLOCKED，有实质未验用 DONE_WITH_UNVERIFIED，禁报 DONE、ACCEPTED 或 MERGED。使用下列十个原样二级标题。

1. `## 一句话结果`　给出隔离结论与最后到达步骤。
2. `## 变更文件`　每行一个反引号包围的实际仓内相对路径，含回执自身，不列 setup 或目录。
3. `## 逐条判据结论`　C1 至 C5 分列证据、结论和差距。
4. `## 验证证据`　按时间写先红、后绿、实页证据、命令、退出码、关键输出、清单摘要、与 S 的差异及 check-return。
5. `## 未验证`　列出未覆盖环境、真实安装、供应商、竞态、独审及缺证。
6. `## 自决记录`　每行一个决定，说明理由及影响。
7. `## 需要人工复核`　列出例外、风险和需复核处。
8. `## 需要决定`　按下节结构逐项填写。
9. `## 经验系统交付检查`　对注入项逐个写来源、采纳或未采纳及理由，再写新增情况。
10. `## 本次发现`　无新增写“无新增”。有则分别用触发信号、一句话结论、证据、适用范围、失效条件、复核日期六行，每行采用 `- 字段: 值`。通用提案报 lead 另处置，不新增 GEN 文件或写账本。

## 需要决定

当前由 lead 裁定独立 Web 插件例外、三源注入、执行器与 S。实际 profile 安装和启用另由用户决定。未来回执无待决写“无”，有则每项依次写六行 `- needs: `、`- blocking: `、`- question: `、`- options: `、`- recommendation: `、`- consequence: `，各有实值，needs 限 user、lead、astra，blocking 限 true 或 false。其它可空节写“无”。交接仅报回执路径、实际变更和未验项。
