// Lexicon, the artifact: spill a rough prompt, pick from the words offered,
// then retell it or have the picked words woven in. The reading and weaving
// prompts, the readers of the model's replies, the word bank and the shared
// labels all come from ../../hooks, the same modules the Claude Code mod uses.

import { BANK } from '../../hooks/bank'
import { KINDS, fromBank, marks, norm, readReading, readWoven, tongue } from '../../hooks/core'
import type { Kind, Mode, Note, Offer, Tongue } from '../../hooks/core'
import { suggestPrompt } from '../../hooks/playbook-suggest'
import { weavePrompt } from '../../hooks/playbook-weave'
import { SEED, render as seedEntry } from '../../hooks/seed'
import { voice } from '../../hooks/voice'
import { strings } from './strings'

// Which model family answers each call. Reading is short structured work;
// weaving has to keep a person's voice.
const SUGGEST_TIER = 'quick'
const WEAVE_TIER = 'default'
const FIRST_COUNT = 12
const MORE_COUNT = 6
const SHELF_KEY = 'lexicon.shelf.v1'

type Kept = { w: string; d: string; kind: Kind; eg: string; lang: Tongue; at: number }
type WovenView = { text: string; notes: Note[]; words: string[]; done: boolean }
type SampleFn = (
  input: string,
  opts: { modelTier?: string; signal?: AbortSignal; onText?: (u: { text: string }) => void },
) => Promise<{ text: string; truncated: boolean }>
type Dictation = {
  start(): Promise<unknown>
  stop(): Promise<unknown>
  onPartial(fn: (u: { text: string }) => void): void
  onFinal(fn: (u: { text: string }) => void): void
  onState(fn: (u: { state: string }) => void): void
}

const S = {
  mode: 'auto' as Mode,
  draft: '',
  isExample: true,
  heardLang: null as Tongue | null,
  lastLang: 'en' as Tongue,
  intent: '',
  model: [] as Offer[], // what Claude offered for this prompt
  bank: [] as Offer[], // what the house bank recognises in it
  picks: [] as Offer[],
  readDraft: '', // the draft Claude last read
  busy: '' as '' | 'read' | 'weave',
  woven: null as WovenView | null,
  note: '',
  canRetry: null as null | (() => void),
  keptNote: '',
  claude: 'wait' as 'wait' | 'on' | 'off',
  offReason: '' as '' | 'absent' | 'refused',
  shelf: [] as Kept[],
  shelfOpen: false,
  aloud: false,
  listening: false,
  ghost: '',
  copied: false,
}

const seen = new Set<string>() // entries already drawn once: only new ones animate in
let ctl: AbortController | null = null
let dict: Dictation | null = null
let bankTimer = 0

const claude = (window as unknown as { claude?: { use(n: string): Promise<unknown>; hot?: any } }).claude
const samplePromise: Promise<SampleFn | null> = claude
  ? claude.use('sample').then(s => (s as SampleFn) ?? null, () => null)
  : Promise.resolve(null)

// ---- small helpers ----

type Attrs = Record<string, string | number | boolean | null | undefined | ((e: any) => void)>
const h = (tag: string, attrs: Attrs = {}, ...kids: (Node | string | null | false | undefined)[]) => {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue
    if (typeof v === 'function') el.addEventListener(k.slice(2), v)
    else if (k === 'class') el.className = String(v)
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  for (const kid of kids) if (kid) el.append(kid)
  return el
}
const $ = (id: string) => document.getElementById(id)!
const key = (w: string) => norm(w)

// The language the page speaks: the chosen one, or in auto the draft's own.
const lang = (): Tongue => {
  if (S.mode !== 'auto') return S.mode
  const l = S.heardLang && S.draft === S.readDraft ? S.heardLang : tongue('auto', S.draft, S.lastLang)
  S.lastLang = l
  return l
}

// A text with the given words wrapped in <mark>, as nodes (never as HTML).
const marked = (text: string, words: readonly string[]) => {
  const frag = document.createDocumentFragment()
  let at = 0
  for (const m of marks(text, words)) {
    if (m.start > at) frag.append(text.slice(at, m.start))
    frag.append(h('mark', {}, text.slice(m.start, m.end)))
    at = m.end
  }
  if (at < text.length) frag.append(text.slice(at))
  return frag
}

