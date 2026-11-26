# Agent instructions

These are setup instructions for an AI coding agent (Claude Code, Codex, Cursor, and so on) asked to install this project for a user. Follow them in order. Commands are for PowerShell on Windows.

## What this project is

`presence.mjs` is a single Node script with no dependencies. It reads the T3 Code window title and T3 Code's local state database (read-only), and sets the user's Discord activity over Discord's local IPC pipe. Read `README.md` for the full description.

## Rules

- Never write to anything under `~/.t3`. The script only reads `statev2.sqlite`, and setup must not touch it either.
- Never commit `config.json`. It is in `.gitignore`.
- Never ask for, store or use the user's Discord account token. Setup only needs a Discord Application ID, which is public.
- Ask the user before adding the Startup folder shortcut.

## Steps

### 1. Check prerequisites

```powershell
node --version
```

Node must be 22.5 or newer, because the script uses the built-in `node:sqlite` module. If it is older or missing, tell the user and stop.

```powershell
[System.IO.Directory]::GetFiles("\\.\pipe\") | Where-Object { $_ -match 'discord-ipc' }
```

This must print at least one pipe. If it prints nothing, the Discord desktop app is not running. Ask the user to start it. The browser version of Discord does not work.

```powershell
tasklist /v /fo csv /nh /fi "IMAGENAME eq T3 Code (Beta).exe"
```

This should list T3 Code processes, one of which has a window title like `<project> / <thread>`. If nothing is listed, ask the user to open T3 Code. If their build has a different executable name, find it with `Get-Process | Where-Object { $_.MainWindowTitle -match ' / ' }` and set `exeName` in `config.json` in step 3.

### 2. Get a Discord Application ID from the user

You cannot do this step; the user has to. Give them these instructions:

1. Open https://discord.com/developers/applications and click New Application.
2. Name it `T3 Code`. Discord shows this name after "Playing".
3. Under General Information, set the app icon to `t3code-icon-512.png` from this repo, then save.
4. Copy the Application ID and paste it back here.

The ID is a number 17 to 20 digits long. If what you receive does not match `^\d{17,20}$`, ask again.

### 3. Create the config

```powershell
Copy-Item config.example.json config.json
```

Set `clientId` in `config.json` to the ID from step 2. Leave the other keys at their defaults unless the user asked for something different.

### 4. Test in the foreground

Run the script for about 15 seconds, then stop it:

```powershell
$p = Start-Process node -ArgumentList '--no-warnings', 'presence.mjs' -NoNewWindow -PassThru -RedirectStandardOutput test.log
Start-Sleep -Seconds 15
Stop-Process -Id $p.Id
Get-Content test.log
Remove-Item test.log, .presence.pid -ErrorAction SilentlyContinue
```

Expected output:

```
... watching for T3 Code (Beta).exe
... connected to Discord as <username>
... presence: Working on <project> | <Word>…
```

If you see something else:

| Output | Cause | Fix |
| --- | --- | --- |
| `Discord closed connection: Invalid Client ID` | Wrong ID | Check `clientId` against the Developer Portal |
| `discord: Discord is not running (no IPC pipe)` | Discord desktop not running | Ask the user to start it |
| `already running (pid N); exiting` | Another copy is running | Stop it first, or skip to step 5 |
| No `presence:` line | T3 Code not found | Check `exeName` (step 1) |
| `state db read failed` | T3 Code's database schema changed | Harmless; it falls back to the window title. Mention it to the user. |

### 5. Run it in the background

```powershell
wscript start-hidden.vbs
Start-Sleep -Seconds 5
Get-Content presence.log
```

The log should show the same lines as in step 4.

### 6. Start at login (ask first)

Ask the user whether it should start automatically when they log in. If yes:

```powershell
powershell -ExecutionPolicy Bypass -File install-startup.ps1
```

To undo: `powershell -ExecutionPolicy Bypass -File install-startup.ps1 -Remove`.

### 7. Finish

Tell the user:

- Their Discord profile should now show "Playing T3 Code". Ask them to check, because you cannot see it.
- If they had T3 Code under Discord Settings > Registered Games, they should remove it to avoid two activities showing.
- Settings are in `config.json` and take effect within a few seconds, with no restart needed.

## Stopping or uninstalling

```powershell
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'presence\.mjs' } | ForEach-Object { Stop-Process -Id $_.ProcessId }
powershell -ExecutionPolicy Bypass -File install-startup.ps1 -Remove
```

Then the folder can be deleted.
