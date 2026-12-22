#!/bin/bash
set -u
cd /Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-01
echo "== HEAD/branch =="
git rev-parse HEAD; echo "head_exit=$?"
git branch --show-current
echo "== objects =="
for rev in 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1 1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc d5895a4607facd818103dab4c772ad8ebe0a226b 377e1c74ca7f99a0f44a535042c89bd9d2daee20; do
  t=$(git cat-file -t "$rev"); te=$?; tr=$(git rev-parse "$rev^{tree}")
  echo "$rev type=$t type_exit=$te tree=$tr"
done
git merge-base --is-ancestor 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1 d5895a4607facd818103dab4c772ad8ebe0a226b; echo "S4_is_ancestor_D_exit=$?"
git merge-base --is-ancestor 1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc d5895a4607facd818103dab4c772ad8ebe0a226b; echo "I_is_ancestor_D_exit=$?"
echo "== git log --reverse S4..D =="
git log --reverse --format='%H %P %s' 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1..d5895a4607facd818103dab4c772ad8ebe0a226b; echo "log_exit=$?"
echo "== branch pf-run-budget-01 =="
git rev-parse pf-run-budget-01
echo "== worktree status --porcelain -uall =="
git status --porcelain -uall; echo "status_exit=$?"
echo "== sha256 task/book at S4 and D =="
TMP=$(mktemp)
for rev in 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1 d5895a4607facd818103dab4c772ad8ebe0a226b; do
  for f in docs/engineering/tasks/PF-RUN-BUDGET-01.task.json "docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md"; do
    git show "$rev:$f" > "$TMP"; se=$?
    out=$(shasum -a 256 "$TMP" | cut -d' ' -f1)
    echo "$rev $f git_show_exit=$se sha256=$out"
  done
done
rm -f "$TMP"
echo "== worktree sha256 task/book =="
shasum -a 256 docs/engineering/tasks/PF-RUN-BUDGET-01.task.json "docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md"
echo "== final HEAD blob vs worktree blob/sha256 all diff paths =="
git -c core.quotePath=false diff --name-only 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1..HEAD | while IFS= read -r f; do
  g=$(git rev-parse "HEAD:$f"); w=$(git hash-object "$f"); s=$(shasum -a 256 "$f" | cut -d' ' -f1)
  if [ "$g" = "$w" ]; then m=SAME; else m=MISMATCH; fi
  echo "$f $m blob=$g sha256=$s"
done
echo "== task book frontmatter =="
sed -n '1,24p' "docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md"
echo "== DONE =="
