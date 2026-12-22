import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel: string): string => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

const roleBook = read('skills/project-flow-author/SKILL.md');
const checklist = read('skills/project-flow-author/references/author-checklist.md');
const agents = read('AGENTS.md');
const flowSkill = read('skills/project-flow/SKILL.md');

test('C1 role book is discoverable, has complete frontmatter and honest authority boundaries', () => {
  const fm = roleBook.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(fm, 'SKILL.md must start with a YAML frontmatter block');
  assert.match(fm[1], /^name:\s*project-flow-author\s*$/m);
  assert.match(fm[1], /^description:\s*\S.+$/m);
  assert.match(fm[1], /^license:\s*\S+\s*$/m);
  assert.match(fm[1], /^metadata:\s*\n(?:[ \t]+.*\n)*?[ \t]+version:\s*\S+/m);

  assert.match(roleBook, /Astra\s*作者席/);
  for (const phrase of ['不替代 lead 审签', '独立审计', 'gate', 'builder', 'auditor', '不直接改实现']) {
    assert.ok(roleBook.includes(phrase), `role book must state boundary: ${phrase}`);
  }
  assert.ok(roleBook.includes('src/core/authoring.ts'));
  assert.ok(roleBook.includes('validateAuthoring'));
  assert.ok(roleBook.includes('只证明声明形状与包内绑定'));
  assert.ok(roleBook.includes('src/core/authoring-source-evidence.ts'));
  assert.ok(roleBook.includes('canonicalAuthoringTaskBookDigest'));
  assert.ok(roleBook.includes('tests/authoring-source-evidence.test.ts'));
  assert.match(roleBook, /PF-AUTHOR-01B\s*\*?\*?\s*仍?未实现/);
  assert.ok(roleBook.includes('requireDeclaration: false'));
  assert.ok(roleBook.includes('canonicalPlanningPackageDigest'));
  assert.ok(roleBook.includes('planning-only'));
  assert.ok(roleBook.includes('不是联合摘要'));
  assert.ok(roleBook.includes('Never used as authoritative 01B evidence'));

  for (const file of [agents, flowSkill]) {
    assert.ok(file.includes('skills/project-flow-author/SKILL.md'), 'must point at author role book');
    assert.ok(file.includes('skills/project-flow-author/references/author-checklist.md'), 'must point at checklist');
    assert.ok(file.includes('does not add or change any role permission'), 'pointer must not change role permissions');
  }
  assert.ok(checklist.trim().length > 0);
});

test('C2 author workflow is executable, has a tool plan and frozen long inputs', () => {
  for (const phrase of ['已批准范围', '核对当前源码 / schema / help / 测试', '唯一机器事实源', 'canonical 联合摘要', '只读自检', '交 lead 审签']) {
    assert.ok(roleBook.includes(phrase), `workflow step missing: ${phrase}`);
  }
  for (const phrase of ['禁止用 lead 摘要', '替代任务包/任务书', '漏写 C1', '未验证', '发现命令的方法', '缺少哪个前置']) {
    assert.ok(roleBook.includes(phrase), `author workflow boundary missing: ${phrase}`);
  }
  for (const phrase of ['执行角色', '工具', '工作目录', '输入', '精确命令或发现命令的方法', '预期退出码', '关键输出', '证据路径', '失败时如何记/停']) {
    assert.ok(roleBook.includes(phrase), `execution route field missing: ${phrase}`);
  }
  const tableHead = '| 步骤 | 执行角色 | 工具 | 精确命令或来源 | 只读/写入 | 产物 | 失败处理 |';
  assert.ok(roleBook.includes(tableHead), 'tool plan table must have all required columns');
  assert.ok(roleBook.includes('### 5.1 必须执行（must）'));
  assert.ok(roleBook.includes('### 5.2 可选建议（optional'));
  const mustPart = roleBook.split('### 5.1 必须执行（must）')[1].split('### 5.2 可选建议')[0];
  assert.equal((mustPart.match(/^\| M\d+ /gm) ?? []).length, 7, 'seven mandatory tool steps');
  const optionalPart = roleBook.split('### 5.2 可选建议')[1].split('## 6.')[0];
  assert.ok((optionalPart.match(/^\| O\d+ /gm) ?? []).length >= 1, 'optional suggestions are separate');

  for (const phrase of ['冻结长夹具或验证器（必须）', '**路径**', '**sha256**', '**完整调用命令**', '**验证范围**', '**不验证范围**', '禁止把长脚本全文', 'shasum -a 256']) {
    assert.ok(roleBook.includes(phrase), `frozen input requirement missing: ${phrase}`);
  }
  assert.ok(roleBook.includes('运行命令并读回'));
  assert.ok(roleBook.includes('不得以口头声明'));
  assert.ok(roleBook.includes('执行路线模板'));
});

