# software

Generated from bank/software.json. Each JSON object retains all source fields.

## idempotent / idempotente

```json
{
  "en": [
    "idempotent",
    "Safe to run many times, because repeating it gives the same result as doing it once.",
    "Make the charge endpoint idempotent so a retry never bills twice."
  ],
  "es": [
    "idempotente",
    "Que puede repetirse muchas veces y el resultado es igual que hacerlo una sola vez.",
    "Haz que el endpoint de cobro sea idempotente para que un reintento no cobre doble."
  ],
  "k": "craft",
  "cues": [
    "twice",
    "double",
    "again and again",
    "retry",
    "dos veces",
    "duplic",
    "reintent",
    "doble"
  ]
}
```

## race condition / condición de carrera

```json
{
  "en": [
    "race condition",
    "A bug where two things happen at once and the result depends on which finishes first.",
    "Check the cart sync for a race condition when two tabs save together."
  ],
  "es": [
    "condición de carrera",
    "Error donde dos cosas ocurren a la vez y el resultado depende de cuál termina primero.",
    "Revisa si hay una condición de carrera cuando dos pestañas guardan el carrito."
  ],
  "k": "craft",
  "cues": [
    "same time",
    "sometimes",
    "random",
    "at once",
    "overwrit",
    "a la vez",
    "mismo tiempo",
    "a veces",
    "sobrescrib"
  ]
}
```

## regression / regresión

```json
{
  "en": [
    "regression",
    "Something that used to work and got broken by a later change.",
    "Fix the login bug and add a test so this regression cannot return."
  ],
  "es": [
    "regresión",
    "Algo que antes funcionaba y se rompió por un cambio posterior.",
    "Corrige el login y agrega un test para que esta regresión no vuelva."
  ],
  "k": "sharpen",
  "cues": [
    "dont break",
    "used to work",
    "worked before",
    "broke again",
    "no rompas",
    "ya funciona",
    "antes funcionaba",
    "volvio a fallar"
  ]
}
```

## repro / repro

```json
{
  "en": [
    "repro",
    "The smallest set of steps that makes a bug show up every time.",
    "Before changing anything, write a minimal repro of the crash."
  ],
  "es": [
    "repro",
    "La serie más corta de pasos que hace aparecer un error siempre.",
    "Antes de tocar nada, arma un repro mínimo del crash."
  ],
  "k": "craft",
  "cues": [
    "cant reproduce",
    "happens when",
    "steps",
    "every time",
    "no puedo reproducir",
    "pasos",
    "cada vez",
    "me pasa cuando"
  ]
}
```

## bisect / bisect

```json
{
  "en": [
    "bisect",
    "Finding the change that broke something by testing the halfway point again and again.",
    "Bisect the last forty commits to find which one slowed the build."
  ],
  "es": [
    "bisect",
    "Encontrar el cambio que rompió algo probando el punto medio una y otra vez.",
    "Haz un bisect de los últimos cuarenta commits para hallar cuál rompió el build."
  ],
  "k": "spark",
  "cues": [
    "which commit",
    "when did",
    "since last",
    "stopped working",
    "que commit",
    "desde cuando",
    "dejo de funcionar",
    "que cambio"
  ]
}
```

## root cause / causa raíz

```json
{
  "en": [
    "root cause",
    "The original reason a problem happens, not just the visible damage it leaves.",
    "Find the root cause of the timeout instead of patching the symptom."
  ],
  "es": [
    "causa raíz",
    "El motivo original de un problema, no solo el daño que se ve.",
    "Encuentra la causa raíz del timeout en vez de parchar el síntoma."
  ],
  "k": "sharpen",
  "cues": [
    "real reason",
    "why does",
    "keeps happening",
    "band-aid",
    "patch",
    "por que pasa",
    "sigue pasando",
    "parche",
    "de fondo"
  ]
}
```

## edge case / caso límite

```json
{
  "en": [
    "edge case",
    "A rare or extreme situation that normal use almost never reaches.",
    "List every edge case for the date parser, then test each one."
  ],
  "es": [
    "caso límite",
    "Situación rara o extrema a la que el uso normal casi nunca llega.",
    "Enumera cada caso límite del parser de fechas y pruébalos todos."
  ],
  "k": "sharpen",
  "cues": [
    "weird",
    "empty",
    "what if",
    "rare",
    "corner",
    "raro",
    "vacio",
    "que pasa si",
    "extrem"
  ]
}
```

## happy path / camino feliz

