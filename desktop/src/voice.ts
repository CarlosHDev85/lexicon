import type { Model } from 'vosk-browser/dist/model'
declare const Vosk: { Model: typeof Model }

export function listen(transcript: (text:string) => void, ready: () => void, failed: () => void) {
  let stream: MediaStream | undefined
  let context: AudioContext | undefined
  let stopped = false
  const model = new Vosk.Model(new URL('./es-0.42.tar.gz', location.href).href, -1)
  const timer = setTimeout(fail, 60000)
  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(timer)
    stream?.getTracks().forEach(t => t.stop())
    void context?.close()
    model.terminate()
  }
  function fail() {
    if (stopped) return
    stop()
    failed()
  }
  model.on('error', fail)
  model.on('load', async message => {
    if (stopped) return
    if (message.event !== 'load' || !message.result) return fail()
    try {
      const rec = new model.KaldiRecognizer(16000)
      rec.on('result', m => {
        if (!stopped && m.event === 'result' && m.result.text) transcript(m.result.text)
      })
      rec.on('error', fail)
      const audio = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}, video:false})
      if (stopped) return audio.getTracks().forEach(t => t.stop())
      stream = audio
      stream.getTracks()[0].onended = fail
      context = new AudioContext({sampleRate:16000})
      await context.audioWorklet.addModule('./pcm.js')
      if (stopped) return
      const node = new AudioWorkletNode(context, 'pcm', {numberOfOutputs:0})
      node.port.onmessage = e => {
        if (!stopped) rec.acceptWaveformFloat(e.data, 16000)
      }
      context.createMediaStreamSource(stream).connect(node)
      await context.resume()
      clearTimeout(timer)
      if (!stopped) ready()
    } catch { fail() }
  })
  return stop
}
