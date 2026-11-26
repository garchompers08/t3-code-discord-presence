# t3-code-discord-presence

Unofficial Discord Rich Presence for the [T3 Code](https://t3.codes) desktop app.

> This is an independent community project. It is not affiliated with, endorsed by, or supported by T3 Code, its developers, or Discord. Please don't report problems with it to the T3 Code team.

T3 Code has no Discord integration of its own. Without one, Discord's game detection picks up the window and shows whatever the title was when it first saw it, with a question-mark icon. This script replaces that with a proper activity:

```
Playing T3 Code
Working on my-project
Ratiocinating…
```

The second line is the project of the thread you have open. For threads outside a project, it shows `Scratch: <thread title>` instead. The third line rotates through a list of long words for thinking every 20 seconds.

Windows only. Requires Node.js 22.5 or newer and the Discord desktop app. No npm dependencies, and no Discord Developer Portal setup.

## Setup with an AI agent

If you use Claude Code, Codex, Cursor or a similar agent, paste this into it:

```
Clone https://github.com/garchompers08/t3-code-discord-presence and set it up for me by following AGENTS.md in the repo.
```

The agent checks your prerequisites, runs a test, starts the script and asks whether it should start at login. The instructions it follows are in [AGENTS.md](AGENTS.md).

## Manual setup

```
git clone https://github.com/garchompers08/t3-code-discord-presence.git
cd t3-code-discord-presence
node --no-warnings presence.mjs
```

That's it. With Discord and T3 Code open, your profile shows "Playing T3 Code" within a few seconds.

To run it without a console window, use `wscript start-hidden.vbs` instead. Output goes to `presence.log`.

If you had already registered T3 Code as a game in Discord (Settings > Registered Games), remove that entry. Otherwise two activities show up.

### Start at login

```
powershell -ExecutionPolicy Bypass -File install-startup.ps1
```

This adds a shortcut to your Startup folder that runs `start-hidden.vbs`. To remove it, run the same command with `-Remove`.

## How it works

Every 5 seconds the script:

1. Reads the T3 Code window title with `tasklist`. The title has the form `<project> / <thread>`.
2. Looks the thread up in T3 Code's local state database (`~/.t3/userdata/statev2.sqlite`) to resolve its project. The database is opened read-only.
3. Sends the activity to Discord over its local IPC pipe (`\\?\pipe\discord-ipc-0`).

When T3 Code closes, the activity is cleared. If Discord isn't running, the script keeps retrying in the background.

The activity is published under a shared Discord application named "T3 Code", owned by the maintainer of this repo, not by T3 Code. Its ID is built into the script. A Discord Application ID is public and grants no access to your account; the application's owner cannot see your activity or change what your copy of the script sends.

## Configuration

Configuration is optional. To change anything, copy `config.example.json` to `config.json` and edit it. The file is re-read on every poll, so changes apply without a restart.

| Key | Default | Description |
| --- | --- | --- |
| `showProject` | `true` | Show the project name. When off, shows "Working on a project". |
| `showScratchTitle` | `true` | For threads outside a project, show the thread title. |
| `showThreadTitle` | `false` | Also show the thread title for threads inside a project. Off by default because thread titles can be private. |
| `verbSeconds` | `20` | Seconds between word changes. |
| `verbs` | built-in list | Replace the word list with your own. |
| `buttons` | `[]` | Up to two buttons, as `{ "label": "...", "url": "..." }`. Only other people can see them. |
| `clientId` | shared app | Use your own Discord application instead of the shared one. See below. |
| `largeImageKey` | `""` | Key of a Rich Presence art asset uploaded to your own application. When empty, the app icon is used. |
| `exeName` | `T3 Code (Beta).exe` | Process name to watch. Change this if your build uses a different name. |
| `pollSeconds` | `5` | Seconds between checks. |

### Using your own Discord application

Only needed if you want a different name or icon. Create an application at the [Discord Developer Portal](https://discord.com/developers/applications). Discord shows its name after "Playing". Set its icon (`t3code-icon-512.png` is included), then put its Application ID in `config.json` as `clientId`.

## Limitations

- Discord's mobile app does not support Rich Presence from other apps. Your activity is still visible to people viewing your profile on mobile, but it can only be set from a PC running Discord desktop.
- It follows the thread on screen. Activity in background threads is not shown.
- It depends on T3 Code's window title format and internal database schema, neither of which is a public API. A T3 Code update can break it at any time. If the database can't be read, it falls back to the window title only.

## Files

| File | Purpose |
| --- | --- |
| `presence.mjs` | The script. |
| `config.example.json` | Optional config template. |
| `start-hidden.vbs` | Runs the script with no console window. |
| `install-startup.ps1` | Adds or removes the Startup folder shortcut. |
| `t3code-icon-512.png` | Icon for using your own Discord application. |
| `AGENTS.md` | Setup instructions for AI agents. `CLAUDE.md` points to it. |

## Disclaimer

This project is not affiliated with, endorsed by, sponsored by, or supported by T3 Code, its developers, or Discord. "T3 Code" and the T3 Code icon belong to their respective owners and are used here only to identify the app this project works with. The shared Discord application named "T3 Code" is run by the maintainer of this repository, not by the T3 Code team.

The software is provided as is, without warranty of any kind.
