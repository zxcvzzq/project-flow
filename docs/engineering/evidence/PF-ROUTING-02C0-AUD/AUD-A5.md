# AUD-A5 · 独立复算与可重复

顺序合规（红线 1）：hand-calc.md 与 recompute.py/run1/run2/shas.txt 全部落盘之后才首次读取 expected.json；expected 未作为任何计算输入；builder 回执/M1–M5 仅在对照阶段阅读，未用于推导。

- 独立复算：recompute.py 为通用规则实现（可见性→eventId 去重→supersedes 解析→尝试终值→同根折叠→D/Q/R→截断→选窗→概率），只读 cases.json。输出 29 查询、39 行候选（M1 17 + M2 4 + M3 6 + M4 12）。
- 两次重算：run1 与 run2 `cmp` 逐字节一致（sha256 同为 dc2b646f…）。
- 对照：compare.py 逐字段比较 samples 向量、historyAdjustment、baseScore、score、relativeWeight、probability（tol=0 逐位相等）、displayPercent、exactProbabilities、excluded、eligibleTaskOrder、primary/fallbackOrder、rComponents、dComponents → checks=398 errors=0，exit 0。
- JSON 可解析：全仓扫描 103 个 JSON（交付时 100 + 本审计 2 个输出 + AUD setup 任务包），101 解析成功，2 个既有负夹具（tests/fixtures/brief/bad.json、tests/fixtures/score/bad/malformed.json）按预期拒绝，exit 0。cases/expected/两任务包均解析成功。
- replay.py 与 replay.txt：在交付树重跑 `python3 -I …/replay.py` 两次 exit 0，输出与冻结 replay.txt 逐字节一致（cmp 通过），两次重跑亦逐字节一致；末行 "matched 29 queries and 39 candidate rows"。
- SHA：输入/输出 SHA-256 见 shas.txt（两段：读 expected 前、后）。M5 表中 9 个 SHA（计划、02A 审查、任务包、任务书、D1 三件、replay.py/txt）全部复核相符。
- 手算与脚本分别落盘：hand-calc.md（人工推导，含两处心算近似精度补记）与 recompute-run*.json（脚本）独立存在且逐项一致。

结论：A5 成立。