```json
{
  "en": [
    "happy path",
    "The route through a feature where everything goes right and nothing fails.",
    "Build the happy path first, then handle errors in a second pass."
  ],
  "es": [
    "camino feliz",
    "El recorrido de una función cuando todo sale bien y nada falla.",
    "Construye primero el camino feliz y deja los errores para una segunda pasada."
  ],
  "k": "craft",
  "cues": [
    "normal case",
    "basic flow",
    "just the main",
    "first get",
    "caso normal",
    "flujo basico",
    "lo principal",
    "primero que funcione"
  ]
}
```

## acceptance criteria / criterios de aceptación

```json
{
  "en": [
    "acceptance criteria",
    "The list of checks a piece of work must pass before anyone calls it finished.",
    "Write acceptance criteria for the export feature before you start coding."
  ],
  "es": [
    "criterios de aceptación",
    "La lista de condiciones que un trabajo debe cumplir para darse por bueno.",
    "Escribe los criterios de aceptación del exportador antes de programar."
  ],
  "k": "bar",
  "cues": [
    "how do i know",
    "should be able",
    "must",
    "requirement",
    "como se si",
    "debe poder",
    "requisit",
    "tiene que"
  ]
}
```

## definition of done / definición de terminado

```json
{
  "en": [
    "definition of done",
    "The agreed checklist that says when work is truly complete, tests and docs included.",
    "Our definition of done: tests pass, docs updated, no lint warnings."
  ],
  "es": [
    "definición de terminado",
    "El acuerdo sobre qué debe cumplirse para decir que algo está realmente completo.",
    "Nuestra definición de terminado: tests en verde, docs al día y cero warnings."
  ],
  "k": "bar",
  "cues": [
    "finished",
    "half done",
    "really done",
    "complete",
    "terminad",
    "a medias",
    "de verdad listo",
    "complet"
  ]
}
```

## dry run / dry run

```json
{
  "en": [
    "dry run",
    "A practice pass that shows what would happen without actually changing anything.",
    "Do a dry run of the cleanup script and show me what it would delete."
  ],
  "es": [
    "dry run",
    "Un ensayo que muestra qué pasaría sin cambiar nada de verdad.",
    "Haz un dry run del script de limpieza y muéstrame qué borraría."
  ],
  "k": "spark",
  "cues": [
    "without actually",
    "dont delete",
    "show me first",
    "preview",
    "sin ejecutar",
    "no borres",
    "muestrame antes",
    "simul",
    "de prueba"
  ]
}
```

## rollback / rollback

```json
{
  "en": [
    "rollback",
    "Going back to the last version that worked after a change goes wrong.",
    "Include a rollback plan in case the database change fails in production."
  ],
  "es": [
    "rollback",
    "Volver a la última versión que funcionaba cuando un cambio sale mal.",
    "Incluye un plan de rollback por si el cambio en la base falla."
  ],
  "k": "craft",
  "cues": [
    "undo",
    "go back",
    "revert",
    "goes wrong",
    "deshacer",
    "volver atras",
    "revertir",
    "sale mal"
  ]
}
```

## feature flag / feature flag

```json
{
  "en": [
    "feature flag",
    "A switch that turns new behavior on or off without shipping new code.",
    "Put the new checkout behind a feature flag, off by default."
  ],
  "es": [
    "feature flag",
    "Un interruptor que enciende o apaga una función nueva sin publicar código otra vez.",
    "Deja el nuevo checkout detrás de un feature flag, apagado por defecto."
  ],
  "k": "spark",
  "cues": [
    "turn off",
    "switch",
    "only some users",
    "not ready",
    "gradual",
    "apagar",
    "solo algunos",
    "no esta listo",
    "activar"
  ]
}
```

## backward compatible / retrocompatible

```json
{
  "en": [
    "backward compatible",
    "Still works with everything built for the earlier version.",
    "Keep the API backward compatible; old mobile clients must keep working."
  ],
  "es": [
    "retrocompatible",
    "Que sigue funcionando con todo lo que se hizo para la versión anterior.",
    "Mantén la API retrocompatible; las apps viejas deben seguir funcionando."
  ],
  "k": "bar",
  "cues": [
    "old version",
    "old clients",
    "existing users",
    "still work",
    "version vieja",
    "version anterior",
    "clientes viejos",
    "siga funcionando"
  ]
}
```

## minimal diff / diff mínimo

