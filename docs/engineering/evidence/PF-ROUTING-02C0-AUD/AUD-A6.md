# AUD-A6 · 交付边界与质量门

以交付树 b796ac4 为对象（红线 4）：

- D1（6dadb17→d99d794）：仅 policy.md、cases.json、expected.json 三文件（git show --stat）。
- D2（d99d794→b796ac4）：仅 M1–M5.md、replay.py、replay.txt、交付-PF-ROUTING-02C0.md 八文件。
- `git diff --name-only 6dadb17 b796ac4` 恰 11 个路径（d1d2-paths.txt），全部在 02C0 任务包 allowed_paths 内；src/tests/sql/apps/packages/services/scripts/plugin/skills/config/models/.flow.json/gate.json 改动数 = 0。
- 无 push：分支 routing-02c0-aud 无 upstream；本审计未 push。无正式 gate：docs/engineering/evidence/gate-latest.json 不存在（auto status gate=missing）。
- check-return（固定 base 6dadb17）：
  - 在 /tmp 隔离克隆（git clone --no-hardlinks，checkout b796ac4，工作树干净）执行：exit 0，{"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}，stderr 0 字节（check-return-02c0-at-b796ac4.json）。
  - 在当前 HEAD 574f866 直接执行会 exit 1 / 13 个 CR-12 error：diff 混入 AUD setup 两文件与本审计证据文件（check-return-02c0-at-current-head.json）。这是 02A 审查 F-AUD-01 同类已知模式，非交付缺陷；权威结果以交付树为准。lead 封包后如需在最终 HEAD 复检，应把后续 setup 纳入基线或在隔离树执行。
- 负例复现（隔离克隆）：无效 task JSON → exit 2，error.code=input，定位 line 1 column 3，stderr 空（neg-invalid-task.json）；无效 base refs/pf-fixture/02c0-invalid → exit 2，error.code=input，stderr 空（neg-invalid-base.json）。均无栈迹。
- 测试：隔离克隆 b796ac4 `node --test tests/*.test.ts` exit 0，691/691 通过（npmtest-b796ac4.txt），与 M5 声明一致。typecheck/完整 npm run check 未由审计复跑（见未验证）。
- 回执形式：交付-PF-ROUTING-02C0.md 六字段 front matter、逐条判据 M1–M5、变更文件 10 路径+回执自身、未验证/自决记录/需要人工复核/经验系统交付检查/本次发现齐备；未验证项（归档副本首跑 1 失败、真实事件/抽样/跨平台/正式 gate 未验、requireCommit 提交契约由 lead 封包完成）如实列出。

结论：A6 成立。
