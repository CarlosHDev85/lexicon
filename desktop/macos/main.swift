import AppKit
import WebKit

@MainActor
final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    #if TESTING
    private let services = SyntheticServices()
    #else
    private let accounts = Accounts()
    #endif
    private let voice = Voice()
    private let home = Bundle.main.resourceURL!.appendingPathComponent("web/index.html")
    private let name = Bundle.main.object(forInfoDictionaryKey:"CFBundleName") as? String ?? "LexiCon"
    private var reminderCount = 0
    private var window: ChatWindow!
    private var web: WKWebView!

    func applicationDidFinishLaunching(_ notification: Notification) {
        installMenu()
        let config = WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(self, contentWorld:.page, name:"lexicon")
        #if TESTING
        config.websiteDataStore = .nonPersistent()
        #endif
        web = WKWebView(frame:.zero, configuration:config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.setValue(false, forKey:"drawsBackground")
        web.underPageBackgroundColor = .clear
        voice.report = { [weak self] detail in
            self?.web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('lexicon-speech',{detail}))",
                                          arguments:["detail":detail], in:nil, in:.page, completionHandler:nil)
        }
        let height = min(780,(NSScreen.main?.visibleFrame.height ?? 820)-40)
        window = ChatWindow(contentRect:NSRect(x:0,y:0,width:440,height:height),
                            styleMask:ChatWindow.normal,backing:.buffered,defer:false)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.appearance = NSAppearance(named:.darkAqua)
        window.title = name
        window.isOpaque = false
        window.backgroundColor = .clear
        window.contentMinSize = NSSize(width:340,height:530)
        window.contentView = web
        window.center()
        #if TESTING
        window.orderBack(nil)
        #else
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        #endif
        web.loadFileURL(home,allowingReadAccessTo:home.deletingLastPathComponent())
        #if TESTING
        runTests(web,window,services)
        #endif
    }

    private func installMenu() {
        let bar = NSMenu()
        func menu(_ name: String) -> NSMenu {
            let item = bar.addItem(withTitle:name,action:nil,keyEquivalent:"")
            let menu = NSMenu(title:name)
            item.submenu = menu
            return menu
        }
        let app = menu(name)
        app.addItem(withTitle:"Ocultar "+name,action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:"Salir de "+name,action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let edit = menu("Edición")
        for (label,action,key) in [("Deshacer","undo:","z"),("Rehacer","redo:","Z"),("Cortar","cut:","x"),
                                   ("Copiar","copy:","c"),("Pegar","paste:","v"),("Seleccionar todo","selectAll:","a")] {
            edit.addItem(withTitle:label,action:Selector(action),keyEquivalent:key)
        }
        let view = menu("Ventana")
        view.addItem(withTitle:"Minimizar",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        view.addItem(withTitle:"Cerrar",action:#selector(close),keyEquivalent:"w").target = self
        NSApp.mainMenu = bar
    }

    private func confirmExit() -> Bool {
        guard reminderCount > 0 else { return true }
        let alert = NSAlert()
        alert.messageText = "¿Cerrar "+name+" y perder los avisos de Oficina?"
        alert.informativeText = reminderCount == 1 ? "Queda un aviso pendiente. Solo funciona mientras la aplicación está abierta." :
            "Quedan \(reminderCount) avisos pendientes. Solo funcionan mientras la aplicación está abierta."
        alert.addButton(withTitle:"Seguir trabajando")
        alert.addButton(withTitle:"Cerrar y borrar")
        guard alert.runModal() == .alertSecondButtonReturn else { return false }
        reminderCount = 0
        return true
    }

    @objc func close() { if confirmExit() { window.close() } }
    func windowShouldClose(_ sender: NSWindow) -> Bool { confirmExit() }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        confirmExit() ? .terminateNow : .terminateCancel
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { voice.stop() }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let local = action.request.url?.standardizedFileURL == home.standardizedFileURL
        decisionHandler(local && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle:"Cancelar")
        alert.addButton(withTitle:"Borrar")
        alert.beginSheetModal(for:window) { result in completionHandler(result == .alertSecondButtonReturn) }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        reminderCount = 0
        voice.stop()
        NSApp.terminate(nil)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.webView === web, web.url?.standardizedFileURL == home.standardizedFileURL,
              let body = message.body as? JSON, let cmd = body["cmd"] as? String, let args = body["args"] as? JSON
        else { replyHandler(nil,"invalid"); return }
        Task {
            do { replyHandler(try await invoke(cmd,args),nil) }
            catch { replyHandler(nil,(error as? Failure)?.rawValue ?? "unavailable") }
        }
    }

    private func invoke(_ command: String, _ args: JSON) async throws -> Any {
        switch command {
        case "office_reminders":
            guard let count = args["count"] as? Int, count >= 0 else { throw Failure.invalid }
            reminderCount = count
        case "floating": try window.floating(args["enabled"] as? Bool == true)
        case "drag": window.drag(resize:args["resize"] as? Bool == true)
        case "chat_region":
            guard let areas = args["areas"] as? [[NSNumber]] else { throw Failure.invalid }
            window.updateRegions(areas.map { $0.map { CGFloat($0.doubleValue) } })
        #if TESTING
        // Never allow a test to fall through to real credentials, network or device sources.
        default: return try services.invoke(command,args)
        #else
        case "saved_key","configure","forget_key": return try await accounts.manage(command,args)
        case "consult": return try await accounts.consult(args)
        case "windows","monitors": return try await Capture.list(monitors:command == "monitors")
        case "capture","capture_monitor": return try await Capture.frame(args,monitor:command == "capture_monitor")
        case "start_voice":
            guard let id = args["session"] as? Int else { throw Failure.invalid }
            try await voice.start(id)
        case "stop_voice": voice.stop(args["session"] as? Int)
        default: throw Failure.invalid
        #endif
        }
        return NSNull()
    }
}

MainActor.assumeIsolated {
    let application = NSApplication.shared
    let delegate = App()
    application.setActivationPolicy(.regular)
    application.delegate = delegate
    withExtendedLifetime(delegate) { application.run() }
}
