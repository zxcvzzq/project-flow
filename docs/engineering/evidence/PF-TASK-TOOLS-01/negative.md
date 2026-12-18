# C2 反例证据 — PF-TASK-TOOLS-01

对 `flow task validate` 逐个喂入故障输入（均基于干净 builder 生成包的单字段变异，命令 `node src/cli.ts task validate --task=<file> --dir=. --json`）。完整 JSON stdout、stderr、退出码、输入前后 SHA-256 与目录文件列表对比见 `raw/negative.log`；`raw/negative.log` 中每一例均记录 `input_sha256_before == input_sha256_after` 和 `dir_files_unchanged=true`。

| 故障输入 | 期望判定 | 实际退出码 | 定位字段与修复方法（实际输出） | 副作用观察 |
|---|---|---|---|---|
| `acceptance` 冒充 `criteria`（删除 criteria，加入 acceptance 数组） | 非零；字段级修复说明 | 1 | `FIELD_UNSUPPORTED field=acceptance`：acceptance criteria live in `criteria`；fix `"criteria": [{"id":"C1","statement":"...","evidence":"..."}]`；另 `PARSE_ERROR field=criteria` | 输入 SHA-256 不变；无新增文件 |
| `experience` 为数组 | 非零；字段级修复说明 | 1 | `PARSE_ERROR field=experience`：must be an object；fix 给出 object 形状（note/candidates/rejected/added） | 输入 SHA-256 不变；无新增文件 |
| 中间通配 `src/*.ts`（加入 allowed_paths） | 非零；指出不支持的通配 | 1 | `UNSUPPORTED_PATH_DECLARATION field=allowed_paths[2]`：`src/*.ts` 永不被静默匹配；fix 建议精确路径或 `docs/engineering/evidence/PF-TOOLS-NEG-01/**` | 输入 SHA-256 不变；无新增文件 |
| 坏 `doc_impact`：`{update: []}` | 非零；定位 doc_impact 字段 | 1 | `PARSE_ERROR field=doc_impact.update`；fix 给出合法 `"doc_impact": {"update":["docs/DESIGN.md"]}` 或 note 形状 | 输入 SHA-256 不变；无新增文件 |
| 坏 `doc_impact`：绝对路径 `/abs/x.md` | 非零；定位具体条目 | 1 | `PARSE_ERROR field=doc_impact.update[0]`：必须 repository-relative；fix 给出具体相对路径示例 | 输入 SHA-256 不变；无新增文件 |
| `TBD` 占位（`objective="TBD"`） | 非零；定位字段 | 1 | `PLACEHOLDER_NOT_ALLOWED field=objective`：contains unresolved placeholder `TBD`；fix 要求具体可验证目标 | 输入 SHA-256 不变；无新增文件 |
| `TBD` 占位（`repo.head="TBD"`） | 非零；定位字段 | 1 | `PLACEHOLDER_NOT_ALLOWED field=repo.head`；fix 指向真实 commit 的 `git rev-parse --verify HEAD^{commit}` 结果 | 输入 SHA-256 不变；无新增文件 |
| 跨角色写路径：builder 声明 `docs/engineering/tasks/交付-PF-TOOLS-NEG-01-AUD.md` | 非零；拒绝并给本角色绑定示例 | 1 | `CROSS_ROLE_WRITE_PATH field=allowed_paths[2]`；fix 仅给出本任务 `交付-PF-TOOLS-NEG-01.md` + `docs/engineering/evidence/PF-TOOLS-NEG-01/**` | 输入 SHA-256 不变；未扩张写集 |
| 跨角色写路径：builder 声明其他任务证据目录 `docs/engineering/evidence/PF-TOOLS-NEG-01-AUD/**` | 非零；拒绝 | 1 | `CROSS_ROLE_WRITE_PATH field=allowed_paths[2]` | 输入 SHA-256 不变；无新增文件 |
| 跨角色写路径：auditor 声明 builder 回执与证据 | 非零；拒绝 | 1 | `CROSS_ROLE_WRITE_PATH field=allowed_paths[2]`、`allowed_paths[3]` | 输入 SHA-256 不变；无新增文件 |
| 只读角色扩张：auditor 声明 `src/cli.ts` | 非零；拒绝 | 1 | `ROLE_READ_ONLY_PATH field=allowed_paths[2]`：auditor 仅可声明本角色回执/证据 | 输入 SHA-256 不变；无新增文件 |
| 写集扩张：builder 声明 `docs/engineering/**` | 非零；拒绝覆盖 forbidden | 1 | `WRITE_SET_EXPANSION field=allowed_paths[2]`：与 forbidden 声明重叠 | 输入 SHA-256 不变；无新增文件 |
| 伪造 commit：`repo.head=0000...0000` | 非零；定位 repo.head | 1 | `INVALID_COMMIT field=repo.head`；fix 要求 `git rev-parse --verify <ref>^{commit}` | 输入 SHA-256 不变；无新增文件 |
| `task new` 指定不存在 commit | 非零且不落盘 | 2 | JSON error envelope `code=input`，message 含 `Commit ... does not resolve to an existing git commit`；`output_created=false` | 未创建输出文件 |

另：`tests/task-tools.test.ts` 的 T3–T6 覆盖同一矩阵并断言输入字节与目录列表不变（validate 只读、不自动扩充或归一化 allowed_paths）。
