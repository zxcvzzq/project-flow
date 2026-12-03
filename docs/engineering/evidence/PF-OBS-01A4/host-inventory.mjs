#!/usr/bin/env node
/**
 * M4 host capability inventory (read-only; PF-OBS-01A4 evidence driver).
 * Inspects the installed DSH NEXT.app bundle WITHOUT launching it: launching the real
 * app would mean vendor/cloud traffic (auto-update, telemetry, account) and a login —
 * all red-lined for this batch. Produces raw/host-inventory.txt used by M4.md.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'raw', 'host-inventory.txt');
writeFileSync(out, '# DSH NEXT host capability inventory (read of the installed bundle only)\n\n', 'utf8');
const log = (text) => appendFileSync(out, text + '\n', 'utf8');

const APP = '/Applications/DSH NEXT.app';
const info = execFileSync('plutil', ['-convert', 'json', '-o', '-', APP + '/Contents/Info.plist'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
const parsed = JSON.parse(info);
log(`CFBundleShortVersionString=${parsed.CFBundleShortVersionString}`);
log(`CFBundleIdentifier=${parsed.CFBundleIdentifier}`);
log('');

const ASAR = join(APP, 'Contents', 'Resources', 'app.asar');
const fd = await import('node:fs').then((fs) => fs.openSync(ASAR, 'r'));
const fs = await import('node:fs');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const headerSize = head.readUInt32LE(12);
const hb = Buffer.alloc(headerSize);
fs.readSync(fd, hb, 0, headerSize, 16);
const json = JSON.parse(hb.toString('utf8').replace(/\0+$/, ''));
const names = [];
const walk = (node, prefix) => {
  if (node.files) {
    for (const k of Object.keys(node.files)) walk(node.files[k], prefix + '/' + k);
  } else names.push(prefix);
};
walk(json, '');
log(`asar file entries: ${names.length}`);
const pkgs = new Set();
for (const f of names) {
  const m = /^\/node_modules\/(@deepseek-ai\/[^/]+)\/package\.json$/.exec(f);
  if (m) pkgs.add(m[1]);
}
const relevant = [...pkgs].filter((p) => /card|detail|typert|present|plugin|skill|mcp|sidebar|slots|conversation/i.test(p)).sort();
log('');
log('# extension-point-relevant packages present in the frozen host:');
for (const p of relevant) log('- ' + p);
log('');
log('# conclusion (see M4.md): the GenUI surface usable without host changes = host markdown/tool-row');
log('# rendering + MCP stdio entry + skill filesystem; a third-party standalone detail PAGE would');
log('# require installing a bundle (host-side registry change, outside the freeze) — recorded BLOCKED.');
