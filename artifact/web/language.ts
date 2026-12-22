import { voice } from '../../hooks/voice'
import type { Kind, Tongue } from '../../hooks/core'
import { strings } from '../src/strings'

export function language(): Tongue {
  try {
    const pref = localStorage.getItem('lexicon.language')
    if (pref === 'es' || pref === 'en') return pref
  } catch { /* Browser preference still works. */ }
  return navigator.language.startsWith('en') ? 'en' : 'es'
}

export function labels(lang: Tongue) {
  const t = (es: string, en: string) => lang === 'es' ? es : en
  return {
    ...strings(lang), ...voice(lang),
    title: t('LexiCon · Diccionario inverso', 'LexiCon · Reverse dictionary'),
    model: t('Modelo', 'Model'),
    paid: t('API de pago', 'Paid API'),
    local: t('Diccionario local', 'Local dictionary'),
    connectKey: t('Conectar clave', 'Connect key'),
    disconnect: t('Desconectar', 'Disconnect'),
    connect: t('Conectar', 'Connect'),
    checking: t('Buscando conector…', 'Looking for the connector…'),
    connected: t('Conector listo. La primera consulta de pago comprobará la clave.', 'Connector ready. Your first paid request will verify your key.'),
    disconnected: t('Modo local. Cierra el conector con Ctrl+C para liberar la clave.', 'Local mode. Stop the connector with Ctrl+C to clear your key.'),
    missing: t('No se encontró el conector de este modelo. Revisa el comando y el permiso de red local.', 'Connector unavailable for this model. Check the command and local network permission.'),
    download: t('Descargar conector personal', 'Download personal connector'),
    cost: t('La clave se introduce en tu terminal y solo se envía al proveedor. Las consultas de IA envían tu texto y generan cargos de API.', 'Enter your key in your terminal. Only the provider receives it. AI requests send your text and incur API charges.'),
    localSetup: t('Detén el servidor con Ctrl+C y reinícialo desde artifact con Node 22 o superior.', 'Stop the server with Ctrl+C and restart it from artifact with Node 22 or later.'),
    setup: t('En la misma computadora, ejecuta este comando en la carpeta de descarga con Node 22 o superior. Permite el acceso a la red local.', 'On this computer, run this command from your downloads folder with Node 22 or later. Allow local network access.'),
    keyOnly: t('Usa una clave de API, nunca una sesión de chat. Cierra el proceso con Ctrl+C al terminar.', 'Use an API key, never a chat session. Stop the process with Ctrl+C when done.'),
    hint: t('Elige las palabras que te suenen y mejora tu prompt sin perder tu voz.', 'Pick the words that feel right. Sharpen your prompt and keep your voice.'),
    improve: t('Mejorar mi prompt', 'Improve my prompt'),
    connectForEdit: t('Conectar para mejorar', 'Connect to improve'),
    retell: t('Lo intento yo', 'Try it myself'),
    retellHelp: t('Escribe tu versión. Cada término que uses se marcará con ✓.', 'Write your version. Each term you use gets a ✓.'),
    unpick: t('Quitar del margen', 'Remove from margin'),
    placeholder: t('Cuéntalo como te salga…', 'Say it however it comes out…'),
    original: t('Ejemplo original', 'Original example'),
    originalClip: t('xQc · Ver fragmento ↗', 'xQc · Watch clip ↗'),
    translatedClip: t('xQc · Traducción · Ver original ↗', 'xQc · Translation · Watch original ↗'),
    preview: t('Así queda con tu palabra', 'With your word woven in'),
    usage: t('Ejemplo de uso', 'In context'),
    prev: t('Anterior', 'Previous'),
    next: t('Siguiente', 'Next'),
    pause: t('Pausar movimiento', 'Pause motion'),
    resume: t('Reanudar movimiento', 'Resume motion'),
    typeHint: t('Pulsa «Busca mis palabras» para explorar tu idea.', 'Choose “Find my words” to explore your idea.'),
    noDraft: t('Escribe o dicta tu idea antes de buscar.', 'Type or dictate your idea first.'),
    noResults: t('Sin coincidencias locales', 'No local matches'),
    retry: t('Describe qué quieres cambiar o conecta un modelo para explorar tu idea.', 'Describe what you want to change or connect a model to explore your idea.'),
    temporary: t('Tu estante solo durará esta visita.', 'Your shelf will last for this visit only.'),
    filter: t('Buscar palabra o definición', 'Search words or definitions'),
    use: t('Usar', 'Use'),
    empty: t('Sin coincidencias.', 'No matches.'),
    demoResult: t('Ejemplo mejorado', 'Improved example'),
    result: t('Tu prompt mejorado', 'Your improved prompt'),
    copyManually: t('Selecciona y copia el texto', 'Select and copy the text'),
    dictation: t('Dictar en español', 'Dictate in English'),
    dictate: t('Empezar a dictar', 'Start dictation'),
    speechUnavailable: t('Este navegador no admite dictado. Puedes escribir en el campo.', 'Dictation is unavailable in this browser. You can type instead.'),
    speechPrivacy: t('El navegador puede enviar tu audio a su servicio de voz para transcribirlo. LexiCon no graba el audio. Puedes parar, editar y decidir cuándo buscar.', 'Your browser may send audio to its speech service for transcription. LexiCon does not record audio. You can stop, edit and decide when to search.'),
    recording: t('Escuchando… Pulsa Parar para editar.', 'Listening… Press Stop to edit.'),
    editable: t('Puedes editar el texto antes de buscar.', 'You can edit your text before searching.'),
    denied: t('Sin permiso para dictar. Puedes escribir o permitir el micrófono en tu navegador.', 'Microphone permission denied. Type instead or allow microphone access in your browser.'),
    speechError: t('No se pudo transcribir. Puedes escribir o volver a intentarlo.', 'Transcription failed. Type instead or try again.'),
    stopped: t('Consulta detenida.', 'Request stopped.'),
    failure: t('Falló la consulta. Revisa el texto y el conector.', 'Request failed. Check your text and connector.'),
    errors: {
      401: t('Clave rechazada. Revisa el conector.', 'Key rejected. Check your connector.'),
      403: t('Acceso denegado al modelo.', 'Model access denied.'),
      409: t('Vuelve a conectar el modelo.', 'Reconnect the model.'),
      413: t('Acorta el texto y vuelve a intentar.', 'Shorten the text and try again.'),
      422: t('Respuesta incompleta o rechazada.', 'Response incomplete or refused.'),
      429: t('Límite de uso alcanzado. Intenta más tarde.', 'Usage limit reached. Try again later.'),
    } as Record<number, string>,
  }
}

