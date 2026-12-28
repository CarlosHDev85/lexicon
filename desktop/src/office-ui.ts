import type { Offer } from '../../hooks/core'
import { local } from './logic'
import { invoke } from './native'
import { Office, MAX_REMINDERS, PLAN_LIMIT, nextOfficeTime, parseOffice, parseOfficeCommand,
  type OfficeIntent, type OfficeSource, type OfficePlan, type Reminder } from './office'

type Host = {
  append:(row:HTMLElement)=>void
  say:(text:string)=>void
  notice:(text:string)=>void
  openWord:(word:Offer,row:HTMLElement)=>void
  refresh:()=>void
  settings:()=>void
  stop:()=>void
  invalidate:()=>void
  connected:()=>boolean
  busy:()=>boolean
  paused:()=>boolean
  ask:(text:string,intent:OfficeIntent)=>void
}

const people = {
  context:['DoñaCache','peach'],
  review:['LicBugencio','mint'],
  phrase:['PuntoYComa','sky'],
}
const el = (id:string) => document.getElementById(id)!
const btn = (id:string) => el(id) as HTMLButtonElement
const input = (id:string) => el(id) as HTMLInputElement
const clock = (ms:number) => new Date(ms).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',hour12:false})
const planFields = ['goal','criteria','progress','next'] as const
const panes = ['plan','timers','wrap'] as const
type Pane = typeof panes[number]
function action(text:string, click:()=>void) {
  const button = document.createElement('button')
  button.textContent = text
  button.onclick = click
  return button
}

