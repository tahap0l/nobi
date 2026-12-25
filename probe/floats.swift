// A window that floats on every Space and is not told to stay: "show desktop" takes it away. What Nobi's are measured by.
import AppKit
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
let win = NSPanel(contentRect: NSRect(x: 300, y: 300, width: 300, height: 120), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
win.title = "control"; win.level = .floating; win.collectionBehavior = [.canJoinAllSpaces]; win.backgroundColor = .red; win.hidesOnDeactivate = false; win.orderFrontRegardless()
app.run()
