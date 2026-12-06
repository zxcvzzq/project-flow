# PF-GATE-01B · criterionId → checkId → caseId → 原件对照

所有自动观察都在 `observations.json` 的 `{schemaVersion:1,observations[]}` 中；负例行写内层 CLI 或对账函数的真实结果，不用外层测试套件的 0 代填。成功样本是**夹具**（仓外归档对被测临时仓而言在仓外，对 builder 仍在工作区内）。

## 成功夹具（CONTROL）

| 项 | 值 |
|---|---|
| runId | `f15df2b3` |
| approval | `samples/success-fixture/approval.json`，sha256 `34455d83e6aba03acc527631740051f371adf30561fdc2c06c1d85ae84f3d895` |
| report | `samples/success-fixture/report.json`，sha256 `a74839d416771a7642f8a4dfa8addff6a6c1ded2feb0b30689011d6100bc398b` |
| credential | `samples/success-fixture/credential.json`，sha256 `75b97eb9eda1527447dced83e28b3c6c971f9203f93dba3c39253cc37e4afaf7` |
| index | `samples/success-fixture/index.jsonl`，唯一行 `prevHash=null`，`entryHash=1d10df7b2a22671099725e8aeef00629a0614bc6262ef06adbe21aee809a8faa` |
| cases | `first/CHECK-FIRST/CASE-FIRST@0 → passed@0`；`second/CHECK-SECOND/CASE-SECOND@0 → passed@0` |

## 逐检查定位

| criterionId | checkId | caseId（反例） | 自动观察/原件 | 说明 |
|---|---|---|---|---|
| C1 | APPROVAL-BINDING | `SHORT-CASES`、`HEAD-MISMATCH`、`CONFIG-MISMATCH`、`IN-REPO-APPROVAL`、`OBJECT-MISMATCH`、`STALE-RUN`、`MID-RUN-DRIFT` | `observations.json`；`samples/success-fixture/*` | `SHORT-CASES` 在环境检查前 exit 2 并点名 `second`；HEAD/config/object/in-repo/stale 均 exit 2 且哨兵不存在；drift 在签发前 exit 2 |
| C2 | CASE-EXECUTION | `WRONG-EXIT`、`SHORT-RUN`、`EXTRA-RUN`、`ENV-FAIL`、`TIMEOUT`；正例 `EXPECTED-NONZERO` | `observations.json`；`samples/wrong-exit-fixture/report.json`；`samples/env-fail-fixture/report.json` | `WRONG-EXIT` exit 1，第二步 `failed` 且实测 `exitCode=0`，第三步 `skipped`，无凭据；预期非零正例继续执行后续步骤 |
| C3 | ARCHIVE-VERIFY | `TAMPERED-REPORT`、`TAMPERED-CREDENTIAL`、`TAMPERED-APPROVAL`、`CREDENTIAL-EXISTS`、`BROKEN-INDEX` | `observations.json`；`samples/success-fixture/*` | 成功样本 verify 0 且重复 verify 0；四类篡改/覆盖/断链 verify 1 并点名 `reportSha256`/`credentialSha256`/`approvalSha256`/`index`；排他目录不会被覆盖 |
| C4 | BUILDER-BOUNDARY | `WRITABLE-ROOT`（人工） | `boundary.md`、`boundary-probe.txt` | 真实 `workspace-write` builder：仓内正对照 created，两个仓外 0700 位置 EPERM；只在缺父目录时 ENOENT，已明确不作为拒写证据 |
| C4 | TRUST-LIMIT | `SAME-UID-REWRITE`（文档） | `docs/DESIGN.md` §5.9.2 | 逐项写明同 UID 可重写归档/整链、受测进程权限、远端保护与发布授权、停发条件 |
| C5 | LEGACY-REGRESSION | `LEGACY-FIELD`（文档） | `regression.md`、`regression-baseline-compare.txt`、`regression-probe.sh` | 基线 A 与交付在无 formal 输入的 human/JSON/dry-run/报告/run log 逐字节对照；仅列明动态值不同 |

## 证据模式与限制

- `observations.json` 的 `state` 均为 `executed`；`CONTROL` 预期/实际退出均为 0；函数级 `SHORT-RUN`/`EXTRA-RUN` 的 `selector` 明确标注为对账函数，与 CLI 实测分开。
- 夹具成功样本只证明文件协议、绑定和对账，不证明真实 Compose/DB 目标、真实仓外审批或真实发布授权。
- 独立审计另有会话；本目录不是“已通过独立复核”的声明。
