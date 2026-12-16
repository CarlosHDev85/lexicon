// The part of Lexicon shared by the Claude Code mod and the Claude artifact:
// the shapes, the language detection, the word-bank matching and the readers
// of what the model replies. No engine, no DOM: it runs in both.

export type Mode = 'en' | 'es' | 'auto'
export type Tongue = 'en' | 'es'

// What a word does for a prompt.
//   sharpen: the exact word for something the person said loosely
//   craft:   a term of art from the field they are working in
//   bar:     a standard or constraint that raises the quality asked for
//   spark:   a neighbouring idea that could open the prompt up
export type Kind = 'sharpen' | 'craft' | 'bar' | 'spark'
export const KINDS: readonly Kind[] = ['sharpen', 'craft', 'bar', 'spark']

// One word offered for a prompt. `from` says where it came from: the model's
// reading of the prompt, the built-in bank, or the person's own shelf.
export type Offer = {
  w: string
  kind: Kind
  d: string // the definition, plain and short
  why: string // what it would do for THIS prompt
  eg: string // a phrase showing it used in a prompt
  from: 'model' | 'bank' | 'shelf'
}

// The model's reading of a prompt: what the person is after, and the words.
export type Reading = { lang: Tongue; intent: string; offers: Offer[] }

export type Note = { w: string; used: boolean; note: string }
// A prompt with the chosen words worked in.
export type Woven = { text: string; notes: Note[] }

// A bank word: English and Spanish versions, each [word, definition, example].
export type BankWord = {
  en: readonly [string, string, string]
  es: readonly [string, string, string]
  k: Kind
  // Lowercase stems, English and Spanish, that hint a prompt wants this word.
  cues: readonly string[]
}

export const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

const ES_HINTS = new Set(
  ('el la los las un una unos unas de del al que y o pero porque como cuando donde quiero quiera necesito ' +
    'hazme haz hacer haga sea esta este esto estos estas eso esa es son para por con sin muy mas tambien ' +
    'algo todo toda todos nada nunca siempre se lo le les me mi mis tu tus su sus nos ya si no hay debe ' +
    'deberia tiene tengo puede puedo usar usa cada entre sobre hasta desde asi ahora aqui bien mejor')
    .split(' '),
)
const EN_HINTS = new Set(
  ('the a an of to and or but because how when where i want need make it be is are this that these those ' +
    'for with without very more also something everything nothing never always my your its our their ' +
    'if not there should has have can use each between about until from so now here well better just ' +
    'like feel feels will would could build create do does you we they in on at as by')
    .split(' '),
)

