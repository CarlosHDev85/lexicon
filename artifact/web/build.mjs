import { build } from 'esbuild'
import { copyFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
mkdirSync('dist', { recursive: true })
for (const file of ['index.html', 'icon.svg', 'orbit.css', 'server.mjs', '_headers']) copyFileSync(file, 'dist/' + file)
copyFileSync('../../LICENSE', 'dist/LICENSE.txt')
await build({
  absWorkingDir: process.cwd(),
  entryPoints: ['app.ts'], outfile: 'dist/app.js', bundle: true, minify: true,
  target: 'es2022', tsconfigRaw: '{}', charset: 'utf8', logLevel: 'info',
})
