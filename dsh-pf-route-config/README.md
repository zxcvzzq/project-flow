# @local/dsh-pf-route-config

Independent, local-only DSH Web plugin bundle (`Node >=24`, `DSH 0.3.0-rc.3`) for inspecting, diff-previewing, explicitly confirming, and safely rolling back `project-flow` `models.json` routing from the Web conversation dock (`conversation.input.dock`).

## Installation (Isolated Profile Only)

Install into an isolated DSH Web profile (never into a shared or Desktop profile):

```bash
DSH_HOME=/path/to/isolated-dsh-home \
HOME=/path/to/isolated-home \
PF_ROUTE_MODELS_PATH=/path/to/isolated/models.json \
dsh plugin --profile web add -w /path/to/dsh-pf-route-config
```

## Configuration (`PF_ROUTE_MODELS_PATH`)

- The Host service reads **only** the explicit `PF_ROUTE_MODELS_PATH` environment variable.
- There is no implicit fallback to `~/.dsh`, repository `models.json`, or `cwd`.
- If `PF_ROUTE_MODELS_PATH` is missing, relative, a symlink, located under a symlinked non-system parent/ancestor directory or group/world-writable parent directory, group/world-writable, non-regular, not owned by the Host user, contains invalid UTF-8 bytes (`MODELS_INVALID_UTF8`), or fails strict PF schema / lossless JSON validation, **all write operations are disabled** (`禁写`). (POSIX permission/ownership checks do not cover OS ACLs or privileged root writers.)

## Entry & Scope

- **Entry**: Renders in the Web session composer dock slot `conversation.input.dock` above the input box.
- **Scope**: Uses minimal-span CST patching to edit only the selected target profile's `prefer`, `adaptive`, and `strategy` (`fixed` / `adaptive` / `weighted`). All bytes outside the target profile—and all non-target entries within it along with their surrounding indentation, blank lines, trailing spaces, comma spacing, per-line EOLs, key orders (including integer-like keys), string escapes, and lossless numbers—are preserved verbatim. A finite, non-zero JSON number token is accepted **iff** either (A) its decimal value, normalized without float rounding, equals the canonical shortest-round-trip form of `String(Number(token))`, or (B) it equals the exact real value of the resulting binary64 Number; zero is accepted with its sign preserved (`-0` stays `-0`, `0e5` / `0.0e10` / `-0e5` stay lossless). This widened union now accepts formerly rejected exact forms such as `9007199254740993000000000000000000000000.0` (branch A only) and `9007199254740993057810092162800527867904` (branch B only), each kept byte-for-byte; the former's mathematical real value differs from the exact binary64 value, so it must not be described as necessarily precision-losing. Branch A is a shortest-round-trip test, **not** an exact-decimal-real-value test: `0.3` is accepted by A even though its binary64 real value is `0.299999999999999988897769753748434595763683319091796875`, which is accepted by B. The neighbouring `9007199254740993000000000000000000000001.0` matches neither branch and is still rejected. The exact-value branch uses bounded BigInt rational arithmetic (decimal exponent in `[-1074, 308]`, significand at most 1383 digits); there is no tolerance and no per-value/per-key special case. Token normalization is linear in the token length (trailing zeros are stripped by a single backward index scan, with no regex backtracking); the exact-value arithmetic is bounded by the exponent/significand limits above. No unconditional wall-clock guarantee is made for arbitrarily large inputs. Non-finite numbers, non-zero tokens that underflow to zero, and every other token outside A∪B fail closed with `LOSSY_INPUT`; invalid syntax keeps `INVALID_JSON`. Inputs whose non-target invariants cannot be verified, or that contain precision-losing numbers, duplicate keys, dangerous keys, or unpaired UTF-16 surrogates, fail closed before issuing a preview token. All `auditor*` and `reviewer*` profile/role prefixes (and role-mapped targets) strictly enforce `readOnly === true` executors across the entire `prefer` chain.
- **Concurrency & Residual Boundary**: Cooperative writers serialize via an exclusive `0o600` sibling lockfile (`.models.json.pf-route-lock`) and a pre-rename SHA-256 re-check immediately before `rename(2)`. A lock is reclaimed (at most once per attempt) only when same-UID, valid JSON with `acquiredAt` aged `>= 300s`, and OS `kill(pid, 0)` reports `ESRCH`; live, foreign, young, or malformed locks are never auto-deleted (inspect `lockStatus` or remove `.models.json.pf-route-lock` manually once no writer is active). Lock release failures are recorded in `audit` / `lockWarning` (subject to the residual POSIX check-then-unlink window on stale reclaim and the kernel window between pre-rename check and `rename(2)` for uncooperative external writers). Post-write verification preserves valid external edits (`POST_WRITE_EXTERNAL_CONFLICT`) rather than overwriting them with backups.
- **Boundaries**: Does not spawn PF CLI, does not register model/agent tools or MCP endpoints, does not alter running tasks, and does not provide Desktop IPC/file entrypoints.

## Disable & Restore

- **Disable**: Disable the plugin entry in the isolated profile (`dsh plugin --profile web disable pf-route-config` or set `disabled: true` on `id: pf-route-config` in the profile patch) and restart the isolated host.
- **Rollback / Restore**: Click **撤回上次写入 / Rollback Last Write** in the panel and explicitly confirm the rollback preview (same-process, single-step rollback, strict `[0, 120000)` ms TTL one-time token, verifies both last write hash and `0o600` raw-byte backup hash; cancelling notifies the Host, and transient cancel failures keep the token only in JS memory for **Retry Cancel** without re-enabling Confirm). A subsequent successful save in the same Host process cleans up superseded prior and owned conflict backups (unless cleanup fails, which is audited), and a successful rollback removes its backup. On `POST_WRITE_EXTERNAL_CONFLICT` / `POST_WRITE_RECOVERY_FAILED` or Host restart, the `0600` `.pf-route-backup-*` sibling file remains on disk for recovery or manual cleanup.
- **Uninstall**: Run `dsh plugin --profile web remove -w @local/dsh-pf-route-config`.
