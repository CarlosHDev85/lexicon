#!/usr/bin/env node
// Drives the built artifact/index.html in Chromium with a mocked window.claude
// and asserts on the whole flow. Exits non-zero on the first failure.
//   node build.mjs && node test.mjs
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
let chromium
try {
  ;({ chromium } = require('playwright'))
} catch {
  ;({ chromium } = require('/opt/node22/lib/node_modules/playwright'))
}

const here = dirname(fileURLToPath(import.meta.url))
const page_url = pathToFileURL(join(here, 'index.html')).href
const SHOTS = process.env.LEXICON_SHOTS || '/tmp/claude-0/s/098032880654/scratchpad/shots'
mkdirSync(SHOTS, { recursive: true })

const SPILL =
  'ok so I want like a dashboard thing for my gym app, it should look sick and not boring, show the workouts and progress and stuff, make it fast and dont break anything that already works'

const READING = [
  { lang: 'en', intent: 'You want a gym dashboard with real visual punch that shows workouts and progress, loads fast, and leaves everything that works today alone.' },
  { w: 'art direction', kind: 'sharpen', d: 'One chosen look that every colour, font and picture follows.', why: '"Look sick and not boring" needs a named look, or you get the default.', eg: 'pick one bold art direction and hold it across the whole dashboard' },
  { w: 'at a glance', kind: 'sharpen', d: 'Understood in one look, without reading.', why: 'It is what you mean by showing "progress and stuff".', eg: 'this week’s progress should read at a glance' },
  { w: 'visual hierarchy', kind: 'craft', d: 'Arranging things so the eye knows what matters first.', why: 'Workouts and progress compete; one has to win.', eg: 'give it a clear visual hierarchy, today’s workout first' },
  { w: 'data visualization', kind: 'craft', d: 'Turning numbers into pictures people can read.', why: 'Progress is numbers over time.', eg: 'use data visualization for progress, not tables' },
  { w: 'regression', kind: 'bar', d: 'A change that breaks something that used to work.', why: 'Your "dont break anything that already works", in one word.', eg: 'no regressions: every existing screen still works' },
  { w: 'performance budget', kind: 'bar', d: 'A limit on how slow or heavy a page is allowed to be.', why: '"Make it fast" becomes something you can check.', eg: 'set a performance budget: usable in under a second' },
  { w: 'bento grid', kind: 'spark', d: 'A layout of cards of different sizes that fit together like a lunch box.', why: 'A modern way to show several stats without a boring table.', eg: 'lay the stats out as a bento grid' },
  { w: 'streak', kind: 'spark', d: 'A count of days in a row you kept a habit going.', why: 'Gym progress people actually feel.', eg: 'show the current workout streak up top' },
]
const MORE = [
  { w: 'sparkline', kind: 'craft', d: 'A tiny chart with no labels that shows a trend in the space of a word.', why: 'Progress in very little room.', eg: 'add a sparkline next to each lift' },
  { w: 'skeleton screen', kind: 'spark', d: 'A grey outline of the page shown while the real content loads.', why: 'Makes "fast" feel fast.', eg: 'show a skeleton screen while workouts load' },
]
const WOVEN =
  '<woven>\nok so I want like a dashboard thing for my gym app, pick one bold art direction so it looks sick and not boring, lay the workouts and progress out as a bento grid, make it fast and no regressions on anything that already works\n</woven>\n' +
  '{"w":"art direction","used":true,"note":"gives \\"look sick\\" a name"}\n' +
  '{"w":"bento grid","used":true,"note":"replaces \\"show the workouts and progress and stuff\\""}\n' +
  '{"w":"regression","used":true,"note":"replaces \\"dont break anything\\""}\n' +
  '{"w":"streak","used":false,"note":"you did not ask for streaks"}\n'

