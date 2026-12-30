import { createInterface } from 'node:readline';
import { runCmd } from './exec.js';

function hasFzf(exec) {
  return exec('sh', ['-c', 'command -v fzf']).status === 0;
}

// "top" puts the search bar at the top; "down" (default) uses fzf's bottom
// layout. The hidden index column (field 1) is excluded from display + search.
// --ansi renders the status dots; fzf strips the codes from its output.
export function fzfArgs(layout) {
  const args = ['--ansi', '--delimiter', '\t', '--with-nth', '2..'];
  if (layout === 'top') args.push('--layout=reverse');
  args.push('--height=100%', '--prompt', 'recents> ');
  return args;
}

function display(line) {
  const i = line.indexOf('\t');
  return i >= 0 ? line.slice(i + 1) : line;
}

function nodeSelect(lines) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    lines.forEach((l, i) => process.stdout.write(`  ${i + 1}) ${display(l)}\n`));
    rl.question('Select a number (or blank to cancel): ', (answer) => {
      rl.close();
      const idx = Number(answer.trim()) - 1;
      resolve(Number.isInteger(idx) && idx >= 0 && idx < lines.length ? lines[idx] : null);
    });
  });
}

// Resolves to the chosen raw line (index prefix intact), or null.
export function select(lines, { exec = runCmd, layout = 'down' } = {}) {
  if (!lines.length) return Promise.resolve(null);
  if (hasFzf(exec)) {
    const res = exec('fzf', fzfArgs(layout), { input: lines.join('\n') });
    if (res.status !== 0) return Promise.resolve(null);
    return Promise.resolve(res.stdout.trim());
  }
  return nodeSelect(lines);
}
