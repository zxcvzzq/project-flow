# PF-AUTHOR-01A negative matrix (brief CLI)

Generated with `node src/cli.ts brief --task=<generated>`; every bad row exits 2 with empty stdout and no stack trace. The `authoring missing (requireDeclaration=true)` case is pure-function only in 01A (tests/authoring.test.ts) because commands pass `false`.

| Case | Exit | Key output (stderr) |
|---|---|---|
| authoring=null | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring must be an object (not an array or null). |
| authoring=[] | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring must be an object (not an array or null). |
| seat missing | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.seat must be a string. |
| seat non-Astra no waiver | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.seat must be "Astra" or be covered by authoring.waiver.substitute (got "nobody"). |
| waiver.substitute != seat | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.seat "MiniMax M4" must literally equal authoring.waiver.substitute "MiniMax M4 via CodeBuddy". |
| waiver missing reason | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.waiver.reason must be a string. |
| output_ref two segments | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.output_ref must be exactly three slash-separated segments "<session>/<id>/v<positive integer>". |
| output_ref absolute | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.output_ref must be a relative reference, not an absolute path. |
| output_ref dotdot | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.output_ref first segment "a..b" must be a safe single segment without "/", ".." or NUL. |
| output_ref NUL | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.output_ref must not contain NUL. |
| output_ref id mismatch | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.output_ref second segment "OTHER" must equal task package id "AUTH-MATRIX". |
| output_ref version mismatch | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.output_ref third segment "v3" must equal v<plan_version> ("v2"). |
| content_sha256 uppercase | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.content_sha256 must be 64 lowercase hexadecimal characters. |
| bad authoring (seat) + bad experience | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.seat "nobody" must literally equal authoring.waiver.substitute "MiniMax M4 via CodeBuddy". |
| plan_version missing | 2 | brief: Invalid task package: Task package "AUTH-MATRIX" field authoring.output_ref requires task package plan_version to be a positive integer. |
| clean: Astra without waiver | 0 | Warning: task package has no experience record (candidates/rejected/added/note are all empty or missing); before assigning, search the project library (lesson suggest) and the kit 06-通用经验, then record the conclusion in the task package. The task book was generated; this is not blocking. |
| clean: non-Astra + matching waiver | 0 | Warning: task package has no experience record (candidates/rejected/added/note are all empty or missing); before assigning, search the project library (lesson suggest) and the kit 06-通用经验, then record the conclusion in the task package. The task book was generated; this is not blocking. |
| clean: Astra with unused waiver | 0 | Warning: task package has no experience record (candidates/rejected/added/note are all empty or missing); before assigning, search the project library (lesson suggest) and the kit 06-通用经验, then record the conclusion in the task package. The task book was generated; this is not blocking. |
