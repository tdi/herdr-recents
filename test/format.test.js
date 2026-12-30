import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relativeTime, formatLine, formatList, lineToEntry } from '../lib/format.js';

const NOW = 1_000_000_000_000;
const ago = (ms) => NOW - ms;

test('relativeTime buckets seconds/minutes/hours/days/weeks', () => {
  assert.equal(relativeTime(ago(10 * 1000), NOW), 'just now');
  assert.equal(relativeTime(ago(5 * 60 * 1000), NOW), '5m');
  assert.equal(relativeTime(ago(3 * 3600 * 1000), NOW), '3h');
  assert.equal(relativeTime(ago(2 * 86400 * 1000), NOW), '2d');
  assert.equal(relativeTime(ago(3 * 7 * 86400 * 1000), NOW), '3w');
});

test('relativeTime bucket boundaries', () => {
  // the whole sub-minute window reads as "just now" (no "0m")
  assert.equal(relativeTime(ago(59 * 1000), NOW), 'just now');
  assert.equal(relativeTime(ago(60 * 1000), NOW), '1m');
  assert.equal(relativeTime(ago(59 * 60 * 1000), NOW), '59m');
  assert.equal(relativeTime(ago(60 * 60 * 1000), NOW), '1h');
  assert.equal(relativeTime(ago(23 * 3600 * 1000), NOW), '23h');
  assert.equal(relativeTime(ago(24 * 3600 * 1000), NOW), '1d');
  assert.equal(relativeTime(ago(6 * 86400 * 1000), NOW), '6d');
  assert.equal(relativeTime(ago(7 * 86400 * 1000), NOW), '1w');
});

test('formatLine shows repo, branch, time and markers', () => {
  const e = { repo_name: 'backend', branch: 'feature-x', ts: ago(120000), is_linked_worktree: true, checkout_path: '/wt' };
  const line = formatLine(e, { open: true, gone: false, now: NOW });
  assert.match(line, /backend/);
  assert.match(line, /feature-x/);
  assert.match(line, /2m/);
  assert.match(line, /~wt/);
  assert.match(line, /\(open\)/);
  assert.doesNotMatch(line, /\(gone\)/);
});

test('formatLine pads and cuts by terminal cells, not string length', () => {
  const head = (title) => formatLine({ repo_name: 'REPO', branch: 'b', ts: NOW }, { title, now: NOW }).split('REPO')[0];
  const plain = head('').length;
  // each wide glyph is two cells; compare after swapping it for two ASCII ones
  const cells = (title, glyph) => head(title).replaceAll(glyph, 'xx').length;
  assert.equal(cells('fix 🗂️ it', '🗂️'), plain);
  assert.equal(cells('fix 🚀 it', '🚀'), plain);
  assert.equal(cells('日'.repeat(40), '日'), plain);
  assert.equal(cells(`x${'🗂️'.repeat(40)}`, '🗂️'), plain);
});

test('formatLine orders branch, title, repo, workspace', () => {
  const e = { repo_name: 'r', label: 'lbl', branch: 'br', ts: NOW };
  assert.match(formatLine(e, { title: 'fix it', now: NOW }), /^ +br +fix it +r +lbl +just now$/);
});

test('formatLine names the workspace, falling back to branch then ?', () => {
  assert.match(formatLine({ repo_name: 'r', branch: 'br', ts: NOW }, { now: NOW }), /br +r +br +just now$/);
  assert.match(formatLine({ ts: NOW }, { now: NOW }), /\?/);
});

test('formatList prefixes a hidden index and lineToEntry maps it back', () => {
  const entries = [
    { repo_name: 'a', branch: 'm', ts: NOW, checkout_path: '/a' },
    { repo_name: 'b', branch: 'm', ts: NOW, checkout_path: '/b' },
  ];
  const lines = formatList(entries, { workspaceByPath: new Map([['/a', {}]]), pathExists: () => true, now: NOW });
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^0\t/);
  assert.match(lines[1], /^1\t/);
  assert.equal(lineToEntry(lines[1], entries).checkout_path, '/b');
});

test('formatList marks gone paths and lineToEntry rejects junk', () => {
  const entries = [{ repo_name: 'a', branch: 'm', ts: NOW, checkout_path: '/gone' }];
  const lines = formatList(entries, { pathExists: () => false, now: NOW });
  assert.match(lines[0], /\(gone\)/);
  assert.equal(lineToEntry('no-tab-here', entries), null);
  assert.equal(lineToEntry('9\tx', entries), null);
});

test('formatList shows each status in its herdr colour, blank otherwise, columns aligned', () => {
  const dots = {
    blocked: ['243;139;168', '●'],
    working: ['249;226;175', '●'],
    done: ['148;226;213', '●'],
    idle: ['166;227;161', '○'],
    unknown: ['108;112;134', '·'],
  };
  const statuses = [...Object.keys(dots), undefined];
  const entries = statuses.map((_, i) => ({ repo_name: 'r', branch: 'a', ts: NOW, checkout_path: `/${i}` }));
  const workspaceByPath = new Map(statuses.flatMap((s, i) => (s ? [[`/${i}`, { agent_status: s }]] : [])));
  const lines = formatList(entries, { workspaceByPath, now: NOW });
  statuses.forEach((s, i) => {
    const text = lines[i].slice(lines[i].indexOf('\t') + 1);
    if (dots[s]) assert.ok(text.startsWith(`\x1b[38;2;${dots[s][0]}m${dots[s][1]}\x1b[0m a`), s);
    else assert.ok(text.startsWith('  a'), String(s));
    assert.equal(text.replace(/\x1b\[[\d;]*m/g, '').indexOf('a'), 2);
  });
});

test('formatList prefers the live workspace name over the recorded one', () => {
  const entries = [{ repo_name: 'r', label: 'old', branch: 'br', ts: NOW, checkout_path: '/a' }];
  const [line] = formatList(entries, { workspaceByPath: new Map([['/a', { label: 'renamed' }]]), now: NOW });
  assert.match(line, /renamed/);
  assert.doesNotMatch(line, /old/);
  assert.match(formatList(entries, { now: NOW })[0], /old/);
});

test('formatLine greys out the whole text of gone rows only, keeping the dot colour', () => {
  const e = { repo_name: 'r', branch: 'br', ts: NOW };
  const grey = '\x1b[38;2;108;112;134m';
  assert.match(formatLine(e, { gone: true, now: NOW }), /^  \x1b\[38;2;108;112;134mbr [^\x1b]*\(gone\)\x1b\[0m$/);
  const both = formatLine(e, { open: true, gone: true, status: 'blocked', now: NOW });
  assert.ok(both.startsWith(`\x1b[38;2;243;139;168m●\x1b[0m ${grey}br`));
  assert.ok(!formatLine(e, { open: true, now: NOW }).includes(grey));
});

test('formatLine keeps (open) and (gone) aligned with or without ~wt', () => {
  const at = (is_linked_worktree, state, mark) =>
    formatLine({ repo_name: 'a', branch: 'm', ts: NOW, is_linked_worktree }, { ...state, now: NOW }).indexOf(mark);
  assert.ok(at(true, { open: true }, '(open)') > 0);
  assert.equal(at(false, { open: true }, '(open)'), at(true, { open: true }, '(open)'));
  assert.equal(at(false, { gone: true }, '(gone)'), at(true, { gone: true }, '(gone)'));
});
