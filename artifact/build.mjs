// Builds artifact/dist from artifact/src plus the shared brain and design
// tokens, copied verbatim so the artifact and the mod run the same files.
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const dist = join(here, 'dist')
mkdirSync(dist, { recursive: true })
copyFileSync(join(here, 'src/index.html'), join(dist, 'index.html'))
copyFileSync(join(root, 'shared/brain/prompts.js'), join(dist, 'brain.js'))
copyFileSync(join(root, 'shared/design/tokens.css'), join(dist, 'tokens.css'))
const corpus = JSON.parse(readFileSync(join(root, 'shared/brain/lexicon.json'), 'utf8'))
writeFileSync(join(dist, 'lexicon.json'), JSON.stringify(corpus))
console.log(`built artifact/dist with ${corpus.length} words`)
