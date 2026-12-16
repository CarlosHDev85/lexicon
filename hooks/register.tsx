import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Entry, Heard, Semantic, Weave } from '../types'
import { BANK } from './bank'
import { copyFor } from './copy'
import type { Copy } from './copy'
import { KINDS, detect, fromBank, marks, norm, readReading, readWoven } from './core'
import type { Mode, Offer, Tongue } from './core'
import { suggestPrompt } from './playbook-suggest'
import { weavePrompt } from './playbook-weave'
import { LANGS, SEED, render } from './seed'
import type { Lang } from './seed'
import { voice } from './voice'
import type { Voice } from './voice'

const PANE = 'lexicon'
const TITLE = 'Lexicon'
const STORE_KEY = 'entries'

const entries = atom({ plugin: 'lexicon', key: 'entries' } as const, [] as Entry[], { shape: 'entries-1' })
const query = atom({ plugin: 'lexicon', key: 'query' } as const, '', { shape: 'query-1' })
const semantic = atom({ plugin: 'lexicon', key: 'semantic' } as const, null as Semantic, { shape: 'semantic-1' })
const busy = atom({ plugin: 'lexicon', key: 'busy' } as const, false, { shape: 'busy-1' })
const open = atom({ plugin: 'lexicon', key: 'open' } as const, '', { shape: 'open-1' })
const armed = atom({ plugin: 'lexicon', key: 'armed' } as const, '', { shape: 'armed-1' })
const nonce = atom({ plugin: 'lexicon', key: 'nonce' } as const, 0, { shape: 'nonce-1' })
const mode = atom({ plugin: 'lexicon', key: 'mode' } as const, 'auto' as Mode, { shape: 'mode-1' })
const draft = atom({ plugin: 'lexicon', key: 'draft' } as const, '', { shape: 'draft-1' })
const heard = atom({ plugin: 'lexicon', key: 'heard' } as const, null as Heard, { shape: 'heard-1' })
const finding = atom({ plugin: 'lexicon', key: 'finding' } as const, false, { shape: 'finding-1' })
const picks = atom({ plugin: 'lexicon', key: 'picks' } as const, [] as Offer[], { shape: 'picks-1' })
const weave = atom({ plugin: 'lexicon', key: 'weave' } as const, null as Weave, { shape: 'weave-1' })
const weaving = atom({ plugin: 'lexicon', key: 'weaving' } as const, false, { shape: 'weaving-1' })
const shelfOpen = atom({ plugin: 'lexicon', key: 'shelfOpen' } as const, false, { shape: 'shelfOpen-1' })

// The model asked, for both reading and weaving: the cheap, fast one. Against
// the careful one it read as well and wove more cleanly; evals/ has the runs.
export const SUGGEST_MODEL = 'haiku'
export const WEAVE_MODEL = 'haiku'

// The language the pane speaks: the mode, or in auto the language of the
// spill (the last one heard while the spill is empty).
let last: Tongue = 'en'
let t: Copy = copyFor('en')
let v: Voice = voice('en')
const speak = (m: Mode, text: string): Tongue => {
  last = m === 'auto' ? (text.trim() ? detect(text, last) : last) : m
  t = copyFor(last)
  v = voice(last)
  return last
}
const tune = async ($: EngineInterface) => speak(await read($, mode), await read($, draft))

// An entry holds one or more words sharing one definition, stored "terse / conciso".
export const heads = (w: string) => w.split('/').map(x => x.trim()).filter(Boolean)
const sameWord = (a: Entry, b: Entry) => {
  const hb = new Set(heads(b.w).map(norm))
  return heads(a.w).some(h => hb.has(norm(h)))
}

const isEntry = (x: unknown): x is Entry =>
  !!x && typeof (x as Entry).w === 'string' && typeof (x as Entry).d === 'string'

// "word: definition", "terse / conciso: definition"; also = — – or " - ".
// A definition may be left empty to add a translation to an existing word.
export const parseAdd = (raw: string): Entry | null => {
  const m = raw.match(/^\s*([^:=—–]+?)\s*(?::|=|—|–|\s-\s)\s*([\s\S]*?)\s*$/)
  if (!m || !m[1]) return null
  const words = heads(m[1].replace(/,/g, '/'))
  if (words.length === 0) return null
  return { w: words.join(' / '), d: (m[2] ?? '').trim(), at: Date.now() }
}

