#!/bin/bash
set -u
ROOT=/Applications/My_everything/dsh/project-flow
WT="$ROOT/.worktrees/pf-run-evidence-02"
S5=d4c47c09549aaedc3bf3c3c353fc703d82b90b0d
I=e00901b20ffca12a405a503f8099af4d4fe53719
D=3b92d9ad2d5077a183834806b152b2da7243950b
H=875de72d2497ae75a272ab32fc353bab921a4dad
cd "$WT" || { echo cd_failed; exit 99; }
echo "== main HEAD =="
git -C "$ROOT" rev-parse HEAD; echo "main_head_exit=$?"
git -C "$ROOT" log -1 --format='%H %T %s'; echo "main_log_exit=$?"
echo "== worktree HEAD/branch =="
git rev-parse HEAD; echo "head_exit=$?"
git branch --show-current; echo "branch_exit=$?"
echo "== objects: type and tree =="
for rev in "$S5" "$I" "$D" "$H"; do
  t=$(git cat-file -t "$rev"); te=$?
  tree=$(git rev-parse "$rev^{tree}"); tre=$?
  subj=$(git show -s --format='%s' "$rev"); se=$?
  echo "$rev type=$t type_exit=$te tree=$tree tree_exit=$tre subject=$subj subject_exit=$se"
done
echo "== ancestry =="
git merge-base --is-ancestor "$S5" "$D"; echo "S5_is_ancestor_D_exit=$?"
git merge-base --is-ancestor "$I" "$D"; echo "I_is_ancestor_D_exit=$?"
git merge-base --is-ancestor "$S5" "$I"; echo "S5_is_ancestor_I_exit=$?"
git merge-base --is-ancestor "$H" "$S5"; echo "H_is_ancestor_S5_exit=$?"
git merge-base --is-ancestor "$H" "$D"; echo "H_is_ancestor_D_exit=$?"
echo "== branch pf-run-evidence-02 =="
git rev-parse pf-run-evidence-02; echo "branch_ref_exit=$?"
echo "== git log --reverse --format='%H %P %s' S5..D =="
git log --reverse --format='%H %P %s' "$S5..$D"; echo "log_exit=$?"
echo "== git rev-list --count S5..D =="
git rev-list --count "$S5..$D"; echo "count_exit=$?"
echo "== worktree status --porcelain -uall =="
git status --porcelain -uall; echo "status_exit=$?"
echo "== S5 vs D task/book diff =="
git diff --name-status --no-renames "$S5..$D" -- docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md
echo "task_book_diff_exit=$?"
echo "== I..D diff name-status =="
git -c core.quotePath=false diff --name-status --no-renames "$I..$D"; echo "id_diff_exit=$?"
echo "== receipt frontmatter =="
git show "$D:docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md" | awk 'NR==1{print;next} /^---$/{print;exit} {print}'; echo "receipt_fm_exit=$?"
