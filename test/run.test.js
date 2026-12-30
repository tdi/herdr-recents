import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agentTitle } from '../lib/herdr.js';
import { run } from '../lib/run.js';

function seed(entries) {
  const dir = mkdtempSync(join(tmpdir(), 'recents-run-'));
  writeFileSync(join(dir, 'history.jsonl'), entries.map((e) => JSON.stringify(e)).join('\n') + '\n');
  return dir;
}
const OPEN_LIST = (path, id) => JSON.stringify({ result: { workspaces: [{ workspace_id: id, worktree: { checkout_path: path } }] } });

test('run reports empty history and never calls select', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'recents-run-'));
  const logs = [];
  let selected = false;
  const rc = await run({
    env: { HERDR_PLUGIN_CONFIG_DIR: dir },
    exec: () => ({ status: 0, stdout: '{"result":{"workspaces":[]}}', stderr: '' }),
    select: () => { selected = true; return Promise.resolve(null); },
    log: (m) => logs.push(m),
  });
  assert.equal(rc, 0);
  assert.equal(selected, false);
  assert.match(logs.join('\n'), /no history yet/);
  rmSync(dir, { recursive: true, force: true });
});

test('run focuses an entry that is currently open', async () => {
  const dir = seed([{ ts: 5, checkout_path: '/b', repo_name: 'b', branch: 'main', is_linked_worktree: false }]);
  const calls = [];
  const exec = (cmd, args) => {
    calls.push(args);
    if (args[0] === 'workspace' && args[1] === 'list') return { status: 0, stdout: OPEN_LIST('/b', 'w9'), stderr: '' };
    return { status: 0, stdout: '', stderr: '' };
  };
  const rc = await run({
    env: { HERDR_PLUGIN_CONFIG_DIR: dir },
    exec,
    select: (lines) => Promise.resolve(lines[0]),
    pathExists: () => true,
    now: () => 10,
  });
  assert.equal(rc, 0);
  assert.ok(calls.some((a) => a[0] === 'workspace' && a[1] === 'focus' && a[2] === 'w9'));
  rmSync(dir, { recursive: true, force: true });
});

test('run reopens a closed linked worktree', async () => {
  const dir = seed([{ ts: 5, checkout_path: '/wt/x', repo_root: '/repo', repo_name: 'r', branch: 'x', is_linked_worktree: true }]);
  const calls = [];
  const exec = (cmd, args) => {
    calls.push(args);
    if (args[0] === 'workspace' && args[1] === 'list') return { status: 0, stdout: '{"result":{"workspaces":[]}}', stderr: '' };
    return { status: 0, stdout: '', stderr: '' };
  };
  const rc = await run({ env: { HERDR_PLUGIN_CONFIG_DIR: dir }, exec, select: (l) => Promise.resolve(l[0]), pathExists: () => true, now: () => 10 });
  assert.equal(rc, 0);
  assert.ok(calls.some((a) => a[0] === 'worktree' && a[1] === 'open' && a.includes('/wt/x')));
  rmSync(dir, { recursive: true, force: true });
});

test('run returns 1 and logs when the reopen command fails', async () => {
  const dir = seed([{ ts: 5, checkout_path: '/wt/x', repo_root: '/repo', repo_name: 'r', branch: 'x', is_linked_worktree: true }]);
  const logs = [];
  const exec = (cmd, args) => {
    if (args[0] === 'workspace' && args[1] === 'list') return { status: 0, stdout: '{"result":{"workspaces":[]}}', stderr: '' };
    return { status: 1, stdout: '', stderr: 'boom' }; // the reopen call itself fails
  };
  const rc = await run({
    env: { HERDR_PLUGIN_CONFIG_DIR: dir },
    exec,
    select: (l) => Promise.resolve(l[0]),
    pathExists: () => true,
    now: () => 10,
    log: (m) => logs.push(m),
  });
  assert.equal(rc, 1);
  assert.match(logs.join('\n'), /reopen failed: boom/);
  rmSync(dir, { recursive: true, force: true });
});

