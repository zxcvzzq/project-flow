import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = process.argv[2];
const archive = process.argv[3];
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'C5-LIVE-EVIDENCE-MANIFEST.json'), 'utf8'));
const safePath = (p) => typeof p === 'string' && p.length > 0 && !p.startsWith('/') && !p.includes('\\') && !p.split('/').includes('..') && !p.split('/').includes('.') && path.posix.normalize(p) === p;
const inside = (target) => { const rel = path.relative(root, target); return rel !== '' && !rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel); };
const rows = [];
for (const f of manifest.files) {
  const row = { path: f.path, safePath: safePath(f.path), manifestBytes: f.bytes, manifestSha256: f.sha256 };
  try {
    const full = path.join(root, f.path);
    if (!inside(full)) { row.error = 'unsafe-resolved-path'; rows.push(row); continue; }
    const st = fs.lstatSync(full);
    row.regularFile = st.isFile() && !st.isSymbolicLink();
    const buf = fs.readFileSync(full);
    row.actualBytes = buf.length;
    row.actualSha256 = sha256(buf);
    row.bytesMatch = buf.length === f.bytes;
    row.sha256Match = row.actualSha256 === f.sha256;
    if (archive) {
      const abuf = fs.readFileSync(path.join(archive, f.path));
      row.archiveBytesMatch = abuf.length === f.bytes;
      row.archiveSha256Match = sha256(abuf) === f.sha256;
    }
  } catch (e) { row.error = e.message; }
  rows.push(row);
}
const byPath = new Map(manifest.files.map((f) => [f.path, f]));
const duplicatePaths = manifest.files.length - byPath.size;
const sumsText = fs.readFileSync(path.join(root, 'C5-LIVE-EVIDENCE-SHA256SUMS'), 'utf8');
const sums = [];
for (const line of sumsText.split('\n')) {
  if (!line.trim()) continue;
  const m = line.match(/^([0-9a-f]{64})  (.+)$/);
  sums.push(m ? { sha256: m[1], path: m[2] } : { malformedLine: line });
}
const sumPaths = new Set(sums.map((s) => s.path));
const sumsOnly = [...sumPaths].filter((p) => !byPath.has(p));
const manifestOnly = [...byPath.keys()].filter((p) => !sumPaths.has(p));
const sumsMismatch = sums.filter((s) => { const f = byPath.get(s.path); return s.malformedLine || !f || f.sha256 !== s.sha256; });
const receiptHashLine = fs.readFileSync(path.join(root, 'C5-LIVE-RECEIPT.sha256'), 'utf8').trim();
const receiptBuf = fs.readFileSync(path.join(root, 'C5-LIVE-REAL-REFRESH-RECEIPT.md'));
const receiptActualHash = sha256(receiptBuf);
const receiptLineMatches = receiptHashLine.match(/^([0-9a-f]{64})  (.+)$/);
const topLevel = fs.readdirSync(root).sort();
const coveredTop = new Set(manifest.files.map((f) => f.path.split('/')[0]));
const uncoveredTop = topLevel.filter((n) => n !== 'C5-LIVE-EVIDENCE-MANIFEST.json' && !coveredTop.has(n));
const countRegularFiles = (dir, skip) => {
  if (skip.includes(path.basename(dir))) return null;
  let total = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name)); else if (e.isFile()) total++; } };
  walk(dir); return total;
};
const topDirs = {};
for (const n of topLevel) {
  const p = path.join(root, n);
  if (fs.lstatSync(p).isDirectory()) {
    const coveredHere = manifest.files.filter((f) => f.path.split('/')[0] === n).length;
    const total = n === 'dsh-home' ? null : countRegularFiles(p, ['dsh-home']);
    topDirs[n] = { manifestEntries: coveredHere, regularFilesOnDisk: total, note: n === 'dsh-home' ? 'not traversed by design (possible credentials); no contents read' : undefined };
  }
}
const result = {
  root, generatedBy: 'raw/verify-manifest.mjs',
  manifest: { schema: manifest.schema, generatedAt: manifest.generatedAt, rootField: manifest.root, conclusion: manifest.conclusion, scopeNote: manifest.scopeNote, manifestExcludesItself: manifest.manifestExcludesItself, fileCount: manifest.fileCount, filesLength: manifest.files.length, uniquePaths: byPath.size, duplicatePaths, includesManifestItself: byPath.has('C5-LIVE-EVIDENCE-MANIFEST.json'), includesSha256Sums: byPath.has('C5-LIVE-EVIDENCE-SHA256SUMS') },
  totals: { entries: rows.length, safeRelativePaths: rows.filter((r) => r.safePath).length, regularFiles: rows.filter((r) => r.regularFile).length, readable: rows.filter((r) => !r.error).length, bytesMatch: rows.filter((r) => r.bytesMatch).length, sha256Match: rows.filter((r) => r.sha256Match).length, missingOrError: rows.filter((r) => r.error).length, badPath: rows.filter((r) => !r.safePath).length, nonRegular: rows.filter((r) => r.regularFile === false).length },
  archive: archive ? { path: archive, bytesMatch: rows.filter((r) => r.archiveBytesMatch).length, sha256Match: rows.filter((r) => r.archiveSha256Match).length, mismatches: rows.filter((r) => !r.archiveBytesMatch || !r.archiveSha256Match).map((r) => r.path) } : null,
  sumsFile: { entries: sums.length, malformed: sums.filter((s) => s.malformedLine).length, onlyInSums: sumsOnly, onlyInManifest: manifestOnly, hashMismatchOrMalformed: sumsMismatch },
  receiptShaFile: { content: receiptHashLine, parsedSha: receiptLineMatches?.[1], parsedFile: receiptLineMatches?.[2], actualReceiptSha256: receiptActualHash, matches: receiptLineMatches?.[1] === receiptActualHash },
  coverage: { topLevel, coveredTopSegments: [...coveredTop].sort(), uncoveredTopLevelEntries: uncoveredTop, topDirs },
  mismatches: rows.filter((r) => r.error || !r.safePath || !r.regularFile || !r.bytesMatch || !r.sha256Match),
};
console.log(JSON.stringify(result, null, 2));
