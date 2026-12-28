#if TESTING
import WebKit
import AppKit

private struct Check: Error { let reason: String }

@MainActor
final class SyntheticServices {
    var jpeg = ""
    private var connected = false
    private(set) var captures = 0
    private(set) var requests: [String] = []

    func invoke(_ command: String, _ args: JSON) throws -> Any {
        switch command {
        case "saved_key": return connected
        case "configure":
            connected = false
            if args["provider"] as? String == "local" { return NSNull() }
            guard args["provider"] as? String == "openai",
                  let key = args["key"] as? String, Provider.openai.accepts(key),
                  key == "sk-office-synthetic" else { throw Failure.invalid }
            connected = true
            return ["id":"synthetic", "model":Provider.openai.model]
        case "windows":
            let source: JSON = ["title":"Pruebas locales", "id":42, "pid":1001]
            return [source]
        case "capture":
            guard args["id"] as? Int == 42, args["pid"] as? Int == 1001, !jpeg.isEmpty
            else { throw Failure.invalid }
            captures += 1
            return ["synthetic-\(captures)",jpeg]
        case "consult":
            // Validate the real request builder without sending its output anywhere.
            _ = try Provider.openai.payload(args)
            guard connected, args["id"] as? String == "synthetic",
                  let stream = args["stream"] as? JSON, let office = stream["office"] as? JSON,
                  office["goal"] as? String == "Validar el modo sin conexión",
                  office["next"] as? String == "Simular una caída de red",
                  let source = office["source"] as? String, let intent = office["intent"] as? String
            else { throw Failure.invalid }
            let request = source+"."+intent
            requests.append(request)
            if source == "window", args["jpeg"] as? String != jpeg { throw Failure.invalid }
            let chat: String
            switch request {
            case "text.question": chat = "Prueba volver a conectarte después del corte."
            case "window.review": chat = "La ventana muestra una prueba pendiente."
            case "window.observe": chat = "Terminó el bloque de pruebas. Verifica el reintento."
            default: throw Failure.invalid
            }
            let response = ["role":"review", "chat":chat, "note":"Pruebas en curso",
                            "proposal":"Restablecer la conexión y comprobar el envío"]
            let reply = try JSONSerialization.data(withJSONObject:response)
            return ["reply":String(decoding:reply,as:UTF8.self),"usd":0.0001] as JSON
        default: throw Failure.invalid
        }
    }
}

private func checkOfficeProviders() throws {
    let office: JSON = ["goal":"meta sintética", "criteria":"escribir sin voz", "progress":"",
                        "next":"probar", "recent":["una observación"], "intent":"review", "source":"both"]
    let stream: JSON = ["voices":[String](), "feature":false, "mood":"office", "office":office]
    let args: JSON = ["text":"mensaje de prueba", "stream":stream, "jpeg":"synthetic"]
    for provider in [Provider.openai, .anthropic] {
        let projectText = "{\"project\":\"juego\",\"goal\":\"realismo\"}"
        let projectData = try provider.payload(["text":projectText, "project":true])
        let projectInstructions = projectData["instructions"] as? String ?? projectData["system"] as? String
        guard projectInstructions?.contains("oclusión ambiental") == true,
              projectData[provider == .openai ? "max_output_tokens" : "max_tokens"] as? Int == 2400,
              let projectMessages = projectData[provider == .openai ? "input" : "messages"] as? [JSON],
              let projectContent = projectMessages.first?["content"] as? [JSON],
              projectContent.first?["text"] as? String == projectText
        else { throw Check(reason:"Project provider payload") }
        do {
            _ = try provider.payload(["text":projectText, "project":true, "stream":stream])
            throw Check(reason:"Project accepted a stream")
        } catch Failure.invalid {}
        let data = try provider.payload(args)
        let instructions = data["instructions"] as? String ?? (data["system"] as? [JSON])?.first?["text"] as? String
        guard instructions?.contains("office.intent") == true,
              instructions?.contains("meta sintética") == false,
              let messages = data[provider == .openai ? "input" : "messages"] as? [JSON],
              let content = messages.first?["content"] as? [JSON], content.count == 2,
              let text = content.first?["text"] as? String,
              let context = try JSONSerialization.jsonObject(with:Data(text.utf8)) as? JSON,
              context["text"] as? String == "mensaje de prueba", context["memory"] == nil,
              let sent = context["office"] as? JSON, NSDictionary(dictionary:sent).isEqual(to:office)
        else { throw Check(reason:"Office provider payload") }

        var voice = office
        voice["source"] = "voice"
        var direct = stream
        direct["office"] = voice
        _ = try provider.payload(["stream":direct, "text":"mensaje de voz"])
        let invalid: [JSON] = [
            ["mood":"mix"], ["memory":["summary":"otro ambiente"]], ["feature":true],
            ["office":voice], ["office":NSNull()],
            ["office":office.merging(["intent":"send"]) { _, new in new }],
            ["office":office.merging(["recent":[String(repeating:"🙂", count:91)]]) { _, new in new }]
        ]
        for patch in invalid {
            var bad = args
            bad["stream"] = stream.merging(patch) { _, new in new }
            do {
                _ = try provider.payload(bad)
                throw Check(reason:"Invalid Office context accepted")
            } catch Failure.invalid {}
        }
    }
}

