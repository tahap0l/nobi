import AppKit
// What the system draws for an app with this icon, at the sizes Finder uses.
func png(_ image: NSImage, _ size: Int) -> Data {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  image.draw(in: NSRect(x: 0, y: 0, width: size, height: size))
  NSGraphicsContext.restoreGraphicsState()
  return rep.representation(using: .png, properties: [:])!
}
for name in ["Old", "New"] {
  let image = NSWorkspace.shared.icon(forFile: FileManager.default.currentDirectoryPath + "/\(name).app")
  for size in [16, 32, 64, 128] { print("::notice title=\(name)-\(size)::\(png(image, size).base64EncodedString())") }
}
