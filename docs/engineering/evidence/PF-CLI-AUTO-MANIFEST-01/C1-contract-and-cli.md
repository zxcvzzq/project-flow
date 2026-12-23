# PF-CLI-AUTO-MANIFEST-01 / C1 证据 · 冻结导出合同、纯核心分层与参数/帮助契约

## 分层与导出

- src/core/evidence-manifest.ts（662 行）：纯核心。只 import node:crypto 的 createHash、node:path 的 isAbsolute/relative/sep 与 ./glob.ts 的 classifyPathDeclaration/matchesAny/normalizePath；不 import node:fs 或 node:child_process，不使用 Date、时钟、process.env 或 process.cwd。所有目录读取、文件读取与唯一写盘都通过调用方注入的 EvidenceManifestIo 适配器（lstat/readdir/readFile/writeFileAtomic）。
- 核心导出 createEvidenceManifest(options)（options: root/out/excludes/force/io）与 verifyEvidenceManifest(options)（options: root/manifest/io），以及纯函数 buildEvidenceManifest / validateEvidenceManifest / evaluateEvidenceManifest / computeEntriesSha256 / stringifyEvidenceManifest。
- src/commands/evidence-manifest.ts（310 行）：命令层。导出 export const EVIDENCE_MANIFEST_USAGE: string（第 26 行）与 export function runEvidenceManifest(argv: string[]): number（第 213 行）；另导出接收路径的 createEvidenceManifest / verifyEvidenceManifest 包装（第 101、113 行；内部把相对路径按 cwd resolve 后交给核心，并注入 node:fs 适配器 + src/core/atomic.ts 的 writeFileAtomic）。
- 未修改 src/cli.ts、src/commands/evidence.ts 或 src/core/evidence.ts；只新增 3 个代码/测试文件及本任务证据/回执（见 C5）。

