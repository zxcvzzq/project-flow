// A7 independent comparison: pre-A3-FIX (637d7f1) vs current on the SAME fixture shape.
import { join } from 'node:path';
import { check, finish, scan, docByPath, WS, REPO } from './lib.mjs';
const verdict = (d) => (d?.freshness.state === 'known' ? d.freshness.value : 'unknown');
const oldEnv = scan('/tmp/pf-aud2/old-prefix/src/cli.ts', join(WS, 'a7-old/repo'));
const newEnv = scan(REPO + '/src/cli.ts', join(WS, 'a7-new/repo'));
const pairs = [
  ['clean-non-ascii', 'docs/engineering/tasks/交付-CLEANZH.md', 'current'],
  ['clean-ascii', 'docs/engineering/plans/plan-ascii.md', 'current'],
  ['dirty-ascii-plan', 'docs/engineering/plans/plan-dirty-ascii.md', 'unknown'],
];
for (const [name, rel, expected] of pairs) {
  const o = verdict(docByPath(oldEnv.projects[0], rel));
  const n = verdict(docByPath(newEnv.projects[0], rel));
  check(`A7.compare.default-unchanged-${name}`, o === expected && n === expected, `preFIX=${o} current=${n} expected=${expected}`);
}
const oAsciiRc = verdict(docByPath(oldEnv.projects[0], 'docs/engineering/tasks/交付-DIRTYASCII.md'));
const nAsciiRc = verdict(docByPath(newEnv.projects[0], 'docs/engineering/tasks/交付-DIRTYASCII.md'));
check('A7.compare.receipt-names-are-non-ascii-defect-scope', oAsciiRc === 'current' && nAsciiRc === 'unknown', `preFIX=${oAsciiRc} current=${nAsciiRc} (交付- prefix is non-ASCII; old parser misses it)`);
const oZh = verdict(docByPath(oldEnv.projects[0], 'docs/engineering/tasks/交付-DIRTYZH.md'));
const nZh = verdict(docByPath(newEnv.projects[0], 'docs/engineering/tasks/交付-DIRTYZH.md'));
check('A7.compare.intended-fix-divergence-dirty-non-ascii', oZh === 'current' && nZh === 'unknown', `preFIX=${oZh} (defect) current=${nZh} (fixed)`);
finish();
