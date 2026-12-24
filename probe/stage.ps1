# For probe/moves.mjs: windows of another program to sit on, a hand for the mouse and the keys, and what the system says of itself.
# One command a line on stdin, one line of JSON as the answer. All lengths are physical pixels.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -IgnoreWarnings -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows.Forms;

/// A window of somebody else's: with a frame, with a title bar of its own, bare (as a film has it), on top of all, or an overlay that nobody sees and the mouse goes through.
public class Pane : Form {
  readonly string how; public int Clicks, Ups;
  public Pane(string how) { this.how = how; MouseDown += delegate { Clicks++; }; MouseUp += delegate { Ups++; }; }
  protected override bool ShowWithoutActivation { get { return how == "overlay" || how == "cover"; } }
  // As browsers and editors do it: a frame by its style, and no title bar of the system's.
  protected override void WndProc(ref Message m) { if (how == "own-title" && m.Msg == 0x83 && m.WParam != IntPtr.Zero) { m.Result = IntPtr.Zero; return; } base.WndProc(ref m); }
  protected override CreateParams CreateParams { get { CreateParams c = base.CreateParams; if (how == "overlay") c.ExStyle |= 0x80000 | 0x20 | 0x8 | 0x08000000; if (how == "cover") c.ExStyle |= 0x8 | 0x08000000; return c; } }
}

