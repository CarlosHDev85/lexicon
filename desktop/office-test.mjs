import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'

const {outputFiles} = buildSync({
  entryPoints:['src/office.ts'],bundle:true,format:'esm',tsconfigRaw:'{}',target:'es2022',write:false,
})
const {Office, parseOffice, parseOfficeCommand, nextOfficeTime, PLAN_LIMIT, MAX_REMINDERS} =
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

const start = new Date(2026,11,22,10,15,30).getTime()
const min = 60_000
const command = text => parseOfficeCommand(text,start)

// Only explicit single-line requests change the plan. Preserve accents and case in user data.
assert.deepEqual(command('Mi objetivo es Validar el envío'),{kind:'edit',patch:{goal:'Validar el envío'}})
assert.deepEqual(command('Criterio de cierre: Dos intentos, un pago'),{kind:'edit',patch:{criteria:'Dos intentos, un pago'}})
assert.deepEqual(command('Chat, avance: El envío funcionó'),{kind:'edit',patch:{progress:'El envío funcionó'}})
assert.deepEqual(command('Próximo paso: probar sin red'),{kind:'edit',patch:{next:'probar sin red'}})
assert.deepEqual(command('Chat, luego reviso la versión móvil'),{kind:'offer',text:'luego reviso la versión móvil'})
assert.equal(command('Después tengo que probar el audio').kind,'offer')
assert.equal(command('Luego reviso la versión móvil?'),null)
for (const [text,kind] of [
  ['Chat, ¿en qué iba?','return'],['Volví','return'],['Dejar aquí','leave'],['¿Qué falta?','review'],
  ['Dame otra mirada','review'],['Afina la petición','phrase'],['Resumen','summary'],
]) assert.equal(command(text).kind,kind)
for (const text of [
  'Creo que luego voy a probar el envío','Mi jefe dice «Recuérdame al volver probar»',
  'No me recuerdes esto','No volví','«Volví»','Volví a mirar la oferta','Avance: envío\nMeta: otra',
]) assert.equal(command(text),null)

assert.deepEqual(command('Recuérdame en 10 minutos revisar A'),{kind:'reminder',text:'revisar A',due:start+10*min})
assert.deepEqual(command('Recuerdame llamar, en 1 hora.'),{kind:'reminder',text:'llamar',due:start+60*min})
assert.deepEqual(command('Recuérdame al volver: probar B'),{kind:'reminder',text:'probar B',due:null})
assert.deepEqual(command('Recuérdame probar B cuando vuelva'),{kind:'reminder',text:'probar B',due:null})
assert.equal(command('Recuérdame probar a las 17:20').due,new Date(2026,11,22,17,20).getTime())
assert.equal(command('Recuérdame a las 10:14 probar').due,new Date(2026,11,23,10,14).getTime())
assert.equal(nextOfficeTime('00:00',start),new Date(2026,11,23,0,0).getTime())
for (const bad of ['','12','24:00','10:60','10:55:00','10:00 pm']) assert.equal(nextOfficeTime(bad,start),null)
for (const text of [
  'Recuérdame en 10 minutos','Recuérdame llamar pronto','Recuérdame en 0 minutos salir',
  'Recuérdame salir a las 25:01','Recuérdame a las 16:60 salir','Recuérdame a las 2:00 pm salir',
  'Recuérdame en 5 minutos llamar en 1 hora','Recuérdame al volver '+'x'.repeat(PLAN_LIMIT+1),
  'Meta:','Avance: '+'x'.repeat(PLAN_LIMIT+1),
]) assert.equal(command(text).kind,'invalid',text)

// Fake wall clock. No polling, model traffic or active screen is needed to reach a deadline.
const work = new Office()
const timed = work.add('Probar',start+min)
const onReturn = work.add('Editar',null)
work.leave()
assert.equal(work.away,true)
assert.deepEqual(work.due(start+min-1),[])
assert.deepEqual(work.due(start+min),[timed])
assert.deepEqual(work.due(start+min),[])
assert.deepEqual(work.resume(start+min),[onReturn])
assert.equal(work.away,false)
assert.deepEqual(work.resume(start+min),[])
const another = work.add('Leer',null)
assert.deepEqual(work.resume(start+min),[another])
assert.equal(work.snooze(timed.id,start+min),true)
assert.equal(timed.due,start+11*min)
assert.equal(timed.notified,false)
assert.deepEqual(work.due(start+11*min-1),[])
assert.equal(work.remove(another.id),true)
assert.equal(work.remove(another.id),false)
assert.equal(work.snooze(another.id),false)
const later = work.add('Enviar',start+15*min)
work.suspended = true
const wake = start+90*min
assert.deepEqual(work.due(wake),[])
assert.deepEqual(work.resume(wake),[])
work.suspended = false
assert.deepEqual(work.due(wake),[timed,later])
assert.deepEqual(work.due(wake+1),[])
assert.match(work.summary(),/Probar/)
assert.doesNotMatch(work.summary(),/Leer/)
assert.equal(work.add('  ',null),null)
assert.equal(work.add('Fecha errónea',NaN),null)
assert.equal(work.add('x'.repeat(PLAN_LIMIT+1),null),null)
const bounded = new Office()
for (let i=0;i<MAX_REMINDERS;i++) assert.ok(bounded.add('Prueba '+i,null))
assert.equal(bounded.add('Otra',null),null)

