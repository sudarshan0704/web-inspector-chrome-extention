// Packages dist/ into web-inspector-<version>.zip for the Chrome Web Store.
// Uses `tar -a`, which creates .zip files with bsdtar (built into Windows 10+ and macOS).
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(readFileSync(`${root}dist/manifest.json`, 'utf8'));
const zipName = `web-inspector-${version}.zip`;

execFileSync('tar', ['-a', '-c', '-f', zipName, '-C', 'dist', '.'], { cwd: root, stdio: 'inherit' });
console.log(`Created ${zipName}`);
