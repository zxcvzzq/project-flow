---
title: 交付记录 · PF-CLI-AUTO-MANIFEST-01 evidence manifest create/verify
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-cli-auto-manifest-01
last_verified: 2026-12-24
verified_against: 41516468a44798ece62f02f488a00a416d39df2d
---

# 交付记录 · PF-CLI-AUTO-MANIFEST-01 通用证据目录清单生成与重验模块

## 一句话结果

先红 exit 1 → 后绿 exit 0：新增纯核心 `src/core/evidence-manifest.ts`、命令层 `src/commands/evidence-manifest.ts`（导出 `EVIDENCE_MANIFEST_USAGE` 与 `runEvidenceManifest`，核心导出 `createEvidenceManifest(options)` / `verifyEvidenceManifest(options)`）与 33 个离线 `node:test` 用例的 `tests/evidence-manifest.test.ts`；清单确定性（codepoint 排序、bytes+sha256、entriesSha256、无壁钟/绝对路径）、显式 `--exclude` 与 selfExcluded、符号链接/非普通文件 fail-closed、`--force` 原子替换、verify 只读重验七类异常且同轮报全部 findings 均已实现；定向回归 93/93、typecheck、docs:check 通过；全量门禁按 OP-008 经 lead 授权后独占运行 exit 0（tests 2536 / pass 2536 / fail 0 / duration_ms 333608.619875，结果见「验证证据」）。未改 `src/cli.ts`、`src/commands/evidence.ts`、`src/core/evidence.ts` 或任何既有文件。

## 变更文件

- `src/core/evidence-manifest.ts`
- `src/commands/evidence-manifest.ts`
- `tests/evidence-manifest.test.ts`
- `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C1-contract-and-cli.md`
- `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C2-create-determinism-and-excludes.md`
- `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C3-verify-and-readonly.md`
- `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C4-tests-and-full-check.md`
- `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C5-scope-and-delivery.md`

（以上 8 个新增普通文件 + 本回执自身共 9 个，全部在 allowed_paths 内；回执自身不计入 CR-12 实际变更。）

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | 核心仅 import node:crypto、node:path 与 ./glob.ts，无 node:fs/child_process/时钟/env；IO 经注入的 EvidenceManifestIo。命令层导出 `EVIDENCE_MANIFEST_USAGE`（:26）与 `runEvidenceManifest(argv): number`（:213）；核心导出 `createEvidenceManifest`（:583）/`verifyEvidenceManifest`（:655）。--help/-h/help 及子命令后 --help 返回 0；缺子命令、未知子命令、未知 flag、非 --exclude 重复 flag、空值、位置参数、缺必填、不存在的 root/manifest 均 exit 2 无 stack，--json 下 stderr 为空。见 `.../C1-contract-and-cli.md`。 |
| C2 | 满足 | 递归 lstat 扫描（不跟随符号链接），POSIX 相对路径 codepoint 排序，真实 bytes 与原始字节 sha256，entriesSha256 对规范化 entries 计算；输出仅固定八字段，无壁钟/绝对路径，同目录重复生成逐字节相等；仅显式 --exclude（glob 规则，非法模式先 exit 2 不写）与 out 在 root 内时 selfExcluded；隐藏点文件保留；未排除范围遇符号链接/非普通文件 exit 2 且不创建 out；无 --force 拒绝覆盖且原文件不变；writeFileAtomic 原子替换无 .tmp- 残留。见 `.../C2-create-determinism-and-excludes.md`。 |
| C3 | 满足 | verify 只读：严格校验 JSON/UTF-8/schema（schemaVersion、kind、唯一排序安全相对路径、非负整数 bytes、64 位小写 sha、合法 excludes、fileCount/totalBytes 一致），先重算 entriesSha256 报 `MANIFEST_DIGEST_MISMATCH`，再按清单 excludes 与 --manifest 自排除重扫，报告 `MISSING_FILE`/`EXTRA_FILE`/`SIZE_MISMATCH`/`SHA256_MISMATCH`/`SYMLINK_NOT_ALLOWED`/`NON_REGULAR_FILE`；0 findings 0，>=1 findings 1，非法 JSON/schema/缺文件 exit 2 无 stack；快照测试证明零写盘。见 `.../C3-verify-and-readonly.md`。 |
| C4 | 满足 | `tests/evidence-manifest.test.ts` 33 个独立 node:test，先红 exit 1（tests 33 / pass 0 / fail 33）→ 后绿 exit 0（tests 33 / pass 33 / fail 0）；定向回归 `node --test tests/evidence-manifest.test.ts tests/evidence.test.ts tests/glob.test.ts tests/cli.test.ts tests/json-contract.test.ts` exit 0（tests 93 / pass 93 / fail 0）；`npm run typecheck`、`npm run docs:check` exit 0；OP-008 授权后独占 `npm run check` exit 0（tests 2536 / pass 2536 / fail 0 / skipped 0 / duration_ms 333608.619875；启动前采样 0 并发、过程采样仅本次进程链，见「验证证据」与 `.../C4-tests-and-full-check.md`）。 |
| C5 | 满足 | 相对 S=`41516468a44798ece62f02f488a00a416d39df2d` 仅 allowed_paths 新增文件；未改禁止文件/旧测试/旧证据，无新依赖、无符号链接/二进制；`git diff --check` exit 0；`task validate`、`receipt-helper check`、`check-return --base=41516468a44798ece62f02f488a00a416d39df2d` 均 exit 0（真实输出见下与 `.../C5-scope-and-delivery.md`）；唯一本地交付提交 D（parent=S），无 push/gate/main。 |

