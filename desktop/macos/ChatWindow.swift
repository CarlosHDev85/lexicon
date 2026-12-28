import AppKit

final class ChatWindow: NSWindow {
    static let normal: StyleMask = [.titled,.closable,.miniaturizable,.resizable]
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
    private var fullFrame: NSRect?
    private var chatFrame: NSRect?
    private var regions: [NSBezierPath] = []
    private var tracking: Timer?
    private var dragging: Any?

    func floating(_ enabled: Bool) throws {
        guard enabled != (fullFrame != nil) else { return }
        guard !styleMask.contains(.fullScreen) else { throw Failure.unavailable }
        if enabled {
            fullFrame = frame
            styleMask = [.borderless]
            level = .floating
            collectionBehavior = [.canJoinAllSpaces,.fullScreenAuxiliary]
            hasShadow = false
            contentMinSize = NSSize(width:260,height:185)
            let initial = NSRect(x:frame.minX,y:frame.maxY-310,width:355,height:310)
            restore(chatFrame ?? initial)
            // Mouse location is in screen points. No global event tap or Accessibility permission.
            tracking = Timer.scheduledTimer(withTimeInterval:1.0/30, repeats:true) { [weak self] _ in
                MainActor.assumeIsolated { self?.updateHitTest() }
            }
        } else if let original = fullFrame {
            tracking?.invalidate()
            tracking = nil
            regions = []
            ignoresMouseEvents = false
            chatFrame = frame
            fullFrame = nil
            styleMask = Self.normal
            level = .normal
            collectionBehavior = []
            hasShadow = true
            contentMinSize = NSSize(width:340,height:530)
            restore(original)
        }
        makeKeyAndOrderFront(nil)
    }

    private func restore(_ target: NSRect) {
        let display = NSScreen.screens.first { $0.visibleFrame.intersects(target) } ?? .main
        setFrame(constrainFrameRect(target, to:display), display:true)
    }

    func updateRegions(_ areas: [[CGFloat]]) {
        guard fullFrame != nil else { return }
        let scale = backingScaleFactor
        regions = areas.compactMap { area in
            guard area.count == 7 else { return nil }
            let a = area.map { $0/scale }
            let rect = NSRect(x:a[0], y:a[5], width:a[2]-a[0], height:a[6]-a[5])
            return NSBezierPath(roundedRect:rect, xRadius:a[4]/2, yRadius:a[4]/2)
        }
        updateHitTest()
    }

    private func updateHitTest() {
        guard fullFrame != nil, !regions.isEmpty, NSEvent.pressedMouseButtons == 0 else { return }
        let p = NSEvent.mouseLocation
        let local = NSPoint(x:p.x-frame.minX, y:frame.maxY-p.y)
        let ignore = !regions.contains { $0.contains(local) }
        if ignoresMouseEvents != ignore { ignoresMouseEvents = ignore }
    }

    func drag(resize: Bool) {
        guard fullFrame != nil, NSEvent.pressedMouseButtons & 1 != 0, dragging == nil else { return }
        let p = NSEvent.mouseLocation, original = frame
        dragging = NSEvent.addLocalMonitorForEvents(matching:[.leftMouseDragged,.leftMouseUp]) { [weak self] event in
            guard let self else { return event }
            if event.type == .leftMouseUp {
                if let dragging = self.dragging { NSEvent.removeMonitor(dragging) }
                self.dragging = nil
                return event
            }
            let dx = NSEvent.mouseLocation.x-p.x, dy = NSEvent.mouseLocation.y-p.y
            if resize {
                let height = max(self.contentMinSize.height,original.height-dy)
                self.setFrame(NSRect(x:original.minX, y:original.maxY-height,
                                     width:max(self.contentMinSize.width,original.width+dx), height:height), display:true)
            } else {
                self.setFrameOrigin(NSPoint(x:original.minX+dx,y:original.minY+dy))
            }
            return nil
        }
    }
}
