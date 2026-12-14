import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Entry, Improved, Review, Semantic, Suggestion } from '../types'
import { copyFor } from './copy'
import type { Copy } from './copy'
import { LANGS, SEED, render } from './seed'
import type { Lang } from './seed'

const PANE = 'lexicon'
const TITLE = 'Lexicon'
const STORE_KEY = 'entries'

const entries = atom({ plugin: 'lexicon', key: 'entries' } as const, [] as Entry[], { shape: 'entries-1' })
const query = atom({ plugin: 'lexicon', key: 'query' } as const, '', { shape: 'query-1' })
const semantic = atom({ plugin: 'lexicon', key: 'semantic' } as const, null as Semantic, { shape: 'semantic-1' })
const busy = atom({ plugin: 'lexicon', key: 'busy' } as const, false, { shape: 'busy-1' })
const open = atom({ plugin: 'lexicon', key: 'open' } as const, '', { shape: 'open-1' })
const armed = atom({ plugin: 'lexicon', key: 'armed' } as const, '', { shape: 'armed-1' })
const review = atom({ plugin: 'lexicon', key: 'review' } as const, null as Review, { shape: 'review-1' })
const reviewing = atom({ plugin: 'lexicon', key: 'reviewing' } as const, false, { shape: 'reviewing-1' })
const improved = atom({ plugin: 'lexicon', key: 'improved' } as const, null as Improved, { shape: 'improved-1' })
const improving = atom({ plugin: 'lexicon', key: 'improving' } as const, false, { shape: 'improving-1' })
const pasteNonce = atom({ plugin: 'lexicon', key: 'pasteNonce' } as const, 0, { shape: 'pasteNonce-1' })
const nonce = atom({ plugin: 'lexicon', key: 'nonce' } as const, 0, { shape: 'nonce-1' })

// The words the pane, toasts and /lex show; set from the language option.
let t: Copy = copyFor('en')

// Lowercase and drop accents, so "canción" matches "cancion".
const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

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

// ---- Prompt review: where a dictionary word would say the draft better ----

// Keeps only suggestions that point at text really in the draft and at a word
// really in the dictionary, one per phrase, at most 6.
export const parseSuggestions = (reply: string, draft: string, list: readonly Entry[]): Suggestion[] => {
  let raw: unknown
  try {
    raw = JSON.parse(reply.match(/\[[\s\S]*\]/)?.[0] ?? '[]')
  } catch {
    return []
  }
  if (!Array.isArray(raw)) return []
  const known = new Set(list.flatMap(e => heads(e.w)).map(norm))
  const out: Suggestion[] = []
  for (const r of raw as Record<string, unknown>[]) {
    const s = {
      phrase: String(r?.phrase ?? ''),
      word: String(r?.word ?? ''),
      replacement: String(r?.replacement ?? ''),
      why: String(r?.why ?? ''),
    }
    if (!s.phrase || !s.replacement || !draft.includes(s.phrase)) continue
    if (!heads(s.word).some(h => known.has(norm(h)))) continue
    if (out.some(o => o.phrase === s.phrase)) continue
    out.push(s)
  }
  return out.slice(0, 6)
}

// The draft with the suggestion's phrase replaced, or null if it is gone.
export const applyTo = (draft: string, s: Suggestion): string | null => {
  const i = draft.indexOf(s.phrase)
  return i < 0 ? null : draft.slice(0, i) + s.replacement + draft.slice(i + s.phrase.length)
}

// Each phrase underlined, the suggested word drawn dim right after it.
export const marksFor = (draft: string, items: readonly Suggestion[]) =>
  items.flatMap(s => {
    const start = draft.indexOf(s.phrase)
    if (start < 0) return []
    const end = start + s.phrase.length
    return [
      { start, end, underline: true, color: 'warning' as const },
      { start: end, end, virtualText: ` →${s.word}`, dimColor: true },
    ]
  })

async function paintReview($: EngineInterface, r: Review) {
  if (!r) return void (await $.prompt.paint({ decorations: [] }))
  await $.prompt.paint({ text: r.draft, decorations: marksFor(r.draft, r.items) })
}

