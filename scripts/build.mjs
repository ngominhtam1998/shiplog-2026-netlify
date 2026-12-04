// Deterministic static build: copies src/, shared/domain.mjs, and 0001_init.sql into dist/.
// Zero bundler bloat — pure native ES modules for fast Netlify CDN deploys.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const distDir = path.join(rootDir, 'dist');

async function copyTree(from, to) {
  await fs.mkdir(to, { recursive: true });
  const entries = await fs.readdir(from, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(from, entry.name);
    const dstPath = path.join(to, entry.name);
    if (entry.isDirectory()) {
      await copyTree(srcPath, dstPath);
    } else {
      await fs.copyFile(srcPath, dstPath);
    }
  }
}

export async function buildProject() {
  await fs.rm(distDir, { recursive: true, force: true });
  await copyTree(srcDir, distDir);

  await fs.mkdir(path.join(distDir, 'shared'), { recursive: true });
  await fs.copyFile(
    path.join(rootDir, 'shared', 'domain.mjs'),
    path.join(distDir, 'shared', 'domain.mjs')
  );

  await fs.mkdir(path.join(distDir, 'schema'), { recursive: true });
  await fs.copyFile(
    path.join(rootDir, 'netlify', 'database', 'migrations', '0001_init.sql'),
    path.join(distDir, 'schema', '0001_init.sql')
  );

  console.log('[build] ShipLog 2026 built cleanly into dist/');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildProject();
}
