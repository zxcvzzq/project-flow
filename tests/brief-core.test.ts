import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BriefPackageError, parseBriefTask, renderBrief } from '../src/core/brief.ts';
import type { BriefTaskPackage } from '../src/core/brief.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'tests/fixtures/brief');

function fixture(name: string): string {
  return readFileSync(join(FIXTURES, name), 'utf8');
}

function validTask(): Record<string, unknown> {
  return JSON.parse(fixture('valid.json')) as Record<string, unknown>;
}

function parseValid(): BriefTaskPackage {
  return parseBriefTask(fixture('valid.json'));
}

function expectParseError(taskOrText: Record<string, unknown> | string, pattern: RegExp): void {
  const text = typeof taskOrText === 'string' ? taskOrText : JSON.stringify(taskOrText);
  assert.throws(
    () => parseBriefTask(text),
    (error: unknown) => {
      if (!(error instanceof BriefPackageError)) return false;
      assert.match(error.message, pattern);
      return true;
    },
  );
}

const FIXED_SECTIONS = [
  'Basic info',
  'Goals and non-goals',
  'Work items',
  'Acceptance criteria',
  'Pre-work self-check',
  'Experience',
  'Document impact',
  'Red lines',
  'Output schema',
  'Verification plan',
  '派单预算',
  '需要决定',
  'Delivery',
] as const;

test('B0 parse: a valid task package yields required and optional fields', () => {
  const task = parseValid();

  assert.equal(task.id, 'P0C-02');
  assert.equal(task.title, 'brief 任务书生成');
  assert.equal(task.role, 'builder');
  assert.equal(task.objective, '从任务包生成可复现的 Markdown 任务书');
  assert.deepEqual(task.nonGoals, ['不拆任务', '不决定派给谁']);
  assert.deepEqual(task.repo, { path: '/repo/project-flow', head: 'f807d5d' });
  assert.equal(task.access?.readOnly, false);
  assert.deepEqual(task.access?.allowedPaths, ['src/core/brief.ts', 'tests/**']);
  assert.deepEqual(task.access?.forbiddenPaths, ['package.json', 'src/commands/scaffold.ts']);
  assert.deepEqual(task.requiredReading?.[0], {
    path: '07-基准/基准-软件工程质量标准-v1.0.md',
    section: '§1.1 打分锚点',
  });
  assert.equal(task.risk, 'L2');
  assert.equal(task.criteria.length, 2);
  assert.equal(task.criteria[1]?.statement, '同输入同输出 | 逐字一致');
  assert.deepEqual(task.redLines, ['R1', 'R6']);
  assert.deepEqual(task.outputSchema?.columns, ['判据', '结论', '证据']);
  assert.equal(task.outputSchema?.maxWords, 1500);
  assert.deepEqual(task.review, { reviewer: '主会话', level: 'L2' });
  assert.equal(task.experience?.candidates?.length, 1);
  assert.equal(task.planVersion, 1);
});

