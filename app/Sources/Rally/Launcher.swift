import AppKit
import Carbon.HIToolbox
import WebKit

/// Takes keys without making Rally the active app: what you were in stays in front, and gets the keys back on close.
final class LauncherPanel: NSPanel {
    var onClose: (() -> Void)?
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
    // the app is not the active one, so its Edit menu is not asked: the box's editing keys are sent from here.
    // ⌘Q and ⌘W pressed here were meant for the box in front of you, not for Rally.
    override func performKeyEquivalent(with e: NSEvent) -> Bool {
        let mods = e.modifierFlags.intersection([.command, .shift, .option, .control])
        let key = (e.charactersIgnoringModifiers ?? "").lowercased()
        var action: Selector?
        if mods == .command {
            switch key {
            case "x": action = #selector(NSText.cut(_:))
            case "c": action = #selector(NSText.copy(_:))
            case "v": action = #selector(NSText.paste(_:))
            case "a": action = #selector(NSText.selectAll(_:))
            case "z": action = Selector(("undo:"))
            case "q", "w": onClose?(); return true
            default: break
            }
        } else if mods == [.command, .shift], key == "z" { action = Selector(("redo:")) }
        if let action, NSApp.sendAction(action, to: nil, from: self) { return true }
        return super.performKeyEquivalent(with: e)
    }
}

/// A button in a window that is not key answers the first click.
final class FirstClickWebView: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

/// The launcher (lib/launcher/): a box in the middle of the screen from any app, and the lines at the corner that say
/// what became of each request. Neither brings the board forward.
final class Launcher: NSObject, WKScriptMessageHandler, WKNavigationDelegate, NSWindowDelegate {
    unowned let app: AppDelegate
    private let box: LauncherPanel
    private let toast: LauncherPanel
    private(set) var boxWeb: WKWebView!
    private(set) var toastWeb: WKWebView!
    private var ready = Set<String>()
    private var waiting: [String: [String]] = [:]     // scripts for a page still loading
    private var pages: [String: URL] = [:]
    private var boxTop: CGFloat = 0
    private var screen: NSScreen?
    private var light = false
    private var indexing = false
    private let queue = DispatchQueue(label: "rally.launcher", attributes: .concurrent)   // 取り消す must not wait behind a choosing
    static let boxWidth: CGFloat = 680
    static let toastWidth: CGFloat = 360

    var boxShown: Bool { box.isVisible }
    var toastShown: Bool { toast.isVisible }

    init(app: AppDelegate) {
        self.app = app
        box = Launcher.panel(width: Launcher.boxWidth, height: 64)
        toast = Launcher.panel(width: Launcher.toastWidth, height: 52)
        super.init()
        boxWeb = web(in: box, page: "launcher.html", of: "box")
        toastWeb = web(in: toast, page: "toast.html", of: "toast")
        box.delegate = self
        box.onClose = { [weak self] in self?.hide() }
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

    private func web(in panel: NSPanel, page: String, of: String) -> WKWebView {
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
            let url = URL(fileURLWithPath: r + "/" + page)
            pages[of] = url
            w.loadFileURL(url, allowingReadAccessTo: url)
        }
        if app.selftestHidden { panel.alphaValue = 0; panel.ignoresMouseEvents = true }
        return w
    }

    func webView(_ w: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(pages.values.contains { $0.path == action.request.url?.path } && action.request.url?.isFileURL == true ? .allow : .cancel)
    }

