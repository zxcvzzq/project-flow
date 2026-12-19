# C5 — 唯一布局、先排后发、幂等、撤回与故障补偿

本文件是 builder 自检证据。核心为 `src/core/fixed-layout-init.ts` 的 `initializeFixedLayout`、`previewFixedLayoutInit`、`rollbackFixedLayout` 及私有 change 记录；六例在 `tests/fixed-layout-init.test.ts:1503–1993`。初版 F attempt 25 定向 29/29、attempt 29 全量 1252/1252 exit 0（历史）；F1 未改事务/补偿逻辑，新增 commonDir-L 绑定拒绝在 observe 前零写，最终 attempt 33 定向 33/33、attempt 36 全量 1256/1256 exit 0；阶段注入只用于失败模拟，正常应用仍走真实双树 Git 与私有测试适配器的真实文件操作。

## 计划、先排除后发布、复读与幂等

- `previewFixedLayoutInit` 只 observe 并返回 `planned`、规范元数据 SHA-256，`change=null`、零写、全树快照不变。只有 `initializeFixedLayout` 发布；凭据、操作、根与对象身份都在写前检查。
- 成功步骤严格有序：`observe → exclude:stage → exclude:sync → exclude:publish → exclude:verify → layout:mkdir → layout:stage → layout:sync → layout:publish → layout:readback → layout:verify-exclude → layout:final-check`（序号 1–12，全 ok）。调用轨迹确认先 publishExclude，随后两树 checkIgnore 命中；后建 `.pf`、stage、publish、readLayout、最后再观察。
- 应用中不出现第二个 `.pf`：`mkdir` 新目录 0700，布局单次以临时文件 + 硬链接发布，权限 0600、nlink 1、非链接普通文件；发布后复读与本次规范 `encodeFixedLayoutMetadata(binding)`+LF 逐字节相等。`change` 冻结，kind `fixed-layout-init-change`、workspaceRoot、metadataSha256、excludeChanged、createdPfDirectory=true、layoutCreated=true、不可变步骤轨迹。
- 成功结果的首个快照差异恰为主树实际 `info/exclude`、主树 `.pf`、主树 `.pf/layout.json`（缺 exclude 时为新建 0600；已有则保留原模式/原字节加规则），链接树、两者 Git 管理数据、隔离环境、旧件与哨兵不变。从主树与真实 linked 子树起点都应用同一个 main 布局并能用本次记录恢复基准。
- 紧接第二次初始化返回 `unchanged`、metadataSha256 同值、change=null、仅 observe；适配器写入计数不变且全树快照零差异。伪造的 spread change 副本被 `CHANGE_RECORD_REQUIRED` 拒绝；缺 `rollback` action 的能力以 `CAPABILITY_ACTION_DENIED` 拒绝，均零写零差异。

## 撤回仅凭本次记录；失败现场保留

- 成功 apply 后凭同一 issued change 撤回：`rollback:remove-layout → rollback:remove-pf-dir → rollback:restore-exclude → rollback:verify`，最终回到 apply 前完整基准（include 原字节/模式或不存在，`.pf` 不在）。撤回前先 observe 并核对整份 post-image：排除字节/模式、布局 bytes/mode/nlink，以及 issue 时 linked 树 baseline。
- 篡改后的记录/错误 capability 在 observe 前拒绝。成功消费后的 change 再撤回为 `ROLLBACK_ALREADY_CONSUMED`；失败后的撤回报 `recovery_required` 并令内部记录不可再次使用，重试返回 `ROLLBACK_NOT_AVAILABLE`、steps=[]、`io.calls` 不增加，既不覆盖也不强删或自动再试。
- 显式撤回失败覆盖 `rollback:remove-layout`、`rollback:remove-pf-dir`、`rollback:restore-exclude` 三点：结果 `recovery_required`、原失败 stage 在 reason，differences `rollback did not complete; manual recovery is required`；已做阶段不回滚、剩余布局/规则是否存在与步骤一致；保留现场。
- 撤回后核验证据不符得到 `RESTORE_MISMATCH`/`rollback:verify`；post-image observe 失败得到 `EFFECT_FAILED`/`rollback:observe`、steps=[]、零文件改动；两者都 `recovery_required` 且不能二次使用记录。三类真实漂移（布局字节被改、exclude 被追加、linked 树出现 `.pf`）在删除前以 `STATE_DRIFT`/`rollback:precheck` 拒绝，差异指明哪个 post-image 不符，steps=[]、保留被改文件，重试调用计数不变。

## 逐阶段故障、逆序补偿与恢复要求

- 11 个应用阶段每个单独注入一次失败（exclude stage/sync/publish/verify；layout mkdir/stage/sync/publish/readback/verify-exclude/final-check）。全部返回 `rolled_back`，保留原 `EFFECT_FAILED` 与失败 stage/reason 供诊断，change=null、metadataSha256 保留，steps 后的补偿轨迹与已发布资产对应（删除已发布 layout/pf、丢弃本次未发布临时件、恢复或丢弃 exclude），最终全树快照与起始相等、无规则/`.pf` 残留。
- 失败补偿不完整或发现外来物时返回 `recovery_required`：`.pf` 多出 foreign.txt；出现无本次 handle 的布局临时件（已有 handle 的两件都保留）；layout 临时丢弃再失败；exclude 临时丢弃再失败；已发布 exclude 还原失败；失败后 observe 失败。分别保留外来文件、未归属 temp、owned temp、exclude temp/规则现场；报告具体 differences 或 `compensation did not complete; manual recovery is required` 或 `post-failure observation failed`。未声称自动清理这些现场。
- 任意失败/漂移结果为 `recovery_required` 的用例均调用 keep，不 approve 清理；最终保留的 15 个 X 即这些有意保留的恢复或拒绝现场（无敏感内容，只含合成标识）。其余成功/纯拒绝/纯补偿成功夹具在断言成功后安全清理；P 仍在显式 B 下，交付仓/V 从未作为 X。

## 局限

运行是单进程、单写者、私有合成夹具；注入点和钩子位于私有适配器，不证明真实多点恶意并发、断电/内核崩溃后的持久性、跨文件系统或正式入口的自动恢复。没有真实迁移、CLI/MCP 接线、E1 或后续阶段。

## F1 返修核对

F1 只收紧 root/commonDir 绑定的别名与重叠检查：新增 `:2425` 例证明 preview/init 在 commonDir=L、L/.git 或 X 时都在 `io.observe` 前 `refused/INVALID_BINDING/binding`，零 I/O、steps=[]、零写、无快照差异。既有 preview/apply/idempotence/逐阶段补偿/失败现场断言未放宽，最终字节在 attempt 33、36 exit 0。
