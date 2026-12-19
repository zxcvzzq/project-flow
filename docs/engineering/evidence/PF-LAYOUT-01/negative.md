# PF-LAYOUT-01 / C3 — 生成与分类的负路径

测试：`tests/fixed-layout.test.ts` 的 `C3 generator negatives`（第 388–444 行）与 `C3 classifier negatives`（第 446–521 行）。执行者 identity 同 `registry.md`。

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

## 结果

- `node --test tests/fixed-layout.test.ts` → 退出 0；`logs/targeted-green-04.log`：8/8 pass，含两项负例用例。
- 首红证据见 `verification.md`：在最小可导入骨架上行为断言失败（如期望 `INVALID_TEMPLATE_ID`，实际 `NOT_IMPLEMENTED`），不是以加载失败冒充行为反例。