const loadShelf = (): Kept[] => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SHELF_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter(x => x && typeof x.w === 'string' && typeof x.d === 'string') : []
  } catch {
    return []
  }
}
const saveShelf = () => {
  try {
    localStorage.setItem(SHELF_KEY, JSON.stringify(S.shelf))
  } catch {
    /* no storage here: the shelf lasts for this visit */
  }
}
const onShelf = (w: string) => S.shelf.some(x => key(x.w) === key(w))

// Keeps words on the shelf; answers how many were new.
const keep = (offers: readonly Offer[]) => {
  let n = 0
  for (const o of offers) {
    if (onShelf(o.w)) continue
    S.shelf.unshift({ w: o.w, d: o.d, kind: o.kind, eg: o.eg, lang: lang(), at: Date.now() })
    n++
  }
  if (n) {
    saveShelf()
    bump()
  }
  return n
}

// Every word on the page: Claude's first, then the house's, then any picked
// word the draft has since moved away from. One entry per word.
const offers = (): Offer[] => {
  const out: Offer[] = []
  const has = new Set<string>()
  for (const o of [...S.model, ...S.bank, ...S.picks]) {
    if (has.has(key(o.w))) continue
    has.add(key(o.w))
    out.push(o)
  }
  return out
}
const isPicked = (w: string) => S.picks.some(p => key(p.w) === key(w))

const refreshBank = () => {
  S.bank = S.draft.trim() ? fromBank(BANK, S.draft, lang(), S.model.map(o => o.w), 6) : []
}

// ---- actions ----

const failCopy = (code: string) => {
  const s = strings(lang())
  if (code === 'rate_limited') return s.errRate
  if (code === 'session_expired') return s.errSession
  if (code === 'refused') return s.errRefused
  if (code === 'empty_completion') return s.errEmpty
  if (code === 'invalid_request' || code === 'prompt_too_large') return s.truncated
  return s.errUpstream
}
const OFF = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']

// One failed call: what to say, and whether Claude is gone for this view.
const failed = (e: { code?: string }, retry: () => void) => {
  const code = e?.code ?? 'upstream_error'
  if (code === 'cancelled') return
  if (OFF.includes(code)) {
    S.claude = 'off'
    S.offReason = 'refused'
    return
  }
  S.note = failCopy(code)
  S.canRetry = code === 'upstream_error' || !e?.code ? retry : null
}

async function find(more: boolean) {
  if (S.busy || !S.draft.trim()) return
  const sample = await samplePromise
  if (!sample) return
  const draft = S.draft
  const fallback = lang()
  const base = more ? S.model.slice() : []
  const skip = more ? offers().map(o => o.w) : []
  const intentWas = more ? S.intent : ''
  ctl = new AbortController()
  S.busy = 'read'
  S.note = ''
  S.canRetry = null
  S.isExample = false
  if (!more) {
    S.intent = ''
    S.model = []
  }
  S.readDraft = draft
  const apply = (text: string) => {
    const r = readReading(text, fallback, skip)
    S.intent = intentWas || r.intent
    if (S.mode === 'auto') S.heardLang = r.lang
    S.model = [...base, ...r.offers]
    refreshBank()
    paint()
  }
  paint()
  try {
    const r = await sample(
      suggestPrompt({ prompt: draft, lang: S.mode, count: more ? MORE_COUNT : FIRST_COUNT, skip }),
      { modelTier: SUGGEST_TIER, signal: ctl.signal, onText: u => apply(u.text) },
    )
    apply(r.text)
    if (S.model.length === base.length) S.note = strings(lang()).unreadable
    else if (r.truncated) S.note = strings(lang()).truncated
  } catch (e) {
    const err = e as { code?: string }
    // A refusal withdraws what streamed; anything else keeps it.
    if (err?.code === 'refused') {
      S.model = base
      S.intent = intentWas
    }
    failed(err, () => void find(more))
  } finally {
    S.busy = ''
    ctl = null
    refreshBank()
    paint()
  }
}

