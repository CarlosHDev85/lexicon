import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs'

mkdirSync('dist', {recursive: true})
if (!existsSync('dist/es-0.42.tar.gz')) execFileSync(process.platform==='win32' ? 'python' : 'python3', ['model.py'])
// Serve the bundled Emscripten worker as its own local asset. Its bindings
// generate JS at runtime, while the main document forbids eval and blob URLs.
const vosk = readFileSync('node_modules/vosk-browser/dist/vosk.js', 'utf8')
const encoded = vosk.split("createBase64WorkerFactory('")[1].split("'")[0]
// The model is already bundled. Use the in-memory FS without an IndexedDB copy.
const worker = Buffer.from(encoded, 'base64').toString()
  .replace('this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);', '')
  .replace(/return this.Vosk.syncFilesystem\(\w+\);/g, '')
writeFileSync('dist/recognizer.js', worker)
writeFileSync('dist/vosk.js', vosk
  .replace(/var WorkerFactory = createBase64WorkerFactory\(.+/, "function WorkerFactory(){return new Worker('./recognizer.js')}")
  .replace(/this\.postMessage\(\{\s*action: "terminate",\s*\}\);/, 'this.worker.terminate();'))
for (const file of ['index.html','styles.css','pcm.js']) copyFileSync('src/'+file, 'dist/'+file)
await build({entryPoints:['src/app.ts'],bundle:true,tsconfigRaw:'{}',target:'es2022',outfile:'dist/app.js',minify:true})
