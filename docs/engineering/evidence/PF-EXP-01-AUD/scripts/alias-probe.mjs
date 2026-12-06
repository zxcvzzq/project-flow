import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const PF='/tmp/pf-exp01-aud', FIX=PF+'/fixture', D=PF+'/delivery';
const base=(findings, discovery)=>`---
title: Alias probe
doc_type: delivery_receipt
status: AUDITED
owner: fixture-auditor
last_verified: 2026-12-06
verified_against: fixture
---

# Alias probe

## Review conclusion
ACCEPTED — C1 fixture.

## 变更文件
- \`docs/engineering/tasks/交付-ALIAS.md\`

## 验证证据
先红 exit 1; 后绿 exit 0.

## 经验系统交付检查
- 采用 L-001（fixture）。

${findings}${discovery}
## 未验证
无

## 自决记录
无

## 需要人工复核
无
`;
const cases={
  'A-findings-first-closes': base('## Findings\n- 采纳 L-001：缺陷清单里的处置。\n\n','## 本次发现\n本次没有新增经验，详见上文。\n\n'),
  'B-findings-only-no-discovery': base('## Findings\n- 采纳 L-001：缺陷清单里的处置。\n\n',''),
  'C-discovery-first-free': base('## Findings\n- 采纳 L-001：缺陷清单里的处置。\n\n','## 本次发现\n本次没有新增经验，详见上文。\n\n'),
};
// C: put discovery before findings
cases['C-discovery-first-free']=`---
title: Alias probe
doc_type: delivery_receipt
status: AUDITED
owner: fixture-auditor
last_verified: 2026-12-06
verified_against: fixture
---

# Alias probe

## Review conclusion
ACCEPTED — C1 fixture.

## 变更文件
- \`docs/engineering/tasks/交付-ALIAS.md\`

## 验证证据
先红 exit 1; 后绿 exit 0.

## 经验系统交付检查
- 采用 L-001（fixture）。

## 本次发现
本次没有新增经验，详见上文。

## Findings
- 采纳 L-001：缺陷清单里的处置。

## 未验证
无

## 自决记录
无

## 需要人工复核
无
`;
for(const [name,text] of Object.entries(cases)){
  const p=PF+'/cases/alias-'+name+'.md'; fs.writeFileSync(p,text);
  const r=spawnSync(process.execPath,[D+'/src/cli.ts','check-return','--task='+PF+'/cases/C3/task.json','--receipt='+p,'--repo='+FIX,'--json'],{cwd:FIX,encoding:'utf8'});
  const j=(()=>{try{return JSON.parse(r.stdout)}catch{return null}})();
  console.log(name,'exit='+r.status,'rules='+(j?.findings?.map(f=>f.rule).join(',')||'-'),'EXP-01='+/EXP-01/.test(r.stderr));
}
