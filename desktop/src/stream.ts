import { norm, readReading } from '../../hooks/core'
import { local } from './logic'

export const streamSample = 'Antes funcionaba el salto de mi juego. Cambié la gravedad y volvió a fallar.'

export type Mood = 'mix'|'creative'|'fun'|'game'|'office'
type Viewer = {name:string, color:string, badge:'mod'|'vip'|'sub', voice:string, mood:Mood}
export type Cast = Viewer[]

// The original regulars can join any conversation. Specialists have a preferred mood.
const regulars = [
  {name:'LicBugencio', color:'mint', badge:'mod', voice:'mod, propone una prueba rápida'},
  {name:'TaquitoDeRAM', color:'peach', badge:'sub', voice:'colecciona memes y se ríe con xdd'},
  {name:'LaTiaDelWifi', color:'pink', badge:'vip', voice:'tía gamer de humor seco'},
  {name:'CasiCompila', color:'sky', badge:'sub', voice:'programa de madrugada, ironía breve'},
  {name:'PatoConRoot', color:'gold', badge:'vip', voice:'tester que intenta romper todo'},
  {name:'LaPatronaFPS', color:'lilac', badge:'mod', voice:'speedrunner, sabe de controles y tiempos'},
  {name:'PanConPing', color:'sky', badge:'sub', voice:'juega con lag, bromas de una línea'},
  {name:'DoñaCache', color:'peach', badge:'mod', voice:'veterana que da pistas sin spoilers'},
  {name:'ElCtrlZ', color:'lilac', badge:'sub', voice:'le gustan los atajos y los experimentos'},
  {name:'TamalCritico', color:'pink', badge:'vip', voice:'reseñas de juegos con mucho sarcasmo'},
  {name:'GGallina', color:'gold', badge:'sub', voice:'celebra lo bueno, reacciona en dos palabras'},
  {name:'DonLagarto', color:'mint', badge:'vip', voice:'curioso, pregunta por casos raros'},
] as const
function crew(mood:Mood, profiles:[string,string][]):Cast {
  return profiles.map(([name,voice],i)=>{
    const {color,badge} = regulars[i%regulars.length]
    return {name,voice,color,badge,mood}
  })
}
const viewers:Cast = [
  ...regulars.map(person=>({...person,mood:'mix' as const})),
  ...crew('creative',[
    ['PixelDeSal','artista pixel, propone siluetas reconocibles'],
    ['LaDelPapel','prototipa en papel, dibuja con palabras'],
    ['BajoVoltaje','músico, piensa en ritmos y silencios'],
    ['DosCafes','elimina pasos hasta dejar lo esencial'],
    ['PlanBeta','plantea un experimento rápido con dos versiones'],
    ['TintaChina','guionista, busca un giro inesperado'],
    ['LuzDeNeon','diseña iluminación para guiar la vista'],
    ['SeñorAtajo','inventa gestos y atajos de teclado'],
    ['SopaDeBits','imagina qué pasaría al invertir una regla'],
    ['MiniMapa','diseña rutas secretas, piensa en exploración'],
    ['TeclaTab','defiende accesibilidad y navegación sin ratón'],
    ['LaDelGlitch','convierte fallas en mecánicas divertidas'],
    ['MarcoCero','animador, explica el peso del movimiento'],
    ['EcoDeLata','inventa sonidos caseros para cada acción'],
    ['VectorChueco','cuestiona la primera idea, propone otra'],
    ['PuntoYComa','busca la palabra más clara para cada acción'],
  ]),
  ...crew('fun',[
    ['CerealSinLeche','exagera tragedias pequeñas en tres palabras'],
    ['ElDeSoporte','responde como soporte técnico de sobremesa'],
    ['HumorEnBeta','cuenta chistes malos y los defiende'],
    ['Croqueta404','se pierde hasta en el menú, pregunta confundida'],
    ['ModoAvion','llega tarde, intenta ponerse al día'],
    ['CajeroNPC','le pone precio en tacos a todo'],
    ['LaDelChisme','pide contexto como si fuera telenovela'],
    ['QuesoSinCtrl','responde con juegos de palabras'],
    ['ChurroLegal','abogado imaginario de los bugs'],
    ['PuroPlaceholder','finge que todo era parte del plan'],
    ['CtrlAltSiesta','vive con sueño, reacciona con ironía'],
    ['SinGuardar','se espanta por cada cambio grande'],
    ['SeFueLaLuz','pesimista cómico, ve venir el desastre'],
    ['DrChilaquil','diagnostica errores con metáforas de cocina'],
    ['NoFuiYo','culpa al teclado cuando algo sale raro'],
    ['TostadorPro','presume una compu viejísima en tono épico'],
  ]),
  ...crew('game',[
    ['UnaMasYMeVoy','siempre pide otra partida'],
    ['MandoChueco','juega en control, siente cada desvío'],
    ['DoñaParry','fan de esquivar en el último instante'],
    ['RanaDeLobby','arma porras para el equipo'],
    ['LootConLimon','se distrae buscando tesoros'],
    ['SinEscudo','prefiere entrar a lo loco'],
    ['ElDelRespawn','se ríe de sus propios intentos fallidos'],
    ['TanqueDeCarton','protege al equipo aunque le salga mal'],
    ['VueltaRapida','busca recortar décimas con otra ruta'],
    ['PisoEsLava','inventa retos con reglas absurdas'],
    ['GuardaPartida','pide checkpoint justo antes del peligro'],
    ['GatoEnSigilo','juega sin hacer ruido, susurra pistas'],
    ['ReinaDelCrit','celebra combos y golpes precisos'],
    ['ProfeHitbox','explica colisiones en lenguaje sencillo'],
    ['ElDelClip','pide repetición de las jugadas memorables'],
    ['CeroSpoilers','anima a descubrir sin revelar el truco'],
  ]),
]
let previousCast:Cast = []
export function cast(count:number, mood:Mood) {
  const pool = viewers.filter(person => !previousCast.includes(person))
  const chosen:Cast = []
  while (chosen.length<count) {
    const options = pool.filter(p=>!chosen.some(other=>other.color===p.color))
    const source = options.length ? options : pool
    const favorites = source.filter(p=>p.mood===mood)
    const person = pick(mood!=='mix' && favorites.length && Math.random()<.7 ? favorites : source)
    pool.splice(pool.indexOf(person),1)
    chosen.push(person)
  }
  previousCast = chosen
  return chosen
}

