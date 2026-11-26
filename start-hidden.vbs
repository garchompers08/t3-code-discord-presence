' Unofficial Discord Rich Presence for T3 Code. Not affiliated with T3 Code or Discord.
' Launches the presence bridge with no console window. Logs go to presence.log.
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
cmd = "cmd /c cd /d """ & dir & """ && node --no-warnings presence.mjs > presence.log 2>&1"
CreateObject("WScript.Shell").Run cmd, 0, False
