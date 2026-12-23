# C3 · 可选冻结只读输入核对、合并冲突与严格只读零副作用

判据 ID：C3　结论：PASS（builder 自测；独立审阅由 lead 进行）

## 实现要点

- 两种声明来源：task JSON 可选 `frozen_inputs: [{ path, sha256, note? }]` 与 `--frozen-inputs=<file.json>`（`{ schemaVersion: 1, inputs: [{ path, sha256, note? }] }`）；无独立 CLI 命令。坏 --frozen-inputs 文件格式（非对象/版本非 1/inputs 非数组/缺 path 或 sha256/类型错）exit 2；task 内 `frozen_inputs` 形状非法 → error finding `FROZEN_INPUT_DECLARATION_INVALID`（exit 1）。
- 两者均未给：`frozenInputs: { status: "skipped", reason: "not_declared", checked: 0, items: [] }`（绝不 passed）。
- 合并：同 path 去重并保留 sources(tag task/cli)；同路径不同 sha256 → `FROZEN_INPUT_CONFLICT`（exit 1），该 item 失败、不再核对。
- 逐项核对：① 仓库相对安全路径（拒绝对路径、`..`、NUL、空）；② sha256 严格 `/^[a-f0-9]{64}$/`；③ `lstatSync` 目标存在 → 普通文件、非符号链接（`FROZEN_INPUT_MISSING` / `FROZEN_INPUT_SYMLINK` / `FROZEN_INPUT_NOT_REGULAR_FILE`），realpath 必须落在 `--dir`（未给时 cwd）解析后的 realpath 内（`FROZEN_INPUT_OUTSIDE_DIR`）；④ 原始字节 sha256 严格等于声明（`FROZEN_INPUT_SHA256_MISMATCH`）；⑤ 与 task `allowed_paths` 重合（复用 `matchesAny`）→ `FROZEN_INPUT_WRITABLE`；路径/格式错误另报 `FROZEN_INPUT_PATH_INVALID` / `FROZEN_INPUT_SHA256_INVALID`。
- 绝不跟随符号链接：命令层只对 lstat 为普通文件的路径 realpath/readFileSync/hash；symlink 直接记 facts `lstat=symlink`，不读内容、不算 actual sha；不执行冻结脚本，不写任何文件/锁/git 引用。
- 路径越界防护：观察前先做与核心同一 `isSafeFrozenInputPath` 检查，不安全路径不触碰文件系统。

## 证据（`C4-green.log` 行 23–31，全部 exit 0）

- 行 23：task 声明的冻结输入（sha 匹配）exit 0，frozenInputs passed checked=1，item passed/actualSha 相等/sources=['task']；冻结脚本内容 `touch FROZEN_EXECUTED_MARKER`，运行后 marker 不存在（未被执行）。
- 行 24：`--frozen-inputs` 文件声明 + task 声明合并去重（同 path 同 sha 的 item sources=['task','cli']，另一条 ['cli']），checked=2。
- 行 25：同路径不同 sha256 → `FROZEN_INPUT_CONFLICT`，frozenInputs failed。
- 行 26：缺失 → `FROZEN_INPUT_MISSING`；改一字节 → `FROZEN_INPUT_SHA256_MISMATCH`。
- 行 27：符号链接目标（sha 与目标字节一致）→ `FROZEN_INPUT_SYMLINK`，且不再报 SHA mismatch（未跟随）。
- 行 28：`../escape.txt`、`/etc/passwd`、含 NUL 根段 → 3 条 `FROZEN_INPUT_PATH_INVALID`（field 逐项 frozen_inputs[i].path）；非法 sha 字面 → `FROZEN_INPUT_SHA256_INVALID`。
- 行 29：落在 `allowed_paths`（src/fixture-tool.ts）的冻结输入 → `FROZEN_INPUT_WRITABLE`。
- 行 30：目录目标 → `FROZEN_INPUT_NOT_REGULAR_FILE`；经目录符号链接指向 --dir 外的文件 → `FROZEN_INPUT_OUTSIDE_DIR`。
- 行 31：零写入副作用：对 fixture 仓库（含 .git 全部文件）做递归路径/大小/sha256/mtime 快照，运行成功后逐字节相同；`git status --porcelain` 与 `git rev-parse HEAD` 前后相同；再改冻结文件使其失败（exit 1）后再次快照相同。
- `C4-exits.txt`：green exit 0（35/35）。
