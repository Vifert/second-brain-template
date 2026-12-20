'use strict';
// Pure checks behind the hooks in tools/hooks/ (Claude Code's, and Codex's generated from them). A trap that bit
// more than once is enforced by the harness, not by memory: backticks bash
// executes (D13), CRLF from Python's write_text (D76), control bytes (D03),
// and a stale index at the end of a turn (D87).
const fs = require('fs');
const path = require('path');
const { controlCharLines } = require('./vault');

const BT = String.fromCharCode(96);

/** How many backticks bash would execute in a command (D13). */
function executedBackticks(cmd) {
  const s = String(cmd);
  let n = 0, q = null;
  const pending = []; // heredocs whose bodies start at the next newline
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q === "'") { if (c === "'") q = null; continue; }
    if (c === '\\') { i++; continue; }
    if (q === '"') { if (c === '"') q = null; else if (c === BT) n++; continue; }
    if (c === "'" || c === '"') { q = c; continue; }
    if (c === BT) { n++; continue; }
    if (c === '<' && s[i + 1] === '<' && s[i + 2] !== '<') {
      const m = /^<<(-?)[ \t]*(?:'([^']+)'|"([^"]+)"|\\(\w+)|(\w+))/.exec(s.slice(i));
      if (m) { pending.push({ dash: !!m[1], delim: m[2] || m[3] || m[4] || m[5], expand: !!m[5] }); i += m[0].length - 1; }
      continue;
    }
    if (c === '\n' && pending.length) {
      let j = i + 1;
      for (const h of pending.splice(0)) {
        while (j <= s.length) {
          let e = s.indexOf('\n', j);
          if (e < 0) e = s.length;
          const line = s.slice(j, e);
          j = e + 1;
          if ((h.dash ? line.replace(/^\t+/, '') : line) === h.delim) break;
          if (h.expand) n += (line.split('\\' + BT).join('').split(BT).length - 1);
          if (e >= s.length) break;
        }
      }
      i = j - 1;
    }
  }
  return n;
}

/**
 * A check whose failure a pipe throws away (D101). A pipeline's status is its
 * last command's, so `node tools/scan-private.js | tail -1 && git push` pushes
 * whatever the scan found: on 25 September 2026 a flagged commit to this
 * template went out that way. Only a checking tool piped onward and then
 * chained with `&&` counts; `set -o pipefail` makes the chain honest again.
 */
// ">&" (as in 2>&1) is a redirect, not a separator, on either side of the pipe.
const CHECK_TOOL = /\bnode\s+\S*tools\/(?:selftest|build-index|audit|scan-private|agents-sync|bench)\.js\b(?:>&|[^|&;\n])*\|(?!\|)(?:>&|[^&;\n])*&&/;
function maskedCheck(cmd) { return !/\bpipefail\b/.test(cmd) && CHECK_TOOL.test(cmd); }

function bashProblems(cmd) {
  const out = [];
  if (/\bwrite_text\s*\(/.test(cmd)) out.push("Python's write_text rewrites every line ending to CRLF on Windows (D76) — use the Edit or Write tool, or write bytes with an explicit newline");
  if (executedBackticks(cmd)) out.push("bash would execute the backticks in this command and splice their output in (D13) — put markdown in a file with the Write tool, or use single quotes or a quoted heredoc (<<'EOF')");
  if (maskedCheck(cmd)) out.push("a pipe returns its last command's status, so the && after this check goes on even when the check failed (D101) — send the check's output to a file and test its exit code, or add set -o pipefail");
  return out;
}

function mdProblems(text) {
  const out = [];
  if (/\r\n/.test(text)) out.push('CRLF line endings — the vault is LF (D76); rewrite the file with LF');
  const cc = controlCharLines(text);
  if (cc.length) out.push(`control byte(s) on line(s) ${cc.join(', ')} — a \\uXXXX escape typed into Write or Edit becomes the byte itself (D03)`);
  return out;
}

/** True when a note in wiki/ or Excalidraw/ changed after the last build (D87). */
function staleIndex(vaultAbs) {
  const idx = path.join(vaultAbs, 'wiki', '_index.tsv');
  if (!fs.existsSync(idx)) return true;
  const built = fs.statSync(idx).mtimeMs;
  const newer = dir => fs.existsSync(dir) && fs.readdirSync(dir, { withFileTypes: true }).some(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return !e.name.startsWith('.') && newer(p);
    return e.name.endsWith('.md') && !e.name.startsWith('_') && !/[\\/]profile[\\/]now\.md$/.test(p) && fs.statSync(p).mtimeMs > built;
  });
  return newer(path.join(vaultAbs, 'wiki')) || newer(path.join(vaultAbs, 'Excalidraw'));
}

