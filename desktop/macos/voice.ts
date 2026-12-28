import { invoke } from '../src/native'

type Speech = { session:number, text?:string, failed?:boolean }
let nextSession = 0

export function listen(transcript:(text:string)=>void, ready:()=>void, failed:()=>void) {
  const session = ++nextSession
  let stopped = false
  function stop() {
    if (stopped) return
    stopped = true
    window.removeEventListener('lexicon-speech',receive)
    void invoke('stop_voice',{session}).catch(()=>{})
  }
  function fail() {
    if (stopped) return
    stop()
    failed()
  }
  function receive(event:Event) {
    const detail = (event as CustomEvent<Speech>).detail
    if (stopped || detail.session !== session) return
    if (detail.failed) fail()
    else if (detail.text) transcript(detail.text)
  }
  window.addEventListener('lexicon-speech',receive)
  void invoke('start_voice',{session}).then(()=>{ if (!stopped) ready() },fail)
  return stop
}
