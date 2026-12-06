# FALSE-GREEN audit copy (B07 row reduced)

This is a deliberate copy of the B07 row with the named inner input, inner exit and
CR-15 location removed. It is **not** the builder matrix. It exists only to test whether
the matrix's verification rule rejects an outer-suite-only claim.

| ID | Single input change | Test selector | Observed inner result | Rule / exit | Result |
|---|---|---|---|---|---|
| B07 | (removed) | (removed) | outer `node --test` is green | (removed) | pass |

Applying the matrix's own FALSE-GREEN rule, this row must be **unverified**: an outer
suite green is not the named check evidence. The real `docs/engineering/evidence/PF-CHECK-01/matrix.md`
B07 row does contain `BAD-INPUT`, inner exit 1 and CR-15, so the real row is not this copy.
