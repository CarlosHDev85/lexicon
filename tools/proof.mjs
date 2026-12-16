#!/usr/bin/env node
// A live end-to-end run with real models: read a rough prompt, pick one word
// of each kind, weave them in. Prints Markdown.
//   node tools/proof.mjs evals/rage/en-01-gym-dashboard.txt [more files]
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { KINDS, marks, readReading, readWoven } from '../hooks/core.ts'
import { suggestPrompt } from '../hooks/playbook-suggest.ts'
import { weavePrompt } from '../hooks/playbook-weave.ts'

const ask = prompt => {
  const t0 = Date.now()
  const r = spawnSync('claude', ['-p', '--model', 'haiku', '--tools', '', '--system-prompt', 'You are a helpful assistant.', '--effort', 'low'],
    { input: prompt, encoding: 'utf8', maxBuffer: 1 << 24 })
  return { reply: (r.stdout || '').trim(), ms: Date.now() - t0, chars: prompt.length }
}
for (const file of process.argv.slice(2)) {
  const text = readFileSync(file, 'utf8').trim()
  const s = ask(suggestPrompt({ prompt: text, lang: 'auto', count: 12, skip: [] }))
  const reading = readReading(s.reply, 'en')
  const picked = KINDS.map(k => reading.offers.find(o => o.kind === k)).filter(Boolean)
  const w = ask(weavePrompt({ prompt: text, words: picked.map(o => ({ w: o.w, d: o.d })), lang: 'auto' }))
  const woven = readWoven(w.reply)
  console.log(`## ${file.split('/').pop()}\n`)
  console.log(`**Spill** (${text.split(/\s+/).length} words)\n\n> ${text}\n`)
  console.log(`**What I heard** (${reading.lang}, ${reading.offers.length} words, ${s.ms} ms, ${s.chars} chars sent)\n\n> ${reading.intent}\n`)
  for (const k of KINDS) {
    const list = reading.offers.filter(o => o.kind === k)
    if (list.length) console.log(`- *${k}*: ` + list.map(o => `**${o.w}** (${o.d})`).join('; '))
  }
  console.log(`\n**Picked**: ${picked.map(o => o.w).join(', ')}\n`)
  if (!woven) { console.log('**Woven**: UNREADABLE\n\n```\n' + w.reply + '\n```\n'); continue }
  console.log(`**Woven** (${woven.text.split(/\s+/).length} words, ${w.ms} ms, ${w.chars} chars sent)\n\n> ${woven.text.replace(/\n/g, '\n> ')}\n`)
  for (const n of woven.notes) console.log(`- ${n.used ? 'used' : 'left out'} **${n.w}**: ${n.note}`)
  console.log(`\nMarked in the text: ${marks(woven.text, picked.map(o => o.w)).map(m => '`' + woven.text.slice(m.start, m.end) + '`').join(', ') || 'none'}\n`)
}
