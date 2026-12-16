// Checks saved model outputs against the eval cases.
// Run: node shared/brain/evals/run.mjs
// For each case with sample-outputs/<id>.read.txt (and optionally .weave.txt),
// writes the exact prompts the builders produce next to them, parses the
// outputs with the real parsers (streamed in random chunks) and runs the checks.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { buildReadPrompt, buildWeavePrompt, makeLineReader, splitWeave, wordCount } from '../prompts.js'

const dir = new URL('./sample-outputs/', import.meta.url)
const { cases } = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))

const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const hasWords = (hay, needle) => (' ' + norm(hay) + ' ').includes(' ' + norm(needle) + ' ')
const termMatches = (term, cand) => hasWords(term, cand) || hasWords(cand, term)

function stream(text, onObj) {
  const r = makeLineReader(onObj)
  let i = 0
  while (i < text.length) {
    const n = 1 + Math.floor(Math.random() * 40)
    r.push(text.slice(i, i + n))
    i += n
  }
  r.end()
}

let failures = 0
const report = []
const check = (id, ok, what) => {
  if (!ok) failures++
  report.push(`${ok ? 'PASS' : 'FAIL'}  ${id}: ${what}`)
}

for (const c of cases) {
  const readFile = new URL(`${c.id}.read.txt`, dir)
  if (!existsSync(readFile)) continue
  writeFileSync(new URL(`${c.id}.read.prompt.txt`, dir), buildReadPrompt(c.vent, { lang: c.lang }))

  const objs = []
  stream(readFileSync(readFile, 'utf8'), o => objs.push(o))
  const read = objs[0]?.t === 'read' ? objs[0] : null
  const words = objs.filter(o => o.t === 'word')

  check(c.id, !!read && read.goal && read.vibe && read.gaps.length >= 2, 'read line first, with goal, vibe, 2+ gaps')
  check(c.id, words.length >= 10 && words.length <= 14, `10-14 words (got ${words.length})`)
  check(c.id, new Set(words.map(w => w.kind)).size >= 3, `3+ kinds (${[...new Set(words.map(w => w.kind))].join(', ')})`)
  check(c.id, new Set(words.map(w => w.family)).size >= 3, `3+ families (${new Set(words.map(w => w.family)).size})`)
  check(c.id, words.filter(w => w.family === 'collaboration').length >= 2, '2+ collaboration terms')
  check(c.id, words.every(w => w.def && w.why && w.ex), 'every word has def, why, ex')
  const longDefs = words.filter(w => wordCount(w.def) > 18)
  check(c.id, longDefs.length === 0, `defs short (${longDefs.map(w => w.term).join(', ') || 'all ok'})`)
  const good = c.good.filter(g => words.some(w => termMatches(w.term, g)))
  check(c.id, good.length >= c.minGood, `good terms ${good.length}/${c.minGood} needed: ${good.join(', ')}`)
  const bad = words.filter(w => c.bad.some(b => termMatches(w.term, b)))
  check(c.id, bad.length === 0, `no bad terms${bad.length ? ': ' + bad.map(w => w.term).join(', ') : ''}`)
  const moral = words.filter(w => /\b(polite|respect|language|swear|calm down|rude|educad|groser)/i.test(w.term + ' ' + w.why))
  check(c.id, moral.length === 0, 'no moralizing about tone or swearing')
  if (c.lang === 'es') {
    const es = words.filter(w => /\b(el|la|que|de|los|las|un|una|para|tu|sin)\b/i.test(w.def))
    check(c.id, es.length >= words.length - 1, `defs in Spanish (${es.length}/${words.length})`)
  }

  // Weave
  const picked = (c.pick || []).map(p => words.find(w => norm(w.term) === norm(p)) || words.find(w => termMatches(w.term, p)) || { term: p, def: '' })
  if (!picked.length) continue
  writeFileSync(new URL(`${c.id}.weave.prompt.txt`, dir), buildWeavePrompt(c.vent, picked, { lang: c.lang }))
  const weaveFile = new URL(`${c.id}.weave.txt`, dir)
  if (!existsSync(weaveFile)) continue
  const raw = readFileSync(weaveFile, 'utf8')
  // Streaming: every prefix must give a prompt that is a prefix of the final one (no flashing separator or JSON).
  const final = splitWeave(raw)
  let monotone = true
  for (let i = 1; i < raw.length; i += 7) {
    const p = splitWeave(raw.slice(0, i)).prompt
    if (p.includes('{"used"') || /\n---$/.test(p)) monotone = false
  }
  check(c.id, monotone, 'weave streams without showing the separator or meta')
  check(c.id, !!final.meta, 'weave meta parsed')
  const n0 = wordCount(c.vent), n1 = wordCount(final.prompt)
  const extra = /criteri|definition of done/i.test(final.prompt) ? 25 : 0
  const lenOk = n0 <= 20 ? n1 <= Math.max(60, n0 * 4) : n1 >= n0 * 0.7 && n1 <= n0 * 1.3 + extra
  check(c.id, lenOk, `weave length ${n1} words vs vent ${n0}`)
  const missing = c.keep.filter(alts => !alts.some(a => norm(final.prompt).includes(norm(a))))
  check(c.id, missing.length === 0, `keeps facts${missing.length ? ', missing: ' + missing.map(m => m[0]).join(', ') : ''}`)
  const accounted = picked.filter(p => hasWords(final.prompt, p.term) || final.meta?.skipped.some(s => termMatches(s.term, p.term)))
  check(c.id, accounted.length === picked.length, `every picked word used or skipped (${accounted.length}/${picked.length})`)
  const unpicked = words.filter(w => !picked.includes(w) && !picked.some(p => hasWords(p.term, w.term)) && wordCount(w.term) <= 3 && hasWords(final.prompt, w.term) && !hasWords(c.vent, w.term))
  check(c.id, unpicked.length === 0, `no unpicked suggested terms slipped in${unpicked.length ? ': ' + unpicked.map(w => w.term).join(', ') : ''}`)
  const insults = /\b(dumb|stupid|idiot|useless) (bot|ai)\b|\bpinche (ia|bot)\b/i
  check(c.id, !insults.test(final.prompt), 'insults at the AI removed')
}

console.log(report.join('\n'))
console.log(`\n${report.length - failures}/${report.length} checks passed`)
process.exitCode = failures ? 1 : 0
