# Live proof

Real runs, start to finish: `node tools/proof.mjs <files>`. Each reads a rough prompt with the suggest playbook, picks the first word of each kind, and weaves them in with the weave playbook. Both calls go to Haiku through `claude -p`, so the times include starting the CLI. Nothing here is edited.

## en-01-gym-dashboard.txt

**Spill** (36 words)

> ok so I want like a dashboard thing for my gym app, it should look sick and not boring, show the workouts and progress and stuff, make it fast and dont break anything that already works

**What I heard** (en, 12 words, 22969 ms, 3003 chars sent)

> You want a gym dashboard that feels exciting rather than dull, shows your workouts and progress at a glance, loads fast, and leaves the parts of your app that already work untouched.

- *sharpen*: **kinetic** (Full of movement and energy, as if things are always in motion rather than sitting still.); **punchy** (Bold and direct, with strong contrast that grabs attention in a second.)
- *craft*: **sparkline** (A tiny line chart with no axes that shows a trend inside a small space.); **skeleton screen** (A grey placeholder layout shown while real content loads, so the wait feels shorter.); **progressive disclosure** (Showing the main details first and tucking extra information behind a tap or click.)
- *bar*: **regression test** (An automated check that confirms old features still work after new code is added.); **performance budget** (A fixed limit on how slow or heavy a page may be, agreed before building starts.); **backward compatibility** (Making sure new changes still work with existing data, screens and users as they were.); **acceptance criteria** (A short list of conditions that must be true before a feature counts as finished.)
- *spark*: **bento grid** (A layout of boxes in different sizes, arranged like compartments in a lunch box.); **heatmap** (A grid where colour intensity shows how much of something happened on each day.); **progressive overload** (Gradually lifting heavier weight or more reps over time so the body keeps getting stronger.)

**Picked**: kinetic, sparkline, regression test, bento grid

**Woven** (42 words, 18183 ms, 2937 chars sent)

> ok so I want like a dashboard thing for my gym app, it should look sick and kinetic, show the workouts and progress and stuff in a bento grid, make it fast and add a regression test for anything that already works

- used **kinetic**: replaces 'not boring', which says the look should be lively and energetic
- left out **sparkline**: would mean inventing a specific trend-chart feature for progress that they never mentioned
- used **regression test**: replaces 'dont break', keeping 'anything that already works' as the scope
- used **bento grid**: added 'in a bento grid' so the workouts and progress sit in boxes of different sizes

Marked in the text: `kinetic`, `bento grid`, `regression test`

## es-03-video.txt

**Spill** (48 words)

> quiero un guion para un video corto de mi marca de cafe, que enganche en los primeros segundos, que no parezca anuncio, que se sienta real como si lo grabara un amigo, y que al final te den ganas de probarlo sin que yo te lo pida directamente

**What I heard** (es, 12 words, 36289 ms, 3178 chars sent)

> Quieres un guion que enganche desde el primer segundo y suene a un amigo hablando de su café, para que te den ganas de probarlo sin sentir que alguien te empuja.

- *sharpen*: **understated** (Contenido y sin exagerar, sin buscar impresionar a nadie.); **verité** (Estilo documental que muestra la vida tal como ocurre, sin escenografía.); **appetite appeal** (Lo que hace que una comida se vea tan apetecible que dan ganas de comerla.)
- *craft*: **cold open** (Empezar la historia en medio de la acción, sin presentaciones ni pausas.); **handheld** (Filmar con la cámara sostenida a mano, con leves movimientos que parecen de una persona real.); **jump cut** (Cortar de golpe entre dos tomas del mismo momento, dejando los saltos a la vista.)
- *bar*: **audience retention** (Cuánta gente sigue mirando segundo a segundo hasta el final de la pieza.); **A/B test** (Mostrar dos versiones a mitades de público y ver cuál funciona mejor.)
- *spark*: **soft sell** (Persuadir sin pedir nada, dejando que el producto se gane la curiosidad.); **mumblecore** (Cine independiente de bajo presupuesto con diálogos naturales, torpes y poco ensayados.); **vox pop** (Entrevistas breves a personas comunes sobre un tema, en la calle o en su casa.); **plano secuencia** (Una sola toma continua, sin cortes, que sigue la acción de principio a fin.)

**Picked**: understated, cold open, audience retention, soft sell

**Woven** (62 words, 20585 ms, 3110 chars sent)

> quiero un guion para un video corto de mi marca de cafe, que enganche en los primeros segundos con un cold open, que no parezca anuncio, understated, sin exagerar, que se sienta real como si lo grabara un amigo, que la gente siga mirando hasta el final, audience retention, y que sea soft sell, que al final te den ganas de probarlo.

- used **understated**: añadido tras 'que no parezca anuncio', con 'sin exagerar' como aclaración
- used **cold open**: añadido tras 'que enganche en los primeros segundos'
- used **audience retention**: añadido como 'que la gente siga mirando hasta el final, audience retention'
- used **soft sell**: reemplaza 'sin que yo te lo pida directamente', que describe lo mismo: persuadir sin pedir