async function reviewDraft($: EngineInterface) {
  const { text: draft } = await $.prompt.read()
  if (!draft.trim()) {
    $.ui.toast(t.writeFirst)
    return
  }
  const list = await read($, entries)
  if (list.length === 0) return
  await update($, reviewing, () => true)
  const catalog = list.map(e => `- ${e.w}: ${e.d}`).join('\n')
  const r = await $.model.complete({
    model: 'haiku',
    effort: 'low',
    maxTokens: 1200,
    prompt:
      `You help someone write clearer prompts for an AI using words from their personal dictionary (Spanish and English; words sharing an entry are separated by /):\n${catalog}\n\n` +
      `Their draft prompt, not yet sent:\n<draft>\n${draft}\n</draft>\n\n` +
      `Find places where the draft is vague, wordy or imprecise and one dictionary word would make the request clearer or more exact. ` +
      `Only real improvements, at most 6; none is fine.\n` +
      `Reply with a JSON array only, each item:\n` +
      `{"phrase": exact text copied character for character from the draft, as short as possible,\n` +
      ` "word": the dictionary word to use, in the draft's language when the entry has both,\n` +
      ` "replacement": the text to put in place of phrase so the sentence still reads naturally,\n` +
      ` "why": at most 12 words, in the draft's language}\n` +
      `Reply [] if nothing would help.`,
  })
  let items: Suggestion[] = []
  if (r.isAnswered) items = parseSuggestions(r.text, draft, list)
  else $.ui.toast(t.reviewFailed(r.reason))
  const next: Review = { draft, items }
  await update($, review, () => next)
  await update($, reviewing, () => false)
  if (r.isAnswered && items.length === 0) $.ui.toast(t.nothingToImprove)
  await paintReview($, next)
}

// Applies suggestions to the draft as it stands now, then repaints the rest.
async function applySuggestions($: EngineInterface, picked: readonly Suggestion[]) {
  const r = await read($, review)
  if (!r) return
  let { text } = await $.prompt.read()
  const missed: string[] = []
  for (const s of picked) {
    const next = applyTo(text, s)
    if (next === null) missed.push(s.phrase)
    else text = next
  }
  const { isFilled } = await $.prompt.fill({ text, mode: 'replace' })
  if (!isFilled) {
    $.ui.toast(t.cannotEdit)
    return
  }
  if (missed.length) $.ui.toast(t.goneFromDraft(missed[0]!))
  const rest = r.items.filter(s => !picked.includes(s) && text.includes(s.phrase))
  const next: Review = rest.length ? { draft: text, items: rest } : null
  await update($, review, () => next)
  await paintReview($, next)
}

async function closeReview($: EngineInterface) {
  await update($, review, () => null)
  await paintReview($, null)
}

// ---- Improve a pasted prompt with the dictionary's words ----

// Reads the model's reply; keeps only words really in the dictionary.
export const parseImproved = (reply: string, source: string, list: readonly Entry[]): Improved => {
  let raw: { improved?: unknown; used?: unknown }
  try {
    raw = JSON.parse(reply.match(/\{[\s\S]*\}/)?.[0] ?? '{}')
  } catch {
    return null
  }
  const text = typeof raw.improved === 'string' ? raw.improved.trim() : ''
  if (!text) return null
  const known = new Set(list.flatMap(e => heads(e.w)).map(norm))
  const used = (Array.isArray(raw.used) ? raw.used : [])
    .map((u: Record<string, unknown>) => ({ word: String(u?.word ?? ''), why: String(u?.why ?? '') }))
    .filter(u => heads(u.word).some(h => known.has(norm(h))))
  return { source, text, used }
}

