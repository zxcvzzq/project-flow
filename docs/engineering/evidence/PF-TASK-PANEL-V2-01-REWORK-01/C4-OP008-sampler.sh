#!/bin/bash
# 落盘说明：持久化 ps 日志时仅去除行尾填充空白（sed -E 's/[[:blank:]]+$//'），字段/内容原样（见 C4-exclusive-full-check.md §2）。
set -u
WT=/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-rework-01
OUT=/tmp/pf-rw-c4
mkdir -p "$OUT"
cd "$WT" || exit 90
{
  echo "== start_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "== head=$(git rev-parse HEAD)"
  echo "== tree=$(git rev-parse HEAD^{tree})"
  echo "== status_before:"
  git status --porcelain=v1 --branch
  echo "== node=$(node --version) npm=$(npm --version)"
  echo "== pre_ps:"
  ps -axo pid,ppid,etime,command | grep -E 'node --test|npm (run check|test)|npm test' | grep -v grep || true
} > "$OUT/C4-OP008-pre-ps.log" 2>&1
(
  /usr/bin/time -p npm run check
  echo "FULL_CHECK_EXIT=$?"
) > "$OUT/C4-full-check.log" 2>&1 &
CHECK_PID=$!
echo "== full_check_pid=$CHECK_PID"
n=0
while kill -0 "$CHECK_PID" 2>/dev/null; do
  sleep 20
  if kill -0 "$CHECK_PID" 2>/dev/null; then
    n=$((n+1))
    f=$(printf "%s/C4-OP008-mid-%02d-ps.log" "$OUT" "$n")
    { echo "== sample=$n utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"; ps -axo pid,ppid,etime,command | grep -E 'node --test|npm (run check|test)|npm test' | grep -v grep || true; } > "$f"
  fi
done
wait "$CHECK_PID"
RC=$?
{
  echo "== post_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "== waiter_exit=$RC"
  echo "== mid_samples=$n"
  echo "== post_ps:"
  ps -axo pid,ppid,etime,command | grep -E 'node --test|npm (run check|test)|npm test' | grep -v grep || true
  echo "POST_PS_MATCHES=$(ps -axo pid,ppid,etime,command | grep -E 'node --test|npm (run check|test)|npm test' | grep -v grep | wc -l | tr -d ' ')"
} > "$OUT/C4-OP008-post-ps.log" 2>&1
echo "== DONE rc=$RC mid=$n"
