# LexiCon Órbita para Windows

Prototipo local de escritorio. Requiere Windows x64 con WebView2. Esta actualización está en `target/live/release/lexicon.exe`. La compilación normal con `npm run exe` genera `target/release/lexicon.exe`. No necesita instalador, Node, Python ni servidor para ejecutarse.

1. Pulsa **Probar ejemplo local**. El banco encuentra «regresión» e «idempotente» en un problema de cobros repetidos. También puedes enviar texto con Enter y usar Mayús+Enter para un salto de línea.
2. Toca un comentario para leer la definición y el ejemplo. Pulsa la palabra o el marcador para guardarla en **Tu estante**. Los espectadores son ficticios.
3. Pulsa **Conectar clave**, elige **OpenAI · GPT-6 Luna** o **Anthropic · Claude Haiku 5.5** y pulsa **Guardar y usar clave**. El proveedor comprueba la clave en el primer envío. Al reabrir, selecciona el proveedor y pulsa **Usar clave guardada**. El ejemplo siempre usa el banco local. Cambiar de proveedor apaga la voz y las capturas.
4. **Voz apagada** abre el control del micrófono. Al activarlo, Vosk transcribe en español dentro de la app. En cada intervalo se procesan solo las frases nuevas finalizadas. Si hay silencio, no se hace una consulta de voz. No se envía audio.
5. **Sin captura** permite elegir **Una ventana** o **Pantalla completa**. Elige la fuente y confirma el envío de imágenes al proveedor conectado. La primera captura ocurre después del intervalo. Se omiten imágenes reducidas idénticas. Una ventana minimizada, cerrada o inaccesible detiene la captura.
6. **Pausar** apaga ambas fuentes y descarta la transcripción pendiente. Reanudar requiere volver a activar cada fuente. La pausa no retira solicitudes ya enviadas. El control Ⅱ dentro de la órbita detiene solo las letras.

| Perfil | Voz | Captura | Comentarios en Solo palabras |
| --- | --- | --- | --- |
| Ahorro | 60 s | 2 min | 1 |
| Equilibrado | 15 s | 1 min | 2 |
| En vivo | 5 s | 30 s | 3 |

Puedes cambiar cada intervalo y el número máximo de comentarios de forma independiente.

## Modo stream

Abre el selector **Solo palabras** encima del chat y elige **Modo stream**. También puedes cambiarlo en **Ajustes → Chat y ritmo**. El modo y el perfil de frecuencia son independientes. El cambio conserva las dos conversaciones durante la sesión.

Hay 60 espectadores ficticios con alias, color, insignia y personalidad. El selector junto a **Modo stream** cambia el ambiente. **Creativo** propone experimentos, **Cotorreo** busca el chiste, **Gaming** reacciona a la partida y **Mixto** combina los estilos. También puedes cambiarlo en el chat flotante a partir de 345 píxeles de ancho. Un cambio de ambiente cancela los comentarios pendientes y conserva el contexto de trabajo.

Pulsa **Probar stream local** sin clave. Con el ritmo inicial recibirás cinco intervenciones sobre el salto del juego. Una suscripción simulada presenta «regresión» y otro espectador la usa en el chat. Pulsa cualquier término subrayado para verlo o guardarlo. Las suscripciones e insignias son ficticias y gratuitas. No hay conexión a Twitch.

El ritmo inicial elige entre tres y cinco voces por consulta. En **Chat y ritmo** también puedes fijar de una a cinco. La primera intervención tarda entre 0,8 y 2 segundos tras recibir la respuesta si no hay tráfico. Las demás se intercalan con conversaciones nuevas durante varios segundos. Se descartan los grupos pendientes de más de 45 segundos o si se acumulan más de cinco. El chat puede proponer términos en cualquier consulta, pero después de una suscripción deja pasar dos consultas antes de volver a fijar una. La demo siempre fija la palabra.

### Memoria de sesión

En Modo stream con clave, la memoria empieza activada y se puede apagar desde **Chat y ritmo**. En la misma consulta del chat se pide al modelo una nota de hasta 180 caracteres sobre lo nuevo, incluido lo que haya cambiado en pantalla. Cada tercera respuesta se solicita además un resumen acumulado de hasta 420 caracteres. Se reenvían hasta tres notas y el resumen disponible. El modelo puede omitir datos o equivocarse. Esta memoria consume tokens y no añade una segunda consulta. La demo y Solo palabras no la utilizan.

Las notas se mantienen en RAM. **Olvidar**, desactivar la memoria, pausar, salir de Modo stream, desconectar una fuente activa, cambiar de proveedor o cerrar la aplicación descartan el contexto. Olvidar cancela los comentarios pendientes y no borra el chat visible ni retira solicitudes ya enviadas. La memoria no guarda capturas ni reenvía transcripciones completas. Los proveedores reciben solo la imagen nueva al compartir pantalla. El prefijo de instrucciones es estable y se solicita caché efímera en Anthropic solo para esas instrucciones. El ahorro depende del uso que reporte el proveedor.

## Pantalla completa

En **Sin captura → Pantalla completa → Elegir pantalla**, selecciona un solo monitor y pulsa **Activar y enviar pantalla completa**. Al cambiar de aplicación se comparte lo visible en ese monitor, incluidas notificaciones y otras ventanas. Oculta cualquier dato privado antes de activarlo. No hay censura automática.

LexiCon usa Windows Graphics Capture y solicita [exclusión de su propia ventana](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowdisplayaffinity) antes de capturar. Requiere Windows 10 versión 2004 o posterior. Si la comprobación falla, aparece otra ventana de LexiCon visible o desaparece el monitor elegido, se detiene la captura. Minimiza las otras copias antes de empezar. La exclusión no cubre copias del chat pegadas o reproducidas dentro de otra app.

