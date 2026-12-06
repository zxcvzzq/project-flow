# C5 只读、回执与质量 — PF-STAGE-AUD-01

## 1. 收口命令

```
node src/cli.ts check-return --repo=. --task=docs/engineering/tasks/PF-STAGE-AUD-01.task.json --receipt=docs/engineering/tasks/交付-PF-STAGE-AUD-01.md --base=HEAD --json
```

## 2. 先红（骨架阶段，真实输出）

RED-EXIT=1；stdout `{"errors":1,"warnings":1}`：
- error CR-06: No red-before-green record: need "先红" before "后绿", or exit 1 before exit 0
- warning CR-12: declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-STAGE-AUD-01.md`
- stderr（非阻断）：EXP-01 未闭合提示（骨架 本次发现 为占位文字）。
原始 JSON 存 /tmp/stage-aud-red.json（会话外，lead 可要求补交；本包判据只要求记录 exit 与 findings 原文，已满足）。

## 3. 后绿（终稿）

ATTEMPT-EXIT=0；stdout summary={"errors":0,"warnings":1}：
- warning CR-12: declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-STAGE-AUD-01.md`（预期：回执自身被排除在实际变更之外，属声明性条目）
- stderr 无（EXP-01 经验闭环已闭合、自决/人工复核两节存在）。



最终复跑（注入 status/green 记录后）：FINAL-EXIT=0，summary={"errors":0,"warnings":1}，唯一 warning 仍为上述 CR-12 条目，stderr 为空——后绿成立且稳定。

## 4. 写入范围证明

```
$ git status --porcelain -uall
?? docs/engineering/evidence/PF-STAGE-AUD-01/chain.md
?? docs/engineering/evidence/PF-STAGE-AUD-01/evidence-reachability.md
?? docs/engineering/evidence/PF-STAGE-AUD-01/independence.md
?? docs/engineering/evidence/PF-STAGE-AUD-01/receipt-quality.md
?? docs/engineering/evidence/PF-STAGE-AUD-01/version-hash.md
?? docs/engineering/experience/GEN-PF-STAGE-AUD-01.md
?? "docs/engineering/tasks/\344\272\244\344\273\230-PF-STAGE-AUD-01.md"
$ git diff --name-only
（空）
```

逐项对照 allowed_paths 五项：回执 1、证据目录 5、GEN 提案 1，无其他路径；未命中任何 forbidden_paths；`git diff --name-only` 为空证明零已跟踪文件被改。未 commit/push/gate/全量测试（定向 node 测试 0 个——本包无需）。

## 5. 回执结构核对（任务书 §10 十四节）

Review conclusion（首行 ACCEPTED 三选一）/ 一句话结果 / 逐条判据结论（C1–C5 全出现，CR-02）/ 变更文件（反引号逐行，CR-04 全在 allowed）/ 验证证据（先红+后绿，CR-06）/ Findings（P0/P1/P2+ID+位置+事实+影响+建议）/ 派单预算 / 未验证（CR-07，status=AUDITED 非 DONE 类）/ 自决记录 / 需要人工复核 / 经验系统交付检查（CR-09）/ 本次发现（CR-11 六字段）/ 需要决定（CR-13 六字段）/ 独立性记录。未写 ## 交付事实（requireCommit=false，避免 FACT-02 冲突）。front matter 六字段齐；owner=cc-qwen38-flash-audit-exec ≠ reviewer=lead（CR-08）。

## 6. 跨包结论与分级清单

- P0：无。
- P1：S-1（来源腿缺失：GATE 线台账 0 行、原始链 manifest 缺失、仓内 jsonl 各 1 行）。
- P2：S-2 criteria 再基线、S-3 verified_against 绑定风格不一致、S-4 DESIGN.md 声明后改写、S-5 1874e23 悬空（已知记载）、S-6 manifest auditor 槽口径。
- 跨包结论：**有条件收口**（对象腿完整可复现；条件与终裁归 lead）。原始裁决三包均为 CHANGES_REQUESTED，FIX 后 CONTRACT-01-FIX/CHECK-01-FIX/GATE-01B-FIX 为 ACCEPTED，PF-GATE-01B 全包 ACCEPTED_WITH_LIMITATION（C4 双端见证保留）。
