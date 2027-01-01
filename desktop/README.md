# LexiCon Órbita para escritorio

La aplicación de escritorio comparte el diccionario, el estante, el modo stream, la órbita y el chat flotante entre Windows, macOS y Linux. Arranca en español y en modo local. Prueba **Probar ejemplo local** o elige **Modo stream → Probar stream local** sin configurar una clave.

## macOS

Abre `target/mac/Lexicon.app` o descomprime `target/mac/Lexicon-macOS.zip` y arrastra la app a Aplicaciones. El paquete universal incluye Apple Silicon e Intel y requiere macOS 14 o posterior. Tiene firma local ad hoc. Para distribuirlo públicamente hace falta firmarlo con Developer ID y notarizarlo.

La interfaz usa WebKit. El estante y las estimaciones se guardan en el almacenamiento local de la app. Las claves de OpenAI y Anthropic se guardan en el Llavero de macOS. Las instrucciones, los modelos y los criterios de cálculo coinciden con los de la versión de Windows. El envío de texto o imágenes al proveedor conectado puede generar cargos.

- **Voz apagada** permite activar el dictado. Acepta los permisos de micrófono y reconocimiento de voz solo si quieres usarlo. LexiCon requiere reconocimiento local de español en el Mac. Si no está disponible, revisa los idiomas de Dictado en Ajustes del Sistema → Teclado. El audio permanece en el dispositivo. Con una clave activa, las frases finalizadas se envían al proveedor.
- **Sin captura** permite elegir una ventana o una pantalla con ScreenCaptureKit cuando hay un proveedor conectado. macOS puede pedir permiso de grabación de pantalla y requerir que vuelvas a abrir la app. Solo al confirmar el envío comienzan las capturas periódicas. Se excluye la aplicación de la captura del monitor. Otras ventanas y notificaciones pueden contener datos privados.
- **Chat flotante** mantiene el chat encima de las ventanas normales. Sal de pantalla completa para activarlo. Arrastra el asa de la izquierda para moverlo y la esquina inferior derecha para cambiar el tamaño. Los huecos transparentes permiten interactuar con el contenido de atrás. **Pausar** detiene las fuentes. Usa ⌘Q para salir.

### Compilar y probar en macOS

Desde `desktop/` con Node 22 o posterior y Xcode con el SDK de macOS 14 o posterior, ejecuta lo siguiente.

```sh
npm ci
npm run mac
npm run mac:test
npm run test:office
node rhythm-test.mjs
```

La compilación usa Swift, AppKit y WebKit. No requiere Rust, Python, un servidor ni descargar el modelo Vosk. La prueba abre una app independiente con datos efímeros en una sesión gráfica. Usa respuestas y píxeles sintéticos, sin acceder a la pantalla, el micrófono ni cuentas reales. Escribe resultados y vistas de la propia app en `target/mac-test/`. Para separar la compilación de la ejecución, usa `npm run mac:test -- --build-only` y abre `target/mac-test/Lexicon.app`. La app de prueba se cierra al terminar y deja el resultado en `result.txt`.

## Linux

La app usa Rust, Tauri y WebKitGTK, con la misma interfaz y las mismas instrucciones que Windows. Los paquetes son para x86-64 y están probados en Ubuntu 24.04. En una distribución más antigua, compílala en tu equipo.

```sh
sudo apt install ./Lexicon_0.1.1_amd64.deb     # Ubuntu y Debian
sudo dnf install ./Lexicon-0.1.1-1.x86_64.rpm  # Fedora
chmod +x Lexicon_0.1.1_amd64.AppImage && ./Lexicon_0.1.1_amd64.AppImage
```

El instalador añade LexiCon al menú de programas y pone un icono en el escritorio de quien lo instala y de quien tenga la sesión abierta. El AppImage crea ambos la primera vez que se abre. Si borras el icono, no vuelve a aparecer. Al desinstalar el paquete también se quita. Ubuntu muestra iconos en el escritorio, pero GNOME sin extensiones y algunos gestores de ventanas no lo hacen. Ahí, usa el menú de programas.

### Poner tu clave

Pulsa **Conectar clave**, elige el proveedor, pega la clave y pulsa **Guardar y usar clave**. Desde ahí funcionan **Modo proyecto** y **Modo stream**. Al reabrir la app, elige el proveedor y pulsa **Usar clave guardada**.

- La clave se guarda en el llavero del escritorio mediante Secret Service (GNOME Keyring, KWallet o KeePassXC).
- También se reconocen `ANTHROPIC_API_KEY` y `OPENAI_API_KEY`. LexiCon no copia su valor al llavero y solo las usa cuando pulsas **Usar clave del entorno**.
- Sin llavero, la clave que escribas queda en memoria hasta cerrar la app. Nunca se escribe en un archivo.

