import { norm, readReading, type Offer } from '../../hooks/core'
import { orbit } from './orbit'
import { listen } from './voice'
import { cast, localLines, parseStream, streamSample, type Cast, type Mood } from './stream'
import { Rhythm } from './rhythm'
import { badge, codes, emote, message } from './emotes'
import { limit, local, periods, record, sample, voices, type Account, type Ledger } from './logic'

declare global { interface Window { __TAURI__: {core:{invoke<T>(cmd:string,args?:object):Promise<T>}} } }
const invoke = <T>(cmd:string,args?:object) => window.__TAURI__.core.invoke<T>(cmd,args)
const el = (id:string) => document.getElementById(id)!
const button = (id:string) => el(id) as HTMLButtonElement
const field = (id:string) => el(id) as HTMLInputElement
const options = el('options') as HTMLDialogElement
const feed = el('feed')
const detail = el('detail') as HTMLDialogElement
const compact = () => document.documentElement.classList.contains('floating')
let regionFrame = 0
function scheduleRegion() {
  if (compact() && !regionFrame) regionFrame = requestAnimationFrame(updateRegion)
}
function updateRegion() {
  regionFrame = 0
  if (!compact()) return
  const areas:number[][] = []
  const px = (value:number) => Math.round(value * devicePixelRatio)
  function add(element:Element, clip?:DOMRect) {
    const {left,top,right,bottom,width,height} = element.getBoundingClientRect()
    const start = clip ? Math.max(top,clip.top) : top
    const end = clip ? Math.min(bottom,clip.bottom) : bottom
    if (!width || px(start) >= px(end)) return
    const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius)
    areas.push([left,top,right,bottom,Math.min(width,height,2*radius),start,end].map(px))
  }
  const modal = document.querySelector('dialog[open]')
  if (modal) add(modal)
  else {
    for (const node of document.querySelectorAll('.controls,.input,#featured,#notice:not(:empty),footer')) add(node)
    const clip = feed.getBoundingClientRect()
    for (const row of feed.children) add(row,clip)
    if (feed.offsetWidth > feed.clientWidth) {
      areas.push([clip.left+feed.clientWidth,clip.top,clip.right,clip.bottom,0,clip.top,clip.bottom].map(px))
    }
  }
  void invoke('chat_region',{areas}).catch(() => {
    if (compact() && !el('notice').textContent) notice('No se pudo actualizar el área del chat.')
  })
}
const geometry = new ResizeObserver(scheduleRegion)
for (const node of document.querySelectorAll('#feed,dialog,footer,.controls,.input,#featured,#notice')) geometry.observe(node)
new MutationObserver(scheduleRegion).observe(document.body,{subtree:true,childList:true,attributeFilter:['open']})
feed.addEventListener('scroll',scheduleRegion)
window.addEventListener('resize',scheduleRegion)
async function toggleChat() {
  const enabled = !compact()
  button('float').disabled = button('restore').disabled = true
  try {
    await invoke('floating',{enabled})
    document.documentElement.classList.toggle('floating',enabled)
    feed.scrollTop = feed.scrollHeight
    scheduleRegion()
  } catch { notice('No se pudo cambiar el modo de ventana. Abre LexiCon para Windows.') }
  finally { button('float').disabled = button('restore').disabled = false }
}
button('float').onclick = button('restore').onclick = toggleChat
for (const id of ['grip','resize']) {
  button(id).onpointerdown = e => {
    if (e.button !== 0) return
    e.preventDefault()
    void invoke('drag',{resize:id === 'resize'}).catch(()=>notice('No se pudo ajustar el chat.'))
  }
}
button('keep').onclick = () => {
  button('pick').click()
  detail.close()
}
const notice = (message:string) => { el('notice').textContent = message }
const draft = el('draft') as HTMLTextAreaElement
const names = {sharpen:'Dilo más preciso',craft:'Términos del oficio',bar:'Sube el listón',spark:'Ábrelo'}
const shelf:Pick<Offer,'w'|'d'>[] = JSON.parse(localStorage.getItem('words') || '[]')
let selected:Offer
let author = 0
let paused = false, busy = false, epoch = 0
let account:Account|null = null
let stopVoice:(()=>void)|undefined, listening = false, pending = ''
type Choice = {id:number,title:string} & ({pid:number}|{device:string})
let choices:Choice[] = [], screen:Choice|undefined, hash = ''
let voiceAt = 0, captureAt = 0
const ledger:Ledger = JSON.parse(localStorage.getItem('usage') || '{}')
const sessions:Ledger = {}
const budget = () => Math.max(.01,Number(field('budget').value) || .01)
const source = () => !account ? 'Diccionario local' : account.model.startsWith('gpt') ? 'GPT-6 Luna' : 'Haiku 5.5'
const blocked = () => account ? limit(sessions[periods(account)[0]],budget()) : ''