async function weave() {
  if (S.busy || !S.picks.length || !S.draft.trim()) return
  const sample = await samplePromise
  if (!sample) return
  const words = S.picks.map(o => ({ w: o.w, d: o.d }))
  const names = words.map(x => x.w)
  // Weaving a word in means it is yours now: it goes on the shelf.
  const n = keep(S.picks)
  const v = voice(lang()) as unknown as { kept?: (n: number) => string }
  S.keptNote = n ? (v.kept ?? strings(lang()).kept)(n) : ''
  ctl = new AbortController()
  S.busy = 'weave'
  S.note = ''
  S.canRetry = null
  S.isExample = false
  S.woven = { text: '', notes: [], words: names, done: false }
  paint()
  $('woven').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })
  const apply = (text: string, done: boolean) => {
    const w = readWoven(text)
    if (w) S.woven = { ...w, words: names, done }
    paintWoven()
  }
  try {
    const r = await sample(weavePrompt({ prompt: S.draft, words, lang: S.mode }), {
      modelTier: WEAVE_TIER,
      signal: ctl.signal,
      onText: u => apply(u.text, false),
    })
    apply(r.text, true)
    if (!S.woven?.text) {
      S.woven = null
      S.note = strings(lang()).unreadable
    } else if (r.truncated) S.note = strings(lang()).truncated
  } catch (e) {
    const err = e as { code?: string }
    if (err?.code === 'refused' || !S.woven?.text) S.woven = null
    else S.woven = { ...S.woven, done: true }
    failed(err, () => void weave())
  } finally {
    S.busy = ''
    ctl = null
    paint()
  }
}

const stop = () => ctl?.abort()

const togglePick = (o: Offer) => {
  if (isPicked(o.w)) S.picks = S.picks.filter(p => key(p.w) !== key(o.w))
  else S.picks = [...S.picks, { ...o }]
  paint()
}

const setDraft = (text: string) => {
  S.draft = text
  const ta = $('draft') as HTMLTextAreaElement
  if (ta.value !== text) ta.value = text
  grow()
}

const setMode = (m: Mode) => {
  S.mode = m
  S.heardLang = null
  if (S.isExample) setDraft(strings(m === 'auto' ? 'en' : m).example)
  refreshBank()
  paint()
}

const startOver = () => {
  stop()
  S.intent = ''
  S.model = []
  S.picks = []
  S.woven = null
  S.note = ''
  S.keptNote = ''
  S.canRetry = null
  S.readDraft = ''
  S.heardLang = null
  S.isExample = false
  setDraft('')
  refreshBank()
  paint()
  $('draft').focus()
}

const keepEditing = () => {
  if (!S.woven) return
  setDraft(S.woven.text)
  S.woven = null
  S.keptNote = ''
  refreshBank()
  paint()
  $('draft').focus()
}

const copy = (e: Event) => {
  const text = S.woven?.text
  if (!text) return
  const done = () => {
    S.copied = true
    paintWoven()
    setTimeout(() => {
      S.copied = false
      paintWoven()
    }, 1600)
  }
  const refused = () => {
    // Select the text so the person's own copy shortcut takes it.
    const range = document.createRange()
    range.selectNodeContents($('woven-text'))
    const sel = getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
    S.note = strings(lang()).copyFallback
    paintStatus()
  }
  void e
  try {
    navigator.clipboard.writeText(text).then(done, refused)
  } catch {
    refused()
  }
}