// What the page sees as window.claude. `how` picks the behaviour under test.
const mock = how => `
  window.__calls = []
  window.__dict = { started: 0 }
  const reading = ${JSON.stringify(READING)}, more = ${JSON.stringify(MORE)}, woven = ${JSON.stringify(WOVEN)}
  const sleep = ms => new Promise(r => setTimeout(r, ms))
  const sample = async (input, opts = {}) => {
    window.__calls.push({ input, tier: opts.modelTier })
    await sleep(40)
    if (${JSON.stringify(how)} === 'denied') throw { code: 'not_granted', message: 'no' }
    if (${JSON.stringify(how)} === 'limited') throw { code: 'rate_limited', message: 'slow down' }
    const kind = window.__next || 'read'
    const full = kind === 'weave' ? woven : (kind === 'more' ? more : reading).map(x => JSON.stringify(x)).join('\\n')
    let text = ''
    const step = Math.ceil(full.length / 9)
    for (let i = 0; i < full.length; i += step) {
      if (opts.signal?.aborted) throw { code: 'cancelled', message: 'stopped', text }
      text = full.slice(0, i + step)
      opts.onText?.({ text, delta: full.slice(i, i + step) })
      await sleep(window.__slow ? 400 : 25)
    }
    return { text: full, truncated: false, modelTierApplied: opts.modelTier || 'default' }
  }
  const handlers = {}
  const dictation = {
    start: async () => { window.__dict.started++; handlers.state?.({ state: 'listening' }) },
    stop: async () => { handlers.state?.({ state: 'idle', reason: 'stopped' }) },
    onPartial: fn => (handlers.partial = fn),
    onFinal: fn => (handlers.final = fn),
    onState: fn => (handlers.state = fn),
  }
  window.__say = text => { handlers.partial?.({ text }); handlers.final?.({ text }) }
  window.claude = { use: async name => ${JSON.stringify(how)} === 'null' ? null : name === 'sample' ? sample : name === 'dictation' ? dictation : null }
`

let failures = 0
let checks = 0
const ok = (cond, what) => {
  checks++
  if (cond) console.log(`  pass  ${what}`)
  else {
    failures++
    console.log(`  FAIL  ${what}`)
  }
}

const browser = await chromium.launch()
const open = async ({ how = 'ok', width = 1280, height = 800, scheme = 'light', claude = true } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: scheme, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text()) && errors.push(m.text()))
  if (claude) await page.addInitScript(mock(how))
  await page.goto(page_url)
  await page.waitForSelector('#draft')
  await page.waitForTimeout(350)
  return { page, ctx, errors }
}
const shot = (page, name, full = false) => page.screenshot({ path: join(SHOTS, name + '.png'), fullPage: full })
const count = (page, sel) => page.locator(sel).count()
const text = (page, sel) => page.locator(sel).first().innerText()

// Reads the prompt, picks three words, and weaves them in.
const toWoven = async page => {
  await page.fill('#draft', SPILL)
  await page.waitForTimeout(300)
  await page.click('#find')
  await page.waitForSelector('#find:not(.busy)')
  for (const k of ['art direction', 'bento grid', 'regression', 'streak']) await page.click(`.entry[data-key="${k}"]`)
  await page.evaluate(() => (window.__next = 'weave'))
  await page.locator('#weave:visible, #weave-bar:visible').first().click()
  await page.waitForSelector('#copy')
}

