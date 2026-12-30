import { existsSync } from 'node:fs';
import { runCmd } from './exec.js';
import { loadConfig } from './config.js';
import { readLines, compact } from './history.js';
import { agentTitle, listAgents, listWorkspaces } from './herdr.js';
import { formatList, lineToEntry } from './format.js';
import { select as defaultSelect } from './picker.js';
import { buildReopenArgs } from './reopen.js';

export async function run({
  env = process.env,
  exec = runCmd,
  select = defaultSelect,
  pathExists = existsSync,
  now = () => Date.now(),
  log = (m) => process.stdout.write(`${m}\n`),
} = {}) {
  const configDir = env.HERDR_PLUGIN_CONFIG_DIR;
  const herdrBin = env.HERDR_BIN_PATH || 'herdr';
  const config = loadConfig(configDir);
  const entries = compact(readLines(configDir), { maxEntries: config.maxEntries });
  if (entries.length === 0) {
    log('recents: no history yet');
    return 0;
  }
  const openByPath = new Map();
  const workspaceByPath = new Map();
  const agents = listAgents(exec, herdrBin);
  for (const w of listWorkspaces(exec, herdrBin)) {
    if (w.worktree && w.worktree.checkout_path) {
      openByPath.set(w.worktree.checkout_path, w.workspace_id);
      workspaceByPath.set(w.worktree.checkout_path, { ...w, title: agentTitle(w, agents) });
    }
  }
  const lines = formatList(entries, { workspaceByPath, pathExists, now: now() });
  const entry = lineToEntry(await select(lines, { exec, layout: config.fzfLayout }), entries);
  if (!entry) {
    log('recents: cancelled');
    return 0;
  }
  const action = buildReopenArgs(entry, { openByPath, pathExists });
  if (action.kind === 'gone') {
    log(`recents: ${entry.checkout_path} no longer exists on disk`);
    return 0;
  }
  const res = exec(herdrBin, action.argv);
  if (res.status !== 0) {
    log(`recents: reopen failed: ${res.stderr.trim() || 'unknown error'}`);
    return 1;
  }
  return 0;
}
