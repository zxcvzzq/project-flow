# cross-order fixture (PF-OBS-01A3-FOLLOWUP F1)

Two versions of the same logical receipt (`docs/engineering/tasks/交付-CROSS.md`, projected
from `OLD.md` / `NEW.md` by `tests/project-status-core.test.ts`) whose ordering is deliberately
inverted:

| file | front matter last_verified | sha256 |
|---|---|---|
| OLD.md | 2026-11-30 | 915c4077… (lexicographically SMALLER) |
| NEW.md | 2026-12-01 | a7825cde… (lexicographically LARGER) |

The pre-FOLLOWUP projection picked the lexicographically smallest content hash, which here is the
OLD version; the provable-date rule must pick NEW. Markers were brute-forced so the hash order is
opposite to the date order, and the hashes above are stable: do not edit the file bodies (the
marker line is what pins the hash relation).
