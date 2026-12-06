# PF-AUTHOR-01A legacy byte-identical check

Same repository, same fixture (`tests/fixtures/brief/valid.json`, no `authoring`), before the
implementation (captured at the start of the task) and after it:

```
node src/cli.ts brief --task=tests/fixtures/brief/valid.json > brief.stdout 2> brief.stderr
node src/cli.ts dispatch --task=tests/fixtures/brief/valid.json > dispatch.stdout 2> dispatch.stderr
diff -u legacy-before/<name> legacy-after/<name>
```

Observed exit codes: `brief=0`, `dispatch=0` both before and after; every `diff -u` exited 0
(empty diff). The SHA-256 digests of the four before/after pairs are identical:

| Output | Before = After SHA-256 |
|---|---|
| brief.stdout | 3d45f881b5085acfa9c3b9309e29feb067c14fd5a4e7383562b528bf458279a7 |
| brief.stderr | 8c6c80ef39431738d6d9342a5ffeda09660fe021f385e0200a03b93e2d9aa7df |
| dispatch.stdout | 1450292265584b12f6be572e31a29553275844e04d35f2fc6dbcc636705bae8a |
| dispatch.stderr | 8c6c80ef39431738d6d9342a5ffeda09660fe021f385e0200a03b93e2d9aa7df |

The raw captures were removed from the evidence directory after hashing to keep the delivery diff
free of generated-output whitespace; the digests above are the byte-identity record.
