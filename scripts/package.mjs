// Package the built site into a single zip for manual upload to Hostinger.
//
// Run `bun run package` (or `npm run package`): it builds into dist/ and writes
// release/trever-site.zip containing the CONTENTS of dist/ (index.html, send-demo.php,
// .htaccess, assets, etc.) at the zip root — so extracting it inside Hostinger's
// public_html/ drops every file in the right place.
import { createWriteStream, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// archiver is CommonJS; load it through createRequire for reliable ESM interop.
const require = createRequire(import.meta.url);
const archiver = require('archiver');

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');
const releaseDir = path.join(rootDir, 'release');
const zipPath = path.join(releaseDir, 'trever-site.zip');

// Files that MUST be present for the production site to work correctly on Hostinger.
const REQUIRED_ENTRIES = ['index.html', 'send-demo.php', '.htaccess'];

if (!existsSync(distDir)) {
  console.error('[package] dist/ not found — run the build first (bun run build).');
  process.exit(1);
}

mkdirSync(releaseDir, { recursive: true });
rmSync(zipPath, { force: true });

const output = createWriteStream(zipPath);
const archive = archiver('zip', { zlib: { level: 9 } });

const entries = new Set();
archive.on('entry', (e) => entries.add(e.name.replace(/\\/g, '/')));
archive.on('warning', (err) => {
  if (err.code === 'ENOENT') console.warn('[package] warning:', err.message);
  else throw err;
});
archive.on('error', (err) => {
  throw err;
});

output.on('close', () => {
  const missing = REQUIRED_ENTRIES.filter((name) => !entries.has(name));
  if (missing.length > 0) {
    console.error(`[package] ERROR: required files missing from the zip: ${missing.join(', ')}`);
    process.exit(1);
  }
  const sizeKb = (archive.pointer() / 1024).toFixed(0);
  const relZip = path.relative(rootDir, zipPath);
  console.log(`[package] Wrote ${relZip} (${sizeKb} KB, ${entries.size} files).`);
  console.log('[package] Upload it to Hostinger File Manager > public_html/ and "Extract" there.');
});

archive.pipe(output);
// dot: true ensures dotfiles like .htaccess and the .well-known/ folder are included.
archive.glob('**/*', { cwd: distDir, dot: true });
archive.finalize();
