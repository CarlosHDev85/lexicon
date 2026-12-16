// End-to-end test of the built artifact in headless Chromium, with Claude
// mocked by replaying the saved eval answers through the real page code.
// Run: node artifact/build.mjs && node artifact/test/e2e.mjs [--shots dir]
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
// Playwright is preinstalled globally; require() finds it where import can't.
const { chromium } = createRequire(import.meta.url)('playwright')
const dist = join(here, '../dist')
const outputs = join(here, '../../shared/brain/evals/sample-outputs')
const cases = JSON.parse(readFileSync(join(here, '../../shared/brain/evals/cases.json'), 'utf8'))
const shotsAt = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null
if (shotsAt) mkdirSync(shotsAt, { recursive: true })

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }
const server = createServer((req, res) => {
  const p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'))
  try { res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'text/plain' }); res.end(readFileSync(p)) }
  catch { res.writeHead(404); res.end() }
}).listen(0)
const url = `http://127.0.0.1:${server.address().port}/`

const list = Array.isArray(cases) ? cases : cases.cases
const caseOf = id => list.find(c => c.id === id)
const answers = id => ({ read: readFileSync(join(outputs, `${id}.read.txt`), 'utf8'), weave: readFileSync(join(outputs, `${id}.weave.txt`), 'utf8') })

// A fake window.claude whose sample() streams a canned answer in small chunks.
function mockClaude({ read, weave }) {
  window.__calls = []
  const stream = async (text, opts) => {
    let acc = ''
    for (let i = 0; i < text.length; i += 37) {
      await new Promise(r => setTimeout(r, 4))
      if (opts?.signal?.aborted) throw { code: 'cancelled', text: acc }
      const delta = text.slice(i, i + 37); acc += delta
      opts?.onText?.({ text: acc, delta })
    }
    return { text: acc, truncated: false, modelTierApplied: opts?.modelTier || 'default' }
  }
  const sample = (input, opts) => {
    window.__calls.push({ input, opts: { modelTier: opts?.modelTier, cache: opts?.cache } })
    return stream(/STEP 1\. Read them/.test(input) ? read : weave, opts)
  }
  sample.json = async () => ({})
  sample.limits = async () => ({ maxPromptBytes: 262144 })
  window.claude = { use: async name => (name === 'sample' ? sample : null) }
}

const results = []
const check = async (name, fn) => {
  try { await fn(); results.push(['ok', name]); console.log('ok  ', name) }
  catch (e) { results.push(['FAIL', name]); console.log('FAIL', name, '\n     ', e.message.split('\n')[0]) }
}

const browser = await chromium.launch()
const errors = []
async function open({ mock = true, id = 'angry-dev-bug', viewport = { width: 1360, height: 900 }, scheme = 'light' } = {}) {
  const ctx = await browser.newContext({ viewport, colorScheme: scheme, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()) })
  if (mock) await page.addInitScript(mockClaude, answers(id))
  await page.goto(url)
  await page.waitForFunction(() => window.__lex?.corpus?.length > 0)
  return { page, ctx }
}
const shot = async (page, name) => { if (shotsAt) await page.screenshot({ path: join(shotsAt, name + '.png'), fullPage: false }) }

// 1. First load: example vent and shelf matches, no Claude call yet.
await check('opens mid-use with an example vent and shelf words, no Claude call', async () => {
  const { page, ctx } = await open()
  assert.ok((await page.inputValue('#vent')).length > 50)
  await page.waitForSelector('#cards .card')
  assert.ok(await page.locator('#cards .card').count() >= 3, 'shelf cards for the example')
  assert.equal(await page.evaluate(() => window.__calls.length), 0)
  await shot(page, '1-first-load')
  await ctx.close()
})

