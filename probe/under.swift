// under.ps1 for macOS: a window over the whole desktop that writes down every press it hears, on its title bar, too.
import AppKit
let log = "under.log"
func say(_ what: String) { let h = FileHandle(forWritingAtPath: log)!; h.seekToEndOfFile(); h.write((what + "\n").data(using: .utf8)!); h.closeFile() }
let app = NSApplication.shared; app.setActivationPolicy(.regular)
let v = NSScreen.screens[0].visibleFrame
let win = NSWindow(contentRect: v, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
win.title = "browser"; win.backgroundColor = NSColor(white: 0.96, alpha: 1); win.setFrame(v, display: true)
NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown]) { e in let p = NSEvent.mouseLocation; say("press at \(Int(p.x)),\(Int(NSScreen.screens[0].frame.height - p.y))"); return nil }
Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { _ in if FileManager.default.fileExists(atPath: "under.stop") { exit(0) } }
FileManager.default.createFile(atPath: log, contents: nil)
win.makeKeyAndOrderFront(nil); app.activate(ignoringOtherApps: true)
DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { say("up \(win.frame) front \(NSWorkspace.shared.frontmostApplication?.localizedName ?? "?")") }
app.run()