冻结导出实读（grep 命令与输出）：

    $ grep -n "export function verifyEvidenceManifest\|export function createEvidenceManifest\|export function runEvidenceManifest\|export const EVIDENCE_MANIFEST_USAGE" src/core/evidence-manifest.ts src/commands/evidence-manifest.ts
    src/core/evidence-manifest.ts:583:export function createEvidenceManifest(options: CreateEvidenceManifestOptions): CreateEvidenceManifestResult {
    src/core/evidence-manifest.ts:655:export function verifyEvidenceManifest(options: VerifyEvidenceManifestOptions): VerifyEvidenceManifestResult {
    src/commands/evidence-manifest.ts:26:export const EVIDENCE_MANIFEST_USAGE = [
    src/commands/evidence-manifest.ts:101:export function createEvidenceManifest(options: EvidenceManifestCreateCliOptions): CreateEvidenceManifestResult {
    src/commands/evidence-manifest.ts:113:export function verifyEvidenceManifest(options: EvidenceManifestVerifyCliOptions): VerifyEvidenceManifestResult {
    src/commands/evidence-manifest.ts:213:export function runEvidenceManifest(argv: string[]): number {

核心无环境副作用实读：

    $ grep -n "node:fs\|child_process\|process\.\|Date\|env\." src/core/evidence-manifest.ts
    9: * This module touches no filesystem, child_process, clock or environment state
    $ grep -n "from '" src/core/evidence-manifest.ts
    15:import { createHash } from 'node:crypto';
    16:import { isAbsolute, relative, sep } from 'node:path';
    17:import { classifyPathDeclaration, matchesAny, normalizePath } from './glob.ts';

唯一命中是第 9 行注释中的说明文字，无任何 fs/child_process/时钟/环境变量 import 或调用。

## 参数与帮助契约

- 支持的调用：create --root=<dir> --out=<manifest.json> [--exclude=<pattern>]... [--force] [--json]；verify --root=<dir> --manifest=<manifest.json> [--json]；--help / -h / help（含子命令后的 --help / -h / help）向 stdout 输出 EVIDENCE_MANIFEST_USAGE 并返回 0，不写文件。
- 缺子命令、未知子命令、未知 flag（各子命令不接受的 flag，如 verify --force）、非 --exclude 的重复 flag（--root/--out/--manifest 重复）、空值、位置参数、缺失必填参数均 exit 2 且无 stack trace；--json 下 stdout 单行 JSON、stderr 为空。
- 不存在的 --root（ROOT_NOT_FOUND）与 --manifest（MANIFEST_NOT_FOUND）exit 2；--root 是文件或符号链接（ROOT_NOT_DIRECTORY）exit 2。
- 错误 JSON 信封：{schemaVersion:1, ok:false, command:"evidence-manifest", action?, error:{code,message,...}}；create 成功：{schemaVersion:1, ok:true, command:"evidence-manifest", action:"create", out, fileCount, totalBytes, entriesSha256, excludes, selfExcluded}；verify 报告：{schemaVersion:1, ok, command:"evidence-manifest", action:"verify", fileCount, totalBytes, entriesSha256, selfExcluded, findings}。
- Wave 2 接线前的真实入口：node <runner.mjs> <argv...> 中 runner 只做 import { runEvidenceManifest } from '<worktree>/src/commands/evidence-manifest.ts' 并 process.exitCode = runEvidenceManifest(process.argv.slice(2))（/tmp/pf-manifest-sample-0keFWh/runner.mjs）。

帮助实跑样例（exit=0，stdout 前三行）：

    Usage: flow evidence manifest create --root=<dir> --out=<manifest.json> [--exclude=<pattern>]... [--force] [--json]
           flow evidence manifest verify --root=<dir> --manifest=<manifest.json> [--json]
           flow evidence manifest --help

参数错误与 JSON 通道实跑样例：

    $ node runner.mjs verify --root=<existing-dir> --manifest=<existing-manifest> --force
    evidence-manifest: UNKNOWN_ARGUMENT: unknown option for verify: --force   [exit=2, stderr]

    $ node runner.mjs create --root=<dir> --out=<x> --exclude=alpha*.txt --json
    {"schemaVersion":1,"ok":false,"command":"evidence-manifest","action":"create","error":{"code":"INVALID_EXCLUDE_PATTERN","message":"unsupported exclude pattern \"alpha*.txt\": supported forms are an exact path, <dir>/**, <dir>/* and a trailing *; middle wildcards, ?, absolute paths and .. are rejected"}}
    [exit=2, stderr 为空；<x> 未创建]

    $ node runner.mjs verify --root=<dir> --manifest=<bad.json> --json
    {"schemaVersion":1,"ok":false,"command":"evidence-manifest","action":"verify","error":{"code":"MANIFEST_INVALID_JSON","message":"manifest is not valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)"}}
    [exit=2, stderr 为空]

## 测试覆盖（本判据）

tests/evidence-manifest.test.ts 中与 C1 直接相关的独立 test：

- help variants print usage with exit 0 and write nothing（--help、-h、help、create --help、verify -h、create help；断言 exit 0、stdout 含 usage、stderr 空、cwd 无新文件）
- argument errors exit 2 without a stack trace（缺子命令、未知子命令、未知 flag、重复 --root、空 --root=、位置参数、缺必填、verify 上的 create-only flag）
- argument errors in --json mode print one JSON line and keep stderr empty（逐例断言单行 JSON、ok:false、command=evidence-manifest、error.code 稳定、stderr === ''）
- nonexistent root and manifest exit 2 with stable codes（ROOT_NOT_FOUND / MANIFEST_NOT_FOUND）
- invalid --exclude patterns exit 2 before writing any output

## 结果

met：冻结符号、纯核心分层、参数/帮助/退出码与 --json 通道合同均由源码与实际运行样例证明；未改动任何被禁止的旧文件（C5 diff 证据）。
