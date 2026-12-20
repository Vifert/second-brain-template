'use strict';
// D111: PreToolUse hook. A change to the global memory folder is refused unless
// the owner's latest chat message answers the numbered memory list that
// /vault-handoff shows. No pop-up: he replies in chat. Reading memory is fine.
const fs = require('fs');
const path = require('path');
const H = require('../lib/hooks');
const Mem = require('../lib/memory');

const VAULT = path.resolve(__dirname, '..', '..');
let raw = '';
process.stdin.on('data', d => { raw += d; }).on('end', () => {
  try {
    const input = JSON.parse(raw || '{}');
    if (!H.memoryWrite(input.tool_name, input.tool_input || {}, Mem.memoryDir(VAULT))) return process.exit(0);
    let transcript = '';
    try { transcript = fs.readFileSync(input.transcript_path, 'utf8'); } catch { /* no transcript: not approved */ }
    if (H.memoryApproved(transcript)) return process.exit(0);
    process.stdout.write(JSON.stringify({ hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: 'Global memory changes only after the owner picks them in chat (D111). Run node tools/memory-review.js, list the changes as numbered points ending with "❓ **' + H.MEMORY_QUESTION + '**", and wait for his reply. Reading memory is never refused.',
    } }));
  } catch { /* never block on the guard's own error */ }
  process.exit(0);
});