test('C3 seven real lessons each carry wrong/right and a mechanical check or gate', () => {
  const parts = roleBook.split(/^### 例 (\d+)：/m);
  assert.equal(parts.length, 1 + 7 * 2, 'exactly seven lesson blocks');
  const lessons = [] as { title: string; body: string }[];
  for (let i = 1; i < parts.length; i += 2) {
    assert.equal(Number(parts[i]), (i + 1) / 2, 'lesson numbers are consecutive');
    lessons.push({ title: parts[i + 1].split('\n', 1)[0], body: parts[i + 1] });
  }
  assert.equal(lessons.length, 7);
  const required = [
    ['旧任务', '任务 id', 'docs/engineering/evidence/'],
    ['output_ref', 'plan_version', 'v1', 'v3'],
    ['3 个文件', '4 个文件', 'git diff --name-status'],
    ['reviewer', 'auditor', '只读', '源码', '测试', 'ROLE_READ_ONLY_PATH'],
    ['lead', '压缩提示', 'C1', 'CR-02'],
    ['planning-only', 'canonicalPlanningPackageDigest', 'canonicalAuthoringTaskBookDigest', '权威'],
    ['长脚本', '摘要', 'sha256', '全文'],
  ];
  lessons.forEach((lesson, index) => {
    for (const phrase of ['错在哪', '怎么改', '机检/门']) {
      assert.ok(lesson.body.includes(phrase), `lesson ${index + 1} missing ${phrase}`);
    }
    for (const phrase of required[index]) {
      assert.ok(lesson.body.includes(phrase), `lesson ${index + 1} missing coverage keyword ${phrase}`);
    }
    assert.match(lesson.body, /check-return|task validate|shasum|tests\/|gate|validateAuthoring|checkSyntheticAuthoringSource|git diff/);
  });
});

test('C4 checklist has at least 12 checkboxes in four themes and real commands', () => {
  assert.ok((checklist.match(/^- \[ \] /gm) ?? []).length >= 12, 'at least 12 checklist items');
  const headings = [...checklist.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  assert.ok(headings.length >= 4, 'at least four checklist themes');
  for (const theme of ['范围与授权', '单一来源与摘要', '路径角色与命令可执行', '预算停止点与交付自检']) {
    const heading = headings.find((h) => h.includes(theme));
    assert.ok(heading, `missing checklist theme ${theme}`);
    const section = checklist.split(`## ${heading}`)[1].split('\n## ')[0];
    assert.ok((section.match(/^- \[ \] /gm) ?? []).length >= 3, `${theme} has observable items`);
  }
  for (const phrase of [
    'node src/cli.ts task validate --task=<file> --json',
    'node src/cli.ts brief --task=<file> --out=<scratch-file> --force',
    'canonical 摘要核对',
    'doc_impact',
    'output_ref', 'plan_version', 'allowed_paths', 'forbidden_paths',
    '工作目录', 'sha256', '先红后绿', '占位', '旧任务路径',
  ]) {
    assert.ok(checklist.includes(phrase), `checklist missing: ${phrase}`);
  }
  assert.ok(checklist.includes('skills/project-flow-author/SKILL.md'));
  const boxes = checklist.split('\n').filter((line) => line.startsWith('- [ ] '));
  assert.ok(boxes.every((line) => line.trim().length > 10), 'checklist items must be observable');
});