const isSubsequence = (needle: string, hay: string) => {
  let i = 0
  for (const c of hay) if (c === needle[i]) i++
  return i === needle.length
}

// Instant lexical ranking: every token must land in a word or the definition.
export const lexical = (list: readonly Entry[], q: string): Entry[] => {
  const tokens = norm(q).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return [...list].sort((a, b) => norm(a.w).localeCompare(norm(b.w)))
  const scored: { e: Entry; s: number; fuzzy: boolean }[] = []
  for (const e of list) {
    const ws = heads(e.w).map(norm)
    const d = norm(e.d)
    let s = 0
    let ok = true
    let fuzzy = false
    for (const t of tokens) {
      if (ws.some(w => w === t)) s += 10
      else if (ws.some(w => w.startsWith(t))) s += 6
      else if (ws.some(w => w.includes(t))) s += 4
      else if (d.includes(t)) s += 2
      else if (t.length > 2 && ws.some(w => isSubsequence(t, w))) {
        s += 1
        fuzzy = true
      } else {
        ok = false
        break
      }
    }
    if (ok) scored.push({ e, s, fuzzy })
  }
  // Typo-tolerant matches only show when nothing matches exactly.
  const strict = scored.filter(x => !x.fuzzy)
  return (strict.length ? strict : scored)
    .sort((a, b) => b.s - a.s || norm(a.e.w).localeCompare(norm(b.e.w)))
    .map(x => x.e)
}

// Adding merges with every entry that shares a word: their words are kept,
// and an empty definition keeps the one already there.
export const merge = (list: readonly Entry[], entry: Entry): { next: Entry[]; merged: Entry | null } => {
  const hits = list.filter(x => sameWord(x, entry))
  const words: string[] = []
  // Words differing only by an accent (desideratum / desiderátum) are kept
  // both; only the same spelling, case aside, counts as one word.
  for (const h of [...heads(entry.w), ...hits.flatMap(x => heads(x.w))])
    if (!words.some(w => w.toLowerCase() === h.toLowerCase())) words.push(h)
  const d = entry.d || hits.find(x => x.d)?.d || ''
  if (!d) return { next: [...list], merged: null }
  const merged = { w: words.join(' / '), d, at: entry.at }
  return { next: [...list.filter(x => !hits.includes(x)), merged], merged }
}

// The starter words go in once per machine, in the chosen language, keeping
// any word already there, so a deleted word stays deleted. Installs seeded by
// an earlier version (seeded-2) keep what they have.
async function seedOnce($: EngineInterface, lang: Lang) {
  if ((await $.store.get('seeded-2')) || (await $.store.get('seeded-3'))) return
  await $.store.set('seeded-3', true)
  await $.store.set('seed-lang', lang)
  const at = Date.now()
  await save($, list =>
    SEED.reduce<Entry[]>((acc, seed, i) => {
      const entry = { ...render(seed, lang), at: at + i, s: seed.en[0] }
      return acc.some(x => sameWord(x, entry)) ? acc : [...acc, entry]
    }, list),
  )
}

// When the language option changes, starter words still exactly as seeded
// switch to the new language; edited ones stay as the person left them.
export const relabel = (list: readonly Entry[], from: Lang, to: Lang): Entry[] =>
  list.map(x => {
    const seed = x.s ? SEED.find(s => s.en[0] === x.s) : undefined
    if (!seed) return x
    const was = render(seed, from)
    if (x.w !== was.w || x.d !== was.d) return x
    return { ...x, ...render(seed, to) }
  })

async function applyLanguage($: EngineInterface, lang: Lang) {
  const from = (await $.store.get('seed-lang')) as Lang | undefined
  if (!from || from === lang) return
  await save($, list => relabel(list, from, lang))
  await $.store.set('seed-lang', lang)
}

// Once: an earlier version dropped a starter word's accent twin
// ("desiderátum" for "desideratum / desiderátum"). Put the twin back, keeping
// the definition; entries holding any other word are left alone.
async function repairAccentsOnce($: EngineInterface) {
  if (await $.store.get('fixed-accents-1')) return
  await $.store.set('fixed-accents-1', true)
  const seeds = SEED.map(seed => render(seed, 'en-es'))
  await save($, list =>
    list.map(x => {
      const own = heads(x.w)
      for (const seed of seeds) {
        const want = heads(seed.w)
        // Same words once accents are ignored, but a spelling is missing.
        const sameSet =
          own.every(h => want.some(w => norm(w) === norm(h))) &&
          want.every(w => own.some(h => norm(h) === norm(w)))
        const lacks = want.some(w => !own.some(h => h.toLowerCase() === w.toLowerCase()))
        if (sameSet && lacks) return { ...x, w: want.join(' / ') }
      }
      return x
    }),
  )
}

