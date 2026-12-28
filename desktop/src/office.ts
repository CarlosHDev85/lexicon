import { norm, type Offer } from '../../hooks/core'

export const PLAN_LIMIT = 240
export const MAX_REMINDERS = 30
const minute = 60_000
const planFields = ['goal','criteria','progress','next'] as const
export type OfficePlan = Record<typeof planFields[number],string>
export type OfficeIntent = 'observe'|'question'|'review'|'phrase'
export type OfficeSource = 'text'|'voice'|'window'|'both'
export type Reminder = {id:number, text:string, due:number|null, notified:boolean}
type Reply = {
  note:string, chat:string, proposal:string, role:'context'|'review'|'phrase', word?:Offer
}

const key = (text:string) => norm(text).replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const clock = (time:number) => new Date(time).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})

// Treat a model's response as untrusted text. It can never create a reminder or modify a plan.
function clean(value:unknown, limit:number) {
  if (typeof value!=='string') return ''
  const text = value.replace(/\s+/g,' ').trim()
  if (text.length>limit || /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(text)) return ''
  if (/data:|base64|sk-|bearer\s|password|contraseña|api[_ -]?key|[\w+/=-]{40,}|\S+@\S+\.\S+|https?:\/\/|<\/?[a-z][^>]*>/i.test(text)) return ''
  return text
}

