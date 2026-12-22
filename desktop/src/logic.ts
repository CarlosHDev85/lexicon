import { BANK } from '../../hooks/bank'
import { fromBank, norm } from '../../hooks/core'

export const sample = 'Antes funcionaba y volvió a fallar. Si reintento el pago, me cobra dos veces.'
export const voices = ['✦ Luna', '⚡ Nico', '◆ Byte']
const reasons: Record<string,string> = {
  'fricción':'Tantos pasos dan ganas de abandonar.',
  'regresión':'¿Antes iba bien? Yo miraría el último cambio.',
  'latencia p95':'El promedio puede esconder a quienes más esperan.',
  'cuello de botella':'Cronometra cada paso y encontrarás al culpable.',
}

export function local(text:string) {
  return fromBank(BANK,text,'es').map(o => {
    const entry = BANK.find(b => b.es[0] === o.w)!
    const phrase = text.match(/[\p{L}\d]+/gu) ?? []
    const cue = entry.cues.filter(c => c.length >= 3 && (' '+norm(phrase.join(' '))).includes(' '+norm(c)))
      .sort((a,b) => b.length-a.length)[0]
    const index = phrase.findIndex((_,i) => norm(phrase.slice(i).join(' ')).startsWith(norm(cue || '')))
    const hit = phrase.slice(index,index+(cue?.split(' ').length ?? 1)).join(' ')
    o.why = o.w === 'idempotente' && /cobr|pag/i.test(text) ? 'Dos clics, un solo cobro. Así sí.'
      : reasons[o.w] || (hit ? 'Encaja con eso de «'+hit+'».' : o.eg)
    return o
  })
}

export type Account = {id:string,model:string}
export type Usage = {usd:number,pending:number}
export type Ledger = Record<string,Usage>
export function periods(account:Account, now = new Date()) {
  const base = account.model+'/'+account.id
  const month = base+'/'+now.getFullYear()+'-'+(now.getMonth()+1)
  return [base,month+'-'+now.getDate(),month]
}
export function record(ledger:Ledger, keys:string[], cost:number|null, delta:number) {
  for (const key of keys) {
    const entry = ledger[key] ??= {usd:0,pending:0}
    entry.usd += cost ?? 0
    entry.pending += delta
  }
}
export function limit(usage:Usage|undefined, budget:number) {
  if (usage?.pending) return 'Costo pendiente. Sesión en pausa.'
  if ((usage?.usd ?? 0) >= budget) return 'Tope alcanzado. Ajusta tu presupuesto o vuelve al modo local.'
  return ''
}
