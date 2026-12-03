// F3 independent re-verification: non-canonical cost.kind downgrade.
// Aud-authored material: 9 USD rows — canonical actual 2.5; variants
// 'Estimated'/'ESTIMATED'/'  estimated  '/'estimated '/'quoted' with amounts;
// 'foo' credential-only; clean 'unknown'; price-less 'estimated'.
import { check, summary, runCli, mkRoot, makeEventsRoot, baseDoc, run, usd, diag, card, deepEqual, goldExpected, GOLD_AS_OF } from './probe-lib.mjs';

const runs = [
  run('r-act', 'T-ACT', '2026-11-20T00:00:00Z', usd(2.5, 'actual', true)),
  run('r-mix', 'T-MIX', '2026-11-20T00:00:00Z', usd(10, 'Estimated', true)),
  run('r-cap', 'T-CAP', '2026-11-20T00:00:00Z', usd(20, 'ESTIMATED', true)),
  run('r-ws', 'T-WS', '2026-11-20T00:00:00Z', usd(30, '  estimated  ', true)),
  run('r-ws2', 'T-WS2', '2026-11-20T00:00:00Z', usd(40, 'estimated ', true)),
  run('r-enum', 'T-ENUM', '2026-11-20T00:00:00Z', usd(50, 'quoted', true)),
  run('r-cred', 'T-CRED', '2026-11-20T00:00:00Z', usd(null, 'foo', true)),
  run('r-clean', 'T-CLEAN', '2026-11-20T00:00:00Z', usd(null, 'unknown', false)),
  run('r-noamt', 'T-NOAMT', '2026-11-20T00:00:00Z', usd(null, 'estimated', false)),
];
const dir = mkRoot('aud-f3');
makeEventsRoot(dir, baseDoc('proj-cost', 'cost-probe', runs));
const r = runCli(['--root=x', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `x=${dir}` });
check('F3.1 exit 0', r.status === 0, `status=${r.status} ${r.stderr.slice(0, 200)}`);
const usdEntry = card(r.envelope, 'MC-1')?.cost?.find((e) => e.currency === 'USD');
check('F3.2 USD actual total == 2.5 (no case/whitespace/out-of-enum variant leaks in)', usdEntry?.value === 2.5, `value=${usdEntry?.value} state=${usdEntry?.state}`);
check('F3.3 USD state partial (unknown class present, never summed as 0)', usdEntry?.state === 'partial', `state=${usdEntry?.state}`);
const expectUnknown = ['r-cap', 'r-clean', 'r-cred', 'r-enum', 'r-mix', 'r-noamt', 'r-ws', 'r-ws2'];
check('F3.4 unknownSampleRefs == the 8 downgraded/price-less rows; length == nUnknown', deepEqual([...(usdEntry?.unknownSampleRefs ?? [])].sort(), expectUnknown) && usdEntry?.unknownSampleRefs?.length === usdEntry?.nUnknown, JSON.stringify(usdEntry?.unknownSampleRefs));
const est = diag(r.envelope, 'estimated_cost_not_aggregated');
check('F3.5 trimmed-canonical estimated disclosed: refs [r-ws, r-ws2]', est !== undefined && deepEqual([...(est.refs ?? [])].sort(), ['r-ws', 'r-ws2']), JSON.stringify(est?.refs));
const non = diag(r.envelope, 'non_actual_cost_not_aggregated');
check('F3.6 case/out-of-enum variants disclosed: refs [r-cap, r-cred, r-enum, r-mix]', non !== undefined && deepEqual([...(non.refs ?? [])].sort(), ['r-cap', 'r-cred', 'r-enum', 'r-mix']), JSON.stringify(non?.refs));
const allCostRefs = JSON.stringify([est?.refs ?? [], non?.refs ?? []]);
check('F3.7 clean unknown / price-less estimated rows are not re-disclosed', !allCostRefs.includes('r-clean') && !allCostRefs.includes('r-noamt'), allCostRefs);

const dirG = mkRoot('aud-f3-gold');
makeEventsRoot(dirG);
const g = runCli(['--root=g', `--as-of=${GOLD_AS_OF}`], { FLOW_SCORECARD_ROOTS: `g=${dirG}` });
check('F3.8 gold envelope deep-equals frozen expected.json', g.status === 0 && deepEqual(g.envelope, goldExpected()), `status=${g.status}`);
check('F3.9 gold diagnostics unchanged (no estimated/non_actual cost notes on gold)', deepEqual((g.envelope.diagnostics ?? []).map((d) => d.reason).sort(), ['cross_tree_duplicate', 'multi_currency_not_aggregated', 'out_of_window']), JSON.stringify((g.envelope.diagnostics ?? []).map((d) => d.reason)));
summary('F3');
