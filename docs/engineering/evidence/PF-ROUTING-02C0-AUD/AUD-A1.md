# AUD-A1 · 公式与锚点独立复核

对象：交付树 b796ac4，policy.md v1（sha 1ff99b37…）+ cases.json（sha 2db594da…）。
方法：先手算（hand-calc.md）并写通用评分脚本（recompute.py，只读 cases.json），落盘 run1/run2 后才读 expected.json；compare.py 逐字段对照，398 项检查 0 失配（compare.txt，exit 0）。

| 锚点 | 独立结果 [D,Q,R,raw,T] | expected | 判定 |
|---|---|---|---|
| 按时+验收+预注册节省 20%（(100−80)/100=0.20≥0.20） | [1,6,0,7,7]，Q bonus +2，合计 +7 | 同 | 成立 |
| 延期后验收（终态 −2 替代临时 −2，不叠加） | [−2,4,0,2,2]，−2+4=+2 | 同 | 成立 |
| 进程 0 但回执无效 / 提交无效 | [−5,0,0,−5,−5] 两例 | 同 | 成立 |
| 缺用量（measured=null）/ 缺预注册 | [1,4,0,5,5]，bonus=0，总 +5，Q 未记 +5 | 同 | 成立 |
| unknown legacy（legacyExitOnly） | [0,0,0,0,0]，不推断 +1 也不扣 −5，占样本 | 同 | 成立 |
| 单任务下限：d-lower 三尝试 −6−5−1=−12 → D clamp −6 | [−6,0,0,−6,−6] | 同 | 成立 |
| 单任务上限：caps c 每任务 raw 9 → T=8 | [1,4,4,9,8]×5 | 同 | 成立 |
| 五任务 H 两端：c H=+40、d H=−40（每任务 T=±8） | s=[40,−42] | 同 | 成立 |
| 去重：rx/rx-repeat 同根一次（Q=4−12=−8）；w-mid 同 eventId 重投一次；block-1-redelivery 同根一次 | 逐项复算一致 | 同 | 成立 |
| 截断顺序：冲销/折叠先于截断（d-q-same-root 先消 D −1 再汇总；changed-verdict 先折叠 −4/−6 取 −6；external-extension 先冲销再求和） | [0,−4,0,−4,−4]、[1,−6,0,−5,−5]、D=0 | 同 | 成立 |
| 反例（至少一个）：bonus-no-measurement / bonus-no-registration 拒绝 +2；w-upper-after / w-lower-before 出窗；self-claim / self-finding / self-replace 无效 | 脚本 notes 记录拒绝原因 | 同 | 成立 |

命令与退出码：`python3 -I recompute.py cases.json recompute-run1.json` exit 0（29 查询/39 行）；run2 exit 0；`cmp run1 run2` 逐字节一致；`python3 -I compare.py` exit 0，checks=398 errors=0。
结论：A1 成立。
