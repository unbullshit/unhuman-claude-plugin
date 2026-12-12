# Unhuman plugin for Claude Code

The official [Unhuman](https://unhuman.unbs.cloud) plugin for Claude Code. It:

- checks at every session start that the folder is connected to Unhuman, so the team's rules and skills are
  loaded, and says how to connect when it is not;
- registers a saved personal token (`~/.unhuman/mcp-headers.json`) once, for every folder;
- readies a project with `/unhuman:setup`: connection, workstream, first memories, the team's rules and skills, the
  servers the team expects, and the optional guards.

## Install

Once per machine, in Claude Code:

    /plugin marketplace add unbullshit/unhuman-claude-plugin
    /plugin install unhuman@unhuman

Then connect a folder, either way:

- **A device key for this folder** (a team checkout): in Unhuman, open the workstream, press **Connect a device**
  and run the line it shows in the folder: `npx @unhuman/wsync-cli@latest connect XXXX-XXXX`.
- **A personal token for every folder:** in Unhuman, Settings › Apps & devices, create a token and run the command
  shown there.

Run `/unhuman:setup` in the folder to finish.

## Optional guards

Off until switched on in `~/.unhuman/plugin.json`:

    { "guards": ["protect-project-config", "no-ai-trace"] }

- `protect-project-config` blocks the agent's edits to the project's `CLAUDE.md` and `.claude/`.
- `no-ai-trace` blocks a commit or PR that carries a Claude co-author trailer or a "Generated with Claude" line.

## Requirements

Claude Code and Node ≥ 22. The scripts have no dependencies; nothing is installed and no hook runs `npx`.

This repository is a mirror. The source lives in the Unhuman monorepo (`apps/claude-plugin`) and is released
with `@unhuman/wsync-cli`, under the same version.
