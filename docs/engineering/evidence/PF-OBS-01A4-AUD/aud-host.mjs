#!/usr/bin/env node
/**
 * PF-OBS-01A4-AUD · A2 independent read-only host inventory.
 * Re-derives the builder's M4 facts from the installed bundle WITHOUT launching it:
 * plutil on Info.plist + raw asar header/file reads only. No network, no ports, no config writes.
 * Output goes to this audit's own raw/ dir (never overwrites builder evidence).
 */
import { execFileSync } from 'node:child_process';
import { openSync, readSync, closeSync, writeFileSync } from 'node:fs';

const APP = '/Applications/DSH NEXT.app';
const lines = [];
const log = (s) => { lines.push(s); console.log(s); };
const info = JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', APP + '/Contents/Info.plist'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
log(`CFBundleShortVersionString=${info.CFBundleShortVersionString}`);
log(`CFBundleIdentifier=${info.CFBundleIdentifier}`);
const ASAR = APP + '/Contents/Resources/app.asar';
const fd = openSync(ASAR, 'r');
const head = Buffer.alloc(16); readSync(fd, head, 0, 16, 0);
const headerSize = head.readUInt32LE(12);
const hb = Buffer.alloc(headerSize); readSync(fd, hb, 0, headerSize, 16);
const header = JSON.parse(hb.toString('utf8').replace(/\0+$/, ''));
const baseOffset = 16 + headerSize;
const entries = {};
const walk = (node, prefix) => {
  for (const k of Object.keys(node.files ?? {})) {
    const child = node.files[k];
    const p = prefix + '/' + k;
    if (child.files) walk(child, p); else entries[p] = child;
  }
};
walk(header, '');
log(`asar file entries: ${Object.keys(entries).length}`);
const readFile = (p) => {
  const e = entries[p];
  if (e === undefined || e.offset === undefined) return null;
  const buf = Buffer.alloc(Number(e.size));
  readSync(fd, buf, 0, Number(e.size), baseOffset + Number(e.offset));
  return buf.toString('utf8');
};
const pkgs = Object.keys(entries).filter((p) => /^\/node_modules\/@deepseek-ai\/[^/]+\/package\.json$/.test(p)).map((p) => p.split('/')[3]);
const relevant = [...new Set(pkgs)].filter((p) => /card|detail|typert|present|plugin|skill|mcp|sidebar|slots|conversation/i.test(p)).sort();
log('extension-point-relevant packages: ' + relevant.join(', '));
// independent extraction of the two decisive artifacts
const cardsReadme = Object.keys(entries).find((p) => /dsh-action-cards\/README\.md$/.test(p));
const readmeText = cardsReadme ? readFile(cardsReadme) : null;
log(`dsh-action-cards README path=${cardsReadme ?? 'NOT FOUND'}`);
if (readmeText !== null) {
  const reg = readmeText.split('\n').find((l) => l.includes('ctx.actionCards.register'));
  log('register-line: ' + (reg ?? 'NOT FOUND').slice(0, 400));
  log('README says kinds registered by kind packages via ctx.actionCards.register: ' + readmeText.includes('ctx.actionCards.register'));
}
const detailPkgPath = Object.keys(entries).find((p) => /dsh-plugin-detail\/package\.json$/.test(p));
const detailPkg = detailPkgPath ? JSON.parse(readFile(detailPkgPath)) : null;
log(`dsh-plugin-detail name=${detailPkg?.name} version=${detailPkg?.version}`);
log(`dsh-plugin-detail description=${detailPkg?.description}`);
// does any third-party standalone detail route/slot exist outside bundle install?
const detailFiles = Object.keys(entries).filter((p) => p.includes('dsh-plugin-detail/')).slice(0, 20);
log('dsh-plugin-detail files(sample): ' + detailFiles.join(', '));
const detailIndex = Object.keys(entries).find((p) => /dsh-plugin-detail\/lib\/index\.js$/.test(p));
const idxText = detailIndex ? readFile(detailIndex) : '';
log('dsh-plugin-detail lib/index.js mentions meta.detail: ' + idxText.includes('meta.detail'));
log('dsh-plugin-detail lib/index.js mentions DETAIL.md: ' + idxText.includes('DETAIL.md'));
closeSync(fd);
writeFileSync(new URL('./raw/aud-host-inventory.txt', import.meta.url), lines.join('\n') + '\n');
