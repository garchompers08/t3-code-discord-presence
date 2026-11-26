# t3-code-discord-presence

Discord Rich Presence for the [T3 Code](https://t3.codes) desktop app.

T3 Code has no Discord integration of its own. Without one, Discord's game detection picks up the window and shows whatever the title was when it first saw it, with a question-mark icon. This script replaces that with a proper activity:

```
Playing T3 Code
Working on my-project
Ratiocinating…
```

The second line is the project of the thread you have open. For threads outside a project, it shows `Scratch: <thread title>` instead. The third line rotates through a list of long words for thinking every 20 seconds.

Windows only. Requires Node.js 22.5 or newer and the Discord desktop app. No npm dependencies.

## How it works

Every 5 seconds the script:

1. Reads the T3 Code window title with `tasklist`. The title has the form `<project> / <thread>`.
2. Looks the thread up in T3 Code's local state database (`~/.t3/userdata/statev2.sqlite`) to resolve its project. The database is opened read-only.
3. Sends the activity to Discord over its local IPC pipe (`\\?\pipe\discord-ipc-0`).

When T3 Code closes, the activity is cleared. If Discord isn't running, the script keeps retrying in the background.

## Setup with an AI agent

If you use Claude Code, Codex, Cursor or a similar agent, paste this into it:

```
Clone https://github.com/garchompers08/t3-code-discord-presence and set it up for me by following AGENTS.md in the repo.
```

The agent checks your prerequisites, walks you through creating the Discord application, writes the config, tests the connection and starts the script. It asks before adding it to startup. The instructions it follows are in [AGENTS.md](AGENTS.md).

There is one step only you can do: creating the Discord application and copying its ID. The agent tells you how.

## Manual setup

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) and create a new application. Name it `T3 Code`. Discord shows this name after "Playing".
2. Under General Information, set the app icon to `t3code-icon-512.png` from this repo and save.
3. Copy the Application ID.
4. Clone the repo and create your config:

   ```
   git clone https://github.com/garchompers08/t3-code-discord-presence.git
   cd t3-code-discord-presence
   copy config.example.json config.json
   ```

5. Open `config.json` and set `clientId` to your Application ID.
6. Run it:

   ```
   node --no-warnings presence.mjs
   ```

   To run it without a console window, use `wscript start-hidden.vbs` instead. Output goes to `presence.log`.

If you had already registered T3 Code as a game in Discord (Settings > Registered Games), remove that entry. Otherwise two activities show up.

### Start at login

```
powershell -ExecutionPolicy Bypass -File install-startup.ps1
```

This adds a shortcut to your Startup folder that runs `start-hidden.vbs`. To remove it, run the same command with `-Remove`.

## Configuration

All keys are optional except `clientId`. The file is re-read on every poll, so changes apply without a restart.

| Key | Default | Description |
| --- | --- | --- |
| `clientId` | | Discord Application ID. Required. |
| `showProject` | `true` | Show the project name. When off, shows "Working on a project". |
| `showScratchTitle` | `true` | For threads outside a project, show the thread title. |
| `showThreadTitle` | `false` | Also show the thread title for threads inside a project. Off by default because thread titles can be private. |
| `verbSeconds` | `20` | Seconds between word changes. |
| `verbs` | built-in list | Replace the word list with your own. |
| `buttons` | `[]` | Up to two buttons, as `{ "label": "...", "url": "..." }`. Only other people can see them. |
| `largeImageKey` | `""` | Key of a Rich Presence art asset uploaded in the Developer Portal. When empty, the app icon is used. |
| `exeName` | `T3 Code (Beta).exe` | Process name to watch. Change this if your build uses a different name. |
| `pollSeconds` | `5` | Seconds between checks. |

## Limitations

- Discord's mobile app does not support Rich Presence from other apps. Your activity is still visible to people viewing your profile on mobile, but it can only be set from a PC running Discord desktop.
- It follows the thread on screen. Activity in background threads is not shown.
- It depends on T3 Code's window title format and internal database schema, neither of which is a public API. If the database can't be read, it falls back to the window title only.

## Files

| File | Purpose |
| --- | --- |
| `presence.mjs` | The script. |
| `config.example.json` | Config template. |
| `start-hidden.vbs` | Runs the script with no console window. |
| `install-startup.ps1` | Adds or removes the Startup folder shortcut. |
| `t3code-icon-512.png` | Icon for the Discord application. |
| `AGENTS.md` | Setup instructions for AI agents. `CLAUDE.md` points to it. |

## Disclaimer

Not affiliated with T3 Code or Discord. The T3 Code icon belongs to its owners.
