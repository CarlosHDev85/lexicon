import { localEdit, localWords } from './local'
import { marks, norm, readReading, readWoven, tongue, type Offer, type Woven } from '../../hooks/core'
import { suggestPrompt } from '../../hooks/playbook-suggest'
import { weavePrompt } from '../../hooks/playbook-weave'
import { language, labels, examples } from './language'
import { orbit } from './orbit'
import { dictation } from './dictation'

const $ = (id: string) => document.getElementById(id)!
const button = (id: string) => $(id) as HTMLButtonElement
const draft = $('draft') as HTMLTextAreaElement
const model = $('model') as HTMLSelectElement
const dialog = document.querySelector('dialog')!
const content = $('content')
const status = $('status')
let lang = language()
let v = labels(lang)
const local = location.hostname === '127.0.0.1'
const endpoint = local ? location.origin : 'http://127.0.0.1:4317'
const shelfKey = 'lexicon.orbit.shelf.v1'
const same = (a: Offer, b: Offer) => norm(a.w) === norm(b.w)
const demoFor = (text: string) => examples.es.find(e => e.draft === text) ?? examples.en.find(e => e.draft === text)
const starters = (): Offer[] => examples[lang].map(({ w, kind, d, eg }) => ({ w, kind, d, eg, why: '', from: 'bank' }))
let intro = starters()
let list = intro, index = 0, picked: Offer[] = [], shelf: Offer[] = []
let connected = false, searched = '', listening = false
let request: AbortController | null = null
try {
  const items = JSON.parse(localStorage.getItem(shelfKey) || '[]')
  if (Array.isArray(items)) shelf = items.filter(o => typeof o?.w === 'string' && typeof o.d === 'string' && typeof o.eg === 'string' && Object.hasOwn(v.kind, o.kind))
} catch { /* Keep this visit's shelf in memory. */ }

function node(tag: string, text: string, action?: () => void) {
  const el = document.createElement(tag)
  el.textContent = text
  if (action) el.onclick = action
  return el
}
function open(title: string, ...items: HTMLElement[]) {
  $('heading').textContent = title
  content.replaceChildren(...items)
  dialog.showModal()
}
$('close').onclick = () => dialog.close()

function translate() {
  document.documentElement.lang = lang
  document.title = v.title
  for (const l of ['es', 'en']) $(l).setAttribute('aria-pressed', String(lang === l))
  for (const [id, label] of Object.entries({
    'shelf-label': v.shelf, spill: v.spill, 'find-label': v.find, 'margin-label': v.margin,
    more: v.more, reset: v.again, save: v.keep, retell: v.retell, hint: v.hint,
  })) $(id).textContent = label
  $('credit').querySelector('span')!.textContent = v.original
  $('empty').querySelector('h2')!.textContent = v.noResults
  $('empty').querySelector('p')!.textContent = v.retry
  const pause = $('pause').getAttribute('aria-pressed') === 'true' ? v.resume : v.pause
  for (const [id, label] of Object.entries({
    languages: v.language, model: v.model, mic: v.dictation, prev: v.prev, next: v.next,
    close: v.close, nav: v.words, pause,
  })) $(id).setAttribute('aria-label', label)
  $('mic').title = v.dictation
  $('pause').title = pause
}

for (const l of ['es', 'en'] as const) $(l).onclick = () => {
  if (l === lang) return
  lang = l
  try { localStorage.setItem('lexicon.language', lang) } catch { /* This visit only. */ }
  v = labels(lang)
  const idle = list === intro && !picked.length
  intro = starters()
  if (idle) list = intro
  status.textContent = ''
  translate()
  show()
}

