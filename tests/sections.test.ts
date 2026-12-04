import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSection, splitSections } from '../src/core/sections.ts';

const BODY = [
  '## One-line result',
  '',
  'Done.',
  '',
  '## Criteria matrix',
  '',
  '| id | ok |',
  '',
  '## Changed files',
  '',
  '- `src/a.ts`',
  '',
  '## Verification evidence',
  '',
  '- typecheck 0',
  '',
  '## Unverified',
  '',
  'none',
  '',
  '## Self-decisions',
  '',
  'none',
  '',
  '## Human review required',
  '',
  'none',
  '',
  '## Experience delivery check',
  '',
  'none',
  '',
  '## Findings',
  '',
  'none',
  '',
  '## Decisions required',
  '',
  'none',
].join('\n');

test('English receipt headings resolve through the legacy Chinese contract keywords', () => {
  const sections = splitSections(BODY, 1);
  const pairs: Array<[string, string]> = [
    ['一句话结果', 'One-line result'],
    ['判据对照', 'Criteria matrix'],
    ['变更文件', 'Changed files'],
    ['验证证据', 'Verification evidence'],
    ['未验证', 'Unverified'],
    ['自决记录', 'Self-decisions'],
    ['需要人工复核', 'Human review required'],
    ['经验系统交付检查', 'Experience delivery check'],
    ['本次发现', 'Findings'],
    ['需要决定', 'Decisions required'],
  ];
  for (const [keyword, title] of pairs) {
    assert.equal(findSection(sections, keyword)?.title, title, keyword);
  }
});

test('Chinese and bilingual headings keep resolving', () => {
  const sections = splitSections('## 一句话结果\n\nDone.\n\n## 变更文件 / Changed files\n\n- `a.ts`\n', 1);
  assert.equal(findSection(sections, '一句话结果')?.title, '一句话结果');
  assert.equal(findSection(sections, '变更文件')?.title, '变更文件 / Changed files');
  assert.equal(findSection(sections, 'Changed files')?.title, '变更文件 / Changed files');
});

test('a missing heading still yields undefined', () => {
  const sections = splitSections('## Findings\n\nnone\n', 1);
  assert.equal(findSection(sections, '一句话结果'), undefined);
});