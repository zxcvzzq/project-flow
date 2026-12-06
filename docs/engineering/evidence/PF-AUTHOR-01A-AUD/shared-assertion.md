# PF-AUTHOR-01A-AUD 同一快照与同一断言

核对对象是交付副本 `c5bf15897989602c8ae9e890906010ae7659a66d` 的源码。`grep -n` 的完整输出在 `raw/shared-grep.txt`。全库 `src/**/*.ts` 里 `assertAuthoringDeclaration`、`validateAuthoring`、`parseAuthoringShape` 只定义于 `src/core/authoring.ts`，没有第二套判定函数。

## 定义

- `src/core/authoring.ts:92` `parseAuthoringShape`：非数组对象；`seat`、`output_ref` 非空字符串；`content_sha256` 匹配 `/^[a-f0-9]{64}$/u`；可选 `waiver` 为非数组对象，且 `approval_ref`、`reason`、`substitute` 为非空字符串。
- `src/core/authoring.ts:153` `assertAuthoringDeclaration`：缺声明时仅当 `requireDeclaration===true` 拒绝；seat 必须区分大小写等于 `Astra`，否则 `waiver.substitute` 必须与 seat 逐字相等；然后 `requireOutputRef` 与再次形状核验 `content_sha256`。Astra 附带 waiver 时不比较 substitute。函数不读取原件、不重算摘要。
- `src/core/authoring.ts:195` `validateAuthoring`：缺值走 `assertAuthoringDeclaration(undefined)`；有值先 `parseAuthoringShape` 再把结果交给同一个 `assertAuthoringDeclaration`。

## 共享解析器

`src/core/task-package.ts:14` 导入 `validateAuthoring`。`parseTaskPackageJson` 在读完 `id` 与宽松 `plan_version` 之后、`criteria` / `experience` / 路径之前调用它（`src/core/task-package.ts:521` 至 `src/core/task-package.ts:523`）。`AuthoringError` 被包成 `TaskPackageError`，消息原文保留。只有声明存在且 `planVersion` 有定义时，才把 `planVersion` 与 `authoring` 放进解析对象（`src/core/task-package.ts:539`）。无 authoring 的包不增加这两个字段。

`src/core/brief.ts:305` 把 `common.authoring` 原样抄到 brief 任务对象，不另做判定。

## 三个入口

三个入口都 `import { assertAuthoringDeclaration, AuthoringError }`，并传入已解析对象的 `task.authoring`、`task.id`、`task.planVersion`，且 `requireDeclaration: false`：

- `src/commands/brief.ts:267`，位于角色卡、警告、`renderBrief` 与 `writeOutput` 之前。
- `src/commands/dispatch.ts:372`，位于路径预检、封本校验、提示词渲染与 `--out` 之前。
- `src/commands/run.ts:454`，位于 `resolveRoleProfile`、候选解析、执行器启动与台账写入之前。

`run` 对未封本的包不复用 `buildDispatchPrompt` 内存里的那个对象。`src/commands/run.ts:447` 在 `verifiedTask` 缺席时再次 `parseTaskPackageJson`，然后对这次解析结果调用同一个 `assertAuthoringDeclaration`。封本包才把 `verifiedTask` 交回 run。这是同一次解析器产出的快照，不是另一套字段判定。坏 authoring 在 `buildDispatchPrompt` → `generateBrief` → `parseTaskPackageJson` 时已经抛出，run 自己的断言行到不了。

## 与矩阵的对应

B01–B24、B26、B27 的 CLI 与 `parseTaskPackageJson` 点名同一字段，错误类型是 `TaskPackageError`（解析器已把 `AuthoringError` 包进去）。B25 直接调用 `assertAuthoringDeclaration`，错误类型是 `AuthoringError`，字段 `authoring`。三个入口的失败断言见 `side-effects.md`：它们抛的是各自既有输入错误，消息里的字段句子与解析器相同。
