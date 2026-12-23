# C2 evidence — one dock panel, two tabs, read-only progress view

- Task: PF-DOCK-PROGRESS-TAB-01
- Scope file: `dsh-pf-route-config/client.js`
- Design binding: docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md §3

## Implementation facts

- The existing `conversation.input.dock` registration is unchanged (`exports.inject = ['slots','locale']`, same slot id/order). The panel title is now `PF 模型路由与进度` / `PF Routing & Progress`.
- Added WAI-ARIA tabs inside the existing `.pf-rc-content`: `role="tablist"`, two `button[role="tab"]` with `data-testid` `pf-rc-tab-routing` and `pf-rc-tab-progress`, `aria-selected` bound to `activeTab`, `aria-controls`/`aria-labelledby`, and two `role="tabpanel"` containers (`pf-rc-panel-routing`, `pf-rc-panel-progress`). `activeTab` initial state is `'routing'`.
- New in-memory state only: `activeTab`, `progressData`, `progressBusy`, `progressError`, `reviewScope` (default `all`). No browser storage API, no timer API; static guard asserts neither is present.
- Mount effect still calls only `loadState()` for routing configuration. Progress fetch lives solely in `loadProgress(scope)` (one `callHost` occurrence) and runs only once on first entering the progress tab (auto ref guard plus `progressData === null && !progressBusy && !progressError`), or on explicit Refresh / reviewScope change.
- `GET /pf-route-config/progress?reviewScope=<scope>&reviewLimit=5` is requested via same-origin `callHost` with credentials and the existing `x-pf-route-ui` marker.
- Header summary: `headerSummaryText` = routing summary + optional suffix. Suffix is produced only when `progressData.plan.state === 'known'` AND `completedCount !== null` AND `plannedCount !== null`; otherwise the routing summary is byte-identical to before. Failures never set/overwrite routing summary or state.
- `PfProgressTabView` (separate read-only component) renders:
  - toolbar with read-only boundary badge (`只读 · flow progress`), review scope select (`all`/`plan`), Refresh button;
  - `role="alert"` error box with code+message and Retry, loading state, no crash;
  - 3-column KPI grid `.pf-rc-prog-kpis`: task completion (known → `completed/planned` + percent, partial note with unknownCount; unknown → `未知` + reason + candidate list; never `0/0`), status distribution (inReview/ready/inProgress/changesRequested/blocked/unknown), review pass rate (known/partial → `percent% (num/den)` with partial badge; unknown → `未知` + reason; never `0%`);
  - current task list (id, role, status, wave, title, awaiting-lead highlight), empty state;
  - next list (parallel badge via summary.nextParallel, upstreamAwaitingAdoption) else upcoming list with waitingOn, else `无剩余待办`;
  - unadopted audit receipts block (taskId + auditConclusion) when non-empty;
  - recent reviews (date, subjectId, verdict badge, fileName, sameDateOrderNote);
  - footer metadata (plan.planPath, asOfShort, fetchedAt, read-only note, diagnostics list).
- `.pf-rc-prog-body` has `max-height: 320px; overflow-y: auto` to protect the chat composer; all new colors/radii use `--dsw-*` variables with fallbacks (same style discipline as existing CSS).
- Routing tab behavior preserved: same handlers and markup inside a new `role=tabpanel` wrapper; tab switch does not invoke preview/apply/rollback, does not discard `previewTokenRef`/`rollbackTokenRef`; Escape in routing tab retains the existing preview/rollback collapse order; Escape in progress tab only collapses the panel.
- Static regression guards in `test/bundle.test.mjs` assert default routing state, tablist, both tab testids, aria-selected bindings, progress view, on-demand single endpoint call, mount-only state load, no timers/storage, no unknown-as-zero logic markers, and scroll max-height/overflow CSS.

## Verification

- `node --check dsh-pf-route-config/client.js` exit 0 (`syntax-check.log`).
- `node --test dsh-pf-route-config/test/bundle.test.mjs` 8/8 pass (`plugin-all-tests.log`), including the new client guards; pre-existing bundle assertions on routing cancel/retry/refresh are preserved and passing.
- Existing `routing.test.mjs` and `service.test.mjs` are untouched and pass in the full plugin run (64/64 across five files, `plugin-all-tests.log`).

## Unverified

- Not rendered or clicked in the real DSH 0.3.0-rc.3 browser host (no browser profile install, no visual light/dark theme check, no real click/keyboard interaction). Only static code guards, syntax validation and Node unit tests were run offline.
