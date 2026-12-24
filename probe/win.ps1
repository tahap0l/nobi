# Reads one command per line from stdin and answers with one line of JSON. Everything about windows, the mouse and the screen.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Text; using System.Drawing; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class W {
  public delegate bool Each(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Rt, B; }
  [StructLayout(LayoutKind.Sequential)] public struct P { public int X, Y; }
  [DllImport("user32")] static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32")] static extern bool EnumChildWindows(IntPtr p, Each e, IntPtr l);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int InternalGetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] static extern bool IsHungAppWindow(IntPtr h);
  [DllImport("user32", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr Long(IntPtr h, int i);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32")] static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32")] static extern bool ClientToScreen(IntPtr h, ref P p);
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32")] static extern void mouse_event(uint f, int x, int y, int d, IntPtr e);
  [DllImport("user32")] static extern void keybd_event(byte k, byte s, uint f, IntPtr e);
  [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  static string Text(IntPtr h) { var s = new StringBuilder(200); InternalGetWindowText(h, s, 200); return s.ToString(); }
  static string Class(IntPtr h) { var s = new StringBuilder(200); GetClassName(h, s, 200); return s.ToString(); }
  static string Q(string s) { return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\""; }
  public static void Aware() { SetProcessDpiAwarenessContext(new IntPtr(-4)); }
  public static string List(uint pid) {
    var all = new List<string>(); var front = GetForegroundWindow();
    EnumWindows((h, l) => { uint of; GetWindowThreadProcessId(h, out of); if (of != pid) return true;
      R r, c; GetWindowRect(h, out r); GetClientRect(h, out c); var p = new P(); ClientToScreen(h, ref p); int cloaked; DwmGetWindowAttribute(h, 14, out cloaked, 4);
      int kids = 0; EnumChildWindows(h, (k, m) => { if (IsWindowVisible(k)) kids++; return true; }, IntPtr.Zero);
      all.Add("{\"h\":" + h + ",\"title\":" + Q(Text(h)) + ",\"class\":" + Q(Class(h)) + ",\"visible\":" + (IsWindowVisible(h) ? 1 : 0) + ",\"hung\":" + (IsHungAppWindow(h) ? 1 : 0) + ",\"front\":" + (h == front ? 1 : 0)
        + ",\"cloaked\":" + cloaked + ",\"kids\":" + kids + ",\"style\":\"" + Long(h, -16).ToInt64().ToString("x") + "\",\"ex\":\"" + Long(h, -20).ToInt64().ToString("x") + "\",\"rect\":[" + r.L + "," + r.T + "," + (r.Rt - r.L) + "," + (r.B - r.T) + "],\"client\":[" + (p.X - r.L) + "," + (p.Y - r.T) + "," + c.Rt + "," + c.B + "]}");
      return true; }, IntPtr.Zero);
    return "[" + string.Join(",", all) + "]";
  }
  [DllImport("ntdll")] static extern int NtSuspendProcess(IntPtr p); [DllImport("ntdll")] static extern int NtResumeProcess(IntPtr p);
  public static string Hang(int pid, bool on) { var p = System.Diagnostics.Process.GetProcessById(pid).Handle; return (on ? NtSuspendProcess(p) : NtResumeProcess(p)).ToString(); }
  public static string Ghosts() { var all = new List<string>(); EnumWindows((h, l) => { if (Class(h) != "Ghost") return true; R r, c; GetWindowRect(h, out r); GetClientRect(h, out c); var p = new P(); ClientToScreen(h, ref p);
      all.Add("{\"title\":" + Q(Text(h)) + ",\"visible\":" + (IsWindowVisible(h) ? 1 : 0) + ",\"style\":\"" + Long(h, -16).ToInt64().ToString("x") + "\",\"ex\":\"" + Long(h, -20).ToInt64().ToString("x") + "\",\"rect\":[" + r.L + "," + r.T + "," + (r.Rt - r.L) + "," + (r.B - r.T) + "],\"client\":[" + (p.X - r.L) + "," + (p.Y - r.T) + "," + c.Rt + "," + c.B + "]}"); return true; }, IntPtr.Zero); return "[" + string.Join(",", all) + "]"; }
  public static void Move(int x, int y) { SetCursorPos(x, y); mouse_event(1, 1, 0, 0, IntPtr.Zero); mouse_event(1, -1, 0, 0, IntPtr.Zero); }
  public static void Click(bool right) { mouse_event(right ? 8u : 2u, 0, 0, 0, IntPtr.Zero); System.Threading.Thread.Sleep(60); mouse_event(right ? 16u : 4u, 0, 0, 0, IntPtr.Zero); }
  [DllImport("user32")] static extern bool SystemParametersInfo(uint a, uint p, IntPtr v, uint f);
  [DllImport("user32")] static extern uint GetDpiForSystem();
  public static string Scale(int steps) { bool ok = SystemParametersInfo(0x9F, (uint)steps, IntPtr.Zero, 1); return ok ? "true" : "false"; }
  public static void Press(bool down) { mouse_event(down ? 2u : 4u, 0, 0, 0, IntPtr.Zero); }
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("kernel32")] static extern IntPtr OpenProcess(uint a, bool i, uint p);
  [DllImport("advapi32")] static extern bool OpenProcessToken(IntPtr p, uint a, out IntPtr t);
  [DllImport("advapi32")] static extern bool GetTokenInformation(IntPtr t, int c, IntPtr b, int n, out int r);
  [DllImport("advapi32")] static extern IntPtr GetSidSubAuthority(IntPtr s, uint n);
  public static string Front() { uint p; GetWindowThreadProcessId(GetForegroundWindow(), out p); return p.ToString(); }
  /** 8192 medium, 12288 high */
  public static string Level(uint pid) { IntPtr t; if (!OpenProcessToken(OpenProcess(0x1000, false, pid), 8, out t)) return "-1"; int n; var b = System.Runtime.InteropServices.Marshal.AllocHGlobal(256); if (!GetTokenInformation(t, 25, b, 256, out n)) return "-2"; return System.Runtime.InteropServices.Marshal.ReadInt32(GetSidSubAuthority(System.Runtime.InteropServices.Marshal.ReadIntPtr(b), 0)).ToString(); }
  public static void Keys(byte[] ks) { foreach (var k in ks) keybd_event(k, 0, 0, IntPtr.Zero); System.Threading.Thread.Sleep(50); Array.Reverse(ks); foreach (var k in ks) keybd_event(k, 0, 2, IntPtr.Zero); }
  // A picture of the screen as letters: for each cell the brightness (0-9) of its middle, or K/B/O for a strong colour.
  public static string See(int x, int y, int w, int h, int cols, int rows) {
    var rowsOut = new List<string>();
    using (var b = new Bitmap(w, h)) { using (var g = Graphics.FromImage(b)) g.CopyFromScreen(x, y, 0, 0, new Size(w, h));
      for (int r = 0; r < rows; r++) { var s = new StringBuilder(); for (int c = 0; c < cols; c++) { var p = b.GetPixel(Math.Min(w - 1, (2 * c + 1) * w / (2 * cols)), Math.Min(h - 1, (2 * r + 1) * h / (2 * rows)));
        int hi = Math.Max(p.R, Math.Max(p.G, p.B)), lo = Math.Min(p.R, Math.Min(p.G, p.B)); if (hi - lo > 60) s.Append(p.R == hi ? 'r' : p.G == hi ? 'g' : 'b'); else s.Append((char)('0' + (p.R + p.G + p.B) * 9 / 765)); } rowsOut.Add(Q(s.ToString())); } }
    return "[" + string.Join(",", rowsOut) + "]";
  }
}
'@
[W]::Aware()
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $a = $line.Split(' ')
  try {
    switch ($a[0]) {
      'list' { $out = [W]::List([uint32]$a[1]) }
      'move' { [W]::Move([int]$a[1], [int]$a[2]); $out = 'true' }
      'click' { [W]::Click($a[1] -eq 'right'); $out = 'true' }
      'scale' { $out = [W]::Scale([int]$a[1]) }
      'hang' { $out = [W]::Hang([int]$a[1], $a[2] -eq 'on') }
      'front' { $out = [W]::Front() }
      'level' { $out = [W]::Level([uint32]$a[1]) }
      'ghosts' { $out = [W]::Ghosts() }
      'press' { [W]::Press($a[1] -eq 'down'); $out = 'true' }
      'keys' { [W]::Keys([byte[]]($a[1..($a.Length - 1)] | ForEach-Object { [Convert]::ToByte($_, 16) })); $out = 'true' }
      'type' { [Windows.Forms.SendKeys]::SendWait($line.Substring(5)); $out = 'true' }
      'see' { $n = $a[1..6] | ForEach-Object { [int]$_ }; $out = [W]::See($n[0], $n[1], $n[2], $n[3], $n[4], $n[5]) }
      'screen' { $b = [Windows.Forms.Screen]::PrimaryScreen; $out = '[{0},{1},{2},{3}]' -f $b.Bounds.Width, $b.Bounds.Height, $b.WorkingArea.Width, $b.WorkingArea.Height }
      default { $out = 'null' }
    }
  } catch { $out = '"' + ($_.Exception.Message -replace '["\\\r\n]', ' ') + '"' }
  [Console]::Out.WriteLine($out); [Console]::Out.Flush()
}
