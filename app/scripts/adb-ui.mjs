// Minimal adb UI helper for emulator walkthroughs (Windows Git Bash friendly).
// Usage:
//   node scripts/adb-ui.mjs texts                # list visible text nodes with bounds
//   node scripts/adb-ui.mjs tap "文本"           # tap first node whose text contains the string
//   node scripts/adb-ui.mjs tap-desc "描述"      # tap by content-desc
//   node scripts/adb-ui.mjs tap-xy 120 300       # tap raw coordinates
//   node scripts/adb-ui.mjs type "ascii text"    # adb input text (ASCII only)
//   node scripts/adb-ui.mjs key BACK|ENTER|DEL   # send keyevent
//   node scripts/adb-ui.mjs shot out.png         # save screenshot to workspace
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const cmd = args[0];

function adb(...params) {
  return execFileSync('adb', params, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function dumpUi() {
  adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
  const xml = adb('exec-out', 'cat', '/sdcard/ui.xml');
  const nodes = [];
  const re = /<node\b([^>]*)\/?>/g;
  let m;
  while ((m = re.exec(xml))) {
    const attrs = m[1];
    const get = (name) => {
      const mm = attrs.match(new RegExp(`${name}="([^"]*)"`));
      return mm ? mm[1] : '';
    };
    const bounds = get('bounds').match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!bounds) continue;
    const [x1, y1, x2, y2] = bounds.slice(1).map(Number);
    nodes.push({
      text: get('text'),
      desc: get('content-desc'),
      cls: get('class'),
      clickable: get('clickable') === 'true',
      x: Math.round((x1 + x2) / 2),
      y: Math.round((y1 + y2) / 2),
      bounds: [x1, y1, x2, y2],
    });
  }
  return nodes;
}

function tapNode(node) {
  adb('shell', 'input', 'tap', String(node.x), String(node.y));
  console.log(`tapped (${node.x},${node.y}) text="${node.text}" desc="${node.desc}"`);
}

if (!cmd) {
  console.error('usage: texts|tap|tap-desc|tap-xy|type|key|shot');
  process.exit(1);
}

if (cmd === 'texts') {
  const nodes = dumpUi();
  for (const n of nodes) {
    if (n.text || n.desc || n.cls.includes('EditText')) {
      console.log(`${n.text ? `text=${JSON.stringify(n.text)}` : ''}${n.desc ? ` desc=${JSON.stringify(n.desc)}` : ''}${n.cls.includes('EditText') ? ' [EditText]' : ''} @(${n.x},${n.y}) ${n.clickable ? 'clickable' : ''}`);
    }
  }
} else if (cmd === 'tap' || cmd === 'tap-desc') {
  const needle = args[1] ?? '';
  const nodes = dumpUi();
  const pool = cmd === 'tap' ? nodes.filter((n) => n.text.includes(needle)) : nodes.filter((n) => n.desc.includes(needle));
  if (pool.length === 0) {
    console.error(`NOT FOUND: ${needle}`);
    process.exit(2);
  }
  // prefer clickable / smallest area
  pool.sort((a, b) => {
    if (a.clickable !== b.clickable) return a.clickable ? -1 : 1;
    const area = (n) => (n.bounds[2] - n.bounds[0]) * (n.bounds[3] - n.bounds[1]);
    return area(a) - area(b);
  });
  tapNode(pool[0]);
} else if (cmd === 'tap-xy') {
  adb('shell', 'input', 'tap', args[1], args[2]);
  console.log(`tapped (${args[1]},${args[2]})`);
} else if (cmd === 'type') {
  const text = (args[1] ?? '').replace(/ /g, '%s');
  adb('shell', 'input', 'text', text);
  console.log('typed', args[1]);
} else if (cmd === 'key') {
  adb('shell', 'input', 'keyevent', args[1]);
  console.log('key', args[1]);
} else if (cmd === 'shot') {
  const out = path.resolve(args[1] ?? path.join(os.tmpdir(), 'shot.png'));
  const buf = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 });
  fs.writeFileSync(out, buf);
  console.log('saved', out, buf.length);
} else {
  console.error('unknown command', cmd);
  process.exit(1);
}
