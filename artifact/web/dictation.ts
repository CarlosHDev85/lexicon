import type { labels } from './language'

export function dictation(draft: HTMLTextAreaElement, mic: HTMLButtonElement, status: HTMLElement, getLabels: () => ReturnType<typeof labels>,
  confirm: (message: string, start: () => void) => void, busy: (active: boolean) => void) {
  const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  let active: any
  mic.onclick = () => {
    const v = getLabels()
    if (active) {
      active.stop()
      return
    }
    if (!Speech) {
      status.textContent = v.speechUnavailable
      draft.focus()
      return
    }
    confirm(v.speechPrivacy, () => {
      const speech = new Speech()
      const before = draft.value.trimEnd()
      let error = ''
      speech.lang = document.documentElement.lang === 'es' ? 'es-MX' : 'en-US'
      speech.continuous = true
      speech.interimResults = true
      speech.onresult = (event: any) => {
        if (active !== speech) return
        const words = Array.from(event.results, (row: any) => row[0].transcript.trim()).join(' ')
        draft.value = [before, words].filter(Boolean).join(' ').slice(0, draft.maxLength)
        draft.dispatchEvent(new Event('input'))
        status.textContent = v.recording
      }
      const end = () => {
        if (active !== speech) return
        active = null
        busy(false)
        mic.replaceChildren(icon)
        mic.setAttribute('aria-pressed', 'false')
        mic.setAttribute('aria-label', mic.title = v.dictation)
        status.textContent = error || v.editable
        draft.focus()
      }
      speech.onend = end
      speech.onerror = (e: any) => {
        error = ['not-allowed', 'service-not-allowed'].includes(e.error)
          ? v.denied
          : v.speechError
        end()
      }
      const icon = mic.firstElementChild!
      active = speech
      busy(true)
      mic.textContent = v.stop
      mic.setAttribute('aria-pressed', 'true')
      mic.setAttribute('aria-label', mic.title = v.micStop)
      status.textContent = v.recording
      try { speech.start() } catch { speech.onerror({}) }
    })
  }
  window.addEventListener('pagehide', () => active?.abort())
}
