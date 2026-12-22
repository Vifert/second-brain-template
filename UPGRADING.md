# Upgrading a vault between major versions

A MAJOR release changes something an existing vault's build depends on —
frontmatter keys, folder rules, the index format, a cap that shrinks — so a
vault set up from an earlier major fails its build until it is migrated. Each
major gets a section here: what changed, why, and the exact steps, including a
command where one exists. Minor and patch releases never need a migration;
either may offer an optional step, listed here too.

Your vault records the version it was set up from in `HANDOFF.md` under
**Setup**.

## 1.x

The first public major. Nothing to migrate from.

### 1.1 — any coding agent (optional)

1.1 lets any coding agent run the vault (D90–D93). A vault set up from 1.0
keeps working under Claude Code as it is; the build only warns that its manual
is still in `CLAUDE.md`. To let Codex, Gemini CLI or another agent run it too,
ask your agent to do these steps, or do them yourself:

1. Save a copy of your `tools/`, take the new one, then carry your own
   settings across: `OWNER` and the tag facets in `tools/lib/rules.js`, the
   topics in `tools/build-index.js`, your `tools/probes.json`, and your own rows
   at the end of `tools/DEFECTS.md`. Everything else in the new `tools/` is
   the template's.
2. Rename your `CLAUDE.md` to `AGENTS.md`, then create a new `CLAUDE.md` whose
   first line is `@AGENTS.md`. Keep the credit block at the top of `AGENTS.md`.
   A line that is true for Claude Code alone may stay in `CLAUDE.md`; nothing
   else may, because the build fails a `CLAUDE.md` that repeats a section of
   the manual.
3. Run `node tools/agents-sync.js`. It writes `.agents/skills/`,
   `.codex/agents/` and `.codex/hooks.json` from your `.claude/`.
4. **Your own defect numbers.** 1.1 moves the first owner defect from D90 to
   D200, because the template's own rows now reach D93. If your ledger already
   has rows from D90, keep `OWNER_DEFECTS_FROM = 90` in your `rules.js`, so the
   credit block goes on counting only the rows you received from the template.
5. `node tools/selftest.js` and `node tools/build-index.js` — both clean — then
   the steps for your agent in `SETUP.md` § 4C.

### 1.2 — tailoring fitted to your life (recommended)

`vault-tailor` now gets to know your days and weeks — an optional free talk,
then questions built from it — and proposes skills, skill chains and
automations for any part of your life, recording every result in your vault.
A set-up vault now records each tailoring run in `HANDOFF.md` § Tailoring;
until its first dated line exists, the build warns and the audit fails (D95).

To upgrade a vault set up with 1.0 or 1.1, ask your agent to:

1. Copy `.claude/skills/vault-tailor/` and `.agents/skills/vault-tailor/`
   from this template over yours.
2. Copy `tools/lib/vault.js`, `tools/build-index.js`, `tools/audit.js` and
   `tools/selftest.js` — or merge them, if you changed them — and append the
   D95 row of `tools/DEFECTS.md` to yours.
3. Run `node tools/selftest.js` and `node tools/build-index.js`; the build
   now warns that tailoring has no record.
4. Run `/vault-tailor`. It ends by writing the dated line, and the warning
   goes for good. If you would rather not, add
   `- **YYYY-MM-DD — declined by the owner**`, with today's date, under a
   `## Tailoring` heading in `HANDOFF.md` yourself.

### 1.5.1 — a false alarm in the audit (optional)

1.5.1 fixes one audit check (D112). `/vault-audit` reported a compiled PDF,
DOCX or PPTX as having no full text when its full-text note named the file by
its path, `source: raw/_compiled/<file>`, instead of by its name alone,
`source: <file>`. Both forms now count. A vault set up from an earlier 1.x
keeps working as it is, and no note has to change. To take the fix, ask your
agent to do these steps, or do them yourself:

1. Save a copy of your `tools/`, take the new one, then carry your own
   settings across as in 1.1 step 1, plus your
   `tools/people-without-nodes.json`. If you are on 1.5.0, the files that
   changed are `tools/audit.js`, `tools/lib/vault.js`, `tools/selftest.js` and
   the D112 row of `tools/DEFECTS.md`.
2. Take the new `.claude/rules/wiki-writing.md`, keeping any lines you added.
3. `node tools/build-index.js`, which also brings the defect count in your
   credit block up to date, then `node tools/selftest.js`, both clean.

### 1.5.0 — global memory changes only when you pick them (recommended)

1.5.0 stops the agent writing, updating or deleting its global memory on its
own (D111). At each `/vault-handoff` it now reviews the existing memory notes
first (`node tools/memory-review.js` lists every note and what is mechanically
wrong), then what is missing, and shows one numbered list ending with
"Which memory changes should I make?"; it changes only what you pick in your
reply. When nothing needs changing it says so in one line and asks nothing.
In Claude Code a hook enforces it: a memory change is refused until your
latest message answers that list. Reading memory is never refused, and there
is no pop-up. A vault set up from an earlier 1.x keeps working as it is. To
take it, ask your agent to do these steps, or do them yourself:

1. Save a copy of your `tools/`, take the new one, then carry your own
   settings across as in 1.1 step 1, plus your
   `tools/people-without-nodes.json`.
2. Take the new `PreToolUse` entry for `pre-memory-guard.js` in
   `.claude/settings.json` (merge it into yours if you changed the file),
   step 4 of `.claude/skills/vault-handoff/SKILL.md` (keep your memory path)
   and `.claude/rules/tooling.md`, then run `node tools/agents-sync.js`.
3. `node tools/selftest.js` and `node tools/build-index.js`, both clean.

