# What probe/island.mjs needs beyond win.ps1: a key that is held, the wheel, the system's switch "Animation effects",
# a desktop without other programs' windows, and whose window is at a point.
# One command a line on stdin, one line as the answer:
#   hold 11 down|up · wheel -120 · animations 0|1 · desk PID (all windows but that process' minimised) · at X Y
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class H {
  public delegate bool Each(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Rt, B; }
  [StructLayout(LayoutKind.Sequential)] public struct P { public int X, Y; }
  [DllImport("user32")] static extern void keybd_event(byte k, byte s, uint f, IntPtr e);
  [DllImport("user32")] static extern void mouse_event(uint f, int x, int y, int d, IntPtr e);
  [DllImport("user32")] static extern bool SystemParametersInfo(uint a, uint p, IntPtr v, uint f);
  [DllImport("user32", EntryPoint = "SystemParametersInfoW")] static extern bool Ask(uint a, uint p, out int v, uint f);
  [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32")] static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32")] static extern bool ShowWindowAsync(IntPtr h, int how);
  [DllImport("user32")] static extern IntPtr WindowFromPoint(P p);
  [DllImport("user32")] static extern IntPtr GetAncestor(IntPtr h, uint how);
  [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  static string Class(IntPtr h) { var s = new StringBuilder(200); GetClassName(h, s, 200); return s.ToString(); }
  static string Whose(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); string name; try { name = System.Diagnostics.Process.GetProcessById((int)p).ProcessName; } catch { name = "?"; } R r; GetWindowRect(h, out r); return name + " [" + Class(h) + "] " + r.L + "," + r.T + "," + (r.Rt - r.L) + "," + (r.B - r.T); }
  public static void Aware() { SetProcessDpiAwarenessContext(new IntPtr(-4)); }
  public static void Hold(byte key, bool down) { keybd_event(key, 0, down ? 0u : 2u, IntPtr.Zero); }
  public static void Wheel(int by) { mouse_event(0x800, 0, 0, by, IntPtr.Zero); }
  // SPI_SETCLIENTAREAANIMATION, kept and told to everybody.
  public static string Animations(bool on) { SystemParametersInfo(0x1043, 0, new IntPtr(on ? 1 : 0), 3); System.Threading.Thread.Sleep(300); int v; Ask(0x1042, 0, out v, 0); return v != 0 ? "on" : "off"; }
  /// What would lie below the island, put away; the shell's own and the ones nobody sees stay.
  public static string Desk(uint nobi) {
    var all = new List<string>(); var shell = new List<string> { "Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd" };
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); R r; int cloaked; GetWindowRect(h, out r); DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (p == nobi || !IsWindowVisible(h) || IsIconic(h) || cloaked != 0 || r.Rt - r.L < 40 || r.B - r.T < 40 || shell.Contains(Class(h))) return true;
      all.Add(Whose(h)); ShowWindowAsync(h, 6); return true; }, IntPtr.Zero);
    System.Threading.Thread.Sleep(700); return all.Count == 0 ? "nothing" : string.Join(" | ", all);
  }
  public static string At(int x, int y) { var p = new P(); p.X = x; p.Y = y; var h = WindowFromPoint(p); return h == IntPtr.Zero ? "nobody" : Whose(GetAncestor(h, 2)); }
}
'@
[H]::Aware()
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $a = $line.Split(' '); $out = 'true'
  try {
    switch ($a[0]) {
      'hold' { [H]::Hold([Convert]::ToByte($a[1], 16), $a[2] -eq 'down') }
      'wheel' { [H]::Wheel([int]$a[1]) }
      'animations' { $out = [H]::Animations($a[1] -eq '1') }
      'desk' { $out = [H]::Desk([uint32]$a[1]) }
      'at' { $out = [H]::At([int]$a[1], [int]$a[2]) }
      default { $out = 'unknown' }
    }
  } catch { $out = $_.Exception.Message -replace '[\r\n]', ' ' }
  [Console]::Out.WriteLine($out); [Console]::Out.Flush()
}
