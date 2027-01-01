// Drives the real executable through WebKitWebDriver on a virtual display.
// Keyring, home, provider, windows and microphone are all disposable.
import { spawn, execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const binary = resolve(process.argv[2] || 'target/release/lexicon')
const voice = process.argv.includes('--voice')
const home = mkdtempSync(join(tmpdir(),'lexicon-'))
mkdirSync('qa',{recursive:true})
const children = []
const sleep = ms => new Promise(done => setTimeout(done,ms))
const env = {...process.env,HOME:home,XDG_DATA_HOME:home+'/data',XDG_CACHE_HOME:home+'/cache',
  XDG_CONFIG_HOME:home+'/config',XDG_RUNTIME_DIR:home,XDG_SESSION_TYPE:'x11',GTK_THEME:'Adwaita',LIBGL_ALWAYS_SOFTWARE:'1'}
for (const name of ['WAYLAND_DISPLAY','ANTHROPIC_API_KEY','OPENAI_API_KEY','GDK_BACKEND']) delete env[name]
function start(tool,args,options={}) {
  const child = spawn(tool,args,{env,stdio:'ignore',...options})
  child.on('error',error => { throw error })
  children.push(child)
  return child
}
const run = (tool,...args) => execFileSync(tool,args,{env,encoding:'utf8'}).trim()
async function until(check,label,timeout=12000) {
  const end = Date.now()+timeout
  for (;;) {
    let last
    try { last = await check(); if (last) return last } catch (error) { last = error }
    if (Date.now()>end) throw Error('Timeout: '+label+' '+(last instanceof Error ? last.message : ''))
    await sleep(100)
  }
}

// Simulated Anthropic Messages endpoint.
const requests = []
let failure = 0
const word = (w,d) => ({w,d,why:'encaja con tu proyecto',eg:'Prueba '+w+' en la primera pantalla.'})
const api = createServer((req,res) => {
  let body = ''
  req.on('data',part => body += part).on('end',() => {
    const data = JSON.parse(body)
    requests.push({path:req.url,headers:req.headers,data})
    const content = data.messages[0].content
    const text = content.find(part => part.type==='text')?.text || '{}'
    let context = {}
    try { context = JSON.parse(text) } catch {}
    const answer = context.goal ? {words:[word('bucle de juego','Ciclo de acciones que se repite.'),word('prototipo jugable','Versión mínima para probar.')]} :
      context.voices ? {words:[word('corte vertical','Una parte pequeña y completa.')],
        chat:context.voices.slice(1).map((_,i) => 'respuesta '+requests.length+'.'+i),note:'nota '+requests.length,
        ...(context.memory?.refresh ? {summary:'resumen del proyecto'} : {})} : {words:[]}
    res.writeHead(failure || 200,{'Content-Type':'application/json'})
    res.end(JSON.stringify(failure ? {type:'error'} : {model:data.model,stop_reason:'end_turn',
      content:[{type:'text',text:JSON.stringify(answer)}],usage:{input_tokens:1000,output_tokens:100}}))
  })
})

let session = '', lexicon = ''
async function wire(method,path,body) {
  const response = await fetch('http://127.0.0.1:4455'+path,{method,body:body && JSON.stringify(body)})
  const {value} = await response.json()
  if (value?.error && 'stacktrace' in value) throw Error(value.error+': '+value.message)
  return value
}
const js = (script,...args) => wire('POST',session+'/execute/sync',{script,args})
const call = (cmd,args={}) => wire('POST',session+'/execute/async',{args:[cmd,args],script:
  'const done=arguments[2];window.__TAURI__.core.invoke(arguments[0],arguments[1]).then(ok=>done({ok}),error=>done({error}))'})
const element = async css => Object.values(await wire('POST',session+'/element',{using:'css selector',value:css}))[0]
const click = async css => wire('POST',session+'/element/'+await element(css)+'/click',{})
const type = async (css,text) => wire('POST',session+'/element/'+await element(css)+'/value',{text})
const text = css => js('return document.querySelector(arguments[0]).textContent',css)
const choose = (css,value) => js('const e=document.querySelector(arguments[0]);e.value=arguments[1];e.dispatchEvent(new Event("change"))',css,value)
const escape = () => js('document.querySelector("dialog[open]")?.close()')
const shot = name => run('import','-window','root','qa/'+name+'.png')
async function open(extra={}) {
  const driver = start('WebKitWebDriver',['--port=4455'],{env:{...env,TAURI_WEBVIEW_AUTOMATION:'true',LEXICON_TEST_API:'http://127.0.0.1:'+api.address().port,...extra}})
  const created = await until(() => wire('POST','/session',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary,args:[]}}}}),'session',20000)
  session = '/session/'+created.sessionId
  await until(async () => await text('#word')==='fricción','first word')
  lexicon = run('xdotool','search','--onlyvisible','--name','^Lexicon$').split('\n').at(-1)
  return async () => {
    await wire('DELETE',session).catch(() => {})
    driver.kill()
    await until(() => driver.exitCode!==null || driver.signalCode,'driver exit')
  }
}
async function connect() {
  await click('#account')
  await choose('#provider','anthropic')
  await until(async () => !/Consultando/.test(await text('#connect')),'saved key lookup')
}

