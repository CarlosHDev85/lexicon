import { norm, readReading, type Offer } from '../../hooks/core'
import { localProject } from './project'
import { orbit } from './orbit'
import { listen } from './voice'
import { cast, localLines, parseStream, streamSample, type Cast, type Mood } from './stream'
import { Rhythm } from './rhythm'
import { badge, codes, emote, message } from './emotes'
import { limit, local, periods, record, sample, voices, type Account, type Ledger } from './logic'
import { invoke, linux, mac, system, vault } from './native'
import { createOffice } from './office-ui'
import type { OfficeIntent, OfficeSource } from './office'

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
    for (const node of document.querySelectorAll('.controls,.input,#brief,#featured,#officeBar,#notice:not(:empty),footer')) add(node)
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
for (const node of document.querySelectorAll('#feed,dialog,footer,.controls,.input,#brief,#featured,#officeBar,#notice')) geometry.observe(node)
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
  } catch { notice(mac ? 'Sal de pantalla completa antes de abrir el chat flotante.' : 'No se pudo cambiar el modo de ventana. Abre LexiCon para '+system+'.') }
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
  if (dialogWord) toggleSaved(dialogWord)
  else button('pick').click()
  detail.close()
}
const notice = (message:string) => { el('notice').textContent = message }
const draft = el('draft') as HTMLTextAreaElement
const names = {sharpen:'Dilo más preciso',craft:'Términos del oficio',bar:'Sube el listón',spark:'Ábrelo'}
const shelf:Pick<Offer,'w'|'d'>[] = JSON.parse(localStorage.getItem('words') || '[]')
let selected:Offer
let dialogWord:Offer|undefined
detail.onclose = ()=>{
  if (dialogWord) {
    dialogWord = undefined
    for (const id of ['term','meaning','usage']) el(id).textContent = ''
  }
}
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
button('word').onclick = button('pick').onclick = () => toggleSaved(selected)
function toggleSaved(offer:Offer) {
  const index = shelf.findIndex(o => norm(o.w) === norm(offer.w))
  if (index < 0) shelf.unshift({w:offer.w,d:offer.d})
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
  if (office.active || visible==='project') dialogWord = o
  else {
    show(o,row)
    if (!compact()) return
  }
  el('term').textContent = o.w
  el('meaning').textContent = o.d
  el('usage').textContent = o.eg
  el('keep').textContent = shelf.some(item=>norm(item.w)===norm(o.w)) ? 'Quitar del estante' : 'Guardar palabra'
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
const office = createOffice({
  append,say,notice,openWord,refresh,stop,
  invalidate:()=>{ pending = ''; hash = ''; clearContext() },
  settings:()=>settings('chatHead'),connected:()=>!!account,busy:()=>busy,paused:()=>paused,
  ask:(text,intent)=>void submit(text,null,false,false,intent),
})
const moods = {
  mix:'Ideas, bromas y reacciones de la comunidad.',
  creative:'Ideas concretas, experimentos y otros caminos para tu proyecto.',
  fun:'Bromas, memes y respuestas entre compas.',
  game:'Reacciones de partida, teorías y jugadas sin spoilers.',
  office:'Retoma tu plan con una audiencia simulada. El chat y los avisos solo duran esta sesión.',
}
const mood = () => field('mood').value as Mood
for (const id of ['mood','compactMood','chatMood']) {
  if (id!=='mood') el(id).replaceChildren(...Array.from(el('mood').children,o=>o.cloneNode(true)))
  field(id).onchange = () => {
    const value = field(id).value
    for (const other of ['mood','compactMood','chatMood']) field(other).value = value
    el('moodInfo').textContent = moods[mood()]
    rhythm.clear()
    switchConversation()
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
const brief = el('brief')
const form = el('briefForm') as HTMLFormElement
const results = el('briefResults')
function editProject() {
  form.hidden = false
  results.hidden = true
  brief.scrollTop = 0
  field('project').focus()
}
button('editProject').onclick = editProject
function showTerms(offers:Offer[], localOnly:boolean) {
  const terms = el('terms')
  terms.replaceChildren()
  if (!offers.length) {
    notice(localOnly ? 'Sin coincidencias locales. Añade un detalle concreto o conecta una clave para explorar otros temas.' :
      'No llegaron términos con ejemplos. Prueba a precisar el resultado.')
    return
  }
  for (const o of offers) {
    const item = document.createElement('li')
    const row = document.createElement('button')
    const title = document.createElement('strong')
    const example = document.createElement('em')
    title.textContent = o.w
    example.textContent = o.eg
    row.append(title,o.d,example)
    row.onclick = () => openWord(o,row)
    item.append(row)
    terms.append(item)
  }
  el('briefCount').textContent = offers.length+(offers.length===1?' término':' términos')+' · '+(localOnly?'Local':source())
  form.hidden = true
  results.hidden = false
  brief.scrollTop = 0
}
form.onsubmit = event => {
  event.preventDefault()
  const project = field('project').value.trim(), goal = field('projectGoal').value.trim()
  if (!project || !goal) return field(!project?'project':'projectGoal').focus()
  void submit(JSON.stringify({project,goal}))
}
button('tryProject').onclick = () => {
  for (const id of ['project','projectGoal']) field(id).value = field(id).placeholder
  notice('')
  showTerms(localProject(field('project').value,field('projectGoal').value),true)
}
let visible:'project'|'words'|'stream'|'office' = 'words'
function switchConversation() {
  const stream = streaming()
  const next = stream ? mood()==='office' ? 'office' : 'stream' : field('mode').value==='project' ? 'project' : 'words'
  if (next===visible) return
  const crossesOffice = visible==='office' || next==='office'
  const project = next==='project'
  if (crossesOffice || project || visible==='project') {
    stop()
    notice('')
  } else clearContext()
  if (crossesOffice) {
    draft.value = ''
    field('scope').value = 'window'
    el('windowStatus').textContent = ''
  }
  if (visible==='office') feed.replaceChildren()
  else if (visible!=='project') histories[visible].append(...feed.children)
  if (!project && next!=='office') feed.append(histories[next])
  visible = next
  document.documentElement.classList.toggle('project',project)
  brief.hidden = !project
  feed.hidden = project
  el('pace').hidden = stream || project
  el('streamPace').hidden = !stream
  el('mood').hidden = !stream
  document.documentElement.classList.toggle('stream',stream)
  el('streamInfo').hidden = !stream
  el('emotes').hidden = !stream || next==='office'
  draft.placeholder = stream ? 'Escribe en el chat…' : 'Suéltalo como te salga…'
  el('demo').textContent = stream ? 'Probar stream local ↗' : 'Probar ejemplo local ↗'
  featured.hidden = next!=='stream' || !featured.childElementCount
  if (crossesOffice) {
    office.activate(next==='office')
    if (!office.active && office.state.reminders.length) notice('Oficina · Avisos suspendidos hasta volver a ese ambiente.')
  }
  if (next==='stream' && !feed.childElementCount && !featured.childElementCount && !paused) {
    const hint = document.createElement('p')
    hint.textContent = '60 espectadores ficticios · Elige un ambiente y cuéntales qué estás haciendo. Las suscripciones son simuladas.'
    hint.id = 'intro'
    append(hint)
  }
  feed.scrollTop = feed.scrollHeight
  refresh()
}
function setMode(mode:string) {
  field('mode').value = field('chatMode').value = mode
  switchConversation()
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
  el('source').textContent = busy ? 'Consultando…' : office.active && !account ? 'Local' : source()
}
function refresh() {
  drawCost()
  memoryStatus()
  for (const id of ['generate','tryProject','project','projectGoal']) field(id).disabled = busy || paused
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
  el('voiceInfo').textContent = (mac ? 'macOS transcribe en español en este Mac. ' : 'Vosk procesa la voz aquí. ')+(account ? 'Se enviará la transcripción nueva a '+source()+'.' : 'Solo se consultará el diccionario local.')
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
  office.render()
  if (office.active) {
    const away = office.state.away
    const tips = office.tips()
    const ready = office.automatic && !!account
    const reason = away ? 'Pulsa Volví para continuar.' : !office.state.goal ? 'Fija una meta primero.' :
      !account ? 'Conecta una clave para el análisis.' : ''
    field('scope').disabled = true
    button('mic').disabled = button('screen').disabled = away
    button('choose').disabled ||= !screen && (!office.state.goal || away || !!blocked())
    button('listen').disabled ||= !stopVoice && (away || (tips && (!ready || !!blocked())))
    el('voiceInfo').textContent = !tips ? 'Dictado local en el cuadro del chat. Revisa el texto antes de enviarlo.' :
      reason || 'Pistas · La voz se transcribe aquí. Se enviará texto nuevo junto con tu plan a '+source()+' cada minuto, si hay actividad.'
    el('screenInfo').textContent = reason || (screen ? 'Compartiendo '+screen.title+' con '+source()+'.' :
      'Solo la ventana elegida. '+(tips?'Cada minuto se pueden enviar cambios y tu plan a ':'Envía una imagen y tu plan a ')+source()+'. Evita datos privados.')
    button('share').textContent = tips?'Activar y enviar ventana':'Enviar una imagen y revisar'
    button('share').disabled = paused || busy || away || !office.state.goal || !!blocked()
    button('demo').disabled ||= away
    button('guideTips').hidden = away || (tips && !!(screen || stopVoice))
    button('guideTips').disabled = paused || busy
    button('guideTips').textContent = !tips ? 'Configurar pistas' : !account ? 'Conectar clave' :
      !office.state.goal ? 'Pistas · Falta la meta' : 'Elegir fuente'
  } else {
    button('mic').disabled = button('screen').disabled = button('share').disabled = visible==='project'
    if (visible==='project') {
      button('listen').disabled = button('choose').disabled = true
      el('voiceInfo').textContent = el('screenInfo').textContent = 'Modo proyecto solo usa tus dos respuestas escritas.'
    }
  }
}
function silence() {
  if (streaming() && stopVoice) clearContext()
  if (office.active && stopVoice) office.state.clearObservations()
  stopVoice?.()
  stopVoice = undefined
  listening = false
  pending = ''
}
function unshare() {
  if (streaming() && screen) clearContext()
  if (office.active && screen) office.state.clearObservations()
  screen = undefined
  hash = ''
  choices = []
  el('windows').replaceChildren()
  el('windowStatus').textContent = ''
}
function stop() {
  clearContext()
  office.state.clearObservations()
  silence()
  unshare()
  refresh()
}
function pause(message:string) {
  paused = true
  stop()
  notice(message)
}
function billingStop(message:string) {
  if (!office.active) return pause(message)
  // Keep requested reminders and local controls working when a provider is unavailable.
  stop()
  notice(message+' Oficina sigue disponible en local.')
}
button('pause').onclick = () => {
  if (!paused) return pause('En pausa. Voz y captura apagadas.')
  if (blocked() && !office.active) return notice(blocked())
  paused = false
  notice('')
  refresh()
  office.tick()
}
field('budget').onchange = () => {
  field('budget').value = String(budget())
  if (!busy && blocked()) billingStop(blocked())
}
function updateUsage(keys:string[], cost:number|null, delta:number) {
  record(sessions,[keys[0]],cost,delta)
  record(ledger,keys.slice(1),cost,delta)
  localStorage.setItem('usage',JSON.stringify(ledger))
  drawCost()
}

async function submit(text:string, jpeg:string|null = null, automatic=false, example=false, intent?:OfficeIntent) {
  if (paused || busy || (!text && !jpeg)) return
  if (!example && blocked()) return billingStop(blocked())
  if (office.active!==!!intent) return
  notice('')
  el('intro')?.remove()
  const project = visible==='project'
  if (project && automatic) return
  if (text && !intent && !project) say(text)
  const pace = field('streamPace').value
  const count = pace==='auto' ? (example ? 5 : 3+Math.floor(Math.random()*3)) : Number(pace)
  const people = streaming() && !intent ? cast(count,mood()) : null
  const tone = mood()
  if (!account || example) {
    if (intent) return
    if (project) return showTerms(localProject(field('project').value.trim(),field('projectGoal').value.trim()),true)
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
    const origin:OfficeSource = jpeg ? text?'both':'window' : automatic?'voice':'text'
    const stream = intent ? {voices:[],feature:false,mood:'office',office:office.state.context(intent,origin)} :
      people ? {voices:people.map(p=>p.name+' ('+p.voice+')'),feature:true,mood:tone,memory:context} : null
    const result = await invoke<{reply:string,usd:number|null}>('consult',{id:account.id,text,jpeg,stream,project})
    updateUsage(keys,result.usd,result.usd === null ? 0 : -1)
    if (generation === epoch) {
      if (project) {
        showTerms(readReading(result.reply,'es').offers.filter(o=>o.eg).slice(0,10),false)
      } else if (intent) {
        office.receive(result.reply,intent,origin)
      } else if (people) {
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
    if (blocked()) billingStop(blocked())
    else if (generation===epoch && sessions[keys[0]].usd >= budget()*.8) notice('Ya usaste el 80 % o más del presupuesto.')
  } catch (error) {
    if (error === 'rejected') {
      updateUsage(keys,0,-1)
      if (generation===epoch) billingStop('Consulta rechazada. Revisa la clave y los límites del proveedor.')
    } else billingStop('No se pudo confirmar el costo. Consultas en pausa.')
  } finally { busy = false; refresh() }
}
button('send').onclick = () => {
  const text = draft.value.trim()
  if (!text) return draft.focus()
  if (office.active) {
    if (office.typed(text)) draft.value = ''
    return
  }
  draft.value = ''
  void submit(text)
}
draft.onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    button('send').click()
  }
}
button('demo').onclick = () => office.active ? office.review() : void submit(streaming()?streamSample:sample,null,false,true)
function settings(target?:string) {
  options.showModal()
  void displayProvider()
  options.scrollTop = 0
  if (target) el(target).scrollIntoView({block:'start'})
}
for (const id of ['settings','account','profile']) button(id).onclick = () => settings(id === 'profile' ? 'chatHead' : undefined)
button('guideTips').onclick = () => {
  if (!office.tips()) {
    field('officePace').value = 'tips'
    stop()
  }
  if (!account) settings()
  else if (!office.state.goal) button('officeEdit').click()
  else settings('voiceHead')
}
document.querySelectorAll<HTMLButtonElement>('.close').forEach(b => b.onclick = () => b.closest('dialog')!.close())
options.onclose = () => { field('key').value = ''; el('connectionStatus').textContent = '' }
const provider = el('provider') as HTMLSelectElement
const keyField = field('key')
const connectionStatus = el('connectionStatus')
// Linux also says where the key comes from. The other systems only have one place.
type Saved = boolean|'vault'|'session'|'env'|null
let checkingKey = false, savedKey:Saved = false
function keyControls() {
  const local = provider.value === 'local'
  el('cloud').hidden = local || checkingKey
  button('forget').hidden = !savedKey || savedKey==='env'
  el('keyInfo').textContent = savedKey==='env' ? 'Clave encontrada en la variable '+(provider.value==='openai'?'OPENAI':'ANTHROPIC')+'_API_KEY. Deja el campo vacío para usarla.' :
    savedKey==='session' ? 'No hay un llavero disponible. La clave solo está en memoria hasta que cierres LexiCon.' :
    savedKey ? 'Clave guardada en '+vault+'. Deja el campo vacío para usarla.' :
    system+' guardará la clave para tu usuario en este equipo.'
  keyField.placeholder = savedKey ? 'Nueva clave para reemplazarla' : 'Clave personal de la API'
  button('connect').textContent = local ? 'Volver al modo local' : checkingKey ? 'Consultando '+vault+'…' :
    !savedKey ? 'Guardar y usar clave' : keyField.value.trim() ? 'Reemplazar y usar clave' :
    savedKey==='env' ? 'Usar clave del entorno' : 'Usar clave guardada'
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
    savedKey = await invoke<Saved>('saved_key',{provider:provider.value})
  } catch {
    connectionStatus.textContent = 'No se pudo consultar '+(mac || linux ? vault : 'el Administrador de credenciales de Windows')+'.'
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
  if (busy || !savedKey || !confirm('¿Borrar la clave de '+provider.selectedOptions[0].text+' guardada en '+vault+'?')) return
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
    connectionStatus.textContent = 'Clave eliminada.'
  } catch { connectionStatus.textContent = system+' no pudo borrar la clave.' }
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
    savedKey = !!account && (!linux || await invoke<Saved>('saved_key',{provider:provider.value}))
    connectionStatus.textContent = account ? (savedKey==='session' || savedKey==='env' ? 'Clave en uso.' : 'Clave guardada.')+' Se comprobará en tu primer envío.' : 'Modo local. Tus claves siguen guardadas.'
  } catch (error) {
    account = null
    if (error === 'missing') savedKey = false
    connectionStatus.textContent = error === 'invalid' ? 'Revisa la clave y el proveedor. No se guardaron cambios.' :
      error === 'missing' ? 'Ya no hay una clave guardada. Ingresa una nueva.' : system+' no pudo guardar o recuperar la clave.'
  } finally {
    busy = false
    keyControls()
    if (blocked()) billingStop(blocked())
    refresh()
  }
}
const seconds = (id:string) => office.active ? 60000 : Number(field(id).value)*1000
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
    notice(mac ? 'Voz apagada. Revisa los permisos de micrófono y reconocimiento de voz, y el dictado local en español.' : 'Voz apagada. Comprueba el modelo local y el permiso del micrófono.')
  }
  try {
    stopVoice = listen(text => {
      if (office.active) {
        if (!office.tips()) {
          draft.value = (draft.value+' '+text).trim().slice(0,draft.maxLength)
          return
        }
        if (!office.canObserve()) return
      }
      pending = (pending+' '+text).trim().slice(-8000)
    }, () => {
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
  if (error==='permission') return 'Permite grabar la pantalla en Ajustes del Sistema → Privacidad y seguridad y vuelve a abrir LexiCon.'
  if (error==='exclude') return system+' no pudo excluir LexiCon. Elige una ventana.'
  if (error==='compositor') return 'Este escritorio no usa un compositor. Activa uno o elige Pantalla completa.'
  if (error==='other') return 'Minimiza las otras copias de LexiCon antes de compartir la pantalla.'
  return 'Comprueba la ventana o pantalla y vuelve a elegirla.'
}
button('choose').onclick = async () => {
  if (screen) return button('screen').click()
  const generation = epoch
  const scope = office.active?'window':field('scope').value
  try {
    const list = await invoke<Choice[]>(scope==='monitor'?'monitors':'windows')
    if (generation !== epoch || paused || !options.open || scope!==field('scope').value) return
    choices = list
    el('windows').replaceChildren(...list.map((w,i) => new Option(w.title,String(i))))
    el('windowStatus').textContent = (list.length ? '' : 'No hay fuentes disponibles. ')+
      (linux && scope!=='monitor' ? 'En Wayland solo aparecen las apps que usan XWayland.' : '')
    refresh()
    el('share').scrollIntoView({block:'nearest'})
  } catch (error) {
    if (generation!==epoch) return
    unshare(); refresh(); el('windowStatus').textContent = captureError(error)
  }
}
button('share').onclick = async () => {
  if (!account || paused || busy) return
  const target = choices[Number(field('windows').value)]
  if (!target || (office.active && ('device' in target || !office.state.goal || office.state.away))) return
  choices = []
  el('windows').replaceChildren()
  options.close()
  if (office.active && !office.tips() && 'pid' in target) {
    const generation = epoch
    busy = true
    refresh()
    let frame:Frame = null
    try {
      frame = await invoke<Frame>('capture',{id:target.id,pid:target.pid,previous:''})
    } catch (error) {
      if (generation===epoch) notice(captureError(error))
    } finally { busy = false; refresh() }
    if (generation===epoch && frame) void submit('',frame[1],false,false,'review')
    return
  }
  screen = target
  captureAt = Date.now()+seconds('screenEvery')
  refresh()
}
type Frame = [string,string]|null
let checking = false
setInterval(async () => {
  if (paused || busy || checking) return
  if (office.active && !office.canObserve()) {
    pending = ''
    return
  }
  const now = Date.now()
  let jpeg = null
  if (screen && now >= captureAt) {
    checking = true
    const target = screen
    const generation = epoch
    captureAt = now+seconds('screenEvery')
    try {
      const frame = 'device' in target
        ? await invoke<Frame>('capture_monitor',{id:target.id,device:target.device,previous:hash})
        : await invoke<Frame>('capture',{id:target.id,pid:target.pid,previous:hash})
      if (generation!==epoch || screen !== target || busy || paused || (office.active && !office.canObserve())) return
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
  if (text || jpeg) void submit(text,jpeg,true,false,office.active?'observe':undefined)
},500)
window.addEventListener('pagehide',stop)
setInterval(drawCost,60000)
comments(local('Son muchos pasos para pagar. Es engorroso y la gente abandona. Si reintento, me cobra dos veces.'))
refresh()
if ((window as Window & {LEXICON_OFFICE?:boolean}).LEXICON_OFFICE) {
  for (const id of ['mood','compactMood','chatMood']) field(id).value = 'office'
  el('moodInfo').textContent = moods.office
  setMode('stream')
}
orbit(document.querySelector('canvas')!,button('motion'))
