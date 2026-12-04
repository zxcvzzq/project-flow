import { parseReceipt, extractDeliveryFacts } from '/Applications/My_everything/dsh/project-flow-eff-05-aud/src/core/receipt.ts';

const fm = `---\ntitle: t\ndoc_type: delivery_receipt\nstatus: READY\nowner: o\nlast_verified: 2026-12-04\nverified_against: abc1234\n---\n\n`;
const facts = (json) => parseReceipt(fm + `## 交付事实\n\n\`\`\`json\n${json}\n\`\`\`\n`);
const show = (name, receipt) => {
  const f = extractDeliveryFacts(receipt);
  console.log(`--- ${name}`);
  console.log(JSON.stringify({ sectionFound: f.sectionFound, blockFound: f.blockFound, base: f.base, head: f.head, changedCount: f.changedCount, commands: f.commands, evidence: f.evidence, issues: f.issues.map(i => `${i.kind}: ${i.detail}`) }, null, 1));
};

show('P1 missing required fields', facts('{}'));
show('P2 wrong types', facts('{"base":123,"head":"main","changedCount":"3","commands":"x","evidence":{}}'));
show('P3 contradictory counts', facts('{"base":"abc1234","head":"abc1234","changedCount":1,"commands":[{"command":"c","exitCode":0,"total":3,"passed":3,"failed":1}]}'));
show('P4 exit code out of range', facts('{"base":"abc1234","head":"abc1234","changedCount":0,"commands":[{"command":"c","exitCode":256},{"command":"d","exitCode":-1}]}'));
show('P5 unsafe evidence paths', facts('{"base":"abc1234","head":"abc1234","changedCount":0,"commands":[{"command":"c","exitCode":0}],"evidence":[{"path":"/etc/passwd"},{"path":"../escape.md"},{"path":"docs/../../etc/x"},{"path":"ok/a.md"}]}'));
show('P6 duplicate path different blobs', facts('{"base":"abc1234","head":"abc1234","changedCount":0,"commands":[{"command":"c","exitCode":0}],"evidence":[{"path":"e.md","blob":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},{"path":"e.md","blob":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}]}'));
show('P7 duplicate path identical/no blob', facts('{"base":"abc1234","head":"abc1234","changedCount":0,"commands":[{"command":"c","exitCode":0}],"evidence":[{"path":"e.md"},{"path":"e.md"}]}'));
show('P8 unknown field', facts('{"base":"abc1234","head":"abc1234","changedCount":0,"commands":[{"command":"c","exitCode":0}],"gatePassed":true}'));
show('P9 chronology not contradiction', facts('{"base":"abc1234","head":"abc1234","changedCount":0,"commands":[{"command":"c","exitCode":1,"total":2,"passed":0,"failed":2},{"command":"c","exitCode":0,"total":2,"passed":2,"failed":0}]}'));
show('P10 invalid JSON', facts('{ base: broken'));
show('P11 non-object root', facts('[1,2]'));
show('P12 legacy no section', parseReceipt(fm + '## 变更文件\n\n- `a.ts`\n'));
const two = parseReceipt(fm + '## 交付事实\n\n```json\n{"base":"abc1234","head":"abc1234","changedCount":0,"commands":[{"command":"c","exitCode":0}]}\n```\n\n```json\n{"changedCount":9}\n```\n');
show('P13 two blocks', two);
