'use strict';
// Checks a single write can break, run by the builder on every build. They
// lived in audit.js until 2026-09-19; the audit now runs only when the owner
// types /vault-audit, so a check that catches a mistake the moment a capture
// makes it belongs here. A node is { rel, fm, lines, code }: lines is the file
// split on '\n', code the same with fenced code blanked (V.blankFences).

const path = require('path');
const V = require('./vault');
const R = require('./rules');
const { fenceProblems } = require('./text');

// Logs are dated history and verbatim nodes are the source's own words: both
// keep what they say.
const exempt = n => n.fm.kind === 'log' || n.fm.verbatim === 'true';
const slugOf = n => path.posix.basename(n.rel, '.md');

// Corrected claims that crept back, one hit per line per fence.
function forbiddenClaims(nodes, fences) {
  const res = fences.map(f => ({ reason: f.reason, re: new RegExp(f.pattern, 'i') }));
  const hits = [];
  for (const n of nodes) {
    if (exempt(n)) continue;
    n.lines.forEach((l, i) => { for (const f of res) if (f.re.test(l)) hits.push({ rel: n.rel, line: i + 1, reason: f.reason }); });
  }
  return hits;
}

// A fence carries the wrong claims it must catch and the true ones it must let
// through; each failing example is one issue.
function fenceExampleIssues(fences) {
  return fences.flatMap(f => fenceProblems(f).map(x => `/${String(f.pattern).slice(0, 36)}…/ ${x}`));
}

// A [sic] that points at another place in the same source picks a side in a
// contradiction nobody settled.
function sidedSic(nodes) {
  const hits = [];
  for (const n of nodes) {
    if (n.fm.verbatim !== 'true') continue;
    n.lines.forEach((l, i) => { for (const b of V.sicTakesSide(l)) hits.push({ rel: n.rel, line: i + 1, note: b }); });
  }
  return hits;
}

// A person named in a node's body is linked from it. The owner is the subject
// of the whole vault, so naming them needs no link.
// D105: a wikilink's text is already a link, so it is blanked before matching,
// and names are matched longest first, each match blanked. In Vifert's vault,
// where this was built, one person's alias "Pramod" matched inside "Pramod
// Dasharatha Rao", another person, even inside a link to him, and failed 22
// correct lines; a short name is never again read inside a longer one.
function unlinkedPeople(nodes, ownerSlug) {
  const names = [];
  for (const n of nodes.filter(m => m.rel.includes('/people/') && slugOf(m) !== ownerSlug)) {
    const aliases = Array.isArray(n.fm.aliases) ? n.fm.aliases : n.fm.aliases ? [n.fm.aliases] : [];
    for (const x of V.mentionNames(n.fm.title, aliases)) {
      if (x.length >= 4) names.push({ slug: slugOf(n), len: x.length, re: V.nameRegex(x, 'gu') });
    }
  }
  names.sort((a, b) => b.len - a.len);
  const hits = [];
  for (const n of nodes) {
    if (exempt(n) || n.rel === R.NOW_PATH) continue;
    const start = n.lines.indexOf('---', 1) + 1;
    const linked = new Set(V.extractLinks(n.lines.join('\n')).links.map(l => l.target.split('/').pop()));
    const found = new Map();
    n.code.forEach((raw, k) => {
      if (k < start) return;
      let l = V.blankInlineCode(raw).replace(/\[\[[^\]]*\]\]/g, m => ' '.repeat(m.length));
      for (const nm of names) {
        l = l.replace(nm.re, m => {
          if (!found.has(nm.slug)) found.set(nm.slug, k + 1);
          return ' '.repeat(m.length);
        });
      }
    });
    for (const [slug, line] of found) {
      if (slug === slugOf(n) || linked.has(slug)) continue;
      hits.push({ rel: n.rel, line, slug });
    }
  }
  return hits;
}

// D97: a gendered pronoun for someone whose pronouns were never stated, on a
// line written since the last commit. In Vifert's vault, where this was built,
// the audit's watch list (D25) found "asked her" for a colleague nine days
// after it was written, and "she" for someone in the very entry that said her
// pronouns were not stated: guesses caught only when the owner next asked for
// an audit. Only new or changed lines count, so history already reviewed is
// never re-flagged; verbatim nodes are the source's own words. Logs count.
// headOf(rel) returns the committed text, or null for a new file.
function unstatedPronouns(nodes, persons, headOf) {
  const hits = [];
  for (const n of nodes) {
    if (n.fm.verbatim === 'true' || n.rel === R.NOW_PATH) continue;
    const head = headOf(n.rel);
    const old = new Map();
    for (const l of head ? head.replace(/\r\n/g, '\n').split('\n') : []) old.set(l, (old.get(l) || 0) + 1);
    const ownSlug = n.rel.includes('/people/') ? slugOf(n) : null;
    let paragraph = '';
    n.lines.forEach((line, i) => {
      if (!line.trim()) { paragraph = ''; return; }
      // each bullet, heading or row stands alone; a wrapped sentence does not (D100)
      if (/^\s*(?:[-*+]\s|\d+\.\s|#|\|)/.test(line)) paragraph = '';
      const seen = old.get(line) || 0;
      if (seen) old.set(line, seen - 1);
      else {
        for (const slug of V.pronounSuspects(line, persons, ownSlug, V.ownerOf(), paragraph)) {
          const p = persons.find(x => x.slug === slug);
          if (p && !p.pronouns) hits.push({ rel: n.rel, line: i + 1, slug });
        }
      }
      paragraph += `\n${line}`;
    });
  }
  return hits;
}

module.exports = { forbiddenClaims, fenceExampleIssues, sidedSic, unlinkedPeople, unstatedPronouns };