```json
{
  "en": [
    "minimal diff",
    "A change that touches only the lines needed and nothing else.",
    "Fix the typo bug with a minimal diff; do not reformat the file."
  ],
  "es": [
    "diff mínimo",
    "Un cambio que toca solo las líneas necesarias y nada más.",
    "Corrige el bug con un diff mínimo; no reformatees el archivo."
  ],
  "k": "bar",
  "cues": [
    "dont touch",
    "only change",
    "nothing else",
    "rewrote",
    "no toques",
    "solo cambia",
    "nada mas",
    "reescrib",
    "lo minimo"
  ]
}
```

## smoke test / smoke test

```json
{
  "en": [
    "smoke test",
    "A quick check that the main parts turn on and work at all.",
    "After deploying, run a smoke test on login, search and checkout."
  ],
  "es": [
    "smoke test",
    "Una revisión rápida de que lo principal enciende y funciona.",
    "Después del deploy, corre un smoke test de login, búsqueda y pago."
  ],
  "k": "craft",
  "cues": [
    "quick check",
    "make sure it",
    "still loads",
    "basic check",
    "revision rapida",
    "asegurate",
    "que cargue",
    "chequeo"
  ]
}
```

## source of truth / fuente de verdad

```json
{
  "en": [
    "source of truth",
    "The one place whose data wins when two copies disagree.",
    "Treat the server as the source of truth and rebuild the cache from it."
  ],
  "es": [
    "fuente de verdad",
    "El único lugar cuyos datos mandan cuando dos copias no coinciden.",
    "Usa el servidor como fuente de verdad y reconstruye el caché desde ahí."
  ],
  "k": "sharpen",
  "cues": [
    "out of sync",
    "which one is right",
    "two places",
    "mismatch",
    "desincroniz",
    "cual es el correcto",
    "dos lugares",
    "no coinciden"
  ]
}
```

## optimistic update / actualización optimista

```json
{
  "en": [
    "optimistic update",
    "Showing a change on screen right away, before the server confirms it.",
    "Use an optimistic update for likes and undo it if the request fails."
  ],
  "es": [
    "actualización optimista",
    "Mostrar el cambio en pantalla al instante, antes de que el servidor lo confirme.",
    "Usa una actualización optimista en los likes y deshazla si falla."
  ],
  "k": "spark",
  "cues": [
    "feels slow",
    "instant",
    "laggy",
    "waits for",
    "spinner",
    "se siente lento",
    "al instante",
    "tarda",
    "espera al servidor"
  ]
}
```

## offline-first / offline-first

```json
{
  "en": [
    "offline-first",
    "Built to work fully without internet and to sync when the connection returns.",
    "Design the notes app offline-first and sync changes when the signal returns."
  ],
  "es": [
    "offline-first",
    "Hecho para funcionar sin internet y sincronizar cuando vuelve la conexión.",
    "Diseña la app de notas offline-first y sincroniza al recuperar señal."
  ],
  "k": "spark",
  "cues": [
    "no internet",
    "no signal",
    "bad connection",
    "airplane",
    "sin internet",
    "sin senal",
    "mala conexion",
    "sin conexion"
  ]
}
```

## debounce / debounce

```json
{
  "en": [
    "debounce",
    "Waiting until rapid repeated actions stop, then reacting only once.",
    "Debounce the search box so it queries only after typing stops."
  ],
  "es": [
    "debounce",
    "Esperar a que paren las acciones repetidas y rápidas para reaccionar una sola vez.",
    "Aplica debounce al buscador para consultar solo cuando dejen de escribir."
  ],
  "k": "craft",
  "cues": [
    "every keystroke",
    "too many requests",
    "while typing",
    "fires",
    "cada tecla",
    "demasiadas peticiones",
    "mientras escrib",
    "dispara"
  ]
}
```

## p95 latency / latencia p95

```json
{
  "en": [
    "p95 latency",
    "The wait time that 95 of every 100 requests come in under.",
    "Get p95 latency for search under 300 ms, not just the average."
  ],
  "es": [
    "latencia p95",
    "El tiempo de espera que 95 de cada 100 peticiones no superan.",
    "Baja la latencia p95 de la búsqueda a menos de 300 ms."
  ],
  "k": "bar",
  "cues": [
    "slow",
    "sometimes slow",
    "response time",
    "average",
    "lento",
    "a veces tarda",
    "tiempo de respuesta",
    "promedio"
  ]
}
```

## cohort / cohorte

