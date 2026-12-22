import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { transformSync } from 'esbuild'

const code = transformSync(readFileSync('src/rhythm.ts','utf8'),{loader:'ts',format:'cjs'}).code
function simulate(random=.5) {
  let now = 0, timer
  const events = []
  const module = {}
  const window = {
    setTimeout(fn,ms) {
      assert.equal(timer,undefined)
      timer = {fn,at:now+ms}
      return 1
    },
    clearTimeout() { timer = undefined },
  }
  runInNewContext(code,{module,window,Date:{now:()=>now},Math:Object.assign(Object.create(Math),{random:()=>random})})
  const rhythm = new module.exports.Rhythm()
  return {
    events,
    add(count,id=0) {
      rhythm.add(Array.from({length:count},(_,i)=>()=>events.push({id,i,at:now})))
    },
    clear() { rhythm.clear(); assert.equal(timer,undefined) },
    until(time,suspended=false) {
      while (timer && timer.at<=time) {
        now = suspended ? time : timer.at
        const {fn} = timer
        timer = undefined
        fn()
      }
      now = time
    },
  }
}

for (const value of [0,.5,.99999]) {
  for (let n=1;n<=5;n++) {
    const clock = simulate(value)
    clock.add(n)
    clock.until(35000)
    const {events} = clock
    assert.deepEqual(events.map(e=>e.i),Array.from({length:n},(_,i)=>i))
    assert(events[0].at>=800 && events[0].at<=2000)
    if (value===.5 && n>=3) assert(events.at(-1).at>=18000)
  }
}
const mixed = simulate()
mixed.add(3)
mixed.until(5000)
mixed.add(3,1)
mixed.until(35000)
assert.deepEqual(mixed.events.map(e=>e.id),[0,1,0,1,0,1])
mixed.add(5,2)
mixed.until(37000)
mixed.clear()
mixed.until(90000)
assert.equal(mixed.events.length,7)

const wake = simulate()
for(let i=0;i<8;i++) wake.add(5,i)
wake.until(30000,true)
assert.equal(wake.events.length,1)
assert(wake.events[0].id>=3)
wake.until(60000,true)
assert.equal(wake.events.length,1)

const busy = simulate()
for(let i=0;i<30;i++) {
  busy.until(5000*i)
  busy.add(5,i)
}
busy.until(200000)
const counts = new Map()
let last = -Infinity
for (const {id,i,at} of busy.events) {
  assert(at-last>=1800)
  assert(at-id*5000<=45000)
  assert.equal(i,counts.get(id) || 0)
  counts.set(id,i+1)
  last = at
}
assert(counts.has(29))
console.log('OK · timing, overlap, pause, suspension and sustained load')