test('B0 render: front matter and the 11 fixed sections appear in order', () => {
  const output = renderBrief(parseValid());

  assert.match(output, /^---\ntitle: Task book · P0C-02\ndoc_type: task\nstatus: READY\n/);
  assert.match(output, /^owner: unassigned$/m);
  assert.match(output, /^reviewer: 主会话$/m);
  assert.match(output, /^verified_against: f807d5d$/m);
  assert.match(output, /^risk: L2$/m);
  assert.match(output, /^# Task book · P0C-02 brief 任务书生成$/m);
  assert.match(output, /- Role: builder/);
  assert.match(output, /- Repository: \/repo\/project-flow/);
  assert.match(output, /- Forbidden paths: package\.json, src\/commands\/scaffold\.ts/);

  let previous = -1;
  for (const section of FIXED_SECTIONS) {
    const index = output.indexOf(`## ${section}`);
    assert.ok(index > previous, `section "${section}" must exist in the right order`);
    previous = index;
  }
  assert.equal(output.match(/^## /gm)?.length, FIXED_SECTIONS.length);
});

test('B0 render: identical input renders identically, with no timestamp', () => {
  const first = renderBrief(parseValid());
  const second = renderBrief(parseValid());

  assert.equal(first, second);
  assert.doesNotMatch(first, /\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/);
  assert.doesNotMatch(first, /^last_verified:/m);
  assert.doesNotMatch(first, /^created_at:|^date:/m);
  assert.ok(first.endsWith('\n'));
});

test('B0 experience: a fourth candidate is an input error, not a truncation (PF-EXP-01 C1)', () => {
  const four = Array.from({ length: 4 }, (_, index) => ({ id: `L-00${index + 1}`, rule: `规则${index + 1}` }));
  expectParseError(taskWithExperience({ candidates: four }), /experience\.candidates.*at most 3/);

  // Three candidates are still legal and all are rendered in input order.
  const three = four.slice(0, 3);
  const output = renderBrief(parseBriefTask(taskWithExperience({ candidates: three })));
  assert.equal(output.match(/^### L-00\d$/gm)?.length, 3);
  assert.doesNotMatch(output, /L-004/);
});

test('B0 experience: an omitted field keeps the legacy "No hits" bytes; an explicit object does not', () => {
  const minimal: BriefTaskPackage = {
    id: 'T-1',
    role: 'auditor',
    objective: 'spot check that needs no experience',
    criteria: [{ id: 'A1' }],
  };
  const omitted = renderBrief(minimal);
  assert.match(omitted, /^## Experience\n\nNo hits$/m);
  // C1 compatibility boundary: exactly these three lines, byte for byte.
  const section = omitted.slice(omitted.indexOf('## Experience'), omitted.indexOf('## Document impact')).trimEnd();
  assert.equal(section, '## Experience\n\nNo hits');

  const explicitEmpty = renderBrief(parseBriefTask(fixture('no-experience.json')));
  assert.match(explicitEmpty, /^未记录经验检索$/m);
  assert.doesNotMatch(explicitEmpty, /^No hits$/m);
});

test('B0 experience: list rejected and added entries when present', () => {
  const output = renderBrief(parseValid());

  assert.match(output, /静默回落等于事故/);
  assert.match(output, /- Rule: 静默回落等于事故/);
  assert.match(output, /- Why: 两次参数 bug 都源于静默/);
  assert.match(output, /- Evidence: DESIGN §10\.1/);
  assert.match(output, /### Rejected[\s\S]*L-007: 误命中/);
  assert.match(output, /### Added[\s\S]*L-020: 机器未覆盖/);
});

function taskWithExperience(experience: unknown): string {
  const task = validTask();
  task.experience = experience;
  return JSON.stringify(task);
}

test('B0 experience: note becomes the search record, rendered before candidates', () => {
  const parsed = parseBriefTask(
    taskWithExperience({ note: '项目库 lesson suggest 无命中；通用库命中 LESSON-GEN-013。' }),
  );
  assert.equal(parsed.experience?.note, '项目库 lesson suggest 无命中；通用库命中 LESSON-GEN-013。');
  assert.equal(parsed.experience?.candidates, undefined);

  const output = renderBrief(
    parseBriefTask(
      taskWithExperience({
        note: '项目库 lesson suggest 无命中；通用库命中 LESSON-GEN-013。',
        candidates: [
          {
            id: 'LESSON-GEN-013',
            hit: 'kit/06-通用经验：门禁/CI',
            rule: '守卫/门禁自身要能证明会红',
            why: '缺失警告必须先证明能触发',
            evidence: 'SRC-013',
          },
        ],
      }),
    ),
  );

  assert.match(output, /^### Search record$/m);
  assert.ok(
    output.indexOf('项目库 lesson suggest 无命中') < output.indexOf('### LESSON-GEN-013'),
    'the search record must come before candidates',
  );
  assert.match(output, /- Rule: 守卫\/门禁自身要能证明会红/);
});

test('B0 experience: only the literal marker "三源均无命中" renders "检索无命中"; every other empty-candidate state renders "未注入候选"', () => {
  const zeroHits = renderBrief(
    parseBriefTask(taskWithExperience({ note: '三源均无命中。', candidates: [], rejected: [], added: [] })),
  );
  assert.match(zeroHits, /^### Search record$/m);
  assert.match(zeroHits, /^三源均无命中。$/m);
  assert.match(zeroHits, /^检索无命中$/m);
  assert.doesNotMatch(zeroHits, /^未注入候选$/m);
  assert.doesNotMatch(zeroHits, /有命中但未注入/);
  assert.doesNotMatch(zeroHits, /^No hits$/m);

  // F-01: an ambiguous note must not be inferred as zero hits.
  const ambiguous = renderBrief(
    parseBriefTask(taskWithExperience({ note: '已查。', candidates: [], rejected: [], added: [] })),
  );
  assert.match(ambiguous, /^已查。$/m);
  assert.match(ambiguous, /^未注入候选$/m);
  assert.doesNotMatch(ambiguous, /^检索无命中$/m);

  // F-01: a note that records an unreadable source is also not zero hits.
  const unreadable = renderBrief(
    parseBriefTask(
      taskWithExperience({
        note: '已查三源，其中 kit 来源不可读，其余未确认。',
        candidates: [],
        rejected: [],
        added: [],
      }),
    ),
  );
  assert.match(unreadable, /^未注入候选$/m);
  assert.doesNotMatch(unreadable, /^检索无命中$/m);

  // F-01: rejected/added hits without candidates render "未注入候选" and keep the detail.
  const hitsRejected = renderBrief(
    parseBriefTask(
      taskWithExperience({
        note: '项目库命中但全部排除。',
        candidates: [],
        rejected: [{ id: 'L-007', reason: '误命中' }],
      }),
    ),
  );
  assert.match(hitsRejected, /^未注入候选$/m);
  assert.match(hitsRejected, /### Rejected[\s\S]*L-007: 误命中/);
  assert.doesNotMatch(hitsRejected, /^检索无命中$/m);
  assert.doesNotMatch(hitsRejected, /有命中但未注入/);

  // A marker cannot override recorded hits: the arrays are authoritative for that state.
  const markerButRejected = renderBrief(
    parseBriefTask(
      taskWithExperience({
        note: '三源均无命中。',
        candidates: [],
        rejected: [{ id: 'L-007', reason: '误命中' }],
      }),
    ),
  );
  assert.match(markerButRejected, /^未注入候选$/m);
  assert.doesNotMatch(markerButRejected, /^检索无命中$/m);

  // The zero-hit state and the ambiguous state are distinguishable from the same empty arrays.
  assert.notEqual(zeroHits, ambiguous);
  assert.notEqual(zeroHits, hitsRejected);
});

test('B0 experience: a blank note renders "未记录经验检索" and the full three-source command for the actual role', () => {
  for (const note of ['', '   ', '\n']) {
    const output = renderBrief(parseBriefTask(taskWithExperience({ note, candidates: [] })));
    assert.match(output, /^未记录经验检索$/m, `note=${JSON.stringify(note)}`);
    assert.match(output, /flow lesson suggest --include-kit --role=builder --limit=3 --json/);
    assert.doesNotMatch(output, /Search record/);
    assert.doesNotMatch(output, /^No hits$/m);
    // The note/status block is first, before any listed entries.
    assert.ok(output.indexOf('未记录经验检索') < output.indexOf('## Document impact'));
  }

  const auditor: BriefTaskPackage = {
    id: 'T-1',
    role: 'auditor',
    objective: 'no experience',
    criteria: [{ id: 'A1' }],
    experience: { candidates: [] },
  };
  assert.match(
    renderBrief(auditor),
    /flow lesson suggest --include-kit --role=auditor --limit=3 --json/,
  );
});

test('B0 experience: explicit experience renders deterministically', () => {
  const text = taskWithExperience({
    note: '项目库命中 L-001。',
    candidates: [{ id: 'L-001', rule: '共享纯函数' }],
  });
  assert.equal(renderBrief(parseBriefTask(text)), renderBrief(parseBriefTask(text)));
});

test('B0 experience: a wrongly typed note names the field', () => {
  expectParseError({ ...validTask(), experience: { note: 1 } }, /experience\.note/);
  expectParseError({ ...validTask(), experience: { note: ['x'] } }, /experience\.note/);
});

test('B0 role card: quoted verbatim, heading carries the path', () => {
  const task = parseValid();
  const card = fixture('role-card.md');
  const output = renderBrief(task, { path: '/tmp/role-card.md', content: card });

  assert.match(output, /^## Role card \(\/tmp\/role-card\.md\)$/m);
  assert.ok(output.includes(card.trimEnd()), 'the role card body must appear verbatim');
  // The role card sits between Document impact and Red lines.
  const roleIndex = output.indexOf('## Role card');
  assert.ok(output.indexOf('## Document impact') < roleIndex);
  assert.ok(roleIndex < output.indexOf('## Red lines'));
});

test('B0 role card: no section when not provided', () => {
  const output = renderBrief(parseValid());

  assert.doesNotMatch(output, /## Role card/);
  assert.equal(output.match(/^## /gm)?.length, FIXED_SECTIONS.length);
});

test('B0 criteria table: escape pipes and expand each work item', () => {
  const output = renderBrief(parseValid());

  assert.match(output, /^\| ID \| Observable outcome \| Evidence \|$/m);
  assert.match(output, /\| E2 \| 同输入同输出 \\\| 逐字一致 \|/);
  assert.match(output, /### E1\. 合法任务包生成完整任务书/);
  assert.match(output, /### E2\. 同输入同输出 \| 逐字一致/);
  assert.match(output, /- Evidence: `node src\/cli\.ts brief --task=tests\/fixtures\/brief\/valid\.json`/);
});

test('B0 fallbacks: missing fields render TODO/TBD and verified_against only reads repo.head', () => {
  const minimal = parseBriefTask(
    JSON.stringify({
      id: 'T-2',
      role: 'auditor',
      objective: 'minimal task',
      criteria: [{ id: 'A1' }],
    }),
  );
  const output = renderBrief(minimal);

  assert.match(output, /^reviewer: TBD$/m);
  assert.match(output, /^verified_against: TODO$/m);
  assert.match(output, /^risk: TODO$/m);
  assert.doesNotMatch(output, /## Role card/);
  assert.match(output, /### A1\. TODO/);
  assert.match(output, /- Evidence: TODO/);
  assert.match(output, /- Allowed paths: TODO/);
  assert.match(output, /- Forbidden paths: TODO/);
  assert.match(output, /### Non-goals\n\n- TODO/);
  assert.match(output, /### Required reading\n\n- TODO/);
  assert.match(output, /- \[ \] TODO/);
});

test('B0 parse: bad JSON, missing required fields and empty criteria all name the field', () => {
  expectParseError(fixture('bad.json'), /JSON/);

  const noId = validTask();
  delete noId.id;
  expectParseError(noId, /\bid\b/);

  const noRole = validTask();
  delete noRole.role;
  expectParseError(noRole, /\brole\b/);

  const noObjective = validTask();
  delete noObjective.objective;
  expectParseError(noObjective, /objective/);

  const noCriteria = validTask();
  delete noCriteria.criteria;
  expectParseError(noCriteria, /criteria/);

  const emptyCriteria = validTask();
  emptyCriteria.criteria = [];
  expectParseError(emptyCriteria, /criteria/);

  const noCriterionId = validTask();
  noCriterionId.criteria = [{ statement: 'missing id' }];
  expectParseError(noCriterionId, /criteria\[0\]\.id/);
});

test('B0 parse: invalid role and wrongly typed optional fields name the field', () => {
  const badRole = validTask();
  badRole.role = 'manager';
  expectParseError(badRole, /role.*auditor.*builder.*reviewer.*ops/);

  const badNonGoals = validTask();
  badNonGoals.non_goals = 'not an array';
  expectParseError(badNonGoals, /non_goals/);

  const badRepo = validTask();
  badRepo.repo = { head: 42 };
  expectParseError(badRepo, /repo\.head/);

  const badCriteria = validTask();
  badCriteria.criteria = [{ id: 'A1', evidence: 7 }];
  expectParseError(badCriteria, /criteria\[0\]\.evidence/);

  const badCandidates = validTask();
  badCandidates.experience = { candidates: 'nope' };
  expectParseError(badCandidates, /experience\.candidates/);
});

function taskWithDocImpact(docImpact: unknown): string {
  const task = validTask();
  task.doc_impact = docImpact;
  return JSON.stringify(task);
}

test('B0 document impact: list each update, show the note, render deterministically', () => {
  const parsed = parseBriefTask(
    taskWithDocImpact({
      update: ['./docs/DESIGN.md', 'docs\\RUNBOOK.md'],
      note: '同步 §5.3/§6.2 与运行手册。',
    }),
  );
  assert.deepEqual(parsed.docImpact, {
    update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'],
    note: '同步 §5.3/§6.2 与运行手册。',
  });

  const output = renderBrief(parsed);
  assert.match(
    output,
    /^## Document impact\n\n- Needs update: `docs\/DESIGN\.md`\n- Needs update: `docs\/RUNBOOK\.md`\n- Note: 同步 §5\.3\/§6\.2 与运行手册。$/m,
  );
  assert.equal(output, renderBrief(parseBriefTask(taskWithDocImpact({
    update: ['./docs/DESIGN.md', 'docs\\RUNBOOK.md'],
    note: '同步 §5.3/§6.2 与运行手册。',
  }))));
});

test('B0 document impact: note-only shows just the note; undeclared renders "not declared"', () => {
  const noteOnly = renderBrief(parseBriefTask(taskWithDocImpact({ note: '本次不改文档。' })));
  assert.match(noteOnly, /^## Document impact\n\n- Note: 本次不改文档。$/m);
  assert.doesNotMatch(noteOnly, /Needs update/);

  const omitted = renderBrief(parseValid());
  assert.match(omitted, /^## Document impact\n\nnot declared$/m);
});

test('B0 document impact: the shared parser names bad doc_impact fields (source of brief exit 2)', () => {
  expectParseError(taskWithDocImpact({}), /doc_impact/);
  expectParseError(taskWithDocImpact({ update: ['/abs/DESIGN.md'] }), /doc_impact\.update\[0\]/);
  expectParseError(taskWithDocImpact({ update: ['../DESIGN.md'] }), /doc_impact\.update\[0\]/);
  expectParseError(taskWithDocImpact({ note: '  ' }), /doc_impact\.note/);
});