```json
{
  "en": [
    "cohort",
    "A group of people who share a starting point, like everyone who joined in March.",
    "Break retention down by signup cohort, one row per month."
  ],
  "es": [
    "cohorte",
    "Grupo de personas con un mismo punto de partida, como quienes se registraron en marzo.",
    "Desglosa la retención por cohorte de registro, una fila por mes."
  ],
  "k": "craft",
  "cues": [
    "users who joined",
    "signed up in",
    "group of users",
    "by month",
    "se registraron",
    "grupo de usuarios",
    "por mes",
    "los que entraron"
  ]
}
```

## seasonality / estacionalidad

```json
{
  "en": [
    "seasonality",
    "A pattern that repeats on a calendar, like sales rising every December.",
    "Remove seasonality before telling me whether sales really dropped."
  ],
  "es": [
    "estacionalidad",
    "Un patrón que se repite según el calendario, como ventas que suben cada diciembre.",
    "Quita la estacionalidad antes de decirme si las ventas cayeron de verdad."
  ],
  "k": "sharpen",
  "cues": [
    "every december",
    "holiday",
    "weekends",
    "time of year",
    "same month",
    "cada diciembre",
    "fines de semana",
    "temporada",
    "epoca del ano"
  ]
}
```

## outlier / valor atípico

```json
{
  "en": [
    "outlier",
    "A value far away from all the others in a set of numbers.",
    "Flag any outlier in order size and report results with and without it."
  ],
  "es": [
    "valor atípico",
    "Un dato que queda muy lejos de todos los demás del conjunto.",
    "Marca cada valor atípico en los pedidos y reporta con y sin ellos."
  ],
  "k": "sharpen",
  "cues": [
    "weird number",
    "way too high",
    "skew",
    "huge value",
    "numero raro",
    "demasiado alto",
    "distorsion",
    "dispar"
  ]
}
```

## baseline / línea base

```json
{
  "en": [
    "baseline",
    "The measured starting point you compare against to see whether a change helped.",
    "Record a baseline load time before optimizing, then report the difference."
  ],
  "es": [
    "línea base",
    "La medición inicial contra la que comparas para saber si un cambio ayudó.",
    "Mide una línea base del tiempo de carga antes de optimizar."
  ],
  "k": "bar",
  "cues": [
    "compared to",
    "before and after",
    "is it better",
    "improve",
    "comparado con",
    "antes y despues",
    "mejoro",
    "punto de partida"
  ]
}
```

## MVP / MVP

```json
{
  "en": [
    "MVP",
    "The smallest version of a product that real people can use and react to.",
    "Scope an MVP of the booking app: one service, one calendar, no payments."
  ],
  "es": [
    "MVP",
    "La versión más pequeña de un producto que gente real ya puede usar.",
    "Define un MVP de la app de reservas: un servicio, un calendario, sin pagos."
  ],
  "k": "craft",
  "cues": [
    "first version",
    "simplest",
    "bare minimum",
    "just enough",
    "primera version",
    "lo mas simple",
    "lo minimo",
    "version basica"
  ]
}
```

## vertical slice / corte vertical

```json
{
  "en": [
    "vertical slice",
    "One thin feature built all the way from the screen to the database.",
    "Deliver a vertical slice: create one invoice from form to saved record."
  ],
  "es": [
    "corte vertical",
    "Una función delgada construida completa, desde la pantalla hasta la base de datos.",
    "Entrega un corte vertical: crear una factura desde el formulario hasta guardarla."
  ],
  "k": "spark",
  "cues": [
    "end to end",
    "one feature",
    "working piece",
    "whole thing at once",
    "de punta a punta",
    "una funcion",
    "pieza que funcione",
    "todo de golpe"
  ]
}
```

## spike / spike

```json
{
  "en": [
    "spike",
    "A short, throwaway experiment done only to answer one technical question.",
    "Do a two-hour spike on whether we can parse these PDFs reliably."
  ],
  "es": [
    "spike",
    "Un experimento corto y desechable hecho solo para responder una duda técnica.",
    "Haz un spike de dos horas para ver si podemos leer estos PDF."
  ],
  "k": "spark",
  "cues": [
    "not sure if",
    "is it possible",
    "try out",
    "quick experiment",
    "no se si",
    "es posible",
    "experiment",
    "probar si",
    "investiga"
  ]
}
```

## tech debt / deuda técnica

