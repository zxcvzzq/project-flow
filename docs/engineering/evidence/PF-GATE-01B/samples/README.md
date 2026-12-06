# PF-GATE-01B fixture samples

These artifacts were produced by a local, isolated fixture repository
(`/Applications/My_everything/dsh/project-flow-gate01b/.scratch/gate01b/evidence-probe/case.hal0o9`). They are FIXTURE evidence, not a real target or a real
production approval. The builder can create them because they live inside the
workspace; the real out-of-repo custody boundary is recorded in
`boundary.md` / `boundary-probe.txt`.

- `success-fixture/`: complete successful signing sample (approval, report,
  credential, one-chain index row).
- `wrong-exit-fixture/report.json`: failed formal run with the second step's
  actual exit 0 against expected 1 and the third step skipped.
- `env-fail-fixture/report.json`: environment pre-check failure with all steps
  skipped.