    private func run(_ of: String, _ js: String) {
        guard ready.contains(of) else { waiting[of, default: []].append(js); return }
        (of == "box" ? boxWeb : toastWeb).evaluateJavaScript(js) { [weak self] _, err in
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

    func toggle() { if box.isVisible { hide() } else { show() } }

    func show() {
        let mouse = NSEvent.mouseLocation
        screen = NSScreen.screens.first { NSMouseInRect(mouse, $0.frame, false) } ?? NSScreen.main
        withTheme { [weak self] in
            guard let self, let v = self.screen?.visibleFrame else { return }
            self.boxTop = v.maxY - (v.height * 0.22).rounded()
            let h = self.box.frame.height
            self.box.setFrame(NSRect(x: (v.midX - Launcher.boxWidth / 2).rounded(), y: self.boxTop - h, width: Launcher.boxWidth, height: h), display: true)
            self.run("box", "bxShow(\(self.light))")
            self.box.orderFrontRegardless()
            // the selftest never takes your keys
            if !self.app.selftestHidden { self.box.makeKey() }
            self.box.makeFirstResponder(self.boxWeb)
        }
        refresh()
    }

    /// The app that was in front never stopped being the active one: ordering the box out gives it its keys back.
    func hide() { box.orderOut(nil) }

    func windowDidResignKey(_ notification: Notification) {
        if !app.selftesting { hide() }                 // a click elsewhere closes it, as Spotlight does
    }

    /// The entries the box searches (lib/recall.js): the last ones at once, then built again in the background.
    func refresh(cachedFirst: Bool = false) {
        if indexing { return }
        indexing = true
        queue.async {
            for args in (cachedFirst ? [["route", "--index", "--cached"], ["route", "--index"]] : [["route", "--index"]]) {
                let (out, code) = self.app.runNode(args, timeout: 120)
                guard code == 0, let obj = (try? JSONSerialization.jsonObject(with: Data(out.utf8))) as? [String: Any], let items = obj["items"] as? [Any] else { continue }
                let js = "bxItems(\(Launcher.json(items)))"
                DispatchQueue.main.async { self.run("box", js) }
            }
            DispatchQueue.main.async { self.indexing = false }
        }
    }

    private func size(of: String, height: CGFloat) {
        if of == "box" {
            guard height > 0 else { return }
            box.setFrame(NSRect(x: box.frame.minX, y: boxTop - height, width: Launcher.boxWidth, height: height), display: true)
            box.invalidateShadow()
            return
        }
        if height <= 0 { toast.orderOut(nil); return }
        guard let v = (screen ?? NSScreen.main)?.visibleFrame else { return }
        toast.setFrame(NSRect(x: v.maxX - Launcher.toastWidth - 16, y: v.minY + 16, width: Launcher.toastWidth, height: height), display: true)
        toast.invalidateShadow()
        if !toast.isVisible { toast.orderFrontRegardless() }
    }

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        // only the launcher's own two pages
        guard message.frameInfo.isMainFrame, pages.values.contains(where: { $0.path == message.webView?.url?.path }) else { return }
        let text = (body["text"] as? String) ?? ""
        switch type {
        case "ready":
            guard let of = body["of"] as? String else { return }
            ready.insert(of)
            let js = waiting.removeValue(forKey: of) ?? []
            js.forEach { run(of, $0) }
        case "size":
            size(of: (body["of"] as? String) ?? "", height: CGFloat((body["h"] as? Double) ?? 0))
        case "close":
            hide()
        case "submit":
            hide()
            app.logLine(["ev": "launcher", "picked": body["to"] is [String: Any], "chars": text.count])
            withTheme { [weak self] in
                guard let self else { return }
                self.run("toast", "tsTheme(\(self.light));tsSubmit(\(Launcher.json(["text": text, "to": body["to"] ?? NSNull()])))")
            }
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
                DispatchQueue.main.async { self.run("toast", "tsAnswer(\(Launcher.json(obj)))") }
            }
        case "back":
            run("box", "bxRestore(\(Launcher.json(text)))")
            show()
        case "draft":
            run("box", "bxRestore(\(Launcher.json(text)))")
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

/// The launcher's global key: ⌥⇧Space, or what was set on the board's key settings.
/// (⌘Space is Spotlight, ⌥⌘Space Finder's, ⌃Space and ⌃⌥Space switch input sources; ⌥Space is what Raycast and
/// ChatGPT ship with.)
struct LauncherKey: Equatable {
    var code: Int
    var mods: Int
    static let standard = LauncherKey(code: kVK_Space, mods: optionKey | shiftKey)

    /// The page's KeyboardEvent.code → the virtual key code. What is not here cannot be chosen.
    static let codes: [String: Int] = {
        var m: [String: Int] = ["Space": kVK_Space, "Semicolon": kVK_ANSI_Semicolon, "Quote": kVK_ANSI_Quote, "Comma": kVK_ANSI_Comma,
                                "Period": kVK_ANSI_Period, "Slash": kVK_ANSI_Slash, "Backslash": kVK_ANSI_Backslash, "Minus": kVK_ANSI_Minus,
                                "Equal": kVK_ANSI_Equal, "BracketLeft": kVK_ANSI_LeftBracket, "BracketRight": kVK_ANSI_RightBracket, "Backquote": kVK_ANSI_Grave]
        let letters = [kVK_ANSI_A, kVK_ANSI_B, kVK_ANSI_C, kVK_ANSI_D, kVK_ANSI_E, kVK_ANSI_F, kVK_ANSI_G, kVK_ANSI_H, kVK_ANSI_I, kVK_ANSI_J, kVK_ANSI_K, kVK_ANSI_L, kVK_ANSI_M,
                       kVK_ANSI_N, kVK_ANSI_O, kVK_ANSI_P, kVK_ANSI_Q, kVK_ANSI_R, kVK_ANSI_S, kVK_ANSI_T, kVK_ANSI_U, kVK_ANSI_V, kVK_ANSI_W, kVK_ANSI_X, kVK_ANSI_Y, kVK_ANSI_Z]
        for (i, c) in "ABCDEFGHIJKLMNOPQRSTUVWXYZ".enumerated() { m["Key\(c)"] = letters[i] }
        for (i, k) in [kVK_ANSI_0, kVK_ANSI_1, kVK_ANSI_2, kVK_ANSI_3, kVK_ANSI_4, kVK_ANSI_5, kVK_ANSI_6, kVK_ANSI_7, kVK_ANSI_8, kVK_ANSI_9].enumerated() { m["Digit\(i)"] = k }
        for (i, k) in [kVK_F1, kVK_F2, kVK_F3, kVK_F4, kVK_F5, kVK_F6, kVK_F7, kVK_F8, kVK_F9, kVK_F10, kVK_F11, kVK_F12].enumerated() { m["F\(i + 1)"] = k }
        return m
    }()

    var label: String {
        var s = ""
        if mods & controlKey != 0 { s += "⌃" }
        if mods & optionKey != 0 { s += "⌥" }
        if mods & shiftKey != 0 { s += "⇧" }
        if mods & cmdKey != 0 { s += "⌘" }
        let name = LauncherKey.codes.first { $0.value == code }?.key ?? "?"
        return s + name.replacingOccurrences(of: "Key", with: "").replacingOccurrences(of: "Digit", with: "")
    }

    static var saved: LauncherKey {
        if let v = UserDefaults.standard.array(forKey: "launcherKey") as? [Int], v.count == 2 { return LauncherKey(code: v[0], mods: v[1]) }
        return standard
    }
}

extension AppDelegate {
    /// Registers the launcher's key in place of the one held. false: the system or another app has it, and the old
    /// one stays.
    @discardableResult
    func registerLauncherKey(_ key: LauncherKey) -> Bool {
        if let r = launcherHotKey { UnregisterEventHotKey(r); launcherHotKey = nil }
        let id = EventHotKeyID(signature: OSType(0x414B_4E42), id: 2)
        let status = RegisterEventHotKey(UInt32(key.code), UInt32(key.mods), id, GetApplicationEventTarget(), OptionBits(kEventHotKeyExclusive), &launcherHotKey)
        if status != noErr {
            logLine(["ev": "launcher-hotkey-failed", "key": key.label, "status": Int(status)])
            if key != launcherKey { registerLauncherKey(launcherKey) }
            return false
        }
        launcherKey = key
        return true
    }

    /// The key settings on the board: {} asks, {code, alt, shift, ctrl, meta} sets, {reset} goes back to ⌥⇧Space.
    func setLauncherKey(_ body: [String: Any]) {
        var error = ""
        var key: LauncherKey?
        if (body["reset"] as? Bool) == true { key = .standard }
        else if let code = body["code"] as? String {
            var mods = 0
            if (body["ctrl"] as? Bool) == true { mods |= controlKey }
            if (body["alt"] as? Bool) == true { mods |= optionKey }
            if (body["shift"] as? Bool) == true { mods |= shiftKey }
            if (body["meta"] as? Bool) == true { mods |= cmdKey }
            if let k = LauncherKey.codes[code], mods & (controlKey | optionKey | cmdKey) != 0 { key = LauncherKey(code: k, mods: mods) }
            else { error = L("⌘・⌥・⌃ のどれかと一緒に押してください", "Press it together with ⌘, ⌥ or ⌃") }
        }
        if let k = key {
            // ⌥⌘K shows the board; ⌘Space and ⌥⌘Space are the system's
            let taken = [LauncherKey(code: kVK_ANSI_K, mods: optionKey | cmdKey), LauncherKey(code: kVK_Space, mods: cmdKey), LauncherKey(code: kVK_Space, mods: optionKey | cmdKey)]
            if taken.contains(k) || (!selftesting && !registerLauncherKey(k)) {
                error = L("\(k.label) はほかで使われています", "\(k.label) is already in use")
            } else {
                launcherKey = k
                if !selftesting { UserDefaults.standard.set([k.code, k.mods], forKey: "launcherKey") }
            }
        }
        let reply: [String: Any] = ["label": launcherKey.label, "standard": launcherKey == .standard, "error": error]
        if let d = try? JSONSerialization.data(withJSONObject: reply), let s = String(data: d, encoding: .utf8) { call("window.__kanban.launcherKey(\(s))") }
    }
}