// Which language a text is written in, from its commonest small words and its
// marks (ñ, ¿, ¡, accents). Ties and empty text go to `fallback`.
export const detect = (text: string, fallback: Tongue = 'en'): Tongue => {
  let es = 0
  let en = 0
  if (/[ñ¿¡]/i.test(text)) es += 3
  es += (text.match(/[áéíóú]/gi) ?? []).length * 0.5
  for (const t of norm(text).split(/[^a-z']+/)) {
    if (ES_HINTS.has(t)) es++
    if (EN_HINTS.has(t)) en++
  }
  return es === en ? fallback : es > en ? 'es' : 'en'
}

// The language to work in: the mode, or in auto the one the text is in.
export const tongue = (mode: Mode, text: string, fallback: Tongue = 'en'): Tongue =>
  mode === 'auto' ? detect(text, fallback) : mode

const isKind = (x: unknown): x is Kind => KINDS.includes(x as Kind)
const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '')

const offerOf = (r: Record<string, unknown>): Offer | null => {
  const w = str(r.w)
  const d = str(r.d)
  if (!w || !d || w.length > 60) return null
  return { w, kind: isKind(r.kind) ? r.kind : 'sharpen', d, why: str(r.why), eg: str(r.eg), from: 'model' }
}

const json = (line: string): Record<string, unknown> | null => {
  const a = line.indexOf('{')
  const b = line.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    const v: unknown = JSON.parse(line.slice(a, b + 1))
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

// Reads the model's reply to the suggest prompt: one JSON object per line, the
// first carrying `intent` and `lang`, the rest one word each. It also reads a
// reply still being written (the unfinished last line is skipped), and a
// single object holding `words`. Words are kept once, and never one in `skip`.
export const readReading = (reply: string, fallback: Tongue, skip: readonly string[] = []): Reading => {
  const out: Reading = { lang: fallback, intent: '', offers: [] }
  const seen = new Set(skip.map(norm))
  const take = (r: Record<string, unknown>) => {
    if (typeof r.intent === 'string' && !out.intent) out.intent = r.intent.trim()
    if (r.lang === 'en' || r.lang === 'es') out.lang = r.lang
    if (Array.isArray(r.words)) for (const w of r.words) if (w && typeof w === 'object') take(w as Record<string, unknown>)
    const o = offerOf(r)
    if (o && !seen.has(norm(o.w))) {
      seen.add(norm(o.w))
      out.offers.push(o)
    }
  }
  const lines = reply.split('\n').map(json).filter((x): x is Record<string, unknown> => !!x)
  if (lines.length) lines.forEach(take)
  else {
    const whole = json(reply.replace(/\n/g, ' '))
    if (whole) take(whole)
  }
  return out
}

// Reads the model's reply to the weave prompt: the prompt between <woven> tags,
// then one JSON note per line. While it is still being written, the text so far.
export const readWoven = (reply: string): Woven | null => {
  const open = reply.indexOf('<woven>')
  if (open < 0) return null
  const from = open + '<woven>'.length
  const close = reply.indexOf('</woven>', from)
  const text = (close < 0 ? reply.slice(from) : reply.slice(from, close)).replace(/^\n+|\s+$/g, '')
  if (!text) return null
  const notes: Note[] = []
  if (close >= 0)
    for (const line of reply.slice(close).split('\n')) {
      const r = json(line)
      const w = r ? str(r.w) : ''
      if (r && w) notes.push({ w, used: r.used !== false, note: str(r.note) })
    }
  return { text, notes }
}

// Letters without their accents, one for one, so positions still line up.
const fold = (s: string) =>
  [...s.toLowerCase()].map(c => (c.length === 1 ? c.normalize('NFD')[0] ?? c : c)).join('')

// Where each chosen word, or a form of it (weaving inflects), sits in a text:
// ranges to mark, in order, never overlapping. Each word of a term matches by
// its stem, so "disambiguate" marks "disambiguating", "refactorizar" marks
// "refactorices" and "variable de confusión" marks "variables de confusión".
export const marks = (text: string, words: readonly string[]): { start: number; end: number; w: string }[] => {
  const hay = fold(text)
  if (hay.length !== text.length) return []
  const found: { start: number; end: number; w: string }[] = []
  for (const w of words) {
    const parts = fold(w).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    if (parts.length === 0) continue
    const stems = parts.map(p => (p.length >= 8 ? p.slice(0, -3) : p.length >= 6 ? p.slice(0, -2) : p))
    const re = new RegExp(
      '(?<![\\p{L}\\p{N}])' + stems.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "[\\p{L}\\p{N}'’]*").join('[^\\p{L}\\p{N}]+'),
      'gu',
    )
    for (const m of hay.matchAll(re)) {
      const start = m.index
      const end = start + m[0].length
      if (!found.some(f => start < f.end && end > f.start)) found.push({ start, end, w })
    }
  }
  return found.sort((a, b) => a.start - b.start)
}

// Bank words a prompt hints at, best first: instant, and no model call.
export const fromBank = (
  bank: readonly BankWord[],
  prompt: string,
  lang: Tongue,
  skip: readonly string[] = [],
  limit = 6,
): Offer[] => {
  const text = ' ' + norm(prompt).replace(/[^a-z0-9]+/g, ' ') + ' '
  const seen = new Set(skip.map(norm))
  const scored: { o: Offer; s: number }[] = []
  for (const b of bank) {
    const [w, d, eg] = b[lang]
    // A word the prompt already uses needs no offering.
    if (seen.has(norm(w)) || text.includes(' ' + norm(w) + ' ')) continue
    let s = 0
    for (const cue of b.cues) {
      const c = norm(cue)
      if (c.length < 3) continue
      // A cue matches at the start of a word: "simpl" hits simple, simplify.
      if (text.includes(' ' + c)) s += c.includes(' ') ? 3 : c.length > 5 ? 2 : 1
    }
    // One short cue alone is too weak a hint to offer a word on.
    if (s >= 2) scored.push({ o: { w, kind: b.k, d, why: '', eg, from: 'bank' }, s })
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map(x => x.o)
}
