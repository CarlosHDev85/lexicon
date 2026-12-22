import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { extname } from 'node:path'

mkdirSync('qa',{recursive:true})
const csp = JSON.parse(readFileSync('tauri.conf.json')).app.security.csp
const server = createServer((req,res) => {
  const name = req.url === '/' ? '/index.html' : req.url
  if (!/^\/[\w.-]+$/.test(name) || name === '/favicon.ico') return res.writeHead(204).end()
  const data = readFileSync('dist'+name)
  if (name.endsWith('.html')) res.setHeader('Content-Security-Policy',csp)
  res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.html':'text/html','.css':'text/css'}[extname(name)] || 'application/octet-stream','Content-Length':data.length})
  res.end(data)
})
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
const url = 'http://127.0.0.1:'+server.address().port
let browser
try {
  browser = await chromium.launch({channel:'chrome',headless:true})
  const page = await browser.newPage({viewport:{width:420,height:780}})
  page.setDefaultTimeout(5500)
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.on('console', m => { if(m.type()==='error') { errors.push(m.text()); console.error(m.text().slice(0,250)) } })
  await page.route('**/*', route => {
    if (route.request().url().startsWith(url+'/')) return route.continue()
    throw Error('Unexpected external request')
  })
  await page.addInitScript(() => {
    window.calls = []
    window.__TAURI__ = {core:{async invoke(cmd,args){
      const slot = 'mock-saved-'+args?.provider
      if(cmd==='saved_key') return sessionStorage.getItem(slot)==='yes'
      if(cmd==='forget_key') {
        sessionStorage.removeItem(slot)
        return args.provider===window.activeProvider
      }
      window.calls.push([cmd,args])
      if(cmd==='configure') {
        window.activeProvider=args.provider
        if(args.provider==='local') return null
        if(args.key) sessionStorage.setItem(slot,'yes')
        if(!sessionStorage.getItem(slot)) throw 'missing'
        return {id:'aabbccdd',model:args.provider==='openai'?'gpt-6-luna':'claude-haiku-5-5'}
      }
      if(cmd==='windows') return [{id:1,pid:2,title:'Simulación'}]
      if(cmd==='monitors') return [{id:4,device:'fake-A',title:'Pantalla A'},{id:5,device:'fake-B',title:'Pantalla B'}]
      if(cmd==='capture_monitor') {
        if(window.excludeFailed) throw 'exclude'
        return args.previous ? null : ['new-hash','test-screen']
      }
      if(cmd==='capture') return args.previous ? null : ['hash','fake']
      if(cmd==='consult' && args.stream) {
        if(window.hold) await new Promise(resolve=>window.release=resolve)
        return {reply:JSON.stringify({words:args.text==='uno'?[]:[{w:args.jpeg?'captura':'ejemplo',d:'definición',why:'por eso'}],chat:['<b>Hola</b> :rip:','Consejo','Opinión'],note:'pista '+args.text,summary:'historia acumulada'}),usd:.001}
      }
      if(cmd==='consult') return {reply:JSON.stringify({words:[{w:'sintético',d:'<b>texto</b>',why:'demo'}]}),usd:window.price}
    }}}
    // Only an in-memory oscillator is available, never the real microphone.
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async () => {
      window.opened = true
      const ctx = new AudioContext()
      const oscillator = ctx.createOscillator()
      const dest = ctx.createMediaStreamDestination()
      oscillator.connect(dest)
      oscillator.start()
      window.fakeTrack = dest.stream.getTracks()[0]
      return dest.stream
    }})
  })
  await page.goto(url)
  const click = id => page.locator('#'+id).click()
  const value = id => page.locator('#'+id).innerText()
  const shot = async (width,height,name) => {
    await page.setViewportSize({width,height})
    await page.waitForTimeout(400)
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
    await page.screenshot({path:'qa/'+name+'.png'})
  }
  assert.equal(await value('word'),'fricción')
  await shot(420,780,'panel')
  await shot(1280,800,'desktop')
  await shot(340,620,'small')
  await page.setViewportSize({width:420,height:780})
  await click('float')
  const regions = () => page.evaluate(() => window.calls.filter(c=>c[0]==='chat_region').at(-1)?.[1].areas)
  await page.waitForFunction(()=>window.calls.some(c=>c[0]==='chat_region'))
  const initial = await regions()
  assert.equal(initial.length,5) // toolbar, composer, footer, two messages
  await page.fill('#draft','Antes funcionaba y volvió a fallar')
  await click('send')
  await page.waitForFunction(()=>window.calls.at(-1)[1].areas?.length===7)
  await page.locator('#feed button').last().click()
  await page.waitForFunction(()=>window.calls.at(-1)[1].areas?.length===1)
  await page.keyboard.press('Escape')
  await page.setViewportSize({width:355,height:230})
  await page.waitForFunction(()=>window.calls.at(-1)[1].areas?.length>1 && window.calls.at(-1)[1].areas[0][2]===351)
  const beforeScroll = await regions()
  await page.locator('#feed').evaluate(el=>{el.scrollTop=el.scrollHeight})
  await page.waitForFunction(before=>JSON.stringify(window.calls.at(-1)[1].areas)!==JSON.stringify(before),beforeScroll)
  assert((await regions()).some(([,top,,, ,start])=>start>top))
  await click('restore')
  await page.setViewportSize({width:420,height:780})
  await page.reload()
  await click('pick')
  await page.reload()
  await click('shelf')
  assert.match(await value('saved'),/fricción/)
  await page.locator('#saved button').click()
  await page.keyboard.press('Escape')
  await click('demo')
  await page.locator('#feed button').last().click()
  assert.equal(await value('word'),'idempotente')
  await page.fill('#draft','Antes funcionaba y volvió a fallar')
  await page.press('#draft','Enter')
  assert.equal(await value('word'),'regresión')
  assert.deepEqual(await page.evaluate(()=>[window.opened,window.calls.length]),[undefined,0])
  await click('account')
  await page.selectOption('#provider','openai')
  assert.equal(await value('connect'),'Guardar y usar clave')
  await page.fill('#key','synthetic-input')
  await click('connect')
  assert.equal(await value('source'),'GPT-6 Luna')
  assert.equal(await page.inputValue('#key'),'')
  await page.selectOption('#preset',{label:'En vivo'})
  await shot(420,780,'options')
  await page.keyboard.press('Escape')
  await click('demo')
  assert.equal(await page.evaluate(()=>window.calls.length),1)
  await click('mic')
  await click('listen')
  await page.waitForFunction(()=>document.getElementById('voiceState').textContent==='En escucha',undefined,{timeout:30000})
  await page.waitForTimeout(1200)
  await click('pause')
  assert.equal(await page.evaluate(()=>window.fakeTrack.readyState),'ended')
  assert.equal(await page.evaluate(()=>window.calls.length),1)
  await click('pause')
  await page.evaluate(()=>{window.price=.81})
  await page.fill('#draft','simulado')
  await click('send')
  assert.equal(await value('definition'),'<b>texto</b>')
  assert.match(await value('notice'),/80 %/)
  await click('screen')
  await click('choose')
  await click('share')
  await page.evaluate(()=>{const now=Date.now(); Date.now=()=>now+31000; window.price=.2})
  await page.waitForFunction(()=>document.getElementById('pause').textContent.includes('Reanudar'))
  assert.equal(await value('screenState'),'Sin captura')
  assert.match(await value('cost'),/1.0100/)
  assert.deepEqual(await page.evaluate(()=>window.calls.filter(c=>c[0]==='consult').map(c=>[c[1].text,c[1].jpeg])),[['simulado',null],['','fake']])
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/synthetic-input|simulado|fake|Antes funcionaba/)
  await page.reload()
  assert.equal(await value('account'),'Conectar clave')
  await click('account')
  await page.selectOption('#provider','openai')
  assert.equal(await value('connect'),'Usar clave guardada')
  assert.equal(await page.inputValue('#key'),'')
  await click('connect')
  assert.equal(await page.evaluate(()=>window.calls.at(-1)[1].key),'')
  await page.keyboard.press('Escape')
  assert.match(await value('cost'),/Sesión \$0.00.*Día \$1.0100.*Mes \$1.0100/s)
  // Feed final utterances deterministically after the real WASM startup test.
  await page.evaluate(()=>{
    window.price=.01
    window.Vosk.Model = class {
      on(event,callback) {
        if(event==='load') setTimeout(()=>callback({event:'load',result:true}),10)
      }
      terminate(){}
      KaldiRecognizer = class {
        on(event,callback) {
          if(event==='result') window.speak=text=>callback({event:'result',result:{text}})
        }
        acceptWaveformFloat(){}
      }
    }
    let now=Date.now()
    Date.now=()=>now
    window.advance=()=>{now+=16000}
  })
  await click('mic')
  await click('listen')
  await page.waitForSelector('#voiceState:text("En escucha")')
  await page.evaluate(()=>{window.speak('primero');window.advance()})
  await page.waitForFunction(()=>window.calls.length===2)
  await page.evaluate(()=>{window.advance()})
  await page.waitForTimeout(700)
  assert.equal(await page.evaluate(()=>window.calls.length),2)
  await page.evaluate(()=>{window.speak('segundo');window.advance()})
  await page.waitForFunction(()=>window.calls.length===3)
  await page.evaluate(()=>window.speak('descartar'))
  await click('pause')
  await page.evaluate(()=>window.advance())
  await click('pause')
  await page.waitForTimeout(700)
  assert.deepEqual(await page.evaluate(()=>window.calls.slice(1).map(c=>c[1].text)),['primero','segundo'])
  await page.evaluate(()=>{window.price=null})
  await page.fill('#draft','costo desconocido')
  await click('send')
  assert.match(await value('cost'),/pendiente/)
  assert.match(await value('pause'),/Reanudar/)
  await click('float')
  await shot(260,185,'minimum')
  assert(await page.locator('#stage').isHidden())
  assert(await page.locator('#feed').evaluate(el=>el.clientHeight>0))
  await shot(820,420,'wide-chat')
  await click('restore')
  assert(await page.locator('#stage').isVisible())
  await page.reload()
  await click('account')
  await page.selectOption('#provider','anthropic')
  assert.equal(await value('connect'),'Guardar y usar clave')
  await page.fill('#key','synthetic-second')
  await click('connect')
  assert.equal(await value('source'),'Haiku 5.5')
  await page.fill('#key','synthetic-replacement')
  assert.equal(await value('connect'),'Reemplazar y usar clave')
  await click('connect')
  await page.selectOption('#provider','local')
  await click('connect')
  await page.selectOption('#provider','anthropic')
  assert.equal(await value('connect'),'Usar clave guardada')
  await click('connect')
  page.once('dialog', d=>d.dismiss())
  await click('forget')
  assert.equal(await value('source'),'Haiku 5.5')
  page.once('dialog', d=>d.accept())
  await click('forget')
  assert.equal(await value('source'),'Diccionario local')
  assert.equal(await value('connect'),'Guardar y usar clave')
  await page.selectOption('#provider','openai')
  assert.equal(await value('connect'),'Usar clave guardada')
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/synthetic-/)
  await page.clock.install()
  await page.reload()
  await page.setViewportSize({width:420,height:780})
  await page.selectOption('#mode','stream')
  await click('motion')
  await page.selectOption('#mood','creative')
  await click('demo')
  await page.clock.runFor(36000)
  assert.equal(await page.locator('#feed [data-viewer]').count(),4)
  assert.match(await value('featured'),/regresión/)
  assert.match(await value('featured'),/se suscribió/)
  assert.equal(await page.locator('#feed [data-viewer] strong').first().innerText(),'regresión')
  const names = await page.locator('#featured b,#feed [data-viewer] b').allTextContents()
  assert.equal(new Set(names).size,5)
  assert.equal(await page.locator('#feed .mention').first().innerText(),'@'+names[1])
  assert(await page.locator('#feed .emote').count()>=2)
  assert(await page.locator('#feed .badge').count()>=3)
  assert.equal(await page.evaluate(()=>window.calls.length),0)
  await shot(420,780,'stream-panel')
  await shot(1280,800,'stream-desktop')
  await click('float')
  await shot(355,310,'stream-float')
  await page.click('#feed [data-viewer] strong')
  assert.match(await value('usage'),/salto/)
  await page.keyboard.press('Escape')
  await click('emotes')
  await shot(355,310,'stream-emotes')
  await page.click('#picker button[title=":rip:"]')
  assert.equal((await page.inputValue('#draft')).trim(),':rip:')
  await page.fill('#draft','')
  await page.click('#featured button')
  assert.match(await value('usage'),/salto/)
  await click('keep')
  await shot(260,185,'stream-mini')
  assert(await page.locator('#feed').evaluate(el=>el.clientHeight>0 && el.scrollHeight-el.scrollTop-el.clientHeight<2))
  await click('restore')
  await page.setViewportSize({width:420,height:780})
  await page.selectOption('#mode','words')
  assert.equal(await page.locator('#feed button').count(),2)
  await page.selectOption('#mode','stream')
  await click('account')
  await page.selectOption('#provider','openai')
  await click('connect')
  await page.keyboard.press('Escape')
  for (const text of ['uno','dos','tres','cuatro']) {
    await page.fill('#draft',text)
    await click('send')
    if(text==='uno') {
      await page.clock.runFor(2300)
      const row = page.locator('#feed p').last()
      assert.match(await row.innerText(),/<b>Hola<\/b>/)
      assert.equal(await row.locator('b').count(),1)
      assert.equal(await row.locator('.emote').count(),1)
    }
  }
  const requests = await page.evaluate(()=>window.calls.filter(c=>c[0]==='consult').map(c=>c[1]))
  assert(requests.every(r=>r.stream.feature && r.stream.mood==='creative'))
  assert(requests.every(r=>[3,4,5].includes(new Set(r.stream.voices).size)))
  assert.deepEqual(requests.map(r=>r.stream.memory.refresh),[false,false,true,false])
  assert.deepEqual(requests[3].stream.memory,{recent:['pista uno','pista dos','pista tres'],summary:'historia acumulada',refresh:false})
  await page.clock.runFor(6000)
  assert.equal(await page.locator('#featured strong').innerText(),'ejemplo')
  await click('profile')
  await shot(420,780,'stream-ajustes')
  assert.match(await value('memoryState'),/Resumen activo/)
  await page.keyboard.press('Escape')
  await click('pause')
  const length = await page.locator('#feed>*').count()
  await page.clock.runFor(50000)
  assert.equal(await page.locator('#feed>*').count(),length)
  await click('pause')
  await click('screen')
  await page.selectOption('#scope','monitor')
  await click('choose')
  await page.selectOption('#windows','1')
  await shot(420,780,'monitor-options')
  assert.equal(await page.evaluate(()=>window.calls.some(c=>c[0]==='capture_monitor')),false)
  await click('share')
  await page.evaluate(()=>{window.hold=true})
  await page.clock.runFor(61000)
  await page.waitForFunction(()=>window.calls.some(c=>c[1]?.jpeg==='test-screen'))
  await click('screen')
  await page.evaluate(()=>{window.hold=false;window.release()})
  await page.fill('#draft','siguiente')
  await click('send')
  assert.deepEqual(await page.evaluate(()=>window.calls.filter(c=>c[0]==='consult').at(-1)[1].stream.memory.recent),[])
  await click('screen')
  await click('choose')
  await page.selectOption('#windows','1')
  await click('share')
  await page.clock.runFor(121000)
  await page.waitForFunction(()=>window.calls.filter(c=>c[0]==='capture_monitor').length===3)
  assert.deepEqual(await page.evaluate(()=>window.calls.filter(c=>c[0]==='capture_monitor').map(c=>c[1])),
    [{id:5,device:'fake-B',previous:''},{id:5,device:'fake-B',previous:''},{id:5,device:'fake-B',previous:'new-hash'}])
  await page.evaluate(()=>{window.excludeFailed=true})
  await page.clock.runFor(61000)
  await page.waitForSelector('#notice:text("excluir")')
  assert.equal(await value('screenState'),'Sin captura')
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c[0]==='consult').length),7)
  assert.equal(await page.locator('#feed .term strong').count(),1)
  await click('profile')
  await click('clearMemory')
  assert.equal(await value('memoryState'),'Sin notas')
  await page.uncheck('#memory')
  await page.selectOption('#streamPace','1')
  await page.keyboard.press('Escape')
  await page.fill('#draft','sin memoria')
  await click('send')
  const disabled = await page.evaluate(()=>window.calls.filter(c=>c[0]==='consult').at(-1)[1].stream)
  assert.equal(disabled.memory,undefined)
  assert.equal(disabled.voices.length,1)
  assert.equal(await page.locator('#feed p b b, #feed p b + b').count(),0)
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/test-screen|fake-B|historia acumulada|pista uno/)
  await page.reload()
  await page.selectOption('#mode','stream')
  await click('motion')
  for (let i=0;i<3;i++) {
    await page.selectOption('#mood',['mix','fun','game'][i])
    await click('demo')
    await page.clock.runFor(36000)
    assert.equal(await page.locator('#feed [data-viewer]').count(),(i+1)*4)
  }
  const posters = await page.locator('#feed [data-viewer]').evaluateAll(rows=>rows.map(row=>[
    row.dataset.viewer,getComputedStyle(row.querySelector('b')).color,row.querySelector('.badge').ariaLabel
  ]))
  assert.equal(new Set(posters.slice(0,8).map(([name])=>name)).size,8)
  assert.equal(new Map(posters.map(([name,color])=>[name,color])).size,new Set(posters.map(p=>p.join())).size)
  assert.match(await value('feed'),/Primer mensaje/)
  await shot(1280,800,'stream-comunidad')
  assert.equal(await page.evaluate(()=>window.calls.some(c=>c[0]==='consult')),false)
  assert.deepEqual(errors,[])
  console.log('OK · panel, desktop, local, shelf, synthetic voice, pause, privacy, budget, stream and simulated monitor')
} finally {
  await browser?.close()
  server.close()
}
