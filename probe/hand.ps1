# What probe/island.mjs needs beyond win.ps1: a key that is held, the wheel, and the system's switch "Animation effects".
# One command a line on stdin, one line as the answer: hold 11 down|up · wheel -120 · animations 0|1
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class H {
  [DllImport("user32")] static extern void keybd_event(byte k, byte s, uint f, IntPtr e);
  [DllImport("user32")] static extern void mouse_event(uint f, int x, int y, int d, IntPtr e);
  [DllImport("user32")] static extern bool SystemParametersInfo(uint a, uint p, IntPtr v, uint f);
  [DllImport("user32", EntryPoint = "SystemParametersInfoW")] static extern bool Ask(uint a, uint p, out int v, uint f);
  public static void Hold(byte key, bool down) { keybd_event(key, 0, down ? 0u : 2u, IntPtr.Zero); }
  public static void Wheel(int by) { mouse_event(0x800, 0, 0, by, IntPtr.Zero); }
  // SPI_SETCLIENTAREAANIMATION, kept and told to everybody.
  public static string Animations(bool on) { SystemParametersInfo(0x1043, 0, new IntPtr(on ? 1 : 0), 3); System.Threading.Thread.Sleep(300); int v; Ask(0x1042, 0, out v, 0); return v != 0 ? "on" : "off"; }
}
'@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $a = $line.Split(' '); $out = 'true'
  try {
    switch ($a[0]) {
      'hold' { [H]::Hold([Convert]::ToByte($a[1], 16), $a[2] -eq 'down') }
      'wheel' { [H]::Wheel([int]$a[1]) }
      'animations' { $out = [H]::Animations($a[1] -eq '1') }
      default { $out = 'unknown' }
    }
  } catch { $out = $_.Exception.Message -replace '[\r\n]', ' ' }
  [Console]::Out.WriteLine($out); [Console]::Out.Flush()
}
