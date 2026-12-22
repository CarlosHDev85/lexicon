// Personal connector. Run with Node 22+. Only the selected provider receives the key.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

const site = 'https://lexicon.vidral.net'
const types = { '/': 'text/html', '/icon.svg': 'image/svg+xml', '/orbit.css': 'text/css', '/app.js': 'text/javascript', '/server.mjs': 'text/javascript' }

export function connector({ provider, key, hosted = false, send = fetch } = {}) {
  return createServer(async (req, res) => {
    const local = 'http://127.0.0.1:' + req.socket.localPort
    const finish = (status, body = '') => {
      res.writeHead(status)
      res.end(body)
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if ('http://' + req.headers.host !== local) return finish(403)
    if (req.url === '/favicon.ico') return finish(204)
    if (req.method === 'GET' && Object.hasOwn(types, req.url) && !hosted) {
      const path = req.url === '/' ? '/index.html' : req.url
      if (path === '/server.mjs') res.setHeader('Content-Disposition', 'attachment; filename="server.mjs"')
      try {
        const data = readFileSync(new URL('./dist' + path, import.meta.url))
        res.setHeader('Content-Type', types[req.url] + '; charset=utf-8')
        return finish(200, data)
      } catch { return finish(404) }
    }
    if (!['/connect', '/sample'].includes(req.url)) return finish(404)
    const origin = hosted ? site : local
    if (req.headers.origin !== origin) return finish(403)
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'POST')
    res.setHeader('Access-Control-Allow-Headers', 'content-type')
    if (req.method === 'OPTIONS') return finish(204)
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return finish(403)
    let body
    try {
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 32000) return finish(413)
      }
      body = JSON.parse(raw)
    } catch { return finish(400) }
    if (!key || !['luna', 'haiku'].includes(provider) || body?.provider !== provider) return finish(409)
    if (req.url === '/connect') return finish(204)
    const input = body.input
    if (typeof input !== 'string' || !input.trim()) return finish(400)
    const luna = provider === 'luna'
    const abort = new AbortController()
    res.on('close', () => abort.abort())
    try {
      const response = await send(luna ? 'https://api.openai.com/v1/responses' : 'https://api.anthropic.com/v1/messages', {
        method: 'POST', redirect: 'error', signal: AbortSignal.any([abort.signal, AbortSignal.timeout(60000)]),
        headers: { 'content-type': 'application/json', ...(luna
          ? { authorization: 'Bearer ' + key }
          : { 'x-api-key': key, 'anthropic-version': '2026-10-21' }) },
        body: JSON.stringify(luna
          ? { model: 'gpt-6-luna', input, store: false, max_output_tokens: 4096 }
          : { model: 'claude-haiku-5-5', messages: [{ role: 'user', content: input }], max_tokens: 4096 }),
      })
      if (!response.ok) return finish([400, 401, 403, 429].includes(response.status) ? response.status : 502)
      const result = await response.json()
      if (luna ? result.status !== 'completed' : result.stop_reason !== 'end_turn') return finish(422)
      const blocks = luna ? result.output.filter(o => o.type === 'message').flatMap(o => o.content) : result.content
      const text = blocks.filter(b => b.type === (luna ? 'output_text' : 'text')).map(b => b.text).join('\n')
      if (!text.trim() || text.includes(key)) return finish(422)
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      finish(200, text)
    } catch { finish(502) }
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [provider, flag] = process.argv.slice(2)
  const hosted = flag === '--web'
  const en = process.argv.includes('--en')
  let key
  if (provider) {
    if (!['luna', 'haiku'].includes(provider) || !process.stdin.isTTY) throw Error('node server.mjs luna|haiku [--web] [--en]')
    const origin = hosted ? site : 'http://127.0.0.1:4317'
    console.log(en ? 'Allow paid requests from ' + origin + ' until you press Ctrl+C.' : 'Permitir consultas de pago desde ' + origin + ' hasta cerrar con Ctrl+C.')
    const terminal = createInterface({ input: process.stdin, terminal: true, output: new Writable({ write(_, __, done) { done() } }) })
    const name = provider === 'luna' ? 'OpenAI' : 'Anthropic'
    process.stdout.write(en ? name + ' API key (hidden): ' : 'Clave API de ' + name + ' (oculta): ')
    key = (await terminal.question('')).trim()
    terminal.close()
    console.log()
    if (!key.startsWith('sk-') || key.startsWith('sk-ant-') !== (provider === 'haiku') || /\s/.test(key)) throw Error(en ? 'Check the key and provider.' : 'Revisa la clave y el proveedor.')
  }
  connector({ provider, key, hosted }).listen(4317, '127.0.0.1', () => {
    console.log(hosted ? (en ? 'Connector for ' : 'Conector para ') + site : 'LexiCon · http://127.0.0.1:4317')
  })
}