async function load($: EngineInterface) {
  const raw = await $.store.get(STORE_KEY)
  const list = Array.isArray(raw) ? raw.filter(isEntry) : []
  await update($, entries, () => list)
  return list
}

async function save($: EngineInterface, fn: (l: Entry[]) => Entry[]) {
  const raw = await $.store.get(STORE_KEY)
  const fresh = Array.isArray(raw) ? raw.filter(isEntry) : []
  const next = fn(fresh)
  await $.store.set(STORE_KEY, next)
  await update($, entries, () => next)
  await update($, semantic, () => null)
}

async function add($: EngineInterface, raw: string) {
  const entry = parseAdd(raw)
  if (!entry) {
    $.ui.toast(t.addFormat)
    return false
  }
  let existed = false
  let saved: Entry | null = null
  await save($, list => {
    existed = list.some(x => sameWord(x, entry))
    const { next, merged } = merge(list, entry)
    saved = merged
    return next
  })
  if (!saved) {
    $.ui.toast(t.needsDefinition(entry.w))
    return false
  }
  $.ui.toast((existed ? t.updated : t.added)((saved as Entry).w))
  return true
}

async function searchByMeaning($: EngineInterface, q: string) {
  const list = await read($, entries)
  if (!q.trim() || list.length === 0) return
  await update($, busy, () => true)
  const catalog = list.map((e, i) => `${i}. ${e.w} — ${e.d}`).join('\n')
  const r = await $.model.complete({
    model: 'haiku',
    effort: 'low',
    maxTokens: 300,
    prompt:
      `A personal dictionary, Spanish and English mixed (words sharing an entry are separated by /):\n${catalog}\n\n` +
      `The person half-remembers an entry and describes it as: "${q}"\n` +
      `It may be in Spanish or English, in either language from the entry, and may be a fragment of the definition, a synonym, a related idea or a ` +
      `misspelled word. Return the ids of the entries that best match, best first, ` +
      `at most 8, as a JSON array like [3,0,7]. Reply [] if none is plausible. Reply with the array only.`,
  })
  let words: string[] = []
  if (r.isAnswered) {
    try {
      const ids: unknown = JSON.parse(r.text.match(/\[[\d,\s]*\]/)?.[0] ?? '[]')
      if (Array.isArray(ids))
        words = ids
          .filter((i): i is number => typeof i === 'number' && list[i] !== undefined)
          .map(i => list[i]!.w)
    } catch {
      /* unparseable reply: treat as no match */
    }
  } else {
    $.ui.toast(t.meaningFailed(r.reason))
  }
  await update($, semantic, () => ({ q, words }))
  await update($, busy, () => false)
}


// ---- Spill → words → weave ----

const sameW = (a: string, b: string) => norm(a) === norm(b)
// Is this word on the shelf already, under any of an entry's spellings?
export const onShelf = (list: readonly Entry[], w: string) =>
  list.some(e => heads(e.w).some(h => sameW(h, w)))

// The shelf entry a picked word becomes: its definition, then its example.
export const entryOf = (o: Offer, eg: string, at: number): Entry => ({
  w: o.w,
  d: o.eg ? `${o.d.trim()}${/[.!?]$/.test(o.d.trim()) ? '' : '.'} ${eg} "${o.eg}"` : o.d,
  at,
})

// What the pane offers for a spill: Claude's words for this very text first,
// then bank words its phrases hint at, each word once.
export const offersFor = (text: string, lang: Tongue, h: Heard, limit = 5): Offer[] => {
  const mine = h && h.source === text ? h.offers : []
  const bank = text.trim() ? fromBank(BANK, text, lang, mine.map(o => o.w), limit) : []
  return [...mine, ...bank]
}

// One call at a time; Stop ends it.
let running: AbortController | null = null
const stopRunning = () => {
  running?.abort()
  running = null
}

