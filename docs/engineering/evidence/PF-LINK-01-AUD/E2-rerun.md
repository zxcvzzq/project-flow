# E2 · 独立复跑与回执/原始日志一致性核对

- 对应判据：`PF-LINK-01-AUD-FIX/E2` —— 证据与已提交回执 `ac86f65` 及原始日志一致；至少独立复跑 `c1.mjs` 与 `c2c3-clean.mjs` 一次并记录退出码和关键输出；日志缺失或不可读必须写成限制，不得补造。
- 结论：**满足（PASS，含一处计数更正与两处证据限制）**。
- 被核对回执：`docs/engineering/tasks/交付-PF-LINK-01-AUD.md`（提交 `ac86f65`）。
- 原始审计根：`/tmp/pflink01-aud-20261206T113146Z`（B/D/R/Dgit/Dred/Aclone 与 `probes/`、`logs/`）。
- 本次复跑根：`/tmp/pflink01-aud-fix-rerun-20261206T195837Z`。
- 环境：macOS，Node `v24.14.1`，npm `11.11.0`；复跑时间 2026-12-06。

## 一、独立复跑命令、退出码与关键输出

### `c1.mjs`

```text
$ cd /tmp/pflink01-aud-20261206T113146Z
$ node probes/c1.mjs D/docs/engineering/tasks/README.md
exit 0
```

关键输出：

```text
PASS formal table has exactly 2 pipe lines :: count=2
PASS header is the seven required columns in order :: ["任务 ID","任务书","交付回执","产物/裁决","状态","尝试/版本","备注"]
PASS separator has seven cells :: count=7
...
PASS three out-of-table example lines :: count=3
PASS no active markdown links anywhere
FAIL_COUNT=0
```

- 统计：22 PASS / 0 实际 FAIL（`FAIL_COUNT=0`）。
- 新原始日志：`/tmp/pflink01-aud-fix-rerun-20261206T195837Z/c1.out`；`c1.exit` = `0`；`c1.err` = 0 bytes。
- 原日志：`/tmp/pflink01-aud-20261206T113146Z/logs/c1-probe.txt`，同样 22 PASS。

### `c2c3-clean.mjs`

```text
$ cd /tmp/pflink01-aud-20261206T113146Z
$ AUD_ROOT=/tmp/pflink01-aud-20261206T113146Z node probes/c2c3-clean.mjs
exit 0
```

关键输出（摘录）：

```text
PASS C2 first scaffold exit 0 :: exit=0
PASS C2 first created exactly once
PASS C2 default re-run exit 0 with read-only index (no write attempted) :: exit=0
PASS C2 default re-run mtime unchanged
PASS C2 direct first arrays created=1 skipped=0 appended=0 :: {"created":1,"skipped":0,"appended":0}
PASS C2 direct re-run arrays created=0 skipped=1 appended=0 :: {"created":0,"skipped":1,"appended":0}
PASS C2 direct force arrays created=1 skipped=0 appended=0 :: {"created":1,"skipped":0,"appended":0}
PASS C3 F1 canonical receipt missing -> blocked :: blocked
PASS C3 F2 same-ID different filename does not satisfy receipt :: blocked
PASS C3 F3 canonical synthetic receipt -> done in both :: done/done
PASS C3 generic index four outputs equal frozen expected
FAIL_COUNT=0
WORK=/var/folders/p8/.../T/pflink-clean-<随机>
```

- 统计：37 PASS / 0 实际 FAIL（C2 26 + C3 11），`FAIL_COUNT=0`。
- 新原始日志：`/tmp/pflink01-aud-fix-rerun-20261206T195837Z/c2c3.out`；`c2c3.exit` = `0`；`c2c3.err` = 0 bytes。
- 原日志：`/tmp/pflink01-aud-20261206T113146Z/logs/c2c3-clean.log`，同样 37 PASS。

## 二、回执内联声明与原始日志逐项对账

