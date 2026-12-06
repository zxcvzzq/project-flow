# PF-AUTHOR-01A-AUD 独立反例矩阵

审计席：grok-47-audit-exec（Grok 4.7）。被审代码：交付副本检出 `c5bf15897989602c8ae9e890906010ae7659a66d`，目录 `/tmp/pf-author-01a-aud.JhAa8sBx/delivery`。工作副本与 `FLOW_HOME=/tmp/pf-author-01a-aud.JhAa8sBx/flow-home`、`TMPDIR=/tmp/pf-author-01a-aud.JhAa8sBx/tmp` 均在仓库外。本文件不引用 builder 回执或 builder 自测日志作为证据。

## 命令

每个 CLI 例：

```text
cd /tmp/pf-author-01a-aud.JhAa8sBx/delivery
node src/cli.ts brief --task=/tmp/pf-author-01a-aud.JhAa8sBx/fixtures/<ID>.json
```

直接函数例对同一 JSON 调用交付副本的 `parseTaskPackageJson`。B25 只调用 `assertAuthoringDeclaration`，没有 CLI。输入原件在 `raw/fixtures/`，stdout/stderr 原件在 `raw/matrix/`。

这次矩阵进程继承了执行器同时设置的 `NO_COLOR` 与 `FORCE_COLOR`。Node 因此在 stderr 最前面多打了两行 `(node:<pid>) Warning: The 'NO_COLOR' env is ignored...`。该两行不是 CLI 输出。下面引用的产品行是 `brief:` 起的正文；坏例 stdout 文件长度为 0。退出码来自 `spawnSync` 的 `status`。

公共包字段：`id=AUD-MATRIX`，`role=builder`，`objective` 为一句探针，`criteria=[{id:C1,...}]`，除另行写明外 `plan_version=1`。形状合法的 `content_sha256` 固定为 64 个 `ab` 循环（`abab…abab`），不是该 JSON 文件的 SHA-256。

## 坏例（27）

| ID | 输入要点 | CLI 退出码 | 点名字段 | 产品错误正文（摘自 stderr） | 函数错误类型 |
|---|---|---|---|---|---|
| B01 | `authoring: []` | 2 | `authoring` | field authoring must be an object (not an array or null). | TaskPackageError |
| B02 | `authoring: null` | 2 | `authoring` | 同上 | TaskPackageError |
| B03 | `authoring: "x"` | 2 | `authoring` | 同上 | TaskPackageError |
| B04 | seat `nobody`，无 waiver | 2 | `authoring.seat` | must be "Astra" or be covered by authoring.waiver.substitute (got "nobody"). | TaskPackageError |
| B05 | seat `Other Seat`，substitute `Different Seat` | 2 | `authoring.seat` | "Other Seat" must literally equal authoring.waiver.substitute "Different Seat". | TaskPackageError |
| B06 | waiver 缺 `approval_ref` | 2 | `authoring.waiver.approval_ref` | authoring.waiver.approval_ref must be a string. | TaskPackageError |
| B07 | `waiver.reason` 为数字 7 | 2 | `authoring.waiver.reason` | authoring.waiver.reason must be a string. | TaskPackageError |
| B08 | `waiver.substitute` 为空串 | 2 | `authoring.waiver.substitute` | authoring.waiver.substitute must be a non-empty string. | TaskPackageError |
| B09 | `waiver: []` | 2 | `authoring.waiver` | authoring.waiver must be an object (not an array or null). | TaskPackageError |
| B10 | `output_ref` 两段 `sess-aud/AUD-MATRIX` | 2 | `authoring.output_ref` | must be exactly three slash-separated segments | TaskPackageError |
| B11 | `output_ref` 四段，末段 `extra` | 2 | `authoring.output_ref` | 同上 | TaskPackageError |
| B12 | 首段 `a..b` | 2 | `authoring.output_ref` | first segment "a..b" must be a safe single segment without "/", ".." or NUL. | TaskPackageError |
| B13 | `output_ref` 为 `/abs/AUD-MATRIX/v1` | 2 | `authoring.output_ref` | must be a relative reference, not an absolute path. | TaskPackageError |
| B14 | `output_ref` 为 `C:/AUD-MATRIX/v1` | 2 | `authoring.output_ref` | 同上 | TaskPackageError |
| B15 | `output_ref` 含 NUL（JSON `\u0000`） | 2 | `authoring.output_ref` | must not contain NUL. | TaskPackageError |
| B16 | 第二段 `OTHER` | 2 | `authoring.output_ref` | second segment "OTHER" must equal task package id "AUD-MATRIX". | TaskPackageError |
| B17 | 第三段 `v2`，包 `plan_version` 为 1 | 2 | `authoring.output_ref` | third segment "v2" must equal v<plan_version> ("v1"). | TaskPackageError |
| B18 | 删除 `plan_version` | 2 | `authoring.output_ref` | requires task package plan_version to be a positive integer. | TaskPackageError |
| B19 | `plan_version: 0`，第三段 `v0` | 2 | `authoring.output_ref` | 同上 | TaskPackageError |
| B20 | `plan_version: 1.5`，第三段 `v1.5` | 2 | `authoring.output_ref` | 同上 | TaskPackageError |
| B21 | `content_sha256` 为 64 位大写十六进制 | 2 | `authoring.content_sha256` | must be 64 lowercase hexadecimal characters. | TaskPackageError |
| B22 | `content_sha256` 长度为 63 | 2 | `authoring.content_sha256` | 同上 | TaskPackageError |
| B23 | 末字符为 `g` | 2 | `authoring.content_sha256` | 同上 | TaskPackageError |
| B24 | seat `nobody`，同时 `experience: null` 且 `allowed_paths: "src/**"` | 2 | `authoring.seat` | 与 B04 相同；正文不出现 experience 或 allowed_paths | TaskPackageError |
| B25 | 无 authoring，`requireDeclaration: true` | 纯函数，无 CLI | `authoring` | AuthoringError: field authoring is required: this package must declare its drafting seat, output_ref and content_sha256. | AuthoringError |
| B26 | seat `astra`（大小写不同），无 waiver | 2 | `authoring.seat` | got "astra". | TaskPackageError |
| B27 | `plan_version: "1"`（字符串） | 2 | `authoring.output_ref` | requires task package plan_version to be a positive integer. | TaskPackageError |