async function find($: EngineInterface, more = false) {
  const text = await read($, draft)
  const m = await read($, mode)
  const lang = speak(m, text)
  if (!text.trim()) return void $.ui.toast(t.writeFirst)
  stopRunning()
  const stop = (running = new AbortController())
  const before = await read($, heard)
  const kept = more && before && before.source === text ? before : null
  // More words: none of what is already on screen.
  const skip = kept ? offersFor(text, lang, kept).map(o => o.w) : []
  await update($, weave, () => null)
  await update($, finding, () => true)
  await update($, heard, () =>
    kept ? { ...kept, isDone: false } : { source: text, lang, intent: '', offers: [], isDone: false },
  )
  const show = async (reply: string, isDone: boolean) => {
    const r = readReading(reply, kept?.lang ?? lang, skip)
    await update($, heard, () => ({
      source: text,
      lang: r.lang,
      intent: kept?.intent || r.intent,
      offers: [...(kept?.offers ?? []), ...r.offers],
      isDone,
    }))
    return r
  }
  const call = $.model.stream(
    {
      model: SUGGEST_MODEL,
      effort: 'low',
      maxTokens: 2500,
      prompt: suggestPrompt({ prompt: text, lang: m, count: more ? 6 : 12, skip }),
    },
    { signal: stop.signal },
  )
  let reply = ''
  let lines = 0
  for await (const piece of call) {
    reply += piece.text
    // A word is whole once its line ends: draw then, not on every piece.
    const n = reply.split('\n').length
    if (n !== lines) {
      lines = n
      await show(reply, false)
    }
  }
  const r = await call.result
  const got = await show(r.isAnswered ? r.text || reply : reply, true)
  if (running === stop) running = null
  await update($, finding, () => false)
  // Nothing new came: the pane goes back to what it had, so Find can be pressed again.
  if (got.offers.length === 0) await update($, heard, () => (kept ? { ...kept, isDone: true } : null))
  if (stop.signal.aborted) return
  if (!r.isAnswered) $.ui.toast(t.findFailed(r.reason))
  else if (got.offers.length === 0) $.ui.toast(t.noWords)
}

async function togglePick($: EngineInterface, o: Offer) {
  await update($, picks, list =>
    list.some(x => sameW(x.w, o.w)) ? list.filter(x => !sameW(x.w, o.w)) : [...list, o],
  )
}

// Puts picked words on the shelf, skipping those already there.
async function keep($: EngineInterface, chosen: readonly Offer[], quiet = false) {
  let n = 0
  const at = Date.now()
  await save($, list => {
    const fresh = chosen.filter(o => !onShelf(list, o.w))
    n = fresh.length
    return [...list, ...fresh.map((o, i) => entryOf(o, t.eg, at + i))]
  })
  if (n > 0) $.ui.toast(v.kept(n))
  else if (!quiet) $.ui.toast(t.alreadyKept)
  return n
}

async function weaveIn($: EngineInterface) {
  const text = await read($, draft)
  const chosen = await read($, picks)
  const m = await read($, mode)
  speak(m, text)
  if (!text.trim()) return void $.ui.toast(t.writeFirst)
  if (chosen.length === 0) return void $.ui.toast(t.pickFirst)
  stopRunning()
  const stop = (running = new AbortController())
  const words = chosen.map(o => o.w)
  await update($, weaving, () => true)
  await update($, weave, () => ({ source: text, text: '', notes: [], words, isDone: false }))
  const call = $.model.stream(
    {
      model: WEAVE_MODEL,
      effort: 'low',
      maxTokens: 4000,
      prompt: weavePrompt({ prompt: text, words: chosen.map(o => ({ w: o.w, d: o.d })), lang: m }),
    },
    { signal: stop.signal },
  )
  let reply = ''
  let drawn = 0
  for await (const piece of call) {
    reply += piece.text
    if (reply.length - drawn < 60) continue
    drawn = reply.length
    const w = readWoven(reply)
    if (w) await update($, weave, () => ({ source: text, text: w.text, notes: w.notes, words, isDone: false }))
  }
  const r = await call.result
  const w = readWoven(r.isAnswered ? r.text || reply : reply)
  if (running === stop) running = null
  await update($, weaving, () => false)
  if (stop.signal.aborted || !r.isAnswered || !w) {
    await update($, weave, () => null)
    if (!stop.signal.aborted) $.ui.toast(r.isAnswered ? t.weaveUnreadable : t.weaveFailed(r.reason))
    return
  }
  await update($, weave, () => ({ source: text, text: w.text, notes: w.notes, words, isDone: true }))
  // The words you picked are yours now.
  await keep($, chosen, true)
}

