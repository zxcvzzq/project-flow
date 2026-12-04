#!/bin/sh
# Independent audit scenario (PF-EFF-05-AUD V1): base -> D1 implement -> D2 receipt-only seal -> D3 post-seal code commit.
set -e
R=/tmp/pf-eff-05-aud-v1/scenario
cd "$R"
git init -q -b main
git config user.name "Audit Scenario"
git config user.email "audit@example.com"
git config commit.gpgsign false
mkdir -p src docs/engineering/evidence/T-AUD docs/engineering/tasks
printf 'export const value = 1;\n' > src/app.ts
printf 'export const other = 1;\n' > src/other.ts
git add -A && git commit -qm baseline
BASE=$(git rev-parse HEAD)
printf 'export const value = 2;\n' > src/app.ts
printf '# Evidence K1\n\nnode --test tests/x.test.ts exit 0\n' > docs/engineering/evidence/T-AUD/K1.md
git add -A && git commit -qm implement
D1=$(git rev-parse HEAD)
BLOB=$(git rev-parse "HEAD:docs/engineering/evidence/T-AUD/K1.md")
cat > docs/engineering/tasks/交付-T-AUD.md <<RECEIPT
---
title: 交付记录 · T-AUD
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-12-04
verified_against: $D1
---

# 交付记录：T-AUD

## 变更文件

- \`src/app.ts\`
- \`docs/engineering/evidence/T-AUD/K1.md\`
- \`docs/engineering/tasks/交付-T-AUD.md\`

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 K1 通过。

## 未验证

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。

## 交付事实

\`\`\`json
{
  "base": "$BASE",
  "head": "$D1",
  "changedCount": 2,
  "commands": [
    { "command": "node --test tests/x.test.ts", "exitCode": 1, "total": 3, "passed": 1, "failed": 2 },
    { "command": "node --test tests/x.test.ts", "exitCode": 0, "total": 3, "passed": 3, "failed": 0 }
  ],
  "evidence": [
    { "path": "docs/engineering/evidence/T-AUD/K1.md", "blob": "$BLOB" }
  ]
}
\`\`\`
RECEIPT
git add -A && git commit -qm "receipt seal"
D2=$(git rev-parse HEAD)
printf 'export const value = 3;\n' > src/app.ts
git add -A && git commit -qm "post-seal code change"
D3=$(git rev-parse HEAD)
cat > /tmp/pf-eff-05-aud-v1/task.json <<TASK
{
  "id": "T-AUD",
  "title": "Independent audit scenario",
  "role": "builder",
  "criteria": [
    { "id": "K1", "statement": "criterion 1", "evidence": "docs/engineering/evidence/T-AUD/K1.md" }
  ],
  "allowed_paths": ["src/app.ts", "docs/engineering/tasks/交付-T-AUD.md", "docs/engineering/evidence/T-AUD/**"],
  "forbidden_paths": [],
  "reviewer": "审查人"
}
TASK
printf 'BASE=%s\nD1=%s\nD2=%s\nD3=%s\nBLOB=%s\n' "$BASE" "$D1" "$D2" "$D3" "$BLOB" > /tmp/pf-eff-05-aud-v1/shas.txt
cat /tmp/pf-eff-05-aud-v1/shas.txt
