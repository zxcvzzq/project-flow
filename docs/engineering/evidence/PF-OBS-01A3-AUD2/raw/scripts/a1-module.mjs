// A1 module entry: shared pure functions of src/core/project-status.ts (new code).
import { check, finish, REPO } from './lib.mjs';
const core = await import(REPO + '/src/core/project-status.ts');
const { parseProvableVersionDate, pickLatestByVersionDate, latestDateTokenFromName } = core;
check('A1.mod.exports-exist', typeof parseProvableVersionDate === 'function' && typeof pickLatestByVersionDate === 'function' && typeof latestDateTokenFromName === 'function');

const p = (rel, lv) => parseProvableVersionDate(rel, lv);
check('A1.mod.frontmatter-date', JSON.stringify(p('docs/engineering/tasks/交付-X.md', '2026-12-04')) === '{"date":"2026-12-04","source":"front-matter"}');
check('A1.mod.iso-timestamp-normalized', p('x.md', '2026-12-04T10:00:00.000Z')?.date === '2026-12-04' && p('x.md', '2026-12-04T10:00:00.000Z')?.source === 'front-matter');
check('A1.mod.space-timestamp-normalized', p('x.md', '2026-12-04 10:00')?.date === '2026-12-04');
check('A1.mod.invalid-calendar-date-rejected', p('docs/engineering/tasks/交付-X.md', '2026-02-30') === null);
check('A1.mod.review-filename-date', JSON.stringify(p('docs/engineering/review/审查-X-2026-12-01.md', null)) === '{"date":"2026-12-01","source":"file-name"}');
check('A1.mod.plan-filename-date', p('docs/engineering/plans/计划-2026-11-05.md', undefined)?.date === '2026-11-05');
check('A1.mod.frontmatter-beats-filename', p('审查-X-2026-12-01.md', '2026-12-04')?.source === 'front-matter');
check('A1.mod.two-distinct-name-tokens-null', latestDateTokenFromName('审查-2026-12-01-2026-12-02.md') === null);
check('A1.mod.repeated-same-token-ok', latestDateTokenFromName('审查-2026-12-01-2026-12-01.md')?.date === '2026-12-01');
check('A1.mod.invalid-name-date-null', latestDateTokenFromName('审查-2026-02-30.md') === null);
check('A1.mod.garbage-lv-falls-back-to-name', p('审查-X-2026-12-01.md', 'not-a-date')?.source === 'file-name');

// hash order strictly opposite to date order: items sorted sha-ascending, newest date has LARGEST sha
const OLD = { id: 'OLD', sha: '00000000' }, NEW = { id: 'NEW', sha: 'ffffffff' };
const dates = new Map([['OLD', { date: '2026-11-30', source: 'front-matter' }], ['NEW', { date: '2026-12-02', source: 'front-matter' }]]);
const pick1 = pickLatestByVersionDate([OLD, NEW], (i) => dates.get(i.id));
check('A1.mod.cross-order-picks-date-winner', pick1.outcome === 'decided' && pick1.primary?.id === 'NEW' && pick1.winnerDate === '2026-12-02', `outcome=${pick1.outcome} primary=${pick1.primary?.id}`);
const pick2 = pickLatestByVersionDate([NEW, OLD], (i) => dates.get(i.id));
check('A1.mod.input-order-independent', pick2.primary?.id === 'NEW');
const tie = pickLatestByVersionDate([OLD, NEW], () => ({ date: '2026-12-01', source: 'front-matter' }));
check('A1.mod.tie-no-silent-pick', tie.outcome === 'tie' && tie.primary === null && tie.winnerDate === '2026-12-01' && /2 versions/.test(tie.reason ?? ''), `outcome=${tie.outcome}`);
const und = pickLatestByVersionDate([OLD, NEW], (i) => (i.id === 'OLD' ? null : dates.get(i.id)));
check('A1.mod.any-undated-whole-set-undated', und.outcome === 'undated' && und.primary === null && /1 of 2/.test(und.reason ?? ''));
const one = pickLatestByVersionDate([OLD], () => null);
check('A1.mod.single-trivially-decided', one.outcome === 'decided' && one.primary?.id === 'OLD');
const none = pickLatestByVersionDate([], () => null);
check('A1.mod.empty-undated', none.outcome === 'undated' && none.primary === null);
finish();
