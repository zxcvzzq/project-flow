# PF-LAYOUT-01 / C1 — 固定布局合同与逐行登记

观察对象：`docs/engineering/plans/PF-FIXED-LAYOUT.md`（332 行，66,437 字节，SHA-256 `7b099ee1a0413ec33fad512686ea090ee085dfa876b01bcc26f856635301e7b4`）与 `src/core/fixed-layout.ts`。执行者：DSH subagent `layout01-builder`，父会话 `lead`，运行模型 `deepseek-flash`，会话 `e85ed0fe-7bcd-499f-8eee-befaf1b73208`。

## 受审输入与不可变核对

- 外部合同 `/Users/zhuzhaoqi/Documents/PF-Authoring/PF-LAYOUT-01/v2/PF-FIXED-LAYOUT-v2.md`：38,643 字节，SHA-256 `801ad18c771a80a8ac793b703bb249ee57a67f724f42f1421cb69e732bcf2d8c`。
- 外部登记 `/Users/zhuzhaoqi/Documents/PF-Authoring/PF-LAYOUT-01/v2/PF-PATH-REGISTRY-v2.json`：44,180 字节，SHA-256 `e09726f97760ec50def7bf09c01d1b031e6c6fd4871fc8e3ba3e96e3073a193d`。
- 任务包 `docs/engineering/tasks/PF-LAYOUT-01.task.json`：12,923 字节，SHA-256 `8811037c370111a37a0419492439b0548878352352566dec629dc489bb953dec`；任务书：25,857 字节，SHA-256 `3259b87020aa89f8ef7d3ce4a17612e9a27eaa0b806a5edad7ba04ffa0b4d3ba`。输入均只读，未写入、未替换、未改权限。
- 登记表的 122 条原始行按原字段投影后的规范 JSON 摘要为 `c2195785a1f29f1b1e8d12503764d95ba6829965e97c334749d037120f18e05e`；实现只在原始字段之外增补 `version: 1`、`capability`、`note`、`rejectionReason`，原始行摘要仍相同。

## 实测登记不变量

`node --test tests/fixed-layout.test.ts` 的 C1 用例断言：`schemaVersion=1`、`contract=PF-FIXED-LAYOUT-v2`、`status=draft_unsigned`；条目恰好 122、ID 无重复；根恰好 9、责任席恰好 12、策略恰好 8，策略字段为 `retention`/`backup`/`cleanup` 且每个三元组三项均非空。逐项检查根、owner、read/write 角色、Git 边界、策略与阶段均为已定义值。

- 根分布：C 34、W 50、H 4、J 13、R 2、K 9、G 5、D 4、O 1，合计 122。
- 阶段分布：existing 65、proposed 51、legacy 6，合计 122。
- 能力分布：resolvable 92、describe-only 30；30 条仅描述行每条都有非空拒绝原因，生成器对全部 30 条返回 `DESCRIBE_ONLY`，不产生落点。
- 指定的 12 个带根相对模板均为 resolvable：`task`、`book`、`receipt`、`latest-gate`、`draft-task`、`issued-task`、`tree`、`attempt`、`operation`、`review-pack`、`runner`、`events`。
- `getLayoutEntry` / `listLayoutEntries` / `getLayoutPolicy` 对未知名称返回 `undefined`；登记对象、条目及嵌套数组冻结，修改返回条目的根/读列表、修改列表返回值与策略返回值均不影响注册表；登记对象序列化在用例前后不变。

## 合同自足性

合同正文明确区分现行、兼容与目标：§1（第 14 行起）给出现状计数和兼容目标；§2（第 26 行起）列责任席/读写边界；§3（第 30 行起）给严格词法、受控槽、保留名和能力边界；§4（第 42 行起）规定只读定位；§5（第 50 行起）写两种账本身份、仓外保管、作者 session、普通与受管运行分界、旧包、备份/清理；§6（第 62 行起）明确 E1 BLOCKED 的三项编译阻塞和分批停止点；§7（第 78 行起）声明模块未接线且不声称布局已生效。附录 A（第 85 行起）给出根/责任/策略/槽和按根排列的 122 行完整表。

## 命令与结果

- `node --test tests/fixed-layout.test.ts` → 退出 0；日志 `logs/targeted-green-04.log` 显示 8 tests / 8 pass / 0 fail。C1 用例通过并实际读取仓内合同。
- `npm run typecheck`、`npm run check`、`npm run docs:check` 的最终结果见 `verification.md` 和原材料。

