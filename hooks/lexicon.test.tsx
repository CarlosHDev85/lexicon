import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { Entry } from '../types'
import { BANK } from './bank'
import { detect, fromBank, marks, readReading, readWoven, tongue } from './core'
import { suggestPrompt } from './playbook-suggest'
import { weavePrompt } from './playbook-weave'
import { entryOf, isSpill, lexical, merge, offersFor, onShelf, parseAdd, pieces, relabel } from './register'
import { SEED as STARTER, render } from './seed'

const PANE = {
  plugin: 'lexicon',
  component: 'Pane',
  requestId: 'lexicon',
  props: {
    title: 'Lexicon',
    isFocused: true,
    bodyColumns: 50,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const SEED = [
  { w: 'terse', d: 'using few words; brief to the point of curtness', at: 1 },
  { w: 'salient', d: 'most noticeable or important', at: 2 },
  { w: 'scaffold', d: 'a temporary structure that guides output format', at: 3 },
]

test('parseAdd splits word and definition', () => {
  expect(parseAdd('terse: few words')).toEqual(expect.objectContaining({ w: 'terse', d: 'few words' }))
  expect(parseAdd('chain of thought — step by step reasoning')?.w).toBe('chain of thought')
  expect(parseAdd('nodefinition')).toBe(null)
})

test('lexical search ranks word hits over definition hits and tolerates typos', () => {
  expect(lexical(SEED, 'sal').map(e => e.w)).toEqual(['salient'])
  expect(lexical(SEED, 'important').map(e => e.w)).toEqual(['salient'])
  expect(lexical(SEED, 'scfld').map(e => e.w)).toEqual(['scaffold'])
  expect(lexical(SEED, '').map(e => e.w)).toEqual(['salient', 'scaffold', 'terse'])
})

test('one entry holds Spanish and English words sharing a definition', () => {
  expect(parseAdd('terse / conciso: pocas palabras')?.w).toBe('terse / conciso')
  expect(parseAdd('terse, conciso: few words')?.w).toBe('terse / conciso')
  const list = [{ w: 'terse', d: 'few words', at: 1 }, { w: 'canción', d: 'a song', at: 2 }]
  // a translation with no definition joins the existing entry and keeps its definition
  const a = merge(list, parseAdd('conciso / terse:')!)
  expect(a.next.map(e => [e.w, e.d])).toEqual([['canción', 'a song'], ['conciso / terse', 'few words']])
  // two separate entries sharing words merge into one
  const b = merge(list, parseAdd('terse / cancion: brief')!)
  expect(b.next.map(e => [e.w, e.d])).toEqual([['terse / cancion / canción', 'brief']])
  // a new word with no definition is refused
  expect(merge(list, parseAdd('nuevo:')!).merged).toBe(null)
  // search finds either language, accents ignored
  const both = [{ w: 'terse / conciso', d: 'few words', at: 1 }, { w: 'canción', d: 'a song', at: 2 }]
  expect(lexical(both, 'conci').map(e => e.w)).toEqual(['terse / conciso'])
  expect(lexical(both, 'ter').map(e => e.w)).toEqual(['terse / conciso'])
  expect(lexical(both, 'cancion').map(e => e.w)).toEqual(['canción'])
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`pane searches, adds and searches by meaning on ${surface}`, async ($, on) => {
    const kv: Record<string, unknown> = { 'seeded-2': true, entries: SEED }
    on('store.get', (_, e) => ({ value: kv[e.key] }))
    on('store.set', (_, e) => {
      kv[e.key] = e.value
      return { value: undefined }
    })
    const stored = () => kv.entries
    on('command.register', () => ({ value: { command: 'lex' } }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.toast', () => ({ value: undefined }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('model.complete', () => ({
      value: { isAnswered: true, text: '[2]', usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, model: 'haiku' },
    }))

    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface })

    expect(await ui.find({ type: 'Text', text: /^3 words$/ })).toBeDefined()

    await ui.input({ key: 'q', text: 'import', kind: 'change' })
    expect(await ui.find({ type: 'Text', text: /^1 match$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'salient' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'terse' })).toBeUndefined()

    await ui.input({ key: 'q', text: 'thing that shapes the answer', kind: 'submit' })
    expect(await ui.find({ type: 'Text', text: /by meaning/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'scaffold' })).toBeDefined()

    await ui.input({ key: 'q', text: '', kind: 'change' })
    // the shelf folds away until asked for; adding lives inside it
    expect(await ui.find({ key: 'add-0' })).toBeUndefined()
    await ui.press({ key: 'shelf' })
    await ui.input({ key: 'add-0', text: 'crisp: clear and exact', kind: 'submit' })
    expect(await ui.find({ type: 'Text', text: /^4 words$/ })).toBeDefined()
    expect((stored() as { w: string }[]).map(e => e.w)).toContain('crisp')

    await ui.unmount()
  })
}

