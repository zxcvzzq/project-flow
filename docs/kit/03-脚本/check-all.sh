#!/usr/bin/env bash
# 通用检查执行器：命令来自仓库根 .agent-checks。
# 用法：./check-all.sh [--continue] [--timeout 秒]
set -uo pipefail

CONTINUE_ON_FAILURE=0
STEP_TIMEOUT=900
while [ $# -gt 0 ]; do
  case "$1" in
    --continue) CONTINUE_ON_FAILURE=1; shift ;;
    --timeout) STEP_TIMEOUT="${2:-900}"; shift 2 ;;
    *) echo "用法: $0 [--continue] [--timeout 秒]" >&2; exit 2 ;;
  esac
done

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "错误：不在 Git 仓库中。" >&2; exit 2; }
CONFIG="$ROOT/.agent-checks"
[ -f "$CONFIG" ] || { echo "错误：缺少 $CONFIG（从 .agent-checks.example 复制并配置）。" >&2; exit 2; }

LOG_ROOT="${AGENT_CHECKS_LOG_DIR:-$ROOT/.agent-checks-logs}"
RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)-$$"
LOG_DIR="$LOG_ROOT/$RUN_ID"
mkdir -p "$LOG_DIR" || { echo "错误：无法创建日志目录 $LOG_DIR" >&2; exit 2; }
REPORT="$LOG_DIR/report.tsv"
printf 'index\tresult\texit\tcommand\tlog\n' > "$REPORT"

# perl alarm 在 macOS/Linux 通常可用；若不可用，明确警告并无超时执行。
if command -v perl >/dev/null 2>&1; then
  run_step() { perl -e 'alarm shift; exec @ARGV or exit 127' "$STEP_TIMEOUT" bash -c "$1" </dev/null; }
else
  echo "警告：未找到 perl，超时保护不可用。" >&2
  run_step() { bash -c "$1" </dev/null; }
fi

echo "运行 ID：$RUN_ID"
echo "仓库：$ROOT"
echo "日志：$LOG_DIR"

index=0
failed=0
suspect=0
while IFS= read -r line || [ -n "$line" ]; do
  # 去除空行和纯注释行
  [ -z "${line//[[:space:]]/}" ] && continue
  case "$line" in \#*) continue ;; esac

  index=$((index + 1))
  log="$LOG_DIR/step-$(printf '%02d' "$index").log"
  mark=""
  case "$line" in
    *';'*) mark="SUSPECT"; suspect=$((suspect + 1)) ;;
  esac

  printf '[%s]%s 执行：%s\n' "$index" "${mark:+ ⚠ $mark}" "$line"
  run_step "$line" >"$log" 2>&1
  rc=$?
  if [ "$rc" -eq 0 ]; then
    result=PASS
    echo "[$index] PASS"
  else
    result=FAIL
    failed=$((failed + 1))
    echo "[$index] FAIL（退出码 $rc）"
    tail -n 40 "$log" || true
  fi
  safe="${line//$'\t'/ }"
  safe="${safe//$'\n'/ }"
  printf '%s\t%s\t%s\t%s\t%s\n' "$index" "$result" "$rc" "$safe" "$log" >> "$REPORT"

  if [ "$rc" -ne 0 ] && [ "$CONTINUE_ON_FAILURE" -eq 0 ]; then
    echo "遇到失败，停止；使用 --continue 继续执行其他检查。"
    break
  fi
done < "$CONFIG"

[ "$index" -eq 0 ] && { echo "错误：.agent-checks 中没有任何检查命令。" >&2; exit 2; }
echo "结果：执行 $index 项，失败 $failed 项，疑似裸分号 $suspect 项"
echo "报告：$REPORT"
[ "$failed" -gt 0 ] && exit 1
exit 0
