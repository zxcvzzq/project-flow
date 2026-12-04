import { readFileSync, writeFileSync } from 'node:fs';
const p = '/tmp/pf-eff-05-aud-v1/scenario/docs/engineering/tasks/交付-T-AUD.md';
const d3 = 'd2615b822786cc5f010de7d141165884bdf64ca1';
let text = readFileSync(p, 'utf8');
text = text.replace('verified_against: 6b7d384f58b1d51536d453d0c405e4927a6c36d4', `verified_against: ${d3}`);
text = text.replace('"head": "6b7d384f58b1d51536d453d0c405e4927a6c36d4"', `"head": "${d3}"`);
writeFileSync(p, text);
