#!/usr/bin/env node
'use strict';
// D111: list the global memory for /vault-handoff's review — every note,
// oldest first, then what is mechanically wrong. It reads only; the agent changes
// memory only after the owner picks the items in chat.
const fs = require('fs');
const path = require('path');
const Mem = require('./lib/memory');

const VAULT = path.resolve(__dirname, '..');
const dir = process.argv[2] || Mem.memoryDir(VAULT);
if (!fs.existsSync(dir)) { console.log(`memory-review: no memory folder at ${dir}`); process.exit(0); }
const files = {};
for (const f of fs.readdirSync(dir)) if (f.endsWith('.md') && f !== 'MEMORY.md') files[f] = fs.readFileSync(path.join(dir, f), 'utf8');
const indexFile = path.join(dir, 'MEMORY.md');
const index = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : '';
const r = Mem.review({ files, index, exists: rel => fs.existsSync(path.join(VAULT, rel)) });

console.log(`memory-review: ${r.notes.length} notes in ${dir}, oldest first`);
r.notes.forEach((n, i) => console.log(`${i + 1}. ${n.file} (${n.modified || 'no date'}) — ${n.description}`));
const LABEL = {
  'index-points-nowhere': 'MEMORY.md points to a note that does not exist',
  'not-in-index': 'note missing from MEMORY.md',
  'broken-link': 'links to a note that does not exist',
  'name-mismatch': "frontmatter name differs from the file name",
  'missing-path': 'names a vault path that is gone',
  'near-duplicate': 'two notes say nearly the same thing',
};
console.log(r.findings.length ? `\nfindings: ${r.findings.length}` : '\nfindings: none');
for (const f of r.findings) console.log(`- ${LABEL[f.kind]}: ${f.note}${f.detail ? ` (${f.detail})` : ''}`);