Marked in the text: `cold open`, `understated`, `audience retention`, `soft sell`

## en-04-short-story.txt

**Spill** (49 words)

> write a short story about a lighthouse keeper who finds out the ships he's been guiding aren't real. I don't want it to explain everything, I want that feeling where you figure it out slowly and its kinda sad but pretty, and the ending shouldnt be wrapped up neat

**What I heard** (en, 12 words, 25798 ms, 3081 chars sent)

> You want a short story where a lighthouse keeper slowly realizes the ships he guides aren't real, with a bittersweet feeling and an ending left open.

- *sharpen*: **bittersweet** (Happy and sad at the same time, with neither feeling cancelling the other.); **uncanny** (Familiar yet strangely wrong, the way a known thing can unsettle you.); **dawning** (Slowly becoming clear, the way understanding arrives in gradual stages.)
- *craft*: **iceberg theory** (Writing where most of the story stays hidden below the surface, so readers feel more than they're told.); **free indirect discourse** (Narration that slips into a character's own thoughts and voice without quotation marks or a clear label.); **dramatic irony** (A moment where the reader understands something a character doesn't yet know.)
- *bar*: **restraint** (Holding back on feeling and detail so each thing said carries more weight.); **economy** (Using as few words as possible, with every sentence doing necessary work.); **ambiguity** (A quality where a moment can be read in more than one honest way.)
- *spark*: **magical realism** (A calm, matter-of-fact telling where impossible things are treated as ordinary.); **unreliable narrator** (A storyteller whose account can't be fully trusted, so the reader must judge what's true.); **pathetic fallacy** (Giving nature or objects the moods of the people nearby, like a grey sea mirroring grief.)

**Picked**: bittersweet, iceberg theory, restraint, magical realism

**Woven** (51 words, 14652 ms, 3032 chars sent)

> write a short story in magical realism about a lighthouse keeper who finds out the ships he's been guiding aren't real. I want it in iceberg theory, with restraint, I want that feeling where you figure it out slowly and its kinda bittersweet, and the ending shouldnt be wrapped up neat

- used **bittersweet**: replaces 'sad but pretty', which already described happy-and-sad mixed together
- used **iceberg theory**: replaces 'I don't want it to explain everything', which already said most of the story should stay hidden
- used **restraint**: added 'with restraint' after 'iceberg theory' as a way to write it
- used **magical realism**: added 'in magical realism' after 'short story' since the ships not being real is the impossible thing treated plainly

Marked in the text: `magical realism`, `iceberg theory`, `restraint`, `bittersweet`

## mix-01-spanglish.txt

**Spill** (40 words)

> bro necesito que el agent revise todo el repo y me diga que esta mal pero sin inventar cosas, que cada cosa que diga tenga el file y la linea, y que priorice lo que de verdad puede romper production

**What I heard** (es, 12 words, 24467 ms, 3134 chars sent)

> Quieres una revisión completa del repo que solo reporte problemas reales, con evidencia y ordenados por el riesgo de romper producción.

- *sharpen*: **fundamentado** (Que está apoyado en pruebas reales del código y no en suposiciones.); **exhaustivo** (Que cubre absolutamente todo, sin dejar partes afuera.)
- *craft*: **hallazgo** (Un problema concreto que alguien encontró al revisar algo.); **falso positivo** (Una alarma que suena aunque en realidad no hay ningún problema.); **severidad** (Qué tan grave es un problema, medido por el daño que podría causar.)
- *bar*: **reproducible** (Que alguien más puede repetir la revisión y llegar al mismo resultado.); **regresión** (Un cambio que hace fallar algo que antes funcionaba.); **trazable** (Que se puede seguir desde la conclusión hasta su origen exacto.)
- *spark*: **pre-mortem** (Imaginar que el sistema ya falló y buscar hacia atrás qué lo causó.); **caso límite** (Una situación poco común que lleva al código a su punto más frágil.); **cobertura de pruebas** (Qué parte del código está protegida por pruebas automáticas.); **revisión por pares** (Que otra persona técnica revise el trabajo antes de darlo por bueno.)

**Picked**: fundamentado, hallazgo, reproducible, pre-mortem

**Woven** (44 words, 14742 ms, 3050 chars sent)

> bro necesito que el agent revise todo el repo y me diga los hallazgos pero todo fundamentado, que cada cosa que diga tenga el file y la linea y sea reproducible, y que priorice con un pre-mortem lo que de verdad puede romper production

- used **fundamentado**: reemplaza 'sin inventar cosas', que ya dice que no se inventa nada, así que 'fundamentado' expresa lo mismo con más precisión
- used **hallazgo**: reemplaza 'que esta mal', porque un hallazgo es justamente un problema concreto encontrado al revisar
- used **reproducible**: agregado después de 'tenga el file y la linea': que otra persona pueda repetir la revisión y llegar al mismo resultado
- used **pre-mortem**: agregado antes de 'lo que de verdad puede romper production': pedir que imagine la falla ya ocurrida y busque hacia atrás la causa para priorizar

Marked in the text: `hallazgos`, `fundamentado`, `reproducible`, `pre-mortem`