function show(o:Offer, row:HTMLElement) {
  selected = o
  document.querySelector('aside [aria-current]')?.removeAttribute('aria-current')
  row.setAttribute('aria-current','true')
  document.querySelector('article')!.dataset.size = o.w.length > 14 ? 'long' : o.w.length > 8 ? 'medium' : 'short'
  el('word').textContent = o.w
  el('kind').textContent = o.from === 'bank' ? names[o.kind] : 'Sugerencia del chat'
  el('definition').textContent = o.d
  el('example').textContent = o.eg
  el('stage').scrollTop = 0
  bookmarks()
}
function bookmarks() {
  const saved = shelf.some(o => norm(o.w) === norm(selected.w))
  el('pick').setAttribute('aria-pressed',String(saved))
  el('pick').setAttribute('aria-label',saved ? 'Quitar del estante' : 'Guardar palabra')
  el('plus').setAttribute('d',saved ? 'M6 13l4 4 8-9' : 'M6 13h12M12 7v12')
  el('count').textContent = shelf.length ? String(shelf.length) : ''
}
button('word').onclick = button('pick').onclick = () => {
  const index = shelf.findIndex(o => norm(o.w) === norm(selected.w))
  if (index < 0) shelf.unshift({w:selected.w,d:selected.d})
  else shelf.splice(index,1)
  localStorage.setItem('words',JSON.stringify(shelf))
  bookmarks()
}
button('shelf').onclick = () => {
  const list = el('saved')
  list.textContent = shelf.length ? '' : 'Toca una palabra en órbita para guardarla aquí.'
  for (const o of shelf) {
    const item = document.createElement('section')
    const def = document.createElement('p')
    def.textContent = o.d
    const remove = document.createElement('button')
    remove.textContent = 'Quitar'
    remove.onclick = () => {
      shelf.splice(shelf.indexOf(o),1)
      localStorage.setItem('words',JSON.stringify(shelf))
      item.remove()
      bookmarks()
      if (!shelf.length) list.textContent = 'Tu estante está vacío.'
    }
    item.append(o.w,def,remove)
    list.append(item)
  }
  ;(el('library') as HTMLDialogElement).showModal()
}
function append(row:HTMLElement) {
  feed.append(row)
  if (feed.children.length > 60) feed.firstElementChild?.remove()
  feed.scrollTop = feed.scrollHeight
}
function say(text:string) {
  const row = document.createElement('p')
  const b = document.createElement('b')
  b.textContent = 'Tú'
  if (streaming()) {
    row.append(badge('host'),b)
    message(row,text)
  } else row.append(b,text)
  append(row)
}
function wordRow(o:Offer, viewer:string, color:number) {
  const row = document.createElement('button')
  const name = document.createElement('b')
  const word = document.createElement('strong')
  name.textContent = viewer
  row.className = 'm'+color
  word.textContent = o.w
  row.append(name,word,' · ',o.why || o.d)
  row.onclick = () => openWord(o,row)
  return row
}
function openWord(o:Offer,row:HTMLElement) {
  show(o,row)
  if (!compact()) return
  el('term').textContent = o.w
  el('meaning').textContent = o.d
  el('usage').textContent = o.eg
  el('keep').textContent = el('pick').getAttribute('aria-pressed') === 'true' ? 'Quitar del estante' : 'Guardar palabra'
  detail.showModal()
}
function comments(offers:Offer[], automatic=false) {
  const rows = offers.slice(0,Number(field('pace').value))
  if (!rows.length && !automatic) notice('Sin coincidencias. Prueba con un problema concreto o el ejemplo local.')
  rows.forEach((o,i) => {
    const who = author++ % voices.length
    const row = wordRow(o,voices[who],who)
    append(row)
    if (!i && !detail.open) show(o,row)
  })
}

