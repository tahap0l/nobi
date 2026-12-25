// win.ps1 and hand.ps1 for macOS: one command a line, one line of JSON. Places in points from the top left.
import AppKit
setvbuf(stdout, nil, _IOLBF, 0)
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let source = CGEventSource(stateID: .hidSystemState)
var at = CGPoint(x: 600, y: 400), down = false, command = false
func post(_ type: CGEventType, _ button: CGMouseButton = .left, _ clicks: Int64 = 1) {
  let e = CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: at, mouseButton: button)!
  e.setIntegerValueField(.mouseEventClickState, value: clicks); if command { e.flags = .maskCommand }
  e.post(tap: .cghidEventTap)
}
func key(_ code: CGKeyCode, _ on: Bool) { let e = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: on)!; if code == 55 { command = on; e.flags = on ? .maskCommand : [] }; e.post(tap: .cghidEventTap) }
/// The page counts in pixels, the system in points.
let k = Double(NSScreen.screens[0].backingScaleFactor)
func high() -> CGFloat { NSScreen.screens[0].frame.height }
func all(_ screenOnly: Bool = true) -> [[String: Any]] { (CGWindowListCopyWindowInfo(screenOnly ? [.optionOnScreenOnly] : [.optionAll], kCGNullWindowID) as? [[String: Any]]) ?? [] }
func rect(_ w: [String: Any]) -> CGRect { CGRect(dictionaryRepresentation: w[kCGWindowBounds as String] as! CFDictionary) ?? .zero }
func whose(_ w: [String: Any]) -> String { let r = rect(w); return "\(w[kCGWindowOwnerName as String] ?? "?") [\(w[kCGWindowName as String] ?? "")] layer \(w[kCGWindowLayer as String] ?? 0) \(Int(r.minX)),\(Int(r.minY)),\(Int(r.width)),\(Int(r.height))" }
func under(_ x: Double, _ y: Double) -> String {
  let n = NSWindow.windowNumber(at: NSPoint(x: x, y: high() - y), belowWindowWithWindowNumber: 0)
  if let w = all().first(where: { ($0[kCGWindowNumber as String] as? Int) == n }) { return whose(w) }
  return n == 0 ? "nobody" : "window \(n)"
}
func answer(_ a: [String]) -> Any {
  switch a[0] {
  case "move": at = CGPoint(x: Double(a[1])! / k, y: Double(a[2])! / k); post(down ? .leftMouseDragged : .mouseMoved); return true
  case "click":
    if a.count > 1 { post(.rightMouseDown, .right); usleep(60_000); post(.rightMouseUp, .right) } else { post(.leftMouseDown); usleep(60_000); post(.leftMouseUp) }
    return true
  case "press": down = a[1] == "down"; post(down ? .leftMouseDown : .leftMouseUp); return true
  case "keys": key(53, true); usleep(50_000); key(53, false); return true
  case "hold": key(55, a[2] == "down"); return true
  case "wheel": CGEvent(scrollWheelEvent2Source: source, units: .line, wheelCount: 1, wheel1: Int32(a[1])! / 40, wheel2: 0, wheel3: 0)!.post(tap: .cghidEventTap); return true
  case "screen": let s = NSScreen.screens[0], v = s.visibleFrame; return [s.frame.width * k, s.frame.height * k, s.frame.width * k, (s.frame.height - v.minY) * k, (s.frame.height - v.maxY) * k, k]
  case "list":
    let pid = Int(a[1])!
    return all().filter { ($0[kCGWindowOwnerPID as String] as? Int) == pid }.map { w -> [String: Any] in let r = rect(w); return ["title": (w[kCGWindowName as String] as? String) ?? "", "layer": w[kCGWindowLayer as String] ?? 0, "alpha": w[kCGWindowAlpha as String] ?? 1, "rect": [r.minX * k, r.minY * k, r.width * k, r.height * k], "client": [0, 0, r.width * k, r.height * k]] }
  case "desk":
    var said: [String] = []
    for p in NSWorkspace.shared.runningApplications where p.activationPolicy == .regular && !p.isHidden && p.processIdentifier != Int32(a[1])! { said.append(p.localizedName ?? "?"); p.hide() }
    usleep(900_000); return said.joined(separator: " | ") + " || left: " + all().filter { ($0[kCGWindowLayer as String] as? Int) ?? 0 == 0 && rect($0).width > 40 }.map(whose).joined(separator: " | ")
  case "at": return under(Double(a[1])! / k, Double(a[2])! / k)
  case "everything": return all().map(whose)
  case "less": return NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
  case "trusted": return [AXIsProcessTrusted(), CGPreflightPostEventAccess(), CGPreflightScreenCaptureAccess()]
  // The picture that "screencapture" has made, as characters: how light it is there.
  case "see":
    guard let image = NSImage(contentsOfFile: a[1]), let bits = image.representations.first as? NSBitmapImageRep else { return "no picture" }
    let cols = Int(a[2])!, rows = Int(a[3])!; let light = Array(" .:-=+*#%@")
    return (0..<rows).map { r in String((0..<cols).map { c -> Character in
      guard let p = bits.colorAt(x: (2 * c + 1) * bits.pixelsWide / (2 * cols), y: (2 * r + 1) * bits.pixelsHigh / (2 * rows))?.usingColorSpace(.sRGB) else { return "?" }
      return light[min(9, Int((0.3 * p.redComponent + 0.59 * p.greenComponent + 0.11 * p.blueComponent) * 10))] }) }
  default: return "unknown"
  }
}
while let line = readLine() {
  let a = line.split(separator: " ").map(String.init); if a.isEmpty { continue }
  RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.001))
  let data = try! JSONSerialization.data(withJSONObject: answer(a), options: [.fragmentsAllowed]); print(String(data: data, encoding: .utf8)!)
}
