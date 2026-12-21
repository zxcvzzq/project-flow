---
title: PF-E1-OWNER-REASON-02 交付记录
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: 44a59f8a50eb516b3130427124adca394d88c8b2
---

# PF-E1-OWNER-REASON-02

## 一句话结果

attempt02 由外部 Codex CLI 的 gpt-6.2-sol（high）按授权接手。合成 owner record 的 Row3 以 LIMIT → ENCODING → VERSION → FORMAT 选择已拒绝输入的首因，实际 seal 双层透传已复验，候选交 lead 冻结和独审。

## 变更文件

`src/core/e1-owner-record.ts`
`tests/e1-owner-reason-02.test.ts`
`docs/engineering/evidence/PF-E1-OWNER-REASON-02/checks.txt`
`docs/engineering/evidence/PF-E1-OWNER-REASON-02/manifest.json`
`docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md`

## 逐条判据结论

| 判据 | 施工结论 | 实测证据 |
|---|---|---|
| C1 | 同侧独立可证限额胜编码，规范未知版本胜其余格式，跨侧沿用同一排序。 | checks §C1，4/4。空事件、decisionSeq=0、BOM、坏字节、词法早退、负数和 M+1、残缺数字与重复/别名 version。 |
| C2 | 两侧展开各自全部版本与变体，合成结果四字段按格深比。 | checks §C2，5/5。快照 360 格、请求 288 格及跨侧 16 格，另含单错、高行与边界对照。 |
| C3 | 公开接受路径、非 Row3 行的判断和输出常量保留原行为。 | checks §C3，4/4。覆盖合成发放、变更和撤销时间窗、SUPERSEDED、旧锚、高行优先、Row5 逐事件顺序及实际 seal 调用的 LIMIT 与 VERSION。 |
| C4 | 诊断只接触已采样字节或原始字符串，限额先截断，扫描最多四层容器。 | checks §C4，2/2。Proxy、访问器、装箱、循环、共享/可伸缩/分离缓冲、错误及带偏移视图，零钩子、泄漏、输入变异或结果共享污染。旧静态及运行时门禁随五套 E1 全跑。 |
| C5 | 同字节测试在 S 隔离原核上行为失败、在候选上连续两轮全绿；文档、基线、五路径和原始证据完成对账。 | checks §C5 和 manifest。最终 check-return 0 error，CR-12 自列 warning 交 lead。 |

## 验证证据

- 先红（exit 1）`node --test tests/e1-owner-reason-02.test.ts`，从完整 S 导出原核和依赖到私有临时副本，复制候选的最终测试字节。15 个测试中 6 过 9 败，9 个均为 `ERR_ASSERTION`。快照 version=2 + events=[]、请求 version=2 + decisionSeq=0 均实得 `{outcome:"invalid",reason:"VERSION",fixtureOnly:true,releaseAuthorized:false}`，均期望同形状的 `LIMIT`。原核、冻结测试、原始 stdout、空 stderr 和退出文件逐块封存在 checks。
- 继承候选对同字节最终测试亦为 exit 1，14 过 1 败，`-1oops` 得 LIMIT，期望 FORMAT；补齐原始 token 定界确认，并允许从边界清楚的坏串或残缺指数后继续定位其它字段。
- 后绿（exit 0，连续两轮）`node --test tests/e1-owner-reason-02.test.ts`，每轮 15/15，0 失败、跳过或取消。checks 保留两轮原始流和候选源码及同一测试的长度、SHA-256。
- `node --test --test-name-pattern='^C1 ' tests/e1-owner-reason-02.test.ts` 4/4；以同命令分别替换 C2、C3、C4，得 5/5、4/4、2/2，各 exit 0。
- `node --test tests/e1-owner-record.test.ts tests/e1-originals.test.ts tests/e1-projection.test.ts tests/e1-preflight.test.ts tests/e1-owner-seal.test.ts` exit 0，344/344，0 跳过。 `npm run typecheck` exit 0（tsc --noEmit）。 `npm run docs:check` exit 0（启动包 v4.6、工具 0.1.0）。
- `git rev-parse HEAD` 为完整 S；`git diff --check 44a59f8a50eb516b3130427124adca394d88c8b2` exit 0。结合 tracked diff、索引、完整状态及新增文件普通文件/0644/LF/尾部空白核验，一改四增。忽略项为预置 node_modules。源码影响限于 Row3 首因及 seal 的现有透传。任务包 doc_impact 三项均逐条列明，DOC-01 无 finding。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-OWNER-REASON-02.task.json --receipt=docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md --base=44a59f8a50eb516b3130427124adca394d88c8b2 --json` exit 0，0 errors、1 warning。CR-12 自列原文为 `` declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md` ``。比较器从实际集合排除本回执，DOC-01 仍要求列出。
- manifest 定稿 22749 字节，SHA-256 `4faec2be39639363b931b5987e5cf75e81098240f345fafae66fe3258bebd1b1`。定稿终检的原始 stdout、stderr、退出与五件指纹另存私有 `impl/tmp/reason-attempt02.6LJIIw` 下的 final-* 文件，供 lead 对照冻结。checks 保留初检原始记录。

## 未验证

真实身份、原件来源、权限、可信时钟、协同回滚与历史全局最新、真实撤销和双席、业务入口与生产接线、C6/B4、发布授权、全仓 npm test、正式 gate 和独立审计均未执行或未建立证据。当前结论基于所列合成向量和 Node 24.14.1 环境，其他平台未跑。

## 自决记录

- 用 S 归档做隔离重放 / 最终测试补齐数字边界回归，旧原始日志所对版本不足以替代重放 / 保持 HEAD、索引及继承日志原样，保留新 RED 与两轮 GREEN。
- 拒绝分支重新确认 LIMIT / 严格解析曾对残缺数值前缀早退，可靠高位事实可以出现在已定界坏字段之后 / 诊断仅返回原因，接受分支仍由原严格验证构造。
- 将最终回执校验原始流另存私有目录 / 回执记录 manifest 哈希，manifest 记录 checks 哈希 / 保留可核验的单向摘要和冻结后五件指纹。

## 需要人工复核

- 审查畸形输入的独立可判边界、扫描深度和原采样界限、seal 两层透传与原门禁。
- 解码 checks 原始块并复算，按 S 原核和冻结测试重放，两轮 GREEN 对比候选指纹。
- 核定 CR-12 自列 warning，冻结候选并安排独立审计。

## 需要决定

- needs: lead
- blocking: false
- question: 如何裁定 check-return 的 CR-12 回执自列告警？
- options: 记录为本片已知告警，或另行审查工具的回执排除规则。
- recommendation: 以五路径终检及 DOC-01 为准，记录本片告警归因。
- consequence: 回执继续列明自身，便于核对五件写集；独审和正式验收仍由 lead 裁定。

## 经验系统交付检查

- adopted OP-006（operator）逐项对账 doc_impact、回执、实际状态和 manifest。五件与三项文档要求均齐，证据在 checks §C5。
- adopted L-002（project，部分采纳）用 fail-closed、unknown 与正反用例锁定三类 outcome，保留旧门禁。证据在 checks §C2–C4 和 old-e1。
- not adopted OP-001，外部共享状态和脱敏治理不适用于内存诊断。
- not adopted L-001，无跨入口新增共享判据。
- not adopted OP-002，无新增非阻断 warning 或其消费格式。
- new 无新增。签发版记录 operator ok、project 有命中、kit unavailable。

## 本次发现

无新增