// Each pair is a setup and a reply. Never send the local conversation to a provider.
const riffs = {
  jump:[
    ['chat, ¿quién le subió la masa? :michi:', 'trae el inventario lleno de piedras :rip:'],
    ['¿se puede saltar o ya es DLC? :michi:', 'el pase de batalla incluye rodillas :rip:'],
    ['¿nerfearon el salto? :michi:', 'buffearon el piso xdd :rip:'],
  ],
  game:[
    ['¿hay daño por caída? :michi:', 'yo lo pruebo, pásame el mando :gg:'],
    ['¿quién trae el récord?','dame 5 min y te rompo el mapa :gg:'],
    ['chat ¿teclado o mando?', 'mando, ya perdí la tecla W :rip:'],
  ],
  bug:[
    ['¿otra vez el mismo bug? :michi:', 'ya paga renta aquí :rip:'],
    ['¿quién tocó eso?','el del último commit se fue a comer xdd'],
    ['¿lo puedes repetir?','en cuanto grabes se arregla :gg:'],
  ],
  win:[
    ['¿ya jaló? :michi:', 'nadie toque nadaaaa :gg:'],
    ['¿quién dijo que no salía hoy?', 'yo, perdón chat :amor:'],
    ['GG CHAT :gg:', 'clip de ese momento porfa :gg: :gg:'],
  ],
  perf:[
    ['¿es el stream o va a tirones?', 'mi tostadora se siente representada :rip:'],
    ['¿a cuántos fps va?', 'a veces son segundos por frame :rip:'],
    ['¿a quién le toca optimizar?', 'me desconecto tantito xdd'],
  ],
  design:[
    ['¿se lee bien desde el cel?', 'espera que saque la lupa :michi:'],
    ['¿un poquito más grande?', 'mi yo sin lentes dice que sí :gg:'],
    ['chat ¿qué opinamos del diseño?', 'me quedo por el antes y después :amor:'],
  ],
  hello:[
    ['buenasss chat :amor:', 'hoy sí llegamos temprano :gg:'],
    ['¿quién trajo el café?', 'yo puse las galletas :michi:'],
    ['presente, jefe o7', 'reportándome desde el jale :gg:'],
  ],
  idea:[
    ['¿ya hay demo? :michi:', 'primero que le ponga nombre jajaja'],
    ['¿hacemos apuesta de cuánto tarda?', 'dos cafés y una desvelada :rip:'],
    ['¿me guardan lugar en la beta?', 'vas después de mi abuela :gg:'],
  ],
}
const tips = {
  jump:['prueba el salto a 30 y 120 fps', 'compara la altura con la versión anterior', '¿también falla al saltar desde quieto?'],
  game:['¿qué tal se siente con mando?', 'pruébalo sin sonido un rato', 'yo probaría a 30 fps también'],
  bug:['¿también pasa al reiniciar?', 'guarda un caso que falle antes de moverle', '¿en qué versión dejó de funcionar?'],
  win:['guarda ese cambio YA', 'ahora sí, commit y a dormir :gg:', 'a ver otra vez sin mirar :michi:'],
  perf:['¿qué dice el profiler?', 'mide el peor frame también', '¿pasa igual con la consola cerrada?'],
  design:['yo probaría en una pantalla chica', 'a ver cómo queda en escala de grises', '¿se distingue lo que se puede pulsar?'],
  hello:['¿qué toca hoy?', '¿qué andamos armando?', '¿hoy hay código o chisme? :michi:'],
  idea:['¿qué probarías en cinco minutos?', 'yo empezaría por la parte más rara', '¿cómo se lo explicarías a alguien nuevo?'],
}
const creative = {
  jump:['¿y si dibujas el arco del salto? :michi:', 'dos trazos, antes y después, para ver dónde se separan'],
  game:['¿y si pruebas el nivel sin texto?', 'que la luz te enseñe el camino :gg:'],
  bug:['¿y si grabas los últimos cinco pasos?', 'un botón para repetirlos sería oro :gg:'],
  win:['¿y si guardamos el antes y después?', 'con un deslizador para comparar :amor:'],
  perf:['¿qué tal pintar los cuadros lentos de rojo?', 'y marcar qué se cargó en ese instante'],
  design:['¿y si el botón cambia al mantenerlo pulsado?', 'que adelante el resultado antes de soltar :michi:'],
  hello:['¿hoy hacemos lluvia de ideas?', 'va, una idea rara por persona :gg:'],
  idea:['¿y si hacemos una versión de un solo botón?', 'pulsar para probar, soltar para volver atrás'],
}
const gaming = {
  jump:['¿todavía llegas a la plataforma? :michi:', 'prueba con carrerita :gg:'],
  game:['¿hacemos una partida sin mapa?', 'va, al primero que se pierda le toca narrar :gg:'],
  bug:['¿ya probaron desde el último checkpoint?', 'si falla otra vez, tenemos ruta para el speedrun xdd'],
  win:['¿guardaron el clip? :gg:', 'replay en cámara lenta porfa'],
  perf:['¿bajamos las sombras?', 'primero quiero ver cuántos fps recuperamos :michi:'],
  design:['¿se alcanza a leer desde el sillón?', 'justo iba a pedir modo tele :gg:'],
  hello:['¿quién se apunta a la partida?', 'yo cubro la retaguardia o7'],
  idea:['¿le ponemos modo contrarreloj?', 'solo si puedo competir con mi mejor intento :gg:'],
}
const reactions = {
  jump:['F por las rodillas :rip:', 'una más y sale :gg:', 'ese brinco merece replay :michi:'],
  game:['yo pido el segundo mando :gg:', 'se viene el clip :michi:', 'una más y a dormir xdd'],
  bug:['ese bug ya es jefe final :rip:', 'nuevo modo difícil :michi:', 'F por la partida'],
  win:['GG EZ :gg:', 'suban ese clip :amor:', 'por finnnn :gg:'],
  perf:['F por los frames :rip:', 'modo presentación activado xdd', 'tantito oxígeno para la compu'],
  design:['esa interfaz pide skin de noche :michi:', '¿hay versión para mando?', 'yo quiero ver el menú en acción'],
  hello:['llegó la banda :gg:', 'aparten lugar en el lobby', 'listo el mando :amor:'],
  idea:['me apunto a probarlo :gg:', 'que alguien haga un clip :michi:', 'suena a misión secundaria xdd'],
}
function pick<T>(choices:T[]) {
  return choices[Math.floor(Math.random()*choices.length)]
}
let lastSetup = ''
export function localLines(text:string, people:Cast, feature:boolean, previous:string, demo:boolean, mood:Mood) {
  const input = norm(text)
  const topic = /ya (funciona\b|jalo|quedo|compila\b)|lo (logre|arregle)|por fin funciona/.test(input) ? 'win' :
    /salto|gravedad/.test(input) ? 'jump' :
    /fps|tirones|latencia|rendimiento|va lento|optimizar/.test(input) ? 'perf' :
    /bug|error|fall|romp|funcionaba|crash|no funciona|doble|dos veces/.test(input) ? 'bug' :
    /interfaz|diseno|tipografia|colores|boton|menu/.test(input) ? 'design' :
    /juego|videojuego|jugador|game|nivel|enemigo|personaje/.test(input) ? 'game' :
    /^(hola|buenas|que onda|buen dia)\b/.test(input) ? 'hello' : 'idea'
  const word = demo || feature ? local(text).find(o => demo || norm(o.w)!==norm(previous)) : undefined
  if (word && demo) {
    word.eg = 'Agrega una prueba de salto para que esta regresión no vuelva.'
    word.why = 'El salto ya funcionaba antes de cambiar la gravedad.'
  }
  const offset = Number(!!word)
  const count = people.length-offset
  const ideas = [...tips[topic]]
  const cheers = [...reactions[topic]]
  const take = (pool:string[]) => pool.splice(Math.floor(Math.random()*pool.length),1)[0]
  const preferred = mood==='creative' ? creative[topic] : mood==='game' ? gaming[topic] : undefined
  const pair = !preferred ? pick(riffs[topic].filter(pair=>pair[0]!==lastSetup)) :
    preferred[0]!==lastSetup ? preferred :
    mood==='creative' ? ['¿y si probamos otra versión? :michi:', 'pondría las dos lado a lado para comparar :gg:'] :
    ['¿a quién le toca el siguiente intento? :michi:', 'voy yo, guarden el clip :gg:']
  const [setup,reply] = pair
  if (count>=2) lastSetup = setup
  const chat = count>=2 ? [setup,'@'+people[offset].name+' '+reply] : []
  if (word && count>=3) {
    chat.push(demo ? 'que ese salto sea la prueba de regresión :gg:' :
      pick(['ahh, conque eso es «'+word.w+'» :michi:', 'anotando «'+word.w+'» para la próxima :gg:']))
  }
  while (chat.length<count) {
    const style = mood==='mix' ? people[offset+chat.length].mood : mood
    chat.push(take(style==='creative' || style==='mix' ? ideas : cheers))
  }
  return {word,chat}
}

function memoryText(value:unknown, max:number) {
  if (typeof value!=='string' || /data:|base64|sk-|bearer\s|password|contraseña|api[_ -]?key|[\w+/=-]{40,}/i.test(value)) return ''
  return value.trim().slice(0,max)
}

export function parseStream(reply:string, feature:boolean, previous:string) {
  try {
    const result = JSON.parse(reply.slice(reply.indexOf('{'),reply.lastIndexOf('}')+1))
    const word = feature ? readReading(JSON.stringify({words:result.words}),'es',[previous]).offers[0] : undefined
    const lines = Array.isArray(result.chat) ? result.chat : []
    const chat = lines.filter((v:unknown):v is string => typeof v === 'string' && !!v.trim())
      .map((v:string)=>v.trim().slice(0,200))
    return {word,chat:[...new Set<string>(chat)],note:memoryText(result.note,180),summary:memoryText(result.summary,420)}
  } catch { return {word:undefined,chat:[],note:'',summary:''} }
}