B01–B24、B26、B27 的 stderr 均无应用堆栈（无行首 `at `）。B25 另测 `requireDeclaration: false`：同一函数返回 `undefined`，不抛错。

B24 证明叠加顺序：坏 authoring 先于坏 `experience` 与坏 `allowed_paths` 返回。`id` 在解析器里先于 authoring 读取；本矩阵没有把缺 `id` 当成 authoring 优先的反例。

## 干净例（3）

| ID | 输入要点 | CLI 退出码 | 解析结果 |
|---|---|---|---|
| G01 | seat `Astra`，无 waiver | 0 | `{seat:"Astra", outputRef:"sess-aud/AUD-MATRIX/v1", contentSha256:<64 ab>}`，无 waiver |
| G02 | seat `Other Seat`，waiver 三字段齐全且 substitute 逐字等于 seat | 0 | seat 与 `waiver.substitute` 均为 `Other Seat` |
| G03 | seat `Astra`，waiver.substitute 为 `Not Astra` | 0 | seat 为 `Astra`，waiver 保留且 substitute 为 `Not Astra` |

G01 的 JSON 文件 SHA-256 为 `5cf67ac7b0cd754c6107294c3e7e6c3a5ab7c35efd9a7ed032b642c0256e5aef`，与包内 `content_sha256`（`abab…`）不相等，命令仍退出 0。这是审计席自己算的文件哈希，用来观察实现只核形状；实现没有重算摘要。

三个干净例的 stderr 只有既有的缺 experience / 缺 doc_impact 警告，没有 authoring 字段错误。stdout 为任务书，退出码 0。

## 覆盖核对

要求的坏例类别均有实跑：非对象（B01–B03）、非 Astra 且无 waiver（B04、B26）、substitute 不等于 seat（B05）、waiver 缺字段（B06）、waiver 类型错或空串（B07–B09）、段数不为三（B10、B11）、含 `..`（B12）、绝对路径（B13、B14）、NUL（B15）、第二段不等于 id（B16）、第三段不等于 `v<plan_version>`（B17）、缺 plan_version 或非正整数（B18–B20、B27）、content_sha256 非 64 位小写十六进制（B21–B23）、与其它输入错误叠加（B24）、`requireDeclaration=true` 缺 authoring（B25）。干净例覆盖 Astra 无 waiver、非 Astra 加匹配 waiver、Astra 附带未使用 waiver。