const mic = () => {
  if (!dict) return
  if (S.listening) {
    dict.stop().catch(() => undefined)
    return
  }
  // Straight from the click, nothing awaited first.
  dict.start().catch((e: { code?: string }) => {
    if (e?.code === 'not_granted') {
      dict = null
      paintActions()
    }
  })
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const bump = () => {
  const b = document.getElementById('shelf-btn')
  if (!b || calm()) return
  b.classList.remove('bump')
  void b.offsetWidth
  b.classList.add('bump')
}
const grow = () => {
  const ta = $('draft') as HTMLTextAreaElement
  ta.style.height = 'auto'
  ta.style.height = ta.scrollHeight + 2 + 'px'
}

// ---- drawing ----

function mount() {
  const app = $('app')
  app.append(
    h(
      'claude-header',
      { class: 'top' },
      h('div', { class: 'brand' }, h('h1', { class: 'wordmark' }, 'Lexicon'), h('p', { class: 'tagline', id: 'tagline' })),
      h('div', { class: 'tools' }, h('div', { class: 'modes', id: 'modes', role: 'radiogroup' }), h('span', { id: 'shelf-slot' })),
    ),
    h(
      'main',
      { class: 'spread' },
      h(
        'section',
        { class: 'left', 'aria-labelledby': 'spill-h' },
        h('div', { class: 'label-row' }, h('h2', { class: 'label', id: 'spill-h' }), h('p', { class: 'example', id: 'example' })),
        h(
          'div',
          { class: 'sheet manuscript' },
          h('textarea', {
            id: 'draft',
            rows: 5,
            spellcheck: 'false',
            'aria-labelledby': 'spill-h',
            oninput: () => {
              const ta = $('draft') as HTMLTextAreaElement
              S.draft = ta.value
              S.isExample = false
              grow()
              paintMargin()
              paintActions()
              paintLabels()
              clearTimeout(bankTimer)
              bankTimer = window.setTimeout(() => {
                refreshBank()
                paint()
              }, 220)
            },
            onfocus: () => {
              if (S.isExample) ($('draft') as HTMLTextAreaElement).select()
            },
            onkeydown: (e: KeyboardEvent) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void find(S.draft === S.readDraft && S.model.length > 0)
              }
            },
          }),
          h('p', { class: 'ghost', id: 'ghost', 'aria-live': 'polite' }),
        ),
        h('div', { class: 'actions', id: 'actions' }),
        h('p', { class: 'status', id: 'status', role: 'status' }),
        h('section', { class: 'woven', id: 'woven', 'aria-live': 'polite' }),
        h('section', { class: 'margin', id: 'margin', 'aria-labelledby': 'margin-h' }),
      ),
      h(
        'section',
        { class: 'right page', 'aria-labelledby': 'words-h' },
        h('header', { class: 'runhead', id: 'runhead' }),
        h('div', { class: 'heard', id: 'heard' }),
        h('div', { class: 'body' }, h('div', { class: 'entries', id: 'entries' }), h('nav', { class: 'tabs', id: 'tabs' })),
      ),
    ),
    h('div', { class: 'bar', id: 'bar' }),
    h('div', { id: 'drawer-slot' }),
    h('div', { id: 'aloud-slot' }),
  )
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    if (S.aloud) S.aloud = false
    else if (S.shelfOpen) S.shelfOpen = false
    else return
    paint()
  })
}

