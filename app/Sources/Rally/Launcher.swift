import AppKit
import WebKit

/// Takes a click without making Rally the active app: what you were in stays in front.
final class LauncherPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
}

/// A button in a window that is not key answers the first click.
final class FirstClickWebView: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

/// The lines at the corner of the screen (lib/launcher/) that say what became of each request written in ⌘K.
/// They do not bring the board forward.
final class Launcher: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    unowned let app: AppDelegate
    private let toast: LauncherPanel
    private(set) var toastWeb: WKWebView!
    private var ready = false
    private var waiting: [String] = []                // scripts for the page while it is still loading
    private var page: URL?
    private var screen: NSScreen?
    private var light = false
    private let queue = DispatchQueue(label: "rally.launcher", attributes: .concurrent)   // 取り消す must not wait behind a choosing
    static let toastWidth: CGFloat = 360

    var toastShown: Bool { toast.isVisible }

    init(app: AppDelegate) {
        self.app = app
        toast = Launcher.panel(width: Launcher.toastWidth, height: 52)
        super.init()
        toastWeb = web(in: toast)
        toast.level = .statusBar
        toast.becomesKeyOnlyIfNeeded = true
    }

    private static func panel(width: CGFloat, height: CGFloat) -> LauncherPanel {
        let p = LauncherPanel(contentRect: NSRect(x: 0, y: 0, width: width, height: height),
                              styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        p.isFloatingPanel = true
        p.level = .floating
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        p.hidesOnDeactivate = false
        p.canHide = false
        p.isReleasedWhenClosed = false
        p.isOpaque = false
        p.backgroundColor = .clear
        p.hasShadow = true
        p.animationBehavior = .none
        return p
    }

    private func web(in panel: NSPanel) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        if app.selftesting {
            cfg.websiteDataStore = .nonPersistent()
            for k in ["hiddenPageDOMTimerThrottlingEnabled", "hiddenPageDOMTimerThrottlingAutoIncreases", "pageVisibilityBasedProcessSuppressionEnabled"]
            where cfg.preferences.responds(to: NSSelectorFromString("_set" + k.prefix(1).uppercased() + k.dropFirst() + ":")) { cfg.preferences.setValue(false, forKey: k) }
        }
        cfg.userContentController.add(self, name: "launcher")
        cfg.userContentController.addUserScript(WKUserScript(source: "try{localStorage.setItem('lang','\(Lang.current)')}catch(e){}", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let w = FirstClickWebView(frame: panel.contentView!.bounds, configuration: cfg)
        w.autoresizingMask = [.width, .height]
        w.setValue(false, forKey: "drawsBackground")
        w.navigationDelegate = self
        panel.contentView!.addSubview(w)
        if let r = Bundle.main.resourcePath {
            let url = URL(fileURLWithPath: r + "/toast.html")
            page = url
            w.loadFileURL(url, allowingReadAccessTo: url)
        }
        if app.selftestHidden { panel.alphaValue = 0; panel.ignoresMouseEvents = true }
        return w
    }

    func webView(_ w: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(page?.path == action.request.url?.path && action.request.url?.isFileURL == true ? .allow : .cancel)
    }

    private func run(_ js: String) {
        guard ready else { waiting.append(js); return }
        toastWeb.evaluateJavaScript(js) { [weak self] _, err in
            if let err { self?.app.logLine(["ev": "launcher-call-failed", "js": String(js.prefix(40)), "err": String(describing: err).prefix(200).description]) }
        }
    }

    private static func json(_ v: Any) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: v, options: [.fragmentsAllowed]), let s = String(data: d, encoding: .utf8) else { return "null" }
        return s
    }

    /// The board's light or dark, so the launcher is the same.
    private func withTheme(_ then: @escaping () -> Void) {
        app.web.evaluateJavaScript("document.body.classList.contains('light')") { [weak self] v, _ in
            guard let self else { return }
            self.light = (v as? Bool) ?? self.light
            then()
        }
    }

    /// A request written in ⌘K: it is chosen, shown at the corner and sent from there.
    func submit(_ text: String) {
        screen = app.web.window?.screen ?? NSScreen.main
        app.logLine(["ev": "launcher", "chars": text.count])
        withTheme { [weak self] in
            guard let self else { return }
            self.run("tsTheme(\(self.light));tsSubmit(\(Launcher.json(["text": text, "to": NSNull()])))")
        }
    }

    private func size(height: CGFloat) {
        if height <= 0 { toast.orderOut(nil); return }
        guard let v = (screen ?? NSScreen.main)?.visibleFrame else { return }
        toast.setFrame(NSRect(x: v.maxX - Launcher.toastWidth - 16, y: v.minY + 16, width: Launcher.toastWidth, height: height), display: true)
        toast.invalidateShadow()
        if !toast.isVisible { toast.orderFrontRegardless() }
    }

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        // only the launcher's own page
        guard message.frameInfo.isMainFrame, message.webView?.url?.path == page?.path else { return }
        let text = (body["text"] as? String) ?? ""
        switch type {
        case "ready":
            ready = true
            let js = waiting
            waiting = []
            js.forEach { run($0) }
        case "size":
            size(height: CGFloat((body["h"] as? Double) ?? 0))
        case "route":
            // lib/route.js: choose (or check the session you picked), send what was chosen, take it back
            let op = (body["op"] as? String) ?? "", token = (body["token"] as? String) ?? ""
            var args = ["route"]
            switch op {
            case "decide": args += ["--text", text]
            case "pick": args += ["--text", text, "--to", (body["to"] as? String) ?? ""]
            case "go": args += ["--go", "--key", (body["key"] as? String) ?? ""]
            case "cancel": args += ["--cancel", "--key", (body["key"] as? String) ?? ""]
            default: return
            }
            queue.async {
                let (out, _) = self.app.runNode(args, timeout: 120)
                var obj = ((try? JSONSerialization.jsonObject(with: Data(out.utf8))) as? [String: Any]) ?? ["ok": false, "error": String(out.prefix(300))]
                obj["op"] = op
                obj["token"] = token
                DispatchQueue.main.async { self.run("tsAnswer(\(Launcher.json(obj)))") }
            }
        case "back":
            // 取り消す: the board comes forward with ⌘K open on the words
            if !app.selftesting { app.showBoard() }
            app.call("paletteRestore(\(Launcher.json(text)),true)")
        case "draft":
            app.call("paletteRestore(\(Launcher.json(text)),false)")
        case "sent":
            // the card shows up on the board a moment after the send
            for s in [1.2, 5.0] { DispatchQueue.main.asyncAfter(deadline: .now() + s) { self.app.call("void(load&&load())") } }
        case "open":
            app.showBoard()
            app.call("openRouted(\(Launcher.json(["session": (body["session"] as? String) ?? "", "short": (body["short"] as? String) ?? ""])))")
        default:
            break
        }
    }
}

