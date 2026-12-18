# mirza-marketplace

A Claude Code plugin marketplace. Each plugin lives in its own folder and is
listed in `.claude-plugin/marketplace.json`.

- `agent-tickets/` — software built by agents working tickets. Its spec is
  `agent-tickets/docs/komponen.md`; read its `CLAUDE.md` before changing it.
- `skeleto/` — Skeleto, the binding framework, with its skills and the
  `modeler` agent. The whole folder is the plugin; read `skeleto/CLAUDE.md`
  (Indonesian) before changing it, and run its checks from that folder.

- `mir/` — Mirza's everyday tools under the prefix `/mir:` (`silent`,
  `transcript`, `context`, `statusline-install`). `/mir:context` reads what
  the status line recorded, so it needs `/mir:statusline-install`.
- `bot-squad/` — the bot-squad system (master-bot app, scripts, docs, tickets
  in `.kerjaan2/`). Only `bot-squad/plugin` is the Claude Code plugin (the
  marketplace entry points there); read `bot-squad/CLAUDE.md` before changing
  it. Test with `bun install`, `bun install --cwd plugin`, `bun test` from
  `bot-squad/`.
- `.github/secret_scanning.yml` excludes the bot-squad test folders (fake
  tokens only). It must stay at the repo root to work.

Talk to the owner in Indonesian, warm and expressive; documents and code keep
a plain style. Address the owner as "kamu".
