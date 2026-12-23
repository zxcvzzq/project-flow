#!/bin/bash
# Independent AUD OP-008 process sampler (read-only ps scan every ~2s).
LOG="$(dirname "$0")/c4-process-samples.log"
printf 'sampler_start %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$LOG"
end=$((SECONDS + 720))
while [ $SECONDS -lt $end ]; do
  printf '%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$LOG"
  ps -axo pid,ppid,etime,command | grep -E 'node --test|npm run check|npm test|tests/[A-Za-z0-9._-]+\.test\.ts' | grep -vE 'grep|c4-sampler' >> "$LOG" || true
  sleep 2
done
printf 'sampler_end %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$LOG"
