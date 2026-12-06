# PF-GATE-01B-FIX-AUD · F-02 archive hash-chain correction

- Task: `PF-GATE-01B-FIX-AUD`, criterion `F-02`.
- Fixed objects: `D=4ddff18fb9eda8c7a0c45442a59d9815c789f610`, `D_FIX=6d7cc6d448ce73882f8959c9187216d5dc38332d`; original audit `V=3cd20f2b3c5b00de079561a295ff9e0a54dda992`.
- Method: read both DESIGN blobs by Git object; issue twice on one fresh fixture with the D_FIX CLI; recompute both index rows with an auditor-written SHA-256 of the documented canonical payload (no import of `gateIndexEntryHash`); compare with the original audit's `C3-CHAIN-TWO-RUNS` record.
- Raw results: `raw/chain-d.json`, `raw/chain-dfix.json`, `fixtures/chain.mjs`; original audit record `project-flow-gate01b-aud/docs/engineering/evidence/PF-GATE-01B-AUD/raw/formal-probe.json`.

## 1. DESIGN blobs and sections

| Item | D | D_FIX |
|---|---|---|
| `docs/DESIGN.md` blob | `784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c` | `76386ab33244c414fcba29af90d3766baeb488be` |
| §5.9.1 heading | line 419 | line 419 |
| §5.9.1 index rule | line 429: "`prevHash` is `null` for the first row and the previous `entryHash` afterwards" | identical |
| §6.7.1 heading | line 1073 | line 1073 |
| §6.7.1 direction sentence | line 1083: "The first row's `entryHash` therefore commits every later link transitively." | line 1083: "Each later row's `entryHash` commits the previous row; the last row transitively commits the whole chain." |

`git diff 4ddff18 6d7cc6d -- docs/DESIGN.md` is exactly one changed line (`index 784dba8..76386ab`): only that sentence. §5.9.1 is unchanged and already states the correct rule (later `prevHash` points at the previous `entryHash`).

## 2. Two real issuances on one fixture (D_FIX)

The probe builds one repository/archive outside the checkout and runs the real CLI twice with runIds `11110001` and `22220002` (exit 0 and 0). The archive `index.jsonl` contains exactly two lines:

```json
{"schemaVersion":1,"runId":"11110001","issuedAt":"2026-12-06T05:49:39.022Z","credentialSha256":"dd9781af387c9649ecc7706d3c1598d3fbc099116bd2222f9550b65494a65c6a","prevHash":null,"entryHash":"f84353103256351beb7eea2cb653f301943ac5226ab506ea294805e8e2e87ead"}
{"schemaVersion":1,"runId":"22220002","issuedAt":"2026-12-06T05:49:39.336Z","credentialSha256":"afe9c1dab6af0a5e6b4727e02def6b4c5c8b617326f06d93a47528842cf2ad39","prevHash":"f84353103256351beb7eea2cb653f301943ac5226ab506ea294805e8e2e87ead","entryHash":"78dde17a9cdd80ea1d414db45c97b69111b7e9243f2f0d06d17f52ae0edfa8d6"}
```

Independent recomputation (SHA-256 of the compact UTF-8 JSON in the fixed key order `schemaVersion,runId,issuedAt,credentialSha256,prevHash`, entryHash excluded):

```text
row1 keys order = [schemaVersion,runId,issuedAt,credentialSha256,prevHash,entryHash]  match
row1 payload = {"schemaVersion":1,"runId":"11110001","issuedAt":"2026-12-06T05:49:39.022Z","credentialSha256":"dd9781af…","prevHash":null}
row1 computed = f84353103256351beb7eea2cb653f301943ac5226ab506ea294805e8e2e87ead
row1 recorded = f84353103256351beb7eea2cb653f301943ac5226ab506ea294805e8e2e87ead  match
row2 keys order = [schemaVersion,runId,issuedAt,credentialSha256,prevHash,entryHash]  match
row2 payload = {"schemaVersion":1,"runId":"22220002","issuedAt":"2026-12-06T05:49:39.336Z","credentialSha256":"afe9c1da…","prevHash":"f8435310…"}
row2 computed = 78dde17a9cdd80ea1d414db45c97b69111b7e9243f2f0d06d17f52ae0edfa8d6
row2 recorded = 78dde17a9cdd80ea1d414db45c97b69111b7e9243f2f0d06d17f52ae0edfa8d6  match
```

Field-by-field commitment:

| Check | Result |
|---|---|
| row1 `prevHash` is `null` | true |
| row2 `prevHash` equals row1 `entryHash` | true (`f8435310…`) |
| row2 own `entryHash` differs from row1 `entryHash` | true |
| row2 `credentialSha256` equals the raw bytes of `archive/22220002/credential.json` | true (`afe9c1da…`) |
| row1 `credentialSha256` equals the raw bytes of `archive/11110001/credential.json` | true (`dd9781af…`) |
| direction | later row commits the earlier row; the first row commits no later row; the last row transitively commits the whole chain |

The same two-issuance probe on D also produced two rows with the same direction (row2 `prevHash` = row1 `entryHash` = `d100c993…`, row2 `entryHash` = `889e60c6…` in `raw/chain-d.json`); the archive code is not changed by the fix, only the DESIGN sentence.

## 3. Cross-check with the original audit (V)

From `project-flow-gate01b-aud/.../raw/formal-probe.json` record `C3-CHAIN-TWO-RUNS`:

- note: `firstExit=0 secondExit=0 rows=2 prevHash2=6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a entryHash1=6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a`;
- recorded second row: `runId=ffff6666`, `credentialSha256=b8502cdc…`, `prevHash=6bda133f…`, `entryHash=2c7ee3ca806f3262bc3432580e412899ce5eeba18e4146b8bc457ab87dbb8f37`;
- audit index file: 578 bytes, two rows.

Independent recomputation of V's second row from its recorded fields:

```text
computed = 2c7ee3ca806f3262bc3432580e412899ce5eeba18e4146b8bc457ab87dbb8f37
recorded = 2c7ee3ca806f3262bc3432580e412899ce5eeba18e4146b8bc457ab87dbb8f37  match
row2 prevHash == note entryHash1 (6bda133f…)  true
```

So V's own original data also has the later row committing the earlier row; the old §6.7.1 sentence ("first row … commits every later link") contradicted V's data, and the new sentence matches it. `regression.md` cites the same record and the same two hashes.

## 4. Verdict

**Met.** D and D_FIX DESIGN blobs differ by exactly the defective sentence; §5.9.1 and §6.7.1 now agree; the real two-row index recomputes field-for-field with the later row committing the previous row; V's original record recomputes to the same direction and its recorded hashes match. The builder's `regression.md` values (`6bda…`, `2c7e…`, blob ids) are correct.

## 5. Limits

- "Two-row" evidence comes from a synthetic fixture archive, not a production archive; the chain algorithm and field order are the same code path, and V's original independent archive record is cited for cross-check.
- Only two rows were checked; longer-chain and truncation behavior are outside this criterion (and were covered by the original audit's C3, which was already `Met`).
