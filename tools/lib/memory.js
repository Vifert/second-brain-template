'use strict';
// D111: the memory review behind /vault-handoff. the agent never changes global
// memory on its own: the handoff lists what is outdated, wrong, unwanted or
// missing, and the owner picks what to change. This finds the mechanical part.
const path = require('path');
const V = require('./vault');
const R = require('./rules');

/** Claude Code's memory folder for a project: its path with every non-alphanumeric as '-'. */
function memoryDir(vaultAbs, home = require('os').homedir()) {
  const project = String(vaultAbs).replace(/[^A-Za-z0-9]/g, '-');
  return path.join(home, '.claude', 'projects', project, 'memory');
}

const words = s => new Set(String(s).toLowerCase().match(/[a-z0-9]{3,}/g) || []);
function overlap(a, b) {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return 0;
  let common = 0;
  for (const w of x) if (y.has(w)) common++;
  return common / Math.min(x.size, y.size);
}

/**
 * files: { 'name.md': text } for every note except MEMORY.md; index: MEMORY.md's
 * text; exists(rel): whether a vault-relative path is there. Returns the notes,
 * oldest first, and the findings.
 */
function review({ files, index, exists = () => true }) {
  const notes = Object.entries(files).map(([file, text]) => {
    const parsed = V.parseFm(text) || { fm: {}, fmLines: 0 };
    const meta = parsed.fm.metadata && typeof parsed.fm.metadata === 'object' ? parsed.fm.metadata : {};
    const modified = String(meta.modified || parsed.fm.modified || (text.match(/^\s+modified:\s*(\S+)/m) || [])[1] || '').slice(0, 10);
    const body = text.split('\n').slice(parsed.fmLines).join('\n');
    return { file, name: String(parsed.fm.name || ''), description: String(parsed.fm.description || '').replace(/^"|"$/g, ''), modified, body };
  }).sort((a, b) => a.modified.localeCompare(b.modified) || a.file.localeCompare(b.file));
  const findings = [];
  const add = (kind, note, detail = '') => findings.push({ kind, note, detail });
  const indexed = new Set([...String(index).matchAll(/\]\(([^)]+\.md)\)/g)].map(m => m[1]));
  for (const f of indexed) if (!files[f]) add('index-points-nowhere', f);
  const names = new Set(notes.map(n => n.name || n.file.replace(/\.md$/, '')));
  for (const n of notes) {
    if (!indexed.has(n.file)) add('not-in-index', n.file);
    if (n.name && n.name !== n.file.replace(/\.md$/, '')) add('name-mismatch', n.file, n.name);
    for (const m of n.body.replace(/```[\s\S]*?```/g, ' ').replace(/``[\s\S]*?``/g, ' ').replace(/`[^`\n]*`/g, ' ').matchAll(/\[\[([^\]|#]+)/g)) if (!names.has(m[1].trim())) add('broken-link', n.file, m[1].trim());
    for (const m of n.body.matchAll(/`((?:tools|wiki|raw|\.claude|Excalidraw|templates|output)\/[^`\s]+)`/g)) {
      const rel = m[1].replace(/[:#].*$/, '');
      if (!/[*<{]|YYYY|\bMM\b/.test(rel) && !exists(rel)) add('missing-path', n.file, rel);
    }
  }
  for (let i = 0; i < notes.length; i++) for (let j = i + 1; j < notes.length; j++) {
    if (overlap(notes[i].description, notes[j].description) >= R.MEMORY_NEAR_DUPLICATE) add('near-duplicate', `${notes[i].file}+${notes[j].file}`);
  }
  return { notes: notes.map(({ body, ...n }) => n), findings };
}

module.exports = { review, memoryDir };