function paintLabels() {
  const l = lang()
  const v = voice(l)
  const s = strings(l)
  document.documentElement.lang = l
  $('tagline').textContent = v.tagline
  $('spill-h').textContent = v.spill
  const ex = $('example')
  ex.replaceChildren()
  if (S.isExample) ex.append(h('span', { class: 'stamp' }, s.exampleTag), ' ' + s.exampleHint)
  else ex.append(v.spillHint)
  ;($('draft') as HTMLTextAreaElement).placeholder = s.placeholder

  $('modes').setAttribute('aria-label', s.language)
  $('modes').replaceChildren(
    ...(['en', 'es', 'auto'] as const).map(m =>
      h(
        'button',
        { type: 'button', role: 'radio', 'aria-checked': String(S.mode === m), class: 'mode', id: `mode-${m}`, onclick: () => setMode(m) },
        v.mode[m],
      ),
    ),
  )
  const hadFocus = document.activeElement?.id === 'shelf-btn'
  $('shelf-slot').replaceChildren(
    h(
      'button',
      {
        type: 'button',
        class: 'shelf-btn',
        id: 'shelf-btn',
        'aria-expanded': String(S.shelfOpen),
        onclick: () => {
          S.shelfOpen = !S.shelfOpen
          paint()
        },
      },
      h('span', { class: 'spines', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
      v.shelf,
      h('span', { class: 'count', id: 'shelf-count' }, String(S.shelf.length)),
    ),
  )
  if (hadFocus) $('shelf-btn').focus()
}

function paintActions() {
  const l = lang()
  const v = voice(l)
  const s = strings(l)
  const more = S.draft === S.readDraft && S.model.length > 0
  const empty = !S.draft.trim()
  const kids: Node[] = []
  if (dict)
    kids.push(
      h(
        'button',
        { type: 'button', class: 'btn icon' + (S.listening ? ' live' : ''), id: 'mic', 'aria-pressed': String(S.listening), title: S.listening ? s.micStop : s.mic, 'aria-label': S.listening ? s.micStop : s.mic, onclick: mic },
        h('span', { class: 'mic-glyph', 'aria-hidden': 'true' }),
      ),
    )
  if (S.claude !== 'off') {
    if (S.busy === 'read')
      kids.push(
        h('button', { type: 'button', class: 'btn primary busy', id: 'find', disabled: true }, v.finding),
        h('button', { type: 'button', class: 'btn', id: 'stop-read', onclick: stop }, s.stop),
      )
    else
      kids.push(
        h(
          'button',
          { type: 'button', class: 'btn primary', id: 'find', disabled: empty || !!S.busy, onclick: () => void find(more) },
          more ? v.more : v.find,
        ),
      )
    if (!S.busy) kids.push(h('span', { class: 'kbd' }, s.shortcut))
  }
  if (!empty && !S.isExample && !S.busy)
    kids.push(h('button', { type: 'button', class: 'btn quiet push', id: 'again', onclick: startOver }, v.again))
  const had = document.activeElement?.id
  $('actions').replaceChildren(...kids)
  if (had && $('actions').querySelector('#' + CSS.escape(had))) $(had).focus()
  $('ghost').textContent = S.listening ? S.ghost || s.listening : ''
}

function paintStatus() {
  const s = strings(lang())
  const el = $('status')
  el.replaceChildren()
  if (S.claude === 'off') el.append(h('span', { class: 'off', id: 'no-claude' }, S.offReason === 'refused' ? s.errGranted : s.noClaude))
  else if (S.note) {
    el.append(h('span', { class: 'warn' }, S.note))
    if (S.canRetry) {
      const again = S.canRetry
      el.append(' ', h('button', { type: 'button', class: 'link', id: 'retry', onclick: () => again() }, s.retry))
    }
  } else el.append(h('span', { class: 'cost' }, s.costNote))
}

function paintWords() {
  const l = lang()
  const v = voice(l)
  const s = strings(l)
  const all = offers()
  const focused = (document.activeElement as HTMLElement | null)?.dataset?.key

  // The running head: guide words, as on a dictionary page.
  const sorted = all.map(o => o.w).sort((a, b) => norm(a).localeCompare(norm(b)))
  $('runhead').replaceChildren(
    h('span', { class: 'guide' }, sorted[0] ?? s.guideEmpty),
    h('h2', { class: 'label', id: 'words-h' }, v.words),
    h('span', { class: 'guide end' }, sorted.length > 1 ? sorted[sorted.length - 1]! : ''),
  )

  const heard = $('heard')
  heard.replaceChildren()
  if (S.intent || S.busy === 'read')
    heard.append(
      h('p', { class: 'heard-label' }, v.heard),
      h('p', { class: 'heard-text' + (S.intent ? '' : ' waiting'), id: 'intent' }, S.intent || v.finding),
    )

  const box = $('entries')
  box.replaceChildren()
  let fresh = 0
  for (const kind of KINDS) {
    const group = all.filter(o => o.kind === kind)
    if (!group.length) continue
    box.append(
      h(
        'div',
        { class: `group k-${kind}`, id: `group-${kind}` },
        h('h3', { class: 'kind' }, h('span', { class: 'chip', 'aria-hidden': 'true' }), v.kind[kind].name, h('span', { class: 'does' }, v.kind[kind].does)),
        ...group.map((o, i) => {
          const k = key(o.w)
          const picked = isPicked(o.w)
          const isNew = !seen.has(k)
          seen.add(k)
          const el = h(
            'div',
            {
              class: 'entry' + (picked ? ' picked' : '') + (isNew ? ' arrive' : ''),
              role: 'checkbox',
              tabindex: 0,
              'aria-checked': String(picked),
              'data-key': k,
              'data-from': o.from,
              style: isNew ? `animation-delay:${Math.min(fresh++, 8) * 55}ms` : null,
              onclick: () => togglePick(o),
              onkeydown: (e: KeyboardEvent) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault()
                  togglePick(o)
                }
              },
            },
            h('span', { class: 'sense', 'aria-hidden': 'true' }, String(i + 1)),
            h(
              'div',
              { class: 'entry-main' },
              h(
                'p',
                { class: 'head' },
                h('span', { class: 'hw' }, h('span', { class: 'ink' }, o.w)),
                o.from === 'bank' && h('span', { class: 'src' }, s.house),
                onShelf(o.w) && h('span', { class: 'src owned' }, (v as unknown as { onShelf?: string }).onShelf ?? s.onShelf),
              ),
              h('p', { class: 'def' }, o.d),
              o.why && h('p', { class: 'why' }, h('span', { class: 'why-label' }, s.forYou), ' ', o.why),
              o.eg && h('p', { class: 'eg' }, marked(o.eg, [o.w])),
            ),
            h('span', { class: 'tick', 'aria-hidden': 'true' }),
          )
          return el
        }),
      ),
    )
  }
  if (!all.length)
    box.append(h('p', { class: 'empty', id: 'words-empty' }, S.draft.trim() && S.claude !== 'off' ? s.wordsEmptyClaude : s.wordsEmpty))
  if (focused) (box.querySelector(`[data-key="${CSS.escape(focused)}"]`) as HTMLElement | null)?.focus()

  // Thumb-index tabs, one per kind.
  $('tabs').setAttribute('aria-label', s.jump)
  $('tabs').replaceChildren(
    ...KINDS.map(kind => {
      const n = all.filter(o => o.kind === kind).length
      return h(
        'button',
        {
          type: 'button',
          class: `tab k-${kind}`,
          disabled: n === 0,
          title: v.kind[kind].does,
          onclick: () => document.getElementById(`group-${kind}`)?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }),
        },
        h('span', { class: 'tab-name' }, v.kind[kind].name),
        h('span', { class: 'tab-n' }, String(n)),
      )
    }),
  )
}