console.log('\n1. at rest, then the whole flow (desktop, light)')
{
  const { page, errors } = await open()
  ok((await page.inputValue('#draft')).startsWith('ok so I want'), 'opens with the example spill in the input')
  ok((await text(page, '#example')).includes('EXAMPLE') || (await text(page, '#example')).toLowerCase().includes('example'), 'the example is marked as one')
  ok((await count(page, '.entry')) >= 1, 'house words for the example show with no model call')
  ok((await page.evaluate(() => window.__calls.length)) === 0, 'nothing was sent to Claude at load')
  ok((await text(page, '.cost')).includes('free'), 'says once what is free and what uses Claude')
  await shot(page, '01-rest-light')

  await page.fill('#draft', SPILL)
  await page.waitForTimeout(300)
  await page.evaluate(() => (window.__slow = true))
  await page.focus('#draft')
  await page.keyboard.press('Control+Enter')
  await page.waitForSelector('#stop-read')
  await page.waitForFunction(() => document.querySelector('#intent')?.textContent?.startsWith('You want'))
  const midway = await count(page, '.entry[data-from="model"]')
  ok(true, 'Ctrl+Enter starts the reading, with a Stop control')
  await page.waitForSelector('#find:not(.busy)', { timeout: 15000 })
  await page.evaluate(() => (window.__slow = false))
  const total = await count(page, '.entry[data-from="model"]')
  ok(total === 8, `all 8 streamed words arrive as entries (got ${total})`)
  ok(midway < total, `entries appeared one at a time while streaming (${midway} midway, ${total} at the end)`)
  ok((await text(page, '#intent')).startsWith('You want a gym dashboard'), 'shows what it heard first')
  ok((await count(page, '.group')) === 4, 'entries are grouped under the four kinds')
  ok((await text(page, '#group-bar .kind')).toUpperCase().includes('RAISE THE BAR'), 'groups use the shared kind names')
  ok((await count(page, '.entry .eg mark')) >= 6, 'the word is marked inside its example')
  ok((await page.evaluate(() => window.__calls[0].input)).includes(SPILL), 'the suggest prompt carried the spill')
  ok((await text(page, '#find')) === 'More words', 'once read, the button offers more words')
  await shot(page, '02-words-light')

  await page.click('.entry[data-key="art direction"]')
  await page.click('.entry[data-key="bento grid"]')
  await page.focus('.entry[data-key="regression"]')
  await page.keyboard.press('Space')
  await page.focus('.entry[data-key="streak"]')
  await page.keyboard.press('Enter')
  ok((await count(page, '.entry.picked[aria-checked="true"]')) === 4, 'click, Space and Enter all pick an entry')
  ok((await text(page, '#picked-n')) === '4 picked', 'picked words gather in the margin with a count')
  ok((await count(page, '.pick')) === 4, 'the margin lists each picked word')
  ok((await page.evaluate(() => document.activeElement?.dataset?.key)) === 'streak', 'keyboard focus stays on the entry after picking')
  await page.waitForTimeout(450)
  await shot(page, '03-picked-light')

  await page.click('#keep-0')
  ok((await text(page, '#shelf-count')) === '1', 'Keep puts a picked word on the shelf')
  ok((await count(page, '.entry[data-key="art direction"] .src.owned')) === 1, 'an offered word already on the shelf is labelled, not hidden')

  await page.evaluate(() => (window.__next = 'weave'))
  await page.click('#weave')
  await page.waitForSelector('#copy')
  const woven = await text(page, '#woven-text')
  ok(woven.includes('no regressions on anything that already works'), 'the woven prompt is shown')
  const markedWords = await page.locator('#woven-text mark').allInnerTexts()
  ok(markedWords.join('|') === 'art direction|bento grid|regressions', `woven words are marked in place (${markedWords.join(', ')})`)
  ok((await count(page, '#notes li.used')) === 3 && (await count(page, '#notes li.skipped')) === 1, 'notes say which words were worked in and which were left out')
  ok((await text(page, '#shelf-count')) === '4', 'weaving keeps the picked words on the shelf')
  ok((await text(page, '#kept-note')) === 'Kept 3 new words', 'a quiet line says how many new words were kept')
  const sent = await page.evaluate(() => window.__calls[window.__calls.length - 1].input)
  ok(sent.includes('bento grid') && sent.includes(SPILL), 'the weave prompt carried the spill and the picked words')
  await shot(page, '04-woven-light')

  await page.click('#copy')
  await page.waitForFunction(() => document.querySelector('#copy')?.textContent === 'Copied')
  ok((await page.evaluate(() => navigator.clipboard.readText())) === woven, 'Copy puts the woven prompt on the clipboard')

  await page.click('#aloud-open')
  await page.waitForSelector('#aloud')
  ok((await count(page, '#aloud .aloud-text mark')) === 3, 'the read-aloud view shows the prompt large, with its marks')
  await page.waitForTimeout(300)
  await shot(page, '05-aloud-light')
  await page.keyboard.press('Escape')
  ok((await count(page, '#aloud')) === 0, 'Escape closes the read-aloud view')

  await page.click('#keep-editing')
  ok((await page.inputValue('#draft')) === woven, 'Keep editing moves the woven text into the input')
  ok((await count(page, '.pick.lit')) === 3, 'picked words light up when the draft uses them')

  await page.fill('#draft', SPILL)
  await page.waitForTimeout(300)
  await page.click('#find')
  await page.waitForSelector('#find:not(.busy)')
  await page.evaluate(() => (window.__next = 'more'))
  await page.click('#find')
  await page.waitForSelector('#find:not(.busy)')
  ok((await count(page, '.entry[data-from="model"]')) === 10, 'More words adds to the page instead of replacing it')
  const moreInput = await page.evaluate(() => window.__calls[window.__calls.length - 1].input)
  ok(moreInput.includes('visual hierarchy'), 'the second ask names the words already shown, to skip them')

  await page.click('#shelf-btn')
  await page.waitForSelector('#drawer')
  ok((await count(page, '#drawer > .kept > .kept-item')) === 4, 'the shelf drawer lists the kept words with definitions')
  await page.waitForTimeout(350)
  await shot(page, '06-shelf-light')
  await page.click('#shelf-remove-0')
  ok((await text(page, '#shelf-count')) === '3', 'a kept word can be removed')
  await page.click('#drawer-close')

  await page.reload()
  await page.waitForSelector('#draft')
  ok((await text(page, '#shelf-count')) === '3', 'the shelf survives a reload')

  await page.click('#mode-es')
  ok((await text(page, '#spill-h')).toUpperCase() === 'SUÉLTALO', 'Español switches the interface to Spanish')
  ok((await page.inputValue('#draft')).startsWith('necesito una pantalla'), 'and swaps the example for a Spanish one')
  await page.click('#mode-auto')
  await page.fill('#draft', 'quiero que la pantalla se vea bien bonita y que no rompas nada de lo que ya funciona')
  await page.waitForTimeout(350)
  ok((await text(page, '#find')) === 'Busca mis palabras', 'Auto follows the language being typed')
  ok(errors.length === 0, `no page errors (${errors.join(' / ') || 'none'})`)
  await page.context().close()
}