```json
{
  "en": [
    "tech debt",
    "Shortcuts taken in the past that make every future change slower and riskier.",
    "List the tech debt in the billing module, ranked by how much it slows us."
  ],
  "es": [
    "deuda técnica",
    "Atajos tomados antes que vuelven cada cambio futuro más lento y riesgoso.",
    "Lista la deuda técnica del módulo de cobros según cuánto nos frena."
  ],
  "k": "sharpen",
  "cues": [
    "messy",
    "hack",
    "shortcut",
    "quick fix",
    "spaghetti",
    "desorden",
    "atajo",
    "chapuza",
    "parche"
  ]
}
```

## refactor / refactorizar

```json
{
  "en": [
    "refactor",
    "Reorganizing code so it is cleaner while it still does exactly the same thing.",
    "Refactor the upload handler into smaller functions without changing its behavior."
  ],
  "es": [
    "refactorizar",
    "Reorganizar el código para dejarlo más limpio sin cambiar lo que hace.",
    "Hay que refactorizar el manejador de subidas en funciones chicas sin cambiar su comportamiento."
  ],
  "k": "sharpen",
  "cues": [
    "clean up",
    "reorganiz",
    "tidy",
    "messy",
    "hard to read",
    "limpia",
    "orden",
    "dificil de leer",
    "simplific"
  ]
}
```

## characterization test / test de caracterización

```json
{
  "en": [
    "characterization test",
    "A check that records what old code does today, so later changes cannot alter it unnoticed.",
    "Write a characterization test for the pricing function before you touch it."
  ],
  "es": [
    "test de caracterización",
    "Prueba que registra lo que el código viejo hace hoy para notar cualquier cambio.",
    "Escribe un test de caracterización de la función de precios antes de tocarla."
  ],
  "k": "spark",
  "cues": [
    "legacy",
    "nobody knows",
    "no tests",
    "afraid to touch",
    "old code",
    "codigo viejo",
    "nadie sabe",
    "sin tests",
    "miedo de tocar"
  ]
}
```

## strangler pattern / patrón estrangulador

```json
{
  "en": [
    "strangler pattern",
    "Replacing an old system piece by piece while it keeps running, until nothing old remains.",
    "Migrate the legacy admin with the strangler pattern, one screen at a time."
  ],
  "es": [
    "patrón estrangulador",
    "Reemplazar un sistema viejo pieza por pieza mientras sigue funcionando, hasta que no quede nada.",
    "Migra el admin viejo con el patrón estrangulador, una pantalla a la vez."
  ],
  "k": "spark",
  "cues": [
    "rewrite",
    "legacy",
    "old system",
    "replace",
    "from scratch",
    "reescrib",
    "sistema viejo",
    "reemplaz",
    "desde cero"
  ]
}
```

## observability / observabilidad

```json
{
  "en": [
    "observability",
    "How well you can tell what a running system is doing from the outside.",
    "Add observability to the payment flow: logs, metrics and a trace per request."
  ],
  "es": [
    "observabilidad",
    "Qué tan bien puedes saber desde afuera lo que hace un sistema en marcha.",
    "Agrega observabilidad al flujo de pagos: logs, métricas y una traza por petición."
  ],
  "k": "bar",
  "cues": [
    "no idea what",
    "cant see",
    "black box",
    "blind",
    "no se que pasa",
    "no puedo ver",
    "caja negra",
    "a ciegas"
  ]
}
```

## telemetry / telemetría

```json
{
  "en": [
    "telemetry",
    "Usage and health data a program sends back automatically while it runs.",
    "Add telemetry for how often each export option gets used."
  ],
  "es": [
    "telemetría",
    "Datos de uso y salud que un programa envía solo mientras funciona.",
    "Agrega telemetría de cuántas veces se usa cada opción de exportar."
  ],
  "k": "craft",
  "cues": [
    "track",
    "how often",
    "usage data",
    "who uses",
    "medir",
    "cuantas veces",
    "datos de uso",
    "quien usa",
    "rastre"
  ]
}
```

## rubber duck / pato de goma

```json
{
  "en": [
    "rubber duck",
    "Explaining a problem out loud, step by step, so the mistake reveals itself.",
    "Be my rubber duck: ask questions while I walk through this function."
  ],
  "es": [
    "pato de goma",
    "Explicar un problema en voz alta, paso a paso, hasta que el error aparece solo.",
    "Sé mi pato de goma: pregúntame mientras explico esta función."
  ],
  "k": "spark",
  "cues": [
    "stuck",
    "talk through",
    "think out loud",
    "help me think",
    "atascad",
    "trabad",
    "pensar en voz alta",
    "ayudame a pensar"
  ]
}
```