const streaming = () => field('mode').value === 'stream'
const picker = el('picker') as HTMLDialogElement
button('emotes').onclick = () => picker.showModal()
for (const code of codes) {
  const choice = document.createElement('button')
  choice.title = ':'+code+':'
  choice.append(emote(code),choice.title)
  choice.onclick = () => {
    const token = choice.title+' '
    if (draft.value.length+token.length<=draft.maxLength) draft.setRangeText(token,draft.selectionStart,draft.selectionEnd,'end')
    picker.close()
    draft.focus()
  }
  el('faces').append(choice)
}
new ResizeObserver(() => {
  if (streaming()) feed.scrollTop = feed.scrollHeight
}).observe(feed)
const featured = el('featured')
const lastPost = new Map<string,number>()
const rhythm = new Rhythm()
let round = 0, subscriptionAt = 0, lastWord = ''
const histories = {stream:document.createDocumentFragment(), words:document.createDocumentFragment()}
const moods = {
  mix:'Ideas, bromas y reacciones de la comunidad.',
  creative:'Ideas concretas, experimentos y otros caminos para tu proyecto.',
  fun:'Bromas, memes y respuestas entre compas.',
  game:'Reacciones de partida, teorías y jugadas sin spoilers.',
}
const mood = () => field('mood').value as Mood
for (const id of ['mood','compactMood','chatMood']) {
  if (id!=='mood') el(id).replaceChildren(...Array.from(el('mood').children,o=>o.cloneNode(true)))
  field(id).onchange = () => {
    const value = field(id).value
    for (const other of ['mood','compactMood','chatMood']) field(other).value = value
    el('moodInfo').textContent = moods[mood()]
    rhythm.clear()
  }
}
el('moodInfo').textContent = moods[mood()]

const memory = field('memory')
let recent:string[] = [], summary = '', turns = 0
function memoryStatus() {
  el('memoryState').textContent = !memory.checked ? 'Apagada' : !account ? 'Sin conexión' :
    (recent.length ? recent.length+' de 3 notas' : 'Sin notas')+(summary ? ' · Resumen activo' : '')
}
function clearContext() {
  epoch++
  recent = []
  turns = 0
  summary = ''
  lastWord = ''
  subscriptionAt = 0
  rhythm.clear()
  memoryStatus()
}
button('clearMemory').onclick = memory.onchange = clearContext

