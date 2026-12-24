// A window that never takes the focus, as Nobi's island is, and a listener for raw mouse input beside it, as Nobi's click guard is.
using System; using System.IO; using System.Runtime.InteropServices; using System.Windows.Forms; using System.Drawing;
public class Raw : Form {
  [StructLayout(LayoutKind.Sequential)] struct Dev { public ushort page, usage; public uint flags; public IntPtr target; }
  [DllImport("user32", SetLastError = true)] static extern bool RegisterRawInputDevices(Dev[] d, uint n, uint size);
  [DllImport("user32")] static extern uint GetRawInputData(IntPtr h, uint cmd, byte[] data, ref uint size, uint head);
  [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
  static StreamWriter log; static void Say(string s) { log.WriteLine(DateTime.Now.ToString("ss.fff") + " " + s); log.Flush(); }
  class Ear : NativeWindow { public Ear() { CreateHandle(new CreateParams { Parent = new IntPtr(-3) }); }
    protected override void WndProc(ref Message m) { if (m.Msg == 0xFF) { uint n = 0; GetRawInputData(m.LParam, 0x10000003, null, ref n, 24); var b = new byte[n]; GetRawInputData(m.LParam, 0x10000003, b, ref n, 24);
      ushort f = BitConverter.ToUInt16(b, 24 + 4); if (f != 0) Say("RAW buttons=" + f + " device=" + BitConverter.ToInt64(b, 8)); } base.WndProc(ref m); } }
  bool takes;
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= 0x08000088; return p; } }
  protected override void WndProc(ref Message m) { if (m.Msg == 0x201 || m.Msg == 0x202) Say(m.Msg == 0x201 ? "WINDOW pressed" : "WINDOW let go");
    if (m.Msg == 0x201 && takes) { Say("takes the front: " + SetForegroundWindow(Handle)); } if (m.Msg == 0x21) { m.Result = new IntPtr(3); return; } base.WndProc(ref m); }
  [STAThread] public static void Main(string[] a) { log = new StreamWriter(a[0]); var f = new Raw { takes = a.Length > 1, FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.Manual, Bounds = new Rectangle(700, 60, 200, 120), TopMost = true, BackColor = Color.Orange };
    var ear = new Ear(); var ok = RegisterRawInputDevices(new[] { new Dev { page = 1, usage = 2, flags = 0x100, target = ear.Handle } }, 1, (uint)Marshal.SizeOf(typeof(Dev))); Say("listens " + ok); Application.Run(f); GC.KeepAlive(ear); }
}