## Chat flotante

Pulsa el icono de la ventana junto a **LexiCon**. El chat queda encima de las aplicaciones normales, sin barra de título y con fondo transparente. Cada mensaje tiene una base oscura para que se lea sobre otras ventanas. Arrastra **⠿ LexiCon** para moverlo y la esquina inferior derecha para ajustar ancho y alto desde 260 × 185. Toca un mensaje para consultar o guardar su palabra. Los iconos de voz y pantalla encendidos tienen fondo verde.

Los clics en los huecos transparentes van a la aplicación de abajo. Para desplazarte por el chat, usa la rueda sobre los mensajes o su barra de desplazamiento. Al abrir una definición o los ajustes, solo el cuadro abierto recibe clics de LexiCon.

Pulsa las flechas de la esquina superior derecha para volver a la vista completa. Cada vista recuerda su tamaño y posición durante la sesión. Cambiar de vista conserva las fuentes activas. Pulsa **Pausar** para detenerlas.

## Datos y costo

El [Administrador de credenciales de Windows](https://learn.microsoft.com/en-us/windows/win32/api/wincred/ns-wincred-credentialw) conserva una clave por proveedor para tu usuario en este equipo. Al cerrar la app o volver al modo local, las claves siguen guardadas. Para cambiar una clave, selecciona el proveedor, escribe la nueva y pulsa **Reemplazar y usar clave**. Para quitarla pulsa **Borrar clave guardada** y confirma. El borrado local no revoca la clave en el proveedor. Rust recupera la clave sin devolverla al formulario. Otras aplicaciones que se ejecuten con tu usuario de Windows pueden acceder a credenciales genéricas.

Arranca en modo local. Los 265 términos y la lógica compartida están en `../hooks`. El diseño y la animación se adaptaron de LexiCon Órbita. No hay dependencia de otro worktree.

Rust envía solicitudes HTTPS directas a [OpenAI Responses](https://developers.openai.com/api/docs/guides/images-vision) con `store: false` o [Anthropic Messages](https://platform.claude.com/docs/en/build-with-claude/vision). En Modo stream puede reenviarse la memoria resumida descrita arriba. Cada proveedor aplica sus propias condiciones de tratamiento de datos. El programa no guarda claves, chat, audio ni capturas en archivos. El estante guarda solo palabras y definiciones, que podrían contener información de tu contexto. WebView2 conserva el estante y los agregados de gasto por fecha local, modelo y huella truncada SHA-256 de la clave. La app no consulta el saldo de tu cuenta.

Tarifas estándar de referencia en USD por millón de tokens, consultadas el 20 de diciembre de 2026.

| Modelo | Entrada | Lectura de caché | Salida |
| --- | ---: | ---: | ---: |
| [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna) | 0.10 | 0.01 | 0.50 |
| [claude-haiku-5-5](https://platform.claude.com/docs/en/models/haiku-5-5/overview) | 0.10 | 0.01 | 0.50 |

Se reservan hasta 600 tokens de salida para los comentarios con razonamiento adicional desactivado. La [escritura de caché de Luna](https://developers.openai.com/api/docs/guides/prompt-caching) de 30 minutos cuesta 0.125 USD por millón. Las [escrituras de Haiku](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) de 5 minutos y 1 hora cuestan 0.125 y 0.20 USD. Para entradas superiores a 272 000 tokens, Luna duplica entrada y caché y multiplica por 1.5 la salida. Haiku multiplica todas las tarifas por cinco al superar 100 000 tokens de entrada.

El cálculo usa el consumo reportado, incluidas imágenes. Precios fijos en `src/provider.rs`, sin impuestos ni descuentos. Solo estima el uso de LexiCon con la clave y modelo activos en esta instalación. El tope inicial es 1 USD por sesión, clave y modelo. Advierte al 80 % y pausa al llegar al tope. Una consulta en curso puede superarlo. Si faltan uso, tarifa o confirmación, se marca pendiente y se pausa ese modelo y clave por el resto de la sesión. No se reconcilian facturas ni se coordinan varias instancias simultáneas.

## Compilar y verificar

En esta carpeta usa Node 22, Python 3, Rust estable MSVC, Visual Studio Build Tools con C++ y Windows SDK. Para la prueba web se usa Chrome instalado.

```powershell
npm ci
npm run exe
npm test
node rhythm-test.mjs
cargo test --release --locked
cargo test --release --locked credentials:: -- --ignored
./native-test.ps1
```

La primera compilación descarga el [modelo español pequeño 0.42](https://alphacephei.com/vosk/models), verifica su SHA-256 y lo empaqueta en el ejecutable. Vosk y [vosk-browser](https://github.com/ccoreilly/vosk-browser) usan Apache 2.0. El script de compilación separa el worker de vosk-browser 0.0.8, usa memoria en lugar de IndexedDB y lo termina al apagar la voz. El código propio mantiene la licencia MIT del repositorio.

La prueba opcional de credenciales escribe y borra dos entradas ficticias en Windows con nombres de prueba únicos. La última prueba inicia el ejecutable con un perfil temporal de WebView2 y un puerto de depuración local efímero. Guarda la vista en `qa/windows.png` y cierra esa instancia. Para probar la actualización usa `./native-test.ps1 -Executable target/live/release/lexicon.exe`. La prueba nativa enumera monitores y comprueba que Windows acepta la exclusión de la ventana. No toma imágenes del escritorio. Las pruebas automatizadas usan píxeles, respuestas, claves y audio sintéticos. No comprueban precisión con una voz real, capturas de aplicaciones reales ni acceso a cuentas de pago. El prototipo no incluye audio directo al proveedor, firma digital ni publicación.