### Diferencias en Linux

- **Chat flotante.** En Wayland la app usa XWayland, porque Wayland no permite que una ventana se coloque ni se mantenga encima por su cuenta. Sin un compositor, los huecos se recortan en lugar de ser transparentes.
- **Pantalla completa.** Linux no puede excluir una ventana de la captura. LexiCon localiza todas sus ventanas, las tapa de negro antes de codificar la imagen y se detiene si no puede localizarlas. El borde que dibujan algunos escritorios alrededor de la ventana puede quedar visible. GNOME y KDE pueden pedir permiso para capturar.
- **Una ventana.** En Wayland solo aparecen las apps que usan XWayland. En X11 hace falta un compositor, porque sin él la imagen incluiría lo que tape a esa ventana.
- **Voz.** Necesita los complementos «good» de GStreamer y el de PipeWire o PulseAudio. El paquete `.deb` los recomienda. El audio no sale del equipo.

### Compilar y probar en Linux

En Ubuntu o Debian, con Node 22, Python 3 y Rust estable:

```sh
sudo apt install build-essential clang libclang-dev libwebkit2gtk-4.1-dev librsvg2-dev libpipewire-0.3-dev libgbm-dev
npm ci
npm run linux        # paquetes en target/release/bundle
npm run linux:bin    # solo el ejecutable target/release/lexicon
```

La prueba completa necesita además `webkit2gtk-driver xvfb openbox picom xterm xdotool wmctrl imagemagick x11-utils gnome-keyring dbus` y, para la voz, `pulseaudio gstreamer1.0-pulseaudio gstreamer1.0-plugins-good espeak-ng`.

```sh
npm run linux:test
```

Ejecuta las pruebas de Rust, el llavero con un perfil desechable y la app real en una pantalla virtual contra un proveedor simulado en `127.0.0.1`. Cubre la clave, Modo proyecto, Modo stream con memoria, las capturas, el chat flotante, el dictado con una voz sintética y el equipo sin llavero. No usa tus claves, tu pantalla ni tu micrófono, y no genera cargos.

`LEXICON_TEST_API` dirige las consultas a ese proveedor simulado. Solo acepta `http://127.0.0.1:puerto`.

## Windows

Prototipo local de escritorio. Requiere Windows x64 con WebView2. La compilación con `npm run exe` genera `target/release/lexicon.exe`. No necesita instalador, Node, Python ni servidor para ejecutarse.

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

## Modo proyecto

Elige **Solo palabras → Modo proyecto**. Escribe en qué vas a trabajar y qué quieres conseguir. Pulsa **Ver términos** para leer la definición y el ejemplo de cada concepto. Toca un término para guardarlo en el estante. **Editar proyecto** te permite cambiar el objetivo y consultar otra lista.

**Probar ejemplo local de videojuego** muestra diez conceptos sin usar una clave. El modo local cubre el realismo visual en videojuegos y las coincidencias del diccionario. Para otros temas puedes conectar una clave. Al pulsar **Ver términos** se envían las dos respuestas al proveedor activo y puede haber cargos. Entrar en este modo apaga la voz y la captura.

## Modo stream

Abre el selector **Solo palabras** encima del chat y elige **Modo stream**. También puedes cambiarlo en **Ajustes → Chat y ritmo**. El modo y el perfil de frecuencia son independientes. El cambio conserva las dos conversaciones durante la sesión.

Hay 60 espectadores ficticios con alias, color, insignia y personalidad. El selector junto a **Modo stream** cambia el ambiente. **Creativo** propone experimentos, **Cotorreo** busca el chiste, **Gaming** reacciona a la partida y **Mixto** combina los estilos. También puedes cambiarlo en el chat flotante a partir de 345 píxeles de ancho. Un cambio de ambiente cancela los comentarios pendientes y conserva el contexto de trabajo.

Pulsa **Probar stream local** sin clave. Con el ritmo inicial recibirás cinco intervenciones sobre el salto del juego. Una suscripción simulada presenta «regresión» y otro espectador la usa en el chat. Pulsa cualquier término subrayado para verlo o guardarlo. Las suscripciones e insignias son ficticias y gratuitas. No hay conexión a Twitch.

El ritmo inicial elige entre tres y cinco voces por consulta. En **Chat y ritmo** también puedes fijar de una a cinco. La primera intervención tarda entre 0,8 y 2 segundos tras recibir la respuesta si no hay tráfico. Las demás se intercalan con conversaciones nuevas durante varios segundos. Se descartan los grupos pendientes de más de 45 segundos o si se acumulan más de cinco. El chat puede proponer términos en cualquier consulta, pero después de una suscripción deja pasar dos consultas antes de volver a fijar una. La demo siempre fija la palabra.