console.log('\n2. stop, dictation')
{
  const { page, errors } = await open()
  await page.fill('#draft', SPILL)
  await page.evaluate(() => (window.__slow = true))
  await page.click('#find')
  await page.waitForFunction(() => document.querySelectorAll('.entry[data-from="model"]').length >= 3)
  await page.click('#stop-read')
  await page.waitForSelector('#find:not(.busy)')
  const n = await count(page, '.entry[data-from="model"]')
  ok(n >= 3 && n < 8, `Stop ends the reading and keeps what arrived (${n} entries)`)
  await page.evaluate(() => (window.__slow = false))
  ok((await count(page, '#mic')) === 1, 'the mic shows when dictation is offered')
  await page.click('#mic')
  ok((await page.evaluate(() => window.__dict.started)) === 1 && (await page.getAttribute('#mic', 'aria-pressed')) === 'true', 'pressing it starts dictation')
  await page.evaluate(() => window.__say('and add a streak counter'))
  ok((await page.inputValue('#draft')).endsWith('already works and add a streak counter'), 'spoken words are appended to the draft')
  ok(errors.length === 0, `no page errors (${errors.join(' / ') || 'none'})`)
  await page.context().close()
}

console.log('\n3. dark theme')
{
  const { page, errors } = await open({ scheme: 'dark' })
  await shot(page, '07-rest-dark')
  await toWoven(page)
  await page.waitForTimeout(500)
  await shot(page, '08-woven-dark')
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  ok(bg === 'rgb(12, 17, 32)', `dark palette applies (${bg})`)
  ok(errors.length === 0, `no page errors (${errors.join(' / ') || 'none'})`)
  await page.context().close()
}