test('the 59 starter words render in each language', () => {
  expect(STARTER.length).toBe(59)
  for (const lang of ['en', 'es', 'en-es'] as const) {
    const rows = STARTER.map(s => render(s, lang))
    expect(rows.every(r => r.w.length > 0 && r.d.length > 10)).toBe(true)
    expect(new Set(rows.map(r => r.w.toLowerCase())).size).toBe(59)
  }
  const ortho = STARTER.find(s => s.en[0] === 'orthogonal')!
  expect(render(ortho, 'en').w).toBe('orthogonal')
  expect(render(ortho, 'es').w).toBe('ortogonal')
  expect(render(ortho, 'en-es')).toEqual({ w: 'orthogonal / ortogonal', d: render(ortho, 'es').d })
  // the same word in both languages is shown once
  expect(render(STARTER.find(s => s.en[0] === 'granular')!, 'en-es').w).toBe('granular')
})

const seedHooks = (on: On, kv: Record<string, unknown>) => {
  on('store.get', (_, e) => ({ value: kv[e.key] }))
  on('store.set', (_, e) => {
    kv[e.key] = e.value
    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'lex' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
}

for (const lang of ['en', 'es', 'en-es'] as const) {
  test(`a new install seeds the starter words in ${lang}`, { options: { language: lang } }, async ($, on) => {
    const kv: Record<string, unknown> = {}
    seedHooks(on, kv)
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const list = kv.entries as Entry[]
    expect(list.length).toBe(59)
    const want = { en: 'orthogonal', es: 'ortogonal', 'en-es': 'orthogonal / ortogonal' }[lang]
    expect(list.some(x => x.w === want)).toBe(true)
  })
}

test('seeding only adds: every word already there stays as it is', async ($, on) => {
  const kv: Record<string, unknown> = {
    entries: [
      { w: 'edge case', d: 'kept by me', at: 1 },
      { w: 'parsimony', d: 'mine', at: 2 },
    ],
  }
  seedHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const list = kv.entries as Entry[]
  expect(list.find(x => x.w === 'edge case')?.d).toBe('kept by me')
  expect(list.find(x => x.w === 'parsimony')?.d).toBe('mine')
  expect(list.length).toBe(60) // 2 kept + 58 new (parsimony already there)

  // a word deleted afterwards stays deleted
  kv.entries = list.filter(x => x.w !== 'orthogonal')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((kv.entries as unknown[]).length).toBe(59)
})

test('an install seeded by an earlier version keeps exactly what it has', async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-2': true, entries: [{ w: 'terse', d: 'mine', at: 1 }] }
  seedHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(kv.entries).toEqual([{ w: 'terse', d: 'mine', at: 1 }])
})

test('switching language relabels only the starter words left untouched', () => {
  const ortho = STARTER.find(s => s.en[0] === 'orthogonal')!
  const terse = STARTER.find(s => s.en[0] === 'terse')!
  const list: Entry[] = [
    { ...render(ortho, 'en'), at: 1, s: 'orthogonal' },
    { w: 'terse', d: 'edited by me', at: 2, s: 'terse' },
    { w: 'my word', d: 'mine', at: 3 },
  ]
  const next = relabel(list, 'en', 'es')
  expect(next[0]).toEqual({ ...render(ortho, 'es'), at: 1, s: 'orthogonal' })
  expect(next[1]).toEqual(list[1])
  expect(next[2]).toEqual(list[2])
  expect(render(terse, 'es').w).toBe('escueto')
})

test('a language change in the options switches the starter words, once', { options: { language: 'es' } }, async ($, on) => {
  const ortho = STARTER.find(s => s.en[0] === 'orthogonal')!
  const kv: Record<string, unknown> = {
    'seeded-3': true,
    'seed-lang': 'en',
    entries: [{ ...render(ortho, 'en'), at: 1, s: 'orthogonal' }],
  }
  seedHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((kv.entries as Entry[])[0]!.w).toBe('ortogonal')
  expect(kv['seed-lang']).toBe('es')
})

test('an English and a Spanish word that differ only by an accent both stay', () => {
  expect(merge([], parseAdd('desideratum / desiderátum: wanted, not required')!).merged?.w).toBe(
    'desideratum / desiderátum',
  )
  // the same spelling twice, case aside, is still one word
  expect(merge([], parseAdd('MECE / mece: no gaps, no overlaps')!).merged?.w).toBe('MECE')
})

test('an entry whose accent twin was dropped gets it back, once', async ($, on) => {
  const kv: Record<string, unknown> = {
    'seeded-1': true,
    'seeded-2': true,
    entries: [
      { w: 'desiderátum', d: 'my own definition', at: 1 },
      { w: 'terse', d: 'few words', at: 2 },
      { w: 'parsimony', d: 'mine', at: 3 },
    ],
  }
  on('store.get', (_, e) => ({ value: kv[e.key] }))
  on('store.set', (_, e) => {
    kv[e.key] = e.value
    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'lex' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const list = kv.entries as { w: string; d: string }[]
  expect(list.map(x => [x.w, x.d])).toEqual([
    ['desideratum / desiderátum', 'my own definition'],
    ['terse', 'few words'],
    ['parsimony', 'mine'], // no accent twin missing: untouched
  ])
})

const DICT = [
  { w: 'orthogonal / ortogonal', d: 'independent', at: 1 },
  { w: 'salient', d: 'what matters most', at: 2 },
]


// ---- The shared core: language, readers, marks, bank ----

test('auto mode tells English from Spanish, and a fixed mode is never second-guessed', () => {
  expect(detect('make me a dashboard that looks sick and does not break anything')).toBe('en')
  expect(detect('necesito una pantalla para que los clientes hagan su pedido rapido')).toBe('es')
  expect(detect('¿y esto?')).toBe('es')
  expect(detect('', 'es')).toBe('es')
  expect(tongue('en', 'necesito una pantalla para los clientes')).toBe('en')
  expect(tongue('auto', 'necesito una pantalla para los clientes')).toBe('es')
})

const READING = [
  '{"lang":"en","intent":"You want a gym dashboard with real visual punch that leaves what works alone."}',
  '{"w":"regression","kind":"bar","d":"A change that breaks something that used to work.","why":"Your \\"dont break anything\\" as one checkable word.","eg":"ship it with zero regressions"}',
  '{"w":"visual hierarchy","kind":"craft","d":"Arranging things so the eye knows what matters first.","why":"What \\"look sick\\" needs underneath.","eg":"a clear visual hierarchy: today first"}',
  '{"w":"bento grid","kind":"spark","d":"Cards of mixed sizes that fit together like a lunch box.","why":"A shape for \\"not boring\\".","eg":"lay the stats out as a bento grid"}',
].join('\n')

test('a reading is read line by line, also while it is still being written', () => {
  const whole = readReading(READING, 'es')
  expect(whole.lang).toBe('en')
  expect(whole.intent).toMatch(/^You want a gym dashboard/)
  expect(whole.offers.map(o => [o.w, o.kind, o.from])).toEqual([
    ['regression', 'bar', 'model'],
    ['visual hierarchy', 'craft', 'model'],
    ['bento grid', 'spark', 'model'],
  ])
  // cut mid-line: the unfinished word waits, the finished ones show
  const cut = readReading(READING.slice(0, READING.indexOf('"bento grid"') + 30), 'en')
  expect(cut.offers.map(o => o.w)).toEqual(['regression', 'visual hierarchy'])
  // words to skip, and repeats, are dropped; a code fence or a preamble does no harm
  const again = readReading('Here you go:\n```json\n' + READING + '\n' + READING + '\n```', 'en', ['Bento Grid'])
  expect(again.offers.map(o => o.w)).toEqual(['regression', 'visual hierarchy'])
  // one object holding the words reads too; an unknown kind falls back; a line of prose is nothing
  const one = readReading('{"lang":"es","intent":"Quieres X.","words":[{"w":"gancho","kind":"??","d":"Lo que atrapa al inicio."}]}', 'en')
  expect([one.lang, one.intent, one.offers[0]?.w, one.offers[0]?.kind]).toEqual(['es', 'Quieres X.', 'gancho', 'sharpen'])
  expect(readReading('I cannot help with that.', 'en').offers).toEqual([])
})

const WOVEN =
  '<woven>\nok so I want a dashboard for my gym app with a clear visual hierarchy, laid out as a bento grid, and zero regressions\n</woven>\n' +
  '{"w":"regression","used":true,"note":"replaces \\"dont break anything\\""}\n' +
  '{"w":"visual hierarchy","used":true,"note":"gives \\"look sick\\" a shape"}\n' +
  '{"w":"elegiac","used":false,"note":"a mood word; nothing here to mourn"}'

test('a woven prompt is read with its notes, and as far as it has come', () => {
  const w = readWoven(WOVEN)!
  expect(w.text).toMatch(/^ok so I want a dashboard.*zero regressions$/)
  expect(w.notes.map(n => [n.w, n.used])).toEqual([['regression', true], ['visual hierarchy', true], ['elegiac', false]])
  expect(readWoven('<woven>\nok so I want a dash')?.text).toBe('ok so I want a dash')
  expect(readWoven('<woven>\n')).toBe(null)
  expect(readWoven('Sure! Here is the answer to your prompt…')).toBe(null)
})

test('picked words are marked where they sit, inflected or not', () => {
  const text = 'Keep it disambiguated, with zero regressions. Usa una jerarquía visual clara.'
  const found = marks(text, ['disambiguate', 'regression', 'jerarquía visual', 'bento grid'])
  expect(found.map(m => text.slice(m.start, m.end))).toEqual(['disambiguated', 'regressions', 'jerarquía visual'])
  // Spanish verbs and plurals inside a term, accents or none
  const es = 'quiero que refactorices esto y busques variables de confusion'
  expect(marks(es, ['refactorizar', 'variable de confusión']).map(m => es.slice(m.start, m.end))).toEqual([
    'refactorices',
    'variables de confusion',
  ])
  // a word inside another word is not a hit
  expect(marks('the hooked crowd', ['hook']).length).toBe(1)
  expect(marks('unhook it', ['hook'])).toEqual([])
  expect(pieces('zero regressions here', ['regression'])).toEqual([
    { text: 'zero ', isMarked: false },
    { text: 'regressions', isMarked: true },
    { text: ' here', isMarked: false },
  ])
})

test('the bank is whole: every word in both languages, a kind and cues', () => {
  expect(BANK.length).toBeGreaterThan(250)
  const kinds = new Set(['sharpen', 'craft', 'bar', 'spark'])
  for (const b of BANK) {
    expect([...b.en, ...b.es].every(s => s.length > 0)).toBe(true)
    expect(kinds.has(b.k)).toBe(true)
    expect(b.cues.length).toBeGreaterThan(2)
  }
  expect(new Set(BANK.map(b => b.en[0].toLowerCase())).size).toBe(BANK.length)
  // the 59 starter words are all in it
  for (const s of STARTER) expect(BANK.some(b => b.en[0] === s.en[0])).toBe(true)
})

test('the bank hears what a rough prompt hints at, in either language, with no model', () => {
  const en = fromBank(BANK, 'it should look sick, make it fast and dont break anything that already works', 'en')
  expect(en.map(o => o.w)).toContain('regression')
  expect(en.every(o => o.from === 'bank' && o.d.length > 0)).toBe(true)
  const es = fromBank(BANK, 'quiero un guion que enganche en los primeros segundos y no parezca anuncio', 'es')
  expect(es.map(o => o.w)).toContain('gancho')
  // a word the prompt already uses, or one to skip, is not offered; nothing to go on, nothing offered
  expect(fromBank(BANK, 'no regression please, dont break anything that already works', 'en').map(o => o.w)).not.toContain('regression')
  expect(fromBank(BANK, 'dont break anything that already works', 'en', ['Regression']).map(o => o.w)).not.toContain('regression')
  expect(fromBank(BANK, 'make the app better', 'en')).toEqual([])
})

test('the playbooks carry the spill, the language and the words', () => {
  const s = suggestPrompt({ prompt: 'make it look sick', lang: 'auto', count: 6, skip: ['bento grid'] })
  expect(s).toContain('make it look sick')
  expect(s).toContain('bento grid')
  expect(s).toContain('6')
  expect(suggestPrompt({ prompt: 'x', lang: 'es' })).not.toBe(suggestPrompt({ prompt: 'x', lang: 'en' }))
  const w = weavePrompt({ prompt: 'make it look sick', words: [{ w: 'art direction', d: 'a chosen look' }], lang: 'en' })
  expect(w).toContain('make it look sick')
  expect(w).toContain('art direction')
  expect(w).toContain('a chosen look')
  expect(w).toContain('<woven>')
})

test('a picked word becomes a shelf entry once, and /lex tells a spill from a word', () => {
  const o = { w: 'regression', kind: 'bar', d: 'A change that breaks something that used to work', why: '', eg: 'zero regressions', from: 'model' } as const
  expect(entryOf(o, 'E.g.', 5)).toEqual({ w: 'regression', d: 'A change that breaks something that used to work. E.g. "zero regressions"', at: 5 })
  expect(onShelf([{ w: 'Regression / regresión', d: 'x', at: 1 }], 'regresion')).toBe(true)
  expect(onShelf(SEED, 'regression')).toBe(false)
  expect(isSpill('terse: few words')).toBe(false)
  expect(isSpill('make me a dashboard that looks sick')).toBe(true)
  expect(isSpill('ok so I want a dashboard thing for my gym app: it should look sick')).toBe(true)
})

test('offers are Claude’s words for this very text first, then the bank’s, each once', () => {
  const text = 'make it fast and dont break anything that already works'
  const heard = { source: text, lang: 'en', intent: 'x', isDone: true, offers: readReading(READING, 'en').offers } as const
  const all = offersFor(text, 'en', heard)
  expect(all.slice(0, 3).map(o => o.from)).toEqual(['model', 'model', 'model'])
  expect(all.filter(o => o.w === 'regression').length).toBe(1)
  // once the text changes, the reading is for another text: only the bank answers
  expect(offersFor(text + ' please', 'en', heard).every(o => o.from === 'bank')).toBe(true)
})

// ---- The pane: spill → words → pick → weave → out ----

// The test environment has timers; the mod's own does not need them.
declare const setTimeout: (f: () => void, ms: number) => unknown

const SPILL = 'ok so I want like a dashboard thing for my gym app, it should look sick, and dont break anything that already works'
const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

const flowHooks = (on: On, kv: Record<string, unknown>) => {
  const seen = { asked: [] as { model: string; prompt: string }[], toasts: [] as string[], box: '', copied: '' }
  seedHooks(on, kv)
  on('ui.toast', (_, e) => {
    seen.toasts.push(e.text)
    return { value: undefined }
  })
  on('prompt.read', () => ({ value: { text: seen.box, cursor: 0 } }))
  on('prompt.fill', (_, e) => {
    seen.box = e.text
    return { isFilled: true, text: seen.box, cursor: 0 }
  })
  on('ui.copy', (_, e) => {
    seen.copied = e.text
    return { value: { isCopied: true } }
  })
  on('model.complete', (_, e) => {
    const prompt = typeof e.prompt === 'string' ? e.prompt : JSON.stringify(e.prompt)
    seen.asked.push({ model: e.model, prompt })
    const isWeave = prompt.includes('<woven>')
    return { value: { isAnswered: true, text: isWeave ? WOVEN : READING, usage, model: e.model } }
  })
  return seen
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`spill, find words, pick, weave, keep and send on ${surface}`, async ($, on) => {
    const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: SEED }
    const seen = flowHooks(on, kv)
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface })

    // 1. Spill: bank words show while typing, and nobody was asked
    expect(await ui.find({ type: 'Text', text: 'SPILL IT' })).toBeDefined()
    await ui.input({ key: 'spill-0', text: SPILL, kind: 'change' })
    expect(await ui.find({ key: 'pick:regression' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Off the shelf, while you type' })).toBeDefined()
    expect(seen.asked.length).toBe(0)

    // 2. Find my words: the cheap model reads the spill itself
    await ui.press({ key: 'find' })
    expect(seen.asked.length).toBe(1)
    expect(seen.asked[0]!.model).toBe('haiku')
    expect(seen.asked[0]!.prompt).toContain(SPILL)
    expect(await ui.find({ type: 'Text', text: /^You want a gym dashboard/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Raise the bar' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Terms of the craft' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Open it up' })).toBeDefined()
    expect(await ui.find({ key: 'pick:bento grid' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Arranging things so the eye knows what matters first.' })).toBeDefined()

    // 3. Pick two; the tray counts them and offers the weave
    expect(await ui.find({ key: 'weave' })).toBeUndefined()
    await ui.press({ key: 'pick:regression' })
    await ui.press({ key: 'pick:visual hierarchy' })
    await ui.press({ key: 'pick:bento grid' })
    await ui.press({ key: 'pick:bento grid' }) // changed my mind
    expect(await ui.find({ type: 'Text', text: '◆ 2 PICKED' })).toBeDefined()

    // 4. Weave: the careful model gets the spill and the picked words with their definitions
    await ui.press({ key: 'weave' })
    expect(seen.asked.length).toBe(2)
    expect(seen.asked[1]!.model).toBe('haiku')
    expect(seen.asked[1]!.prompt).toContain(SPILL)
    expect(seen.asked[1]!.prompt).toContain('visual hierarchy')
    expect(seen.asked[1]!.prompt).toContain('A change that breaks something that used to work.')
    expect(seen.asked[1]!.prompt).not.toContain('bento grid: ')
    expect(await ui.find({ type: 'Text', text: '✦ WOVEN' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'regressions' })).toBeDefined() // marked in the text
    expect(await ui.find({ type: 'Text', text: /left out · a mood word/ })).toBeDefined()

    // the picked words are on the shelf now, once
    const shelf = kv.entries as Entry[]
    expect(shelf.map(x => x.w)).toEqual(['terse', 'salient', 'scaffold', 'regression', 'visual hierarchy'])
    expect(shelf[3]!.d).toBe('A change that breaks something that used to work. E.g. "ship it with zero regressions"')
    expect(seen.toasts).toContain('Kept 2 new words')
    expect(await ui.find({ type: 'Text', text: /on your shelf/ })).toBeDefined() // and the entries say so

    // 5. Out: copy it, or put it in the message box
    await ui.press({ key: 'copy' })
    expect(seen.copied).toMatch(/^ok so I want a dashboard.*zero regressions$/)
    expect(seen.toasts).toContain('Copied')
    await ui.press({ key: 'to-box' })
    expect(seen.box).toBe(seen.copied)

    // Keep editing: the woven prompt becomes the spill, for another round
    await ui.press({ key: 'keep-editing' })
    expect(await ui.find({ key: 'to-box' })).toBeUndefined()
    expect(await ui.find({ key: 'spill-1', text: seen.copied })).toBeDefined()
    await ui.unmount()
  })
}

test('retelling: picked words light up as you use them, and Keep saves without weaving', async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: SEED }
  const seen = flowHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.input({ key: 'spill-0', text: SPILL, kind: 'submit' }) // Enter finds words too
  await ui.press({ key: 'pick:regression' })
  expect(await ui.find({ type: 'Text', text: '✓ regression' })).toBeUndefined()
  await ui.input({ key: 'spill-0', text: 'a gym dashboard with a strong look and zero regressions', kind: 'change' })
  expect(await ui.find({ type: 'Text', text: '✓ regression' })).toBeDefined()
  // the reading was of the old text: what I heard steps back, the pick stays
  expect(await ui.find({ type: 'Text', text: /^You want a gym dashboard/ })).toBeUndefined()
  await ui.press({ key: 'keep' })
  expect((kv.entries as Entry[]).map(x => x.w)).toContain('regression')
  await ui.press({ key: 'keep' })
  expect(seen.toasts.at(-1)).toBe('Already on your shelf')
  expect(seen.asked.length).toBe(1) // retelling asked Claude nothing more
  await ui.unmount()
})

test('More words asks for other words than the ones on screen', async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: SEED }
  const seen = flowHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.input({ key: 'spill-0', text: SPILL, kind: 'submit' })
  expect(await ui.find({ key: 'find', text: 'More words' })).toBeDefined()
  await ui.press({ key: 'find' })
  expect(seen.asked.length).toBe(2)
  expect(seen.asked[1]!.prompt).toContain('visual hierarchy')
  expect(seen.asked[1]!.prompt).toContain('bento grid')
  // the same three came back: none is shown twice
  expect((await ui.findAll({ key: 'pick:bento grid' })).length).toBe(1)
  await ui.unmount()
})

test('when Claude cannot answer, the pane says so and keeps the bank words', async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: SEED }
  const toasts: string[] = []
  seedHooks(on, kv)
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('model.complete', () => ({ value: { isAnswered: false, reason: 'api-error', status: 529, error: 'overloaded', usage } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'find' })
  expect(toasts.at(-1)).toBe('Spill something first')
  await ui.input({ key: 'spill-0', text: SPILL, kind: 'submit' })
  expect(toasts.at(-1)).toMatch(/^Couldn’t find words: /)
  expect(await ui.find({ key: 'pick:regression' })).toBeDefined()
  expect(await ui.find({ key: 'find', text: 'Find my words' })).toBeDefined()
  await ui.unmount()
})

test('/lex with a sentence is a spill; with word: definition it adds', async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: SEED }
  const seen = flowHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const said = await $.command.run({ command: 'lex', args: SPILL } as never)
  expect(said).toEqual(expect.objectContaining({ text: 'Lexicon is finding words for that.' }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // the command answers at once; the reading lands a moment later
  for (let i = 0; i < 100 && !(await ui.find({ type: 'Text', text: /^You want a gym dashboard/ })); i++) await new Promise<void>(r => setTimeout(() => r(), 5))
  expect(await ui.find({ type: 'Text', text: /^You want a gym dashboard/ })).toBeDefined()
  expect(seen.asked.length).toBe(1)
  await $.command.run({ command: 'lex', args: 'crisp: clear and exact' } as never)
  expect((kv.entries as Entry[]).map(x => x.w)).toContain('crisp')
  await ui.unmount()
})

// ---- Languages: English, Spanish, and the one you type in ----

for (const [option, want] of [
  ['en', { spill: 'SPILL IT', find: 'Find my words', count: '3 words', none: 'Nothing matches “zzqx”' }],
  ['es', { spill: 'SUÉLTALO', find: 'Busca mis palabras', count: '3 palabras', none: 'Nada coincide con “zzqx”' }],
  ['en-es', { spill: 'SUÉLTALO', find: 'Busca mis palabras', count: '3 palabras', none: 'Nada coincide con “zzqx”' }],
  ['auto', { spill: 'SPILL IT', find: 'Find my words', count: '3 words', none: 'Nothing matches “zzqx”' }],
] as const) {
  test(`the pane speaks the language option (${option})`, { options: { language: option } }, async ($, on) => {
    const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: SEED }
    seedHooks(on, kv)
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: want.spill })).toBeDefined()
    expect(await ui.find({ key: 'find', text: want.find })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: want.count })).toBeDefined()
    await ui.input({ key: 'q', text: 'zzqx', kind: 'change' })
    expect(await ui.find({ type: 'Text', text: want.none })).toBeDefined()
    await ui.unmount()
  })
}