function controls() {
  const busy = listening || !!request
  draft.readOnly = busy
  model.disabled = busy
  button('mic').disabled = !!request
  button('find').disabled = listening
  for (const id of ['es', 'en', 'prev', 'next', 'connect', 'weave', 'reset', 'more', 'shelf', 'retell', 'pick', 'word']) button(id).disabled = busy
  $('source').textContent = connected ? model.selectedOptions[0].text + ' · ' + v.paid : v.local
  $('connect').textContent = connected ? v.disconnect : v.connectKey
  $('more').hidden = !connected || !searched || searched !== draft.value
  $('reset').hidden = !draft.value && !picked.length && list === intro
  $('hint').hidden = !!picked.length
  $('weave').hidden = !picked.length || !draft.value.trim()
  const sample = picked.length === 1 && picked[0].w === demoFor(draft.value)?.w
  $('weave').textContent = sample || connected || localEdit(draft.value, picked, lang) ? v.improve : v.connectForEdit
  $('retell').hidden = !picked.length
  $('save').hidden = !picked.some(o => !shelf.some(p => same(o, p)))
  $('count').textContent = shelf.length ? String(shelf.length) : ''
}
function margin() {
  const used = marks(draft.value, picked.map(o => o.w))
  $('picks').replaceChildren(...picked.map(o => {
    const lit = used.some(m => m.w === o.w)
    const chip = node('button', (lit ? '✓ ' : '') + o.w + '  ×', () => toggle(o))
    chip.className = lit ? 'chip lit' : 'chip'
    chip.title = v.unpick
    return chip
  }))
  controls()
}
function show() {
  const o = list[index]
  const article = document.querySelector('article')!
  article.hidden = $('nav').hidden = !o
  $('empty').hidden = !!o
  if (!o) {
    $('credit').hidden = true
    draft.placeholder = v.placeholder
    margin()
    return
  }
  const demo = list === intro ? examples[lang][index] : demoFor(draft.value)
  const preview = demo && demo.w === o.w && (!draft.value || draft.value === demo.draft)
  draft.placeholder = list === intro ? examples[lang][index].draft : v.placeholder
  $('credit').hidden = !preview
  const link = document.querySelector<HTMLAnchorElement>('#credit a')!
  link.hidden = true
  if (preview && demo?.seconds) {
    link.textContent = examples.en.includes(demo) ? v.originalClip : v.translatedClip
    link.href = 'https://www.youtube.com/watch?v=9Ua34HrWjXc&t=' + demo.seconds + 's'
    link.hidden = false
  }
  $('credit').firstElementChild!.toggleAttribute('hidden', !link.hidden)
  const length = o.w.length
  article.dataset.size = length > 22 ? 'huge' : length > 13 ? 'long' : length > 8 ? 'medium' : 'short'
  $('word').textContent = o.w
  $('kind').textContent = v.kind[o.kind]?.name || v.shelf
  $('definition').textContent = o.d
  $('after').textContent = preview ? v.preview : v.usage
  const revision = !preview && !connected && list !== intro && o.from === 'bank' ? localEdit(draft.value, [o], lang) : null
  const usage = revision || o.eg
  if (revision) $('after').textContent = v.preview
  const at = usage.indexOf(o.w)
  if (at < 0) $('example').textContent = usage
  else $('example').replaceChildren(usage.slice(0, at), node('strong', o.w), usage.slice(at + o.w.length))
  $('why').textContent = o.why
  $('position').textContent = (index + 1) + ' / ' + list.length
  $('next').hidden = $('prev').hidden = list.length < 2
  const selected = picked.some(p => same(o, p))
  for (const id of ['word', 'pick']) $(id).setAttribute('aria-pressed', String(selected))
  $('pick').setAttribute('aria-label', $('word').title = selected ? v.unpick : v.pick)
  $('plus').setAttribute('d', selected ? 'M6 13l4 4 8-9' : 'M6 13h12M12 7v12')
  margin()
}
function move(by: number) {
  index = (index + by + list.length) % list.length
  show()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    document.querySelector('article')!.animate([{ opacity: .12, transform: 'translateY(7px)' }, { opacity: 1 }], 460)
}
function toggle(o: Offer) {
  if (request || listening) return
  if (!draft.value && list === intro && !picked.some(p => same(o, p))) draft.value = examples[lang][index].draft
  picked = picked.some(p => same(o, p)) ? picked.filter(p => !same(o, p)) : [...picked, o]
  show()
}
$('word').onclick = $('pick').onclick = () => toggle(list[index])
$('prev').onclick = () => move(-1)
$('next').onclick = () => move(1)
draft.oninput = () => {
  status.textContent = list === intro && draft.value && !picked.length ? v.typeHint : ''
  searched = ''
  $('credit').hidden = true
  $('after').textContent = v.usage
  if (list[index]) $('example').textContent = list[index].eg
  margin()
}
$('reset').onclick = () => {
  draft.value = searched = status.textContent = ''
  picked = []
  list = intro
  index = 0
  show()
  draft.focus()
}
$('retell').onclick = () => {
  status.textContent = v.retellHelp
  draft.focus()
  draft.setSelectionRange(draft.value.length, draft.value.length)
}
function save() {
  shelf.unshift(...picked.filter(o => !shelf.some(p => same(o, p))).map(o => ({ ...o, why: '' })))
  persist()
}
function persist() {
  try { localStorage.setItem(shelfKey, JSON.stringify(shelf)) }
  catch { status.textContent = v.temporary }
  controls()
}
$('save').onclick = save
$('shelf').onclick = () => {
  const input = node('input', '') as HTMLInputElement
  input.placeholder = v.filter
  input.setAttribute('aria-label', input.placeholder)
  const entries = node('div', '')
  function filter() {
    entries.replaceChildren()
    for (const o of shelf.filter(o => norm(o.w + ' ' + o.d).includes(norm(input.value)))) {
      const row = node('section', '')
      const actions = node('div', '')
      actions.className = 'row'
      actions.append(node('button', v.use, () => {
        dialog.close()
        list = [o]
        index = 0
        if (!picked.some(p => same(o, p))) picked.push(o)
        show()
      }), node('button', v.remove, () => {
        shelf = shelf.filter(p => !same(o, p))
        persist()
        filter()
      }))
      row.append(node('strong', o.w), node('p', o.d), actions)
      entries.append(row)
    }
    if (!entries.childElementCount) entries.textContent = shelf.length ? v.empty : v.shelfEmpty
  }
  input.oninput = filter
  filter()
  open(v.shelf, input, entries)
  input.focus()
}

