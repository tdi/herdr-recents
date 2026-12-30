import { runCmd } from './exec.js';

export function parseWorkspaceList(stdout) {
  try {
    const d = JSON.parse(stdout);
    const list = d?.result?.workspaces;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// Agents currently detected in herdr panes, or [] when unavailable.
export function listAgents(exec = runCmd, herdrBin = 'herdr') {
  const res = exec(herdrBin, ['agent', 'list']);
  if (res.status !== 0) return [];
  try {
    const list = JSON.parse(res.stdout)?.result?.agents;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// What a workspace's agent says it is doing, without leading spinners/icons or
// omp's "π <state mark>" prefix (">" idle, "!" attention, ":" or a spinner).
// With several agents, use the most recently changed one whose status is the
// workspace's own, so the title describes the same agent as the dot.
export function agentTitle(ws, agents) {
  const rank = (a) => (a.agent_status === ws.agent_status ? 1 : 0);
  const [agent] = agents
    .filter((a) => a.workspace_id === ws.workspace_id)
    .sort((a, b) => rank(b) - rank(a) || (b.state_change_seq ?? 0) - (a.state_change_seq ?? 0));
  const title = agent?.terminal_title_stripped || '';
  return title.replace(/^(?:π\s*(?:[>!:|/\\-](?:\s|$))?)?[\s\p{So}\p{Cf}\uFE0F]*/u, '');
}

export function listWorkspaces(exec = runCmd, herdrBin = 'herdr') {
  const res = exec(herdrBin, ['workspace', 'list']);
  if (res.status !== 0) return [];
  return parseWorkspaceList(res.stdout);
}