try {
  await new Promise(done => api.listen(0,'127.0.0.1',done))
  const display = ':'+(90+process.pid%900)
  start('Xvfb',[display,'-screen','0','1280x900x24'])
  env.DISPLAY = display
  await until(() => run('xdpyinfo'),'display')
  start('openbox',[])
  start('picom',['--backend','xrender','--config','/dev/null'])
  // An empty password is enough for this throwaway keyring.
  const keyring = start('gnome-keyring-daemon',['--unlock','--components=secrets','--foreground'],{stdio:['pipe','ignore','ignore']})
  keyring.stdin.end('synthetic')
  // Without a UTF-8 locale xterm lacks the title that current toolkits publish.
  const paint = async (title,color,geometry) => {
    const child = start('xterm',['-class','qa'+title,'-T',title,'-bg',color,'-fg',color,'-geometry',geometry])
    const id = await until(() => run('xdotool','search','--class','^qa'+title+'$').split('\n').at(-1),title)
    run('xprop','-id',id,'-f','_NET_WM_NAME','8u','-set','_NET_WM_NAME',title)
    return child
  }
  await paint('Proyecto','#00ff00','60x20+700+450')
  await paint('Fondo','#336699','60x20+480+20')

  if (voice) {
    // The microphone is a synthetic voice played into a virtual device.
    run('espeak-ng','-v','es-419','-s','135','-w',home+'/voz.wav','quiero hacer un juego nuevo para el teléfono')
    start('pulseaudio',['-n','--exit-idle-time=-1','--daemonize=no','-L','module-native-protocol-unix',
      '-L','module-null-sink sink_name=salida','-L','module-remap-source master=salida.monitor source_name=microfono'])
    await until(() => run('pactl','set-default-source','microfono') || true,'microphone')
  }

  let close = await open()
  const size = () => js('return [innerWidth,innerHeight]')
  shot('linux')
  await click('#demo')
  await until(async () => /idempotente/.test(await text('#feed')),'local example')
  await click('#pick')

  // Adding a key is the only step before every connected mode works.
  await connect()
  assert.equal(await text('#connect'),'Guardar y usar clave')
  assert.match(await text('#keyInfo'),/Linux/)
  await type('#key','sk-ant-synthetic-linux')
  await click('#connect')
  await until(async () => /Clave guardada\. Se comprobará/.test(await text('#connectionStatus')),'key stored')
  assert.match(await text('#keyInfo'),/llavero de Linux/)
  await escape()
  assert.equal(await text('#source'),'Haiku 5.5')
  console.log('OK · clave guardada en el llavero')

  await choose('#mode','project')
  await type('#project','Un juego de plataformas nuevo')
  await type('#projectGoal','Tener algo jugable esta semana')
  await click('#generate')
  await until(async () => /bucle de juego.*prototipo jugable/s.test(await text('#terms')),'project terms')
  assert.equal(requests.length,1)
  assert.equal(requests[0].path,'/v1/messages')
  assert.equal(requests[0].headers['x-api-key'],'sk-ant-synthetic-linux')
  assert.equal(requests[0].data.model,'claude-haiku-5-5')
  assert.deepEqual(JSON.parse(requests[0].data.messages[0].content[0].text),{project:'Un juego de plataformas nuevo',goal:'Tener algo jugable esta semana'})
  shot('linux-proyecto')
  console.log('OK · Modo proyecto')

  await choose('#mode','stream')
  await choose('#streamPace','3')
  for (const [i,line] of ['Empiezo un juego de plataformas','Ya salta el personaje','Ahora los enemigos','Falta el menú'].entries()) {
    await type('#draft',line)
    await click('#send')
    await until(() => requests.length===i+2,'stream request '+i)
    await until(() => js('return !document.getElementById("send").disabled'),'stream answer '+i)
  }
  const contexts = requests.slice(1).map(r => JSON.parse(r.data.messages[0].content[0].text))
  assert(contexts.every(c => c.voices.length===3 && c.feature && c.mood==='mix'))
  assert.deepEqual(contexts.map(c => c.memory.refresh),[false,false,true,false])
  assert.deepEqual(contexts[3].memory,{recent:['nota 2','nota 3','nota 4'],summary:'resumen del proyecto',refresh:false})
  await until(async () => /corte vertical/.test(await text('#featured')),'subscription')
  await until(() => js('return document.querySelectorAll("#feed [data-viewer]").length>=2'),'audience',30000)
  assert.match(await text('#feed'),/respuesta \d/)
  assert.match(await text('#cost'),/Sesión \$0\.0007|Sesión \$0\.0008/)
  shot('linux-stream')
  console.log('OK · Modo stream con memoria y costo')

  const sources = (await call('windows')).ok
  const target = sources.find(w => w.title==='Proyecto')
  assert(target,JSON.stringify(sources))
  assert(!sources.some(w => /lexicon/i.test(w.title)))
  const pixel = (file,x,y) => run('convert',file,'-format','%[fx:round(255*p{'+x+','+y+'}.r)] %[fx:round(255*p{'+x+','+y+'}.g)] %[fx:round(255*p{'+x+','+y+'}.b)]','info:').split(' ').map(Number)
  const near = (a,b) => a.every((v,i) => Math.abs(v-b[i])<=12)
  const save = (name,frame) => { writeFileSync('qa/'+name+'.jpg',Buffer.from(frame[1],'base64')); return 'qa/'+name+'.jpg' }
  const single = save('linux-ventana',(await call('capture',{id:target.id,pid:target.pid,previous:''})).ok)
  assert(near(pixel(single,100,100),[0,255,0]))
  const [monitor] = (await call('monitors')).ok
  run('xdotool','windowmove',lexicon,'40','30')
  await sleep(500)
  const frame = (await call('capture_monitor',{id:monitor.id,device:monitor.device,previous:''})).ok
  const full = save('linux-pantalla',frame)
  const geometry = Object.fromEntries(run('xdotool','getwindowgeometry','--shell',lexicon).split('\n').map(l => l.split('=')))
  const [x,y,w,h] = ['X','Y','WIDTH','HEIGHT'].map(k => Number(geometry[k]))
  for (const [px,py] of [[x+2,y+2],[x+w-3,y+2],[x+2,y+h-3],[x+w-3,y+h-3],[x+w/2|0,y+h/2|0],[x+w/2|0,y-10]]) {
    assert(near(pixel(full,px,py),[0,0,0]),'LexiCon visible at '+[px,py])
  }
  assert(near(pixel(full,x+w+30,y+30),[0x33,0x66,0x99]))
  assert(near(pixel(full,800,600),[0,255,0]))
  assert.equal((await call('capture_monitor',{id:monitor.id,device:monitor.device,previous:frame[0]})).ok,null)
  // A second application called LexiCon cannot be located, so nothing is captured.
  const other = await paint('LexiCon','#ffffff','20x5+900+300')
  await until(async () => (await call('capture_monitor',{id:monitor.id,device:monitor.device,previous:''})).error==='other','other copy')
  other.kill()
  // Periodic captures reach the provider only after the person confirms the source.
  const before = requests.length
  await click('#screen')
  await choose('#scope','monitor')
  await click('#choose')
  await until(() => js('return document.getElementById("windows").options.length'),'monitor list')
  await click('#share')
  await js('const now=Date.now();Date.now=()=>now+61000')
  await until(() => requests.length>before,'periodic capture')
  assert.equal(requests.at(-1).data.messages[0].content[1].source.media_type,'image/jpeg')
  await until(() => js('return !document.getElementById("pause").disabled && !document.getElementById("send").disabled'),'capture answer')
  await click('#screen')
  assert.equal(await text('#screenState'),'Sin captura')
  console.log('OK · captura de ventana y pantalla sin LexiCon')

  const large = await size()
  await click('#float')
  await until(async () => (await size())[1]<400,'floating size')
  await sleep(700)
  run('xdotool','windowmove',lexicon,'760','480')
  await sleep(500)
  assert.match(run('xprop','-id',lexicon,'_NET_WM_STATE'),/ABOVE/)
  shot('linux-flotante')
  // Points with a message belong to LexiCon. Transparent gaps go to the window below.
  const under = (px,py) => { run('xdotool','mousemove',String(px),String(py)); return run('xdotool','getmouselocation','--shell').match(/WINDOW=(\d+)/)[1] }
  const spots = await js(`const box=e=>e.getBoundingClientRect(), c=box(document.querySelector('.controls')), f=box(document.querySelector('.input'))
    let gap; const rows=[...document.querySelectorAll('.controls,.input,footer,#featured,#feed>*')].map(box)
    for(let y=2;y<innerHeight&&!gap;y++) for(let x=2;x<innerWidth;x+=3) if(rows.every(r=>x<r.left-3||x>r.right+3||y<r.top-3||y>r.bottom+3)){gap=[x,y];break}
    return {solid:[c.left+c.width/2,c.top+c.height/2],gap}`)
  const origin = Object.fromEntries(run('xdotool','getwindowgeometry','--shell',lexicon).split('\n').map(l => l.split('=')))
  const at = ([px,py]) => under(Math.round(Number(origin.X)+px),Math.round(Number(origin.Y)+py))
  assert(spots.gap,'no transparent gap to test')
  assert.notEqual(at(spots.solid),at(spots.gap))
  await click('#restore')
  await until(async () => JSON.stringify(await size())===JSON.stringify(large),'restored size')
  assert.doesNotMatch(run('xprop','-id',lexicon,'_NET_WM_STATE'),/ABOVE/)
  console.log('OK · chat flotante encima y con huecos que dejan pasar clics')

  if (voice) {
    await click('#mic')
    await click('#listen')
    await until(async () => await text('#voiceState')==='En escucha','voice: '+await text('#notice'),60000)
    const sent = requests.length
    run('paplay','--device=salida',home+'/voz.wav')
    await sleep(2500)
    await js('const now=Date.now();Date.now=()=>now+16000')
    await until(() => requests.length>sent,'voice request',15000)
    const heard = JSON.parse(requests.at(-1).data.messages[0].content[0].text).text
    console.log('Transcripción:',heard)
    assert.match(heard,/juego|proyecto|nuevo/)
    await click('#mic')
    assert.equal(await text('#voiceState'),'Voz apagada')
    console.log('OK · voz local')
  }

  // Pending reminders ask before closing. Cancelling keeps the session.
  const windowsNamed = name => run('wmctrl','-l').split('\n').filter(line => line.endsWith(name)).length
  const question = async count => {
    await call('office_reminders',{count})
    run('wmctrl','-i','-c',lexicon)
    await until(() => windowsNamed('LexiCon · Oficina')===1,'close question')
    await sleep(300)
  }
  await question(2)
  shot('linux-cerrar')
  run('xdotool','key','Escape')
  await until(() => windowsNamed('LexiCon · Oficina')===0,'cancelled question')
  assert.equal(windowsNamed('Lexicon'),1)
  await question(1)
  run('xdotool','key','Right','Return')
  await until(() => windowsNamed('Lexicon')===0,'accepted question')
  await close()
  console.log('OK · avisos pendientes antes de cerrar')

  close = await open()
  await click('#shelf')
  assert.match(await text('#saved'),/regresión/)
  await escape()
  await connect()
  assert.equal(await text('#connect'),'Usar clave guardada')
  await click('#connect')
  await until(async () => await text('#source')==='Haiku 5.5','saved key')
  await escape()
  failure = 401
  await type('#draft','clave revocada')
  await click('#send')
  await until(async () => /Consulta rechazada/.test(await text('#notice')),'rejected key')
  failure = 0
  await close()

  // Without a keyring, a variable or the current session still provides the key.
  close = await open({DBUS_SESSION_BUS_ADDRESS:'unix:path=/nonexistent',ANTHROPIC_API_KEY:'sk-ant-synthetic-env'})
  await connect()
  assert.equal(await text('#connect'),'Usar clave del entorno')
  assert.equal(await js('return document.getElementById("forget").hidden'),true)
  await click('#connect')
  await until(async () => /Clave en uso/.test(await text('#connectionStatus')),'environment key')
  await type('#key','sk-ant-synthetic-session')
  await click('#connect')
  await until(async () => /solo está en memoria/.test(await text('#keyInfo')),'session key')
  await escape()
  await type('#draft','hola')
  await click('#send')
  await until(() => requests.at(-1).headers['x-api-key']==='sk-ant-synthetic-session','session request')
  await close()
  console.log('OK · reapertura, clave rechazada, variable de entorno y equipo sin llavero')
} catch (error) {
  try { shot('linux-error') } catch {}
  throw error
} finally {
  for (const child of children.reverse()) child.kill()
  api.close()
  await sleep(300)
  rmSync(home,{recursive:true,force:true,maxRetries:3})
}
