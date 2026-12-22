#!/bin/bash
set -u
cd /Applications/My_everything/dsh/project-flow
E=docs/engineering/evidence/PF-STAGE-AUD-11
WT=.worktrees/pf-run-budget-evidence-01
T=docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01
OUT=$E/aud11-external-red-analysis.txt
: > "$OUT"
echo '=== external red-before.log summary lines' >> "$OUT"
grep -nE '^ℹ|duration_ms' /tmp/pf-run-budget-evidence-01-red-before.log | head -10 >> "$OUT"
echo '=== external unique failing test names' >> "$OUT"
grep -E '^✖ C[0-9]' /tmp/pf-run-budget-evidence-01-red-before.log | sed -E 's/ \([0-9.]+ms\)$//' | sort -u >> "$OUT"
echo "external_unique_failing=$(grep -E '^✖ C[0-9]' /tmp/pf-run-budget-evidence-01-red-before.log | sed -E 's/ \([0-9.]+ms\)$//' | sort -u | wc -l | tr -d ' ')" >> "$OUT"
echo '=== committed red-before-green.log listed failing names' >> "$OUT"
grep -E '^✖' "$WT/$T/red-before-green.log" | sed -E 's/ \([0-9.]+ms\)$//' | sort -u >> "$OUT"
echo "committed_listed=$(grep -E '^✖' "$WT/$T/red-before-green.log" | sed -E 's/ \([0-9.]+ms\)$//' | sort -u | wc -l | tr -d ' ')" >> "$OUT"
echo '=== binding checks' >> "$OUT"
echo 'external logs contain cwd/commit header lines (count):' >> "$OUT"
for f in /tmp/pf-run-budget-evidence-01-red-before.log /tmp/pf-run-budget-evidence-01-full-check.log /tmp/pf-run-budget-evidence-01-full-check-2.log /tmp/pf-run-budget-evidence-01-check-return.log; do printf '%s %s\n' "$f" "$(grep -cE '^(pwd|git |\$ |COMMIT|HEAD|cwd|CWD|[0-9a-f]{40})' "$f" || true)" >> "$OUT"; done
echo 'full-check-2 FULL_EXIT line:' >> "$OUT"
grep -n 'FULL_EXIT' /tmp/pf-run-budget-evidence-01-full-check-2.log >> "$OUT"
echo 'full-check-1 summary lines (truncated run):' >> "$OUT"
grep -nE '^ℹ (tests|pass|fail|cancelled|skipped|todo|duration_ms)' /tmp/pf-run-budget-evidence-01-full-check.log | tail -10 >> "$OUT"
echo 'external check-return log lines:' >> "$OUT"
wc -l < /tmp/pf-run-budget-evidence-01-check-return.log >> "$OUT"
cat /tmp/pf-run-budget-evidence-01-check-return.log >> "$OUT"
echo '=== target receipt fields' > $E/aud11-receipt-fields.txt
echo '--- frontmatter' >> $E/aud11-receipt-fields.txt
sed -n '1,8p' "$WT/docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md" >> $E/aud11-receipt-fields.txt
echo '--- top-level headings' >> $E/aud11-receipt-fields.txt
grep -n '^## ' "$WT/docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md" >> $E/aud11-receipt-fields.txt
echo '--- criterion verdicts (first 60 chars)' >> $E/aud11-receipt-fields.txt
grep -nE '^\| C[1-6] ' "$WT/docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md" | cut -c1-60 >> $E/aud11-receipt-fields.txt
echo '--- unverified section raw' >> $E/aud11-receipt-fields.txt
sed -n '67,70p' "$WT/docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md" >> $E/aud11-receipt-fields.txt
echo '--- changed files count' >> $E/aud11-receipt-fields.txt
node -e "const fs=require('fs'); const s=fs.readFileSync('$WT/docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md','utf8'); const lines=s.split('\n'); const st=lines.findIndex(l=>l.trim()==='## 变更文件'); let n=0; for(let i=st+1;i<lines.length;i++){ if(lines[i].startsWith('## ')) break; if(/^- \x60/.test(lines[i])) n++; } console.log('changed_entries='+n);" >> $E/aud11-receipt-fields.txt
echo capture_done
wc -c $E/aud11-external-red-analysis.txt $E/aud11-receipt-fields.txt
