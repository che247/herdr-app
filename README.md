# Herdr configurations for macOS and Windows/WSL

My personal Herdr app configuration: the **Traveler** layout (dusk navy and gold, pixel-art sprites), numbered tabs with `Ctrl+B` → number navigation, and agent cards that show `<space>: <tab>`, the model and effort, and remaining usage this cycle as an HP meter.

## What's here

| Path | What it is |
|---|---|
| `layouts/traveler.json` | The Traveler window layout |
| `layouts/user-main.json` | Personal variant of the main layout |
| `themes/traveler-dusk.json` | The Traveler color theme |
| `mods/traveler-*`, `mods/user-*` | Personal mods: tabs, spaces, agent cards, chrome, pane header, prefix keys |
| `keys.json`, `settings.json` | Keys and preferences |
| `layouts/pixel-art.json`, `themes/pixel-art.json`, `mods/pixel-*`, `pixel-icons/` | The Pixels layout (retro night scene) |
| `opencode/` | OpenCode plugin that feeds the agent cards (lives in `~/.config/opencode`) |
| `codex/config.toml` | Codex status-line setting the agent cards read model and effort from |
| `codex-usage.py` | Reads Codex usage for the Pixels cards (needs Python 3) |
| `mods/labgui-pane-names/` | Helper used by labgui automation to restore pane labels |
| `scripts/herdr-env.bash`, `scripts/with-herdr` | Select the Windows app and the configured core for WSL automation |
| `scripts/sync-opencode.sh` | Copies the OpenCode files between this repo and `~/.config/opencode` |

Herdr's own state (`view.json`, `shared.json`, `data/`, `layouts/.state/`, …) and its shipped layouts and mods are ignored; Herdr recreates them.

## Moving to a new machine

Everything personal is in this repo. herdr-core has nothing of its own to carry:
no templates, and its `config.toml` stays empty. What stays behind on purpose:
the list of remote machines (they belong to the old job), spaces, tabs and pane
names (live state kept by each machine's core), and the usage caches under `data/`.

The `~/scripts` automation programs themselves live outside this repo; copy those
separately if you want to keep using them. The wrappers here only select their
Herdr executables. Saved sidebar sizes, panel choices and other click state also
stay local; choose those again after installation.

1. Install Herdr (it installs herdr-core), Git and Python 3. On Windows, install
   your WSL distro first.
2. Put this repo at `~/.config/herdr-app` (Windows: `C:\Users\<you>\.config\herdr-app`),
   ideally before Herdr's first start. If Herdr already made the folder, adopt it in place:
   ```sh
   cd ~/.config/herdr-app     # Windows: the folder above
   git init && git remote add origin https://github.com/che247/herdr-app.git
   git fetch origin && git checkout -f -t origin/main
   ```
3. Windows: `settings.json` names the WSL distro (`"wsl"`). Pick yours under
   Settings → Machines (it rewrites the value) and restart Herdr. Leave
   `%APPDATA%\herdr-core\config.toml` without a `shell` line. macOS ignores `wsl`.
4. Where OpenCode runs (inside WSL on Windows): `bash scripts/sync-opencode.sh install`.
5. Add the `[tui]` lines from `codex/config.toml` to `~/.codex/config.toml`.
6. Pick a layout: `herdr-app do layout.switch --name traveler` (or `pixel-art`, `user-main`).
7. Add the new job's machines under Settings → Add machine (or `hc machine add user@host --name x`).

Before leaving a machine, commit and push here, running
`bash scripts/sync-opencode.sh export` first if you changed the OpenCode plugin.

## Saving changes

After editing the OpenCode plugin, run `./scripts/sync-opencode.sh export` first, then commit as usual.

## macOS and Windows/WSL compatibility

Both personal layouts live in the same repository. Select `traveler` on the
Windows/WSL machine and `pixel-art` on the Mac:

```sh
herdr-app do layout.switch --name traveler
# On macOS:
herdr-app do layout.switch --name pixel-art
```

The shared key file preserves Windows/WSL shortcuts and the Traveler and
user-main prefix handlers. Command shortcuts are also available for macOS.
The pixel layout overrides conflicting Control and Option keys, including
Control+number for spaces and Option+arrow for shell word navigation.
Layout selection, pane names, session metadata and window state stay local
and are ignored by Git. For WSL, use Herdr’s built-in support (below); no custom
shell launcher or folder-restoration hook is needed.

The pixel layout is a retro night scene: its own theme (`themes/pixel-art.json`,
Sweetie 16 colors), a pixel-art background (`pixel-icons/bg-night.png`), the
PxPlus IBM VGA pixel font (`mods/pixel-agents/fonts`), a sheep brand bar
(`pixel-chrome`) and a game-HUD status bar (`pixel-status`). Its agent cards read
the same usage caches as user-main (HP = usage left, MP = context left, spend).
The pixel layout includes custom program and space icons, pane naming,
named new tabs, confirmation before killing a pane, and Codex quota meters.
Its optional Codex reader requires Python 3 and finds `hc` on PATH, falling
back to `~/.local/bin/hc`. It reads local cached sessions and terminal footers;
remote terminals do not receive guessed local usage. When Python or the core
is unavailable, the cards show usage as unavailable.

Run `bash scripts/sync-opencode.sh install` on the machine where OpenCode runs
(inside WSL for the Windows setup). The installer requires Python 3, backs up
an existing differing CLI configuration, and rewrites the plugin path for that
machine. It supports macOS and Linux without GNU sed. On export, the plugin
path may be machine-specific; install rewrites it again at the destination.

## Validation

```sh
python3 -m unittest discover -s tests -p 'test_*.py'
node tests/test_agent_tiles.cjs
bash -n scripts/sync-opencode.sh
```

Check each personal mod with `herdr-app check mods/<name>` in the native app
environment. Then test both layouts in the app: prefix navigation in Traveler,
Command shortcuts and Control+B chords in the pixel layout, naming dialogs,
pane close confirmation, splits and agent cards. Automated checks do not
replace a native UI check on each operating system.

## WSL terminals

This config doesn't change how terminals start or which folder they open in.
[Herdr App 0.1.19](https://github.com/herdrdev/herdr-app/blob/master/CHANGELOG.md#0119---2026-12-03)
can run terminals in WSL natively: pick a distro under Settings → Machines and
restart Herdr. Switching moves terminals to a separate Linux core, so spaces made
on the Windows core don't come along (see `AGENTS.local.md` on this machine).

When migrating an older installation, remove any `shell = ["wsl.exe", ...]`
override from `%APPDATA%/herdr-core/config.toml` and any lines sourcing
`wsl-cwd.bash` from the distro's `~/.bashrc` and `~/.bash_profile`.

The existing `~/scripts` automation helpers accept `HERDR_APP_BIN`, `HC_BIN`
and `HERDR_APP_HOME`. In native WSL, the desktop CLI is the Windows
`herdr-app.exe`, while terminal commands must use Linux `hc`. Their older
automatic detection assumes a Windows core and depends on `WSL_DISTRO_NAME`,
which can be absent in terminals started by the Linux core.

From this config folder, run an existing script with the correct paths:

```sh
bash scripts/with-herdr python3 ~/scripts/labgui/startup.py
```

Or source `scripts/herdr-env.bash` in your current Bash shell before running
the scripts normally. The environment file reads `settings.json` to choose
the core and preserves explicit binary overrides. It avoids the older Linux
desktop binary, which requires a newer glibc than this Rocky installation has.