@MainActor
func runTests(_ web: WKWebView, _ window: ChatWindow, _ services: SyntheticServices) {
    func finish(_ message: String, _ code: Int32) -> Never {
        print(message)
        let url = Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("result.txt")
        try? message.write(to:url, atomically:true, encoding:.utf8)
        exit(code)
    }
    func check(_ condition: Bool, _ reason: String) throws {
        if !condition { throw Check(reason:reason) }
    }
    func js(_ expression: String) async throws -> Bool {
        try await web.evaluateJavaScript("Boolean("+expression+")") as? Bool == true
    }
    func waitFor(_ expression: String) async throws {
        for _ in 0..<300 {
            if (try? await js(expression)) == true { return }
            try await Task.sleep(for:.milliseconds(80))
        }
        throw Check(reason:"WebKit timeout: "+expression)
    }
    func snapshot(_ name: String) async throws {
        let image = try await web.takeSnapshot(configuration:nil)
        guard let tiff = image.tiffRepresentation, let png = NSBitmapImageRep(data:tiff)?.representation(using:.png, properties:[:])
        else { throw Check(reason:"Snapshot") }
        try png.write(to:Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent(name+".png"))
    }

    Task {
        do {
            let openAI = Provider.openai
            let claude = Provider.anthropic
            try check(!openAI.accepts("sk-ant-synthetic") && claude.accepts("sk-ant-synthetic"),"Provider validation")
            let usage: JSON = ["input_tokens":1000,"output_tokens":100,"input_tokens_details":["cached_tokens":200]]
            let charge = openAI.cost(["model":openAI.model,"usage":usage])
            try check(charge == 0.000132 && openAI.cost([:]) == nil,"OpenAI usage")
            let cache: JSON = ["input_tokens":1000, "output_tokens":100,"cache_read_input_tokens":100,
                               "cache_creation_input_tokens":200,
                               "cache_creation":["ephemeral_5m_input_tokens":100,"ephemeral_1h_input_tokens":100]]
            try check(claude.cost(["model":claude.model,"usage":cache]) == 0.0001835,"Anthropic usage")
            let stream: JSON = ["text":"hola","stream":["voices":["Demo"],"mood":"mix"],"jpeg":"synthetic"]
            let payload = try openAI.payload(stream)
            let anthropic = try claude.payload(stream)
            try check(payload["store"] as? Bool == false && anthropic["system"] is [JSON],"Stream payloads")
            try checkOfficeProviders()
            let reply = openAI.result(["output":[["type":"message","content":[["text":"OK"]]]]])
            try check(reply["reply"] as? String == "OK" && reply["usd"] is NSNull,"Missing usage")
            let context = CGContext(data:nil,width:8,height:8,bitsPerComponent:8,bytesPerRow:32,
                                    space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
            let pixels = context.makeImage()!
            let frame = try Capture.encode(pixels,previous:nil) as! [String]
            try check(frame[1].hasPrefix("/9j/"),"JPEG")
            services.jpeg = frame[1]
            try check(try Capture.encode(pixels,previous:frame[0]) is NSNull,"Duplicate frame")
            print("OK · providers, billing and synthetic frames")
            try await waitFor("document.querySelector('#word')?.textContent && document.querySelector('#feed button')")
            _ = try await web.evaluateJavaScript("""
                void window.webkit.messageHandlers.lexicon
                  .postMessage({cmd:'configure', args:{provider:'openai', key:'invalid'}})
                  .catch(error=>{window.bridgeError=error.message})
                """)
            try await waitFor("window.bridgeError==='invalid'")
            try await snapshot("home")
            _ = try await js("document.querySelector('#demo').click()")
            try await waitFor("document.querySelector('#word').textContent==='regresión' && document.querySelector('#feed').textContent.includes('idempotente')")
            _ = try await js("document.querySelector('#pick').click()")
            try check(try await js("JSON.parse(localStorage.words).length===1"),"Shelf")
            _ = try await js("document.querySelector('#mic').click()")
            try check(try await js("document.querySelector('#voiceInfo').textContent.includes('macOS')"),"Voice UI")
            _ = try await js("document.querySelector('#options').close()")
            _ = try await web.evaluateJavaScript("""
              {
                const select = document.querySelector('#mode')
                select.value='project'
                select.dispatchEvent(new Event('change'))
              }
              """)
            try await waitFor("document.querySelector('#briefForm').offsetHeight && !document.querySelector('#briefForm').checkValidity()")
            try await snapshot("project")
            _ = try await js("document.querySelector('#tryProject').click()")
            try await waitFor("document.querySelectorAll('#terms li em').length===10 && document.querySelector('#terms').textContent.includes('filtrado anisotrópico')")
            try await snapshot("terms")
            _ = try await js("document.querySelector('#terms button').click()")
            try await waitFor("document.querySelector('#detail').open")
            _ = try await js("document.querySelector('#keep').click()")
            try check(try await js("JSON.parse(localStorage.words)[0].w===document.querySelector('#terms strong').textContent"),"Project shelf")
            _ = try await web.evaluateJavaScript("""
              document.querySelector('#editProject').click()
              document.querySelector('#projectGoal').value='Piel realista'
              document.querySelector('#generate').click()
              """)
            try await waitFor("document.querySelector('#terms strong').textContent==='dispersión subsuperficial'")
            let code = """
              // Keep the simulated feed independent of host wall-clock jumps.
              const wallTime = Date.now, start = wallTime(), origin = performance.now();
              Date.now = () => start + performance.now() - origin;
              const mode = document.querySelector('#mode');
              mode.value='stream';mode.dispatchEvent(new Event('change'));
              document.querySelector('#demo').click();
              """
            _ = try await web.evaluateJavaScript(code)
            try await waitFor("document.querySelector('#featured strong') && document.querySelector('[data-viewer]')")
            try await Task.sleep(for:.milliseconds(300))
            try await snapshot("stream")
            let frameBefore = window.frame
            _ = try await js("document.querySelector('#float').click()")
            try await waitFor("document.documentElement.classList.contains('floating')")
            try check(window.level == .floating && window.frame.width == 355,"Floating window")
            try await snapshot("floating")
            _ = try await js("document.querySelector('#restore').click()")
            try await waitFor("!document.documentElement.classList.contains('floating')")
            try check(window.level == .normal && window.frame == frameBefore,"Restore window")
            _ = try await js("document.querySelector('#pause').click()")
            try check(try await js("document.querySelector('#draft').disabled"),"Pause")

            _ = try await js("Date.now = wallTime")
            // Office only uses synthetic, local input. Keep the test clock within this WebView.
            func act(_ script: String) async throws {
                _ = try await web.evaluateJavaScript("""
                    (() => {
                      const el = s => document.querySelector(s)
                      const click = s => el(s).click()
                      const change = (s,v) => {
                        el(s).value = v
                        el(s).dispatchEvent(new Event('input', {bubbles:true}))
                        el(s).dispatchEvent(new Event('change', {bubbles:true}))
                      }
                      \(script)
                    })()
                    """)
            }
            try await act("""
                click('#pause')
                window.regularPost = el('#feed [data-viewer]').textContent
                change('#mood','office')
                """)
            try await waitFor("!document.querySelector('#officeBar').hidden && !document.querySelector('#officeStage').hidden")
            try check(try await js("""
                ['#chatMood','#compactMood'].every(s=>document.querySelector(s).value==='office') &&
                document.querySelector('#officePace').value==='focus' &&
                ['#mic','#screen'].every(s=>document.querySelector(s).getAttribute('aria-pressed')==='false')
                """),"Office defaults")
            try await snapshot("office-start")
            try await act("""
                click('#officeEdit')
                change('#goal','Validar el modo sin conexión')
                change('#progress','Ya funciona en línea')
                change('#next','Simular una caída de red')
                """)
            try await waitFor("document.querySelector('#officeDialog').open && !document.querySelector('#planPane').hidden")
            try await snapshot("office-plan")
            try await act("click('#savePlan')")
            try await waitFor("!document.querySelector('#officeDialog').open && document.querySelector('#officeStage').textContent.includes('Validar el modo sin conexión')")
            try await act("click('#officeAway'); click('#officeBack')")
            try await waitFor("document.querySelector('#feed').textContent.includes('Simular una caída de red')")
            try await snapshot("office")
            try await act("""
                click('#officeTimers')
                change('#taskName','Verificar el reintento')
                change('#taskWhen','1')
                click('#addTask')
                """)
            try await waitFor("document.querySelector('#officeDialog').open && document.querySelector('#timerList').textContent.includes('Verificar el reintento')")
            try check(try await js("document.querySelector('#officeDue').hidden"),"No early reminder")
            try check(try await js("!/Validar el modo|Ya funciona en línea|Simular una caída|Verificar el reintento/.test(JSON.stringify(localStorage))"),"Office data stays in memory")
            try await act("""
                click('#officeDialog .close')
                window.originalNow = Date.now
                Date.now = () => window.originalNow() + 61000
                """)
            try await waitFor("!document.querySelector('#officeDue').hidden")
            try await act("click('#officeDue')")
            try await waitFor("document.querySelector('#officeDialog').open && document.querySelector('#timerList button')?.textContent.includes('Ya quedó')")
            try await snapshot("office-due")
            try await act("""
                click('#timerList button')
                click('#officeDialog .close')
                Date.now = window.originalNow
                delete window.originalNow
                """)
            try await waitFor("document.querySelector('#officeDue').hidden && !document.querySelector('#timerList').textContent.includes('Verificar el reintento')")
            try await act("click('#pause')")
            try check(try await js("document.querySelector('#draft').disabled"),"Office pause")
            try await act("click('#pause'); change('#mood','mix')")
            try check(try await js("""
                document.querySelector('#officeBar').hidden &&
                !document.querySelector('#draft').disabled &&
                !/Simular una caída|Verificar el reintento/.test(document.querySelector('#feed').textContent)
                """),"Keep Office out of the regular stream")
            try await act("change('#mood','office')")
            try check(try await js("""
                !document.querySelector('#feed').textContent.includes(window.regularPost) &&
                document.querySelector('#featured').hidden
                """),"Keep the regular stream out of Office")
            try await act("click('#float')")
            let compactUI = """
                document.documentElement.classList.contains('floating') &&
                document.querySelector('#officeBar').offsetHeight > 0 &&
                [...document.querySelectorAll('#officeActions button,#restore')].every(b=>{
                  const r=b.getBoundingClientRect()
                  return r.width>0 && r.height>0 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
                    b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
                })
                """
            try await waitFor("innerWidth===355 && " + compactUI)
            try await snapshot("office-floating")
            window.setContentSize(NSSize(width:260,height:185))
            try await waitFor("innerWidth===260 && innerHeight===185 && " + compactUI)
            try await snapshot("office-mini")
            try await act("click('#officePlan')")
            try await waitFor("document.querySelector('#officeDialog').open && document.querySelector('#next').value==='Simular una caída de red'")
            try await act("click('#officeDialog .close'); click('#restore')")
            try await waitFor("!document.documentElement.classList.contains('floating')")
            try check(window.level == .normal && window.frame == frameBefore,"Restore from Office")

            // Exercise the entire WebKit bridge with the test-only service and an 8 × 8 JPEG.
            try await act("click('#account'); change('#provider','openai')")
            try await waitFor("!document.querySelector('#cloud').hidden && !document.querySelector('#connect').disabled")
            try await act("change('#key','sk-office-synthetic'); click('#connect')")
            try await waitFor("document.querySelector('#account').classList.contains('connected') && !document.querySelector('#connect').disabled")
            try await act("""
                el('#options').close()
                change('#draft','¿Cómo pruebo la recuperación?')
                click('#send')
                """)
            try await waitFor("document.querySelector('#feed').textContent.includes('Prueba volver a conectarte') && document.querySelector('.officeProposal')")
            try check(services.requests == ["text.question"] && services.captures == 0,"Office question without screen access")
            try check(try await js("document.querySelector('#officeNext').textContent.includes('Simular una caída de red')"),"No automatic plan edit")
            try await snapshot("office-connected")
            try await act("click('.officeProposal')")
            try await waitFor("document.querySelector('#officeDialog').open && document.querySelector('#next').value==='Restablecer la conexión y comprobar el envío'")
            try await act("click('#officeDialog .close')")
            try check(try await js("document.querySelector('#officeNext').textContent.includes('Simular una caída de red')"),"Dismiss proposed change")

            func selectTestWindow() async throws {
                try await waitFor("document.querySelector('#options').open && !document.querySelector('#connect').disabled && !document.querySelector('#choose').disabled")
                try await act("click('#choose')")
                try await waitFor("!document.querySelector('#share').hidden && document.querySelector('#windows').textContent.includes('Pruebas locales')")
                try await act("click('#share')")
            }
            try await act("click('#screen')")
            try await selectTestWindow()
            try await waitFor("document.querySelector('#feed').textContent.includes('La ventana muestra una prueba pendiente')")
            try check(try await js("document.querySelector('#screen').getAttribute('aria-pressed')==='false'"),"Focus capture is one shot")
            try check(services.captures == 1 && services.requests == ["text.question","window.review"],"One requested review")

            try await act("click('#profile'); change('#officePace','tips')")
            try check(try await js("document.querySelector('#screen').getAttribute('aria-pressed')==='false'"),"Changing pace requires explicit sharing")
            try await selectTestWindow()
            try await waitFor("document.querySelector('#screen').getAttribute('aria-pressed')==='true'")
            try check(services.captures == 1,"No periodic capture before the first interval")
            try await act("window.originalNow = Date.now; Date.now = () => window.originalNow() + 61000")
            try await waitFor("document.querySelector('#feed').textContent.includes('Terminó el bloque de pruebas')")
            try check(services.captures == 2 && services.requests == ["text.question","window.review","window.observe"],"One proactive review")
            try await act("""
                click('#profile')
                change('#officePace','focus')
                el('#options').close()
                Date.now = window.originalNow
                delete window.originalNow
                """)
            try check(try await js("document.querySelector('#screen').getAttribute('aria-pressed')==='false'"),"Returning to Focus stops sharing")
            try await act("""
                change('#draft','Luego reviso la versión móvil')
                click('#send')
                """)
            try await waitFor("document.querySelector('#feed > :last-child .officeProposal button') && document.querySelector('#officeTimers').textContent==='Avisos'")
            try await act("click('#feed > :last-child .officeProposal button'); click('#officeAway'); click('#officeBack')")
            try await waitFor("!document.querySelector('#officeDue').hidden && document.querySelector('#officeDue').textContent.includes('versión móvil')")
            try check(services.requests.count == 3,"Explicit local reminders never leave the device")
            try await act("""
                click('#officeDue')
                click('#timerList button')
                click('#planTab')
                change('#goal','Probar la vista móvil')
                click('#savePlan')
                click('#officePlan')
                """)
            try check(try await js("""
                document.querySelector('#goal').value==='Probar la vista móvil' &&
                ['#next','#progress','#criteria'].every(s=>!document.querySelector(s).value)
                """),"Changing the goal clears previous plan fields")
            finish("OK · WebKit, local demo, shelf, stream, floating chat, pause, Office plan, return, reminders, isolation, compact controls, synthetic provider and window",0)
        } catch {
            try? await snapshot("failure")
            finish("FAIL \(error)",1)
        }
    }
}
#endif