// Provenance and isolation. A suggested step stays tentative even when an observation is retained.
const plan = {goal:'Reintentos',criteria:'Un solo cobro',progress:'Probé un envío',next:'Probar dos intentos'}
work.edit(plan,start)
const safe = {note:'El agente reportó un pago.',chat:'¿Y si se pierde la respuesta?',role:'review',proposal:'Simular dos envíos'}
const answer = parseOffice(JSON.stringify({...safe,goal:'otro',reminder:'llamar'}),'observe')
assert.deepEqual(answer,safe)
work.observe(answer.note)
assert.equal(work.next,plan.next)
assert.match(work.summary(),/sin confirmar/)
assert.doesNotMatch(work.recap(),/agente/)
assert.match(work.recap(),/Probar dos intentos/)
assert.match(work.returnMessage(),/Probé un envío.*Probar dos intentos/)
assert.doesNotMatch(work.returnMessage(),/agente/)
assert.equal(work.reminders.length,3)
for (const text of ['Primera','Segunda','Tercera','¡TERCERA!']) work.observe(text)
assert.deepEqual(work.recent,['Primera','Segunda','Tercera'])
const context = work.context('review','window')
assert.deepEqual(context,{...plan,recent:['Primera','Segunda','Tercera'],intent:'review',source:'window'})
context.recent.pop()
assert.equal(work.recent.length,3)
work.edit(plan,start+min)
assert.equal(work.updatedAt,start)
assert.equal(work.suggest('',start),false)
assert.equal(work.suggest(safe.chat,start),true)
assert.equal(work.suggest('Otro comentario',start+10*min-1),false)
assert.equal(work.suggest('Y si se pierde la respuesta',start+10*min),false)
assert.equal(work.suggest('Prueba con un retraso.',start+10*min),true)
work.edit({progress:'Comprobado'},start+11*min)
assert.deepEqual(work.recent,[])
assert.equal(work.canSuggest(start+11*min),false)
work.edit({goal:'Nueva meta'},start+12*min)
assert.equal(work.next+work.progress+work.criteria,'')
assert.equal(work.reminders.length,3)
work.observe('Actual')
work.leave()
work.observe('Tardía')
assert.deepEqual(work.recent,[])
assert.equal(work.canSuggest(wake),false)
work.resume(wake)
assert.equal(work.canSuggest(wake),true)
work.suspended = true
work.observe('Tardía')
assert.deepEqual(work.recent,[])
assert.equal(work.canSuggest(wake),false)
work.forget()
assert.equal(work.suspended,true)
assert.deepEqual(work.reminders,[])
assert.deepEqual(work.context('question','text'),{goal:'',criteria:'',progress:'',next:'',recent:[],intent:'question',source:'text'})
assert.ok(work.add('Nuevo',null).id>later.id)
assert.equal(work.remove(timed.id),false)
work.edit({goal:'x'.repeat(PLAN_LIMIT-1)+'🧩'})
assert.equal(work.goal.length,PLAN_LIMIT-1)

// Only a requested vocabulary lookup may produce a word. Malformed or sensitive output stays silent.
const word = {w:'idempotencia',d:'Repetir una operación sin efectos adicionales.',why:'Dos intentos.',eg:'Asegura la idempotencia.'}
const withWord = JSON.stringify({...safe,word})
assert.equal(parseOffice(withWord,'question').word,undefined)
assert.deepEqual(parseOffice('```json\n'+withWord+'\n```','phrase').word,{...word,kind:'craft',from:'model'})
const empty = {chat:'',note:'',proposal:'',role:'context'}
assert.deepEqual(parseOffice('{"note":"Prueba aprobada","proposal":"Enviar"}','observe'),{...empty,note:'Prueba aprobada'})
for (const bad of [
  'not JSON','[]','null','{"chat": ["uno","dos"]}', '{"role":"admin"}',
  JSON.stringify({note:'sk-123',chat:'Bearer abc',proposal:'Abrir un enlace'}),
  JSON.stringify({note:'hey@example.com',chat:'<i>Hola</i>'}),
  JSON.stringify({note:'nota '.repeat(40),chat:'texto '.repeat(50)}),
]) assert.deepEqual(parseOffice(bad,'review'),empty)
console.log('OK · Oficina · commands, deadlines, return, snooze, wake, privacy, memory, cooldown and model parsing')