## 验证证据

### 先红 → 后绿（同命令：`node --test tests/evidence-manifest.test.ts`）

实现前（只落测试与 runner，模块尚不存在）真实首红：

```
✖ help variants print usage with exit 0 and write nothing
…（33 条逐条 ✖）…
ℹ tests 33
ℹ suites 0
ℹ pass 0
ℹ fail 33
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
exit=1
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '…/src/commands/evidence-manifest.ts'
```

实现后同命令：

```
ℹ tests 33
ℹ suites 0
ℹ pass 33
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 9356.426583
exit=0
```

日志：`/tmp/pf-manifest-logs/red.log`、`red.exit`=1；`green.log`、`green.exit`=0。

### 定向回归与静态检查

```
$ node --test tests/evidence-manifest.test.ts tests/evidence.test.ts tests/glob.test.ts tests/cli.test.ts tests/json-contract.test.ts
ℹ tests 93 / pass 93 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 15814.846042
exit=0
$ npm run typecheck    → exit=0 (tsc --noEmit)
$ npm run docs:check   → exit=0 文档校验通过（启动包 v4.6，工具 0.1.0）。
```

### 机械自检（cwd=worktree 根）

```
$ node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json --json
exit=0 {"schemaVersion":1,"ok":true,"taskPath":"docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json","id":"PF-CLI-AUTO-MANIFEST-01","role":"builder","head":"0f67955c48917bf89e4b323fcb3cb0d5cb1a165a","base":"41516468a44798ece62f02f488a00a416d39df2d","errors":[],"warnings":[]}
$ node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md --json
exit=0 {"schemaVersion":1,"ok":true,"findings":[]}
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md --repo=. --base=41516468a44798ece62f02f488a00a416d39df2d --json
exit=0 {"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}
$ git diff --cached --check 41516468a44798ece62f02f488a00a416d39df2d
exit=0（无输出）；git diff --check 同 exit=0
```

变更文件相对 S 均为 allowed_paths 内新增普通文件（100644，无符号链接/二进制）；`task validate` 的 head 字段为任务包 repo.head（0f67955…），base 字段已解析为 S。

### OP-008 独占全量门禁（授权后独占实跑）

- 收到 lead 的 RUN_FULLCHECK PF-CLI-AUTO-MANIFEST-01 授权后，先按 OP-008 采样再启动：启动前 pre_matching_test_processes=0（ps 过滤 node .*--test / npm (run )?(check|test) / npm test，并排除采样自身；/tmp/pf-manifest-logs/full-check-ps-pre.txt）。
- 命令：npm run check（= npm run typecheck && npm test），cwd=worktree，日志 /tmp/pf-manifest-logs/full-check.log。
- START 2026-12-24T00:17:02.518925000+08:00 → END 2026-12-24T00:22:43.824697000+08:00；exit=0（/tmp/pf-manifest-logs/full-check.exit 内容 0）。
- 计数：ℹ tests 2536 / suites 0 / pass 2536 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 333608.619875。
- 过程采样：运行中每 20s 一次共 17 条 sample（/tmp/pf-manifest-logs/full-check-samples.log）；采样到的 pid 4052（npm run check）→ 4100（sh -c）→ 4133（npm test）→ 4163（node --test …）→ 1994（node --test 子进程）全部属于本次 check 进程链，无其它 builder 的 node --test / npm test / npm run check。
- 结果由 builder 本会话在 lead 授权的独占窗口实跑取得，非抄录；全量结束、进程已退出后才进入收尾。

## 未验证