## plan mode / modo plan

```json
{
  "en": [
    "plan mode",
    "A way of working where the AI proposes its steps and waits for approval before changing anything.",
    "Stay in plan mode and show me the steps before editing any file."
  ],
  "es": [
    "modo plan",
    "Forma de trabajo donde la IA propone los pasos y espera aprobación antes de cambiar algo.",
    "Quédate en modo plan y muéstrame los pasos antes de editar archivos."
  ],
  "k": "craft",
  "cues": [
    "before you start",
    "dont change yet",
    "tell me first",
    "just propose",
    "antes de empezar",
    "no cambies todavia",
    "dime primero",
    "solo propon"
  ]
}
```

## subagent / subagente

```json
{
  "en": [
    "subagent",
    "A helper AI that a main AI sends off to handle one separate part of a job.",
    "Send a subagent to audit the tests while you keep fixing the parser."
  ],
  "es": [
    "subagente",
    "Una IA ayudante que la IA principal manda a resolver una parte aparte del trabajo.",
    "Manda un subagente a revisar los tests mientras sigues con el parser."
  ],
  "k": "craft",
  "cues": [
    "in parallel",
    "split the work",
    "meanwhile",
    "separately",
    "en paralelo",
    "divide el trabajo",
    "mientras tanto",
    "por separado",
    "delega"
  ]
}
```

## guardrail / guardrail

```json
{
  "en": [
    "guardrail",
    "A built-in limit that stops a person or an AI from doing something harmful.",
    "Add a guardrail so the agent can never run commands against production."
  ],
  "es": [
    "guardrail",
    "Un límite incorporado que impide que una persona o una IA haga algo dañino.",
    "Pon un guardrail para que el agente nunca ejecute comandos en producción."
  ],
  "k": "bar",
  "cues": [
    "never allow",
    "prevent",
    "shouldnt be able",
    "by accident",
    "nunca permit",
    "evita que",
    "impedir",
    "por accidente",
    "prohib"
  ]
}
```

## eval / eval

```json
{
  "en": [
    "eval",
    "A repeatable set of test questions used to score how well an AI performs.",
    "Build an eval of fifty support tickets and score the new prompt against it."
  ],
  "es": [
    "eval",
    "Un conjunto repetible de pruebas para medir qué tan bien responde una IA.",
    "Arma un eval con cincuenta tickets y mide el prompt nuevo contra él."
  ],
  "k": "craft",
  "cues": [
    "is the prompt better",
    "measure quality",
    "score",
    "got worse",
    "compare prompts",
    "medir calidad",
    "puntaje",
    "empeoro",
    "comparar prompts"
  ]
}
```

## flaky test / test flaky

```json
{
  "en": [
    "flaky test",
    "A check that passes or fails at random even though nothing changed.",
    "Find each flaky test in CI and fix the cause; do not add retries."
  ],
  "es": [
    "test flaky",
    "Una prueba que pasa o falla al azar aunque nada haya cambiado.",
    "Encuentra cada test flaky del CI y arregla la causa, sin reintentos."
  ],
  "k": "sharpen",
  "cues": [
    "sometimes fails",
    "randomly fails",
    "passes locally",
    "rerun",
    "intermittent",
    "a veces falla",
    "falla al azar",
    "en mi maquina pasa",
    "intermitente"
  ]
}
```

## memory leak / fuga de memoria

```json
{
  "en": [
    "memory leak",
    "A program that keeps holding space it no longer needs until it slows down or crashes.",
    "Profile the worker for a memory leak; usage climbs until it restarts."
  ],
  "es": [
    "fuga de memoria",
    "Un programa que retiene espacio que ya no usa hasta volverse lento o caerse.",
    "Busca una fuga de memoria en el worker; el consumo sube hasta reiniciarse."
  ],
  "k": "craft",
  "cues": [
    "gets slower",
    "after a while",
    "crashes after",
    "keeps growing",
    "ram",
    "cada vez mas lento",
    "despues de un rato",
    "sigue creciendo"
  ]
}
```

## N+1 query / consulta N+1

```json
{
  "en": [
    "N+1 query",
    "Asking the database once per item in a list instead of once for the whole list.",
    "Fix the N+1 query on the orders page by loading customers in one call."
  ],
  "es": [
    "consulta N+1",
    "Preguntar a la base de datos una vez por cada elemento en lugar de una sola vez.",
    "Corrige la consulta N+1 de pedidos cargando los clientes en una llamada."
  ],
  "k": "craft",
  "cues": [
    "page is slow",
    "hundreds of queries",
    "list loads",
    "one by one",
    "database slow",
    "cientos de consultas",
    "lista lenta",
    "una por una",
    "base lenta"
  ]
}
```

