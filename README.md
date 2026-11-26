# T3 Code Discord Presence

Discord Rich Presence for the [T3 Code](https://t3.codes) desktop app on Windows. No dependencies, just Node.js 22.5+.

Shows the project you're in (or the scratch thread title) and a rotating "thinking" word:

```
Playing T3 Code
Working on my-project
Ratiocinating…
```

## How it works

- Reads the T3 Code window title (`<project> / <thread>`) every few seconds.
- Looks the thread up in T3 Code's local state database (read-only) to resolve its project.
- Sends the activity to Discord over the local RPC pipe (`\\?\pipe\discord-ipc-0`).
- Clears the activity when T3 Code closes.

## Setup

1. Create an application at <https://discord.com/developers/applications> named **T3 Code** (that name is what shows after "Playing") and set its icon to `t3code-icon-512.png`.
2. Copy `config.example.json` to `config.json` and put the application ID in `clientId`.
3. Run `node --no-warnings presence.mjs`, or `wscript start-hidden.vbs` to run it without a console window.
4. Optional: `powershell -File install-startup.ps1` starts it at login (`-Remove` undoes it).

Logs go to `presence.log` when started via `start-hidden.vbs`.

## Config

| Key | Default | |
| --- | --- | --- |
| `clientId` | | Discord application ID (required) |
| `showProject` | `true` | Show the project name |
| `showScratchTitle` | `true` | For "No project" threads, show the thread title instead |
| `showThreadTitle` | `false` | Also show the thread title for project threads |
| `verbSeconds` | `20` | How often the thinking word changes |
| `verbs` | built-in list | Your own list of words |
| `buttons` | `[]` | Up to two `{ "label", "url" }` buttons (visible to others only) |

`config.json` is re-read on every poll, so edits apply without a restart.

## Caveats

Relies on T3 Code's window title format and internal database schema, which may change between releases. If the database can't be read, it falls back to the window title alone.