function streamComments(people:Cast, lines:{word?:Offer,chat:string[]}, automatic:boolean, example=false) {
  const {word,chat} = lines
  if (!word && !chat.length && !automatic) notice('El chat necesita un poco más de contexto.')
  const turn = ++round
  const pin = example || turn>=subscriptionAt
  const posts:Array<()=>void> = []
  if (word) {
    lastWord = word.w
    if (pin) subscriptionAt = turn+3
    posts.push(() => {
      const person = people[0]
      lastPost.set(person.name,turn)
      const row = wordRow(word,person.name,0)
      const name = row.querySelector('b')!
      const term = row.querySelector('strong')!
      if (pin) {
        const alert = document.createElement('span')
        alert.className = 'subscription'
        alert.append(name,' se suscribió')
        row.replaceChildren(alert,'¿Conoces «',term,'»? ',word.d)
        row.title = 'Suscripción simulada · Ver palabra'
        featured.replaceChildren(row)
        featured.hidden = false
        if (!detail.open) show(word,row)
      } else {
        row.className = 'term '+person.color
        row.replaceChildren(badge(person.badge),name,'Eso tiene nombre. ',term,' · ',word.why || word.d)
        append(row)
      }
    })
  }
  const speakers = people.slice(word ? 1 : 0)
  chat.slice(0,speakers.length).forEach((line,i) => {
    posts.push(() => {
      const at = word ? line.toLowerCase().indexOf(word.w.toLowerCase()) : -1
      const row = document.createElement(at<0 ? 'p' : 'button')
      const name = document.createElement('b')
      const person = speakers[i]
      name.textContent = person.name
      row.dataset.viewer = person.name
      row.className = person.color
      const previous = lastPost.get(person.name)
      if (i===0 && turn>1 && (!previous || turn-previous>3)) {
        const cue = document.createElement('small')
        cue.textContent = previous ? '↪ De vuelta en el chat' : '✦ Primer mensaje'
        row.append(cue)
      }
      lastPost.set(person.name,turn)
      row.append(badge(person.badge),name)
      const replyTo = speakers[i-1]?.name
      if (word && at>=0) {
        const term = document.createElement('strong')
        term.textContent = line.slice(at,at+word.w.length)
        message(row,line.slice(0,at),replyTo)
        row.append(term)
        message(row,line.slice(at+word.w.length),replyTo)
        row.onclick = () => openWord(word,row)
      } else message(row,line,replyTo)
      append(row)
    })
  })
  rhythm.add(posts)
}
function setMode(mode:string) {
  clearContext()
  const stream = mode === 'stream'
  histories[stream ? 'words' : 'stream'].append(...feed.children)
  feed.append(stream ? histories.stream : histories.words)
  field('mode').value = field('chatMode').value = mode
  el('pace').hidden = stream
  el('streamPace').hidden = !stream
  el('mood').hidden = !stream
  document.documentElement.classList.toggle('stream',stream)
  el('streamInfo').hidden = !stream
  el('emotes').hidden = !stream
  draft.placeholder = stream ? 'Escribe en el chat…' : 'Suéltalo como te salga…'
  el('demo').textContent = stream ? 'Probar stream local ↗' : 'Probar ejemplo local ↗'
  featured.hidden = !stream || !featured.childElementCount
  if (stream && !feed.childElementCount && !featured.childElementCount && !paused) {
    const hint = document.createElement('p')
    hint.textContent = '60 espectadores ficticios · Elige un ambiente y cuéntales qué estás haciendo. Las suscripciones son simuladas.'
    hint.id = 'intro'
    append(hint)
  }
  feed.scrollTop = feed.scrollHeight
}
for (const id of ['mode','chatMode']) field(id).onchange = () => setMode(field(id).value)

