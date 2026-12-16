#!/usr/bin/env node
// Runs a playbook prompt against a real model through `claude -p`, and prints
// the raw reply and what Lexicon's reader makes of it.
//   node tools/try.mjs suggest --file evals/rage/en-01.txt [--model haiku] [--lang auto] [--count 12] [--skip "a,b"]
//   node tools/try.mjs weave   --file evals/rage/en-01.txt --words "word: definition | word: definition" [--model sonnet] [--lang auto]
//   add --show to print the prompt sent, --json for machine-readable output
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { readReading, readWoven, marks } from '../hooks/core.ts'
import { suggestPrompt } from '../hooks/playbook-suggest.ts'
import { weavePrompt } from '../hooks/playbook-weave.ts'

const [, , what, ...rest] = process.argv
const arg = (name, fallback) => {
  const i = rest.indexOf('--' + name)
  return i < 0 ? fallback : rest[i + 1]
}
const has = name => rest.includes('--' + name)
const text = arg('file') ? readFileSync(arg('file'), 'utf8').trim() : arg('text', '')
if (!text || !['suggest', 'weave'].includes(what)) {
  console.error('usage: node tools/try.mjs suggest|weave --file <prompt.txt> [options]')
  process.exit(2)
}
const lang = arg('lang', 'auto')
const model = arg('model', what === 'suggest' ? 'haiku' : 'sonnet')
const words = (arg('words', '') || '').split('|').map(s => s.trim()).filter(Boolean)
  .map(s => ({ w: s.split(':')[0].trim(), d: s.split(':').slice(1).join(':').trim() }))
const prompt = what === 'suggest'
  ? suggestPrompt({ prompt: text, lang, count: Number(arg('count', 12)), skip: (arg('skip', '') || '').split(',').map(s => s.trim()).filter(Boolean) })
  : weavePrompt({ prompt: text, words, lang })
if (has('show')) console.log('----- prompt sent -----\n' + prompt + '\n')
const t0 = Date.now()
// No tools and a bare system prompt, close to what $.model.complete and the
// artifact's sample() send: the playbook prompt as the one user message.
const r = spawnSync('claude', ['-p', '--model', model, '--tools', '', '--system-prompt', 'You are a helpful assistant.', '--effort', 'low'],
  { input: prompt, encoding: 'utf8', maxBuffer: 1 << 24 })
const reply = (r.stdout || '').trim()
const ms = Date.now() - t0
const parsed = what === 'suggest' ? readReading(reply, 'en') : readWoven(reply)
if (has('json')) {
  console.log(JSON.stringify({ model, ms, promptChars: prompt.length, replyChars: reply.length, reply, parsed }, null, 2))
} else {
  console.log(`----- raw reply (${model}, ${ms} ms, prompt ${prompt.length} chars, reply ${reply.length} chars) -----\n${reply}\n`)
  console.log('----- as Lexicon reads it -----')
  if (what === 'suggest') {
    console.log(`lang: ${parsed.lang}\nintent: ${parsed.intent}`)
    for (const o of parsed.offers) console.log(`  [${o.kind}] ${o.w} — ${o.d}\n      why: ${o.why}\n      eg:  ${o.eg}`)
    console.log(`${parsed.offers.length} words`)
  } else if (!parsed) console.log('UNREADABLE')
  else {
    console.log(parsed.text + '\n')
    for (const n of parsed.notes) console.log(`  ${n.used ? 'used   ' : 'skipped'} ${n.w}: ${n.note}`)
    console.log('marked:', marks(parsed.text, words.map(x => x.w)).map(m => parsed.text.slice(m.start, m.end)).join(' | '))
  }
}
if (r.status !== 0) { console.error(r.stderr); process.exit(1) }
