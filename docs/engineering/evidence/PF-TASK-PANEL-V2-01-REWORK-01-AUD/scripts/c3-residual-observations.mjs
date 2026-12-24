import path from 'node:path';
import { pathToFileURL } from 'node:url';
const WT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-rework-01-aud';
const { projectProgressForPanel } = await import(pathToFileURL(path.join(WT, 'dsh-pf-route-config/src/progress-service.js')).href);
const report = (message) => ({ schemaVersion: 1, ok: true, command: 'progress', boundary: 'read-only-progress-projection', plan: {}, summary: {}, reviews: {}, diagnostics: [{ code: 'OBS', message }] });
const msg = (m) => projectProgressForPanel(report(m), { fetchedAt: '2026-12-24T17:00:00.000Z' }).diagnostics[0].message;
const cases = [
  ['unquoted last segment spaced, then comma', 'failed at /Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT, retry'],
  ['unquoted last segment spaced, end of text', '修复 /Users/alice/My App'],
  ['unquoted last segment spaced, then period', 'see /Users/alice/My App.'],
  ['unquoted path then ascii exclamation', 'failed at /Users/alice/file.ts!'],
  ['URL after colon', 'https://example.com/a/b'],
  ['unquoted spaced + following prose token with slash', 'see /Users/alice/My Folder/file.ts and/or src/core/scheduler.ts'],
  ['windows drive with spaced segment', 'C:\\Users\\alice\\My Folder\\app.ts'],
  ['F-01 original', '（/Applications/DSH NEXT.app/Contents/Resources/app.asar）'],
  ['quoted last segment spaced', '"/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT"'],
];
console.log('# C3 residual boundary observations (NOT acceptance assertions; recorded honestly)');
for (const [name, input] of cases) console.log(name + '\n  in : ' + JSON.stringify(input) + '\n  out: ' + JSON.stringify(msg(input)));