function disconnect() {
  connected = false
  searched = ''
  status.textContent = ''
  controls()
}
model.onchange = disconnect
function post(path: string, input?: string) {
  return fetch(endpoint + path, {
    method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: model.value, input }),
    signal: request?.signal ?? AbortSignal.timeout(5000),
  })
}
$('connect').onclick = () => {
  if (connected) {
    disconnect()
    status.textContent = v.disconnected
    return
  }
  const name = model.value === 'luna' ? 'OpenAI · GPT-6 Luna' : 'Anthropic · Claude Haiku 5.5'
  const message = node('p', '')
  message.setAttribute('role', 'status')
  const check = node('button', v.connect, async () => {
    message.textContent = v.checking
    try {
      const response = await post('/connect')
      if (!dialog.open || !check.isConnected) return
      if (response.status !== 204) throw Error()
      connected = true
      dialog.close()
      controls()
      status.textContent = v.connected
    } catch { message.textContent = v.missing }
  })
  check.className = 'lime'
  const download = node('a', v.download) as HTMLAnchorElement
  download.href = './server.mjs'
  download.download = 'server.mjs'
  open(name, node('p', v.cost),
    ...(local ? [] : [download]),
    node('p', local ? v.localSetup : v.setup),
    node('code', (local ? 'node web/server.mjs ' + model.value : 'node server.mjs ' + model.value + ' --web') + (lang === 'en' ? ' --en' : '')),
    node('p', v.keyOnly), check, message)
}

