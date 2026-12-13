---
name: setup
description: Use when the person runs /unhuman:setup, when the SessionStart message says this folder is not connected to Unhuman or its key was refused, or when they ask to connect, check or ready a project for Unhuman. Checks the connection, the workstream, its memories (runs onboarding when there are none), the team's rules and skills, the servers the team expects, and the plugin's optional guards, then reports what is ready.
---

# Unhuman setup

Run the steps in order. Do not stop at the first gap: note it and go on, so the report at the end is complete.
Never ask for a token or key in the chat, and never write one into a file yourself.

## 1. Connection

Are the `unhuman` tools available (`mcp__unhuman__wsync_list_memories` and the rest)?

- **Yes:** go on.
- **No**, or the key was refused. There are two ways to connect. Ask which one fits:
  - **A device key for this folder** (a team checkout). In Unhuman, open the workstream (Work Context) and press
    **Connect a device**. Then run the line it shows, here in this folder:
    `npx @unhuman/wsync-cli@latest connect XXXX-XXXX`. It registers `unhuman` for this folder only.
  - **A personal token, for every folder.** In Unhuman, go to Settings › Apps & devices and create a personal
    token. Then run the copy-to-terminal command shown there. It saves the token in
    `~/.unhuman/mcp-headers.json` and registers `unhuman` at user scope. The next session start of this plugin
    also registers it once that file exists.

  Then run `/mcp` to reconnect (or start a new session) and continue from step 2. If the tools are still missing,
  report it and skip to step 6.

## 2. Workstream

Call `mcp__unhuman__wsync_workstreams` and name the workstream this folder uses. With a personal token there is no default:
ask which `projectKey` to use, pass it to the memory tools below, and suggest connecting a device (step 1) so
the folder gets its own.

## 3. Memories

Call `mcp__unhuman__wsync_list_memories`. If the project has none, call `mcp__unhuman__wsync_onboarding` and follow the procedure it
returns to the end: read the code here and write the first memories. Nothing else runs onboarding.

## 4. Rules and skills

List the `rules/*` memories and the skills named in the server's instructions ("Rules of this team",
"Skills — …"). The skills are already slash commands, as MCP prompts (`/mcp__unhuman__<name>`). Do **not**
copy them into `.claude/skills/`: a second copy drifts.

## 5. Servers the team expects

Read the memory `setup/servers` at project scope first (`mcp__unhuman__wsync_read_memory`, `name: "setup/servers"`,
`scope: "project"`), then at workspace scope (`scope: "workspace"`). The servers the team expects are the union
of both lists, for example `notion`. For each one, check that its tools (`mcp__<name>__…`) are available in this
session.

If neither exists, say so and ask whether to write it. Only after the person answers with the servers, write it
at project scope (`mcp__unhuman__wsync_write_memory`, `name: "setup/servers"`, `scope: "project"`): a device key may change
only its own workstream's memories, not the workspace's.
For a server that is missing, say where it is configured (`/mcp`, or the line or link the memory gives).
Do not ask for its token.

## 6. Guards

The plugin has two guards. Both are off until they are named in `~/.unhuman/plugin.json`:

```json
{ "guards": ["protect-project-config", "no-ai-trace"] }
```

- `protect-project-config` refuses an Edit, Write or NotebookEdit of this project's `CLAUDE.md` or `.claude/**`.
- `no-ai-trace` refuses a `git commit|merge|tag` or `gh pr create|edit|merge|comment` whose text, or message
  file, carries a Claude co-author trailer, a "Generated with Claude" line or a robot-emoji Claude attribution.

Read the file. A missing file means both guards are off. Show which guards are on and ask whether to switch
any. Edit the file only after the person answers. Keep its other keys, and write valid JSON. A switch applies
to the next tool call, with no restart. If this repository already has its own hook with the same rule, leave
the plugin's guard off, so a command is not refused twice.

## Report

End with one table, one row per step: **Connection**, **Workstream**, **Memories**, **Rules and skills**,
**Expected servers**, **Guards**. Give each row ready / not ready / skipped and one line on what to do next.
