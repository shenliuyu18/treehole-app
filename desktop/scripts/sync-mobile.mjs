#!/usr/bin/env node
/**
 * Sync the mobile app code into the desktop frontend copy and align the
 * desktop version with the mobile version.
 *
 * The desktop UI reuses the mobile screens/components verbatim:
 *   app/app    -> desktop/web/src/m/app
 *   app/src    -> desktop/web/src/m/src
 *   app/assets/icon.png -> desktop/web/src/m/assets/icon.png
 * Platform differences live in desktop/web/src/shims (vite aliases), except
 * the forked files below, which carry small desktop-only edits and are
 * preserved across syncs. When a forked file changes on mobile, port the
 * change by hand: `diff app/<file> desktop/web/src/m/<file>`.
 *
 * Version source of truth is app/app.json (`expo.version`). The script
 * writes it to desktop/package.json, desktop/web/package.json,
 * desktop/src-tauri/tauri.conf.json, desktop/src-tauri/Cargo.toml and the
 * generated desktop/web/src/shims/version.ts (read by the expo-application
 * / expo-constants shims, so update checking reports the real version).
 *
 * Usage:
 *   node desktop/scripts/sync-mobile.mjs           sync + verify (tsc/lint if deps installed)
 *   node desktop/scripts/sync-mobile.mjs --check   report drift only, exit 1 if any
 *   node desktop/scripts/sync-mobile.mjs --no-verify
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const checkOnly = process.argv.includes('--check');
const verify = !checkOnly && !process.argv.includes('--no-verify');

// Desktop-only edits that must survive a sync (paths relative to app/).
const FORKS = new Set([
  'app/login.tsx', // icon via ESM import instead of require()
  'app/rsa.tsx', // Segmented onChange wrapped with Number()
  'src/api/client.ts', // desktopHttpFetch (Tauri HTTP, bypasses CORS)
  'src/grpc/transport.ts', // desktopHttpFetch as default transport fetch
  'src/polyfills.ts', // web has native crypto; no expo-crypto polyfill
]);

const TREES = [
  { from: join(root, 'app', 'app'), to: join(root, 'desktop', 'web', 'src', 'm', 'app'), prefix: 'app' },
  { from: join(root, 'app', 'src'), to: join(root, 'desktop', 'web', 'src', 'm', 'src'), prefix: 'src' },
];

function walk(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path, base));
    else out.push(relative(base, path));
  }
  return out;
}

let drift = 0;
const note = (msg) => {
  drift += 1;
  console.log(`${checkOnly ? 'drift' : 'sync'}: ${msg}`);
};

for (const { from, to, prefix } of TREES) {
  const sourceFiles = new Set(walk(from));
  for (const rel of sourceFiles) {
    const key = `${prefix}/${rel}`;
    if (FORKS.has(key)) continue;
    const src = join(from, rel);
    const dst = join(to, rel);
    if (!existsSync(dst) || !readFileSync(src).equals(readFileSync(dst))) {
      note(key);
      if (!checkOnly) {
        mkdirSync(dirname(dst), { recursive: true });
        copyFileSync(src, dst);
      }
    }
  }
  if (existsSync(to)) {
    for (const rel of walk(to)) {
      const key = `${prefix}/${rel}`;
      if (!sourceFiles.has(rel) && !FORKS.has(key)) {
        note(`remove stale ${key}`);
        if (!checkOnly) rmSync(join(to, rel));
      }
    }
  }
}

// Icon (only asset the shared code references).
{
  const src = join(root, 'app', 'assets', 'icon.png');
  const dst = join(root, 'desktop', 'web', 'src', 'm', 'assets', 'icon.png');
  if (!existsSync(dst) || !readFileSync(src).equals(readFileSync(dst))) {
    note('assets/icon.png');
    if (!checkOnly) {
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(src, dst);
    }
  }
}

// Version alignment.
const version = JSON.parse(readFileSync(join(root, 'app', 'app.json'), 'utf8')).expo.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`unexpected mobile version: ${version}`);

function alignJsonVersion(path) {
  const text = readFileSync(path, 'utf8');
  const next = text.replace(/"version":\s*"[^"]*"/, `"version": "${version}"`);
  if (next !== text) {
    note(`${relative(root, path)} version -> ${version}`);
    if (!checkOnly) writeFileSync(path, next);
  }
}
alignJsonVersion(join(root, 'desktop', 'package.json'));
alignJsonVersion(join(root, 'desktop', 'web', 'package.json'));
alignJsonVersion(join(root, 'desktop', 'src-tauri', 'tauri.conf.json'));

{
  const path = join(root, 'desktop', 'src-tauri', 'Cargo.toml');
  const text = readFileSync(path, 'utf8');
  // Only the [package] version (first `version = "..."` line).
  const next = text.replace(/^version = "[^"]*"/m, `version = "${version}"`);
  if (next !== text) {
    note(`desktop/src-tauri/Cargo.toml version -> ${version}`);
    if (!checkOnly) writeFileSync(path, next);
  }
}

{
  const path = join(root, 'desktop', 'src-tauri', 'Cargo.lock');
  if (existsSync(path)) {
    const text = readFileSync(path, 'utf8');
    const next = text.replace(/(name = "app"\nversion = )"[^"]*"/, `$1"${version}"`);
    if (next !== text) {
      note(`desktop/src-tauri/Cargo.lock version -> ${version}`);
      if (!checkOnly) writeFileSync(path, next);
    }
  }
}

{
  const path = join(root, 'desktop', 'web', 'src', 'shims', 'version.ts');
  const content =
    '// Generated by desktop/scripts/sync-mobile.mjs from app/app.json — do not edit.\n' +
    `export const APP_VERSION = '${version}';\n`;
  if (!existsSync(path) || readFileSync(path, 'utf8') !== content) {
    note(`desktop/web/src/shims/version.ts -> ${version}`);
    if (!checkOnly) writeFileSync(path, content);
  }
}

console.log(
  drift === 0
    ? `desktop copy is in sync with mobile v${version}`
    : `${drift} item(s) ${checkOnly ? 'drifted' : 'synced'} (mobile v${version})`,
);
console.log(`preserved desktop forks (port mobile changes by hand): ${[...FORKS].join(', ')}`);

if (checkOnly) process.exit(drift === 0 ? 0 : 1);

if (verify) {
  const webDir = join(root, 'desktop', 'web');
  if (!existsSync(join(webDir, 'node_modules'))) {
    console.log('skip verify: desktop/web/node_modules missing (run `npm --prefix desktop/web install` first)');
  } else {
    for (const [label, args] of [
      ['tsc', ['exec', 'tsc', '-b', '--force']],
      ['lint', ['run', 'lint']],
    ]) {
      console.log(`verify: desktop ${label}…`);
      const res = spawnSync('npm', args, { cwd: webDir, stdio: 'inherit' });
      if (res.status !== 0) {
        console.error(`desktop ${label} failed after sync`);
        process.exit(res.status ?? 1);
      }
    }
  }
}
