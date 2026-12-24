# A stand-in for a maximised browser: writes a line for every press it hears. Goes away once the file "under.stop" is there.
param([string]$Log = 'under.log')
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class D { [DllImport("user32")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c); }'
[D]::SetProcessDpiAwarenessContext([IntPtr]-4) | Out-Null
$f = New-Object Windows.Forms.Form; $f.Text = 'browser'; $f.WindowState = 'Maximized'; $f.BackColor = 'WhiteSmoke'
$f.Add_MouseDown({ param($s, $e) $p = $f.PointToScreen($e.Location); Add-Content $Log ('press ' + $e.Button + ' at ' + $p.X + ',' + $p.Y) })
$t = New-Object Windows.Forms.Timer; $t.Interval = 200; $t.Add_Tick({ if (Test-Path 'under.stop') { $f.Close() } }); $t.Start()
Set-Content $Log 'up'; [Windows.Forms.Application]::Run($f)
