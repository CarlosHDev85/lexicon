#!/usr/bin/env node
// Generate lossless topic references from the source bank. --check verifies parity.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const topics = ['seed', 'thinking', 'software', 'design', 'story']
const dest = join(root, 'skills/lexicon/references')
const check = process.argv.includes('--check')
function output(name, body) {
  const path = join(dest, name)
  if (check) {
    if (readFileSync(path, 'utf8') !== body) throw new Error(`Reference differs from bank: ${name}`)
  } else writeFileSync(path, body)
}
let total = 0
for (const topic of topics) {
  const entries = JSON.parse(readFileSync(join(root, 'bank', `${topic}.json`), 'utf8'))
  total += entries.length
  const body = `# ${topic}\n\nGenerated from bank/${topic}.json. Each JSON object retains all source fields.\n\n` +
    entries.map(entry => `## ${entry.en[0]} / ${entry.es[0]}\n\n\`\`\`json\n${JSON.stringify(entry, null, 2)}\n\`\`\`\n`).join('\n')
  output(`${topic}.md`, body)
  // Round-trip the reference independently to catch any missing or altered entries.
  const decoded = [...body.matchAll(/```json\n([\s\S]*?)\n```/g)].map(m => JSON.parse(m[1]))
  if (JSON.stringify(decoded) !== JSON.stringify(entries)) throw new Error(`Parity failure: ${topic}`)
}
output('index.md', `# Lexicon bank\n\nRead seed.md for general vocabulary and the relevant topic files for the draft. Entries contain English and Spanish term, definition and example, category k, and matching cues. Use semantic relevance, not cues alone. Preserve source duplicates when reading, but avoid repeating a term in suggestions.\n\n${topics.map(t => `- [${t}](${t}.md)`).join('\n')}\n`)
console.log(`${check ? 'Verified' : 'Generated'} ${total} source entries across ${topics.length} topics`)
