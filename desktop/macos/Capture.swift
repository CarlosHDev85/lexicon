import AppKit
import ScreenCaptureKit
import CryptoKit

enum Capture {
    static func content() async throws -> SCShareableContent {
        guard CGPreflightScreenCaptureAccess() || CGRequestScreenCaptureAccess() else { throw Failure.permission }
        return try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly:true)
    }

    private static func own(_ app: SCRunningApplication) -> Bool {
        // The regular app, Office preview and test app can be open side by side.
        app.processID == getpid() || app.bundleIdentifier == Bundle.main.bundleIdentifier ||
            ["dev.lexicon.companion", "dev.lexicon.companion.office", "dev.lexicon.companion.test"].contains(app.bundleIdentifier)
    }

    private static func identity(_ display: SCDisplay) throws -> String {
        guard let uuid = CGDisplayCreateUUIDFromDisplayID(display.displayID)?.takeRetainedValue()
        else { throw Failure.unavailable }
        return CFUUIDCreateString(nil,uuid) as String
    }

    static func list(monitors: Bool) async throws -> [JSON] {
        let sources = try await content()
        if monitors {
            return try sources.displays.enumerated().map { index, display in
                ["id":display.displayID, "device":try identity(display),
                 "title":"Pantalla \(index+1) · \(display.width) × \(display.height)"]
            }
        }
        return sources.windows.compactMap { window in
            guard let app = window.owningApplication, !own(app), window.isOnScreen, window.windowLayer == 0,
                  let title = window.title, !title.isEmpty else { return nil }
            return ["id":window.windowID,"pid":app.processID,"title":app.applicationName+" · "+title]
        }
    }

    static func frame(_ args: JSON, monitor: Bool) async throws -> Any {
        guard let id = args["id"] as? UInt32 else { throw Failure.invalid }
        let sources = try await content()
        let filter: SCContentFilter
        if monitor {
            guard let display = sources.displays.first(where:{ $0.displayID == id }),
                  try identity(display) == args["device"] as? String else { throw Failure.unavailable }
            let excluded = sources.applications.filter(own)
            guard excluded.contains(where:{ $0.processID == getpid() }) else { throw Failure.exclude }
            filter = SCContentFilter(display:display, excludingApplications:excluded, exceptingWindows:[])
        } else {
            guard let window = sources.windows.first(where:{ $0.windowID == id }), window.isOnScreen,
                  let app = window.owningApplication, !own(app), app.processID == args["pid"] as? Int32
            else { throw Failure.unavailable }
            filter = SCContentFilter(desktopIndependentWindow:window)
        }
        let size = filter.contentRect.size
        guard size.width > 0, size.height > 0 else { throw Failure.unavailable }
        let scale = min(1280/size.width,960/size.height,CGFloat(filter.pointPixelScale))
        let config = SCStreamConfiguration()
        config.width = max(1,Int(size.width*scale))
        config.height = max(1,Int(size.height*scale))
        config.showsCursor = false
        let image = try await SCScreenshotManager.captureImage(contentFilter:filter, configuration:config)
        return try encode(image, previous:args["previous"] as? String)
    }

    static func encode(_ image: CGImage, previous: String?) throws -> Any {
        guard let jpeg = NSBitmapImageRep(cgImage:image).representation(using:.jpeg, properties:[.compressionFactor:0.8])
        else { throw Failure.unavailable }
        let hash = Data(SHA256.hash(data:jpeg)).base64EncodedString()
        if hash == previous { return NSNull() }
        return [hash,jpeg.base64EncodedString()]
    }
}
