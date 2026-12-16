#!/usr/bin/env node
// Bundles src/app.ts with the shared modules it imports from ../hooks into
// one self-contained index.html (inline CSS and JS).
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const out = await build({
  entryPoints: [join(here, 'src/app.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  charset: 'utf8',
  write: false,
  legalComments: 'none',
  // The repo's tsconfig extends types the mod engine lays down; not needed here.
  tsconfigRaw: '{}',
})
// "</script" inside the bundle would end the inline script early.
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const css = readFileSync(join(here, 'src/styles.css'), 'utf8')
const html = readFileSync(join(here, 'src/index.template.html'), 'utf8')
  .replace('/*{{CSS}}*/', () => css)
  .replace('/*{{JS}}*/', () => js)
writeFileSync(join(here, 'index.html'), html)
console.log(`artifact/index.html  ${(html.length / 1024).toFixed(1)} KB`)