- 未做并发多进程同时写同一 out、断电/磁盘故障注入的原子写压力测试；只覆盖任务书要求的覆盖保护、失败不留半成品与临时文件清理路径。
- 未验证 Windows 或 Node v24.14.1 以外环境；只在 macOS + Node v24.14.1 实跑。
- 未修改/接入 `src/cli.ts`：Wave 2 的 PF-CLI-AUTO-WIRING-01 才接线；本包实跑均通过 `runEvidenceManifest(argv)` 直接入口（runner 设置 process.exitCode），接线后的顶层 CLI 入口由 Wave 2 与统一审计验证。
- 未做大规模目录/大文件的性能基准；未调用真实模型、网络或凭据（非目标）。
- 独立审查、gate、审计由 lead/审计席执行，本回执不自称通过独立评审。

## 自决记录

- 决定：核心为纯函数，文件系统访问经注入的 `EvidenceManifestIo`（lstat/readdir/readFile/writeFileAtomic），命令层注入 node:fs + `src/core/atomic.ts` 的 `writeFileAtomic`。理由：满足「核心无 fs/child_process/时钟/环境变量副作用」；影响：核心可脱离 fs 复用，命令层保持薄。
- 决定：`--exclude` 按 glob.ts 的声明语义匹配每个被扫描的叶子相对路径，目录始终遍历不按模式剪枝：`<dir>/*` 只排该目录直接子文件（更深文件保留），`<dir>/**` 覆盖整树，尾 `*` 仅最后一段。理由：与 `src/core/glob.ts` 的 children「one level below, never deeper」一致；影响：排除整目录应写 `<dir>/**`，usage 与 C2 证据写明。
- 决定：`excludes` 在写入清单前 normalize + dedupe + codepoint 排序（verify 读入同样归一）。理由：输出与参数顺序无关、确定性；影响：清单中 excludes 为规范形。
- 决定：`entriesSha256 = sha256(JSON.stringify(entries 每项恰为 {path,bytes,sha256} 的紧凑数组)) `（UTF-8，无空白）。理由：固定键序可独立复算；create/verify 用同一个 `computeEntriesSha256`。
- 决定：同一条目先比较 bytes，不等即 `SIZE_MISMATCH` 且不再叠加 `SHA256_MISMATCH`；bytes 相等而 sha 不同才报 `SHA256_MISMATCH`。理由：契约将「改字节大小」与「同长度篡改」分列；影响：大小变化只报一种 code。
- 决定：schema 严格校验（未知字段、未排序/重复/不安全 path、非法 excludes、fileCount/totalBytes 与 entries 不一致 → `MANIFEST_INVALID_SCHEMA` exit 2）；entriesSha256 不符 → `MANIFEST_DIGEST_MISMATCH` finding exit 1 且继续重扫报告其余 findings。理由：不信任被篡改清单仍要全量找偏差。
- 决定：verify 重扫的 selfExcluded 用 `--manifest` 与 `--root` 的词法相对路径重新计算，不用清单内保存的 selfExcluded 决定扫描；该保存字段仍校验为 null 或安全相对路径。理由：按合同「对 --manifest 自身的自排除重扫」。
- 决定：`--out` 已存在且为目录或符号链接一律 `OUTPUT_NOT_REGULAR` exit 2；普通文件才在无 `--force` 时 `OUTPUT_EXISTS`。理由：不覆盖非普通文件、不跟随符号链接。
- 决定：唯一本地交付提交 D（parent=S）包含实现、测试、证据与回执，不拆多个提交；证据/回执不写入 D 自身 SHA（不可自引用），D SHA 在交给 lead 的回报中给出。理由：任务书要求「唯一本地交付提交 D 后停手」。

## 需要人工复核

无（独立审查、gate 与审计由 lead/审计席执行）。

## 需要决定

无

## 经验系统交付检查

- 采用 OP-009：写入前后顺序由 create→verify 往返与「--force 替换后目录无 .tmp- 文件」测试固定；writeFileAtomic 自己负责失败清理。
- 采用 OP-008：并行阶段不跑 `npm run check`；先向 lead 发送 `READY_FOR_FULLCHECK PF-CLI-AUTO-MANIFEST-01` 等待 `RUN_FULLCHECK`，授权后先采样独占再实跑（见「验证证据」/C4）。
- 采用 OP-002：不新增非阻断 warning；`--json` 所有出口（含 exit 2 与 verify findings）断言 stderr 为空，旧 evidence/cli/json-contract 定向回归全部通过。
- 未采用 OP-003（git hooks 路径，本任务不涉及 hook）、OP-012（预算 reserve/begin 生命周期，本任务不涉及预算）、L-001（不替换既有 evidence index 入口，独立新模块）。
- 检索记录（任务书 Experience 已载）：operator=ok 12 条，project 命中 L-001，kit=unavailable（06-通用经验 目录不存在，未检索，不称无匹配）。
- 新增：无新增。只提案不写任何账本/kit/GEN 文件（docs/engineering/experience/** 在本包 forbidden_paths）。

## 本次发现

无新增