async function toBox($: EngineInterface) {
  const w = await read($, weave)
  if (!w) return
  const { isFilled } = await $.prompt.fill({ text: w.text, mode: 'replace' })
  $.ui.toast(isFilled ? t.placed : t.cannotWrite)
}

async function setDraft($: EngineInterface, text: string) {
  await update($, draft, () => text)
  await update($, nonce, k => k + 1)
}

async function fromBox($: EngineInterface) {
  const { text } = await $.prompt.read()
  if (!text.trim()) return void $.ui.toast(t.boxEmpty)
  await setDraft($, text)
}

// The woven prompt becomes the spill, to go on by hand or for another round.
async function keepEditing($: EngineInterface) {
  const w = await read($, weave)
  if (!w) return
  await setDraft($, w.text)
  await update($, weave, () => null)
  await update($, picks, () => [])
  await update($, heard, () => null)
}

async function startOver($: EngineInterface) {
  stopRunning()
  await setDraft($, '')
  await update($, heard, () => null)
  await update($, picks, () => [])
  await update($, weave, () => null)
  await update($, finding, () => false)
  await update($, weaving, () => false)
}

// A text cut where the picked words sit, so they can be drawn marked.
export const pieces = (text: string, words: readonly string[]): { text: string; isMarked: boolean }[] => {
  const out: { text: string; isMarked: boolean }[] = []
  let at = 0
  for (const m of marks(text, words)) {
    if (m.start > at) out.push({ text: text.slice(at, m.start), isMarked: false })
    out.push({ text: text.slice(m.start, m.end), isMarked: true })
    at = m.end
  }
  if (at < text.length) out.push({ text: text.slice(at), isMarked: false })
  return out
}

// /lex with a short word and a separator adds a word; with a sentence, it is a spill.
export const isSpill = (args: string) => {
  const entry = parseAdd(args)
  return !entry || heads(entry.w).some(h => h.split(/\s+/).length > 4)
}

const MODES: readonly Mode[] = ['en', 'es', 'auto']