export function parseOffice(reply:string, intent:OfficeIntent):Reply {
  const empty:Reply = {note:'',chat:'',proposal:'',role:'context'}
  if (typeof reply!=='string' || reply.length>12000) return empty
  try {
    const data = JSON.parse(reply.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1'))
    if (!data || typeof data!=='object' || Array.isArray(data)) return empty
    const chat = clean(data.chat,240)
    const result:Reply = {
      note:clean(data.note,180), chat, proposal:chat ? clean(data.proposal,180) : '',
      role:data.role==='review' || data.role==='phrase' ? data.role : 'context',
    }
    if (intent==='phrase' && data.word) {
      const w = clean(data.word.w,60), d = clean(data.word.d,240)
      if (w && d) result.word = {w,d,kind:'craft',from:'model',why:clean(data.word.why,180),eg:clean(data.word.eg,240)}
    }
    return result
  } catch { return empty }
}

// User-confirmed commitments live only in this session. No timer, network or storage dependencies.
export class Office implements OfficePlan {
  goal = ''
  criteria = ''
  progress = ''
  next = ''
  updatedAt = 0
  away = false
  suspended = false
  reminders:Reminder[] = []
  recent:string[] = []
  private serial = 0
  private after = 0
  private suggested:string[] = []

  edit(patch:Partial<OfficePlan>, now=Date.now()) {
    const changeGoal = this.goal && patch.goal !== undefined && patch.goal.trim()!==this.goal
    const update = changeGoal ? {criteria:'',progress:'',next:'',...patch} : patch
    let changed = false
    for (const field of planFields) {
      const value = update[field]?.trim()
      if (value===undefined || value===this[field]) continue
      this[field] = value.slice(0,PLAN_LIMIT).replace(/[\ud800-\udbff]$/,'')
      changed = true
    }
    if (changed) {
      this.updatedAt = now
      this.clearObservations()
    }
  }

  add(text:string, due:number|null):Reminder|null {
    text = text.trim()
    if (!text || text.length>PLAN_LIMIT || this.reminders.length>=MAX_REMINDERS) return null
    if (due!==null && (!Number.isFinite(due) || !Number.isFinite(new Date(due).getTime()))) return null
    const reminder = {id:++this.serial,text,due,notified:false}
    this.reminders.push(reminder)
    return reminder
  }

  remove(id:number) {
    const index = this.reminders.findIndex(r=>r.id===id)
    if (index<0) return false
    this.reminders.splice(index,1)
    return true
  }

  snooze(id:number, now=Date.now()) {
    const reminder = this.reminders.find(r=>r.id===id)
    if (!reminder) return false
    reminder.due = now+10*minute
    reminder.notified = false
    return true
  }

  // Compare absolute deadlines, delivering missed times in one batch even after sleep.
  due(now=Date.now(), returning=false) {
    if (this.suspended) return []
    const batch = this.reminders.filter(r=>!r.notified && (r.due===null ? returning : r.due<=now))
    for (const r of batch) r.notified = true
    return batch
  }

  leave() {
    this.away = true
    this.clearObservations()
  }

  resume(now=Date.now()) {
    if (!this.suspended) this.away = false
    return this.due(now,true)
  }

  recap() {
    const lines = [
      this.goal && 'Meta · '+this.goal,
      this.progress && 'Último avance · '+this.progress,
      this.next && 'Al volver · '+this.next,
    ].filter(Boolean)
    if (!lines.length) return 'Aún no hay un punto de regreso. Anota tu meta o el siguiente paso.'
    return (this.updatedAt ? clock(this.updatedAt)+' · ' : '')+lines.join('\n')
  }

  returnMessage() {
    if (!this.goal && !this.next && !this.progress) return this.recap()
    const progress = this.progress ? 'Tu último avance fue «'+this.progress+'».' :
      this.goal ? 'Querías dejar listo «'+this.goal+'».' : ''
    const next = this.next ? 'Ibas a retomar «'+this.next+'». ¿Sigue pendiente?' :
      this.criteria ? 'Para cerrar, querías comprobar «'+this.criteria+'».' : ''
    return [progress,next].filter(Boolean).join(' ')
  }

  summary() {
    const lines = [this.recap()]
    if (this.criteria) lines.push('Criterio de cierre · '+this.criteria)
    if (this.recent.length) lines.push('Última observación sin confirmar · '+this.recent.at(-1))
    for (const r of this.reminders) {
      const when = r.notified ? 'Avisado' : r.due===null ? 'Al volver' : clock(r.due)
      lines.push(when+' · '+r.text)
    }
    return lines.join('\n')
  }

  context(intent:OfficeIntent, source:OfficeSource) {
    const {goal,criteria,progress,next,recent} = this
    return {goal,criteria,progress,next,recent:[...recent],intent,source}
  }

  observe(note:string) {
    if (this.suspended || this.away) return
    const value = clean(note,180)
    if (!value || this.recent.some(n=>key(n)===key(value))) return
    this.recent = [...this.recent,value].slice(-3)
  }

  canSuggest(now=Date.now()) {
    return !this.suspended && !this.away && !!this.goal && now>=this.after
  }

  suggest(chat:string, now=Date.now()) {
    const id = key(clean(chat,240))
    if (!id || !this.canSuggest(now) || this.suggested.includes(id)) return false
    this.suggested = [...this.suggested,id].slice(-10)
    this.after = now+10*minute
    return true
  }

  clearObservations() {
    this.recent = []
    this.suggested = []
  }

  forget() {
    for (const field of planFields) this[field] = ''
    this.updatedAt = this.after = 0
    this.away = false
    this.clearObservations()
    // Never reuse IDs in old chat controls. Only the owner can unpause a session.
    this.reminders = []
  }
}

export type OfficeCommand =
  | {kind:'edit', patch:Partial<OfficePlan>}
  | {kind:'offer', text:string}
  | {kind:'reminder', text:string, due:number|null}
  | {kind:'invalid', message:string}
  | {kind:'return'|'leave'|'review'|'phrase'|'summary'}

const invalid = (message:string):OfficeCommand => ({kind:'invalid',message})
const reminderHelp = 'Prueba «Recuérdame en 10 minutos revisar el informe», «a las 16:30» o «al volver».'
const whenPattern = '(al volver|cuando vuelva|en [0-9]+ (?:min(?:uto)?s?|horas?)|a las? [0-9]{1,2}:[0-9]{2})'
const atStart = new RegExp('^'+whenPattern+'(?: *[:,] *| +)(.+)$','i')
const atEnd = new RegExp('^(.+?) *,? +'+whenPattern+'[.!]?$','i')

// The form and chat use the same next local time, including date rollover.
export function nextOfficeTime(value:string, now=Date.now()):number|null {
  if (!/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(value)) return null
  const [hour,minutes] = value.split(':').map(Number)
  const date = new Date(now)
  date.setHours(hour,minutes,0,0)
  if (date.getTime()<=now) date.setDate(date.getDate()+1)
  // Local clocks can skip an hour during the daylight-saving transition.
  if (date.getHours()!==hour || date.getMinutes()!==minutes) return null
  return date.getTime()
}

function reminderCommand(body:string, now:number):OfficeCommand {
  const first = atStart.exec(body)
  const last = atEnd.exec(body)
  if ((!first && !last) || (first && last)) return invalid(reminderHelp)
  const when = (first?.[1] ?? last![2]).toLowerCase()
  const text = (first?.[2] ?? last![1]).trim()
  if (!key(text) || text.length>PLAN_LIMIT) return invalid('Escribe un aviso de hasta '+PLAN_LIMIT+' caracteres.')
  let due:number|null = null
  if (when.startsWith('en ')) {
    const [,quantity,unit] = when.split(' ')
    const minutes = Number(quantity)*(unit.startsWith('hora') ? 60 : 1)
    if (minutes<1 || minutes>1440) return invalid('Elige un plazo entre 1 minuto y 24 horas.')
    due = now+minutes*minute
  } else if (when.startsWith('a la')) {
    due = nextOfficeTime(when.split(' ')[2],now)
    if (due===null || (first && /^[ap]\.? *m\.?(?: |$)/i.test(text))) {
      return invalid('Usa horario de 24 horas, por ejemplo «a las 17:30».')
    }
  }
  return {kind:'reminder',text,due}
}

// Only the user's explicit, single-line input is eligible. Never pass a transcript, image or model reply.
export function parseOfficeCommand(text:string, now=Date.now()):OfficeCommand|null {
  const raw = text.trim()
  if (/[\n\r]/.test(raw)) return null
  const line = raw.replace(/\s+/g,' ').replace(/^chat\b[,: ]+|^\//i,'').trim()
  const reminder = /^(?:recu[eé]rdame|recordar|recordatorio)\b[,: ]*(.*)$/i.exec(line)
  if (reminder) return reminderCommand(reminder[1],now)
  // A deferred intention can offer a local reminder. It is not permission to set one.
  if (line.length<=PLAN_LIMIT && !/[¿?]/.test(line) &&
      /^(?:luego|despu[eé]s|al rato|m[aá]s tarde) (?:reviso|pruebo|checo|mando|env[ií]o|termino|hago|compruebo|voy a|tengo que) .+/i.test(line)) {
    return {kind:'offer',text:line}
  }
  const field = /^(?:mi )?(meta|objetivo|criterio(?: de cierre)?|avance|progreso|siguiente(?: paso)?|pr[oó]ximo paso|pendiente)(?: *: *| es +)(.*)$/i.exec(line)
  if (field) {
    if (!field[2] || field[2].length>PLAN_LIMIT) return invalid('Usa entre 1 y '+PLAN_LIMIT+' caracteres.')
    const name = norm(field[1])
    const prop = name==='meta' || name==='objetivo' ? 'goal' : name.startsWith('criterio') ? 'criteria' :
      name==='avance' || name==='progreso' ? 'progress' : 'next'
    return {kind:'edit',patch:{[prop]:field[2]}}
  }
  switch (norm(line).replace(/^[¡¿]|[!?.]+$/g,'')) {
    case 'volvi': case 'ya volvi': case 'en que iba': case 'donde me quede': return {kind:'return'}
    case 'dejar aqui': case 'dejo aqui': return {kind:'leave'}
    case 'que falta': case 'que me falta': case 'que se me escapa': case 'otra mirada': case 'dame otra mirada': return {kind:'review'}
    case 'afina la peticion': case 'afinar la peticion': case 'como lo pido': case 'como lo digo': return {kind:'phrase'}
    case 'resumen': case 'resumen de la sesion': case 'resumen de la jornada': return {kind:'summary'}
    default: return null
  }
}
