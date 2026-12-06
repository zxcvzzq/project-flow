#!/usr/bin/env bash
# PF-CHECK-01 INPUT-GUARD / BAD-MODE probe.
# Reads the approved task package, flips only check_contract.checks[0].evidenceMode
# to the invalid value "auto", then exercises dispatch --out and run with a local
# sentinel executor. Success requires: both entries exit 2 naming evidenceMode,
# empty stdout, no prompt/--out file, no executor sentinel and no runner ledger.
set -eu
PF_ROOT="${PF_ROOT:-$PWD}"
pf_cli="$PF_ROOT/src/cli.ts"
pf_pkg="$PF_ROOT/docs/engineering/tasks/PF-CHECK-01.task.json"
pf_tmp="$(mktemp -d)"
printf 'probe_dir=%s\n' "$pf_tmp"
mkdir "$pf_tmp/repo" "$pf_tmp/flow-home"
export FLOW_HOME="$pf_tmp/flow-home"
cd "$pf_tmp/repo"
git init -q

node --input-type=module - "$pf_pkg" <<'JS'
import fs from 'node:fs';
const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
pkg.check_contract.checks[0].evidenceMode = 'auto';
fs.writeFileSync('bad.task.json', JSON.stringify(pkg));
const config = {
  schemaVersion: 1,
  executors: { local: { command: [
    process.execPath, '-e',
    "require('node:fs').writeFileSync('executor-started','started')"
  ] } },
  models: { probe: { executor: 'local', model: 'fixture' } },
  profiles: { probe: { prefer: ['probe'] } },
  retry: { maxAttempts: 1 }
};
fs.writeFileSync('models.json', JSON.stringify(config));
JS

probe() {
  local label="$1" rc=0
  shift
  node "$pf_cli" "$@" >"$pf_tmp/$label.stdout" 2>"$pf_tmp/$label.stderr" || rc=$?
  printf '%s exit=%s\n' "$label" "$rc"
  test "$rc" -eq 2
  grep -F 'evidenceMode' "$pf_tmp/$label.stderr"
  test ! -s "$pf_tmp/$label.stdout"
}
probe dispatch dispatch --task=bad.task.json --executor=codex --out="$pf_tmp/prompt.md"
probe run run --dir=. --task=bad.task.json --models=models.json --profile=probe
test ! -e "$pf_tmp/prompt.md"
test ! -e executor-started
test -z "$(find "$pf_tmp/repo" "$FLOW_HOME" \( -name agent-runs.jsonl -o -name quota.jsonl \) -print)"
printf 'BAD-MODE: no prompt, output file, executor sentinel or runner ledger\n'