### 1.4.0 — a pull at session start, grouping folders, two audit checks (recommended)

1.4.0 brings five changes from Vifert's vault (D106–D110):

- **Pull at session start (D110).** In Claude Code a session-start hook pulls
  once when the vault has a remote, on any host, and says nothing when it has
  none, so it starts working the day you put the vault online. It only
  fast-forwards, then rebuilds the index; anything else (both sides changed, an
  update your local edits block, an unreachable remote) is one "Vault sync"
  line and no change. It never pushes. Other agents follow the same steps by
  hand: `AGENTS.md` § Version Control points them to `.claude/rules/tooling.md`
  § Hooks. Codex gets no generated copy of this hook.
- **Grouping folders (D109).** A topic can sit inside folders that hold no notes,
  such as `wiki/work/<employer>/<project>/`, so each job's projects stay
  together. Nothing changes until you list a topic in `TOPIC_PARENTS`.
- **Two audit checks.** A log's "he" or "she" beside people whose pronouns are
  all stated is read as yours, not flagged (D107); a closed item whose summary
  still says "next milestone" or "production target" is listed (D108).
- **A rule (D106):** when your project, role or manager changes, every note that
  told the old one as current is put in the past and fenced.

A vault set up from an earlier 1.x keeps working as it is. To take them, ask
your agent to do these steps, or do them yourself:

1. Save a copy of your `tools/`, take the new one, then carry your own
   settings across as in 1.1 step 1, plus your
   `tools/people-without-nodes.json`.
2. Take the new `.claude/settings.json` entry for `SessionStart` (merge it
   into yours if you changed the file), `.claude/rules/wiki-writing.md`,
   `.claude/rules/tooling.md` and the § Version Control bullet of
   `AGENTS.md`, keeping any lines you added, then run
   `node tools/agents-sync.js`.
3. To group projects, move each topic folder, for example
   `wiki/acme-project/` to `wiki/work/acme/acme-project/`, list it in
   `TOPIC_PARENTS` in `tools/lib/rules.js` (`'acme-project': 'work/acme'`),
   and point its graph colour group at the new path.
4. `node tools/selftest.js` and `node tools/build-index.js`, both clean.

### 1.3.1 — eight fixes from the reference vault (recommended)

1.3.1 brings eight fixes from Vifert's vault (D98–D105): the builder warns
about a code name only a log mentions, leads every dated section's gist with
the day as you type it, reads a wrapped sentence as one for pronouns, fails a
stray Obsidian tag anywhere it shows, and stops a short name being read inside
a longer one; a hook refuses a check piped into `tail` and chained with `&&`;
and the colour tool can keep folders clear of your theme's uncoloured nodes. A
vault set up from an earlier 1.x keeps working as it is. To take them, ask your
agent to do these steps, or do them yourself:

1. Save a copy of your `tools/`, take the new one, then carry your own
   settings across as in 1.1 step 1, plus your
   `tools/people-without-nodes.json`.
2. Take the new `.claude/rules/wiki-writing.md`, `.claude/rules/tooling.md`
   and `.claude/skills/vault-compile/SKILL.md`, keeping any lines you added,
   then run `node tools/agents-sync.js`.
3. If your graph colours are on, optionally set `fixedNodes` in the `GRAPH`
   settings of `tools/lib/rules.js` to your theme's colour for uncoloured
   nodes, then run `node tools/graph-colours.js`.
4. `node tools/selftest.js` and `node tools/build-index.js`, both clean. A
   stray tag the build now reports is fixed by escaping its hash as `\#`.

### 1.3 — unstated pronouns fail the build (recommended)

1.3 makes the builder fail a line written since the last commit that gives a
gendered pronoun to someone whose pronouns you never stated (D97). Until now
only `/vault-audit` flagged such a line, as a watch item, so a guess could sit
in the vault until the next audit. A vault set up from an earlier 1.x keeps
working as it is; nothing in it has to change. To take the guard, ask your
agent to do these steps, or do them yourself:

1. Commit your vault first. The guard checks only lines changed since the
   last commit, so everything already committed is left alone.
2. Save a copy of your `tools/`, take the new one, then carry your own
   settings across as in 1.1 step 1: `OWNER` and the tag facets in
   `tools/lib/rules.js`, the topics in `tools/build-index.js`, your
   `tools/probes.json`, and your own rows at the end of `tools/DEFECTS.md`.
   The new `tools/people-without-nodes.json` starts empty.
3. Add this bullet to the end of § People in `.claude/rules/wiki-writing.md`:

   ```markdown
   - The build fails a line written since the last commit that gives a gendered
     pronoun to someone whose pronouns I never stated (D97). Someone I keep
     without a node has my stated pronouns in `tools/people-without-nodes.json`.
   ```

4. If you keep anyone without a person node, list them in
   `tools/people-without-nodes.json` with the pronouns you stated, for example
   `{ "slug": "sam-lee", "names": ["Sam Lee", "Sam"], "pronouns": "he/him", "stated": "2026-12-11" }`.
5. `node tools/selftest.js` and `node tools/build-index.js`, both clean.

### 1.2.1 — contact details may be stored (optional)

`/vault-compile` no longer forbids transcribing third parties' contact
details, so a verbatim copy keeps emails and phone numbers as printed. A vault
set up from an earlier 1.x keeps working as it is. To take the change, ask your
agent to:

1. Delete the sentence "Do not transcribe third parties' contact details
   (emails, phone numbers)." from `.claude/skills/vault-compile/SKILL.md`.
2. Run `node tools/agents-sync.js`, which rewrites the copy in
   `.agents/skills/` for other coding agents.
