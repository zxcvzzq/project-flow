#!/bin/sh
# Run DSH headless for Project Flow. DSH's headless profile does not share the
# GUI credential service, so supply DEEPSEEK_API_KEY. If it is absent, reuse the
# project's KIE_LLM_API_KEY from .env in the working directory (secret never
# printed). The task prompt is read from stdin.
set -eu
mode=${1:?usage: dsh-headless.sh <read-only|workspace-write>}
if [ -z "${DEEPSEEK_API_KEY:-}" ] && [ -f .env ]; then
  key=$(grep -E '^(DEEPSEEK_API_KEY|KIE_LLM_API_KEY)=' .env | head -n 1 | cut -d= -f2-)
  key=$(printf '%s' "$key" | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")
  if [ -n "$key" ]; then
    DEEPSEEK_API_KEY=$key
    export DEEPSEEK_API_KEY
  fi
fi
exec npx --yes @deepseek-ai/dsh@0.2.2-rc.5 headless --permission-mode "$mode" --approval-policy never -