| 回执声明 | 原始日志/复核值 | 判定 |
|---|---|---|
| C1 探针 22 PASS / 0 FAIL | `c1-probe.txt` 22 PASS，`FAIL_COUNT=0`；本次复跑同值 | 一致 |
| C2 首次 `created` 恰一次、字节一致 | `c2c3-clean.log` 对应 PASS；sha256 `6db3687…` 与 D 样本一致 | 一致 |
| C2 默认重跑 `skipped` 恰一次、0444 下零写入、mtime 不变 | 对应 5 条 PASS；本次复跑同值 | 一致 |
| C2 `--force` `created` 恰一次并恢复模板 | 对应 2 条 PASS | 一致 |
| C2 数组 `1/0/0 → 0/1/0 → 1/0/0` | 三个 `PASS ... :: {"created":…}` 行逐字一致 | 一致 |
| C2 `receipt` 始终 `blocked`、`evidenceCount` 2/2/2、证据字节不变 | 对应 4 条 PASS | 一致 |
| C3 F1/F2/F3 B/D 相同、`blocked/done` 语义 | 对应 7 条 PASS | 一致 |
| C3 通用 index 四份输出等于冻结预期，62 bytes，sha256 `19dfecb…` | 本次重算 sha256 一致；62 bytes | 一致 |
| C4 “独立夹具复跑 C2 全部情形 36 PASS/0 FAIL” | 原始日志与本次复跑均为 **37 PASS**（C2 26 + C3 11） | **不一致，已更正** |
| C4 目标测试 24/24、`typecheck` 0、`npm test` 1178/1178、`docs:check` 0、`npm run check` 1178/1178 | `target-tests-git.log`、`typecheck-git.log`、`npmtest-git.log`、`docscheck-git.log`、`npmcheck-git.log` 及 `.exit` 均为 0；计数一致 | 一致 |
| C4 红 16 项 11 pass/5 fail exit 1；绿 16/16 exit 0 | `red-scaffold-tests.log` 16/11/5；`green-scaffold-tests.log` 16/16；**无单独 `.exit` 文件** | 计数一致；退出码为推定，见限制 |
| C5 B..D 3 文件、D..R 仅施工回执、B..R 4 路径 | `c5-scope-fix.txt` 10 PASS；本次 `git diff` 复核同值 | 一致 |
| C5 施工 `check-return` exit 0、`errors=0 warnings=0` | `/tmp/pflink01-c5-checkreturn.json` 逐字一致 | 一致 |
| C5 审计回执自检 exit 0、`errors=0 warnings=1` | `audit-checkreturn-final.json` 逐字一致 | 一致 |
| C2 源码 `tasksReadme()` `:141-190`、局部 `write` `:209-216` | 实际 `tasksReadme()` 为 `:141-187`；`write` 为 `:209-217` | 行号轻微漂移，不影响语义，见限制 |

## 三、对“36 → 37”的处理

- 事实：原回执 C4 行写“独立夹具复跑 C2 全部情形 36 PASS/0 FAIL”；`logs/c2c3-clean.log` 实际为 26 条 C2 PASS + 11 条 C3 PASS = 37 条 PASS，`FAIL_COUNT=0`。
- 判定：这是**把通过项少写 1 条**的计数笔误，不是把失败写成通过，也不改变 C4 的实质结论；37 PASS/0 FAIL 比 36 PASS/0 FAIL 更强。
- 处置：在 `交付-PF-LINK-01-AUD.md` 的 C4 行把 36 更正为“37（26 C2 + 11 C3）”，并在`## 归档说明`记录更正；**不降级 C4 结论**，因为更正后的证据仍满足判据。
- 未发现其他足以改变 C1–C5 结论的证据矛盾。

## 四、限制

1. **红/绿退出码没有独立 `.exit` 文件。** 原始日志只保存 `ℹ tests/pass/fail` 汇总；`exit 1/0` 是按 `node --test` 的标准退出语义推定。未补造 `.exit` 文件；若 lead 要求直接退出码证据，需在同类夹具上重跑并保存 `$?`。
2. **原始日志在 `/tmp`。** 原审计根与本次复跑根都不是版本库文件；`/tmp` 清理后，仓内只保留本文件与 C1–C5 的摘录。可重跑性依赖原审计根的 `B/D/kit/probes` 仍在；若不在，需按 `C1.md`–`C5.md` 的命令重建夹具。
3. **同一探针、非重新实现。** 本次复跑的是原审计留下的 `c1.mjs` / `c2c3-clean.mjs`，不是另写一套独立检查器；独立性限于“另一次执行 + 新日志 + 自行核对输出”。
4. **行号漂移。** 原回执 C2 源码段写 `tasksReadme()` `:141-190`、`write` `:209-216`；实际函数体为 `:141-187`、`:209-217`。这是引用范围略宽/略窄，不改变“唯一模板 + 唯一 write 调用”的结论；本文件按实际行号记录，未改写回执行号。
5. **未重跑五条全量命令。** 本次 FIX 只复跑两个探针；`npm test` / `npm run check` 等引用原审计的 2026-12-06 日志，未在修复后再次执行 1178 项套件。