const weaveButton = (id: string) => {
  const v = voice(lang())
  const s = strings(lang())
  if (S.busy === 'weave')
    return [
      h('button', { type: 'button', class: 'btn magic busy', id, disabled: true }, v.weaving),
      h('button', { type: 'button', class: 'btn', id: id + '-stop', onclick: stop }, s.stop),
    ]
  return [
    h('button', { type: 'button', class: 'btn magic', id, disabled: !!S.busy || !S.draft.trim(), onclick: () => void weave() }, h('span', { class: 'spark', 'aria-hidden': 'true' }), v.weaveIt),
  ]
}

function paintMargin() {
  const l = lang()
  const v = voice(l)
  const s = strings(l)
  const box = $('margin')
  const had = document.activeElement?.id
  box.replaceChildren(
    h('div', { class: 'label-row' }, h('h2', { class: 'label', id: 'margin-h' }, s.margin), S.picks.length > 0 && h('p', { class: 'picked-n', id: 'picked-n' }, v.picked(S.picks.length))),
  )
  if (!S.picks.length) {
    box.append(h('p', { class: 'hint' }, s.marginEmpty))
    $('bar').replaceChildren()
    $('bar').classList.remove('on')
    return
  }
  box.append(
    h(
      'ul',
      { class: 'picks' },
      ...S.picks.map((o, i) => {
        const lit = marks(S.draft, [o.w]).length > 0
        const owned = onShelf(o.w)
        return h(
          'li',
          { class: 'pick' + (lit ? ' lit' : '') },
          h('span', { class: 'lamp', 'aria-hidden': 'true' }),
          h('span', { class: 'pick-w' }, h('span', { class: 'ink' }, o.w), lit && h('span', { class: 'lit-label' }, s.inDraft)),
          owned
            ? h('span', { class: 'owned' }, (v as unknown as { onShelf?: string }).onShelf ?? s.onShelf)
            : h(
                'button',
                {
                  type: 'button',
                  class: 'link',
                  id: `keep-${i}`,
                  onclick: () => {
                    keep([o])
                    paint()
                  },
                },
                v.keep,
              ),
          h('button', { type: 'button', class: 'x', id: `unpick-${i}`, 'aria-label': `${s.unpick}: ${o.w}`, title: s.unpick, onclick: () => togglePick(o) }, '×'),
        )
      }),
    ),
    h('p', { class: 'hint' }, s.retellHint),
  )
  if (S.claude !== 'off') box.append(h('div', { class: 'actions' }, ...weaveButton('weave')))
  if (had && box.querySelector('#' + CSS.escape(had))) $(had).focus()

  // On a phone the Weave action rides at the bottom of the screen.
  const bar = $('bar')
  bar.classList.add('on')
  bar.replaceChildren(h('span', { class: 'bar-n' }, v.picked(S.picks.length)), ...(S.claude !== 'off' ? weaveButton('weave-bar') : []))
}