test('run reports a gone path and does not reopen', async () => {
  const dir = seed([{ ts: 5, checkout_path: '/wt/gone', repo_name: 'r', branch: 'x', is_linked_worktree: true }]);
  const logs = [];
  const calls = [];
  const exec = (cmd, args) => {
    calls.push(args);
    return { status: 0, stdout: '{"result":{"workspaces":[]}}', stderr: '' };
  };
  const rc = await run({
    env: { HERDR_PLUGIN_CONFIG_DIR: dir },
    exec,
    select: (l) => Promise.resolve(l[0]),
    pathExists: () => false,
    now: () => 10,
    log: (m) => logs.push(m),
  });
  assert.equal(rc, 0);
  assert.match(logs.join('\n'), /no longer exists/);
  assert.equal(calls.some((a) => a[0] === 'worktree' || a[1] === 'focus' || a[1] === 'create'), false);
  rmSync(dir, { recursive: true, force: true });
});

test('run reports cancellation when nothing is selected', async () => {
  const dir = seed([{ ts: 5, checkout_path: '/b', repo_name: 'b', branch: 'm', is_linked_worktree: false }]);
  const logs = [];
  const rc = await run({
    env: { HERDR_PLUGIN_CONFIG_DIR: dir },
    exec: () => ({ status: 0, stdout: '{"result":{"workspaces":[]}}', stderr: '' }),
    select: () => Promise.resolve(null),
    pathExists: () => true,
    log: (m) => logs.push(m),
  });
  assert.equal(rc, 0);
  assert.match(logs.join('\n'), /cancelled/);
  rmSync(dir, { recursive: true, force: true });
});

test('agentTitle drops omp state marks and icons but keeps the text', () => {
  const title = (t) => agentTitle({ workspace_id: 'w' }, [{ workspace_id: 'w', terminal_title_stripped: t }]);
  for (const mark of [' >', ' !', ' :', ':', ' ⣄', ' |', ' -', ' /', ' \\']) {
    assert.equal(title(`π${mark} 🗂️ CONFIG: find it`), 'CONFIG: find it', mark);
  }
  assert.equal(title('#12 - fix > it'), '#12 - fix > it');
  assert.equal(title('π >'), '');
});

test('run shows the title of the agent behind the workspace status', async () => {
  const dir = seed([{ ts: 6, checkout_path: '/a', repo_name: 'a', branch: 'm' }]);
  const workspaces = [{ workspace_id: 'w1', agent_status: 'blocked', worktree: { checkout_path: '/a' } }];
  const agents = [
    { workspace_id: 'w1', agent_status: 'idle', state_change_seq: 9, terminal_title_stripped: 'idle one' },
    { workspace_id: 'w1', agent_status: 'blocked', state_change_seq: 2, terminal_title_stripped: 'older' },
    { workspace_id: 'w1', agent_status: 'blocked', state_change_seq: 3, terminal_title_stripped: 'π ⣠ 🗂️ #12 fix it' },
    { workspace_id: 'w2', agent_status: 'blocked', state_change_seq: 10, terminal_title_stripped: 'elsewhere' },
  ];
  let shown;
  await run({
    env: { HERDR_PLUGIN_CONFIG_DIR: dir },
    exec: (cmd, args) => ({ status: 0, stdout: JSON.stringify({ result: args[0] === 'agent' ? { agents } : { workspaces } }), stderr: '' }),
    select: (lines) => { shown = lines; return Promise.resolve(null); },
    pathExists: () => true,
    now: () => 10,
    log: () => {},
  });
  assert.match(shown[0], / m +#12 fix it +a /);
  assert.doesNotMatch(shown[0], /older|idle one|elsewhere|π/);
  rmSync(dir, { recursive: true, force: true });
});

test('run passes the live agent status of an open workspace to the picker', async () => {
  const dir = seed([
    { ts: 6, checkout_path: '/a', repo_name: 'a', branch: 'm' },
    { ts: 5, checkout_path: '/closed', repo_name: 'c', branch: 'm' },
  ]);
  const stdout = JSON.stringify({ result: { workspaces: [{ workspace_id: 'w1', agent_status: 'blocked', worktree: { checkout_path: '/a' } }] } });
  let shown;
  await run({
    env: { HERDR_PLUGIN_CONFIG_DIR: dir },
    exec: () => ({ status: 0, stdout, stderr: '' }),
    select: (lines) => { shown = lines; return Promise.resolve(null); },
    pathExists: () => true,
    now: () => 10,
    log: () => {},
  });
  assert.match(shown[0], /●/);
  assert.doesNotMatch(shown[1], /●/);
  rmSync(dir, { recursive: true, force: true });
});
