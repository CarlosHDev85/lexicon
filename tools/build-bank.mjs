#!/usr/bin/env node
// Builds hooks/bank.ts from bank/*.json: the starter words first, then each
// field. A word listed twice is kept once, the first time. Checks every entry.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const FIELDS = ['seed', 'thinking', 'software', 'design', 'story']
const KINDS = ['sharpen', 'craft', 'bar', 'spark']
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()
const seen = new Set()
const out = []
const dropped = []
for (const field of FIELDS) {
  const list = JSON.parse(readFileSync(join(root, 'bank', field + '.json'), 'utf8'))
  for (const b of list) {
    const bad = !Array.isArray(b.en) || !Array.isArray(b.es) || b.en.length !== 3 || b.es.length !== 3 ||
      [...b.en, ...b.es].some(x => typeof x !== 'string' || !x.trim()) || !KINDS.includes(b.k) ||
      !Array.isArray(b.cues) || b.cues.length < 3
    if (bad) throw new Error(`bank/${field}.json: bad entry ${JSON.stringify(b.en?.[0])}`)
    const id = norm(b.en[0])
    if (seen.has(id)) { dropped.push(`${b.en[0]} (${field})`); continue }
    seen.add(id)
    out.push({ en: b.en.map(s => s.trim()), es: b.es.map(s => s.trim()), k: b.k, cues: [...new Set(b.cues.map(norm))] })
  }
}
const body = out.map(b => '  ' + JSON.stringify(b)).join(',\n')
writeFileSync(join(root, 'hooks', 'bank.ts'),
  `// The built-in word bank: ${out.length} words, each in English and Spanish, with the\n` +
  `// rough phrases that hint a prompt wants it. Written by tools/build-bank.mjs\n` +
  `// from bank/*.json; edit those, not this file.\n` +
  `import type { BankWord } from './core'\n\nexport const BANK: readonly BankWord[] = [\n${body},\n]\n`)
console.log(`${out.length} words; dropped as repeats: ${dropped.join(', ') || 'none'}`)
const count = k => out.filter(b => b.k === k).length
console.log(KINDS.map(k => `${k} ${count(k)}`).join(' · '))
