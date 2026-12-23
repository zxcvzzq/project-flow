# C2 · 真实子进程端到端闭环（tests/cli-automation-wiring.test.ts）

- 任务：PF-CLI-AUTO-WIRING-01
- 新测试文件：`tests/cli-automation-wiring.test.ts`（31 个独立 `test()`）
- 所有新命令调用均为 `spawnSync(process.execPath, ['src/cli.ts', ...])` 真实子进程（cwd=仓库根，临时 git 仓库 + /tmp 夹具）；仅 Node 内置模块、仓库内纯函数 `canonicalAuthoringTaskBookDigest`（与同级 CLI 测试一致）与临时 git 仓库；无网络、无真实模型。
- 最近一次全绿：`node --test tests/cli-automation-wiring.test.ts` → exit 0，tests 31 / pass 31 / fail 0，duration_ms 18902.86875（`logs/C4-wiring-attempt3.log`）。

## ① 帮助可发现（exit 0）

- `flow help`：含 5 项新命令用法、delivery/preflight/manifest/contract/receipt 说明与原有 run-evidence/budget 文案。
- `flow help delivery`、`flow help contract`、`flow help receipt` 分别输出对应 usage；`flow task preflight --help|-h|help` 与 `flow evidence manifest --help|-h|help`、`create --help`、`verify --help` 全 exit 0。

## ② 链 A：合同 → 视图 → 派单

- `flow contract compile --task=... --book=... --runtime=... --out=... --json`：exit 0，`command=contract/subcommand=compile/ok=true`，合同落盘非空。
- `flow contract check ... --contract=... --json`：exit 0，`findings=[]`。
- `flow role-view compile --contract=<新合同> --role=builder --out=<view> --json`：exit 0，view 落盘。
- `flow dispatch --task=... --book=... --prompt-format=role-view --exec-contract=<新合同>`：exit 0，stdout 与 view 文件逐字节相等（Buffer.deepEqual）。
- 夹具：真实 PF-EXEC-BRIEF-01 任务包/任务书克隆到临时 git 仓库并重新签署联合摘要（离线，不改仓库文件）。

## ③ 链 B：预检 → 骨架 → 回执 → 交付总检

- `flow task preflight --task=... --dir=... --json`：exit 0，`ok=true`，`frozenInputs.status=passed` / checked 1，`authoring.status=skipped`（无 authoring 的 legacy 夹具），findings `[]`；冻结脚本未被 probe 执行（未创建 marker 文件）。
- `flow receipt skeleton --task=... --out=... --json`：exit 0，`command=receipt/subcommand=skeleton`，骨架含 `待填`、`- C1: 待填` / `- C2: 待填` 与全部 10 个固定节。
- 填充骨架（写理由/变更文件/判据/验证证据等）、改动 `src/allowed.ts` 并提交后：`flow receipt check --task=... --receipt=... --json` exit 0、findings `[]`；`flow delivery check --task=... --receipt=... --base=<S> --dir=... --json` exit 0、`ok=true`、`worktreeDirty=false`，四步 taskValidate/receiptPreflight/checkReturn/gitDiffCheck 全 passed、`gitDiffCheck.hits=[]`、`head=提交后 HEAD`。

## ④ 证据清单闭环

- `flow evidence manifest create` 两次输出的 manifest 字节相等（含隐藏文件，3 项），`entriesSha256=sha256(JSON.stringify(entries))`，不写宿主绝对路径；`verify` exit 0、findings `[]`。
- 篡改 a.txt（同长度改内容）→ `SHA256_MISMATCH`、exit 1；删除 sub/b.txt → `MISSING_FILE`、exit 1；新增 extra.txt → `EXTRA_FILE`、exit 1；均 stderr 空、单行 JSON。

## ⑤ 五个命令负例与退出码

- delivery：`delivery check --json` 缺必填参数 → exit 2 error envelope（command `delivery-check`）；已填充回执被破坏后 delivery check → exit 1 report（ok=false）；human 模式 exit 2 无 stack。
- preflight：缺 --task → exit 2 envelope（`task-preflight`）；冻结脚本被改 → exit 1 findings 含 `FROZEN_INPUT_SHA256_MISMATCH`。
- manifest：缺子命令 → exit 2 envelope（`evidence-manifest`）；verify 的 exit 1 findings 见上。
- contract：缺参数 → exit 2 envelope（`contract`）；篡改合同 → exit 1 findings 含 `CONTRACT_DRIFT`。
- receipt：已存在 --out 无 --force → exit 2 `OUTPUT_EXISTS`，原文件不变；未填骨架 check → exit 1 findings 含 `PLACEHOLDER_REMAINS`。
- 所有 `--json` 负例 stderr 严格为空且单行 JSON；human 负例无 stack trace（`^s+at` 与 Error 类型检查）。

## ⑥ 跨入口一致性（L-001）

- delivery check 的 steps 与单跑：`flow task validate --json`（ok/errors/warnings）、`node src/tools/receipt-helper.ts check --json`（findings/scopeNote/stdoutCompared）、`flow check-return --base --json`（ok/summary/findings）、`git diff --check <base>`（exitCode/hits）逐项一致。
- `flow contract compile` 与 `node src/tools/exec-contract.ts compile` 输出逐字节相等；篡改后两边 check 均 exit 1 且 findings code 数组相等（CONTRACT_DRIFT）。
- `flow receipt skeleton` 与 `node src/tools/receipt-helper.ts skeleton` 输出逐字节相等；未填骨架 check 两边 exit 1 且 findings、scopeNote、stdoutCompared 全等。