/**
 * The files an edit touched, whichever agent made it (D92). Claude Code's
 * Write and Edit name one `tool_input.file_path`; Codex edits through
 * `apply_patch`, whose patch text arrives in `tool_input.command` and names
 * each file on an `*** Add File:`, `*** Update File:` or `*** Move to:` line.
 * Relative paths resolve against the session's `cwd`.
 */
function editedFiles(input) {
  const ti = (input && input.tool_input) || {};
  const cwd = (input && input.cwd) || process.cwd();
  if (typeof ti.file_path === 'string' && ti.file_path) return [path.resolve(cwd, ti.file_path)];
  if (typeof ti.command !== 'string') return [];
  const out = [];
  for (const m of ti.command.matchAll(/^\*\*\* (?:Add File|Update File|Move to): (.+?)\s*$/gm)) out.push(path.resolve(cwd, m[1]));
  return [...new Set(out)];
}

// D110 (vault D101): pull once when a session starts, if the vault has a remote on any host.

/** A session start pulls; a resume, a /clear or a compact does not. No source is a run by hand. */
function pullOnSource(source) {
  return source === undefined || source === 'startup';
}

/** The remote and remote-tracking ref to pull from: the branch's upstream, else origin, else the only remote. */
function pickRemote({ branch, branchRemote, branchMerge, remotes = [] }) {
  if (branchRemote && branchRemote !== '.' && remotes.includes(branchRemote) && branchMerge) {
    return { remote: branchRemote, ref: `${branchRemote}/${branchMerge.replace(/^refs\/heads\//, '')}` };
  }
  const remote = remotes.includes('origin') ? 'origin' : remotes.length === 1 ? remotes[0] : null;
  if (remote) return { remote, ref: `${remote}/${branch}` };
  return { reason: remotes.length ? 'ambiguous' : 'none' };
}

function pullPlan(s) {
  if (!s.url) return { action: 'silent' };
  if (s.detached) return { action: 'detached' };
  if (!s.fetched) return { action: 'offline' };
  if (s.refExists === false) return { action: 'unpublished' };
  if (s.compared === false) return { action: 'compare-failed' };
  if (!s.ahead && !s.behind) return { action: 'silent' };
  if (!s.ahead) return { action: 'pull' };
  if (s.behind) return { action: 'diverged' };
  return { action: 'ahead' };
}

/** The one line the session-start hook prints for a plan, or '' (D110). */
function pullMessage(plan, ctx = {}, outcome = {}) {
  const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  const where = ctx.remote || 'the remote';
  const say = text => `Vault sync (D110): ${text}`;
  switch (plan.action) {
    case 'pull': return outcome.merged
      ? say(`pulled ${n(ctx.behind, 'new snapshot')} from ${where} at session start${outcome.rebuilt ? ', and rebuilt the index' : outcome.rebuilt === false ? ', but the index rebuild reported problems: run node tools/build-index.js' : ''}.`)
      : say(`${where} has ${n(ctx.behind, 'new snapshot')}, but git refused the fast-forward (${outcome.why || 'no reason given'}). Nothing changed: sort it out before the first change.`);
    case 'diverged': return say(`this copy has ${n(ctx.ahead, 'snapshot')} not on ${where}, and ${where} has ${n(ctx.behind, 'snapshot')} not here. Nothing changed: rebase onto ${ctx.ref} before the first change.`);
    case 'offline': return say(`could not reach ${where}, so nothing was pulled. Pull before the first change if the network comes back.`);
    case 'ahead': return say(`${n(ctx.ahead, 'snapshot')} here ${ctx.ahead === 1 ? 'is' : 'are'} not on ${where} yet. Nothing was pushed.`);
    case 'detached': return say('HEAD is detached (a rebase or checkout in progress?), so nothing was pulled. Pull once the branch is back.');
    case 'unpublished': return say(`${where} has no ${ctx.ref} yet, so there is nothing to pull. Nothing was pushed.`);
    case 'compare-failed': return say(`could not compare this copy with ${ctx.ref}, so nothing was pulled. Check it before the first change.`);
    case 'ambiguous': return say('this branch has no upstream and the vault has several remotes, none called origin, so nothing was pulled. Set an upstream.');
    default: return '';
  }
}