// 2. Full flow: vent, read, pick, weave, diff, copy.
await check('vent → read → pick → weave → copy, with the real parsers', async () => {
  const c = caseOf('angry-dev-bug'), a = answers('angry-dev-bug')
  const { page, ctx } = await open()
  await page.fill('#vent', c.vent)
  await page.click('#read')
  await page.waitForFunction(() => !window.__lex.busy && document.querySelectorAll('#cards .card.ai').length > 0 && !document.querySelector('.ghostcard'))
  const expected = a.read.split('\n').filter(l => l.includes('"t":"word"')).length
  assert.equal(await page.locator('#cards .card.ai').count(), expected, 'one card per streamed word: got ' + await page.locator('#cards .card.ai').count() + ' of ' + expected + ' ai=' + await page.evaluate(() => window.__lex.S.ai.length))
  assert.match(await page.textContent('#hearDl'), /refresh token/)
  const call = await page.evaluate(() => window.__calls[0])
  assert.ok(call.input.includes(c.vent), 'read prompt carries the vent')
  await shot(page, '2-read')
  for (const term of c.pick) await page.locator('#cards .card.ai', { has: page.locator('.hw', { hasText: new RegExp(`^${term}$`) }) }).first().click()
  assert.equal(await page.locator('#chips .chip').count(), c.pick.length)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lexicon:mine')).length), c.pick.length, 'picks collected in My words')
  await page.click('#weave')
  await page.waitForFunction(() => !document.querySelector('#out').classList.contains('streaming') && document.querySelector('#used span'))
  const woven = a.weave.split(/\n---\n/)[0].trim()
  assert.equal((await page.innerText('#out')).trim(), woven)
  const weaveCall = await page.evaluate(() => window.__calls.at(-1).input)
  for (const term of c.pick) assert.ok(weaveCall.includes(term), `weave prompt includes ${term}`)
  assert.ok(await page.locator('#out mark').count() >= 2, 'used words highlighted')
  await shot(page, '3-woven')
  await page.click('#diffBtn')
  assert.ok(await page.locator('#out ins').count() > 0, 'diff shows insertions')
  await page.click('#diffBtn')
  await page.click('#copyBtn')
  assert.equal((await page.evaluate(() => navigator.clipboard.readText())).trim(), woven)
  await page.click('#editBtn'); await page.keyboard.press('Control+End'); await page.keyboard.type(' Thanks.'); await page.click('#editBtn')
  assert.match(await page.evaluate(() => window.__lex.S.woven.prompt), /Thanks\.$/)
  await page.click('#undoBtn')
  assert.equal(await page.evaluate(() => window.__lex.S.woven.prompt), woven, 'undo restores')
  await ctx.close()
})

// 3. Languages: EN, ES, and Auto detecting a Spanish vent.
await check('EN, ES and Auto (detects Spanish) switch the whole UI', async () => {
  const c = caseOf('spanish-vent')
  const { page, ctx } = await open({ id: 'spanish-vent' })
  await page.click('#langs [data-l=en]'); assert.equal(await page.textContent('#t-read'), 'Read me')
  await page.click('#langs [data-l=es]'); assert.equal(await page.textContent('#t-read'), 'Léeme')
  await page.click('#langs [data-l=auto]')
  await page.fill('#vent', 'make me a dashboard for my sales team, but pretty'); await page.waitForTimeout(300)
  assert.equal(await page.textContent('#t-read'), 'Read me')
  await page.fill('#vent', c.vent); await page.waitForTimeout(300)
  assert.equal(await page.textContent('#t-read'), 'Léeme')
  await page.click('#read')
  await page.waitForFunction(() => !window.__lex.busy && document.querySelectorAll('#cards .card.ai').length > 0 && !document.querySelector('.ghostcard'))
  assert.match(await page.evaluate(() => window.__calls[0].input), /same language the vent is written in/)
  await shot(page, '4-spanish-auto')
  await ctx.close()
})

// 4. Without Claude, the shelf still works and the page says so.
await check('outside Claude: offline note, shelf still searchable', async () => {
  const { page, ctx } = await open({ mock: false })
  await page.waitForSelector('#offline.on')
  await page.click('#shelfBtn')
  await page.fill('#dSearch', 'cluttered')
  assert.ok(await page.locator('#dCards .card').count() > 0)
  await page.locator('#dCards .card').first().click()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lexicon:mine')).length), 1)
  await shot(page, '5-shelf')
  await ctx.close()
})

// 5. Layout at phone width and in dark mode; no sideways scroll.
for (const [w, scheme] of [[400, 'light'], [720, 'dark'], [1360, 'dark']]) {
  await check(`no sideways scroll at ${w}px ${scheme}`, async () => {
    const { page, ctx } = await open({ viewport: { width: w, height: 860 }, scheme })
    await page.waitForSelector('#cards .card')
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(over <= 0, `overflow ${over}px`)
    await shot(page, `6-${w}-${scheme}`)
    await ctx.close()
  })
}

await check('no script errors on any page', async () => { assert.deepEqual(errors, []) })

await browser.close(); server.close()
const failed = results.filter(r => r[0] === 'FAIL').length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
