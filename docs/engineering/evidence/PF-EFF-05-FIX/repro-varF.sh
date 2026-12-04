#!/bin/sh
# Build a sealed temp repo scenario (like PF-EFF-05-AUD varF) at $1
set -e
REPO="$1"
rm -rf "$REPO"
mkdir -p "$REPO/src" "$REPO/docs/engineering/tasks" "$REPO/docs/engineering/evidence/T-VARF"
cd "$REPO"
git init -q -b main .
git config user.name scenario
git config user.email s@example.com
git config commit.gpgsign false
echo 'export const value = 1;' > src/app.ts
echo 'export const other = 1;' > src/other.ts
git add -A && git commit -qm baseline
BASE=$(git rev-parse HEAD)
echo 'export const value = 2;' > src/app.ts
printf '# evidence K1\n\nok\n' > docs/engineering/evidence/T-VARF/K1.md
git add -A && git commit -qm implement
HEAD_SHA=$(git rev-parse HEAD)
EV_BLOB=$(git rev-parse HEAD:docs/engineering/evidence/T-VARF/K1.md)
cat > /tmp/pf-eff-05-fix-v1/task.json <<JSON
{"id":"T-VARF","title":"varF","role":"builder","criteria":[{"id":"K1","statement":"s","evidence":"docs/engineering/evidence/T-VARF/K1.md"}],"allowed_paths":["src/app.ts","docs/engineering/tasks/交付-T-VARF.md","docs/engineering/evidence/T-VARF/**"],"forbidden_paths":[],"reviewer":"审查人"}
JSON
cat > "docs/engineering/tasks/交付-T-VARF.md" <<MD
---
title: 交付记录 · T-VARF
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-12-04
verified_against: $HEAD_SHA
---

# 交付记录：T-VARF

## 变更文件

- \`src/app.ts\`
- \`docs/engineering/evidence/T-VARF/K1.md\`
- \`docs/engineering/tasks/交付-T-VARF.md\`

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
  "head": "$HEAD_SHA",
  "changedCount": 2,
  "commands": [{ "command": "node --test tests/x.test.ts", "exitCode": 0, "total": 12, "passed": 12, "failed": 0 }],
  "evidence": [{ "path": "docs/engineering/evidence/T-VARF/K1.md", "blob": "$EV_BLOB" }]
}
\`\`\`
MD
git add -A && git commit -qm receipt
echo "BASE=$BASE"
echo "D1=$HEAD_SHA"
echo "D2=$(git rev-parse HEAD)"
echo "COMMITTED_RECEIPT_BLOB=$(git rev-parse HEAD:docs/engineering/tasks/交付-T-VARF.md)"