export function createOffice(host:Host) {
  const state = new Office()
  state.suspended = true
  const dialog = el('officeDialog') as HTMLDialogElement
  const neutral = () => input('officeStyle').value==='card'
  const tips = () => input('officePace').value==='tips'
  const due = btn('officeDue')
  let active = false, version = 0, count = 0
  let pane:Pane = 'plan'
  const feedback = (msg:string) => { el('officeFeedback').textContent = msg }
  const locked = () => !active || host.paused()
  const when = (r:Reminder) => r.notified ? 'Avisado' : r.due===null ? 'Al volver' :
    (new Date().toDateString()===new Date(r.due).toDateString() ? 'Hoy ' : 'Mañana ')+clock(r.due)

  function render() {
    if (state.reminders.length!==count) {
      count = state.reminders.length
      void invoke('office_reminders',{count}).catch(()=>host.notice('No se pudo activar la advertencia al cerrar.'))
    }
    state.suspended = locked()
    const pending = state.suspended && count ? ' · '+(count===1?'1 aviso suspendido':count+' avisos suspendidos') : ''
    el('officeBar').hidden = el('officeStage').hidden = el('officeSettings').hidden = el('officeWrap').hidden = !active
    if (!active) {
      el('officeLabel').textContent = el('officeTitle').textContent = el('officeNext').textContent = ''
      due.hidden = true
      due.title = due.textContent = ''
      return
    }
    el('officeLabel').textContent = (host.paused()?'En pausa':state.away?'Punto de regreso':state.goal?'Meta de la sesión':'Oficina')+pending
    el('officeTitle').textContent = state.goal || '¿Qué quieres dejar listo?'
    el('officeTitle').title = state.goal
    el('officeNext').textContent = state.next ? 'Siguiente · '+state.next : state.progress ? 'Último avance · '+state.progress :
      state.criteria || (state.goal?'Anota un avance o deja un paso para después.':'Escribe tu meta en el chat o arma tu plan aquí.')
    btn('officeEdit').textContent = state.goal?'Editar plan':'Fijar meta'
    btn('officeTimers').textContent = 'Avisos'+(count?' · '+count:'')
    btn('officeAway').disabled = locked() || state.away
    btn('officeBack').disabled = locked()
    btn('officeWrap').textContent = 'Cierre'
    btn('demo').textContent = state.goal?'¿Qué falta?':'Ver ejemplo'
    btn('profile').textContent = (tips()?'Pistas':'Foco')+' · Ajustes'
    input('draft').placeholder = state.away?'Escribe «Volví» para retomar…':state.goal?'Chat, ¿en qué iba?': 'Mi meta de hoy…'
    const alerts = state.reminders.filter(r=>r.notified)
    due.hidden = locked() || !alerts.length
    due.textContent = due.hidden ? '' : (alerts.length===1?'Aviso · '+alerts[0].text:alerts.length+' avisos · '+alerts[0].text)
    due.title = due.textContent
    el('officeShareInfo').textContent = host.connected() ?
      'El plan y hasta tres notas acompañan tus consultas al proveedor. Los avisos son locales.' :
      'Plan local. Conecta una clave para recibir observaciones de IA.'
    for (const id of ['savePlan','addTask','askOffice','phraseOffice']) btn(id).disabled = locked()
    for (const id of ['askOffice','phraseOffice']) btn(id).disabled ||= host.busy() || state.away
    if (dialog.open && pane==='timers') listTimers()
  }

  function welcome() {
    const intro = document.createElement('p')
    intro.className = 'officeIntro'
    intro.id = 'officeIntro'
    intro.textContent = 'Tu audiencia es simulada. Prueba «Recuérdame en 10 minutos revisar las pruebas». Para que el chat comente tu trabajo, configura Pistas con una clave y una ventana o tu voz.'
    host.append(intro)
  }

  function post(role:keyof typeof people, text:string, origin='', proposal='', word?:Offer) {
    if (locked() || !text) return
    const row = document.createElement('div')
    const [name,color] = people[role]
    row.className = 'officePost '+color
    const by = document.createElement('b')
    by.textContent = name
    by.className = 'officeBy'
    row.append(by,text)
    if (word) {
      const term = action('Ver «'+word.w+'»',()=>host.openWord(word,term))
      row.append(document.createElement('br'),term)
    }
    if (proposal) {
      const revision = version
      const use = action('Revisar siguiente paso',()=>{
        if (locked() || revision!==version) return
        open('plan')
        input('next').value = proposal
        input('next').focus()
        feedback('Es una propuesta. Para aceptarla, guarda el plan.')
      })
      use.className = 'officeProposal'
      row.append(document.createElement('br'),use)
    }
    if (origin) {
      const details = document.createElement('details')
      const summary = document.createElement('summary')
      summary.textContent = '¿De dónde salió?'
      details.append(summary,origin)
      details.ontoggle = () => window.dispatchEvent(new Event('resize'))
      row.append(details)
    }
    host.append(row)
    return row
  }

  function invalidate() {
    version++
    host.invalidate()
    document.querySelectorAll('.officeProposal').forEach(b=>b.remove())
  }

  function edit(patch:Partial<OfficePlan>) {
    if (locked()) return
    const changedGoal = !!state.goal && patch.goal!==undefined && state.goal!==patch.goal.trim()
    if (changedGoal) host.stop()
    invalidate()
    state.edit(patch)
    el('officeIntro')?.remove()
    host.refresh()
    post('context',state.next ? 'Al volver retomamos «'+state.next+'».' :
      state.progress ? 'Anoté tu avance. ¿Qué quieres probar después?' :
      state.criteria ? 'Para cerrar el bloque vamos a comprobar «'+state.criteria+'».' :
      'Tu meta queda fija. Puedes decirme «Avance: …» cuando quieras guardar el punto de regreso.',state.recap())
  }

  function listTimers() {
    const list = el('timerList')
    list.replaceChildren()
    const sorted = [...state.reminders].sort((a,b)=>Number(b.notified)-Number(a.notified) ||
      (a.due??Infinity)-(b.due??Infinity))
    for (const reminder of sorted) {
      const item = document.createElement('div')
      const time = document.createElement('small')
      time.textContent = when(reminder)
      const buttons = document.createElement('div')
      buttons.className = 'line'
      for (const label of ['Ya quedó','En 10 min','Descartar']) {
        const button = action(label,()=>{
          if (locked()) return
          if (label==='En 10 min') state.snooze(reminder.id)
          else state.remove(reminder.id)
          render()
          feedback(label==='En 10 min'?'Aviso pospuesto 10 minutos.':label==='Ya quedó'?'Marcado como resuelto.':'Aviso descartado.')
        })
        button.disabled = locked()
        buttons.append(button)
      }
      item.append(time,reminder.text,buttons)
      list.append(item)
    }
  }

  function add(text:string, time:number|null) {
    if (locked()) return false
    const reminder = state.add(text,time)
    if (!reminder) return false
    render()
    post('context','Te lo recuerdo '+(time===null?'al volver':when(reminder).toLowerCase())+' · '+reminder.text,'Aviso que pediste en esta sesión. Solo aparece dentro de Oficina.')
    return true
  }

  function offerReminder(text:string) {
    host.say(text)
    const row = post('context','¿Quieres que te lo recuerde al volver?', 'Pendiente que mencionaste en el chat.')
    if (!row) return
    const actions = document.createElement('div')
    actions.className = 'officeProposal'
    const remember = action('Recordar al volver',()=>{
      if (locked()) return
      if (!add(text,null)) return host.notice('Hay espacio para '+MAX_REMINDERS+' avisos.')
      actions.remove()
    })
    actions.append(remember,action('Elegir hora',()=>{
      if (locked()) return
      open('timers')
      input('taskName').value = text
      input('taskWhen').value = 'time'
      el('hourRow').hidden = false
      input('taskTime').focus()
      actions.remove()
    }),action('Omitir',()=>actions.remove()))
    row.append(actions)
    row.scrollIntoView({block:'nearest'})
  }

  function tick() {
    if (state.suspended || !state.reminders.length) return
    if (state.due().length) render()
  }
  // This clock is independent from the model, the billing guard and the stream's message queue.
  window.setInterval(tick,1000)
  window.addEventListener('focus',tick)
  document.addEventListener('visibilitychange',tick)

  function leave() {
    if (locked() || state.away) return
    const last = state.recent.at(-1)
    host.stop()
    invalidate()
    state.leave()
    host.refresh()
    post('context',(last?'Última pista sin confirmar · '+last+'\n':'')+'Apagué voz y captura. Pulsa Volví cuando quieras continuar.',state.recap())
  }
  function back() {
    if (locked()) return
    invalidate()
    state.resume()
    host.refresh()
    const last = state.recent.at(-1)
    const body = neutral() ? state.recap() : state.returnMessage()
    post('context',body+(last?'\nÚltima pista sin confirmar · '+last:''),state.recap()+(last?' La pista es una observación del modelo.':''))
  }

  function reset() {
    host.stop()
    invalidate()
    state.forget()
    input('draft').value = ''
    el('feed').replaceChildren()
    dialog.close()
    host.notice('')
    host.refresh()
    welcome()
  }

  function open(tab:Pane) {
    if (!active) return
    if (!dialog.open) {
      for (const field of planFields) input(field).value = state[field]
      input('taskWhen').value = 'return'
      el('hourRow').hidden = true
    }
    pane = tab
    for (const p of panes) {
      el(p+'Pane').hidden = p!==tab
      btn(p+'Tab').setAttribute('aria-pressed',String(p===tab))
    }
    feedback('')
    if (tab==='wrap') input('wrapText').value = state.summary()
    if (!dialog.open) dialog.showModal()
    if (tab==='plan' && !state.goal) input('goal').focus()
    dialog.scrollTop = 0
    render()
  }
  function save() {
    if (locked()) return false
    if (!input('goal').value.trim()) {
      feedback('Escribe una meta para empezar.')
      input('goal').focus()
      return false
    }
    const changes:Partial<OfficePlan> = {}
    for (const field of planFields) {
      const value = input(field).value.trim()
      if (value!==state[field]) changes[field] = value
    }
    if (Object.keys(changes).length) edit(changes)
    dialog.close()
    return true
  }
  dialog.onclose = ()=>{
    if (dialog.open) return
    for (const id of [...planFields,'taskName','taskTime','wrapText']) input(id).value = ''
    el('timerList').replaceChildren()
    feedback('')
  }
  input('goal').oninput = ()=>{
    feedback(state.goal && state.goal!==input('goal').value.trim() ?
      'Para una meta nueva solo se conservan los campos que edites y tus avisos.' : '')
  }
  for (const p of panes) btn(p+'Tab').onclick = ()=>open(p)
  btn('officePlan').onclick = btn('officeEdit').onclick = ()=>open('plan')
  btn('officeTimers').onclick = due.onclick = ()=>open('timers')
  btn('officeWrap').onclick = ()=>open('wrap')
  btn('officeOptions').onclick = ()=>{ dialog.close(); host.settings() }
  btn('officeAway').onclick = leave
  btn('officeBack').onclick = back
  btn('savePlan').onclick = save
  btn('askOffice').onclick = ()=>{ if (save()) request('review') }
  btn('phraseOffice').onclick = ()=>{ if (save()) request('phrase') }
  input('taskWhen').onchange = ()=>{ el('hourRow').hidden = input('taskWhen').value!=='time' }
  btn('addTask').onclick = ()=>{
    if (locked()) return
    const text = input('taskName').value.trim()
    if (!text) { feedback('Escribe qué quieres recordar.'); input('taskName').focus(); return }
    const value = input('taskWhen').value
    let time = null
    if (value==='time') {
      const hour = input('taskTime').value
      if (!hour) return feedback('Elige una hora local.')
      time = nextOfficeTime(hour)
      if (time===null) return feedback('Comprueba la hora elegida.')
    } else if (value!=='return') time = Date.now()+Number(value)*60000
    if (!add(text,time)) return feedback('Hay espacio para '+MAX_REMINDERS+' avisos de hasta '+PLAN_LIMIT+' caracteres.')
    input('taskName').value = ''
    feedback('Aviso guardado en esta sesión.')
    dialog.scrollTop = 0
  }
  dialog.addEventListener('keydown',e=>{
    if (e.key!=='Enter' || e.isComposing || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    if (pane==='plan') save()
    if (pane==='timers') btn('addTask').click()
  })
  btn('selectWrap').onclick = ()=>{
    input('wrapText').focus()
    input('wrapText').select()
    feedback('Usa ⌘C en Mac o Ctrl+C en Windows.')
  }
  btn('endOffice').onclick = ()=>{
    if (confirm('¿Borrar el plan, los avisos y el chat de Oficina de esta sesión?')) reset()
  }
  input('officePace').onchange = ()=>{
    host.stop()
    host.refresh()
  }
  input('officeStyle').onchange = ()=>{
    document.documentElement.classList.toggle('officeNeutral',neutral())
    host.refresh()
  }

  function request(intent:'review'|'phrase'|'question', text='') {
    if (state.away) return host.notice('Pulsa Volví para continuar.')
    if (host.busy()) return host.notice('Hay una consulta en curso.')
    const phrase = intent==='phrase'
    if (host.connected()) {
      host.ask(text || (phrase?'Afina mi petición.':'¿Qué falta para cumplir la meta?'),intent)
      return
    }
    if (phrase) {
      const word = local([text,state.goal,state.progress,state.next].join(' '))[0]
      post('phrase',word ? word.why || word.d : (state.criteria ? 'Comprueba «'+state.goal+'» y muestra cómo verificaste «'+state.criteria+'».' :
        'Indica el resultado que esperas y pide una prueba que lo demuestre.'),'Tu plan y el diccionario local.', '',word)
    } else if (text) {
      const word = local(text)[0]
      post('review',word ? word.why || word.d : 'Puedo recordar avances y avisos. Conecta una clave para que revise el trabajo contigo.',
        'Consulta local. Para guardar un avance escribe «Avance: …».','',word)
    } else if (!state.goal) open('plan')
    else post('review',state.next ? 'Quedó abierto «'+state.next+'». ¿Sigue pendiente?' :
      state.criteria ? '¿Qué resultado demuestra «'+state.criteria+'»?' :
      '¿Cómo comprobarías que «'+state.goal+'» ya quedó? Anótalo en Mi plan.',state.recap())
  }

  function typed(text:string) {
    host.notice('')
    const command = parseOfficeCommand(text)
    if (command?.kind==='invalid') { host.notice(command.message);return false }
    if (command?.kind==='reminder') {
      if (add(command.text,command.due)) return true
      host.notice('Hay espacio para '+MAX_REMINDERS+' avisos.')
      return false
    }
    if (command?.kind==='offer') { offerReminder(command.text);return true }
    if (command?.kind==='summary') { open('wrap'); return true }
    if (command?.kind==='leave') { leave();return true }
    if (command?.kind==='return') { back();return true }
    if (state.away) { host.notice('Pulsa Volví para continuar.');return false }
    if (command?.kind==='edit') { edit(command.patch);return true }
    if (command?.kind==='review' || command?.kind==='phrase') { request(command.kind);return true }
    if (!state.goal) {
      if (text.length>PLAN_LIMIT || text.includes('\n')) {
        host.notice('Primero fija una meta de hasta '+PLAN_LIMIT+' caracteres en Mi plan.')
        return false
      }
      host.say(text)
      edit({goal:text})
    } else {
      host.say(text)
      request('question',text)
    }
    return true
  }

  function receive(raw:string,intent:OfficeIntent,source:OfficeSource) {
    if (locked() || state.away) return
    const result = parseOffice(raw,intent)
    state.observe(result.note)
    if (intent==='observe') {
      if (!tips() || state.reminders.some(r=>r.notified) || !state.suggest(result.chat)) return
    }
    if (!result.chat && !result.word) return host.notice('Sin una pista clara. Comparte un avance o una pregunta específica.')
    const origin = {text:'tu mensaje',voice:'la voz compartida',window:'la ventana compartida',both:'voz y ventana'}[source]
    post(result.role,result.chat || result.word!.d,
      'IA · '+clock(Date.now())+' · '+origin+' y tu plan. '+(result.note?'Observación sin confirmar · '+result.note:'Comprueba la sugerencia antes de aceptarla.'),
      result.proposal,result.word)
  }

  function activate(on:boolean) {
    active = on
    document.documentElement.classList.toggle('office',active)
    document.documentElement.classList.toggle('officeNeutral',active && neutral())
    if (!active) {
      dialog.close()
      state.clearObservations()
      el('officeTitle').title = ''
    }
    render()
    if (active) {
      if (state.goal) post('context',state.recap())
      else welcome()
      tick()
    }
  }

  function review() {
    if (state.goal) return request('review')
    // An independent example cannot modify the real plan or dispatch a model request.
    post('review','El agente probó con el micrófono apagado. ¿También verificó que el chat funcione con el permiso denegado?',
      'Ejemplo local · La meta era enviar texto sin dar permiso de micrófono. No se ha observado tu pantalla.')
  }

  return {state,render,activate,typed,receive,review,tick,tips,
    canObserve:()=>active && tips() && state.canSuggest() && !state.reminders.some(r=>r.notified),
    get active(){ return active },
    get automatic(){ return active && tips() && !!state.goal && !state.away && !state.suspended },
  }
}
