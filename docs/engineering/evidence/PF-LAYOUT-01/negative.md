# PF-LAYOUT-01 / C3 — 生成与分类的负路径

测试：`tests/fixed-layout.test.ts` 的 `C3 generator negatives`（第 388–444 行）、`C3 classifier negatives`（第 446–521 行）及本轮新增的 `C3 matched directory negatives without trailing slash preserve invalid reasons`（第 523–549 行）。执行者 identity 同 `registry.md`。原有两组测试保留，新增的第九项覆盖 F-01 的原因优先级与点号组合。

## 生成侧拒绝

每个负例捕获 `LayoutPathError`，断言错误 code 与非空 message；生成失败不返回落点。覆盖：

- 模板与参数形状：非字符串/空/空白/未知模板、缺参、多参、null/数组/字符串/数字参数对象、字符串型数值参数、空/含空格/点/中文/斜线/反斜线/超长/NUL 的 taskId 等；code 包括 `INVALID_TEMPLATE_ID`、`UNKNOWN_TEMPLATE`、`MISSING_PARAM`、`UNKNOWN_PARAM`、`INVALID_PARAMS`、`INVALID_PARAM_TYPE`、`INVALID_PARAM_VALUE`。
- 版本/尝试号：0、负数、负零、分数、NaN、Infinity、超过 `Number.MAX_SAFE_INTEGER`、字符串/布尔；`draft-task` 的 n 与 `tree` 的 attempt 均测；分类侧 `v0`/`v02`/`0`/`02`/`9007199254740992` 也明确拒绝。
- 日期/扩展名/文件名/键：非法月日、非闰年二月二十九、前导零日期、格式错；空/大写/带点/超长 ext；隐藏文件、带点结尾、斜线、空格、NUL、反斜线、超长文件名；短/大写/含坏字符/错误连字符的 cloneKey；长度/大小写/非十六进制 projectKey。
- 保留名：`task-evidence`/`task-manifest` 的 taskId=`model-feedback`、`tmp` 的 runId=`operations` 分别返回 `RESERVED_NAME`，保留给模型反馈及运行操作账，不抢占。
- 仅描述项：循环全部 30 条 describe-only 行调用生成器，全部返回 `DESCRIBE_ONLY`。

## 分类侧拒绝（先原始检查，后归一化）

分类对错误输入只返回 `{ok:false, reason, code, message}`，测试断言不含 `path`、`template` 或 `params`。覆盖：

- `INVALID_ROOT`（未知/小写/非字符串根）、`INVALID_PATH`、`EMPTY_PATH`、`WHITESPACE_PATH`、`CONTROL_CHARACTER`（tab/换行/NUL）、`BACKSLASH_PATH`、`ABSOLUTE_PATH`、`DRIVE_PATH`、`UNC_PATH`。
- `EMPTY_SEGMENT`（内层 `//`、双尾斜线）、`DOT_SEGMENT`、`PARENT_SEGMENT`（包括未登记的动态路径）。`%2e%2e.md` 不被 URL 解码归一化，作为非法参数拒绝。
- `TRAILING_SLASH_FOR_FILE`（静态/动态/任务文件）、`MISSING_TRAILING_SLASH`（静态/动态/历史目录）、`DUPLICATE_SLOT_MISMATCH`（draft/issued 重复 taskId 不一致）。
- 分类内置参数验证：2 月 30 日、坏 runId、点号 taskId 均 `INVALID_PARAM_VALUE`。
- 合法样式但未登记路径返回 `reason=unknown`：旧前缀 `.pf-old`、`.worktrees`、`.scratch`、`.backups`；旧 runs 路径；只读目录中的描述项子路径；未知管理树形状；证据目录其它 JSON/嵌套 manifest；无日期 evidence；半截 v 版本；静态目录下子路径；错根；`%` 未登记。相似前缀（如 `operations2`）不会误中动态模板。

## F-01：匹配目录而缺尾斜线时不可丢掉更早的无效原因

分类在按模板匹配后同时保留 `firstInvalid` 与 `firstMissingSlash` 两种候选。重复槽矛盾、槽原始值校验失败和保留名冲突均记入 `firstInvalid`，不受缺目录尾斜线影响；合法目录形状只是缺尾斜线才记入 `firstMissingSlash`。最终按 `firstInvalid` → `MISSING_TRAILING_SLASH` → `UNKNOWN_PATH` 返回：无效值不得因另一个候选缺少斜线而降为 `unknown`，而合法目录的纯斜线缺漏仍有明确 code。实现位于 `src/core/fixed-layout.ts` 第 3009–3085 行。

新增表驱动回归覆盖：`.pf/worktrees/r-1/0` 与 `r-1/02` 为 `invalid/INVALID_PARAM_VALUE`；`docs/engineering/evidence/model-feedback` 为 `invalid/RESERVED_NAME`；`.pf/tmp/operations/2` 为 `invalid/RESERVED_NAME`；未匹配模板的 `.pf/authoring/issued/PF-LAYOUT-01/v02`（有无斜线）仍为 `unknown/UNKNOWN_PATH`；带斜线的 `.pf/tmp/operations/2/` 仍合法落在 `operation-tmp`。

点号与缺斜线的组合不能让所有模板一律按“像文件”降为 unknown。只有任务证据目录的宽泛目录通配符与该目录的无斜线文件形状存在命名空间歧义时，才不把缺斜线的带点候选记作目录槽 `firstInvalid`：精确条件为 `missingDirectorySlash && template.entry.id === 'task-evidence' && /\.[^/]+$/u.test(body)`。因此原先旧分类测试中的大写 `.MD` 扩展名、无日期 evidence 等未登记文件形状仍返回 `unknown`（两类断言均保留），有斜线的非法 taskId 仍为 invalid，且不把 unknown 变成可解析结果。该例外不适用于 `worktrees` 或 `tmp`：新增 `.pf/worktrees/r-1/a.b`、`.pf/worktrees/r-1/2.5`、`.pf/tmp/r-1/a.b` 均断言 `invalid/INVALID_PARAM_VALUE`。

## 首红与最终结果

- `logs/f01-targeted-red-01.log` 退出 1：9 项中只新增用例失败（`r-1/0` 实际 `unknown`，期望 `invalid`），其余 8 项通过，证明缺斜线优先级的首红。加入点号组合后 `logs/f01-targeted-red-02.log` 退出 1：只新增用例失败（`r-1/a.b` 实际 `unknown`），其余 8 项通过。
- 更早尝试给所有模板加通用点号豁免曾使旧分类断言反红（`logs/f01-targeted-green-01.log` 实为中间 red，退出 1）；临时宽守卫的绿稿 `logs/f01-targeted-green-02.log`、`f01-full-check-green-01.log` 被 lead 拒绝为非最终，原样保留并在 `verification.md` 说明。最终窄条件后：`logs/f01-targeted-green-03.log` 退出 0，9/9 pass；`logs/f01-typecheck-green-02.log` 退出 0；`logs/f01-full-check-green-02.log` 退出 0，全量 1223/1223 pass、0 fail/cancelled/skipped；`logs/f01-docs-check-green-01.log` 退出 0。
- 原始首轮骨架首红见 `verification.md`（`first-red.log`：1 pass / 7 fail），不是以加载失败冒充行为反例。所有更早复跑和失败日志保留。