async function improvePrompt($: EngineInterface, source: string) {
  if (!source.trim()) return
  const list = await read($, entries)
  await update($, improving, () => true)
  const catalog = list.map(e => `- ${e.w}: ${e.d}`).join('\n')
  const r = await $.model.complete({
    model: 'sonnet',
    effort: 'low',
    maxTokens: 4000,
    prompt:
      `You improve prompts someone will send to an AI coding assistant, using words from their personal dictionary (Spanish and English; words sharing an entry are separated by /):\n${catalog}\n\n` +
      `Their prompt:\n<prompt>\n${source}\n</prompt>\n\n` +
      `Rewrite it so it is clearer and more precise, mainly by using dictionary words where they say something better than the original wording. ` +
      `Keep the intent, every requirement and detail, the language it is written in, and roughly its length; do not add requirements or invent facts. ` +
      `Do not force words in where they don't fit. If the prompt is vague, you may tighten it, but never answer it.\n` +
      `Reply with JSON only: {"improved": the rewritten prompt, "used": [{"word": dictionary word used, "why": at most 10 words, in the prompt's language}]}`,
  })
  let next: Improved = null
  if (r.isAnswered) next = parseImproved(r.text, source, list)
  if (!next) $.ui.toast(r.isAnswered ? t.cannotRead : t.improveFailed(r.reason))
  await update($, improved, () => next)
  await update($, improving, () => false)
}

async function useImproved($: EngineInterface) {
  const r = await read($, improved)
  if (!r) return
  const { isFilled } = await $.prompt.fill({ text: r.text, mode: 'replace' })
  if (!isFilled) {
    $.ui.toast(t.cannotWrite)
    return
  }
  $.ui.toast(t.improvedPlaced)
}

async function closeImproved($: EngineInterface) {
  await update($, improved, () => null)
  await update($, pasteNonce, k => k + 1)
}