export const register: Register = (on, options) => {
  const option = typeof options.language === 'string' ? options.language : 'en'
  // The starter words come in one language; auto starts them in English.
  const lang: Lang = LANGS.find(l => l === option) ?? 'en'
  const optionMode: Mode = option === 'auto' ? 'auto' : option === 'en' ? 'en' : 'es'
  speak(optionMode === 'auto' ? 'en' : optionMode, '')

  on('session.start', async ($, e, next) => {
    // The mode picked in the pane stands until the option itself changes.
    const stored = await $.store.get('mode')
    const storedFor = await $.store.get('mode-option')
    const m = storedFor === option && MODES.includes(stored as Mode) ? (stored as Mode) : optionMode
    await $.store.set('mode-option', option)
    await update($, mode, () => m)
    await tune($)
    await $.command.register({ name: 'lex', description: t.commandDescription })
    await seedOnce($, lang)
    await applyLanguage($, lang)
    await repairAccentsOnce($)
    await load($)
    // No surface in a headless run (claude -p): nothing to open there.
    void $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)
    return next(e)
  })

  on('command.run', { command: 'lex' }, async ($, e) => {
    await tune($)
    const args = e.args.trim()
    if (args && isSpill(args)) {
      await setDraft($, args)
      const placed = await $.ui.open({ id: PANE, title: TITLE }).catch(() => ({ isPlaced: false }))
      if (placed.isPlaced) {
        void find($)
        return { text: t.commandReading }
      }
      // No pane to draw in (a headless run): the words come back as the answer.
      await find($)
      const got = await read($, heard)
      const lang = await tune($)
      const all = offersFor(args, lang, got)
      if (all.length === 0) return { text: t.noWords }
      return {
        text: [
          ...(got?.intent ? [`${v.heard}: ${got.intent}`, ''] : []),
          ...KINDS.filter(k => all.some(o => o.kind === k)).flatMap(k => [
            `${v.kind[k].name}`,
            ...all.filter(o => o.kind === k).map(o => `  ${o.w}: ${o.d}${o.why ? `  (${o.why})` : ''}`),
          ]),
        ].join('\n'),
      }
    }
    if (args) {
      const ok = await add($, args)
      return { text: ok ? t.commandSaved : t.commandUsage }
    }
    await load($)
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: t.commandOpened }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input, Progress } = $.ui.resolve(e)
    const list = await read($, entries)
    const q = await read($, query)
    const sem = await read($, semantic)
    const isBusy = await read($, busy)
    const opened = await read($, open)
    const armedFor = await read($, armed)
    const n = await read($, nonce)
    const m = await read($, mode)
    const text = await read($, draft)
    const hd = await read($, heard)
    const isFinding = await read($, finding)
    const chosen = await read($, picks)
    const w = await read($, weave)
    const isWeaving = await read($, weaving)
    const isShelfOpen = await read($, shelfOpen)
    const ui = speak(m, text)

    const fresh = hd && hd.source === text ? hd : null
    const offers = offersFor(text, ui, hd)
    const isPicked = (o: Offer) => chosen.some(x => sameW(x.w, o.w))

    const bySem = sem && sem.q === q && q.trim() !== ''
    const shown: Entry[] = bySem
      ? sem.words.map(x => list.find(y => y.w === x)).filter((x): x is Entry => !!x)
      : lexical(list, q)
    const showShelf = isShelfOpen || q.trim() !== ''

    const toggle = (word: string) => async () => {
      await update($, armed, () => '')
      await update($, open, cur => (cur === word ? '' : word))
    }
    const remove = (word: string) => async () => {
      if ((await read($, armed)) !== word) {
        await update($, armed, () => word)
        return
      }
      await save($, l => l.filter(x => x.w !== word))
      await update($, armed, () => '')
      await update($, open, () => '')
      $.ui.toast(t.removed(word))
    }
    const setMode = (next: Mode) => async () => {
      await update($, mode, () => next)
      await $.store.set('mode', next)
    }

    // A section's name: small, spaced capitals in the accent color.
    const heading = (label: string) => (
      <Text color="claude" size="caption" weight="semibold">
        {label.toUpperCase()}
      </Text>
    )
    // A picked word wears the highlighter.
    const marked = (s: string) => (
      <Text color="warning" weight="bold" underline>
        {s}
      </Text>
    )

    const entry = (o: Offer) => {
      const isOn = isPicked(o)
      return (
        <Button key={`pick:${norm(o.w)}`} plain onPress={() => void togglePick($, o)}>
          <Box flexDirection="column" paddingLeft={1}>
            <Text wrap="wrap">
              <Text color={isOn ? 'warning' : 'subtle'}>{isOn ? '◆ ' : '◇ '}</Text>
              {isOn ? marked(o.w) : <Text weight="bold">{o.w}</Text>}
              {onShelf(list, o.w) && (
                <Text dimColor size="caption">
                  {'  ·  '}
                  {v.onShelf.toLowerCase()}
                </Text>
              )}
            </Text>
            <Text wrap="wrap">{o.d}</Text>
            {o.why !== '' && (
              <Text dimColor size="footnote" wrap="wrap">
                {o.why}
              </Text>
            )}
            {isOn && o.eg !== '' && (
              <Text italic size="footnote" wrap="wrap">
                {`“${o.eg}”`}
              </Text>
            )}
          </Box>
        </Button>
      )
    }

    const status = isBusy
      ? t.searchingMeaning
      : bySem
        ? t.byMeaning(shown.length)
        : q.trim()
          ? t.matches(shown.length)
          : t.words(list.length)

    return (
      <Box flexDirection="column" gap={1} paddingX={1} paddingY={1}>
        {/* ---- Masthead: what this is, and the language it works in ---- */}
        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Text dimColor size="footnote" wrap="wrap">
            {v.tagline}
          </Text>
          <Box flexDirection="row" gap={1}>
            {MODES.map(x => (
              <Button key={`mode:${x}`} plain dimColor={m !== x} onPress={setMode(x)}>
                <Text color={m === x ? 'claude' : undefined} weight={m === x ? 'bold' : 'regular'} size="footnote">
                  {x === 'auto' ? v.mode.auto : x.toUpperCase()}
                </Text>
              </Button>
            ))}
          </Box>
        </Box>

        {/* ---- 1. Spill it ---- */}
        <Box flexDirection="column" gap={1}>
          {heading(v.spill)}
          <Input
            key={`spill-${n}`}
            rows={5}
            value={text}
            placeholder={t.spillPlaceholder}
            submitLabel={v.find.toLowerCase()}
            autoFocus
            onInput={x => void update($, draft, () => x)}
            onSubmit={async x => {
              await update($, draft, () => x)
              await find($)
            }}
          />
          <Box flexDirection="row" gap={2} alignItems="center">
            {isFinding || isWeaving ? (
              <Button
                key="stop"
                variant="secondary"
                onPress={async () => {
                  stopRunning()
                  await update($, finding, () => false)
                  await update($, weaving, () => false)
                }}
              >
                {t.stop}
              </Button>
            ) : (
              <Button key="find" variant={fresh ? 'secondary' : 'primary'} onPress={() => void find($, !!fresh)}>
                {fresh ? v.more : v.find}
              </Button>
            )}
            <Button key="from-box" plain onPress={() => void fromBox($)}>
              {t.fromBox}
            </Button>
            {(text.trim() !== '' || hd) && (
              <Button key="again" plain dimColor onPress={() => void startOver($)}>
                {v.again}
              </Button>
            )}
          </Box>
          {isFinding && <Progress label={v.finding} color="claude" />}
          {text.trim() === '' && (
            <Text dimColor size="footnote" wrap="wrap">
              {`${v.spillHint} ${t.cost}`}
            </Text>
          )}
        </Box>

        {/* ---- What I heard ---- */}
        {fresh && fresh.intent !== '' && (
          <Box flexDirection="column" borderStyle="round" borderColor="subtle" paddingX={1}>
            <Text dimColor size="caption" weight="semibold">
              {v.heard.toUpperCase()}
            </Text>
            <Text italic wrap="wrap">
              {fresh.intent}
            </Text>
          </Box>
        )}

        {/* ---- 2. Your words, by what each does for the prompt ---- */}
        {offers.length > 0 && (
          <Box flexDirection="column" gap={1}>
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              {heading(v.words)}
              <Text dimColor size="footnote">
                {fresh ? t.pickHint : t.instant}
              </Text>
            </Box>
            {KINDS.filter(k => offers.some(o => o.kind === k)).map(k => (
              <Box key={`kind:${k}`} flexDirection="column">
                <Text wrap="wrap">
                  <Text weight="semibold">{v.kind[k].name}</Text>
                  <Text dimColor size="footnote">
                    {`  ${v.kind[k].does}`}
                  </Text>
                </Text>
                {offers.filter(o => o.kind === k).map(entry)}
              </Box>
            ))}
          </Box>
        )}

        {/* ---- Picked: retell it yourself, or weave ---- */}
        {chosen.length > 0 && (
          <Box flexDirection="column" gap={1} borderStyle="round" borderColor="warning" paddingX={1}>
            <Text color="warning" size="caption" weight="semibold">
              {`◆ ${v.picked(chosen.length).toUpperCase()}`}
            </Text>
            <Text wrap="wrap">
              {chosen.map((o, i) => (
                <Text>
                  {i > 0 ? '  ·  ' : ''}
                  {marks(text, [o.w]).length > 0 ? marked(`✓ ${o.w}`) : <Text weight="semibold">{o.w}</Text>}
                </Text>
              ))}
            </Text>
            <Text dimColor size="footnote" wrap="wrap">
              {t.retellHint}
            </Text>
            <Box flexDirection="row" gap={2} alignItems="center">
              <Button key="weave" variant="primary" onPress={() => void weaveIn($)}>
                {isWeaving ? v.weaving : `✦ ${v.weaveIt}`}
              </Button>
              <Button key="keep" plain onPress={() => void keep($, chosen)}>
                {v.keep}
              </Button>
            </Box>
            {isWeaving && <Progress label={v.weaving} color="warning" />}
          </Box>
        )}

        {/* ---- 3. Woven: your prompt, with your words in it ---- */}
        {w && w.text !== '' && (
          <Box flexDirection="column" gap={1} borderStyle="round" borderColor="claude" paddingX={1}>
            <Text color="claude" size="caption" weight="semibold">
              {`✦ ${v.weave.toUpperCase()}`}
            </Text>
            <Text wrap="wrap">
              {pieces(w.text, w.words).map(p => (p.isMarked ? marked(p.text) : <Text>{p.text}</Text>))}
            </Text>
            {w.isDone && w.notes.length > 0 && (
              <Box flexDirection="column">
                {w.notes.map(x => (
                  <Text dimColor size="footnote" wrap="wrap">
                    <Text color={x.used ? 'warning' : 'subtle'} weight="semibold">
                      {`${x.used ? '◆' : '◇'} ${x.w}`}
                    </Text>
                    {`  ${x.used ? t.used : t.skipped}${x.note ? ` · ${x.note}` : ''}`}
                  </Text>
                ))}
              </Box>
            )}
            {w.isDone && (
              <Box flexDirection="column" gap={1}>
                <Box flexDirection="row" gap={2} alignItems="center">
                  <Button key="to-box" variant="primary" onPress={() => void toBox($)}>
                    {t.toBox}
                  </Button>
                  <Button
                    key="copy"
                    variant="secondary"
                    onPress={async press => {
                      const r = await $.ui.copy({ text: w.text, surface: press.surface })
                      $.ui.toast(r.isCopied ? v.copied : t.cannotCopy)
                    }}
                  >
                    {v.copy}
                  </Button>
                  <Button key="keep-editing" plain onPress={() => void keepEditing($)}>
                    {t.keepEditing}
                  </Button>
                </Box>
                <Text dimColor size="footnote" wrap="wrap">
                  {t.readAloud}
                </Text>
              </Box>
            )}
          </Box>
        )}

        {/* ---- Your shelf: the words you keep ---- */}
        <Box flexDirection="column" gap={1} marginTop={1}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Button key="shelf" plain onPress={() => void update($, shelfOpen, x => !x)}>
              <Text color="claude" size="caption" weight="semibold">
                {`${v.shelf.toUpperCase()}  ${showShelf ? '▾' : '▸'}`}
              </Text>
            </Button>
            <Text color={bySem ? 'suggestion' : undefined} dimColor={!bySem} size="footnote" tabular>
              {status}
            </Text>
          </Box>
          <Input
            key="q"
            value={q}
            placeholder={t.searchPlaceholder}
            submitLabel={t.meaningLabel}
            onInput={x => void update($, query, () => x)}
            onSubmit={async x => {
              await update($, query, () => x)
              await searchByMeaning($, x)
            }}
          />
          {isBusy && <Progress label={t.searchingMeaning} color="suggestion" />}

          {list.length === 0 ? (
            <Box flexDirection="column" borderStyle="round" borderColor="subtle" paddingX={1}>
              <Text weight="semibold">{t.emptyTitle}</Text>
              <Text dimColor size="footnote" wrap="wrap">
                {t.emptyHint}
              </Text>
            </Box>
          ) : shown.length === 0 && q.trim() && !isBusy ? (
            <Box flexDirection="column" paddingX={1}>
              <Text weight="semibold" wrap="wrap">
                {bySem ? t.noMeaning(q.trim()) : t.noMatch(q.trim())}
              </Text>
              <Text dimColor size="footnote" wrap="wrap">
                {bySem ? t.noMeaningHint : t.noMatchHint}
              </Text>
            </Box>
          ) : (
            showShelf && (
              <Box flexDirection="column">
                {shown.map(x =>
                  opened === x.w ? (
                    <Box
                      key={`o:${x.w}`}
                      flexDirection="column"
                      gap={1}
                      borderStyle="round"
                      borderColor="claude"
                      paddingX={1}
                      marginY={1}
                    >
                      <Button key={`w:${x.w}`} plain onPress={toggle(x.w)}>
                        <Text color="claude" weight="bold" size="heading">
                          {x.w}
                        </Text>
                      </Button>
                      <Text wrap="wrap">{x.d}</Text>
                      <Button key={`del:${x.w}`} plain dimColor={armedFor !== x.w} onPress={remove(x.w)}>
                        <Text color={armedFor === x.w ? 'error' : undefined} size="footnote">
                          {armedFor === x.w ? t.removeArmed : t.remove}
                        </Text>
                      </Button>
                    </Box>
                  ) : (
                    <Button key={`w:${x.w}`} plain onPress={toggle(x.w)}>
                      <Text weight="semibold">{x.w}</Text>
                      <Text dimColor wrap="truncate-end">
                        {'   '}
                        {x.d}
                      </Text>
                    </Button>
                  ),
                )}
              </Box>
            )
          )}
          {showShelf && (
            <Input
              key={`add-${n}`}
              placeholder={t.addPlaceholder}
              submitLabel={t.addLabel}
              onSubmit={async x => {
                if (await add($, x)) await update($, nonce, k => k + 1)
              }}
            />
          )}
        </Box>
      </Box>
    )
  })
}
