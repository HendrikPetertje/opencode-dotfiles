# automations-tui

A native TUI for OpenCode automations (the list you get in the desktop app's Automations view). TUI half only: it talks
to the server through `client.experimental.automation`.

Open it with `/automation-tui` (alias `/automations-tui`) or the command palette entry "Automations". To bind a key, add
`"automations-tui.open": "<leader>a"` under `keybinds` in `cli.json`.

| Key | Action |
|---|---|
| `↑` / `↓` (vim: `j` / `k`, `g` / `G`; `Home` / `End` also work) | move |
| `n` | new automation |
| `e` / `enter` | edit (name, schedule, prompt) |
| `p` | pause / resume |
| `r` | run now |
| `d` | delete (asks first) |
| `o` | open the session that created it |
| `ctrl+r` | refresh |

Schedules mirror the desktop editor: once, interval, days (weekdays + time, stored as cron) and cron. The list merges
the server's per-project lists, so automations from every known project show up with their directory.

Notes: the dialog has no live update, so it reopens after each change. A new automation targets the open session; from
the home screen it is created for the current directory without a session. Code actions can be viewed and managed but
not edited here. Ends/expiry is not editable yet.

Registered in `cli.json` `plugins` (it only has a TUI entry, so it is not in `opencode.jsonc`). `bun run verify` runs
typecheck, Biome and the tests.
