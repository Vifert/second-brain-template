'use strict';
// D110: pull once when a session starts, if the vault has a remote on any host. It only
// fast-forwards; anything else is reported as one "Vault sync" line, nothing is pushed,
// and it always exits 0 so a network problem never blocks a session.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const H = require('../lib/hooks');

const vault = process.argv[2] || process.env.CLAUDE_PROJECT_DIR || path.resolve(__dirname, '..', '..');
const FETCH_MS = 20000;
const GIT_MS = 10000;
const BUILD_MS = 60000;
// GIT_SSH_COMMAND outranks core.sshCommand, so an owner's own core.sshCommand
// (a key, an agent, a Windows OpenSSH path) is carried into it, with BatchMode.
const coreSsh = spawnSync('git', ['config', '--get', 'core.sshCommand'], { cwd: vault, encoding: 'utf8', windowsHide: true }).stdout;
const sshCommand = (process.env.GIT_SSH_COMMAND || (coreSsh || '').trim() || 'ssh') + ' -o BatchMode=yes';
const env = {
  ...process.env,
  GIT_TERMINAL_PROMPT: '0',
  GCM_INTERACTIVE: 'never',
  ...(process.env.GIT_SSH ? {} : { GIT_SSH_COMMAND: sshCommand }),
};
const run = (cmd, args, timeout = GIT_MS) => {
  const r = spawnSync(cmd, args, { cwd: vault, env, encoding: 'utf8', timeout, windowsHide: true });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
};
const git = (args, timeout) => run('git', ['-c', 'credential.interactive=never', ...args], timeout);

function hookSource() {
  if (process.stdin.isTTY) return undefined;
  try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}').source; } catch { return undefined; }
}

function sync() {
  if (!H.pullOnSource(hookSource())) return '';
  if (!git(['rev-parse', '--is-inside-work-tree']).ok) return '';
  const remotes = git(['remote']).out.split(/\r?\n/).filter(Boolean);
  if (!remotes.length) return '';
  const branch = git(['symbolic-ref', '--quiet', '--short', 'HEAD']).out;
  if (!branch) return H.pullMessage({ action: 'detached' });
  const picked = H.pickRemote({
    branch, remotes,
    branchRemote: git(['config', '--get', `branch.${branch}.remote`]).out,
    branchMerge: git(['config', '--get', `branch.${branch}.merge`]).out,
  });
  if (!picked.remote) return H.pullMessage({ action: picked.reason === 'ambiguous' ? 'ambiguous' : 'silent' });
  const { remote, ref } = picked;
  const ctx = { remote, ref };
  const url = git(['config', '--get', `remote.${remote}.url`]).out;
  const fetched = git(['fetch', '--quiet', remote], FETCH_MS).ok;
  const refExists = fetched ? git(['rev-parse', '--verify', '--quiet', ref]).ok : undefined;
  let compared, ahead = 0, behind = 0;
  if (fetched && refExists) {
    const counts = git(['rev-list', '--left-right', '--count', `HEAD...${ref}`]);
    compared = counts.ok;
    if (compared) [ahead, behind] = counts.out.split(/\s+/).map(Number);
  }
  Object.assign(ctx, { ahead, behind });
  const plan = H.pullPlan({ url, fetched, refExists, compared, ahead, behind });
  const outcome = {};
  if (plan.action === 'pull') {
    const merge = git(['merge', '--ff-only', '--quiet', ref]);
    outcome.merged = merge.ok;
    outcome.why = merge.err.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^(Please|Aborting)/.test(l)).join(' ').slice(0, 200);
    if (merge.ok && fs.existsSync(path.join(vault, 'tools', 'build-index.js'))) {
      outcome.rebuilt = run(process.execPath, [path.join(vault, 'tools', 'build-index.js')], BUILD_MS).ok;
    }
  }
  return H.pullMessage(plan, ctx, outcome);
}

let line;
try { line = sync(); } catch (e) { line = `Vault sync (D110): the hook failed (${e.message}); nothing was pulled.`; }
if (line) process.stdout.write(line + '\n');
process.exit(0);
