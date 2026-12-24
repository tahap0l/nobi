# A stand-in for a maximised browser: writes a line for every press it hears, on its title bar as well as below that,
# where a browser has its tabs. Says "up" with its place once it is there. Goes away when the file "under.stop" is there.
param([string]$Log = 'under.log')
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.IO; using System.Runtime.InteropServices; using System.Windows.Forms;
public class Under : Form {
  [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  public static void Aware() { SetProcessDpiAwarenessContext(new IntPtr(-4)); }
  readonly string log;
  public Under(string path) {
    log = path; Text = "browser"; BackColor = Color.WhiteSmoke; StartPosition = FormStartPosition.Manual; WindowState = FormWindowState.Maximized;
    var t = new Timer(); t.Interval = 200; t.Tick += (s, e) => { if (File.Exists("under.stop")) Close(); }; t.Start();
  }
  void Say(string what) { File.AppendAllText(log, what + "\n"); }
  protected override void OnShown(EventArgs e) {
    base.OnShown(e);
    // Begun by a script it isn't given the front; above the others it has to be all the same.
    TopMost = true; TopMost = false; Activate();
    Say("up " + WindowState + " " + Bounds);
  }
  protected override void WndProc(ref Message m) {
    // WM_LBUTTONDOWN, and WM_NCLBUTTONDOWN on the title bar: that one goes no further, or the window would wait for a drag.
    if (m.Msg == 0x201 || m.Msg == 0xA1) { var p = Cursor.Position; Say("press " + (m.Msg == 0xA1 ? "title" : "page") + " at " + p.X + "," + p.Y); if (m.Msg == 0xA1) return; }
    base.WndProc(ref m);
  }
}
'@
[Under]::Aware()
[Windows.Forms.Application]::Run((New-Object Under $Log))
