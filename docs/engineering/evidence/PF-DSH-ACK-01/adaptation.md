# PF-DSH-ACK-01 · harness 原件与最小适配

## 来源和只读边界

- 原件目录：`/private/tmp/pf-c7-bridge.I5HnM3/harness`，六个脚本均为此前已存在原件；只读取并复制，未改原件。旧任务的路径/HEAD 是原件上下文，不把旧任务结果当本轮证据。
- 复制到 `E/.scratch/harness/` 后，在**本轮运行前**逐件核 SHA-256 及大小；仅 `run-c7.mjs` 四处填本轮路径/提交/分支，其他五件字节不变。运行前重置为可读的宿主/运行文件；交付副本 `E/harness/*` 是这六个实际执行脚本的原字节（mode 644，不改内容）。执行后 POSTFLIGHT `harnessHashesEnd` 与运行前 `harnessHashesBefore` 一致，证明脚本运行后未被改动。
- 运行前的 `E/.scratch/harness/work/`、`evidence/` 不存在（`E/.scratch/log/prestart-check.txt`）；本轮只生成一次 `run-202612191921030-3bd974`。未改源/测试/配置/任务书/依赖。原件 SHA-256 与计划指定一致；初始复制六件哈希即下表“原件/交付哈希”。文末 patch 来自 `diff -U0`，另见 `E/run-c7.patch`，无上下文行。

## 六脚本哈希

| 脚本 | 原件/未改脚本 SHA-256 | 实际执行并交付 E/harness SHA-256 | 适配 |
|---|---|---|---|
| run-c7.mjs | b3ce1293ce15bfea93ae6177890bdeafdf3881024c289a37d0eb848d770b709e | a643a759e69ed7f7e9f45608f011a905622b5baae532c89091901415429eee37 | 仅下表四处（路径/HEAD/两分支断言） |
| host-plugin.mjs | d06fcb6b8095d342355ca6d1e94723402a52cd652582053c224b0585701dce4a | d06fcb6b8095d342355ca6d1e94723402a52cd652582053c224b0585701dce4a | 无 |
| receiver-bridge.mjs | c18373f592a3e9bbcafe841a29be4243a46641c6f5f9f859525ab82b23a5ac27 | c18373f592a3e9bbcafe841a29be4243a46641c6f5f9f859525ab82b23a5ac27 | 无 |
| executor-ok.mjs | 03539fc5b7c63e412eb5983721c9f88d061edc4d27770ca73f21eb88d39f03e4 | 03539fc5b7c63e412eb5983721c9f88d061edc4d27770ca73f21eb88d39f03e4 | 无 |
| executor-auth.mjs | 5f97fab9363593dc0f58b569921f083c5a0d4a2b15c1b134303a367122ae7fb5 | 5f97fab9363593dc0f58b569921f083c5a0d4a2b15c1b134303a367122ae7fb5 | 无 |
| executor-noop.mjs | ca1e0221c756961036959e3f8534c74d9319064a959f6293128061a72c365d1c | ca1e0221c756961036959e3f8534c74d9319064a959f6293128061a72c365d1c | 无 |

原件哈希同时由 `E/.scratch/log/harness.adapted.sha256`（适配后）、`preflight.json#/harnessHashesBefore` 与 `postflight.json#/harnessHashesEnd` 交叉记录。原件大小：run-c7 147,939；host-plugin 15,740；receiver-bridge 7,095；executor-ok 1,717；auth 141；noop 164 bytes。

## 精确 diff（四个单行 hunk）

```diff
--- /private/tmp/pf-c7-bridge.I5HnM3/harness/run-c7.mjs	2026-12-19 17:52:36
+++ harness/run-c7.mjs	2026-12-20 03:20:52
@@ -20 +20 @@
-const PF_REPO = '/private/tmp/pf-lead-20261219.g0bfFM/integration/repo';
+const PF_REPO = '/private/tmp/pf-real-cycle.UOL4YI/repo';
@@ -22 +22 @@
-const PF_EXPECTED_HEAD = '7acce50c39e66a6fc0ca7613b5c868f138696af4';
+const PF_EXPECTED_HEAD = '2054f42019b688ba3e06ff8b0572d30ae60844e7';
@@ -250 +250 @@
-    { name: 'pf source branch equals expected', passed: pf.branch === 'integration/latest-offline-candidates', detail: pf.branch },
+    { name: 'pf source branch equals expected', passed: pf.branch === 'layout/pf-dsh-ack-01-setup', detail: pf.branch },
@@ -1425 +1425 @@
-    { name: 'pf source branch remains expected', passed: pf.branch === 'integration/latest-offline-candidates', detail: pf.branch },
+    { name: 'pf source branch remains expected', passed: pf.branch === 'layout/pf-dsh-ack-01-setup', detail: pf.branch },
```

改动语义仅是把脚本从旧隔离轮的根/HEAD/分支（I 前序任务的 `/private/tmp/pf-lead-20261219.g0bfFM/integration/repo`、`7acce50…`、`integration/latest-offline-candidates`）指向本轮已签发受测仓和 `S`/`layout/pf-dsh-ack-01-setup`：第20行 PF_REPO、第22行 PF_EXPECTED_HEAD、第250/1425行分支相等断言。无逻辑、超时、重试、主机地址、脱敏、清场或断言改动；未改 `MAIN_REPO` 和主仓期望 HEAD/status。adaptation.md 是本轮追加的说明文档，不是被执行脚本。

## 运行后保留

实际执行目录的外层 `E/.scratch/harness/evidence/runs/run-202612191921030-3bd974/` 是原件的只读归档来源，原运行输出亦在 `work/run-...`（其中 `runtime/dsh` 自用目录保持原位但不读、不复制）。`E/harness`、`E/run-c7.patch` 与 `E/raw/observations.tar` 是交付副本；若二者不同，以已哈希的原运行输出及仓库交付版本核对为准。未对六脚本或旧原件做“修复”或再运行。