function woven(result: Woven, demo = false) {
  save()
  const output = node('p', '')
  let start = 0
  for (const m of marks(result.text, picked.map(o => o.w))) {
    output.append(result.text.slice(start, m.start), node('mark', result.text.slice(m.start, m.end)))
    start = m.end
  }
  output.append(result.text.slice(start))
  const copy = node('button', v.copy, async () => {
    try { await navigator.clipboard.writeText(result.text); copy.textContent = v.copied }
    catch { copy.textContent = v.copyManually }
  })
  const actions = node('div', '')
  actions.className = 'row'
  actions.append(copy, node('button', v.keepEditing, () => {
    draft.value = result.text
    draft.dispatchEvent(new Event('input'))
    dialog.close()
    draft.focus()
  }))
  open(demo ? v.demoResult : v.result, output, actions,
    ...result.notes.map(n => node('p', (n.used ? '✓ ' : v.skipped + ' · ') + n.w + ' — ' + n.note)))
}

async function search(action: 'find' | 'more' | 'weave') {
  if (request) { request.abort(); return }
  if (!draft.value.trim() && list === intro) draft.value = draft.placeholder
  const prompt = draft.value
  if (!prompt.trim()) { status.textContent = v.noDraft; draft.focus(); return }
  const more = action === 'more'
  const skip = more ? list.map(o => o.w) : []
  let results: Offer[] = []
  status.textContent = ''
  const demo = demoFor(prompt)
  if (action === 'weave' && demo && picked.length === 1 && picked[0].w === demo.w) {
    return woven({ text: demo.eg, notes: [] }, true)
  }
  if (action === 'weave' && !connected) {
    const text = localEdit(prompt, picked, lang)
    if (text) return woven({ text, notes: [] })
    $('connect').click()
    return
  }
  if (!connected || (demo && action === 'find')) {
    results = localWords(prompt, lang)
    if (demo) {
      const { w, d, eg, kind } = demo
      results = [{ w, d, eg, kind, why: '', from: 'bank' }, ...results.filter(o => o.w !== w)]
    }
    searched = ''
  } else {
    request = new AbortController()
    const label = Array.from($('find').childNodes)
    $('find').textContent = v.stop
    status.textContent = action === 'weave' ? v.weaving : v.finding
    controls()
    try {
      const input = action === 'weave'
        ? weavePrompt({ prompt, words: picked, lang: 'auto' })
        : suggestPrompt({ prompt, lang: 'auto', count: 6, skip })
      const response = await post('/sample', input)
      if (!response.ok) {
        status.textContent = v.errors[response.status] || v.failure
        return
      }
      const text = await response.text()
      status.textContent = ''
      if (action === 'weave') {
        const result = readWoven(text)
        if (!result || !text.includes('</woven>')) throw Error()
        return woven(result)
      }
      const reading = readReading(text, tongue('auto', prompt, lang), skip)
      results = reading.offers
      if (!results.length) throw Error()
      status.textContent = reading.intent
      searched = prompt
    } catch {
      status.textContent = request.signal.aborted ? v.stopped : v.failure
      return
    } finally {
      request = null
      $('find').replaceChildren(...label)
      controls()
    }
  }
  index = more ? list.length : 0
  list = more ? [...list, ...results] : results
  show()
  if (!results.length) status.textContent = v.noResults
}
$('find').onclick = () => void search('find')
$('more').onclick = () => void search('more')
$('weave').onclick = () => void search('weave')
dictation(draft, button('mic'), status, () => v, (message, start) => {
  open(v.dictation, node('p', message), node('button', v.dictate, () => { dialog.close(); start() }))
}, active => { listening = active; controls() })
translate()
show()
orbit(document.querySelector('canvas')!, button('pause'), () => v, () => { if (list === intro) move(1) })
