# Something plays, and says so where Windows' media keys look: a tone of 10 minutes.
[Windows.Media.Playback.MediaPlayer, Windows.Media, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Core.MediaSource, Windows.Media, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.MediaPlaybackType, Windows.Media, ContentType = WindowsRuntime] | Out-Null
$f = Join-Path $env:TEMP 'tone.wav'; $rate = 8000; $n = $rate * 600
$s = New-Object IO.BinaryWriter([IO.File]::Create($f)); $s.Write([Text.Encoding]::ASCII.GetBytes('RIFF')); $s.Write([int](36 + $n)); $s.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt ')); $s.Write([int]16); $s.Write([int16]1); $s.Write([int16]1); $s.Write([int]$rate); $s.Write([int]$rate); $s.Write([int16]1); $s.Write([int16]8); $s.Write([Text.Encoding]::ASCII.GetBytes('data')); $s.Write([int]$n)
$b = New-Object byte[] $n; for ($i = 0; $i -lt $n; $i += 16) { $b[$i] = 160 }; $s.Write($b); $s.Close()
$p = New-Object Windows.Media.Playback.MediaPlayer
$p.Source = [Windows.Media.Core.MediaSource]::CreateFromUri([Uri]("file:///" + $f.Replace('\', '/')))
$item = New-Object Windows.Media.Playback.MediaPlaybackItem($p.Source); $props = $item.GetDisplayProperties(); $props.Type = [Windows.Media.MediaPlaybackType]::Music; $props.MusicProperties.Title = 'Deneme şarkısı'; $props.MusicProperties.Artist = 'Kimse'; $item.ApplyDisplayProperties($props)
$p.Source = $item; $p.IsLoopingEnabled = $true; $p.Play(); Start-Sleep 2; "player: $($p.PlaybackSession.PlaybackState)"
Start-Sleep 900