export const register: Register = (on, options) => {
  const lang: Lang = LANGS.find(l => l === options.language) ?? 'en'
  t = copyFor(lang)

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'lex',
      description: t.commandDescription,
    })
    await seedOnce($, lang)
    await applyLanguage($, lang)
    await repairAccentsOnce($)
    await load($)
    // No surface in a headless run (claude -p): nothing to open there.
    void $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)
    return next(e)
  })

  // Once the prompt is sent, its review is done.
  on('prompt.submit', async ($, e, next) => {
    if (await read($, review)) await update($, review, () => null)
    return next(e)
  })

  on('command.run', { command: 'lex' }, async ($, e) => {
    if (e.args.trim()) {
      const ok = await add($, e.args)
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
    const rev = await read($, review)
    const isReviewing = await read($, reviewing)
    const imp = await read($, improved)
    const isImproving = await read($, improving)
    const pn = await read($, pasteNonce)

    const bySem = sem && sem.q === q && q.trim() !== ''
    const shown: Entry[] = bySem
      ? sem.words.map(w => list.find(x => x.w === w)).filter((x): x is Entry => !!x)
      : lexical(list, q)

    const toggle = (w: string) => async () => {
      await update($, armed, () => '')
      await update($, open, cur => (cur === w ? '' : w))
    }
    const remove = (w: string) => async () => {
      if ((await read($, armed)) !== w) {
        await update($, armed, () => w)
        return
      }
      await save($, l => l.filter(x => x.w !== w))
      await update($, armed, () => '')
      await update($, open, () => '')
      $.ui.toast(t.removed(w))
    }

    // A section's name: small, spaced capitals in the accent color.
    const heading = (label: string) => (
      <Text color="claude" size="caption" weight="semibold">
        {label.toUpperCase()}
      </Text>
    )

    const status = isBusy
      ? t.searchingMeaning
      : bySem
        ? t.byMeaning(shown.length)
        : q.trim()
          ? t.matches(shown.length)
          : t.words(list.length)

    return (
      <Box flexDirection="column" gap={1} paddingX={1} paddingY={1}>
        {/* ---- Sharpen a prompt: review the draft, or rewrite a pasted one ---- */}
        <Box flexDirection="column" gap={1}>
          {heading(t.sharpen)}
          <Box flexDirection="row" gap={2} alignItems="center">
            <Button key="review" variant={rev ? 'secondary' : 'primary'} onPress={() => void reviewDraft($)}>
              {isReviewing ? t.reviewing : t.review}
            </Button>
            {rev && rev.items.length > 1 && (
              <Button key="apply-all" plain onPress={() => void applySuggestions($, rev.items)}>
                {t.applyAll}
              </Button>
            )}
            {rev && (
              <Button key="close-review" plain dimColor onPress={() => void closeReview($)}>
                {t.close}
              </Button>
            )}
          </Box>
          {isReviewing && <Progress label={t.reviewing} color="claude" />}
          {!rev && !isReviewing && (
            <Text dimColor size="footnote" wrap="wrap">
              {t.reviewHint}
            </Text>
          )}
          {rev && rev.items.length > 0 && (
            <Box flexDirection="column" gap={1}>
              <Text dimColor size="footnote">
                {t.suggestions(rev.items.length)}
              </Text>
              {rev.items.map((s, i) => (
                <Button key={`use:${i}:${s.phrase}`} plain onPress={() => void applySuggestions($, [s])}>
                  <Box flexDirection="column" borderStyle="round" borderColor="subtle" paddingX={1}>
                    <Text wrap="wrap">
                      <Text dimColor strikethrough>
                        {s.phrase}
                      </Text>
                      <Text color="subtle">{'  →  '}</Text>
                      <Text color="claude" weight="semibold">
                        {s.word}
                      </Text>
                    </Text>
                    <Text dimColor size="footnote" wrap="wrap">
                      {s.replacement !== s.word ? `“${s.replacement}” · ` : ''}
                      {s.why}
                    </Text>
                  </Box>
                </Button>
              ))}
            </Box>
          )}

          <Input
            key={`paste-${pn}`}
            rows={3}
            placeholder={t.pastePlaceholder}
            submitLabel={t.improveLabel}
            onSubmit={v => void improvePrompt($, v)}
          />
          {isImproving && <Progress label={t.improving} color="claude" />}
          {imp && !isImproving && (
            <Box flexDirection="column" gap={1} borderStyle="round" borderColor="claude" paddingX={1}>
              <Text color="claude" size="caption" weight="semibold">
                {`✦ ${t.rewritten.toUpperCase()}`}
              </Text>
              <Text wrap="wrap">{imp.text}</Text>
              {imp.used.length > 0 && (
                <Box flexDirection="column">
                  {imp.used.map(u => (
                    <Text dimColor size="footnote" wrap="wrap">
                      <Text color="claude" weight="semibold">
                        {u.word}
                      </Text>{' '}
                      · {u.why}
                    </Text>
                  ))}
                </Box>
              )}
              {imp.used.length === 0 && (
                <Text dimColor size="footnote">
                  {t.noneFit}
                </Text>
              )}
              <Box flexDirection="row" gap={2} alignItems="center">
                <Button key="use-improved" variant="primary" onPress={() => void useImproved($)}>
                  {t.useRewrite}
                </Button>
                <Button key="close-improved" plain dimColor onPress={() => void closeImproved($)}>
                  {t.close}
                </Button>
              </Box>
            </Box>
          )}
        </Box>

        {/* ---- Dictionary: search, entries, add ---- */}
        <Box flexDirection="column" gap={1} marginTop={1}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            {heading(t.dictionary)}
            <Text color={bySem ? 'suggestion' : undefined} dimColor={!bySem} size="footnote" tabular>
              {status}
            </Text>
          </Box>
          <Input
            key="q"
            value={q}
            placeholder={t.searchPlaceholder}
            submitLabel={t.meaningLabel}
            autoFocus
            onInput={v => void update($, query, () => v)}
            onSubmit={async v => {
              await update($, query, () => v)
              await searchByMeaning($, v)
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
          )}
        </Box>

        <Box flexDirection="column" gap={1} marginTop={1}>
          {heading(t.addTitle)}
          <Input
            key={`add-${n}`}
            placeholder={t.addPlaceholder}
            submitLabel={t.addLabel}
            onSubmit={async v => {
              if (await add($, v)) await update($, nonce, k => k + 1)
            }}
          />
        </Box>
      </Box>
    )
  })
}
