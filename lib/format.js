// Relative time like "just now", "5m", "3h", "2d", "3w".
export function relativeTime(ts, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - ts) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return `${Math.floor(d / 7)}w`;
}

const graphemes = new Intl.Segmenter();
// Emoji and East Asian wide characters take two terminal cells.
const WIDE = /\p{Emoji_Presentation}|\uFE0F|[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/u;

// Cut or space-fill to exactly n terminal cells.
function pad(s, n) {
  let out = '';
  let cells = 0;
  for (const { segment } of graphemes.segment(s || '')) {
    const width = WIDE.test(segment) ? 2 : 1;
    if (cells + width > n) break;
    out += segment;
    cells += width;
  }
  return out + ' '.repeat(n - cells);
}

const GREY = '108;112;134';
const colour = (rgb, text) => `\x1b[38;2;${rgb}m${text}\x1b[0m`;

// herdr's own agent-status dots, in its default (catppuccin) theme colours.
const STATUS_DOTS = {
  blocked: ['243;139;168', '●'], // red
  working: ['249;226;175', '●'], // yellow
  done: ['148;226;213', '●'], // teal
  idle: ['166;227;161', '○'], // green
  unknown: [GREY, '·'],
};

// herdr's dot for an open workspace's agent status; blank (same width) when the
// workspace is closed and so has no status.
export function statusDot(status) {
  const dot = STATUS_DOTS[status];
  return dot ? colour(...dot) : ' ';
}

const REPO_WIDTH = 20;

// One display line for an entry: status dot, columns, trailing markers. Gone
// entries cannot be reopened, so their text is greyed out.
export function formatLine(entry, { open = false, gone = false, status = null, label = entry.label, title = '', repoWidth = REPO_WIDTH, now = Date.now() } = {}) {
  const branch = pad(entry.branch, 28);
  const task = pad(title, 32);
  const repo = pad(entry.repo_name || '?', repoWidth);
  const name = pad(label || entry.branch || '?', 28);
  const when = pad(relativeTime(entry.ts, now), 8);
  const wt = pad(entry.is_linked_worktree ? '~wt' : '', 3);
  const marks = [];
  if (open) marks.push('(open)');
  if (gone) marks.push('(gone)');
  const text = `${branch}  ${task}  ${repo}  ${name}  ${when}  ${wt} ${marks.join(' ')}`.trimEnd();
  return `${statusDot(status)} ${gone ? colour(GREY, text) : text}`;
}

// Display lines carrying a hidden leading "<index>\t" so the selection can be
// mapped back to an exact entry regardless of duplicate-looking text. Open
// entries take their status, name and title from the live workspace. The repo
// column shrinks to its longest name to leave room for the others.
export function formatList(entries, { workspaceByPath = new Map(), pathExists = () => true, now = Date.now() } = {}) {
  const repoWidth = Math.min(REPO_WIDTH, Math.max(1, ...entries.map((e) => (e.repo_name || '?').length)));
  return entries.map((e, i) => {
    const ws = workspaceByPath.get(e.checkout_path);
    const gone = !pathExists(e.checkout_path);
    return `${i}\t${formatLine(e, { open: Boolean(ws), gone, status: ws?.agent_status, label: ws?.label || e.label, title: ws?.title, repoWidth, now })}`;
  });
}

export function lineToEntry(line, entries) {
  const m = /^(\d+)\t/.exec(line || '');
  if (!m) return null;
  const i = Number(m[1]);
  return Number.isInteger(i) && i >= 0 && i < entries.length ? entries[i] : null;
}
