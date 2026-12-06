import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDeliveryFacts,
  parseExactJsonSection,
  parseFormalCheckResultsSection,
  parseReceipt,
} from '../src/core/receipt.ts';

function receiptWithSections(body: string): string {
  return [
    '---',
    'title: 交付记录 · T-REC',
    'doc_type: delivery_receipt',
    'status: READY_FOR_REVIEW',
    'owner: builder',
    'last_verified: 2026-12-06',
    'verified_against: ' + 'a'.repeat(40),
    '---',
    '',
    body,
  ].join('\n');
}

const VALID_OID = 'a'.repeat(40);
const VALID_SEAL = 'b'.repeat(64);

function validResultsJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      taskId: 'T-REC',
      planVersion: 1,
      objectVersion: VALID_OID,
      results: [
        {
          checkId: 'C1-CHECK',
          criterionId: 'C1',
          state: 'executed',
          outcome: 'pass',
          evidencePath: 'docs/engineering/evidence/T-REC/obs.json',
          executedBy: 'attempt-build-1',
          reviewRef: 'rev-1',
        },
      ],
      ...overrides,
    },
    null,
    2,
  );
}

test('formal ## 检查结果 parses valid executed and pending_review rows strictly', () => {
  const md = receiptWithSections(`## 检查结果

\`\`\`json
${validResultsJson({
  sealSha256: VALID_SEAL,
  results: [
    {
      checkId: 'C1-CHECK',
      criterionId: 'C1',
      state: 'executed',
      outcome: 'pass',
      evidencePath: 'docs/engineering/evidence/T-REC/obs.json',
      executedBy: 'attempt-build-1',
      reviewRef: 'rev-1',
    },
    {
      checkId: 'C2-CHECK',
      criterionId: 'C2',
      state: 'pending_review',
      outcome: 'unverified',
      reason: 'Awaiting independent review',
      evidencePath: 'docs/engineering/evidence/T-REC/doc.md',
    },
  ],
})}
\`\`\`
`);
  const parsed = parseFormalCheckResultsSection(parseReceipt(md));
  assert.equal(parsed.sectionFound, true);
  assert.equal(parsed.rootValid, true);
  assert.deepEqual(parsed.issues, []);
  assert.equal(parsed.root?.results.length, 2);
  assert.equal(parsed.root?.sealSha256, VALID_SEAL);
  assert.equal(parsed.root?.results[0]?.row?.state, 'executed');
  assert.equal(parsed.root?.results[1]?.row?.state, 'pending_review');
});

test('formal ## 检查结果 rejects missing section, suffixed heading, and duplicate section', () => {
  const missing = parseFormalCheckResultsSection(parseReceipt(receiptWithSections('## 变更文件\n\n- `src/a.ts`\n')));
  assert.equal(missing.sectionFound, false);
  assert.equal(missing.rootValid, false);
  assert.match(missing.issues[0]?.message ?? '', /missing required ## 检查结果/);

  const suffixed = parseFormalCheckResultsSection(
    parseReceipt(receiptWithSections(`## 检查结果（续）\n\n\`\`\`json\n${validResultsJson()}\n\`\`\`\n`)),
  );
  assert.equal(suffixed.sectionFound, false);
  assert.equal(suffixed.rootValid, false);

  const duplicate = parseFormalCheckResultsSection(
    parseReceipt(
      receiptWithSections(
        `## 检查结果\n\n\`\`\`json\n${validResultsJson()}\n\`\`\`\n\n## 检查结果\n\n\`\`\`json\n${validResultsJson()}\n\`\`\`\n`,
      ),
    ),
  );
  assert.equal(duplicate.sectionFound, true);
  assert.equal(duplicate.rootValid, false);
  assert.match(duplicate.issues[0]?.message ?? '', /duplicate ## 检查结果/);
});

test('formal sections reject missing block, multiple blocks, unclosed fence, and bad JSON', () => {
  const noBlock = parseFormalCheckResultsSection(parseReceipt(receiptWithSections('## 检查结果\n\nNo code block here.\n')));
  assert.equal(noBlock.rootValid, false);
  assert.match(noBlock.issues[0]?.message ?? '', /no closed fenced/);

  const twoBlocks = parseFormalCheckResultsSection(
    parseReceipt(
      receiptWithSections(`## 检查结果\n\n\`\`\`json\n${validResultsJson()}\n\`\`\`\n\n\`\`\`json\n{}\n\`\`\`\n`),
    ),
  );
  assert.equal(twoBlocks.rootValid, false);
  assert.match(twoBlocks.issues[0]?.message ?? '', /2 fenced/);

  const unclosed = parseExactJsonSection(
    parseReceipt(receiptWithSections('## 交付事实\n\n```json\n{"base":"aaaaaaa"}\n')),
    '交付事实',
  );
  assert.equal(unclosed.ok, false);
  if (!unclosed.ok) assert.match(unclosed.issue.message, /unclosed fenced block/);

  const badJson = parseFormalCheckResultsSection(
    parseReceipt(receiptWithSections('## 检查结果\n\n```json\n{bad json\n```\n')),
  );
  assert.equal(badJson.rootValid, false);
  assert.match(badJson.issues[0]?.message ?? '', /not valid JSON/);
});

test('formal ## 检查结果 rejects unknown root/row fields and invalid state/outcome pairs', () => {
  const unknownRoot = parseFormalCheckResultsSection(
    parseReceipt(receiptWithSections(`## 检查结果\n\n\`\`\`json\n${validResultsJson({ extraRoot: 1 })}\n\`\`\`\n`)),
  );
  assert.equal(unknownRoot.rootValid, false);
  assert.match(unknownRoot.issues[0]?.message ?? '', /extraRoot/);

  const badRows = parseFormalCheckResultsSection(
    parseReceipt(
      receiptWithSections(
        `## 检查结果\n\n\`\`\`json\n${validResultsJson({
          results: [
            {
              checkId: 'C1-CHECK',
              criterionId: 'C1',
              state: 'executed',
              outcome: 'unverified',
              evidencePath: 'a.json',
              executedBy: 'b',
              reviewRef: 'r',
              extraRowField: true,
            },
            {
              checkId: 'C2-CHECK',
              criterionId: 'C2',
              state: 'skipped',
              outcome: 'pass',
            },
          ],
        })}\n\`\`\`\n`,
      ),
    ),
  );
  assert.equal(badRows.rootValid, true);
  assert.ok(badRows.issues.some((i) => /extraRowField/.test(i.message)));
  assert.ok(badRows.issues.some((i) => /state=executed with outcome=unverified/.test(i.message)));
  assert.ok(badRows.issues.some((i) => /state=skipped with outcome=pass/.test(i.message)));
  assert.ok(badRows.issues.some((i) => /requires non-empty reason/.test(i.message)));
});

test('legacy extractDeliveryFacts keeps original substring leniency when check_contract is absent', () => {
  const legacyMd = receiptWithSections(`## 交付事实（旧版）

\`\`\`json
{
  "base": "${'a'.repeat(7)}",
  "head": "${'b'.repeat(7)}",
  "changedCount": 0,
  "commands": [{ "command": "npm test", "exitCode": 0 }]
}
\`\`\`
`);
  const receipt = parseReceipt(legacyMd);
  const legacyFacts = extractDeliveryFacts(receipt);
  assert.equal(legacyFacts.sectionFound, true);
  assert.equal(legacyFacts.blockFound, true);
  assert.deepEqual(legacyFacts.issues, []);

  // Strict exact-heading check rejects the suffixed heading for formal packages.
  const strict = parseExactJsonSection(receipt, '交付事实');
  assert.equal(strict.ok, false);
});
