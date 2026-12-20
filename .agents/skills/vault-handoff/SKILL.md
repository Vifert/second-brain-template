---
name: vault-handoff
description: "End-of-session upkeep for the vault — HANDOFF.md and its session log, the rules, global memory, and a final commit and push. The owner types /vault-handoff; the agent never starts it. Explicit only: start it when the owner invokes it by name, never on your own."
---

<!-- Generated from .claude/skills/vault-handoff/SKILL.md by node tools/agents-sync.js — edit that file, not this one. -->

# Hand the session over

The owner typed `/vault-handoff`, so updating the cross-session record is
authorised for this run. A coding agent carries no memory between sessions:
HANDOFF.md is that memory, and a future session trusts it over its own
assumptions. Do each step; skip one that has nothing to do.

1. **Session log.** Append an entry to HANDOFF.md's `## Session Log`: what
   happened, what was decided and why, and what was deliberately left alone
   and why. **Record reasoning, not just actions**, so a future session does
   not "fix" a deliberate choice.
2. **HANDOFF.md.** Refresh Current State, Waiting On and Open Threads; add a
   lasting decision under Decisions; bump the date and the session count.
   HANDOFF.md is read every session, so its size is a permanent tax: the
   build warns when it passes its budget in `CONTEXT_BUDGET_TOKENS`
   (`tools/lib/rules.js`). The remedy is to move detail out, never to delete
   or summarise it to fit (D01): the oldest session entries go word for word
   into `wiki/tooling/worklog/vault-session-log.md` (a `kind: log` node, one
   `### YYYY-MM-DD (D-Mon-YY)` heading per session day; create it the first
   time, following `.claude/rules/wiki-writing.md`), and a decision's full
   reasoning into a `detail` node in `wiki/tooling/`, leaving one line here.
3. **AGENTS.md and the rules.** If a rule changed this session, revise the file
   that holds it — the always-on core, `AGENTS.md`, or a `.claude/rules/` file — and grep the
   vault and `tools/` for its old wording (D20). If nothing changed, say so and
   leave them.
4. **Global memory at `{{MEMORY_PATH}}`: review, list, ask — never change it on
   your own** (D111). One fact per file, each with its pointer in `MEMORY.md`.
   Cleaning it up matters more than adding to it.
   1. Run `node tools/memory-review.js`. It lists every note, oldest first,
      and what is mechanically wrong: index lines pointing nowhere, notes the
      index leaves out, broken links, vault paths that are gone, near-duplicates.
   2. Read every note against what this session and the vault now say: what is
      outdated, wrong, or no longer wanted.
   3. Then what is missing: anything from this session important enough to
      outlive the vault, or a note that needs an update.
   4. **Nothing worth changing**: say so in one line ("Memory: nothing to
      change") and ask nothing; do not raise memory every handoff. Otherwise
      show it all as one numbered list, removals and fixes first, then updates,
      then additions, each with the note and the change in a line. End with,
      word for word: ❓ **Which memory changes should I make?**
   5. Change only the items the owner picks in their reply, then say what
      changed. In Claude Code a hook refuses any memory change until their
      latest message answers that question; "none" leaves memory as it is.
5. **Build, self-test, commit, push.** `node tools/build-index.js` must end
   `PROBLEMS: none`; run `node tools/selftest.js` if tooling changed. Check the
   exit status, never a piped tail. Commit with the counts that changed —
   nodes, sections, edges — and push.
6. **Report** in a few lines what was updated, and anything still waiting in
   `raw/` for `/vault-compile`.

## Why this is gated

The session record is the owner's to start, like the compile and the audits
(inherited from Vifert's vault, 24 September 2026, D87). The agent still commits
and pushes its own work once the build is clean, and at the end of a session
that changed the vault reminds the owner once, in one line, to type
`/vault-handoff`.