function paintWoven() {
  const l = lang()
  const v = voice(l)
  const s = strings(l)
  const box = $('woven')
  const w = S.woven
  if (!w) {
    box.replaceChildren()
    return
  }
  const had = document.activeElement?.id
  const used = w.notes.filter(n => n.used)
  const skipped = w.notes.filter(n => !n.used)
  box.replaceChildren(
    h('div', { class: 'label-row' }, h('h2', { class: 'label' }, v.weave), S.keptNote && h('p', { class: 'kept-note', id: 'kept-note' }, S.keptNote)),
    h(
      'div',
      { class: 'sheet retyped' + (w.done ? '' : ' typing') },
      h('p', { class: 'woven-text', id: 'woven-text' }, w.text ? marked(w.text, w.words) : v.weaving),
    ),
  )
  if (w.done) {
    if (w.notes.length)
      box.append(
        h(
          'ul',
          { class: 'notes', id: 'notes' },
          ...[...used, ...skipped].map(n =>
            h('li', { class: n.used ? 'used' : 'skipped' }, h('span', { class: 'note-w' }, n.w), h('span', { class: 'note-s' }, n.used ? s.used : s.skipped), n.note && h('span', { class: 'note-t' }, n.note)),
          ),
        ),
      )
    box.append(
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn primary', id: 'copy', onclick: copy }, S.copied ? v.copied : v.copy),
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            id: 'aloud-open',
            onclick: () => {
              S.aloud = true
              paint()
            },
          },
          s.readAloud,
        ),
        h('button', { type: 'button', class: 'btn quiet', id: 'keep-editing', onclick: keepEditing }, s.keepEditing),
      ),
    )
  }
  if (had && box.querySelector('#' + CSS.escape(had))) $(had).focus()
}

function paintDrawer() {
  const l = lang()
  const v = voice(l)
  const s = strings(l)
  const slot = $('drawer-slot')
  if (!S.shelfOpen) {
    slot.replaceChildren()
    return
  }
  const close = () => {
    S.shelfOpen = false
    paint()
    $('shelf-btn').focus()
  }
  const seedLang = l
  slot.replaceChildren(
    h('div', { class: 'scrim', onclick: close }),
    h(
      'aside',
      { class: 'drawer', id: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'drawer-h' },
      h('div', { class: 'drawer-top' }, h('h2', { class: 'label', id: 'drawer-h' }, v.shelf), h('p', { class: 'picked-n' }, s.shelfCount(S.shelf.length)), h('button', { type: 'button', class: 'btn quiet push', id: 'drawer-close', onclick: close }, s.close)),
      S.shelf.length
        ? h(
            'ul',
            { class: 'kept' },
            ...S.shelf.map((k, i) =>
              h(
                'li',
                { class: `kept-item k-${k.kind}` },
                h('p', { class: 'head' }, h('span', { class: 'hw' }, k.w), h('span', { class: 'src' }, voice(l).kind[k.kind]?.name ?? '')),
                h('p', { class: 'def' }, k.d),
                k.eg && h('p', { class: 'eg' }, marked(k.eg, [k.w])),
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'link',
                    id: `shelf-remove-${i}`,
                    onclick: () => {
                      S.shelf = S.shelf.filter(x => x !== k)
                      saveShelf()
                      paint()
                    },
                  },
                  s.remove,
                ),
              ),
            ),
          )
        : h('p', { class: 'hint', id: 'shelf-empty' }, s.shelfEmpty),
      h(
        'details',
        { class: 'starter' },
        h('summary', {}, s.starter, h('span', { class: 'does' }, s.starterHint)),
        h(
          'ul',
          { class: 'kept' },
          ...SEED.map(seed => {
            const e = seedEntry(seed, seedLang)
            return h('li', { class: 'kept-item' }, h('p', { class: 'head' }, h('span', { class: 'hw' }, e.w)), h('p', { class: 'def' }, e.d))
          }),
        ),
      ),
    ),
  )
  if (!slot.contains(document.activeElement)) $('drawer-close').focus()
}

