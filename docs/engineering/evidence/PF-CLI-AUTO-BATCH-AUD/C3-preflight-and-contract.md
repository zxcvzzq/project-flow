# C3 — flow task preflight 与 flow contract 独立实跑复验

时间：2026-12-23T17:28Z 前后。

## 命令与结果

`cd /Applications/My_everything/dsh/project-flow && node /private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c3.mjs > docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/logs/C3-run.log 2>&1` → shell exit **0**；`SUMMARY {"total":43,"failed":0}`。归档 `harness/c3.mjs`、`harness/c3-results.json`。

## 源码核对（在 D_BATCH 只读）

- `src/commands/task-preflight.ts` 不读取 `runtime.json`，无写文件调用；仅使用 `lstatSync/readFileSync/realpathSync/statSync`。`:313` 调既有 `validateTaskFile`。`src/core/task-preflight.ts:11-14` 引入既有 `validateAuthoring`、`canonicalAuthoringTaskBookDigest`、`canonicalPlanningPackageDigest`，`:556-623` 做 canonical joint digest 与 planning-only 冒充拒绝，没有重写作者校验规则。
- `src/commands/exec-contract.ts:17` 导入 `compileExecContract/checkExecContract`，`:268,289` 直接调用；`:322` 的 git 探测使用 `--no-optional-locks`。改动闭包不包含 e1-four-entry 守卫 4 文件（由 C5 守卫回归复验）。

## 独立实跑观测

- 合法 authoring+waiver 包/书 exit 0，报告 `authoring.status=passed` 且 `waiver=true`、`boundary=author-preflight-only`；无 `authoring` 旧包记 skipped（C3-1a,1a2,1b）。
- 下述均为 exit 1 且报对应 finding：缺书 `BOOK_MISSING`；CRLF `BOOK_ENCODING_INVALID`；重复摘要 `BOOK_CONTENT_SHA256_DUPLICATE`；单字节篡改 `AUTHORING_DIGEST_MISMATCH`；planning-only 冒充 `LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE`；`output_ref` v1 对 v3 `AUTHORING_INVALID` 且定位 `authoring.output_ref`；双花括号 `UNRESOLVED_PLACEHOLDER`（task 与 book 两处）；auditor 配置可写源码 `ROLE_READ_ONLY_PATH`；借用旧任务证据/回执目录 `STALE_TASK_ID`（C3-1c..k2）。合法历史引用在 `required_reading`/`forbidden_paths`/`dependencies` 不被误杀（C3-1l）。
- 冻结只读输入：declared 与 `--frozen-inputs` 合并可过（checked=2）；缺失/改一字节/符号链接/路径穿越/绝对或 NUL 路径/坏 sha256/落入 allowed_paths/双源冲突分别 exit1 且 frozenInputs 失败（C3-2a..h）；证明脚本未被执行的判定通过，且成功与失败 preflight 前后目录快照均 0 diff（C3-2a3,2i,2i2）。
- `flow contract compile` exit0；输出与 `node src/tools/exec-contract.ts compile` **逐字节相等**；已存在 --out 无 --force exit2 `OUTPUT_EXISTS` 且文件不变（C3-3a..c）；`flow contract check` 干净 exit0，核心漂移、运行时漂移、附录文件漂移均 `CONTRACT_DRIFT` exit1（C3-3d..g2）。
- 真实子进程链：`flow contract compile → flow role-view compile → flow dispatch --prompt-format=role-view --exec-contract` exit0，dispatch stdout 字节等于 role-view 文件原字节（C3-4a,b）。该无 `.flow.json` 夹具上 dispatch 另有非阻断 role-card warning 到 stderr，但退出 0 与 prompt 字节契约成立。

## 审计自身修订记录

首轮 harness 有两处错误预期：把 authoring.wrapper 的 waiver 当对象（实际为 true），以及要求 role-view dispatch stderr 为空（该非阻断 warning 属允许）。修正 harness 后 43/43 通过；首轮日志保留在 `logs/C3-run.attempt1-harness-mistakes.log`。均为审计脚本问题，不是产品违背 C3。