function drawCost() {
  const keys = account ? periods(account) : []
  const amounts = keys.map((k,i) => (i ? ledger : sessions)[k])
  const cost = el('cost')
  cost.replaceChildren()
  ;['Sesión','Día','Mes'].forEach((label,i) => {
    const value = amounts[i]
    const tag = document.createElement('span')
    const usd = value?.usd ?? 0
    tag.textContent = label+' '+(usd > 0 && usd < .0001 ? '<$0.0001' : '$'+usd.toFixed(usd ? 4 : 2))+(value?.pending ? ' + pendiente' : '')
    cost.append(tag)
  })
  const label = account ? source()+' · #'+account.id.slice(0,8) : 'Conectar clave'
  el('totals').textContent = Array.from(cost.children, item => item.textContent).join(' · ')+' USD'
  el('account').textContent = label
  el('account').classList.toggle('connected',!!account)
  el('identity').textContent = account ? 'En uso · '+label : 'Modo local · Sin envíos'
  el('source').textContent = busy ? 'Consultando…' : source()
}
function refresh() {
  drawCost()
  memoryStatus()
  button('send').disabled = busy || paused
  button('demo').disabled = busy || paused
  field('mode').disabled = field('chatMode').disabled = busy
  button('connect').disabled = button('forget').disabled = busy || checkingKey
  field('provider').disabled = checkingKey || busy
  draft.disabled = paused
  button('emotes').disabled = paused
  el('pause').textContent = paused ? '▷ Reanudar' : 'Ⅱ Pausar'
  el('voiceState').textContent = listening ? 'En escucha' : stopVoice ? 'Iniciando…' : 'Voz apagada'
  el('screenState').textContent = screen ? 'device' in screen ? 'Pantalla activa' : 'Ventana activa' : 'Sin captura'
  el('mic').title = el('voiceState').textContent!
  for (const [id,label] of [['mic','voiceState'],['screen','screenState']]) {
    el(id).setAttribute('aria-label',el(label).textContent!)
  }
  el('screen').title = screen?.title || 'Captura de ventana o pantalla'
  el('mic').setAttribute('aria-pressed',String(!!stopVoice))
  el('screen').setAttribute('aria-pressed',String(!!screen))
  el('voiceInfo').textContent = 'Vosk procesa la voz aquí. '+(account ? 'Se enviará la transcripción nueva a '+source()+'.' : 'Solo se consultará el diccionario local.')
  const monitor = field('scope').value==='monitor'
  field('scope').disabled = !!screen
  el('screenInfo').textContent = screen ? 'Enviando cambios de '+screen.title :
    (account ? 'Se enviarán los cambios a '+source()+'. ' : 'Requiere una clave. ')+
    (monitor ? 'Incluye todas las apps y notificaciones visibles en ese monitor. Oculta datos privados. Se excluye LexiCon.' : 'Solo se captura la ventana elegida. Evita contenido privado.')
  button('listen').textContent = stopVoice ? 'Apagar micrófono' : 'Activar micrófono'
  button('choose').textContent = screen ? 'Detener capturas' : monitor ? 'Elegir pantalla' : 'Elegir ventana'
  button('share').textContent = monitor ? 'Activar y enviar pantalla completa' : 'Activar y enviar ventana'
  button('listen').disabled = paused || (busy && !stopVoice)
  button('choose').disabled = !account || paused || (busy && !screen)
  el('windows').hidden = el('share').hidden = !choices.length
  el('profile').textContent = field('preset').value
}
function silence() {
  if (streaming() && stopVoice) clearContext()
  stopVoice?.()
  stopVoice = undefined
  listening = false
  pending = ''
}
function unshare() {
  if (streaming() && screen) clearContext()
  screen = undefined
  hash = ''
  choices = []
  el('windows').replaceChildren()
  el('windowStatus').textContent = ''
}
function stop() {
  clearContext()
  silence()
  unshare()
  refresh()
}
function pause(message:string) {
  paused = true
  stop()
  notice(message)
}
button('pause').onclick = () => {
  if (!paused) return pause('En pausa. Voz y captura apagadas.')
  if (blocked()) return notice(blocked())
  paused = false
  notice('')
  refresh()
}
field('budget').onchange = () => {
  field('budget').value = String(budget())
  if (!busy && blocked()) pause(blocked())
}
function updateUsage(keys:string[], cost:number|null, delta:number) {
  record(sessions,[keys[0]],cost,delta)
  record(ledger,keys.slice(1),cost,delta)
  localStorage.setItem('usage',JSON.stringify(ledger))
  drawCost()
}

