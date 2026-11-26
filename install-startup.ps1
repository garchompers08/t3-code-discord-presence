# Adds (or with -Remove, removes) a Startup-folder shortcut that runs the bridge at login.
param([switch]$Remove)
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'T3 Code Discord Presence.lnk'

if ($Remove) {
  if (Test-Path $lnk) { Remove-Item $lnk -Confirm:$false; "Removed $lnk" } else { "Not installed" }
  return
}

$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$s.TargetPath = "$env:WINDIR\System32\wscript.exe"
$s.Arguments = '"' + (Join-Path $dir 'start-hidden.vbs') + '"'
$s.WorkingDirectory = $dir
$s.Description = 'T3 Code -> Discord Rich Presence'
$s.Save()
"Installed $lnk"