test('auto follows the language you type in, for the pane, the bank and the playbook', { options: { language: 'auto' } }, async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: SEED }
  const seen = flowHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ key: 'find', text: 'Find my words' })).toBeDefined()
  await ui.input({ key: 'spill-0', text: 'quiero un guion para un video que enganche en los primeros segundos y que no parezca anuncio', kind: 'change' })
  expect(await ui.find({ key: 'find', text: 'Busca mis palabras' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'SUÉLTALO' })).toBeDefined()
  expect(await ui.find({ key: 'pick:gancho' })).toBeDefined()
  await ui.press({ key: 'find' })
  expect(seen.asked[0]!.prompt).toBe(
    suggestPrompt({ prompt: 'quiero un guion para un video que enganche en los primeros segundos y que no parezca anuncio', lang: 'auto', count: 12, skip: [] }),
  )
  await ui.unmount()
})

test('the language picked in the pane sticks, until the option itself changes', { options: { language: 'en' } }, async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: SEED }
  seedHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'mode:es' })
  expect(await ui.find({ key: 'find', text: 'Busca mis palabras' })).toBeDefined()
  expect(kv.mode).toBe('es')
  await ui.unmount()
  // next session, same option: Spanish still
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ key: 'find', text: 'Busca mis palabras' })).toBeDefined()
  await ui.unmount()
  // had the option been another when the pick was made, the option would win
  kv['mode-option'] = 'auto'
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ key: 'find', text: 'Find my words' })).toBeDefined()
  await ui.unmount()
})

test('an empty shelf says so and how to fill it', async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-2': true, entries: [] }
  seedHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Your shelf is empty' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^0 words$/ })).toBeDefined()
  await ui.unmount()
})
