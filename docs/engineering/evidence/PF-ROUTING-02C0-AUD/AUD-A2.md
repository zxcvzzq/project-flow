# AUD-A2 · 权重与概率独立复核

| 项 | 独立推导 | expected | 判定 |
|---|---|---|---|
| 差 4 → 2:1 | M2 adaptive s=[1,5]，w=[2^(−4/4),1]=[0.5,1]；M4 auditor-before s=[2,−2] 同 | relativeWeight 0.5/1.0 | 成立 |
| 0.85 加权 + 0.15 均匀 | P=0.85·w/Σw+0.15/N，N=2 均匀项 0.075 | 公式一致 | 成立 |
| 精确分数 | Fraction(85,100)·(1/3)+15/200=43/120；·(2/3)+15/200=77/120；和=1（compare.py 用 fractions 独立验证） | exactProbabilities ["43/120","77/120"] | 成立 |
| 高分 64.17% | 77/120=0.641666… → f"{P*100:.2f}%"="64.17%" | displayPercent "64.17%" | 成立 |
| 未舍入值保留 | expected.probability 为全双精度（如 0.6416666666666666、0.7973120609010153）；我的 float 计算与之逐位相等（compare tol=0）；全部 adaptive 查询 max|ΣP−1|=1.11e−16 | 同 | 成立 |
| 固定 profile 保序 | M2 fixed 候选去重后 [a,b]，P=[1,0]，primary=a、fallbackOrder=[b]，分数仍记录 s=[1,5]，relativeWeight=null | 同 | 成立 |

证据：recompute-run1.json、compare.txt（checks=398 errors=0）、hand-calc.md M2 节。
结论：A2 成立。