// D111 (vault D102): the agent changes global memory only after the owner answers the numbered
// memory list in chat. No pop-up: a change is refused unless his latest chat
// message replies to that list. Reading memory is never refused.
const MEMORY_QUESTION = 'Which memory changes should I make?';
const slashPath = p => String(p || '').replace(/\\/g, '/').replace(/^\/([a-z])\//i, '$1:/');
const canonical = p => path.posix.normalize(slashPath(p)).replace(/\/+$/, '').toLowerCase();
// Commands that only read what they name; cp and Copy-Item read unless memory is their target.
const READ_ONLY = new Set(['ls', 'cat', 'head', 'tail', 'grep', 'rg', 'wc', 'find', 'stat', 'diff', 'sed', 'awk', 'sort', 'uniq', 'cut', 'echo', 'printf', 'test', 'cd', 'pwd', 'file', 'less', 'more', 'get-content', 'get-childitem', 'select-string', 'type', 'dir', 'gc', 'gci', 'sls']);
const COPIERS = new Set(['cp', 'copy', 'copy-item', 'robocopy', 'xcopy']);
const words = seg => (seg.match(/"[^"]*"|'[^']*'|\S+/g) || []).map(w => w.replace(/^["']|["']$/g, ''));

/** True when a tool call would change a file in the memory folder `memDir`. */
function memoryWrite(tool, input, memDir) {
  const dir = canonical(memDir);
  if (!dir) return false;
  if (/^(Write|Edit|MultiEdit|NotebookEdit)$/.test(tool)) {
    const p = input.file_path || input.notebook_path;
    return !!p && (canonical(p) + '/').startsWith(dir + '/');
  }
  if (tool !== 'Bash' && tool !== 'PowerShell') return false;
  const cmd = String(input.command || '');
  const project = path.posix.basename(path.posix.dirname(dir));
  if (!new RegExp(project.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(cmd)) return false;
  const inMemory = s => /(^|[\\/'"\s])memory([\\/'"\s]|$)/i.test(s);
  for (const seg of cmd.split(/&&|\|\||;|\||\n/)) {
    const clean = seg.replace(/2>&1|\d?>\s*\/dev\/null|\d?>\s*\$null/g, ' ');
    for (const m of clean.matchAll(/>>?\s*("[^"]*"|'[^']*'|\S+)/g)) if (inMemory(m[1])) return true;
    const w = words(clean.replace(/>>?\s*("[^"]*"|'[^']*'|\S+)/g, ' ')).filter(x => !/^\w+=/.test(x));
    if (!w.length || !inMemory(seg)) continue;
    const cmd0 = w[0].toLowerCase();
    if (COPIERS.has(cmd0)) { if (inMemory(w[w.length - 1])) return true; continue; }
    if (cmd0 === 'sed' && w.some(x => /^-i/.test(x))) return true;
    if (cmd0 === 'find' && w.some(x => /^-(delete|exec)/.test(x))) return true;
    if (READ_ONLY.has(cmd0) || (cmd0 === 'node' && /tools[\\/]memory-review\.js/.test(seg))) continue;
    return true;
  }
  return false;
}

const notification = j => /task-notification/.test(JSON.stringify([j.origin, j.attachment && j.attachment.origin])) || /^\s*<task-notification>/.test(String(j.attachment && j.attachment.prompt || ''));
/** The text of a message the owner typed, or null for any other row. */
function humanText(j) {
  if (j.type === 'attachment' && j.attachment && j.attachment.type === 'queued_command') return notification(j) ? null : String(j.attachment.prompt || '');
  if (j.type !== 'user' || j.isMeta || !j.origin || j.origin.kind !== 'human') return null;
  const c = j.message && j.message.content;
  return typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x.type === 'text').map(x => x.text).join('\n') : '';
}
const assistantText = j => j.type === 'assistant' && j.message && Array.isArray(j.message.content)
  ? j.message.content.filter(x => x.type === 'text').map(x => x.text).join('\n') : '';
// An answer picks items when it names a number, "all", "the rest", "yes" or "go ahead".
const PICKS = /\d|\b(all|every(thing)?|the rest|yes|go ahead|do it|do them)\b/i;

/** True when the owner's latest typed message answers the memory list and picks something. */
function memoryApproved(transcript) {
  const rows = [];
  for (const line of String(transcript).split('\n')) { if (!line.trim()) continue; try { rows.push(JSON.parse(line)); } catch { /* a partial line */ } }
  let last = -1;
  for (let i = rows.length - 1; i >= 0; i--) if (humanText(rows[i]) !== null) { last = i; break; }
  if (last < 0) return false;
  const answer = humanText(rows[last]);
  if (/<command-name>/.test(answer)) return false;
  if (!PICKS.test(answer.replace(/<!--[\s\S]*?-->/g, '').replace(/^>.*$/gm, ''))) return false;
  for (let i = last - 1; i >= 0; i--) {
    if (humanText(rows[i]) !== null) return false;
    if (assistantText(rows[i]).includes(MEMORY_QUESTION)) return true;
  }
  return false;
}

module.exports = { executedBackticks, bashProblems, maskedCheck, mdProblems, staleIndex, editedFiles, pullOnSource, pickRemote, pullPlan, pullMessage, memoryWrite, memoryApproved, MEMORY_QUESTION };