## bottleneck / cuello de botella

```json
{
  "en": [
    "bottleneck",
    "The single slowest step that holds back everything else in a process.",
    "Measure each stage of the import and tell me where the bottleneck is."
  ],
  "es": [
    "cuello de botella",
    "El paso más lento, que frena a todo lo demás en un proceso.",
    "Mide cada etapa de la importación y dime dónde está el cuello de botella."
  ],
  "k": "sharpen",
  "cues": [
    "slowest part",
    "takes forever",
    "what is slowing",
    "stuck waiting",
    "lo mas lento",
    "tarda una eternidad",
    "que lo frena",
    "se atora",
    "demora"
  ]
}
```

## rate limit / rate limit

```json
{
  "en": [
    "rate limit",
    "A cap on how many requests someone may send in a given time.",
    "Add a rate limit of five login attempts per minute per address."
  ],
  "es": [
    "rate limit",
    "Un tope de cuántas peticiones puede enviar alguien en cierto tiempo.",
    "Pon un rate limit de cinco intentos de login por minuto por dirección."
  ],
  "k": "craft",
  "cues": [
    "too many requests",
    "spam",
    "abuse",
    "hammering",
    "429",
    "demasiadas peticiones",
    "abus",
    "saturan",
    "bloque"
  ]
}
```

## scope creep / scope creep

```json
{
  "en": [
    "scope creep",
    "Work that keeps growing with small extras nobody planned for at the start.",
    "Avoid scope creep: fix only the export bug and list other ideas separately."
  ],
  "es": [
    "scope creep",
    "Trabajo que crece con pequeños extras que nadie planeó al inicio.",
    "Evita el scope creep: corrige solo el bug y anota lo demás aparte."
  ],
  "k": "bar",
  "cues": [
    "keeps growing",
    "while youre at it",
    "also add",
    "one more thing",
    "stay focused",
    "de paso",
    "agrega tambien",
    "una cosa mas",
    "no te desvies"
  ]
}
```

## statistical significance / significancia estadística

```json
{
  "en": [
    "statistical significance",
    "Evidence that a difference in the numbers is probably real and not just luck.",
    "Report the lift only if it reaches statistical significance at 95 percent."
  ],
  "es": [
    "significancia estadística",
    "Evidencia de que una diferencia en los números probablemente es real y no suerte.",
    "Reporta la mejora solo si alcanza significancia estadística al 95 por ciento."
  ],
  "k": "bar",
  "cues": [
    "is it real",
    "just luck",
    "by chance",
    "enough data",
    "es real",
    "pura suerte",
    "por casualidad",
    "suficientes datos",
    "muestra"
  ]
}
```

## dead code / código muerto

```json
{
  "en": [
    "dead code",
    "Lines that are still in the project but never run or get used.",
    "Remove dead code from the utils folder, and prove nothing imports it first."
  ],
  "es": [
    "código muerto",
    "Líneas que siguen en el proyecto pero nunca se ejecutan ni se usan.",
    "Elimina el código muerto de utils y comprueba antes que nada lo importe."
  ],
  "k": "sharpen",
  "cues": [
    "unused",
    "never called",
    "leftover",
    "old stuff",
    "commented out",
    "sin usar",
    "nunca se llama",
    "sobra",
    "comentado"
  ]
}
```

## stack trace / stack trace

```json
{
  "en": [
    "stack trace",
    "The list a program prints when it crashes, showing each step that led to the error.",
    "Here is the stack trace; start from the first line in our own files."
  ],
  "es": [
    "stack trace",
    "La lista que imprime un programa al fallar, con cada paso que llevó al error.",
    "Te paso el stack trace; empieza por la primera línea de nuestros archivos."
  ],
  "k": "craft",
  "cues": [
    "error message",
    "red text",
    "it crashed",
    "exception",
    "mensaje de error",
    "texto rojo",
    "se cayo",
    "excepcion",
    "trono"
  ]
}
```

## profiling / profiling

