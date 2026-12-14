import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { Entry } from '../types'
import { applyTo, lexical, marksFor, merge, parseAdd, parseImproved, parseSuggestions, relabel } from './register'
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

test('suggestions must point at real draft text and real dictionary words', () => {
  const draft = 'haz el cambio, el logging no tiene nada que ver con esto'
  const reply = `Sure: [
    {"phrase": "no tiene nada que ver con esto", "word": "ortogonal", "replacement": "es ortogonal a esto", "why": "más preciso"},
    {"phrase": "not in the draft", "word": "salient", "replacement": "x", "why": "y"},
    {"phrase": "haz el cambio", "word": "made-up", "replacement": "x", "why": "y"},
    {"phrase": "no tiene nada que ver con esto", "word": "orthogonal", "replacement": "dup", "why": "dup"}
  ]`
  const items = parseSuggestions(reply, draft, DICT)
  expect(items.map(i => i.word)).toEqual(['ortogonal'])
  expect(applyTo(draft, items[0]!)).toBe('haz el cambio, el logging es ortogonal a esto')
  expect(applyTo('otro texto', items[0]!)).toBe(null)
  expect(parseSuggestions('not json', draft, DICT)).toEqual([])
  const marks = marksFor(draft, items)
  expect(marks[0]).toEqual(expect.objectContaining({ start: 26, end: 56, underline: true }))
  expect(marks[1]).toEqual(expect.objectContaining({ start: 56, virtualText: ' →ortogonal' }))
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`review marks the draft and applies a suggestion on ${surface}`, async ($, on) => {
    let draft = 'el logging no tiene nada que ver, y dime lo más importante'
    const painted: unknown[] = []
    const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: DICT }
    on('store.get', (_, e) => ({ value: kv[e.key] }))
    on('store.set', (_, e) => {
      kv[e.key] = e.value
      return { value: undefined }
    })
    on('command.register', () => ({ value: { command: 'lex' } }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.toast', () => ({ value: undefined }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('prompt.read', () => ({ value: { text: draft, cursor: draft.length } }))
    on('prompt.paint', (_, e) => {
      painted.push(e.decorations)
      return { value: { isPainted: true, text: draft, cursor: 0 } }
    })
    on('prompt.fill', (_, e) => {
      draft = e.text
      return { isFilled: true, text: draft, cursor: 0 }
    })
    on('model.complete', () => ({
      value: {
        isAnswered: true,
        text: JSON.stringify([
          { phrase: 'no tiene nada que ver', word: 'ortogonal', replacement: 'es ortogonal', why: 'preciso' },
          { phrase: 'lo más importante', word: 'salient', replacement: 'lo salient', why: 'una palabra' },
        ]),
        usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        model: 'haiku',
      },
    }))

    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'review' })

    expect(await ui.find({ type: 'Text', text: 'ortogonal' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'salient' })).toBeDefined()
    expect((painted.at(-1) as unknown[]).length).toBe(4) // 2 underlines + 2 hints

    await ui.press({ key: 'use:0:no tiene nada que ver' })
    expect(draft).toBe('el logging es ortogonal, y dime lo más importante')
    expect((painted.at(-1) as unknown[]).length).toBe(2) // the other one stays marked

    expect(await ui.find({ key: 'apply-all' })).toBeUndefined() // hidden with one left
    await ui.press({ key: 'use:0:lo más importante' })
    expect(draft).toBe('el logging es ortogonal, y dime lo salient')
    expect(await ui.find({ key: 'close-review' })).toBeUndefined() // review done
    await ui.unmount()
  })
}

test('an improved prompt keeps only words really in the dictionary', () => {
  const reply = 'Here: {"improved": "El logging es ortogonal a esto.", "used": [{"word": "ortogonal", "why": "más preciso"}, {"word": "made-up", "why": "x"}]}'
  const r = parseImproved(reply, 'el logging no tiene que ver', DICT)
  expect(r?.text).toBe('El logging es ortogonal a esto.')
  expect(r?.used.map(u => u.word)).toEqual(['ortogonal'])
  expect(parseImproved('no json at all', 'x', DICT)).toBe(null)
  expect(parseImproved('{"improved": "  "}', 'x', DICT)).toBe(null)
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a pasted prompt is improved and put in the message box on ${surface}`, async ($, on) => {
    let draft = ''
    let asked = ''
    const kv: Record<string, unknown> = { 'seeded-2': true, 'fixed-accents-1': true, entries: DICT }
    on('store.get', (_, e) => ({ value: kv[e.key] }))
    on('store.set', (_, e) => {
      kv[e.key] = e.value
      return { value: undefined }
    })
    on('command.register', () => ({ value: { command: 'lex' } }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.toast', () => ({ value: undefined }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('prompt.fill', (_, e) => {
      draft = e.text
      return { isFilled: true, text: draft, cursor: 0 }
    })
    on('model.complete', (_, e) => {
      asked = typeof e.prompt === 'string' ? e.prompt : JSON.stringify(e.prompt)
      return {
        value: {
          isAnswered: true,
          text: JSON.stringify({
            improved: 'Cambia X; el logging es ortogonal, no lo toques.',
            used: [{ word: 'ortogonal', why: 'independiente, en una palabra' }],
          }),
          usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
          model: 'sonnet',
        },
      }
    })

    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.input({ key: 'paste-0', text: 'cambia X, el logging no tiene nada que ver, no lo toques', kind: 'submit' })

    expect(asked).toContain('cambia X, el logging no tiene nada que ver')
    expect(asked).toContain('orthogonal / ortogonal')
    expect(await ui.find({ type: 'Text', text: 'Cambia X; el logging es ortogonal, no lo toques.' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /independiente/ })).toBeDefined()

    await ui.press({ key: 'use-improved' })
    expect(draft).toBe('Cambia X; el logging es ortogonal, no lo toques.')

    await ui.press({ key: 'close-improved' })
    expect(await ui.find({ key: 'use-improved' })).toBeUndefined()
    expect(await ui.find({ key: 'paste-1' })).toBeDefined() // a fresh, empty paste field
    await ui.unmount()
  })
}

for (const [lang, want] of [
  ['en', { count: '3 words', review: 'Review my draft', none: 'Nothing matches “zzqx”' }],
  ['es', { count: '3 palabras', review: 'Revisar mi borrador', none: 'Nada coincide con “zzqx”' }],
  ['en-es', { count: '3 palabras', review: 'Revisar mi borrador', none: 'Nada coincide con “zzqx”' }],
] as const) {
  test(`the pane speaks the language option (${lang}) and says when nothing matches`, { options: { language: lang } }, async ($, on) => {
    const kv: Record<string, unknown> = { 'seeded-3': true, 'seed-lang': lang, 'fixed-accents-1': true, entries: SEED }
    seedHooks(on, kv)
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: want.count })).toBeDefined()
    expect(await ui.find({ key: 'review', text: want.review })).toBeDefined()
    await ui.input({ key: 'q', text: 'zzqx', kind: 'change' })
    expect(await ui.find({ type: 'Text', text: want.none })).toBeDefined()
    await ui.unmount()
  })
}

test('an empty dictionary says so and how to add a word', async ($, on) => {
  const kv: Record<string, unknown> = { 'seeded-3': true, 'seed-lang': 'en', 'fixed-accents-1': true, entries: [] }
  seedHooks(on, kv)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'Your dictionary is empty' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^0 words$/ })).toBeDefined()
  await ui.unmount()
})