function paintAloud() {
  const s = strings(lang())
  const slot = $('aloud-slot')
  if (!S.aloud || !S.woven) {
    slot.replaceChildren()
    return
  }
  if (slot.firstChild) return
  slot.replaceChildren(
    h(
      'div',
      { class: 'aloud', id: 'aloud', role: 'dialog', 'aria-modal': 'true', 'aria-label': s.readAloud },
      h(
        'div',
        { class: 'aloud-top' },
        h('p', { class: 'label' }, s.readAloudHint),
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            id: 'aloud-close',
            onclick: () => {
              S.aloud = false
              paint()
              document.getElementById('aloud-open')?.focus()
            },
          },
          s.close,
        ),
      ),
      h('p', { class: 'aloud-text' }, marked(S.woven.text, S.woven.words)),
    ),
  )
  $('aloud-close').focus()
}

function paint() {
  paintLabels()
  paintActions()
  paintStatus()
  paintWords()
  paintMargin()
  paintWoven()
  paintDrawer()
  paintAloud()
}

// ---- start ----

function start(data: Partial<typeof S> = {}) {
  S.shelf = loadShelf()
  const keys = ['mode', 'draft', 'isExample', 'heardLang', 'intent', 'model', 'picks', 'readDraft', 'woven'] as const
  const restored = typeof data.draft === 'string'
  if (restored) for (const k of keys) if (data[k] !== undefined) (S as Record<string, unknown>)[k] = data[k]
  if (S.woven) S.woven.done = true
  if (!restored) S.draft = strings('en').example
  mount()
  setDraft(S.draft)
  refreshBank()
  paint()
  if (document.fonts?.ready) void document.fonts.ready.then(grow)
  addEventListener('resize', grow)

  if (!claude) {
    S.claude = 'off'
    S.offReason = 'absent'
    paint()
    return
  }
  void samplePromise.then(s => {
    S.claude = s ? 'on' : 'off'
    if (!s) S.offReason = 'absent'
    paint()
  })
  void claude.use('dictation').then(
    d => {
      if (!d) return
      dict = d as Dictation
      dict.onPartial(u => {
        S.ghost = u.text
        paintActions()
      })
      dict.onFinal(u => {
        const base = S.isExample ? '' : S.draft
        S.isExample = false
        S.ghost = ''
        setDraft((base && !/\s$/.test(base) ? base + ' ' : base) + u.text.trim())
        refreshBank()
        paint()
      })
      dict.onState(u => {
        S.listening = u.state === 'listening'
        if (!S.listening) S.ghost = ''
        paintActions()
      })
      paintActions()
    },
    () => undefined,
  )
}

const hot = claude?.hot
hot?.snapshot?.(() => ({
  mode: S.mode,
  draft: S.draft,
  isExample: S.isExample,
  heardLang: S.heardLang,
  intent: S.intent,
  model: S.model,
  picks: S.picks,
  readDraft: S.readDraft,
  woven: S.woven,
}))
if (hot?.ready) hot.ready(start)
else start(hot?.data ?? {})