async function submit(text:string, jpeg:string|null = null, automatic=false, example=false) {
  if (paused || busy || (!text && !jpeg)) return
  if (!example && blocked()) return pause(blocked())
  notice('')
  el('intro')?.remove()
  if (text) say(text)
  const pace = field('streamPace').value
  const count = pace==='auto' ? (example ? 5 : 3+Math.floor(Math.random()*3)) : Number(pace)
  const people = streaming() ? cast(count,mood()) : null
  const tone = mood()
  if (!account || example) {
    if (!people) return comments(local(text),automatic)
    return streamComments(people,localLines(text,people,true,example ? '' : lastWord,example,tone),automatic,example)
  }
  const keys = periods(account)
  const generation = epoch
  busy = true
  refresh()
  try {
    updateUsage(keys,null,1)
    const context = memory.checked ? {recent,summary,refresh:turns%3===2} : undefined
    const stream = people ? {voices:people.map(p=>p.name+' ('+p.voice+')'),feature:true,mood:tone,memory:context} : null
    const result = await invoke<{reply:string,usd:number|null}>('consult',{id:account.id,text,jpeg,stream})
    updateUsage(keys,result.usd,result.usd === null ? 0 : -1)
    if (generation === epoch) {
      if (people) {
        const lines = parseStream(result.reply,true,lastWord)
        if (context) {
          turns++
          if (lines.note) recent = [...recent,lines.note].slice(-3)
          if (context.refresh && lines.summary) summary = lines.summary
        }
        if (tone===mood()) {
          if (!lines.word && text) {
            lines.word = local(text).find(o=>o.w!==lastWord)
            // A bank suggestion takes the last slot without changing the authors of replies.
            if (lines.word) people.unshift(people.pop()!)
          }
          streamComments(people,lines,automatic)
        }
      } else comments(readReading(result.reply,'es').offers,automatic)
    }
    if (blocked()) pause(blocked())
    else if (sessions[keys[0]].usd >= budget()*.8) notice('Ya usaste el 80 % o más del presupuesto.')
  } catch (error) {
    if (error === 'rejected') {
      updateUsage(keys,0,-1)
      pause('Consulta rechazada. Revisa la clave y los límites del proveedor.')
    } else pause('No se pudo confirmar el costo. En pausa por seguridad.')
  } finally { busy = false; refresh() }
}
button('send').onclick = () => {
  const text = draft.value.trim()
  if (!text) return draft.focus()
  draft.value = ''
  void submit(text)
}
draft.onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    button('send').click()
  }
}
button('demo').onclick = () => void submit(streaming()?streamSample:sample,null,false,true)
function settings(target?:string) {
  options.showModal()
  void displayProvider()
  options.scrollTop = 0
  if (target) el(target).scrollIntoView({block:'start'})
}
for (const id of ['settings','account','profile']) button(id).onclick = () => settings(id === 'profile' ? 'chatHead' : undefined)
document.querySelectorAll<HTMLButtonElement>('.close').forEach(b => b.onclick = () => b.closest('dialog')!.close())
options.onclose = () => { field('key').value = ''; el('connectionStatus').textContent = '' }
const provider = el('provider') as HTMLSelectElement
const keyField = field('key')
const connectionStatus = el('connectionStatus')
let checkingKey = false, savedKey = false
function keyControls() {
  const local = provider.value === 'local'
  el('cloud').hidden = local || checkingKey
  button('forget').hidden = !savedKey
  el('keyInfo').textContent = savedKey ? 'Clave guardada en Windows. Deja el campo vacío para usarla.' :
    'Windows guardará la clave para tu usuario en este equipo.'
  keyField.placeholder = savedKey ? 'Nueva clave para reemplazarla' : 'Clave personal de la API'
  button('connect').textContent = local ? 'Volver al modo local' : checkingKey ? 'Consultando Windows…' :
    !savedKey ? 'Guardar y usar clave' : keyField.value.trim() ? 'Reemplazar y usar clave' : 'Usar clave guardada'
}
async function displayProvider() {
  if (checkingKey) return
  keyField.value = ''
  connectionStatus.textContent = ''
  savedKey = false
  checkingKey = provider.value !== 'local'
  keyControls()
  refresh()
  if (!checkingKey) return
  try {
    savedKey = await invoke<boolean>('saved_key',{provider:provider.value})
  } catch {
    connectionStatus.textContent = 'No se pudo consultar el Administrador de credenciales de Windows.'
    provider.value = 'local'
  } finally {
    checkingKey = false
    keyControls()
    refresh()
  }
}
provider.onchange = displayProvider
keyField.oninput = keyControls
button('forget').onclick = async () => {
  if (busy || !savedKey || !confirm('¿Borrar de Windows la clave de '+provider.selectedOptions[0].text+'?')) return
  busy = true
  refresh()
  try {
    const active = await invoke<boolean>('forget_key',{provider:provider.value})
    if (active) {
      account = null
      stop()
    }
    savedKey = false
    keyField.value = ''
    keyControls()
    connectionStatus.textContent = 'Clave eliminada de Windows.'
  } catch { connectionStatus.textContent = 'Windows no pudo borrar la clave.' }
  finally { busy = false; refresh() }
}
button('connect').onclick = async () => {
  if (busy || checkingKey) return
  const key = keyField.value.trim()
  if (provider.value !== 'local' && !key && !savedKey) return keyField.focus()
  busy = true
  stop()
  keyField.value = ''
  try {
    account = await invoke<Account|null>('configure',{provider:provider.value,key})
    savedKey = !!account
    connectionStatus.textContent = account ? 'Clave guardada. Se comprobará en tu primer envío.' : 'Modo local. Tus claves siguen guardadas.'
  } catch (error) {
    account = null
    if (error === 'missing') savedKey = false
    connectionStatus.textContent = error === 'invalid' ? 'Revisa la clave y el proveedor. No se guardaron cambios.' :
      error === 'missing' ? 'Ya no hay una clave guardada. Ingresa una nueva.' : 'Windows no pudo guardar o recuperar la clave.'
  } finally {
    busy = false
    keyControls()
    if (blocked()) pause(blocked())
    refresh()
  }
}
const seconds = (id:string) => Number(field(id).value)*1000
function schedule() {
  voiceAt = Date.now()+seconds('voiceEvery')
  captureAt = Date.now()+seconds('screenEvery')
}
field('preset').onchange = () => {
  const index = (el('preset') as HTMLSelectElement).selectedIndex
  field('voiceEvery').value = ['60','15','5'][index]
  field('screenEvery').value = ['120','60','30'][index]
  if (!streaming()) field('pace').value = ['1','2','3'][index]
  schedule()
  refresh()
}
field('voiceEvery').onchange = field('screenEvery').onchange = schedule
button('mic').onclick = () => {
  if (!stopVoice) return settings('voiceHead')
  silence()
  refresh()
}
button('listen').onclick = () => {
  if (stopVoice) return button('mic').click()
  if (paused || busy) return
  options.close()
  notice('')
  const fail = () => {
    silence()
    refresh()
    notice('Voz apagada. Comprueba el modelo local y el permiso del micrófono.')
  }
  try {
    stopVoice = listen(text => { pending = (pending+' '+text).trim() }, () => {
      listening = true
      voiceAt = Date.now()+seconds('voiceEvery')
      refresh()
    },fail)
    refresh()
  } catch { fail() }
}
button('screen').onclick = () => {
  if (!screen) return settings('screenHead')
  unshare()
  refresh()
}
field('scope').onchange = () => { unshare(); refresh() }
function captureError(error:unknown) {
  if (error==='exclude') return 'Windows no pudo excluir LexiCon. Elige una ventana.'
  if (error==='other') return 'Minimiza las otras copias de LexiCon antes de compartir la pantalla.'
  return 'Comprueba la ventana o pantalla y vuelve a elegirla.'
}
button('choose').onclick = async () => {
  if (screen) return button('screen').click()
  const generation = epoch
  const scope = field('scope').value
  try {
    const list = await invoke<Choice[]>(scope==='monitor'?'monitors':'windows')
    if (generation !== epoch || paused || !options.open || scope!==field('scope').value) return
    choices = list
    el('windows').replaceChildren(...list.map((w,i) => new Option(w.title,String(i))))
    el('windowStatus').textContent = list.length ? '' : 'No hay fuentes disponibles.'
    refresh()
    el('share').scrollIntoView({block:'nearest'})
  } catch (error) { unshare(); refresh(); el('windowStatus').textContent = captureError(error) }
}
button('share').onclick = () => {
  if (!account || paused) return
  screen = choices[Number(field('windows').value)]
  choices = []
  el('windows').replaceChildren()
  captureAt = Date.now()+seconds('screenEvery')
  options.close()
  refresh()
}
let checking = false
setInterval(async () => {
  if (paused || busy || checking) return
  const now = Date.now()
  let jpeg = null
  if (screen && now >= captureAt) {
    checking = true
    const target = screen
    captureAt = now+seconds('screenEvery')
    try {
      type Frame = [string,string]|null
      const frame = 'device' in target
        ? await invoke<Frame>('capture_monitor',{id:target.id,device:target.device,previous:hash})
        : await invoke<Frame>('capture',{id:target.id,pid:target.pid,previous:hash})
      if (screen !== target || busy || paused) return
      if (frame) [hash,jpeg] = frame
    } catch (error) {
      if (screen !== target) return
      unshare()
      notice('Captura detenida. '+captureError(error))
      refresh()
    } finally { checking = false }
  }
  if (busy || paused) return
  let text = ''
  if (listening && now >= voiceAt) {
    text = pending
    pending = ''
    voiceAt = now+seconds('voiceEvery')
  }
  if (text || jpeg) void submit(text,jpeg,true)
},500)
window.addEventListener('pagehide',stop)
setInterval(drawCost,60000)
comments(local('Son muchos pasos para pagar. Es engorroso y la gente abandona. Si reintento, me cobra dos veces.'))
refresh()
orbit(document.querySelector('canvas')!,button('motion'))
