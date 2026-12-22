import assert from 'node:assert/strict'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { connector } from './server.mjs'

const site = 'https://lexicon.vidral.net'
const preview = new URL('./preview/', import.meta.url)
mkdirSync(preview, { recursive: true })
const key = randomUUID()
let calls = 0, failure = 0, invalid = false
function mock(provider) {
  return async (url, options) => {
    const luna = provider === 'luna'
    const body = JSON.parse(options.body)
    calls++
    invalid ||= options.redirect !== 'error' || options.body.includes(key) ||
      (luna ? url !== 'https://api.openai.com/v1/responses' || body.model !== 'gpt-6-luna' ||
        body.store !== false || options.headers.authorization !== 'Bearer ' + key || 'x-api-key' in options.headers
        : url !== 'https://api.anthropic.com/v1/messages' || body.model !== 'claude-haiku-5-5' ||
        options.headers['x-api-key'] !== key || 'authorization' in options.headers)
    if (failure) return new Response(key, { status: failure })
    const prompt = body.input ?? body.messages[0].content
    const text = prompt.includes('<woven>')
      ? '<woven>Reduce la fricción del pedido.</woven>\n{"w":"fricción","used":true,"note":"en pocos pasos"}'
      : '{"lang":"es","intent":"Quieres simplificar el pedido."}\n' + JSON.stringify({
        w: prompt.includes('They already have') ? 'fluidez' : 'fricción',
        d: 'Esfuerzo necesario.', eg: 'Reduce la fricción.', why: '<img src=x onerror=alert(1)>', kind: 'sharpen',
      })
    return Response.json(luna
      ? { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }
      : { stop_reason: 'end_turn', content: [{ type: 'text', text }] })
  }
}

