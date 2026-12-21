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
- If `PF_ROUTE_MODELS_PATH` is missing, relative, a symlink, group/world-writable, non-regular, or fails strict PF schema validation, **all write operations are disabled** (`禁写`).

## Entry & Scope

- **Entry**: Renders in the Web session composer dock slot `conversation.input.dock` above the input box.
- **Scope**: Modifies only the selected target profile's `prefer`, `adaptive`, and `strategy` (`fixed` / `adaptive` / `weighted`), preserving all other keys, extension fields, and key order. `auditor*`, `reviewer*`, and any role-mapped audit/review targets strictly enforce `readOnly === true` executors across the entire `prefer` chain.
- **Boundaries**: Does not spawn PF CLI, does not register model/agent tools or MCP endpoints, does not alter running tasks, and does not provide Desktop IPC/file entrypoints.

## Disable & Restore

- **Disable**: Disable the plugin entry in the isolated profile (`dsh plugin --profile web-isolated disable pf-route-config` or set `disabled: true` on `id: pf-route-config` in the profile patch) and restart the isolated host.
- **Rollback / Restore**: Click **撤回上次写入 / Rollback Last Write** in the panel and explicitly confirm the rollback preview (same-process, one-time token, verifies both last write hash and `0o600` raw-byte backup hash). If the Host restarted, manually restore from the `0o600` `.pf-route-backup-*` sibling file created next to `models.json`.
- **Uninstall**: Run `dsh plugin --profile web remove -w @local/dsh-pf-route-config`.