```json
{
  "en": [
    "profiling",
    "Measuring exactly where a program spends its time or memory while it runs.",
    "Do profiling on the report page before optimizing; no guessing."
  ],
  "es": [
    "profiling",
    "Medir exactamente en qué gasta tiempo o memoria un programa mientras corre.",
    "Haz profiling de la página de reportes antes de optimizar, sin adivinar."
  ],
  "k": "spark",
  "cues": [
    "why is it slow",
    "speed up",
    "optimiz",
    "where does the time",
    "por que es lento",
    "acelera",
    "en que se va",
    "mas rapido"
  ]
}
```

## canary release / canary release

```json
{
  "en": [
    "canary release",
    "Giving a new version to a few users first to catch problems before everyone gets it.",
    "Ship this as a canary release to five percent and watch the error rate."
  ],
  "es": [
    "canary release",
    "Dar la versión nueva a pocos usuarios primero para detectar fallas antes de darla a todos.",
    "Lanza esto como canary release al cinco por ciento y vigila los errores."
  ],
  "k": "spark",
  "cues": [
    "risky deploy",
    "few users first",
    "gradual",
    "everyone at once",
    "roll out",
    "deploy riesgoso",
    "pocos usuarios",
    "poco a poco",
    "a todos de golpe"
  ]
}
```

## transaction / transacción

```json
{
  "en": [
    "transaction",
    "A group of changes that either all succeed together or all get cancelled.",
    "Wrap the transfer in a transaction so money never leaves without arriving."
  ],
  "es": [
    "transacción",
    "Un grupo de cambios que se guardan todos juntos o no se guarda ninguno.",
    "Envuelve la transferencia en una transacción para que el dinero no se pierda."
  ],
  "k": "craft",
  "cues": [
    "half saved",
    "partial",
    "all or nothing",
    "inconsistent",
    "failed midway",
    "a medias",
    "todo o nada",
    "fallo a la mitad"
  ]
}
```

## end-to-end test / test end-to-end

```json
{
  "en": [
    "end-to-end test",
    "A check that uses the whole product the way a real person would, start to finish.",
    "Write an end-to-end test that signs up, buys an item and logs out."
  ],
  "es": [
    "test end-to-end",
    "Prueba que usa el producto completo como una persona real, de principio a fin.",
    "Escribe un test end-to-end que se registre, compre algo y cierre sesión."
  ],
  "k": "bar",
  "cues": [
    "like a real user",
    "whole flow",
    "click through",
    "in the browser",
    "como un usuario",
    "flujo completo",
    "de principio a fin",
    "en el navegador"
  ]
}
```

## context window / ventana de contexto

```json
{
  "en": [
    "context window",
    "The amount of text an AI can keep in mind at one time.",
    "Summarize the logs first so they fit in the context window."
  ],
  "es": [
    "ventana de contexto",
    "La cantidad de texto que una IA puede tener presente a la vez.",
    "Resume primero los logs para que quepan en la ventana de contexto."
  ],
  "k": "craft",
  "cues": [
    "forgot",
    "too long",
    "lost track",
    "earlier i said",
    "too much text",
    "se le olvid",
    "demasiado largo",
    "perdio el hilo",
    "ya te dije"
  ]
}
```

## human-in-the-loop / human-in-the-loop

```json
{
  "en": [
    "human-in-the-loop",
    "A setup where a person must approve key steps before an automated system continues.",
    "Keep this human-in-the-loop: ask me before sending any email."
  ],
  "es": [
    "human-in-the-loop",
    "Esquema donde una persona debe aprobar los pasos clave antes de que la automatización siga.",
    "Hazlo human-in-the-loop: pregúntame antes de enviar cualquier correo."
  ],
  "k": "bar",
  "cues": [
    "ask me before",
    "approve",
    "without asking",
    "on its own",
    "check with me",
    "preguntame antes",
    "aprob",
    "sin preguntar",
    "por su cuenta"
  ]
}
```

## exponential backoff / backoff exponencial

```json
{
  "en": [
    "exponential backoff",
    "Waiting longer after each failed attempt before trying again, to avoid flooding a busy service.",
    "Retry failed uploads with exponential backoff, five attempts at most."
  ],
  "es": [
    "backoff exponencial",
    "Esperar cada vez más tras cada intento fallido, para no saturar un servicio ocupado.",
    "Reintenta las subidas fallidas con backoff exponencial, máximo cinco intentos."
  ],
  "k": "spark",
  "cues": [
    "keeps retrying",
    "try again",
    "hammering",
    "server busy",
    "wait and",
    "sigue reintentando",
    "intenta de nuevo",
    "servidor ocupado",
    "espera y"
  ]
}
```