// Only timestamped English drafts are from the transcript. All edits are ours.
type Example = { draft: string; w: string; kind: Kind; d: string; eg: string; seconds?: number }
export const examples: Record<Tongue, Example[]> = {
  es: [
    { draft: 'bro, para pedir dos tacos me hacen dar mil vueltas, quita eso',
      w: 'fricción', kind: 'sharpen', d: 'Esfuerzo de más para terminar algo sencillo.',
      eg: 'bro, para pedir dos tacos me hacen dar mil vueltas, quita esa fricción' },
    { draft: 'quiero que mandes a todos los que puedas a trabajar en esto', seconds: 4985,
      w: 'subagentes', kind: 'craft', d: 'Ayudantes de IA que se reparten partes de una tarea.',
      eg: 'quiero que mandes a todos los subagentes que puedas a trabajar en esto' },
    { draft: 'que diga “me da igual” pero que se note que se muere de celos',
      w: 'subtexto', kind: 'craft', d: 'Lo que se entiende aunque nadie lo diga en voz alta.',
      eg: 'que diga “me da igual” pero que en el subtexto se note que se muere de celos' },
    { draft: 'El personaje se siente tieso. Parece atrapado en su armadura.', seconds: 21288,
      w: 'fluidez', kind: 'sharpen', d: 'La suavidad con la que un movimiento se enlaza con el siguiente.',
      eg: 'El personaje se siente tieso. Parece atrapado en su armadura. Dale más fluidez al moverse.' },
    { draft: 'haz que cargue en chinga pero no me rompas lo que ya jalaba',
      w: 'regresión', kind: 'bar', d: 'Cuando un cambio rompe algo que antes funcionaba.',
      eg: 'haz que cargue en chinga pero sin una sola regresión en lo que ya jalaba' },
  ],
  en: [
    { draft: 'bro why do I have to jump through hoops for two tacos, get rid of that',
      w: 'friction', kind: 'sharpen', d: 'Extra effort it takes to finish something simple.',
      eg: 'bro why do I have to jump through hoops for two tacos, get rid of that friction' },
    { draft: 'I want you to swarm this as hard as you can.', seconds: 4985,
      w: 'subagents', kind: 'craft', d: 'AI helpers that split a job into separate tasks.',
      eg: 'I want you to swarm this as hard as you can. Split the work between subagents.' },
    { draft: 'have her say “whatever” but make it clear she’s insanely jealous',
      w: 'subtext', kind: 'craft', d: 'What you understand even when nobody says it out loud.',
      eg: 'have her say “whatever” but make it clear in the subtext she’s insanely jealous' },
    { draft: "The character feels stiff. It feels like he's stuck in his armor.", seconds: 21288,
      w: 'fluidity', kind: 'sharpen', d: 'How smoothly one movement flows into the next.',
      eg: "The character feels stiff. It feels like he's stuck in his armor. Give his movements more fluidity." },
    { draft: 'make it load crazy fast but don’t break the stuff that already works',
      w: 'regression', kind: 'bar', d: 'When a change breaks something that used to work.',
      eg: 'make it load crazy fast but watch for a regression in the stuff that already works' },
  ],
}