### Memoria de sesión

En Modo stream con clave, la memoria empieza activada y se puede apagar desde **Chat y ritmo**. En la misma consulta del chat se pide al modelo una nota de hasta 180 caracteres sobre lo nuevo, incluido lo que haya cambiado en pantalla. Cada tercera respuesta se solicita además un resumen acumulado de hasta 420 caracteres. Se reenvían hasta tres notas y el resumen disponible. El modelo puede omitir datos o equivocarse. Esta memoria consume tokens y no añade una segunda consulta. La demo y Solo palabras no la utilizan.

Las notas se mantienen en RAM. **Olvidar**, desactivar la memoria, pausar, salir de Modo stream, desconectar una fuente activa, cambiar de proveedor o cerrar la aplicación descartan el contexto. Olvidar cancela los comentarios pendientes y no borra el chat visible ni retira solicitudes ya enviadas. La memoria no guarda capturas ni reenvía transcripciones completas. Los proveedores reciben solo la imagen nueva al compartir pantalla. El prefijo de instrucciones es estable y se solicita caché efímera en Anthropic solo para esas instrucciones. El ahorro depende del uso que reporte el proveedor.

## Oficina en Mac y Windows

Elige **Modo stream → Oficina**. Si quieres probarla en Mac junto a la edición normal, ejecuta `npm run mac -- --office` y abre `target/mac-office/Lexicon-Oficina.app`. Esta copia entra directamente en Oficina. Usa las mismas entradas del Llavero que la edición normal. Reemplazar o borrar una de esas claves afecta a ambas ediciones.

1. Escribe tu meta en el chat o pulsa **Fijar meta**. En **Mi plan** puedes añadir qué resultado esperas, un avance y el siguiente paso. Si cambias de meta, se borran los campos anteriores que no hayas editado. Los avisos siguen pendientes.
2. Escribe «Avance: ya compila» y «Siguiente: probar sin internet». **Dejar aquí** apaga las fuentes. **Volví** o «Chat, ¿en qué iba?» recupera el plan y muestra los avisos de regreso. Las fuentes requieren activación nueva. El botón **Chat flotante** mantiene el chat encima de otras ventanas.
3. Prueba «Recuérdame en 10 minutos revisar las pruebas», «Recuérdame a las 16:30 enviar el informe» o «Recuérdame al volver probar el reintento». También puedes usar **Avisos**. Si escribes «Luego reviso la versión móvil», la audiencia ofrece crear un aviso y espera tu decisión. Para posponer o quitar un aviso, pulsa su franja.
4. Pide **¿Qué falta?** o **Afinar petición** desde **Mi plan**. En local, el chat usa tu plan y el diccionario. Con una clave activa, el proveedor puede proponer un paso que debes revisar y guardar. **¿De dónde salió?** muestra el origen. En **Ajustes → Chat y ritmo** puedes cambiar entre audiencia y ficha neutra.
5. En **Cierre** puedes copiar el resumen. **Terminar y olvidar** borra el plan, el chat de Oficina y sus avisos. Las palabras guardadas expresamente en el estante, el gasto estimado y las claves se administran por separado.

**Foco** es el ritmo inicial. La voz funciona como dictado local que puedes corregir antes de pulsar Enviar. Con una clave, **Sin captura → Elegir ventana → Enviar una imagen y revisar** comparte una sola imagen para su revisión.

**Configurar pistas** cambia el ritmo a **Pistas**. Fija una meta, conecta tu clave y activa la voz o elige una ventana y confirma su envío. Solo están disponibles ventanas individuales. Cada minuto puede enviarse una imagen distinta o una transcripción nueva al proveedor, con el plan y hasta tres notas recientes. Puede haber cargos incluso cuando el modelo guarda silencio. Después de una intervención espontánea se esperan diez minutos para volver a consultar automáticamente. **¿Qué falta?** sigue disponible a petición. Los avisos vencidos impiden las consultas automáticas hasta resolverlos o posponerlos.

Los avisos aparecen dentro de Oficina con la app abierta. **Pausar** o salir de Oficina suspende los avisos. Al regresar se muestran los vencidos. **Dejar aquí** mantiene activos los avisos por hora. La sesión vive en memoria y al cerrar se pierde. Cambiar de ambiente borra el historial visible de Oficina y las observaciones, pero conserva el plan y los avisos hasta terminar la sesión. Las consultas ya enviadas pueden generar cargos.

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
