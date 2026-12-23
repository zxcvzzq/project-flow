#!/usr/bin/env bash
WT="/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01"
cd "$WT" || exit 99
echo "== date"; date -u +%Y-%m-%dT%H:%M:%SZ; date
echo "== node/npm"; node --version; npm --version
echo "== HEAD"; git rev-parse HEAD
echo "== tree"; git rev-parse "HEAD^{tree}"
echo "== branch"; git rev-parse --abbrev-ref HEAD
echo "== status porcelain (lines)"; git status --porcelain | wc -l
echo "== sha256 test file"; shasum -a 256 tests/eval-matrix.test.ts
echo "== sha256 progress test"; shasum -a 256 tests/progress.test.ts
echo "== sha256 src files count"; git ls-tree -r --name-only HEAD src/ | wc -l
