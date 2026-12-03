# 审计命令与退出码（按执行顺序）

环境：macOS arm64，Node v24（node src/cli.ts 直跑），python3 标准库。主工作树 /Applications/My_everything/dsh/project-flow-routing-02c0-aud（HEAD 574f866）；隔离克隆 /tmp/pf-02c0-aud-MsYavC/repo（checkout b796ac4，git clone --no-hardlinks，不改主仓）。

| # | 命令 | exit | 关键输出 |
|---|---|---|---|
| 1 | node src/cli.ts auto status --json | 0 | receipt blocked（待写），gate missing |
| 2 | git show --stat d99d794 / b796ac4 / 6dadb17 / 574f866 | 0 | D1=3、D2=8、setup=2、AUD setup=2 文件 |
| 3 | python3 -I recompute.py cases.json recompute-run1.json | 0 | queries=29 candidateRows=39 |
| 4 | python3 -I recompute.py cases.json recompute-run2.json | 0 | 同上 |
| 5 | cmp recompute-run1.json recompute-run2.json | 0 | 逐字节一致 |
| 6 | shasum -a 256（输入+独立输出，读 expected 前） | 0 | shas.txt 第一段 |
| 7 | python3 -I compare.py | 0 | checks=398 errors=0 |
| 8 | python3 -I …/PF-ROUTING-02C0/replay.py（两次） | 0/0 | 与 replay.txt cmp 逐字节一致；两跑一致 |
| 9 | shasum -a 256（M5 表 9 项） | 0 | 全部相符 |
| 10 | git ls-files -z -c -o --exclude-standard '*.json' \| node 严格解析扫描 | 0 | total=103 parseOk=101 负夹具 2 按预期拒绝 |
| 11 | check-return 02C0 --base=6dadb17（当前 HEAD） | 1 | 13×CR-12（AUD setup+审计证据混入 diff，已知模式） |
| 12 | git clone --no-hardlinks . /tmp/…/repo && checkout b796ac4 | 0 | 工作树干净（porcelain 0 行） |
| 13 | check-return 02C0 --base=6dadb17（隔离克隆 b796ac4） | 0 | errors=0 warnings=0，stderr 空 |
| 14 | git diff --name-only 6dadb17 b796ac4 | 0 | 恰 11 路径；代码/配置路径 0 |
| 15 | node --test tests/*.test.ts（隔离克隆） | 0 | 691 pass / 0 fail，95.2s |
| 16 | check-return --task=/tmp/bad.task.json（`{ invalid`） | 2 | error.code=input，line 1 column 3，stderr 空 |
| 17 | check-return --base=refs/pf-fixture/02c0-invalid | 2 | error.code=input，stderr 空 |
| 18 | python3 概率和检查 | 0 | max|ΣP−1|=1.11e−16 |

本审计自身收尾：check-return（AUD 包，--base=HEAD）与 stage/commit 见回执验证证据节。
