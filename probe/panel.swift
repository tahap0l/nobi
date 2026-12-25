// How long the system takes to make its folder dialog, in a program with nothing else in it.
import AppKit
setvbuf(stdout, nil, _IOLBF, 0)
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
  for i in 1...2 {
    let from = Date(); let panel = NSOpenPanel(); print("panel \(i) made in \(Date().timeIntervalSince(from)) s")
    if i == 2 { panel.canChooseDirectories = true; panel.begin { print("answered \($0.rawValue)"); exit(0) }; print("begun after \(Date().timeIntervalSince(from)) s"); DispatchQueue.main.asyncAfter(deadline: .now() + 6) { print("frame \(panel.frame), visible \(panel.isVisible)"); panel.cancel(nil) } }
  }
}
app.run()
