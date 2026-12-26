// Actualiza la lista de archivos y la versión de sw.js. Uso: node tools/stamp.mjs [--check]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
process.chdir(new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1').replaceAll('%20', ' '));
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const files = ['index.html', 'manifest.webmanifest', ...['css', 'icons', 'js', 'vendor'].flatMap(walk).filter((f) => !f.endsWith('LICENSE'))].sort();
const hash = createHash('sha256'); files.forEach((f) => hash.update(f).update(readFileSync(f, f.endsWith('.png') ? undefined : 'utf8').toString(f.endsWith('.png') ? 'base64' : undefined).replaceAll('\r\n', '\n')));
const old = readFileSync('sw.js', 'utf8');
const next = old.replace(/const VERSION = .*;/, `const VERSION = '${hash.digest('hex').slice(0, 10)}';`).replace(/const FILES = .*;/, `const FILES = ${JSON.stringify(['./', ...files])};`);
if (process.argv.includes('--check')) { if (old !== next) { console.error('sw.js desactualizado: ejecuta node tools/stamp.mjs'); process.exit(1); } } else writeFileSync('sw.js', next);
console.log('sw.js al día:', files.length, 'archivos');