console.log('\n4. phone, 390 wide')
{
  const { page, errors } = await open({ width: 390, height: 844 })
  await shot(page, '09-rest-phone')
  ok((await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)), 'the page does not scroll sideways')
  await page.fill('#draft', SPILL)
  await page.waitForTimeout(300)
  await page.click('#find')
  await page.waitForSelector('#find:not(.busy)')
  await page.click('.entry[data-key="art direction"]')
  await page.click('.entry[data-key="regression"]')
  ok(await page.isVisible('#weave-bar'), 'with words picked, Weave rides at the bottom of the screen')
  await page.locator('.entry[data-key="art direction"]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(450)
  await shot(page, '10-picked-phone')
  await page.evaluate(() => (window.__next = 'weave'))
  await page.click('#weave-bar')
  await page.waitForSelector('#copy')
  await page.locator('#woven').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await shot(page, '11-woven-phone')
  ok((await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)), 'still no sideways scroll with results on screen')
  await shot(page, '12-full-phone', true)
  ok(errors.length === 0, `no page errors (${errors.join(' / ') || 'none'})`)
  await page.context().close()
}

console.log('\n5. without Claude')
for (const [label, opts] of [['use() resolves null', { how: 'null' }], ['no window.claude at all', { claude: false }]]) {
  const { page, errors } = await open(opts)
  await page.waitForSelector('#no-claude')
  ok((await text(page, '#no-claude')).includes('still work'), `${label}: says plainly that Claude is not here and what still works`)
  ok((await count(page, '#find')) === 0 && (await count(page, '#mic')) === 0, `${label}: the Claude buttons and the mic are gone`)
  ok((await count(page, '.entry')) >= 1, `${label}: house words still show`)
  await page.click('.entry >> nth=0')
  ok((await count(page, '.pick')) === 1 && (await count(page, '#weave')) === 0, `${label}: picking works, and no Weave is offered`)
  const w = await text(page, '.pick-w .ink')
  await page.fill('#draft', `please use ${w} here`)
  ok((await count(page, '.pick.lit')) === 1, `${label}: retelling lights the picked word up`)
  if (label.startsWith('no window')) await shot(page, '13-no-claude')
  ok(errors.length === 0, `${label}: no page errors (${errors.join(' / ') || 'none'})`)
  await page.context().close()
}

console.log('\n6. Claude refuses')
{
  const a = await open({ how: 'denied' })
  await a.page.fill('#draft', SPILL)
  await a.page.click('#find')
  await a.page.waitForSelector('#no-claude')
  ok((await count(a.page, '#find')) === 0, 'not_granted hides the Claude features for this view')
  ok((await text(a.page, '#no-claude')).includes('still work'), 'and says the house words still work')
  await a.page.context().close()
  const b = await open({ how: 'limited' })
  await b.page.fill('#draft', SPILL)
  await b.page.click('#find')
  await b.page.waitForSelector('.status .warn')
  ok((await text(b.page, '.status .warn')).includes('try again'), 'rate_limited says to wait, and keeps the button')
  ok((await count(b.page, '#find')) === 1 && (await b.page.evaluate(() => window.__calls.length)) === 1, 'and does not retry by itself')
  await b.page.context().close()
}

await browser.close()
console.log(`\n${checks - failures}/${checks} checks passed`)
process.exit(failures ? 1 : 0)