const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const pages = []
async function pageFor(width, reduced = false, bridge = '', locale = 'es-MX') {
  const page = await browser.newPage({ locale, viewport: { width, height: width < 600 ? 844 : 830 },
    reducedMotion: reduced ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'] })
  pages.push(page)
  page.setDefaultTimeout(6500)
  page.on('pageerror', e => errors.push(e.name))
  page.on('console', m => {
    if (m.text().includes(key)) invalid = true
    if (m.type() === 'error' && !/Failed to load resource:.*(401|429)/.test(m.text())) errors.push(m.text().slice(0, 120))
  })
  page.on('request', r => { if ((r.url() + JSON.stringify(r.headers()) + r.postData()).includes(key)) invalid = true })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.origin === site && ['/', '/app.js', '/orbit.css', '/icon.svg'].includes(url.pathname))
      return route.fulfill({ body: readFileSync(new URL('./dist/' + (url.pathname.slice(1) || 'index.html'), import.meta.url), 'utf8')
        .replaceAll('http://127.0.0.1:4317', bridge),
        contentType: url.pathname === '/' ? 'text/html' : url.pathname.endsWith('js') ? 'text/javascript' : url.pathname.endsWith('svg') ? 'image/svg+xml' : 'text/css' })
    return route.abort()
  })
  return page
}
async function capture(page, name) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.screenshot({ path: fileURLToPath(new URL(name + '.png', preview)), fullPage: true })
}
const pixels = page => page.locator('canvas').evaluate(c => c.toDataURL())
let server
try {
  server = connector({ provider: 'luna', key, send: mock('luna') }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const local = 'http://127.0.0.1:' + server.address().port
  const page = await pageFor(1366)
  const phone = await pageFor(390, true)
  const typing = await pageFor(390)
  await typing.addInitScript(() => {
    window.SpeechRecognition = class {
      start() { window.rec = this }
      stop() { this.onend() }
      abort() { this.onend() }
    }
  })
  await phone.addInitScript(() => { window.SpeechRecognition = window.webkitSpeechRecognition = undefined })
  await Promise.all(pages.map(p => p.goto(local)))
  await capture(page, 'desktop')
  await capture(phone, 'mobile')
  const initial = await pixels(page), still = await pixels(phone)
  await typing.fill('#draft', 'Quiero')
  await typing.click('#mic')
  assert.equal(await typing.evaluate(() => !!window.rec), false)
  await typing.getByText('Empezar a dictar').click()
  assert.equal(await typing.evaluate(() => window.rec.lang), 'es-MX')
  await typing.evaluate(() => window.rec.onresult({ results: [[{ transcript: 'comida' }]] }))
  await typing.click('#mic')
  assert.equal(await typing.inputValue('#draft'), 'Quiero comida')
  await typing.fill('#draft', 'Quiero comida en pocos pasos')
  await typing.click('#mic')
  await typing.getByText('Empezar a dictar').click()
  await typing.evaluate(() => window.rec.onerror({ error: 'not-allowed' }))
  assert.match(await typing.innerText('#status'), /permiso/)
  assert.ok(initial !== await pixels(page))
  await page.waitForFunction(() => document.querySelector('#word').textContent === 'subagentes', null, { timeout: 16000 })
  assert.match(await page.innerText('#definition'), /Ayudantes/)
  assert.match(await page.innerText('#example'), /subagentes/)
  assert.match(await page.getAttribute('#draft', 'placeholder'), /mandes/)
  assert.match(await page.getAttribute('#credit a', 'href'), /4985s/)
  await page.waitForTimeout(700)
  await capture(page, 'idle')
  await phone.mouse.move(45, 520)
  await phone.waitForTimeout(250)
  assert.ok(still === await pixels(phone))
  assert.equal(await phone.innerText('#word'), 'fricción')
  assert.equal(await typing.innerText('#word'), 'fricción')
  await phone.click('#mic')
  assert.match(await phone.innerText('#status'), /no admite/)
  assert.equal(calls, 0)
  console.log('OK orbit, idle, reduced motion, Spanish dictation, denial and unavailable fallback')

  for (let i = 0; i < 5; i++) {
    const original = await phone.getAttribute('#draft', 'placeholder')
    const word = await phone.innerText('#word')
    const improved = await phone.innerText('#example')
    assert.equal(await phone.innerText('#example strong'), word)
    assert.equal(await phone.isVisible('#credit a'), i === 1 || i === 3)
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await phone.click('#pick')
    assert.equal(await phone.inputValue('#draft'), original)
    await phone.click('#weave')
    assert.equal(await phone.innerText('#content p'), improved)
    await phone.click('#close')
    await phone.click('#reset')
    for (let j = 0; j <= i; j++) await phone.click('#next')
  }
  assert.equal(calls, 0)
  console.log('OK all five example drafts, attribution, highlighted terms and local improvements')

  await typing.click('#find')
  await typing.click('#pick')
  await typing.click('#weave')
  assert.equal(await typing.innerText('#content p'), 'Quiero comida en pocos pasos y sin fricción')
  await typing.click('#close')
  await typing.click('#pick')
  await typing.click('#shelf')
  await typing.getByText('Quitar', { exact: true }).click()
  await typing.click('#close')
  assert.match(await typing.innerText('#kind'), /preciso/)
  await typing.click('#pick')
  await typing.click('#save')
  await typing.click('#retell')
  await typing.fill('#draft', 'Reduce la fricción.')
  assert.equal(await typing.locator('.lit').count(), 1)
  await capture(typing, 'mobile-picked')
  await typing.reload()
  await typing.click('#shelf')
  await typing.fill('#content input', 'friccion')
  await typing.getByText('Usar', { exact: true }).click()
  assert.match(await typing.innerText('#picks'), /fricción/)
  await typing.click('#shelf')
  await typing.getByText('Quitar', { exact: true }).click()
  assert.equal(await typing.innerText('#count'), '')
  await typing.click('#close')
  assert.equal(calls, 0)
  console.log('OK local search, selection, retell, shelf reload, filter, reuse and removal')

  const english = await pageFor(1440, true, '', 'en-US')
  await english.goto(local)
  assert.equal(await english.getAttribute('html', 'lang'), 'en')
  await capture(english, 'desktop-en')
  await english.click('#next')
  assert.match(await english.getAttribute('#draft', 'placeholder'), /swarm/)
  assert.match(await english.innerText('#credit'), /Watch clip/)
  await english.click('#pick')
  await english.click('#weave')
  assert.match(await english.innerText('dialog mark'), /subagents/)
  await english.click('#close')
  await english.click('#reset')
  const custom = 'bro make it work in a few steps, keep all 3 buttons!'
  await english.fill('#draft', custom)
  await english.click('#find')
  await english.click('#pick')
  await english.click('#es')
  assert.equal(await english.inputValue('#draft'), custom)
  assert.match(await english.innerText('#picks'), /friction/)
  await english.click('#en')
  await english.click('#weave')
  assert.equal(await english.innerText('#content p'), 'bro make it work in a few steps with minimal friction, keep all 3 buttons!')
  await english.getByText('Keep editing').click()
  await english.click('#reset')
  await english.fill('#draft', 'qzxvvwqq')
  await english.click('#find')
  assert.ok(await english.isVisible('#empty'))
  assert.ok(!await english.isVisible('#pick'))
  await english.click('#shelf')
  assert.equal(await english.getAttribute('#content input', 'placeholder'), 'Search words or definitions')
  await english.click('#close')
  await english.click('#connect')
  assert.match(await english.innerText('dialog'), /--en/)
  await english.click('#close')
  await english.click('#es')
  await english.reload()
  assert.equal(await english.getAttribute('html', 'lang'), 'es')
  await typing.click('#en')
  await typing.click('#mic')
  await typing.getByText('Start dictation').click()
  assert.equal(await typing.evaluate(() => window.rec.lang), 'en-US')
  await typing.click('#mic')
  await typing.click('#reset')
  await capture(typing, 'mobile-en')
  for (const width of [320, 375, 620, 768, 1024]) {
    await english.setViewportSize({ width, height: 800 })
    for (const lang of ['es','en']) {
      await english.click('#' + lang)
      assert.equal(await english.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, lang + width)
    }
  }
  assert.equal(calls, 0)
  console.log('OK ES/EN, preference, English dictation, preservation, no match, local edits, 320–1440 layouts')

  async function flow(p, provider) {
    const before = calls
    await p.selectOption('#model', provider)
    await p.click('#connect')
    await p.getByText('Conectar', { exact: true }).click()
    await p.waitForSelector('dialog', { state: 'hidden' })
    await p.fill('#draft', 'Quiero un pedido en pocos pasos')
    await p.waitForTimeout(400)
    assert.equal(calls, before)
    await p.click('#find')
    await p.waitForSelector('#more')
    assert.equal(await p.locator('article img').count(), 0)
    await p.click('#pick')
    await p.click('#more')
    await p.waitForFunction(() => document.querySelector('#word').textContent === 'fluidez')
    await p.click('#weave')
    await p.waitForSelector('dialog mark')
    assert.equal(await p.innerText('dialog mark'), 'fricción')
    await p.getByText('Copiar', { exact: true }).click()
    await p.getByText('Copiado', { exact: true }).waitFor()
    await p.getByText('Seguir editando').click()
    assert.equal(await p.inputValue('#draft'), 'Reduce la fricción del pedido.')
    assert.equal(calls, before + 3)
    for (const status of [401, 429]) {
      failure = status
      await p.click('#find')
      await p.waitForFunction(() => /rechazada|Límite/.test(document.querySelector('#status').textContent))
    }
    failure = 0
    assert.equal(calls, before + 5)
    await p.selectOption('#model', provider === 'luna' ? 'haiku' : 'luna')
    assert.equal(await p.innerText('#connect'), 'Conectar clave')
    assert.ok(!await p.evaluate(k => (document.body.innerText + JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).includes(k), key))
    assert.ok(!invalid)
    console.log('OK', provider, 'manual search, more, weave, copy, edit, isolation, 401 and 429')
  }
  await flow(page, 'luna')
  await Promise.all(pages.map(p => p.close()))
  server.close()
  server = connector({ provider: 'haiku', key, hosted: true, send: mock('haiku') }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const bridge = 'http://127.0.0.1:' + server.address().port
  for (const [origin, provider, code] of [['https://other.invalid', 'haiku', 403], [site, 'luna', 409]]) {
    const res = await fetch(bridge + '/sample', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ provider, input: 'test' }),
    })
    assert.equal(res.status, code)
  }
  const hosted = await pageFor(390, true, bridge)
  await hosted.goto(site)
  // Simulate the user's approval only in the isolated test context.
  const session = await hosted.context().newCDPSession(hosted)
  await session.send('Browser.setPermission', {
    permission: { name: 'loopback-network' }, setting: 'granted', origin: site,
    browserContextId: (await session.send('Target.getTargetInfo')).targetInfo.browserContextId,
  })
  await flow(hosted, 'haiku')
  assert.deepEqual(errors, [])
  console.log('OK simulated HTTPS site to loopback, blocked origin/provider, no unexpected console errors')
} finally {
  server?.close()
  await browser.close()
}