public static class Stage {
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Rt, B; }
  [StructLayout(LayoutKind.Sequential)] struct LastInput { public uint Size, Time; }
  [StructLayout(LayoutKind.Sequential)] struct P { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct Power { public byte Ac, Battery, Percent, Saver; public int Left, Full; }
  [StructLayout(LayoutKind.Sequential)] struct AppBar { public int Size; public IntPtr Win; public uint Message, Edge; public R Rect; public IntPtr Param; }
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint f);
  [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte alpha, uint f);
  [DllImport("user32")] static extern bool GetLayeredWindowAttributes(IntPtr h, out uint key, out byte alpha, out uint f);
  [DllImport("user32")] static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32")] static extern bool GetCursorPos(out P p);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr Long(IntPtr h, int i);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int InternalGetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern short VkKeyScanW(char c);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowW(string c, string t);
  [DllImport("user32")] static extern void mouse_event(uint f, int x, int y, int d, UIntPtr e);
  [DllImport("user32")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [DllImport("user32")] static extern int GetSystemMetrics(int i);
  [DllImport("user32")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32")] static extern uint GetDoubleClickTime();
  [DllImport("user32")] static extern bool GetLastInputInfo(ref LastInput l);
  [DllImport("user32", EntryPoint = "SystemParametersInfoW")] static extern bool AskFlag(uint a, uint p, out int v, uint f);
  [DllImport("user32", EntryPoint = "SystemParametersInfoW")] static extern bool SetFlag(uint a, uint p, IntPtr v, uint f);
  [DllImport("kernel32")] static extern uint GetTickCount();
  [DllImport("kernel32")] static extern bool GetSystemPowerStatus(out Power p);
  [DllImport("shell32")] static extern int SHQueryUserNotificationState(out int s);
  [DllImport("shell32")] static extern IntPtr SHAppBarMessage(uint m, ref AppBar d);
  [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out R v, int n);
  [DllImport("dwmapi", EntryPoint = "DwmGetWindowAttribute")] static extern int DwmFlag(IntPtr h, int a, out int v, int n);
  [DllImport("winmm")] static extern uint timeBeginPeriod(uint ms);

  static Control pump;
  static readonly Dictionary<string, Pane> mine = new Dictionary<string, Pane>();
  static void Aware() { SetThreadDpiAwarenessContext(new IntPtr(-4)); }
  static string Q(string s) { var b = new StringBuilder("\""); foreach (char c in s) { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < ' ') b.Append(' '); else b.Append(c); } return b.Append('"').ToString(); }
  static string Text(IntPtr h) { var s = new StringBuilder(200); InternalGetWindowText(h, s, 200); return s.ToString(); }
  static string Class(IntPtr h) { var s = new StringBuilder(200); GetClassName(h, s, 200); return s.ToString(); }
  static string Box(R r) { return "[" + r.L + "," + r.T + "," + (r.Rt - r.L) + "," + (r.B - r.T) + "]"; }
  static R Seen(IntPtr h) { R r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) GetWindowRect(h, out r); return r; }

  // ── The hand: real input, at a place ──
  static void To(double x, double y) {
    int w = GetSystemMetrics(0), h = GetSystemMetrics(1);
    x = Math.Max(0, Math.Min(w - 1, Math.Round(x))); y = Math.Max(0, Math.Min(h - 1, Math.Round(y)));
    mouse_event(0x8001, (int)Math.Ceiling(x * 65536.0 / w), (int)Math.Ceiling(y * 65536.0 / h), 0, UIntPtr.Zero);
  }
  static void Glide(double x0, double y0, double x1, double y1, double ms) {
    var clock = Stopwatch.StartNew();
    while (true) {
      double t = Math.Min(1, clock.Elapsed.TotalMilliseconds / Math.Max(1, ms));
      To(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      if (t >= 1) return;
      Thread.Sleep(5);
    }
  }
  /// Where the mouse and the mascot's window are, 300 times a second or so: [ms, mouse x, y, window x, y] whenever one of them has moved.
  static string Track(double ms) {
    IntPtr w = FindWindowW(null, "Nobi mascot"); var b = new StringBuilder("["); var clock = Stopwatch.StartNew(); P p, q = new P(); R r, s = new R(); bool any = false;
    while (clock.Elapsed.TotalMilliseconds < ms) {
      GetCursorPos(out p); GetWindowRect(w, out r);
      if (!any || p.X != q.X || p.Y != q.Y || r.L != s.L || r.T != s.T) { b.Append(any ? "," : "").Append("[" + (int)clock.Elapsed.TotalMilliseconds + "," + p.X + "," + p.Y + "," + r.L + "," + r.T + "]"); any = true; q = p; s = r; }
      Thread.Sleep(2);
    }
    return b.Append("]").ToString();
  }
  static byte Key(string name) {
    switch (name) { case "ctrl": return 0x11; case "alt": return 0x12; case "shift": return 0x10; case "Escape": return 0x1B; case "Return": return 0x0D; case "win": return 0x5B; case "tab": return 0x09; }
    return (byte)(VkKeyScanW(name[0]) & 0xFF);
  }
  static void Chord(string chord) {
    var keys = new List<byte>(); foreach (string k in chord.Split('+')) keys.Add(Key(k));
    foreach (byte k in keys) keybd_event(k, 0, 0, UIntPtr.Zero);
    Thread.Sleep(50); keys.Reverse();
    foreach (byte k in keys) keybd_event(k, 0, 2, UIntPtr.Zero);
  }

  // ── The stage ──
  static string Open(string id, int x, int y, int w, int h, string how) {
    var f = new Pane(how); mine[id] = f;
    f.Text = "stage " + id; f.StartPosition = FormStartPosition.Manual; f.AutoScaleMode = AutoScaleMode.None;
    f.BackColor = how == "bare" ? Color.Black : Color.FromArgb(232, 228, 218);
    bool framed = how == "framed" || how == "top" || how == "own-title";
    if (!framed) f.FormBorderStyle = FormBorderStyle.None;
    f.ShowInTaskbar = framed || how == "bare";
    f.FormClosed += delegate { mine.Remove(id); };
    f.Show();
    if (how == "overlay") SetLayeredWindowAttributes(f.Handle, 0, 1, 2);
    Put(f, x, y, w, h);
    if (how != "overlay" && how != "cover") {
      // To the front of the ordinary ones, whoever has the foreground; and the foreground, too.
      SetWindowPos(f.Handle, new IntPtr(-1), 0, 0, 0, 0, 0x13);
      if (how != "top") SetWindowPos(f.Handle, new IntPtr(-2), 0, 0, 0, 0, 0x13);
      keybd_event(0x12, 0, 0, UIntPtr.Zero); SetForegroundWindow(f.Handle); keybd_event(0x12, 0, 2, UIntPtr.Zero);
    }
    return Box(Seen(f.Handle));
  }
  /// So that what is seen of it (without the invisible border) begins there and is so large.
  static void Put(Form f, int x, int y, int w, int h) {
    SetWindowPos(f.Handle, IntPtr.Zero, x, y, w, h, 0x14);
    R all, seen = Seen(f.Handle); GetWindowRect(f.Handle, out all);
    SetWindowPos(f.Handle, IntPtr.Zero, x - (seen.L - all.L), y - (seen.T - all.T), w + (seen.L - all.L) + (all.Rt - seen.Rt), h + (seen.T - all.T) + (all.B - seen.B), 0x14);
  }

  // ── What the system says ──
  static int Flag(uint what) { int v; return AskFlag(what, 0, out v, 0) ? v : -1; }
  static string Facts() {
    int quns; SHQueryUserNotificationState(out quns); Power p; GetSystemPowerStatus(out p);
    var last = new LastInput(); last.Size = 8; GetLastInputInfo(ref last);
    var b = new StringBuilder("{\"system\":" + Q("Windows " + Environment.OSVersion.Version));
    b.Append(",\"animationEffects\":" + Flag(0x1042) + ",\"windowsShownWhileDragged\":" + Flag(0x26) + ",\"remoteSession\":" + GetSystemMetrics(0x1000) + ",\"buttonsSwapped\":" + GetSystemMetrics(23));
    b.Append(",\"notificationState\":" + quns + ",\"idleMs\":" + (GetTickCount() - last.Time) + ",\"doubleClickMs\":" + GetDoubleClickTime() + ",\"onMains\":" + p.Ac + ",\"batterySaver\":" + p.Saver);
    b.Append(",\"front\":" + Q(Class(GetForegroundWindow()) + " " + Text(GetForegroundWindow())));
    return b.Append("}").ToString();
  }
  static string Screen_() {
    Rectangle a = Screen.PrimaryScreen.Bounds, w = Screen.PrimaryScreen.WorkingArea;
    return "{\"whole\":[0,0," + GetSystemMetrics(0) + "," + GetSystemMetrics(1) + "],\"work\":[" + w.X + "," + w.Y + "," + w.Width + "," + w.Height + "],\"scale\":" + (GetDpiForWindow(pump.Handle) / 96.0).ToString(System.Globalization.CultureInfo.InvariantCulture) + ",\"screens\":" + Screen.AllScreens.Length + "}";
  }
  /// All windows that show, the front one first, with what matters for "is something in the way".
  static string All() {
    var all = new List<string>();
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      int cloaked = 0; DwmFlag(h, 14, out cloaked, 4); uint pid; GetWindowThreadProcessId(h, out pid);
      long s = Long(h, -16).ToInt64(), x = Long(h, -20).ToInt64(); R r = Seen(h);
      if (cloaked != 0 || r.Rt - r.L < 2 || r.B - r.T < 2) return true;
      uint key, how; byte alpha; string layer = (x & 0x80000) == 0 ? "" : GetLayeredWindowAttributes(h, out key, out alpha, out how) ? " alpha=" + ((how & 2) != 0 ? alpha.ToString() : "-") : " alpha=own";
      string who = "?"; try { who = Process.GetProcessById((int)pid).ProcessName; } catch { }
      all.Add(Q(who + " | " + Class(h) + " | " + Text(h) + " | " + Box(r) + ((s & 0xC00000) == 0xC00000 ? " caption" : "") + ((s & 0x40000) != 0 ? " border" : "") + (IsZoomed(h) ? " maximised" : "")
        + ((x & 8) != 0 ? " topmost" : "") + ((x & 0x80) != 0 ? " tool" : "") + ((x & 0x20) != 0 ? " mouse-goes-through" : "") + layer + ((x & 0x200000) != 0 ? " no-bitmap" : "")));
      return true; }, IntPtr.Zero);
    return "[" + string.Join(",", all.ToArray()) + "]";
  }
  static string TaskbarHides(bool on) {
    var d = new AppBar(); d.Size = Marshal.SizeOf(d); d.Win = FindWindowW("Shell_TrayWnd", null);
    if (d.Win == IntPtr.Zero) return "\"no taskbar\"";
    d.Param = new IntPtr(on ? 1 : 0); SHAppBarMessage(10, ref d); return "true";
  }

  static string Ui(Func<string> what) { return (string)pump.Invoke(what); }
  static string Do(string line) {
    string[] a = line.Split(' '); Pane f = a.Length > 1 && mine.ContainsKey(a[1]) ? mine[a[1]] : null;
    Func<int, int> n = delegate(int i) { return (int)Math.Round(double.Parse(a[i], System.Globalization.CultureInfo.InvariantCulture)); };
    switch (a[0]) {
      case "move": To(n(1), n(2)); return "true";
      case "glide": Glide(n(1), n(2), n(3), n(4), n(5)); return "true";
      case "flick": Glide(n(1), n(2), n(3), n(4), n(5)); mouse_event(4u, 0, 0, 0, UIntPtr.Zero); return "true";
      case "press": mouse_event(a[1] == "down" ? 2u : 4u, 0, 0, 0, UIntPtr.Zero); return "true";
      case "click": bool right = a.Length > 1 && a[1] == "right"; mouse_event(right ? 8u : 2u, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(60); mouse_event(right ? 16u : 4u, 0, 0, 0, UIntPtr.Zero); return "true";
      case "wheel": mouse_event(0x800, 0, 0, 120 * n(1), UIntPtr.Zero); return "true";
      case "key": Chord(a[1]); return "true";
      case "hold": keybd_event(Key(a[1]), 0, a[2] == "down" ? 0u : 2u, UIntPtr.Zero); return "true";
      case "type": foreach (char c in line.Substring(5)) { byte k = (byte)(VkKeyScanW(c) & 0xFF); keybd_event(k, 0, 0, UIntPtr.Zero); Thread.Sleep(25); keybd_event(k, 0, 2, UIntPtr.Zero); Thread.Sleep(35); } return "true";
      case "open": return Ui(delegate { return Open(a[1], n(2), n(3), n(4), n(5), a.Length > 6 ? a[6] : "framed"); });
      case "place": if (f == null) return "null"; return Ui(delegate { R r = Seen(f.Handle); Put(f, n(2), n(3), r.Rt - r.L, r.B - r.T); return Box(Seen(f.Handle)); });
      case "at": if (f == null) { IntPtr other = FindWindowW(null, "stage " + a[1]); return other == IntPtr.Zero || IsIconic(other) || !IsWindowVisible(other) ? "null" : Box(Seen(other)); } return Ui(delegate { return f.WindowState == FormWindowState.Minimized || !f.Visible ? "null" : Box(Seen(f.Handle)); });
      case "clicks": if (f == null) return "0"; int heard = f.Clicks; return heard.ToString();
      case "ups": if (f == null) return "0"; int seen = f.Ups; return seen.ToString();
      case "track": return Track(n(1));
      case "min": Ui(delegate { f.WindowState = FormWindowState.Minimized; return ""; }); return "true";
      case "max": Ui(delegate { f.WindowState = FormWindowState.Maximized; return ""; }); return "true";
      case "restore": Ui(delegate { f.WindowState = FormWindowState.Normal; return ""; }); return "true";
      case "front": Ui(delegate { SetWindowPos(f.Handle, new IntPtr(-1), 0, 0, 0, 0, 0x13); SetWindowPos(f.Handle, new IntPtr(-2), 0, 0, 0, 0, 0x13); return ""; }); return "true";
      case "close": if (f != null) Ui(delegate { f.Close(); return ""; }); return "true";
      case "screen": return Ui(Screen_);
      case "facts": return Facts();
      case "all": return All();
      case "animations": SetFlag(0x1043, 0, new IntPtr(n(1)), 3); Thread.Sleep(300); return Flag(0x1042).ToString();
      case "contents": SetFlag(0x25, (uint)n(1), IntPtr.Zero, 3); Thread.Sleep(300); return Flag(0x26).ToString();
      case "taskbar-hides": return TaskbarHides(a[1] == "1");
    }
    return "null";
  }
  public static void Run() {
    Aware(); timeBeginPeriod(1); pump = new Control(); IntPtr there = pump.Handle;
    var reader = new Thread(delegate() {
      Aware(); string line;
      while ((line = Console.In.ReadLine()) != null) {
        string answer; try { answer = Do(line); } catch (Exception e) { answer = Q((e.InnerException ?? e).Message); }
        Console.Out.WriteLine(answer); Console.Out.Flush();
      }
      Application.Exit();
    });
    reader.IsBackground = true; reader.Start(); Application.Run();
  }
}
'@
[Stage]::Run()
