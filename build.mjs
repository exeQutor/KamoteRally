// Collects only what a browser needs into dist/, ready to upload to any static web host: npm run build
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync, readdirSync } from 'node:fs'; import path from 'node:path'; import { gzipSync } from 'node:zlib'; import { spawnSync } from 'node:child_process'
const root = import.meta.dirname, out = path.join(root, 'dist'), three = path.join(root, 'node_modules/three')
rmSync(out, { recursive: true, force: true }); mkdirSync(out)
cpSync(path.join(root, 'src'), path.join(out, 'src'), { recursive: true })
for (const d of ['data', 'assets/polyhaven', 'assets/models', 'assets/made']) cpSync(path.join(root, d), path.join(out, d), { recursive: true })
// smaller downloads: photos at normal JPEG quality, unused roughness maps left out, models and elevation gzipped (src/models.js unpacks them)
const files = d => readdirSync(d, { withFileTypes: true, recursive: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name))
for (const f of files(path.join(out, 'assets/polyhaven'))) if (path.basename(f) === 'arm.jpg') rmSync(f)
const shrink = spawnSync('python3', ['-c', `import sys
from PIL import Image
for f in sys.argv[1:]:
    n = 'nor' in f; Image.open(f).convert('RGB').save(f, 'JPEG', quality=85 if n else 82, optimize=True, progressive=True, subsampling=0 if n else 2)`, ...files(path.join(out, 'assets/polyhaven')).filter(f => f.endsWith('.jpg'))], { encoding: 'utf8' })
if (shrink.status !== 0) console.warn('Photos not made smaller (needs python3 with Pillow):', shrink.stderr || shrink.error)
for (const f of [...files(path.join(out, 'assets/models')), ...files(path.join(out, 'data'))]) if (/\.(glb|bin)$/.test(f)) writeFileSync(f, gzipSync(readFileSync(f), { level: 9 }))
// three.js and only the add-ons that are used, with whatever those import
const seen = new Set(), take = f => { if (seen.has(f)) return; seen.add(f); const to = path.join(out, 'three', path.relative(three, f)); mkdirSync(path.dirname(to), { recursive: true }); cpSync(f, to); for (const [, m] of readFileSync(f, 'utf8').matchAll(/from\s+['"](\.[^'"]+)['"]/g)) take(path.resolve(path.dirname(f), m)) }
take(path.join(three, 'build/three.module.js')); for (const f of readdirSync(path.join(root, 'src'))) for (const [, m] of readFileSync(path.join(root, 'src', f), 'utf8').matchAll(/from 'three\/addons\/([^']+)'/g)) take(path.join(three, 'examples/jsm', m))
cpSync(path.join(three, 'LICENSE'), path.join(out, 'three/LICENSE'))
const html = readFileSync(path.join(root, 'index.html'), 'utf8'), page = html.replaceAll('./node_modules/three/', './three/').replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="robots" content="noindex">') // a test copy: keep it out of search engines
if (page.includes('node_modules') || !page.includes('./three/build/three.module.js')) throw new Error('The import map in index.html has changed; update build.mjs')
writeFileSync(path.join(out, 'index.html'), page)
let n = 0, size = 0, big = 0; const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else { const s = statSync(f).size; n++; size += s; big = Math.max(big, s) } } }; walk(out)
console.log(`dist/: ${n} files, ${(size / 1e6).toFixed(1)} MB, largest ${(big / 1e6).toFixed(1)} MB`)
