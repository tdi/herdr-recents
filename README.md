# Recents — herdr plugin

Keeps a durable, newest-first history of the workspaces and worktrees you open,
so you can jump back to something you were working on days or weeks ago — even
after it has been closed. Keybind, pick from the list, and herdr focuses it if
it is still open or recreates it if it is not.

## Install

```bash
herdr plugin install <owner>/herdr-recents
```

Local development checkout:

```bash
herdr plugin link /path/to/herdr-recents
```

### Prerequisites

- **`fzf`** — the fuzzy picker (`brew install fzf`). Without it the plugin falls
  back to a plain numbered prompt.
- **`git`** and **Node.js** (herdr invokes `node`).

## Use

Bind the `Recent workspaces & worktrees` action to a key (herdr config), or run
it from the plugin action menu. A picker lists everything you have touched,
newest first: `[●] branch  title  repo  workspace  when  [~wt] [(open)] [(gone)]`.
Type to filter (e.g. a repo name narrows to just its worktrees). Select to reopen.

`branch` is the one checked out when the workspace was last recorded. `title` is
the terminal title of the workspace's agent, blank when it has none.

Open workspaces show herdr's agent status dot at the start of the row: red blocked,
yellow working, teal done, hollow green idle, and a small grey dot when the status
is unknown. Closed workspaces have no dot. Dots are a snapshot from when the picker
opened, in herdr's default theme colours. Rows whose folder is gone are greyed out.

History is captured automatically in the background whenever you create or focus
a workspace or open a worktree; nothing to run.

## Configure (optional)

`config.json` in the plugin config dir (`herdr plugin config-dir tdi.recents`):

```json
{
  "placement": "overlay",
  "fzfLayout": "down",
  "maxEntries": 0,
  "popupWidth": "80%",
  "popupHeight": "70%"
}
```

- `placement` — `overlay` (default), `popup`, `right`, `left`, `top`, or `down`.
- `fzfLayout` — `down` (default) or `top`.
- `maxEntries` — cap the number of entries shown; `0` means unlimited.
- `popupWidth` / `popupHeight` — size of the `popup` placement, as a percentage
  (`"80%"`) or a terminal-cell count (`120`). Only used when `placement` is
  `popup`. Defaults `80%` × `70%`.

`popup` opens the picker as a centered floating window that doesn't disturb your
pane layout — it requires **herdr ≥ 0.7.4** (older servers reject it; the plugin
still works with the other placements).

## Develop

```bash
npm test
```
